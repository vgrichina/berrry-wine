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
//     every opts.segmentBytes ->  SEG n, continue in FILE.s<n> (default 256 MB,
//                                 0 = one file; log-format.js "Segments")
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
//   'exports'  (default) export calls as above; every import NOT in the pure
//              list (PURE_IMPORTS + opts.pure, minus opts.writers) is scanned
//              (absorb before, diff after). A pure import is a frequent one
//              that only returns a value; it is still probed -- scanned on
//              its first PROBE_FIRST calls and on every power-of-two call --
//              and a probe that sees a write makes it a writer for the rest of
//              the recording (report().promotedWriters names it: fix the list).
//              An import nobody listed is therefore scanned, not trusted:
//              a new writer costs recording time, never a wrong replay.
//              (--replay-sync-imports=writers is the old opt-in policy: only
//              KNOWN_WRITERS + opts.writers are scanned.)
//   'heavy'    as 'exports', but exports matching opts.light (a RegExp,
//              default LIGHT: plain state getters such as get_blocks_now,
//              called ~10^4 times a batch) do not scan; opts.heavy names
//              force-scanned ones anyway. A host write that a light export
//              reads before the next scanned crossing is missed (and caught by
//              the replay's checks); everything else lands in time.
//   'none'     no scans after SNAP: counts crossings and log size only.
//              Observed MARKs and END still publish pending host bytes.
//
// opts.completeEffects=true overrides the crossing policies conservatively:
// imports/nested exports/unproved bodies use complete memory synchronization.
// In MARK-only mode an outer export's binary-proved complete read+write
// footprint can bound pre-diff and post-absorb. Use recorder.compileModule()
// for the actual module passed to
// instantiate(); every other Module object falls back to full synchronization.
// No range, allocator contract, export name or pure-import label is authority.
// Complete mode defaults to full-state crossing observers: these read EVERY
// byte, so an unknown outside host alias requires a full pre-diff/post-absorb.
// completeEffectsObservers=marks explicitly describes a MARK-only observer
// scope; its bounded crossings are not full-state crossing qualification.
// completeEffectsSerializedWriters=true additionally declares sole synchronous
// writer custody for the whole call. A privately bound binary read-only export
// can then reuse its full before-scan shadow on successful return. Every entry
// still scans ALL bytes (including arbitrary retained Host aliases); traps,
// unknown bodies and reentrant imports retain the ordinary full after scan.
//
// Instances. Each guest thread is its own instance on the shared memory, so
// every ICALL/XCALL names its instance (0 = main, then creation order). A
// replay instantiates them in the same order.
'use strict';
const fs = require('fs');
const WasmSigs = require('./wasm-sigs.js');
const L = require('./log-format.js');
const firstDifference = require('./first-difference.js');
const visitDirtyChunks = require('./dirty-chunks.js');
const { isEmptyService } = require('../../lib/midi-service-write-set.js');

const CHUNK = 65536;
const MEM_CHUNK = 16 << 20; // bytes of host writes per MEM event
// ReadFile destinations can change after calibration. Its buffer and count
// pointers are guest addresses, potentially sparse, not linear-memory offsets.
// Scan the whole memory even for partial/error/pending reads and their aliases.
const FILE_READ_WRITERS = ['fs_read_file_result', 'fs_read_file', 'fs_read_file_at'];
const KNOWN_WRITERS = ['get_window_rect', ...FILE_READ_WRITERS, 'fs_seek_result', 'fs_create_file_result',
  'fs_close_handle', 'wait_single', 'set_event', 'create_event', 'gpu_stream_kick', 'fs_file_size_result',
  'midi_stream_service'];
// Imports called thousands of times a batch on gameplay routes (the
// importCounts of the h2/h3/ra/sc/spel recordings) whose host functions only
// return a value or read guest memory. Each was read in lib/ (2026-12-01);
// the probes re-check them on every recording. Not here on purpose:
// midi_stream_service (completing a stream buffer sets MHDR_DONE in the
// guest's MIDIHDR) and wall_clock (fills a SYSTEMTIME).
const PURE_IMPORTS = ['math_atan2', 'math_cos', 'math_log2', 'math_pow', 'math_pow2', 'math_sin', 'math_tan',
  'get_ticks', 'real_time_ms', 'entropy_u32', 'get_async_key_state', 'get_key_down_state', 'get_mouse_position',
  'get_mouse_buttons', 'get_mouse_buttons_live', 'check_input', 'check_input_token', 'check_input_hwnd',
  'check_input_lparam', 'check_input_wparam', 'input_pump_idle', 'voice_get_pos', 'voice_is_playing',
  'voice_refresh_ring', 'voice_set_volume_db', 'voice_set_pan', 'voice_set_freq', 'midi_out_short_msg',
  'dx_trace', 'gdi_surface_create', 'gdi_surface_attach', 'gdi_surface_upload', 'gdi_surface_delete',
  'invalidate', 'invalidate_frame', 'paint_begin', 'paint_end', 'get_window_client_size', 'get_window_info',
  'get_screen_size', 'get_thread_locale', 'foreground_window', 'suspend_thread', 'resume_thread', 'process_ctl',
  'log', 'log_i32', 'log_block', 'log_eip', 'log_api_exit'];
const PROBE_FIRST = 4;
const LIGHT = /^(get_|has_|wnd_lookup_|is_|svc_)/;

function describeFailure(error) {
  try { return String(error?.message ?? error); }
  catch (_) { return '<unprintable thrown value>'; }
}

// Keep synchronous construction compatible. A caller with an async finalizer
// can retain the failed owner before the original exception leaves create().
// Rollback starts immediately either way; its Workers stay referenced until
// actual exit events arrive. A failed constructor never flushes a valid END.
function create(opts, onConstructionFailure) {
  if (onConstructionFailure !== undefined && typeof onConstructionFailure !== 'function')
    throw new TypeError('wasm-replay: construction failure owner must be a function');
  const resources = [];
  try {
    const recorder = createRecorder(opts, resource => resources.push(resource));
    resources.length = 0;
    return recorder;
  } catch (error) {
    const cleanupErrors = [];
    const retiredReports = {};
    let complete = false, closing;
    const secondary = (name, failure) => {
      cleanupErrors.push({ resource: name, error: describeFailure(failure) });
      try { console.error('[wasm-replay] constructor cleanup failed:', failure); }
      catch (loggingError) {
        // A broken diagnostic sink must not stop later resource retirement or
        // replace the constructor exception. Retain its own failure in report.
        cleanupErrors.push({ resource: 'diagnostic logger', error: describeFailure(loggingError) });
      }
    };
    const cleanup = (async () => {
      let cleanupFailed = false;
      for (const resource of [...resources].reverse()) {
        try { await resource.close(); }
        catch (failure) { cleanupFailed = true; secondary(resource.name, failure); }
        try { Object.assign(retiredReports, resource.report?.()); }
        catch (failure) {
          cleanupFailed = true;
          secondary(resource.name + ' report', failure);
        }
      }
      // Final rows contain no Worker or memory references. Once every cleanup
      // succeeded, a retained failure report must not pin the recorder's buffers.
      // On cleanup failure retain ownership rather than claim those resources
      // were safely released.
      if (!cleanupFailed) resources.length = 0;
      complete = true;
    })();
    const failed = {
      close() {
        if (!closing) closing = cleanup.then(() => { throw error; });
        return closing;
      },
      report() {
        const reports = { ...retiredReports };
        for (const resource of resources) {
          try { Object.assign(reports, resource.report?.()); }
          catch (failure) { reports[resource.name + 'ReportError'] = describeFailure(failure); }
        }
        return { ...reports, finished: false, constructionFailed: true,
          error: describeFailure(error), scannerRows: (reports.scannerRows || []).map(row => ({ ...row })),
          constructionCleanup: { complete, errors: cleanupErrors.map(row => ({ ...row })) } };
      },
    };
    try { onConstructionFailure?.(failed); }
    catch (failure) { secondary('failure owner callback', failure); }
    throw error;
  }
}

