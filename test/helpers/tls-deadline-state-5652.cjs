'use strict';
// Authored guest fixtures only. No Worker commands, timers, pauses or setters.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const SOURCE_FILES = ['test/run.js', 'lib/dll-loader.js', 'lib/thread-manager.js',
  'lib/guest-thread-host.js', 'lib/guest-worker.js', 'lib/guest-rpc.js',
  'test/helpers/startup-dll-tls-5548.cjs', 'test/helpers/tls-deadline-state-5652.cjs'];
function sourcePins() {
  return Object.fromEntries(SOURCE_FILES.map(file => [file, sha(fs.readFileSync(path.resolve(__dirname, '../..', file)))]));
}
function smallFixture(success = false) {
  const { MiniPe } = require('./mini-pe');
  const p = new MiniPe({ imports: { 'KERNEL32.dll': ['CreateThread', 'WaitForSingleObject', 'Sleep', 'ExitProcess'] } });
  const bits = p.data('bits', 16), tid = p.data('tid', 4), handle = p.data('handle', 4);
  p.label('thread'); p.movEax(0x56520002); p.storeEax(bits + 4);
  p.label('sleep'); p.push(1); p.callImport('Sleep');
  if (success) { p.movEax(0x56520003); p.ret(4); } else p.jmp('sleep');
  p.label('entry'); p.movEax(0x56520001); p.storeEax(bits);
  for (const v of [tid, 0, 0]) p.push(v);
  p.pushLabel('thread'); p.push(0); p.push(0); p.callImport('CreateThread'); p.storeEax(handle);
  p.push(0xffffffff); p.pushMem(handle); p.callImport('WaitForSingleObject');
  p.movEax(0x56520004); p.storeEax(bits + 8); p.push(37); p.callImport('ExitProcess');
  return { bytes: p.build('entry'), ranges: [{ name: 'bits', address: bits, length: 16 },
    { name: 'tid', address: tid, length: 4 }, { name: 'handle', address: handle, length: 4 }] };
}
function authored(spec) {
  if (spec.kind === 'never-ready-5652') return smallFixture(false);
  if (spec.kind === 'success-5652') return smallFixture(true);
  if (spec.kind !== 'startup-dll-tls-5548') throw Error('unsupported authored diagnostic fixture');
  // This route is deliberately the single maintained production case.
  const f = require('./startup-dll-tls-5548.cjs')({ modules: 2, exeTls: true });
  return { ...f, ranges: [{ name: 'rows', address: f.rows, length: 17 * 16 },
    ...['failure', 'done', 'started', 'gate', 'dynamic'].map(name => ({ name, address: f[name], length: 4 })),
    // Fixed authored data layout immediately following started (see generator).
    { name: 'handles', address: f.started + 4, length: f.count * 4 },
    { name: 'publicTids', address: f.started + 4 + f.count * 4, length: f.count * 4 },
    { name: 'resultCode', address: f.started + 4 + f.count * 8, length: 4 }] };
}
function configFor(kind, wasmBytes, output) {
  const f = authored({ kind });
  return { version: 1, kind, output, exeSHA256: sha(f.bytes), moduleSHA256: sha(wasmBytes), sources: sourcePins() };
}
function prepare(filename, { exeBytes, wasmBytes }) {
  const raw = fs.readFileSync(filename);
  if (raw.length > 8192) throw Error('authored diagnostic metadata exceeds 8192 bytes');
  const c = JSON.parse(raw), f = authored(c);
  if (c.version !== 1 || typeof c.output !== 'string' || !path.isAbsolute(c.output)) throw Error('invalid diagnostic metadata');
  if (sha(exeBytes) !== c.exeSHA256 || !Buffer.from(exeBytes).equals(f.bytes) || sha(wasmBytes) !== c.moduleSHA256)
    throw Error('authored diagnostic consumed EXE/module pin mismatch');
  const sources = sourcePins();
  if (JSON.stringify(c.sources) !== JSON.stringify(sources)) throw Error('authored diagnostic source pin mismatch');
  let captured = false;
  const scalar = value => ['number', 'string', 'boolean'].includes(typeof value) ? value : null;
  const pick = (obj, keys) => Object.fromEntries(keys.map(key => [key, scalar(obj?.[key])]));
  const getters = { eip: 'get_eip', esp: 'get_esp', yield: 'get_yield_reason', tid: 'get_current_thread_id',
    waitHandle: 'get_wait_handle', waitHandlesPtr: 'get_wait_handles_ptr', waitTimeout: 'get_wait_timeout',
    waitAll: 'get_wait_all', waitStackBytes: 'get_wait_stack_bytes', sleepMs: 'get_sleep_timeout' };
  return {
    capture({ batch, memory, instance, threadManager: tm, serviceClock, clockLedger }) {
      if (captured) throw Error('authored diagnostic already captured');
      captured = true;
      const e = instance.exports, bytes = new Uint8Array(memory.buffer), begin = performance.now();
      const read = ({ name, address, length }) => {
        // Two bounded independent reads reveal changes; equality is NOT a
        // process-wide consistency guarantee. guest_to_wasm is read-only.
        const once = () => Array.from({ length: length / 4 }, (_, i) => {
          const wa = e.guest_to_wasm(address + i * 4) >>> 0;
          if (wa < 4096 || wa + 4 > bytes.length || wa % 4) throw Error('unmapped authored diagnostic word');
          return new DataView(bytes.buffer).getUint32(wa, true);
        });
        try { const words = once(), second = once(); return { name, address, length, words, second,
          status: words.some((v, i) => v !== second[i]) ? 'changed-between-reads' : 'equal-reads-not-atomic' }; }
        catch (error) { return { name, address, length, status: 'unavailable', reason: error.message }; }
      };
      const main = Object.fromEntries(Object.entries(getters).map(([key, getter]) =>
        [key, typeof e[getter] === 'function' ? e[getter]() >>> 0 : null]));
      const object = handle => {
        if (!handle) return { type: 'none' };
        const t = tm.threads.get(handle) || tm._threadHandleAliases.get(handle);
        if (t) return { type: 'thread', handle, ...pick(t, ['tid', 'state', 'exitCode', 'handleClosed']),
          owner: null, refs: null, unavailable: 'thread owner/ref count is not published' };
        const idx = tm._syncHandleToIdx.get(handle);
        if (Number.isInteger(idx) && idx >= 0 && idx < 4096) return { type: 'sync-table-raw', handle,
          words: Array.from({ length: 4 }, (_, i) => Atomics.load(tm.syncView, idx * 4 + i)),
          refs: tm._syncRefs[idx], consistency: 'independent-atomic-words' };
        return { type: 'unavailable', handle };
      };
      const ranges = f.ranges.map(read);
      const handles = ranges.find(r => r.name === 'handles')?.words || [], tids = ranges.find(r => r.name === 'publicTids')?.words || [];
      const threads = [...tm.threads].slice(0, 32).map(([handle, t]) => ({ handle,
        schedulerTid: scalar(t.tid), authoredPublicTid: tids[handles.indexOf(handle)] ?? null,
        publicTidSource: 'latest authored handle/TID arrays; unavailable for overwritten earlier handles',
        ...pick(t, ['tid', 'state', 'exitCode', 'handleClosed', 'startAddr', 'suspendCount', 'inFlight',
          'freeRunPending', 'lastEip', 'lastYield', 'sleepUntil', 'lastSleepMs', 'sleepCount', 'workerSlices',
          'waitStartedAt', 'waitPolls', 'csWaitAddr', 'csWaitOwner']),
        cleanup: pick(t._exitCleanup, ['done', 'running', 'complete']),
        link: pick(t.link, ['slot', '_stopping', '_stopped', '_retirementComplete']),
        parkedWait: pick(t.parkedWait, ['eip', 'esp', 'yield', 'waitHandle', 'waitTimeout', 'waitHandlesPtr', 'waitAll', 'waitStackBytes']),
        waitObject: object(t.parkedWait?.waitHandle),
        currentPC: null, currentESP: null,
        unavailable: 'Worker current globals/TCB are private; lastEip/lastYield and parkedWait are cached completed replies, not current state' }));
      const result = { version: 1, reason: 'max-seconds-before-cleanup', batch,
        consistency: 'unpaused read-only samples; workers may advance; no consistent whole-process claim',
        pins: { exeSHA256: sha(exeBytes), moduleSHA256: sha(wasmBytes), sources,
          sourceStatus: 'file hashes checked at fixture consumption; loaded-source attestation unavailable' },
        main: { ...main, source: 'local main instance getters', waitObject: object(main.waitHandle) },
        mainTCB: pick(tm._mainThreadState, ['tid', 'win32Tid', 'state', 'suspendCount', 'exitCode']),
        threads, ranges,
        authored: c.kind === 'startup-dll-tls-5548' ? {
          globals: Object.fromEntries(['failure', 'done', 'started', 'gate', 'dynamic', 'resultCode'].map(name =>
            [name, ranges.find(r => r.name === name)?.words?.[0] ?? null])),
          perTid: Array.from({ length: 16 }, (_, i) => {
            const tid = i + 1, row = ranges.find(r => r.name === 'rows')?.words;
            return { publicTid: tid, rowWords: row?.slice(tid * 4, tid * 4 + 4) ?? null,
              ready: row?.[tid * 4 + 3] ?? null,
              lifecycleHandles: threads.filter(t => t.authoredPublicTid === tid).map(t => t.handle),
              result: null, unavailable: 'per-TID result is not retained by fixture; resultCode is the primary last-query DWORD' };
          }),
        } : null,
        serviceClock: { ...serviceClock,
          ledger: clockLedger ? {
            blocksPerSecond: clockLedger.blocksPerSecond,
            words: Array.from({ length: 2 }, (_, i) => String(Atomics.load(new BigInt64Array(clockLedger.buffer, clockLedger.byteOffset, 2), i))),
            consistency: 'independent ledger reads; unflushed Worker blocks unavailable',
          } : null },
        mainSleepDeadline: scalar(tm._mainSleepUntil),
        workers: [...new Set([...(tm.workerBackend?.threadLinks?.values() || []),
          ...(tm.workerBackend?._startingLinks || []), ...(tm.workerBackend?._retirementLinks || [])])].slice(0, 32).map(link => ({
            ...pick(link, ['slot', '_stopping', '_stopped', '_retirementComplete']),
            actualWorkerId: scalar(link.worker?.threadId), pendingCommands: link._pending?.size ?? null })),
        elapsedMs: performance.now() - begin };
      const json = JSON.stringify(result, null, 2) + '\n';
      if (Buffer.byteLength(json) > 65536) throw Error('authored diagnostic exceeds 65536 bytes');
      fs.writeFileSync(c.output, json, { flag: 'wx' });
      if (process.env.DLL_TLS_WORKER_RECEIPTS) fs.appendFileSync(path.join(process.env.DLL_TLS_WORKER_RECEIPTS,
        `${process.pid}-0.jsonl`), JSON.stringify({ pid: process.pid, observer: 0, type: 'deadline-captured',
        workers: result.workers.map(w => w.actualWorkerId), output: c.output }) + '\n');
      return c.output;
    },
  };
}
module.exports = { prepare, configFor, smallFixture, sha, sourcePins };

