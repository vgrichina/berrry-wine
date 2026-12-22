// replay-core.js -- replay a WARP log against a wasm module in any JS engine.
//
//   tl;dr
//   WarpReplay.run({ wasm: Uint8Array, log: Uint32Array, now: () => ms })
//     log event      replayer action
//     SNAP        -> instantiate N instances, zero memory, write pages, set globals
//     INST        -> instantiate one more instance (a guest thread)
//     MEM         -> write the recorded bytes into linear memory
//     XCALL       -> call the export with the recorded args; the next XRET /
//                    XTHROW must match what it actually did
//     (wasm calls an import) -> next event must be ICALL with the same import,
//                    instance and args; nested events run; IRET's value is returned
//     MARK        -> timestamp (window = first MARK .. last MARK)
//     HASH        -> hash all of memory, must equal the recorded hash
//     GHASH       -> (opts.hash 'guest') hash memory outside the private
//                    regions + guest registers/flags/FPU, must match
//   Settings (opts.set = [{name, value}]): right after SNAP every instance
//   calls each setter export with its value, then (opts.flush, implied by
//   set) test_arena_flush + uop_flush throw away all decoded and compiled
//   code; a recorded XCALL of the same setter (a thread spawn re-applying the
//   launch flags) is replayed with the new value. A setting is exact iff
//   every crossing still matches and the GHASH does. opts.crossBuild: the
//   module is another build of the same shape (the tool checked imports,
//   exports and globals map 1:1), so the byte fingerprint is not compared.
//   Any mismatch throws ReplayDivergence with the event index: fail fast, never
//   resynchronise. Returns { windowMs, marks, hash, ok, counts }.
//   Segments (v3, log-format.js): opts.log is the first file; at a SEG event
//   opts.segment(n) must return segment n's words (the caller reads
//   LOG.s<n>), which replace the current ones -- one segment in memory at a
//   time, so a log of any length replays in every shell.
//
// Plain ES5-ish with no require/Buffer/console: node, d8, sm and jsc load the
// same text (see tools/wasm-replay.js, which bundles it for the shells).
// Needs WasmSigs (wasm-sigs.js) and WarpLog (log-format.js) in scope.
var WarpReplay = (function () {
  function ReplayDivergence(msg) { this.name = 'ReplayDivergence'; this.message = msg; this.stack = (new Error(msg)).stack; }
  ReplayDivergence.prototype = Object.create(Error.prototype);

  function run(opts) {
    var Sigs = opts.WasmSigs || WasmSigs, L = opts.WarpLog || WarpLog;
    var now = opts.now;
    var log = opts.log, pos = 0;
    var sigs = Sigs.parse(opts.wasm);
    if (log[0] !== L.MAGIC) throw new Error('not a WARP log');
    if (log[1] > L.VERSION || log[1] < L.MIN_VERSION) throw new Error('WARP version ' + log[1] + ', replayer ' + L.VERSION);
    var hashMode = opts.hash || 'full';
    if (hashMode !== 'full' && hashMode !== 'guest') throw new Error('hash mode ' + hashMode + '?');
    var settings = opts.set || [], setBy = {};
    // opts.loose: exports whose RESULT may differ under a setting (counted,
    // not a divergence). Only for values the guest cannot observe: the replay
    // feeds no export result anywhere, so a differing one changes nothing
    // downstream. get_eip is the case: mid-block, while a thread is parked
    // (msgwait), threaded code leaves $eip at the block entry and the uop tier
    // at the instruction; at every batch end both are exact (GHASH has it).
    var loose = {}, looseCounts = {};
    (opts.loose || []).forEach(function (n) { loose[n] = true; });
    settings.forEach(function (x) { setBy[x.name] = x.value; });
    var flushAll = !!(opts.flush || settings.length || opts.crossBuild);
    if ((settings.length || opts.crossBuild || opts.flush) && hashMode !== 'guest')
      throw new Error('--set / --flush / --cross-build change emulator-private memory: use --hash=guest');
    // opts.logWasm: the module the log was recorded with, when replaying its
    // unshared twin (tools/wasm-replay.js prep); the caller checks they match
    var fpw = opts.logWasm || opts.wasm;
    // Strict candidate replay keeps the embedded SNAP and all private state.
    // Only code bodies may change; declarations, indices, tables, data and
    // global initializers must be byte-identical. Never enable crossBuild's
    // flush/guest-hash behavior for this path.
    if (opts.strictCandidate) {
      if (!opts.logWasm || hashMode !== 'full' || flushAll || (opts.loose || []).length)
        throw new Error('strict candidate requires original module, FULL and unchanged state');
      var sourceSections = Sigs.parse(fpw).sections, candidateSections = sigs.sections;
      if (sourceSections.length !== candidateSections.length) throw new Error('strict candidate layout mismatch');
      for (var si = 0; si < sourceSections.length; si++) {
        var sa = sourceSections[si], sb = candidateSections[si];
        if (sa.id !== sb.id) throw new Error('strict candidate section mismatch');
        if (sa.id === 10) continue;
        if (sa.end - sa.bodyStart !== sb.end - sb.bodyStart) throw new Error('strict candidate layout mismatch: ' + sa.id);
        for (var bi = 0; bi < sa.end - sa.bodyStart; bi++)
          if (fpw[sa.bodyStart + bi] !== opts.wasm[sb.bodyStart + bi]) throw new Error('strict candidate layout mismatch: ' + sa.id);
      }
    }
    if (log[4] !== sigs.funcImports.length || log[5] !== sigs.exports.length ||
        (!opts.crossBuild && (log[6] !== fpw.length || log[7] !== L.fnvBytes(fpw))))
      throw new Error('log was recorded with a different wasm module');
    var exportIdx = {};
    sigs.exports.forEach(function (e, k) { if (e.kind === 'func') exportIdx[e.name] = k; });
    settings.forEach(function (x) {
      var e = sigs.exports[exportIdx[x.name]];
      if (!e) throw new Error('--set: no export ' + x.name);
      if (e.params.length !== 1 || e.params[0] !== 0x7f) throw new Error('--set: ' + x.name + ' is not an (i32) setter');
    });
    var pages = log[2], maxPages = log[3];
    pos = L.HEADER_WORDS;
    var memImp = sigs.imports.filter(function (i) { return i.kind === 'memory'; })[0];
    var memory = new WebAssembly.Memory({ initial: pages, maximum: maxPages, shared: !memImp || memImp.shared !== false });
    var u8 = new Uint8Array(memory.buffer), u32 = new Uint32Array(memory.buffer);
    var module = new WebAssembly.Module(opts.wasm);
    var instances = [];
    var f32 = new Float32Array(1), f32w = new Uint32Array(f32.buffer);
    var f64 = new Float64Array(1), f64w = new Uint32Array(f64.buffer);
    var counts = { xcalls: 0, icalls: 0, mem: 0, memBytes: 0, insts: 0 };
    var marks = [], hashResult = null, ghashResult = null, eventIndex = 0, inSetup = false;
    // Time inside the "run" export (the emulator proper) and, within it, time
    // spent back in the host (import callbacks, i.e. replay bookkeeping and
    // the nested crossings it pumps): pure = runMs - runImportMs.
    var timed = opts.timeExport || 'run', inRun = 0, runMs = 0, runImportMs = 0, runCalls = 0;

    // last 16 crossings, printed with a divergence
    var TL = opts.trailLen > 0 ? opts.trailLen | 0 : 16;
    var trail = [], trailAt = 0;
    function note(s) { trail[trailAt++ % TL] = s; }
    function fail(msg) {
      var t = [];
      for (var i = 0; i < TL; i++) { var s = trail[(trailAt + i) % TL]; if (s) t.push(s); }
      var lm = marks.length ? marks[marks.length - 1] : null;
      throw new ReplayDivergence('event ' + eventIndex + ' (' + (segNo ? 'segment ' + segNo + ' ' : '') + 'word ' + pos + (lm ? ', after batch ' + lm[1] : '') + '): ' + msg + '\n  recent: ' + t.join('\n          '));
    }
    // The tag of the next event, following SEG into the next segment file.
    var segNo = 0, logFnv = log[7];
    function nextTag() {
      var t = log[pos++];
      while (t === L.T_SEG) {
        var n = log[pos++];
        if (n !== segNo + 1) fail('SEG ' + n + ' after segment ' + segNo);
        if (pos !== log.length) fail('SEG has trailing words in segment ' + segNo);
        if (!opts.segment) fail('the log continues in segment ' + n + ', and no segment reader was given');
        log = null; // let the finished segment go before reading the next
        // a read error must surface as a divergence: a plain Error thrown
        // under an import would look like the export trapping
        try { log = opts.segment(n); } catch (e) { fail('cannot read segment ' + n + ': ' + (e && e.message)); }
        segNo = n; pos = 0;
        if (!log || log[0] !== L.SEG_MAGIC || log[1] !== n || log[2] !== logFnv) fail('segment file ' + n + ' is not segment ' + n + ' of this log');
        pos = L.SEG_HEADER_WORDS;
        t = log[pos++];
      }
      return t;
    }
    function readVal(t) {
      switch (t) {
        case 0x7f: return log[pos++] | 0;
        case 0x7e: { var lo = log[pos++], hi = log[pos++]; return BigInt.asIntN(64, (BigInt(hi) << 32n) | BigInt(lo)); }
        case 0x7d: f32w[0] = log[pos++]; return f32[0];
        case 0x7c: f64w[0] = log[pos++]; f64w[1] = log[pos++]; return f64[0];
      }
      fail('value type 0x' + t.toString(16));
    }
    function same(t, a, b) {
      switch (t) {
        case 0x7f: return (a | 0) === (b | 0);
        case 0x7e: return BigInt.asUintN(64, BigInt(a)) === BigInt.asUintN(64, BigInt(b));
        case 0x7d: f32[0] = a; var x = f32w[0]; f32[0] = b; return x === f32w[0] || (a !== a && b !== b);
        case 0x7c: return Object.is(a, b) || (a !== a && b !== b);
      }
      return false;
    }
    function show(t, v) { return t === 0x7f ? '0x' + ((v >>> 0).toString(16)) : String(v); }

    function makeHost(inst) {
      var host = { memory: memory };
      sigs.funcImports.forEach(function (imp, id) {
        host[imp.name] = function () { return onImport(id, inst, imp, arguments); };
      });
      return host;
    }
    function instantiate() {
      var inst = instances.length;
      instances.push(new WebAssembly.Instance(module, { host: makeHost(inst) }).exports);
      counts.insts++;
    }

    // Process events until one that belongs to the caller: IRET/ITHROW (when
    // inside an import) or END (top level). Returns that tag.
    function pump(inImport) {
      for (;;) {
        eventIndex++;
        var tag = nextTag();
        switch (tag) {
          case L.T_MEM: {
            var nr = log[pos++];
            for (var r = 0; r < nr; r++) {
              var off = log[pos++], len = log[pos++], nw = (len + 3) >>> 2;
              var src = new Uint8Array(log.buffer, log.byteOffset + pos * 4, len);
              u8.set(src, off);
              pos += nw; counts.memBytes += len;
            }
            counts.mem++;
            break;
          }
          case L.T_XCALL: {
            var xid = log[pos++], xinst = log[pos++], ex = sigs.exports[xid];
            if (!ex || ex.kind !== 'func') fail('XCALL to non-function export ' + xid);
            var target = instances[xinst];
            if (!target) fail('XCALL on unknown instance ' + xinst);
            var args = [];
            for (var a = 0; a < ex.params.length; a++) args.push(readVal(ex.params[a]));
            if (setBy.hasOwnProperty(ex.name)) args[0] = setBy[ex.name];
            counts.xcalls++;
            if (opts.trail !== false) note('X' + xinst + ' ' + ex.name + '(' + args.join(',') + ')');
            var res, threw = false, err = null;
            var isRun = ex.name === timed && inRun === 0, tr0 = 0;
            if (isRun) { inRun = 1; runCalls++; tr0 = now(); }
            try { res = target[ex.name].apply(null, args); }
            catch (e) { if (isRun) inRun = 0; if (e instanceof ReplayDivergence) throw e; threw = true; err = e; }
            if (isRun) { runMs += now() - tr0; inRun = 0; }
            eventIndex++;
            var t2 = nextTag();
            if (threw) {
              if (t2 !== L.T_XTHROW) fail('export ' + ex.name + ' threw (' + err + ') but the recording returned');
              break;
            }
            if (t2 !== L.T_XRET) fail('export ' + ex.name + ' returned but the recording has tag ' + t2);
            if (ex.results.length === 1) {
              var want = readVal(ex.results[0]);
              if (!same(ex.results[0], res, want) && loose[ex.name]) looseCounts[ex.name] = (looseCounts[ex.name] || 0) + 1;
              else if (!same(ex.results[0], res, want)) fail('export ' + ex.name + ' returned ' + show(ex.results[0], res) + ', recorded ' + show(ex.results[0], want));
            } else if (ex.results.length > 1) {
              for (var k = 0; k < ex.results.length; k++) {
                var wk = readVal(ex.results[k]);
                if (!same(ex.results[k], res[k], wk)) fail('export ' + ex.name + ' result ' + k + ' mismatch');
              }
            }
            break;
          }
          case L.T_INST: { var want2 = log[pos++]; if (want2 !== instances.length) fail('INST ' + want2 + ' out of order'); instantiate(); break; }
          case L.T_SNAP: snap(); applySettings(); break;
          case L.T_MARK: {
            var kind = log[pos++], value = log[pos++]; marks.push([kind, value, now()]);
            // Optional synchronous profiler boundary. Restore precedes the first
            // mark; final verification follows the last. Never catch hook errors
            // as guest traps. The observer must not call guest exports.
            if (opts.onMark) opts.onMark(kind, value, counts);
            if (opts.onEndpoint) opts.onEndpoint(kind, value, u32);
            break;
          }
          case L.T_HASH: {
            var h1 = log[pos++], h2 = log[pos++];
            if (hashMode === 'guest') { hashResult = { recorded: [h1, h2], skipped: true }; break; }
            var got = L.hashWords(u32, 0, u32.length);
            hashResult = { recorded: [h1, h2], replayed: got, ok: got[0] === h1 && got[1] === h2 };
            if (!hashResult.ok && opts.pages) {
              // recorder's --replay-page-hashes: name the pages that differ
              var PW2 = L.PAGE / 4, bad = [];
              for (var pg = 0; pg < opts.pages.length; pg++) {
                if (L.hashWords(u32, pg * PW2, pg * PW2 + PW2)[0] !== opts.pages[pg]) bad.push('0x' + (pg * L.PAGE).toString(16));
              }
              hashResult.badPages = bad;
              if (opts.onBadPages) opts.onBadPages(bad, u8);
              fail('memory hash mismatch in ' + bad.length + ' pages: ' + bad.slice(0, 40).join(' '));
            }
            if (!hashResult.ok) fail('memory hash ' + got[0].toString(16) + '/' + got[1].toString(16) +
              ' != recorded ' + h1.toString(16) + '/' + h2.toString(16));
            break;
          }
          case L.T_GHASH: {
            var ns = log[pos++], spans = [];
            for (var sp = 0; sp < ns * 2; sp++) spans.push(log[pos++]);
            var ng = log[pos++], gl = [];
            for (var gi = 0; gi < ng; gi++) { gl.push([log[pos], log[pos + 1]]); pos += 2; }
            var nget = log[pos++], getters = [];
            for (var ge = 0; ge < nget; ge++) getters.push(sigs.exports[log[pos++]].name);
            var g1 = log[pos++], g2 = log[pos++];
            if (hashMode !== 'guest') break;
            var extra = [];
            for (var ii = 0; ii < instances.length; ii++) {
              for (var gk = 0; gk < getters.length; gk++) extra.push(instances[ii][getters[gk]]() | 0);
              for (var gv = 0; gv < gl.length; gv++) {
                var wv = L.valueWords(gl[gv][1], instances[ii]['__wrg' + gl[gv][0]].value);
                for (var q = 0; q < wv.length; q++) extra.push(wv[q]);
              }
            }
            var gg = L.hashSpans(u32, spans, extra);
            ghashResult = { recorded: [g1, g2], replayed: gg, ok: gg[0] === g1 && gg[1] === g2, spans: ns, getters: getters };
            if (!ghashResult.ok) {
              var why = '';
              if (opts.pages) {
                // name the differing hashed pages (the recorder's --replay-page-hashes)
                var PW3 = L.PAGE / 4, badg = [];
                for (var sp2 = 0; sp2 < spans.length; sp2 += 2)
                  for (var pa = spans[sp2] >>> 12; pa < (spans[sp2 + 1] + 4095) >>> 12; pa++)
                    if (L.hashWords(u32, pa * PW3, pa * PW3 + PW3)[0] !== opts.pages[pa]) badg.push('0x' + (pa * L.PAGE).toString(16));
                why = ' (' + badg.length + ' hashed pages differ: ' + badg.slice(0, 40).join(' ') + ')';
                if (opts.onBadPages) opts.onBadPages(badg, u8);
              }
              fail('guest-state hash ' + gg[0].toString(16) + '/' + gg[1].toString(16) + ' != recorded ' +
                g1.toString(16) + '/' + g2.toString(16) + why);
            }
            break;
          }
          case L.T_IRET: case L.T_ITHROW:
            if (!inImport) fail('import return with no import active');
            return tag;
          case L.T_END:
            if (inImport) fail('log ended inside an import');
            if (pos !== log.length) fail('END has trailing words in segment ' + segNo);
            return tag;
          case L.T_ICALL: {
            var iid = log[pos], iinst = log[pos + 1];
            fail('recording has wasm calling import ' + sigs.funcImports[iid].name + ' (instance ' + iinst +
              ') here, but the replay did not make that call');
          }
          default: fail('bad tag ' + tag);
        }
      }
    }

    function onImport(id, inst, imp, args) {
      // Include ICALL decoding and any preceding segment read in host time.
      var ti0 = inRun === 1 ? now() : 0, wasIn = inRun;
      eventIndex++;
      var tag = nextTag();
      if (inSetup) fail('setting/flush export called import ' + imp.name + ' after SNAP; it cannot be replayed');
      if (tag !== L.T_ICALL) fail('wasm called import ' + imp.name + ' (instance ' + inst + '), recording has tag ' + tag);
      var rid = log[pos++], rinst = log[pos++];
      if (rid !== id || rinst !== inst) fail('wasm called import ' + imp.name + ' on instance ' + inst + ', recording has ' +
        (sigs.funcImports[rid] ? sigs.funcImports[rid].name : rid) + ' on instance ' + rinst);
      for (var i = 0; i < imp.params.length; i++) {
        var want = readVal(imp.params[i]);
        if (!same(imp.params[i], args[i], want)) fail('import ' + imp.name + ' arg ' + i + ' = ' + show(imp.params[i], args[i]) +
          ', recorded ' + show(imp.params[i], want));
      }
      counts.icalls++;
      if (opts.trail !== false) note('I' + inst + ' ' + imp.name + '(' + Array.prototype.join.call(args, ',') + ')');
      if (wasIn === 1) inRun = 2; // nested: do not time a run() called from here
      var end = pump(true);
      if (wasIn === 1) { runImportMs += now() - ti0; inRun = 1; }
      if (end === L.T_ITHROW) throw new Error('replayed throw from import ' + imp.name);
      if (imp.results.length === 1) return readVal(imp.results[0]);
      return undefined;
    }

    // --set= then the flush, on every instance (after the globals are back)
    function applySettings() {
      if (!flushAll) return;
      inSetup = true;
      for (var i = 0; i < instances.length; i++) {
        for (var k = 0; k < settings.length; k++) {
          note('S' + i + ' ' + settings[k].name + '(' + settings[k].value + ')');
          instances[i][settings[k].name](settings[k].value);
        }
        if (instances[i].test_arena_flush) instances[i].test_arena_flush();
        if (instances[i].uop_flush) instances[i].uop_flush();
      }
      inSetup = false;
    }
    function clearSnapshotMemory() {
      // SNAP restores only nonzero pages. Inspect actual contents before
      // clearing: writing zeros into an already-zero page needlessly commits
      // physical memory, making later complete read-only observations costly.
      // No freshness assumption: repeated SNAPs and module data initializers
      // can leave arbitrary bytes anywhere. Clear each such page in full.
      var wordsPerPage = L.PAGE / 4;
      for (var base = 0; base < u32.length; base += wordsPerPage) {
        for (var at = base; at < base + wordsPerPage; at++) {
          if (u32[at] !== 0) {
            u32.fill(0, base, base + wordsPerPage);
            break;
          }
        }
      }
    }

    function snap() {
      var nInst = log[pos++], nGl = log[pos++];
      while (instances.length < nInst) instantiate();
      var gvals = [];
      for (var i = 0; i < nInst; i++) {
        for (var g = 0; g < nGl; g++) {
          var idx = log[pos++], t = log[pos++];
          gvals.push([i, idx, readVal(t)]);
        }
      }
      clearSnapshotMemory();
      var np = log[pos++], PW = L.PAGE / 4, chunked = np === L.SNAP_PAGES_FOLLOW;
      // v3: the pages come as PAGES events (possibly across segments) up to
      // an empty one
      for (;;) {
        if (chunked) {
          eventIndex++;
          var pt = nextTag();
          if (pt !== L.T_PAGES) fail('SNAP: expected PAGES, recording has tag ' + pt);
          np = log[pos++];
          if (!np) break;
        }
        for (var p = 0; p < np; p++) {
          var pg = log[pos++];
          u32.set(log.subarray(pos, pos + PW), pg * PW);
          pos += PW;
        }
        if (!chunked) break;
      }
      for (var j = 0; j < gvals.length; j++) {
        var gobj = instances[gvals[j][0]]['__wrg' + gvals[j][1]];
        if (!gobj) fail('module lacks export __wrg' + gvals[j][1] + ' (use a gexport.js module)');
        gobj.value = gvals[j][2];
      }
    }

    var t0 = now();
    pump(false);
    var t1 = now();
    if (hashMode === 'guest' && !ghashResult) throw new ReplayDivergence('--hash=guest: the log has no GHASH (a v1 log, or recorded with --replay-no-guest-hash); re-record it');
    if (hashMode === 'guest') hashResult = ghashResult;
    // MARK bounds timing, but recorded observer work may follow the last MARK.
    // Inspect the actual END only after its framing and selected hash passed.
    // Read-only observer: do not call exports or mutate memory/globals/counts.
    // Keep its cost outside replay timings; observer errors propagate directly.
    if (hashResult && hashResult.ok && opts.onComplete) opts.onComplete(u32, instances, counts);
    var windowMs = marks.length >= 2 ? marks[marks.length - 1][2] - marks[0][2] : t1 - t0;
    return { ok: !!(hashResult && hashResult.ok), hash: hashResult, windowMs: windowMs, totalMs: t1 - t0,
      marks: marks.length, firstMark: marks.length ? marks[0][1] : null, lastMark: marks.length ? marks[marks.length - 1][1] : null,
      counts: counts, hashMode: hashMode, looseMismatches: looseCounts, settings: settings, flushed: flushAll, runMs: runMs, runImportMs: runImportMs, pureMs: runMs - runImportMs, runCalls: runCalls };
  }
  return { run: run, ReplayDivergence: ReplayDivergence };
})();
if (typeof module !== 'undefined') module.exports = WarpReplay;