function createRecorder(opts, ownConstructionResource) {
  const sparseSnapshotShadow = opts.snapshotShadow === 'sparse-zero-pages';
  if (opts.snapshotShadow !== undefined && !sparseSnapshotShadow)
    throw new Error('wasm-replay: invalid snapshot shadow initialization');
  if (sparseSnapshotShadow && !((opts.from | 0) > 0 && opts.completeEffects === true &&
      opts.completeEffectsSerializedWriters === true))
    throw new Error('wasm-replay: sparse snapshot shadow needs a future complete exclusive snapshot');
  const { file, memory } = opts;
  if (opts.boundaryGlobalsCompression &&
      (opts.boundaryGlobalsCompression !== 'gzip' || !opts.boundaryGlobals))
    throw new Error('wasm-replay: unsupported boundary globals compression or absent path');
  // Parse and compile one private byte snapshot for complete authority.
  const wasmBytes = opts.completeEffects === true ? Buffer.from(opts.wasmBytes) : opts.wasmBytes;
  // The engine imports a Memory's internal data, not an overridable JS
  // .buffer property. Complete authority must scan that same native buffer.
  const nativeBuffer = opts.completeEffects === true
    ? Object.getOwnPropertyDescriptor(WebAssembly.Memory.prototype, 'buffer').get : null;
  const memoryBuffer = nativeBuffer ? () => nativeBuffer.call(memory) : () => memory.buffer;
  const scanTimeoutMs = opts.scanTimeoutMs === undefined ? 30000 : opts.scanTimeoutMs;
  const joinTimeoutMs = opts.joinTimeoutMs === undefined ? 5000 : opts.joinTimeoutMs;
  for (const bound of [scanTimeoutMs, joinTimeoutMs])
    if (!Number.isSafeInteger(bound) || bound <= 0) throw new Error('wasm-replay: invalid scanner timeout');
  const sync = opts.sync || 'exports';
  const PRESET = { all: ['all', 'all'], exports: ['all', 'impure'], heavy: ['heavy', 'impure'], none: ['none', 'none'] };
  if (!PRESET[sync]) throw new Error(`wasm-replay: --replay-sync=${sync}?`);
  const syncExports = opts.syncExports || PRESET[sync][0];
  const syncImports = opts.syncImports || PRESET[sync][1];
  if (!['all', 'heavy', 'ranges', 'none'].includes(syncExports)) throw new Error(`wasm-replay: --replay-sync-exports=${syncExports}?`);
  if (!['all', 'impure', 'writers', 'none'].includes(syncImports)) throw new Error(`wasm-replay: --replay-sync-imports=${syncImports}?`);
  // Explicit bounded export synchronization, including exports nested inside
  // imports. Round outward to the same 64 KB chunks used by import scans.
  // Reject malformed/empty bounds rather than silently recording no writes.
  let exportChunks = opts.exportScanRanges && opts.exportScanRanges.length ? (() => {
    const chunks = new Set();
    for (const range of opts.exportScanRanges) {
      if (!Array.isArray(range) || range.length !== 2 || !range.every(Number.isSafeInteger) ||
          range[0] < 0 || range[1] <= range[0] || range[1] > memoryBuffer().byteLength)
        throw new Error('wasm-replay: invalid --replay-export-scan-ranges (expected in-memory LO-HI byte ranges)');
      for (let c = Math.floor(range[0] / CHUNK); c * CHUNK < range[1]; c++) chunks.add(c);
    }
    return [...chunks].sort((a, b) => a - b);
  })() : null;
  if (syncExports === 'ranges' && !exportChunks) throw new Error('wasm-replay: --replay-sync-exports=ranges requires --replay-export-scan-ranges');
  // KNOWN_WRITERS are always writers on top of opts.writers: the host imports
  // calibrated (sync 'all') to write guest or emulator memory on gameplay
  // routes. fs_close_handle clears a SYNC_TABLE slot (StarCraft), the event
  // and wait imports update sync objects, gpu_stream_kick writes the GPS
  // ring's consumer state (Spelunky Classic), fs_file_size_result stores the
  // size through a pointer (Red Alert, batch 3144). Under 'impure' they matter
  // only as removals from the pure list; under 'writers' they are the list.
  const writers = new Set([...KNOWN_WRITERS, ...(opts.writers || [])]);
  const pure = new Set([...PURE_IMPORTS, ...(opts.pure || [])].filter(n => !writers.has(n)));
  const probe = opts.probe !== false;
  const promoted = new Map(); // pure import -> the call whose probe saw it write
  const heavy = new Set(opts.heavy || []);
  // svc_ exports are the service-clock getters (svc_flush is called every
  // block on some routes); scanning around each made recordings scan-bound
  // (StarCraft: 165 scanned exports a batch, 24 s a batch).
  const light = opts.light || LIGHT;
  const sigs = WasmSigs.parse(wasmBytes);
  // Complete-effects mode has no caller range/pure-import authority. A proof
  // belongs only to a module compiled by this recorder from its private bytes,
  // and to the exact memory imported by each actual instance. Unknowns use all.
  const completeEffects = opts.completeEffects === true
    ? require('./complete-effects.cjs').create(wasmBytes, memory, {readonlyReturns:
      opts.completeEffectsSerializedWriters === true &&
      (!opts.completeEffectsObservers || opts.completeEffectsObservers === 'crossings'),
      zeroAtomicReturns: opts.completeEffectsZeroAtomicReturns === true}) : null;
  const completeEffectsObservers = opts.completeEffectsObservers || 'crossings';
  if (opts.completeEffectsSerializedWriters !== undefined &&
      typeof opts.completeEffectsSerializedWriters !== 'boolean')
    throw new Error('wasm-replay: boolean serialized writer custody required');
  const readonlyAbsorb = !!completeEffects && completeEffectsObservers === 'crossings' &&
    opts.completeEffectsSerializedWriters === true;
  if (opts.completeEffectsZeroAtomicReturns !== undefined && typeof opts.completeEffectsZeroAtomicReturns !== 'boolean')
    throw new Error('wasm-replay: boolean zero-atomic return option required');
  if (opts.completeEffectsZeroAtomicReturns === true && !readonlyAbsorb)
    throw new Error('wasm-replay: zero-atomic returns require complete crossings and serialized writer custody');
  if (completeEffects && !['crossings', 'marks'].includes(completeEffectsObservers))
    throw new Error('wasm-replay: invalid complete-effects observer scope');
  if (opts.pageObserver !== undefined && (typeof opts.pageObserver !== 'string' ||
      !completeEffects || completeEffectsObservers !== 'crossings'))
    throw new Error('wasm-replay: page observer requires complete crossing observations and a native library path');
  // No diagnostic buffer, clock reads, logging or per-call tokens unless armed.
  // Descriptor SABs can be transferred to a reader that runs while we block.
  const progress = opts.progress === true ? require('./progress.js').create(sigs) : null;
  // Optional allocator contract: alloc(size)->guest pointer, map(pointer)->
  // linear-memory byte offset. Follow BOTH observed mapping endpoints before
  // extending the bounded scan. No guest calls or guessed address arithmetic.
  const allocationMap = completeEffects ? null : opts.exportAllocationMap;
  if (allocationMap) {
    const names = allocationMap.allocators;
    if (syncExports !== 'ranges' || !Array.isArray(names) || !names.length ||
        names.some(n => typeof n !== 'string') || typeof allocationMap.map !== 'string')
      throw new Error('wasm-replay: invalid export allocation map (requires ranges and allocator/map names)');
    for (const name of [...names, allocationMap.map]) {
      const ex = sigs.exports.find(e => e.kind === 'func' && e.name === name);
      if (!ex || ex.params.length !== 1 || ex.params[0] !== 0x7f || ex.results.length !== 1 || ex.results[0] !== 0x7f)
        throw new Error('wasm-replay: export allocation map requires (i32)->i32 export ' + name);
    }
    if (names.includes(allocationMap.map)) throw new Error('wasm-replay: allocation and map exports must differ');
  }
  const allocationChunks = new Set(exportChunks || []);
  const pendingAllocations = new Map(), allocationEndpoints = new Map();
  let mappedAllocations = 0;
  const unbaselinedChunks = new Set();
  const forgetAllocation = block => {
    pendingAllocations.delete(block.guest);
    for (const ptr of new Set([block.guest, block.guest + block.bytes - 1])) {
      const blocks = allocationEndpoints.get(ptr);
      if (blocks) { blocks.delete(block); if (!blocks.size) allocationEndpoints.delete(ptr); }
    }
  };
  const observeAllocation = (name, args, result) => {
    if (!allocationMap) return;
    if (allocationMap.allocators.includes(name) && (result >>> 0)) {
      const guest = result >>> 0, bytes = args[0] >>> 0;
      if (!bytes || bytes > mem.length || guest + bytes - 1 > 0xffffffff)
        throw new Error('wasm-replay: invalid observed allocation size');
      if (pendingAllocations.has(guest)) forgetAllocation(pendingAllocations.get(guest));
      const block = { guest, bytes };
      pendingAllocations.set(guest, block);
      for (const ptr of new Set([guest, guest + bytes - 1])) {
        if (!allocationEndpoints.has(ptr)) allocationEndpoints.set(ptr, new Set());
        allocationEndpoints.get(ptr).add(block);
      }
    }
    if (name !== allocationMap.map) return;
    const ptr = args[0] >>> 0;
    for (const block of [...(allocationEndpoints.get(ptr) || [])]) {
      if (ptr === block.guest) block.lo = result >>> 0;
      if (ptr === block.guest + block.bytes - 1) block.last = result >>> 0;
      if (block.lo === undefined || block.last === undefined) continue;
      if (!block.lo || block.lo + block.bytes > mem.length || block.last !== block.lo + block.bytes - 1)
        throw new Error('wasm-replay: observed allocation is not contiguous in memory');
      let added = false;
      for (let k = Math.floor(block.lo / CHUNK); k * CHUNK < block.lo + block.bytes; k++) {
        if (!allocationChunks.has(k)) { allocationChunks.add(k); unbaselinedChunks.add(k); added = true; }
      }
      // The allocator may have stored outside the previous coverage. Neither
      // its old shadow nor current bytes are a valid diff baseline: the host
      // may already have restored bytes equal to that stale shadow. Emit the
      // complete newly proven chunks at the next host-to-Wasm boundary. Do not
      // absorb here, which would discard pending host writes between maps.
      if (added) exportChunks = [...allocationChunks].sort((a, b) => a - b);
      mappedAllocations++;
      forgetAllocation(block);
    }
  };
  // Segments (log-format.js): FILE, then FILE.s1, FILE.s2, ... A new one
  // starts at the next event once this one holds segmentBytes; 0 = one file.
  // opts.version 2: the one-file v2 layout (inline SNAP pages, unbounded MEM
  // events, no segments) for a replayer that predates v3; the tests use it
  // to make the "old log" that `wasm-replay.js split` converts.
  const legacy = opts.version === 2;
  const compression = opts.compression || 'none';
  if (!['none', 'gzip'].includes(compression)) throw new Error('wasm-replay: unknown compression ' + compression);
  if (compression === 'gzip' && (legacy || opts.pageHashes)) throw new Error('wasm-replay: gzip requires v3 and no pageHashes raw diagnostics');
  if (opts.outputBudget !== undefined && compression !== 'gzip') throw new Error('wasm-replay: outputBudget requires gzip');
  if (opts.snapshotGzipDictionary !== undefined && compression !== 'gzip') throw new Error('wasm-replay: snapshotGzipDictionary requires gzip');
  let fd, outputClosed = false;
  const output = compression === 'gzip' ? new (require('./gzip-transport.cjs').GzipTransport)(file,
    { outputBudget: opts.outputBudget, snapshotDictionary: opts.snapshotGzipDictionary }) : fs;
  ownConstructionResource({ name: 'output', close() {
    if (compression === 'gzip') output.abort();
    else if (fd !== undefined) output.closeSync(fd);
    outputClosed = true;
  }, report: () => ({ outputClosed }) });
  if (opts.version !== undefined && !legacy && opts.version !== L.VERSION) throw new Error(`wasm-replay: cannot record WARP v${opts.version}`);
  const memChunk = legacy ? Infinity : MEM_CHUNK;
  const segmentBytes = legacy ? 0 : opts.segmentBytes === undefined ? L.DEFAULT_SEGMENT_BYTES : Math.max(0, Math.floor(+opts.segmentBytes) || 0);
  // a stale chain from an earlier recording at this path would be misleading
  if (compression === 'none') for (let k = 1; fs.existsSync(L.segmentPath(file, k)); k++) fs.unlinkSync(L.segmentPath(file, k));
  fd = output.openSync(file, 'w');
  let segment = 0, segWritten = 0, totalBytes = 0;
  const buf = new Uint32Array(1 << 20);
  let n = 0;
  const f64 = new Float64Array(1), f64w = new Uint32Array(f64.buffer);
  const f32 = new Float32Array(1), f32w = new Uint32Array(f32.buffer);
  const flush = () => {
    const stage = progress && progress.begin('buffered-write', n * 4);
    try {
    if (n) output.writeSync(fd, Buffer.from(buf.buffer, 0, n * 4));
    segWritten += n * 4; totalBytes += n * 4;
    n = 0;
    if (progress) progress.end(stage);
    } catch (error) {
      if (progress) progress.end(stage, 'throw');
      throw error;
    }
  };
  const w = v => { if (n === buf.length) flush(); buf[n++] = v >>> 0; };
  const words = u32 => {
    for (let k = 0; k < u32.length;) {
      if (n === buf.length) flush();
      const m = Math.min(u32.length - k, buf.length - n);
      buf.set(u32.subarray(k, k + m), n);
      n += m; k += m;
    }
  };
  let wasmFnv = 0;
  // Every event starts here: past the segment size, end this file with SEG
  // and continue in the next one.
  const tag = t => {
    if (segmentBytes && t !== L.T_END && segWritten + n * 4 >= segmentBytes) {
      segment++;
      w(L.T_SEG); w(segment);
      flush();
      output.closeSync(fd);
      fd = output.openSync(L.segmentPath(file, segment), 'w');
      segWritten = 0;
      w(L.SEG_MAGIC); w(segment); w(wasmFnv);
    }
    w(t);
  };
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
      case 0x7f: return v | 0;
      case 0x7e: return BigInt.asIntN(64, v);
      case 0x7d: return Math.fround(v);
      case 0x7c: return +v;
    }
    throw new Error(`wasm-replay: cannot coerce type 0x${t.toString(16)}`);
  };

  const mem = Buffer.from(memoryBuffer());
  // replay memory starts zeroed too; shared so scan workers can read it
  const shadowBuf = new SharedArrayBuffer(mem.length);
  const shadow = Buffer.from(shadowBuf);
  let pageObserver = null;
  // Only install after an exact full baseline. A shared buffer or unsupported
  // platform retains the original full comparison at every crossing. This is
  // independent of binary footprints: ANY actual host alias must be visible.
  const startPageObserver = () => {
    if (opts.pageObserver && !pageObserver)
      pageObserver = require('./page-observer.cjs').create(memory, mem, opts.pageObserver);
  };
  const stats = { diffs: 0, absorbs: 0, memEvents: 0, memRuns: 0, memBytes: 0, scanMs: 0,
    provedExports: 0, fullEffectExports: 0, readonlyAbsorbs: 0, identityAbsorbs: 0,
    icalls: 0, xcalls: 0, probes: 0, emptyMidiCalls: 0, writersSeen: new Map(), writtenChunks: new Map(), importCounts: new Map(), exportCounts: new Map() };

  // Which 64 KB chunks differ. With opts.scanThreads > 0 the search runs on
  // that many worker threads (a 512 MB compare is ~70-100 ms on one core,
  // and the recorder does two per synced crossing).
  const nChunks = mem.length / CHUNK;
  // ArrayBuffers are cloned by worker transport. Use the actual live bytes
  // serially in complete mode if the imported memory is not shared.
  const nThreads = completeEffects && !(memoryBuffer() instanceof SharedArrayBuffer) ? 0
    : opts.scanThreads === undefined ? 4 : opts.scanThreads | 0;
  let workers = null, ctl = null, flags = null;
  const scannerRows = [], scannerJoins = [];
  let scannerFailure = null, stoppingScanners = false;
  const stopScanners = () => {
    if (!ctl || stoppingScanners) return;
    stoppingScanners = true;
    Atomics.store(ctl, 0, -1); Atomics.notify(ctl, 0);
  };
  ownConstructionResource({ name: 'scanners', async close() {
    stopScanners();
    const all = workers || [];
    for (const worker of all) worker.ref();
    let timer;
    try {
      const joined = Promise.all(scannerJoins);
      const timedOut = await Promise.race([joined.then(() => false),
        new Promise(resolve => { timer = setTimeout(() => resolve(true), joinTimeoutMs); })]);
      if (timedOut) {
        await Promise.all(all.map((worker, i) => {
          if (scannerRows[i].joined) return;
          scannerRows[i].terminated = true;
          return worker.terminate();
        }));
        await joined;
        throw new Error('wasm-replay: constructor scanner exit join deadline');
      }
      if (scannerFailure) throw scannerFailure;
    } finally { clearTimeout(timer); }
  }, report: () => ({ scannerRows: scannerRows.map(row => ({ ...row })) }) });
  if (nThreads > 0) {
    const { Worker } = require('worker_threads');
    const ctlBuf = new SharedArrayBuffer(16 + nChunks * 4);
    ctl = new Int32Array(ctlBuf, 0, 4);
    if (progress) {
      progress.descriptor.scanner = ctlBuf;
      progress.descriptor.workerCount = nThreads;
    }
    flags = new Int32Array(ctlBuf, 16);
    workers = [];
    for (let t = 0; t < nThreads; t++) {
      const lo = Math.floor(nChunks * t / nThreads), hi = Math.floor(nChunks * (t + 1) / nThreads);
      const wk = new Worker(require('path').join(__dirname, 'scan-worker.js'),
        { workerData: { memBuf: memoryBuffer(), shadowBuf, ctlBuf, lo, hi, chunk: CHUNK } });
      const row = { threadId: wk.threadId, code: null, joined: false };
      scannerRows.push(row);
      scannerJoins.push(new Promise(resolve => {
        wk.once('error', error => { scannerFailure = error; });
        wk.once('exit', code => {
          row.code = code; row.joined = true;
          if (!stoppingScanners || code !== 0)
            scannerFailure ||= new Error('wasm-replay: scanner exited before successful retirement: ' + code);
          resolve(row);
        });
      }));
      wk.unref();
      workers.push(wk);
    }
  }
  // opts.scanRanges ([[lo, hi), ...] bytes): the scans around WRITER IMPORTS
  // compare only the 64 KB chunks those ranges touch, on this thread; export
  // scans have their own policy. File-read writers always retain full scans.
  // Take the ranges from a calibration's report().writtenChunks; another writer-import
  // write outside them is missed and the replay then fails its checks
  // (loudly, as for any miss).
  const onlyChunks = opts.scanRanges && opts.scanRanges.length ? (() => {
    const s = new Set();
    for (const [lo, hi] of opts.scanRanges) for (let c = Math.floor(lo / CHUNK); c * CHUNK < hi && c < nChunks; c++) s.add(c);
    return [...s].sort((a, b) => a - b);
  })() : null;
  const dirtyChunks = only => {
    const out = [];
    const chunks = Array.isArray(only) ? only : only ? onlyChunks :
      pageObserver ? pageObserver.candidates() : null;
    if (chunks) {
      for (const c of chunks) {
        const off = c * CHUNK;
        if (mem.compare(shadow, off, off + CHUNK, off, off + CHUNK) !== 0) out.push(c);
      }
      return out;
    }
    if (!workers) {
      visitDirtyChunks(mem, shadow, CHUNK, 0, nChunks, c => out.push(c));
      return out;
    }
    if (scannerFailure) throw scannerFailure;
    if (stoppingScanners || Atomics.load(ctl, 0) < 0)
      throw new Error('wasm-replay: scanners already stopped');
    Atomics.store(ctl, 1, 0);
    Atomics.add(ctl, 0, 1);
    Atomics.notify(ctl, 0);
    const waitStage = progress && progress.begin('scan-wait', Atomics.load(ctl, 0));
    const scanDeadline = performance.now() + scanTimeoutMs;
    for (;;) {
      const done = Atomics.load(ctl, 1);
      if (done === workers.length) break;
      const remaining = scanDeadline - performance.now();
      if (remaining <= 0 || Atomics.load(ctl, 0) < 0) {
        scannerFailure = new Error('wasm-replay: scanner completion refused (' + done + '/' + workers.length + ')');
        stopScanners();
        throw scannerFailure;
      }
      Atomics.wait(ctl, 1, done, Math.min(remaining, 1000));
    }
    if (progress) progress.end(waitStage);
    for (let c = 0; c < nChunks; c++) if (flags[c]) { out.push(c); flags[c] = 0; }
    return out;
  };

  // Compare memory with the shadow. emit=true logs changed runs as one MEM.
  const scan = (emit, only) => {
    if (completeEffects && memoryBuffer().byteLength !== mem.length)
      throw new Error('wasm-replay: complete-effects memory size changed');
    const stage = progress && progress.begin('scan', emit ? 1 : 0);
    try {
    const t0 = performance.now();
    const runs = [];
    const searchStage = progress && progress.begin('scan-search');
    const dirty = dirtyChunks(only);
    if (progress) progress.end(searchStage);
    const diffStage = progress && progress.begin('diff-copy', emit ? 1 : 0);
    // These chunks have no synchronized allocator baseline. A complete MEM
    // write preserves all current bytes, even equal-old-shadow restorations.
    // Absorbs never clear this obligation: only an emitted MEM establishes it.
    if (emit) for (const c of unbaselinedChunks) if (!dirty.includes(c)) dirty.push(c);
    for (const c of dirty) {
      const off = c * CHUNK;
      const end = off + CHUNK;
      // Absorbs need the exact shadow, but no byte-run boundaries. Keep any
      // allocator baseline obligation until an emitted MEM establishes it.
      if (!emit) {
        mem.copy(shadow, off, off, end);
        continue;
      }
      if (emit && unbaselinedChunks.delete(c)) {
        runs.push([off, end]);
        mem.copy(shadow, off, off, end);
        continue;
      }
      let i = off;
      while (i < end) {
        i = firstDifference(mem, shadow, i, end);
        if (i === end) break;
        let j = i + 1, gap = 0;
        while (j < end && gap < 16) { if (mem[j] === shadow[j]) gap++; else gap = 0; j++; }
        const runEnd = j - gap;
        runs.push([i, runEnd]);
        mem.copy(shadow, i, i, runEnd);
        i = j;
      }
    }
    stats.scanMs += performance.now() - t0;
    if (progress) progress.end(diffStage);
    if (emit) stats.diffs++; else stats.absorbs++;
    startPageObserver();
    if (!emit || !runs.length) { if (progress) progress.end(stage); return runs.length; }
    const bufferStage = progress && progress.begin('mem-buffer');
    for (const [a] of runs) { const c = Math.floor(a / CHUNK); stats.writtenChunks.set(c, (stats.writtenChunks.get(c) || 0) + 1); }
    // One MEM event per MEM_CHUNK bytes (a longer run is cut into pieces):
    // consecutive MEMs replay exactly as one, and a bounded event is what lets
    // a segment end near its size limit (see log-format.js "Segments").
    const pieces = [];
    for (const [a, b] of runs) for (let p = a; p < b; p += memChunk) pieces.push([p, Math.min(b, p + memChunk)]);
    for (let i = 0; i < pieces.length;) {
      let j = i, bytes = 0;
      while (j < pieces.length && (j === i || bytes + pieces[j][1] - pieces[j][0] <= memChunk)) { bytes += pieces[j][1] - pieces[j][0]; j++; }
      tag(L.T_MEM); w(j - i);
      stats.memEvents++;
      for (let k = i; k < j; k++) {
        const [a, b] = pieces[k], len = b - a;
        w(a); w(len);
        const padded = Buffer.alloc((len + 3) & ~3);
        shadow.copy(padded, 0, a, b);
        words(new Uint32Array(padded.buffer, padded.byteOffset, padded.length / 4));
      }
      i = j;
    }
    for (const [a, b] of runs) { stats.memRuns++; stats.memBytes += b - a; }
    if (progress) { progress.end(bufferStage); progress.end(stage); }
    return runs.length;
    } catch (error) {
      if (progress) progress.end(stage, 'throw');
      throw error;
    }
  };

  // header
  if (!sigs.imports.find(x => x.kind === 'memory')) throw new Error('wasm-replay: module imports no memory');
  w(L.MAGIC); w(legacy ? 2 : L.VERSION); w(memoryBuffer().byteLength / 65536); w(opts.maxPages || 32768);
  wasmFnv = L.fnvBytes(wasmBytes);
  w(sigs.funcImports.length); w(sigs.exports.length); w(wasmBytes.length); w(wasmFnv);

  let depth = 0; // wasm frames active, all instances
  let inHost = false; // inside a recorded import's host function
  // A full-scanned file read or pure-import probe in progress ({wrote}), else
  // null. Exports it calls are scanned fully even when light or bounded, so
  // their wasm stores (svc_flush from inside a host poll, StarCraft) are not
  // taken for the import's own writes and do not promote it.
  let probeCtx = null;
  let finished = false, finalMark = false, closing = null;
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
      const isPure = !completeEffects && syncImports === 'impure' && pure.has(imp.name);
      const always = !!completeEffects || syncImports === 'all' || (syncImports === 'writers' && writers.has(imp.name)) ||
        (syncImports === 'impure' && !isPure);
      // Calibration cannot bound future file buffers or byte-count outputs.
      const fullRead = FILE_READ_WRITERS.includes(imp.name);
      const fullMidi = imp.name === 'midi_stream_service';
      // opts.scanWriters: only these other writer imports use the scan ranges
      const ranged0 = !completeEffects && !fullRead && (!opts.scanWriters || !opts.scanWriters.length || opts.scanWriters.includes(imp.name));
      host[imp.name] = function (...args) {
        // inHost: a host function calling another instance's (wrapped) host
        // function directly is not a wasm crossing -- a thread's host object
        // delegates to main's for process-wide services.
        if (!live() || inHost) return fn.apply(this, args);
        const crossing = progress && progress.begin('crossing', 0, 'import', id, inst);
        let completed = false;
        try {
        stats.icalls++;
        const nth = (stats.importCounts.get(imp.name) || 0) + 1;
        stats.importCounts.set(imp.name, nth);
        // a pure import's probe: its first calls, then every power of two
        const probing = isPure && probe && !promoted.has(imp.name) && (nth <= PROBE_FIRST || (nth & (nth - 1)) === 0);
        // A live declaration applies only to the exact owning service, never
        // an import name, saved snapshot, decorator or forwarding thread host.
        const emptyMidi = !completeEffects && isEmptyService(fn, imp.name, memory);
        const inheritedMidi = !!(probeCtx && probeCtx.fullMidi);
        const writes = !emptyMidi && (always || probing || promoted.has(imp.name) || inheritedMidi);
        const ranged = ranged0 && !probing && !fullMidi && !inheritedMidi;
        if (emptyMidi && always) stats.emptyMidiCalls++;
        if (probing) stats.probes++;
        if (writes) scan(false, ranged);
        tag(L.T_ICALL); w(id); w(inst);
        for (let i = 0; i < imp.params.length; i++) val(imp.params[i], args[i]);
        let r;
        inHost = true;
        const outerProbe = probeCtx;
        const ctx = probing || ((fullRead || fullMidi || inheritedMidi) && writes)
          ? { wrote: false, fullMidi: (fullMidi || inheritedMidi) && writes } : null;
        probeCtx = ctx;
        const nativeStage = progress && progress.begin('native-call');
        try {
          r = fn.apply(this, args);
          // A host result's coercion is part of the import: its JS effects
          // must be published before the suspended Wasm consumer resumes.
          if (imp.results.length === 1) r = coerce(imp.results[0], r);
          else if (imp.results.length > 1) throw new Error(`wasm-replay: multi-value import ${imp.name}`);
        } catch (e) { if (progress) progress.end(nativeStage, 'throw'); inHost = false; probeCtx = outerProbe; if (writes) scan(true, ranged); if (live()) tag(L.T_ITHROW); throw e; }
        if (progress) progress.end(nativeStage);
        inHost = false;
        probeCtx = outerProbe;
        if (!live()) { completed = true; return r; } // finish() ran inside the call
        if (writes && (scan(true, ranged) || (ctx && ctx.wrote))) {
          stats.writersSeen.set(imp.name, (stats.writersSeen.get(imp.name) || 0) + 1);
          if (isPure && !promoted.has(imp.name)) promoted.set(imp.name, nth);
        }
        tag(L.T_IRET);
        if (imp.results.length === 1) val(imp.results[0], r);
        completed = true;
        return r;
        } finally { if (progress) progress.end(crossing, completed ? 'complete' : 'throw'); }
      };
    });
    return host;
  };

  const wrapExports = (native, inst, effectFor, isReadonly, isIdentity) => {
    const exports = {};
    sigs.exports.forEach((ex, id) => {
      const fn = native[ex.name];
      if (ex.kind !== 'func') { exports[ex.name] = fn; return; }
      if (ex.params.some(t => t === 0x7b) || ex.results.some(t => t === 0x7b)) { exports[ex.name] = fn; return; }
      const scans = syncExports === 'all' || syncExports === 'ranges' || (syncExports === 'heavy' && (heavy.has(ex.name) || !light.test(ex.name)));
      exports[ex.name] = function (...args) {
        if (!live()) return fn.apply(this, args);
        // ToNumber/ToBigInt can execute caller JS, including retained-alias
        // writes, nested exports and throws. Resolve exactly once BEFORE the
        // synchronization and XCALL, as the engine does before Wasm entry.
        const conv = ex.params.map((t, i) => coerce(t, args[i]));
        if (!live()) return fn.apply(this, conv);
        const crossing = progress && progress.begin('crossing', 0, 'export', id, inst);
        let completed = false;
        try {
        stats.xcalls++;
        stats.exportCounts.set(ex.name, (stats.exportCounts.get(ex.name) || 0) + 1);
        // Called from a full-scanned read or probe: pending host writes belong
        // to that import (and must reach nested consumers before entry), and
        // this export's own stores are absorbed after it
        const probed = probeCtx;
        const sc = !!completeEffects || scans || !!probed;
        // Full-scanned imports retain full nested scans. Otherwise bounded mode emits
        // host writes BEFORE entry and absorbs this export's stores on exit,
        // including throw paths, without changing any crossing in the log.
        // A nested/probed crossing selects the full range, even if its own
        // body could be bounded. Readonly return reuse below never removes
        // its full entry scan. Never absorb an outside chunk: pending host aliases in
        // it must survive until the next full consumer or observed MARK.
        const range = completeEffects
          ? (completeEffectsObservers === 'marks' && !probed && !depth && !inHost ? effectFor(ex.name) : undefined)
          : !probed && syncExports === 'ranges' ? exportChunks : null;
        if (completeEffects) {
          if (Array.isArray(range)) stats.provedExports++; else stats.fullEffectExports++;
        }
        if (sc && scan(true, range) && probed) probed.wrote = true;
        // Arguments have already been coerced; the exact synchronous body has
        // no imports or other writer. Do not retain this proof across calls.
        const staticReadonly = readonlyAbsorb && isReadonly(ex.name);
        const identityReturn = !staticReadonly && opts.completeEffectsZeroAtomicReturns === true && readonlyAbsorb && isIdentity(ex.name);
        const reuseAbsorb = staticReadonly || identityReturn;
        const callBuffer = reuseAbsorb ? memoryBuffer() : null;
        // A MIDI completion can notify a callback which enters another VM,
        // whose imports/exports may themselves write. Keep that whole nested
        // tree fully synchronized, including light exports and ranged imports.
        probeCtx = probed && probed.fullMidi ? probed : null;
        tag(L.T_XCALL); w(id); w(inst);
        for (let i = 0; i < ex.params.length; i++) val(ex.params[i], conv[i]);
        depth++;
        const wasHost = inHost;
        inHost = false;
        let r;
        const nativeStage = progress && progress.begin('native-call');
        try { r = fn.apply(this, conv); } catch (e) { if (progress) progress.end(nativeStage, 'throw'); depth--; inHost = wasHost; probeCtx = probed; if (live()) { if (sc) scan(false, range); tag(L.T_XTHROW); } throw e; }
        if (progress) progress.end(nativeStage);
        depth--;
        inHost = wasHost;
        probeCtx = probed;
        if (!live()) { completed = true; return r; }
        if (sc) {
          if (reuseAbsorb && callBuffer === memoryBuffer()) { if(identityReturn) stats.identityAbsorbs++; else stats.readonlyAbsorbs++; }
          else scan(false, range);
        }
        observeAllocation(ex.name, conv, r);
        tag(L.T_XRET);
        if (ex.results.length === 1) val(ex.results[0], r);
        else if (ex.results.length > 1) ex.results.forEach((t, i) => val(t, r[i]));
        completed = true;
        return r;
        } finally { if (progress) progress.end(crossing, completed ? 'complete' : 'throw'); }
      };
    });
    return exports;
  };

  // Instantiate one instance (main first) with recording wrappers on both
  // sides. Returns { exports } like a WebAssembly.Instance.
  const instantiate = (module, imports) => {
    const inst = instances.length;
    const crossing = progress && live() && progress.begin('crossing', 0, 'instantiate', -1, inst);
    let completed = false;
    try {
    const nativeImports = completeEffects ? completeEffects.captureImports(module, imports) : imports;
    const effectFor = completeEffects ? completeEffects.bind(module, nativeImports) : () => undefined;
    const isReadonly = completeEffects ? completeEffects.bindReadonly(module, nativeImports) : () => false;
    wrapImports(nativeImports.host, inst);
    if (live()) { scan(true); tag(L.T_INST); w(inst); }
    const nativeStage = progress && live() && progress.begin('native-call');
    let native;
    try { native = completeEffects && opts.completeEffectsZeroAtomicReturns === true ? completeEffects.instantiateActual(module,nativeImports) : new WebAssembly.Instance(module,nativeImports); }
    catch (e) { if (nativeStage) progress.end(nativeStage, 'throw'); throw e; }
    if (nativeStage) progress.end(nativeStage);
    if (live()) scan(false);
    instances.push(native.exports);
    completed = true;
    return { exports: wrapExports(native.exports, inst, effectFor, isReadonly, completeEffects ? completeEffects.bindIdentity(module,nativeImports,native.exports) : ()=>false) };
    } finally { if (crossing) progress.end(crossing, completed ? 'complete' : 'throw'); }
  };

  const snapshot = () => {
    if (depth) throw new Error('wasm-replay: snapshot inside a wasm call');
    const stage = progress && progress.begin('snapshot');
    try {
    const t0 = performance.now();
    const gl = sigs.globals.filter(g => g.mutable);
    tag(L.T_SNAP); w(instances.length); w(gl.length);
    for (const native of instances) {
      for (const g of gl) {
        const obj = native['__wrg' + g.index];
        if (!obj) throw new Error(`wasm-replay: global ${g.index} not exported; record with a gexport.js module`);
        w(g.index); w(g.type); val(g.type, obj.value);
      }
    }
    const u32 = new Uint32Array(memoryBuffer());
    const PW = L.PAGE / 4;
    const pages = [];
    for (let pg = 0; pg < u32.length / PW; pg++) {
      const base = pg * PW;
      for (let k = 0; k < PW; k++) if (u32[base + k]) { pages.push(pg); break; }
    }
    if (legacy) {
      w(pages.length);
      for (const pg of pages) { w(pg); words(u32.subarray(pg * PW, pg * PW + PW)); }
    } else {
      // v3: the pages follow as PAGES chunks (a 512 MB+ SNAP is not one event)
      w(L.SNAP_PAGES_FOLLOW);
      for (let i = 0; i < pages.length; i += L.PAGES_PER_CHUNK) {
        const chunk = pages.slice(i, i + L.PAGES_PER_CHUNK);
        tag(L.T_PAGES); w(chunk.length);
        for (const pg of chunk) { w(pg); words(u32.subarray(pg * PW, pg * PW + PW)); }
      }
      tag(L.T_PAGES); w(0);
    }
    const copyStage = progress && progress.begin('snapshot-copy');
    if (sparseSnapshotShadow) {
      // A future first SNAP has never synchronized this freshly zeroed SAB.
      // Only initialization avoids writing already-zero pages. Every original
      // byte is checked below, and every later crossing keeps the full scan.
      if (stats.diffs || stats.absorbs)
        throw new Error('wasm-replay: sparse snapshot shadow baseline already used');
      for (const pg of pages) mem.copy(shadow, pg * L.PAGE, pg * L.PAGE, (pg + 1) * L.PAGE);
      if (!mem.equals(shadow)) throw new Error('wasm-replay: sparse snapshot shadow exact baseline');
    } else mem.copy(shadow); // the replay's memory equals ours from here
    startPageObserver();
    if (progress) progress.end(copyStage);
    stats.snapPages = pages.length;
    stats.snapInstances = instances.length;
    stats.snapMs = Math.round(performance.now() - t0);
    if (progress) progress.end(stage);
    } catch (error) {
      if (progress) progress.end(stage, 'throw');
      throw error;
    }
  };
  // The observer runs after SNAP/first MARK and before END. Its real export
  // calls therefore belong to the log at BOTH endpoints. Raw globals come
  // directly from every native instance, including retired guest threads.
  const compressedGlobals = opts.boundaryGlobalsCompression === 'gzip';
  // Open lazily at the first actual boundary, after recorder construction.
  // A constructor refusal cannot strand a journal descriptor or partial file.
  let boundaryJournal, boundaryReceipt;
  if (opts.boundaryGlobals && !compressedGlobals) fs.writeFileSync(opts.boundaryGlobals, '');
  const mark = (kind, value, observeBoundary) => {
    if (finished) return;
    if (!active && kind === L.MARK_BATCH && value === from) { active = true; snapshot(); }
    if (!active) return;
    const stage = progress && progress.begin('mark', value);
    try {
    // Every observed state cut includes host writes since the last export, even
    // when light getters skip scans. In particular, an outer service-clock
    // facade decrements its active count after the export wrapper absorbs.
    // Drain before EVERY original MARK; finish still drains observer writes.
    scan(true);
    tag(L.T_MARK); w(kind); w(value);
    if (kind === L.MARK_BATCH && (value === from || value === to)) {
      if (opts.boundaryGlobals) {
        const hashStage = progress && progress.begin('boundary-hash-write', value);
        const gl = sigs.globals.filter(g => g.mutable);
        const rows = instances.map((native, instance) => ({ instance,
          globals: gl.map(g => ({ name: '__wrg' + g.index,
            words: L.valueWords(g.type, native['__wrg' + g.index].value) })) }));
        const u32 = new Uint32Array(memoryBuffer());
        const literal = JSON.stringify({ schemaVersion: 1,
          batch: value, memoryBytes: memoryBuffer().byteLength,
          memoryHash: L.hashWords(u32, 0, u32.length), rows }) + '\n';
        if (compressedGlobals) {
          boundaryJournal ||= require('../perf-proof-storage.cjs').journal(opts.boundaryGlobals, opts.boundaryGlobalsStorage);
          boundaryJournal.append(literal);
        }
        else fs.appendFileSync(opts.boundaryGlobals, literal);
        if (progress) progress.end(hashStage);
      }
      if (observeBoundary) observeBoundary();
    }
    if (to && kind === L.MARK_BATCH && value === to) { finalMark = true; finish(); }
    if (progress) progress.end(stage);
    } catch (error) {
      if (boundaryJournal) boundaryJournal.abort();
      if (progress) progress.end(stage, 'throw');
      throw error;
    }
  };
  const finish = () => {
    if (finished) return;
    const stage = progress && progress.begin('finish');
    try {
    if (!active) { finished = true; flush(); output.closeSync(fd); if (boundaryJournal) boundaryJournal.abort(); stats.error = `window start batch ${from} never reached`; if (progress) progress.end(stage); return; }
    if (to && !finalMark) stats.error = `window final batch ${to} never reached`;
    if (depth) stats.error = `finished with ${depth} wasm frames active; the log cannot be replayed to its end`;
    scan(true);
    const u32 = new Uint32Array(memoryBuffer());
    const hashStage = progress && progress.begin('full-hash');
    const [h1, h2] = L.hashWords(u32, 0, u32.length);
    if (progress) progress.end(hashStage);
    tag(L.T_HASH); w(h1); w(h2);
    if (opts.guest) {
      const guestStage = progress && progress.begin('guest-hash');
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
      tag(L.T_GHASH); w(spans.length / 2);
      for (const v of spans) w(v);
      w(glob.length); for (const d of glob) { w(d.index); w(d.type); }
      w(getters.length); for (const x of getters) w(x.id);
      w(g1); w(g2);
      stats.ghash = { hash: [g1, g2], spans: spans.length / 2, hashedBytes: spans.reduce((a, v, k) => a + (k & 1 ? v : -v), 0),
        globals: glob.map(d => d.index), getters: getters.map(x => x.nm), excludedRegions: g.names || null };
      if (progress) progress.end(guestStage);
    }
    if (opts.pageHashes) {
      const pageStage = progress && progress.begin('page-hashes-write');
      // debugging aid: one hash per 4 KB page, for `replay --pages=` to
      // name the pages a replay got wrong
      const PW = L.PAGE / 4, ph = new Uint32Array(u32.length / PW);
      for (let pg = 0; pg < ph.length; pg++) ph[pg] = L.hashWords(u32, pg * PW, pg * PW + PW)[0];
      fs.writeFileSync(file + '.pages', Buffer.from(ph.buffer));
      if (progress) progress.end(pageStage);
      const finalStage = progress && progress.begin('final-copy-write');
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
      if (progress) progress.end(finalStage);
    }
    const endStage = progress && progress.begin('end-close');
    tag(L.T_END);
    flush();
    output.closeSync(fd);
    if (compression === 'gzip') output.finish();
    if (boundaryJournal) {
      if (stats.error) boundaryJournal.abort();
      else boundaryReceipt = boundaryJournal.close();
    }
    finished = true;
    stats.hash = [h1, h2];
    stopScanners();
    if (progress) { progress.end(endStage); progress.end(stage); }
    } catch (error) {
      // A partial gzip member cannot be retried as another recorder flush.
      // Keep the incomplete files for diagnosis; no completion manifest exists.
      finished = true;
      stats.error = String(error.message || error);
      if (boundaryJournal) boundaryJournal.abort();
      try { if (compression === 'gzip') output.abort(); else output.closeSync(fd); } catch (_) {}
      if (progress) progress.end(stage, 'throw');
      throw error;
    } finally { stopScanners(); }
  };
  // Explicit producer completion must run while the scanners are alive. Keep
  // them referenced until actual exit delivery, including the forced-stop arm.
  const close = () => {
    if (closing) return closing;
    closing = (async () => {
      let failure;
      try { finish(); } catch (error) { failure = error; }
      finally {
        stopScanners();
        if (pageObserver) pageObserver.close();
      }
      const all = workers || [];
      for (const worker of all) worker.ref();
      let timer;
      try {
        const joined = Promise.all(scannerJoins);
        const timedOut = await Promise.race([joined.then(() => false),
          new Promise(resolve => { timer = setTimeout(() => resolve(true), joinTimeoutMs); })]);
        if (timedOut) {
          failure ||= new Error('wasm-replay: scanner exit join deadline');
          await Promise.all(all.map((worker, i) => scannerRows[i].joined ? null : worker.terminate()));
          await joined;
        }
      } finally { clearTimeout(timer); }
      failure ||= scannerFailure;
      if (failure) { stats.error = String(failure.message || failure); throw failure; }
      return report();
    })();
    return closing;
  };
  const report = () => ({
    ...(sparseSnapshotShadow ? { snapshotShadow: 'sparse-zero-pages' } : {}),
    sync, syncExports, syncImports, writers: [...writers], heavy: [...heavy], diffs: stats.diffs, absorbs: stats.absorbs,
    completeEffects: completeEffects ? completeEffects.report : null,
    completeEffectsObservers: completeEffects ? completeEffectsObservers : null,
    ...(compressedGlobals ? { boundaryGlobalsStorage: boundaryReceipt || null } : {}),
    pageObserver: pageObserver ? { ...pageObserver.report } : null,
    provedExports: stats.provedExports, fullEffectExports: stats.fullEffectExports,
    readonlyAbsorbs: stats.readonlyAbsorbs, identityAbsorbs: stats.identityAbsorbs, zeroAtomicReturns: opts.completeEffectsZeroAtomicReturns === true,
    scanMs: Math.round(stats.scanMs), memRuns: stats.memRuns, memBytes: stats.memBytes,
    icalls: stats.icalls, xcalls: stats.xcalls, hash: stats.hash, ghash: stats.ghash || null, error: stats.error,
    counts: { xcalls: stats.xcalls, icalls: stats.icalls, mem: stats.memEvents,
      memBytes: stats.memBytes, insts: instances.length },
    ...(opts.snapshotGzipDictionary ? { gzipStorage: 'exact-snapshot-gzip-members' } : {}),
    from, to, finalMark, finished, scannerRows: scannerRows.map(row => ({ ...row })),
    instances: instances.length, snapInstances: stats.snapInstances,
    snapPages: stats.snapPages, snapMs: stats.snapMs,
    importsThatWrote: Object.fromEntries(stats.writersSeen),
    // pure imports a probe caught writing (call number): scanned from then
    // on; calls before it were not, so re-record with the import named in
    // --replay-writers (and take it out of PURE_IMPORTS)
    probes: stats.probes, promotedWriters: Object.fromEntries(promoted),
    emptyMidiCalls: stats.emptyMidiCalls,
    pure: syncImports === 'impure' ? [...pure] : null,
    // 64 KB chunk -> MEM runs logged there: '--replay-scan-ranges=' input
    writtenChunks: Object.fromEntries([...stats.writtenChunks].sort((a, b) => a[0] - b[0]).map(([c, n]) => [`0x${(c * CHUNK).toString(16)}`, n])),
    scanRanges: onlyChunks ? onlyChunks.length : null,
    exportScanRanges: exportChunks ? exportChunks.map(c => [c * CHUNK, (c + 1) * CHUNK]) : null,
    exportAllocationMap: allocationMap || null, mappedAllocations,
    // the log is `segments` files (FILE, FILE.s1, ...) and logBytes in all
    segments: segment + 1, segmentBytes, logBytes: totalBytes, compression,
    importCounts: Object.fromEntries([...stats.importCounts].sort((a, b) => b[1] - a[1])),
    exportCounts: Object.fromEntries([...stats.exportCounts].sort((a, b) => b[1] - a[1])),
  });
  const recorder = { instantiate, mark, finish, close, report, get depth() { return depth; } };
  if (completeEffects) recorder.compileModule = () => completeEffects.compileModule();
  if (progress) recorder.progress = progress.descriptor;
  return recorder;
}

// CLI policy only: zero selects the existing complete serial chunk search.
// Omitting the option preserves the recorder's default worker count.
function parseScanThreads(value) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string' || !/^[0-4]$/.test(value))
    throw new Error('replay scanner threads must be an integer in 0..4');
  return Number(value);
}

module.exports = { create, parseScanThreads };
