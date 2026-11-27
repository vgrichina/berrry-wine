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
//   Any mismatch throws ReplayDivergence with the event index: fail fast, never
//   resynchronise. Returns { windowMs, marks, hash, ok, counts }.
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
    if (log[1] !== L.VERSION) throw new Error('WARP version ' + log[1] + ', replayer ' + L.VERSION);
    // opts.logWasm: the module the log was recorded with, when replaying its
    // unshared twin (tools/wasm-replay.js prep); the caller checks they match
    var fpw = opts.logWasm || opts.wasm;
    if (log[4] !== sigs.funcImports.length || log[5] !== sigs.exports.length || log[6] !== fpw.length ||
        log[7] !== L.fnvBytes(fpw)) throw new Error('log was recorded with a different wasm module');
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
    var marks = [], hashResult = null, eventIndex = 0;
    // Time inside the "run" export (the emulator proper) and, within it, time
    // spent back in the host (import callbacks, i.e. replay bookkeeping and
    // the nested crossings it pumps): pure = runMs - runImportMs.
    var timed = opts.timeExport || 'run', inRun = 0, runMs = 0, runImportMs = 0, runCalls = 0;

    // last 16 crossings, printed with a divergence
    var trail = [], trailAt = 0;
    function note(s) { trail[trailAt++ & 15] = s; }
    function fail(msg) {
      var t = [];
      for (var i = 0; i < 16; i++) { var s = trail[(trailAt + i) & 15]; if (s) t.push(s); }
      throw new ReplayDivergence('event ' + eventIndex + ' (word ' + pos + '): ' + msg + '\n  recent: ' + t.join('\n          '));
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
        var tag = log[pos++];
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
            counts.xcalls++;
            if (opts.trail !== false) note('X' + xinst + ' ' + ex.name + '(' + args.join(',') + ')');
            var res, threw = false, err = null;
            var isRun = ex.name === timed && inRun === 0, tr0 = 0;
            if (isRun) { inRun = 1; runCalls++; tr0 = now(); }
            try { res = target[ex.name].apply(null, args); }
            catch (e) { if (isRun) inRun = 0; if (e instanceof ReplayDivergence) throw e; threw = true; err = e; }
            if (isRun) { runMs += now() - tr0; inRun = 0; }
            eventIndex++;
            var t2 = log[pos++];
            if (threw) {
              if (t2 !== L.T_XTHROW) fail('export ' + ex.name + ' threw (' + err + ') but the recording returned');
              break;
            }
            if (t2 !== L.T_XRET) fail('export ' + ex.name + ' returned but the recording has tag ' + t2);
            if (ex.results.length === 1) {
              var want = readVal(ex.results[0]);
              if (!same(ex.results[0], res, want)) fail('export ' + ex.name + ' returned ' + show(ex.results[0], res) + ', recorded ' + show(ex.results[0], want));
            } else if (ex.results.length > 1) {
              for (var k = 0; k < ex.results.length; k++) {
                var wk = readVal(ex.results[k]);
                if (!same(ex.results[k], res[k], wk)) fail('export ' + ex.name + ' result ' + k + ' mismatch');
              }
            }
            break;
          }
          case L.T_INST: { var want2 = log[pos++]; if (want2 !== instances.length) fail('INST ' + want2 + ' out of order'); instantiate(); break; }
          case L.T_SNAP: snap(); break;
          case L.T_MARK: { var kind = log[pos++], value = log[pos++]; marks.push([kind, value, now()]); break; }
          case L.T_HASH: {
            var h1 = log[pos++], h2 = log[pos++];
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
          case L.T_IRET: case L.T_ITHROW:
            if (!inImport) fail('import return with no import active');
            return tag;
          case L.T_END:
            if (inImport) fail('log ended inside an import');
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
      eventIndex++;
      var tag = log[pos++];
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
      var ti0 = inRun === 1 ? now() : 0, wasIn = inRun;
      if (wasIn === 1) inRun = 2; // nested: do not time a run() called from here
      var end = pump(true);
      if (wasIn === 1) { runImportMs += now() - ti0; inRun = 1; }
      if (end === L.T_ITHROW) throw new Error('replayed throw from import ' + imp.name);
      if (imp.results.length === 1) return readVal(imp.results[0]);
      return undefined;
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
      u32.fill(0);
      var np = log[pos++], PW = L.PAGE / 4;
      for (var p = 0; p < np; p++) {
        var pg = log[pos++];
        u32.set(log.subarray(pos, pos + PW), pg * PW);
        pos += PW;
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
    var windowMs = marks.length >= 2 ? marks[marks.length - 1][2] - marks[0][2] : t1 - t0;
    return { ok: !!(hashResult && hashResult.ok), hash: hashResult, windowMs: windowMs, totalMs: t1 - t0,
      marks: marks.length, firstMark: marks.length ? marks[0][1] : null, lastMark: marks.length ? marks[marks.length - 1][1] : null,
      counts: counts, runMs: runMs, runImportMs: runImportMs, pureMs: runMs - runImportMs, runCalls: runCalls };
  }
  return { run: run, ReplayDivergence: ReplayDivergence };
})();
if (typeof module !== 'undefined') module.exports = WarpReplay;