// Optional preload: hash only this harness's explicitly named consumed files.
// The returned bytes and exceptions are unchanged. No memory/guest operations.
if (process.env.TLS5652_READ_CONFIG && process.env.TLS5652_READ_RECEIPTS) {
  const c = JSON.parse(fs.readFileSync(process.env.TLS5652_READ_CONFIG));
  const allowed = new Set([...SOURCE_FILES.map(f => path.resolve(__dirname, '../..', f)),
    ...(c.consumedFiles || []).map(f => path.resolve(f))]);
  if (allowed.size > 16) throw Error('bounded consumed file list');
  const original = fs.readFileSync, seen = new Set(), wt = require('node:worker_threads');
  const Module = require('node:module'), loadJS = Module._extensions['.js'];
  let loading = null;
  Module._extensions['.js'] = function(m, file) {
    const previous = loading; loading = allowed.has(file) ? file : null;
    try { return loadJS(m, file); } finally { loading = previous; }
  };
  fs.readFileSync = function(file, ...args) {
    const bytes = original.call(this, file, ...args);
    if (typeof file === 'string' && allowed.has(path.resolve(file))) {
      const row = { pid: process.pid, thread: wt.threadId, file: path.resolve(file), sha256: sha(bytes),
        phase: loading === path.resolve(file) ? 'commonjs-source-read' : 'file-read' };
      const key = row.file + row.sha256 + row.phase;
      if (!seen.has(key)) {
        if (seen.size >= 32) throw Error('consumed file receipt cap');
        seen.add(key);
        fs.appendFileSync(path.join(process.env.TLS5652_READ_RECEIPTS, `${process.pid}-${wt.threadId}.jsonl`), JSON.stringify(row) + '\n');
      }
    }
    return bytes;
  };
}
