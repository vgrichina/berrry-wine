// record.js -- record every host<->wasm crossing of one run into a WARP log.
//
//   tl;dr
//   run.js --replay-record=FILE [--replay-window=FROM:TO] [--replay-sync=all]
//     imports.host.X  --wrap-->  ICALL id inst args ; host X() ; [MEM diff] ; IRET r
//     exports.Y       --wrap-->  [MEM diff] ; XCALL id inst args ; Y() ; [absorb] ; XRET r
//     thread spawn    --------->  [MEM diff] ; INST n ; instantiate ; [absorb]
//     batch FROM      --------->  SNAP (memory pages + every instance's globals)
//     batch loop      --------->  MARK batch n
//     batch TO / exit --------->  MEM diff ; HASH(memory) ; [GHASH] ; END
//   opts.guest = { exclude: [[lo, hi)..], globals: [idx..], getters: [name..] }
//   adds GHASH: memory outside `exclude` (the emulator-private regions) plus
//   each instance's getter results and global values -- the hash a replay
//   under another setting or build is checked against (replay --hash=guest).
//   The log is engine-neutral: tools/wasm-replay.js replays it under node,
//   d8, sm, jsc (replay-core.js) or a wasm2c build (replay-host.c), asserting
//   every import's arguments and every export's results along the way.
//
// Host memory writes. JS cannot trap writes into a SharedArrayBuffer, so the
// recorder keeps a shadow copy of linear memory and diffs it at "sync points":
//   diff   = compare memory with the shadow, log the changed bytes as MEM,
//            update the shadow (logged before the wasm entry that follows)
//   absorb = the same comparison, but changed bytes are only copied into the
//            shadow -- used at wasm EXITS so wasm's own stores are not logged
// A MEM event means "these bytes hold these values now"; logging bytes that
// wasm itself wrote is harmless (it rewrites equal values), only log size
// grows. Missing a host write is what breaks a replay -- and the replay then
// fails loudly on the next mismatching argument/result or the final HASH.
//
// Sync policy (opts.sync):
//   'all'      diff after every import, absorb before every import, diff before
//              every export call, absorb after it. Exact, ~2 memory scans per
//              crossing; use to CALIBRATE which imports write (see report()).
//   'exports'  (default) export calls as above; imports only when named in
//              opts.writers (absorb before, diff after). Every other import is
//              assumed not to write guest memory -- calibrate first.
//   'heavy'    as 'exports', but exports matching opts.light (a RegExp,
//              default LIGHT: plain state getters such as get_blocks_now,
//              called ~10^4 times a batch) do not scan; opts.heavy names
//              force-scanned ones anyway. A host write that a light export
//              reads before the next scanned crossing is missed (and caught by
//              the replay's checks); everything else lands in time.
//   'none'     no scans after SNAP: counts crossings and log size only.
//
// Instances. Each guest thread is its own instance on the shared memory, so
// every ICALL/XCALL names its instance (0 = main, then creation order). A
// replay instantiates them in the same order.
'use strict';
const fs = require('fs');
const WasmSigs = require('./wasm-sigs.js');
const L = require('./log-format.js');

const CHUNK = 65536;
const KNOWN_WRITERS = ['get_window_rect', 'fs_read_file_result', 'fs_seek_result', 'fs_create_file_result',
  'fs_close_handle', 'wait_single', 'set_event', 'create_event', 'gpu_stream_kick'];
const LIGHT = /^(get_|has_|wnd_lookup_|is_|svc_)/;

function create(opts) {
  const { file, wasmBytes, memory } = opts;
  const sync = opts.sync || 'exports';
  const PRESET = { all: ['all', 'all'], exports: ['all', 'writers'], heavy: ['heavy', 'writers'], none: ['none', 'none'] };
  if (!PRESET[sync]) throw new Error(`wasm-replay: --replay-sync=${sync}?`);
  const syncExports = opts.syncExports || PRESET[sync][0];
  const syncImports = opts.syncImports || PRESET[sync][1];
  // KNOWN_WRITERS are always writers on top of opts.writers: the host imports
  // calibrated (sync 'all') to write guest or emulator memory on gameplay
  // routes. fs_close_handle clears a SYNC_TABLE slot (StarCraft), the event
  // and wait imports update sync objects, gpu_stream_kick writes the GPS
  // ring's consumer state (Spelunky Classic). Missing one fails the replay's
  // final hash; naming an unused import costs nothing.
  const writers = new Set([...KNOWN_WRITERS, ...(opts.writers || [])]);
  const heavy = new Set(opts.heavy || []);
  // svc_ exports are the service-clock getters (svc_flush is called every
  // block on some routes); scanning around each made recordings scan-bound
  // (StarCraft: 165 scanned exports a batch, 24 s a batch).
  const light = opts.light || LIGHT;
  const sigs = WasmSigs.parse(wasmBytes);
  const fd = fs.openSync(file, 'w');
  let buf = new Uint32Array(1 << 20), n = 0;
  const f64 = new Float64Array(1), f64w = new Uint32Array(f64.buffer);
  const f32 = new Float32Array(1), f32w = new Uint32Array(f32.buffer);
  const flush = () => {
    if (n) fs.writeSync(fd, Buffer.from(buf.buffer, 0, n * 4));
    n = 0;
  };
  const w = v => { if (n === buf.length) flush(); buf[n++] = v >>> 0; };
  const val = (t, v) => {
    switch (t) {
      case 0x7f: w(v | 0); break;
      case 0x7e: { const b = BigInt.asUintN(64, BigInt(v)); w(Number(b & 0xffffffffn)); w(Number(b >> 32n)); break; }
      case 0x7d: f32[0] = v; w(f32w[0]); break;
      case 0x7c: f64[0] = v; w(f64w[0]); w(f64w[1]); break;
      default: throw new Error(`wasm-replay: cannot record value type 0x${t.toString(16)}`);
    }
  };
  // JS -> wasm conversion of a value, as the engine does it at the boundary.
  const coerce = (t, v) => {
    switch (t) {
      case 0x7f: return Number(v) | 0;
      case 0x7e: return BigInt.asIntN(64, BigInt(v));
      case 0x7d: return Math.fround(Number(v));
      case 0x7c: return Number(v);
    }
    throw new Error(`wasm-replay: cannot coerce type 0x${t.toString(16)}`);
  };

  const mem = Buffer.from(memory.buffer);
  // replay memory starts zeroed too; shared so scan workers can read it
  const shadowBuf = new SharedArrayBuffer(mem.length);
  const shadow = Buffer.from(shadowBuf);
  const stats = { diffs: 0, absorbs: 0, memRuns: 0, memBytes: 0, scanMs: 0,
    icalls: 0, xcalls: 0, writersSeen: new Map(), writtenChunks: new Map(), importCounts: new Map(), exportCounts: new Map() };

  // Which 64 KB chunks differ. With opts.scanThreads > 0 the search runs on
  // that many worker threads (a 512 MB compare is ~70-100 ms on one core,
  // and the recorder does two per synced crossing).
  const nChunks = mem.length / CHUNK;
  const nThreads = opts.scanThreads === undefined ? 4 : opts.scanThreads | 0;
  let workers = null, ctl = null, flags = null;
  if (nThreads > 0) {
    const { Worker } = require('worker_threads');
    const ctlBuf = new SharedArrayBuffer(16 + nChunks * 4);
    ctl = new Int32Array(ctlBuf, 0, 4);
    flags = new Int32Array(ctlBuf, 16);
    workers = [];
    for (let t = 0; t < nThreads; t++) {
      const lo = Math.floor(nChunks * t / nThreads), hi = Math.floor(nChunks * (t + 1) / nThreads);
      const wk = new Worker(require('path').join(__dirname, 'scan-worker.js'),
        { workerData: { memBuf: memory.buffer, shadowBuf, ctlBuf, lo, hi, chunk: CHUNK } });
      wk.unref();
      workers.push(wk);
    }
  }
  // opts.scanRanges ([[lo, hi), ...] bytes): the scans around WRITER IMPORTS
  // compare only the 64 KB chunks those ranges touch, on this thread; export
  // scans stay full (their absorb after the call catches the shadow up). Take
  // the ranges from a calibration's report().writtenChunks; a writer-import
  // write outside them is missed and the replay then fails its checks
  // (loudly, as for any miss).
  const onlyChunks = opts.scanRanges && opts.scanRanges.length ? (() => {
    const s = new Set();
    for (const [lo, hi] of opts.scanRanges) for (let c = Math.floor(lo / CHUNK); c * CHUNK < hi && c < nChunks; c++) s.add(c);
    return [...s].sort((a, b) => a - b);
  })() : null;
  const dirtyChunks = only => {
    const out = [];
    if (only && onlyChunks) {
      for (const c of onlyChunks) {
        const off = c * CHUNK;
        if (mem.compare(shadow, off, off + CHUNK, off, off + CHUNK) !== 0) out.push(c);
      }
      return out;
    }
    if (!workers) {
      for (let c = 0; c < nChunks; c++) {
        const off = c * CHUNK;
        if (mem.compare(shadow, off, off + CHUNK, off, off + CHUNK) !== 0) out.push(c);
      }
      return out;
    }
    Atomics.store(ctl, 1, 0);
    Atomics.add(ctl, 0, 1);
    Atomics.notify(ctl, 0);
    for (;;) {
      const done = Atomics.load(ctl, 1);
      if (done === workers.length) break;
      Atomics.wait(ctl, 1, done, 1000);
    }
    for (let c = 0; c < nChunks; c++) if (flags[c]) { out.push(c); flags[c] = 0; }
    return out;
  };

  // Compare memory with the shadow. emit=true logs changed runs as one MEM.
  const scan = (emit, only) => {
    const t0 = performance.now();
    const runs = [];
    for (const c of dirtyChunks(only)) {
      const off = c * CHUNK;
      const end = off + CHUNK;
      let i = off;
      while (i < end) {
        if (mem[i] === shadow[i]) { i++; continue; }
        let j = i + 1, gap = 0;
        while (j < end && gap < 16) { if (mem[j] === shadow[j]) gap++; else gap = 0; j++; }
        const runEnd = j - gap;
        runs.push([i, runEnd]);
        mem.copy(shadow, i, i, runEnd);
        i = j;
      }
    }
    stats.scanMs += performance.now() - t0;
    if (emit) stats.diffs++; else stats.absorbs++;
    if (!emit || !runs.length) return runs.length;
    for (const [a] of runs) { const c = Math.floor(a / CHUNK); stats.writtenChunks.set(c, (stats.writtenChunks.get(c) || 0) + 1); }
    w(L.T_MEM); w(runs.length);
    for (const [a, b] of runs) {
      const len = b - a;
      w(a); w(len);
      const padded = Buffer.alloc((len + 3) & ~3);
      shadow.copy(padded, 0, a, b);
      const words = new Uint32Array(padded.buffer, padded.byteOffset, padded.length / 4);
      for (let k = 0; k < words.length; k++) w(words[k]);
      stats.memRuns++; stats.memBytes += len;
    }
    return runs.length;
  };

  // header
  if (!sigs.imports.find(x => x.kind === 'memory')) throw new Error('wasm-replay: module imports no memory');
  w(L.MAGIC); w(L.VERSION); w(memory.buffer.byteLength / 65536); w(opts.maxPages || 32768);
  w(sigs.funcImports.length); w(sigs.exports.length); w(wasmBytes.length); w(L.fnvBytes(wasmBytes));

  let depth = 0; // wasm frames active, all instances
  let inHost = false; // inside a recorded import's host function
  let finished = false;
  // Window mode (opts.from > 0): nothing is logged or scanned until run.js's
  // batch `from` starts; there a SNAP carries memory + every mutable global
  // (the module must be gexport.js output). opts.to ends the log at batch `to`.
  const from = opts.from | 0, to = opts.to | 0;
  let active = from === 0;
  const instances = []; // index = instance id -> native exports
  const live = () => active && !finished;

  const wrapImports = (host, inst) => {
    sigs.funcImports.forEach((imp, id) => {
      if (imp.module !== 'host') throw new Error(`wasm-replay: import module ${imp.module}`);
      const fn = host[imp.name];
      if (typeof fn !== 'function') return; // instantiate will complain, not us
      const writes = syncImports === 'all' || (syncImports === 'writers' && writers.has(imp.name));
      // opts.scanWriters: only these writer imports use the scan ranges
      const ranged = !opts.scanWriters || !opts.scanWriters.length || opts.scanWriters.includes(imp.name);
      host[imp.name] = function (...args) {
        // inHost: a host function calling another instance's (wrapped) host
        // function directly is not a wasm crossing -- a thread's host object
        // delegates to main's for process-wide services.
        if (!live() || inHost) return fn.apply(this, args);
        stats.icalls++;
        stats.importCounts.set(imp.name, (stats.importCounts.get(imp.name) || 0) + 1);
        if (writes) scan(false, ranged);
        w(L.T_ICALL); w(id); w(inst);
        for (let i = 0; i < imp.params.length; i++) val(imp.params[i], args[i]);
        let r;
        inHost = true;
        try { r = fn.apply(this, args); } catch (e) { inHost = false; if (writes) scan(true, ranged); if (live()) w(L.T_ITHROW); throw e; }
        inHost = false;
        if (!live()) return r; // finish() ran inside the call
        if (writes && scan(true, ranged)) {
          stats.writersSeen.set(imp.name, (stats.writersSeen.get(imp.name) || 0) + 1);
        }
        w(L.T_IRET);
        if (imp.results.length === 1) { r = coerce(imp.results[0], r); val(imp.results[0], r); }
        else if (imp.results.length > 1) throw new Error(`wasm-replay: multi-value import ${imp.name}`);
        return r;
      };
    });
    return host;
  };

  const wrapExports = (native, inst) => {
    const exports = {};
    sigs.exports.forEach((ex, id) => {
      const fn = native[ex.name];
      if (ex.kind !== 'func') { exports[ex.name] = fn; return; }
      if (ex.params.some(t => t === 0x7b) || ex.results.some(t => t === 0x7b)) { exports[ex.name] = fn; return; }
      const scans = syncExports === 'all' || (syncExports === 'heavy' && (heavy.has(ex.name) || !light.test(ex.name)));
      exports[ex.name] = function (...args) {
        if (!live()) return fn.apply(this, args);
        stats.xcalls++;
        stats.exportCounts.set(ex.name, (stats.exportCounts.get(ex.name) || 0) + 1);
        if (scans) scan(true);
        w(L.T_XCALL); w(id); w(inst);
        const conv = ex.params.map((t, i) => coerce(t, args[i]));
        for (let i = 0; i < ex.params.length; i++) val(ex.params[i], conv[i]);
        depth++;
        const wasHost = inHost;
        inHost = false;
        let r;
        try { r = fn.apply(this, conv); } catch (e) { depth--; inHost = wasHost; if (live()) { if (scans) scan(false); w(L.T_XTHROW); } throw e; }
        depth--;
        inHost = wasHost;
        if (!live()) return r;
        if (scans) scan(false);
        w(L.T_XRET);
        if (ex.results.length === 1) val(ex.results[0], r);
        else if (ex.results.length > 1) ex.results.forEach((t, i) => val(t, r[i]));
        return r;
      };
    });
    return exports;
  };

  // Instantiate one instance (main first) with recording wrappers on both
  // sides. Returns { exports } like a WebAssembly.Instance.
  const instantiate = (module, imports) => {
    const inst = instances.length;
    wrapImports(imports.host, inst);
    if (live()) { scan(true); w(L.T_INST); w(inst); }
    const native = new WebAssembly.Instance(module, imports);
    if (live()) scan(false);
    instances.push(native.exports);
    return { exports: wrapExports(native.exports, inst) };
  };

  const snapshot = () => {
    if (depth) throw new Error('wasm-replay: snapshot inside a wasm call');
    const t0 = performance.now();
    const gl = sigs.globals.filter(g => g.mutable);
    w(L.T_SNAP); w(instances.length); w(gl.length);
    for (const native of instances) {
      for (const g of gl) {
        const obj = native['__wrg' + g.index];
        if (!obj) throw new Error(`wasm-replay: global ${g.index} not exported; record with a gexport.js module`);
        w(g.index); w(g.type); val(g.type, obj.value);
      }
    }
    const u32 = new Uint32Array(memory.buffer);
    const PW = L.PAGE / 4;
    const pages = [];
    for (let pg = 0; pg < u32.length / PW; pg++) {
      const base = pg * PW;
      for (let k = 0; k < PW; k++) if (u32[base + k]) { pages.push(pg); break; }
    }
    w(pages.length);
    for (const pg of pages) {
      w(pg);
      const base = pg * PW;
      for (let k = 0; k < PW; k++) w(u32[base + k]);
    }
    mem.copy(shadow); // the replay's memory equals ours from here
    stats.snapPages = pages.length;
    stats.snapInstances = instances.length;
    stats.snapMs = Math.round(performance.now() - t0);
  };
  const mark = (kind, value) => {
    if (finished) return;
    if (!active && kind === L.MARK_BATCH && value === from) { active = true; snapshot(); }
    if (!active) return;
    w(L.T_MARK); w(kind); w(value);
    if (to && kind === L.MARK_BATCH && value === to) finish();
  };
  const finish = () => {
    if (finished) return;
    if (!active) { finished = true; flush(); fs.closeSync(fd); stats.error = `window start batch ${from} never reached`; return; }
    if (depth) stats.error = `finished with ${depth} wasm frames active; the log cannot be replayed to its end`;
    scan(true);
    const u32 = new Uint32Array(memory.buffer);
    const [h1, h2] = L.hashWords(u32, 0, u32.length);
    w(L.T_HASH); w(h1); w(h2);
    if (opts.guest) {
      const g = opts.guest;
      const spans = L.spansOutside(mem.length, g.exclude || []);
      const glob = (g.globals || []).map(idx => {
        const d = sigs.globals.find(x => x.index === idx && x.mutable);
        if (!d) throw new Error(`wasm-replay: guest global ${idx} is not a mutable global`);
        return d;
      });
      const getters = (g.getters || []).map(nm => ({ nm, id: sigs.exports.findIndex(e => e.kind === 'func' && e.name === nm) }))
        .filter(x => x.id >= 0 && sigs.exports[x.id].params.length === 0 && sigs.exports[x.id].results.length === 1 &&
          sigs.exports[x.id].results[0] === 0x7f);
      const extra = [];
      for (const native of instances) {
        for (const x of getters) extra.push(native[x.nm]() | 0);
        for (const d of glob) extra.push(...L.valueWords(d.type, native['__wrg' + d.index].value));
      }
      const [g1, g2] = L.hashSpans(u32, spans, extra);
      w(L.T_GHASH); w(spans.length / 2);
      for (const v of spans) w(v);
      w(glob.length); for (const d of glob) { w(d.index); w(d.type); }
      w(getters.length); for (const x of getters) w(x.id);
      w(g1); w(g2);
      stats.ghash = { hash: [g1, g2], spans: spans.length / 2, hashedBytes: spans.reduce((a, v, k) => a + (k & 1 ? v : -v), 0),
        globals: glob.map(d => d.index), getters: getters.map(x => x.nm), excludedRegions: g.names || null };
    }
    if (opts.pageHashes) {
      // debugging aid: one hash per 4 KB page, for `replay --pages=` to
      // name the pages a replay got wrong
      const PW = L.PAGE / 4, ph = new Uint32Array(u32.length / PW);
      for (let pg = 0; pg < ph.length; pg++) ph[pg] = L.hashWords(u32, pg * PW, pg * PW + PW)[0];
      fs.writeFileSync(file + '.pages', Buffer.from(ph.buffer));
      // and the final bytes of every nonzero page (pageIdx + 4 KB each)
      const parts = [];
      for (let pg = 0; pg < ph.length; pg++) {
        let nz = false;
        for (let k = pg * PW, e = k + PW; k < e; k++) if (u32[k]) { nz = true; break; }
        if (!nz) continue;
        const hdr = Buffer.alloc(4); hdr.writeUInt32LE(pg);
        parts.push(hdr, Buffer.from(mem.buffer, pg * L.PAGE, L.PAGE));
      }
      fs.writeFileSync(file + '.final', Buffer.concat(parts));
    }
    w(L.T_END);
    flush();
    fs.closeSync(fd);
    finished = true;
    stats.hash = [h1, h2];
    if (workers) { Atomics.store(ctl, 0, -1); Atomics.notify(ctl, 0); workers = null; }
  };
  const report = () => ({
    sync, syncExports, syncImports, writers: [...writers], heavy: [...heavy], diffs: stats.diffs, absorbs: stats.absorbs,
    scanMs: Math.round(stats.scanMs), memRuns: stats.memRuns, memBytes: stats.memBytes,
    icalls: stats.icalls, xcalls: stats.xcalls, hash: stats.hash, ghash: stats.ghash || null, error: stats.error,
    from, to, instances: instances.length, snapInstances: stats.snapInstances,
    snapPages: stats.snapPages, snapMs: stats.snapMs,
    importsThatWrote: Object.fromEntries(stats.writersSeen),
    // 64 KB chunk -> MEM runs logged there: '--replay-scan-ranges=' input
    writtenChunks: Object.fromEntries([...stats.writtenChunks].sort((a, b) => a[0] - b[0]).map(([c, n]) => [`0x${(c * CHUNK).toString(16)}`, n])),
    scanRanges: onlyChunks ? onlyChunks.length : null,
    importCounts: Object.fromEntries([...stats.importCounts].sort((a, b) => b[1] - a[1])),
    exportCounts: Object.fromEntries([...stats.exportCounts].sort((a, b) => b[1] - a[1])),
  });
  return { instantiate, mark, finish, report, get depth() { return depth; } };
}

module.exports = { create };
