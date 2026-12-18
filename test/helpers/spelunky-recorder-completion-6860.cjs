'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict'), wt = require('node:worker_threads');
const root = require('node:path').resolve(__dirname, '../..'), [mode, dir, compression = 'none'] = process.argv.slice(2);
const events = [], workers = [], NativeWorker = wt.Worker;
const emit = row => { events.push({ at: performance.now(), ...row }); };
wt.Worker = new Proxy(NativeWorker, { construct(target, args) {
  const missing = mode === 'missing-scanner' && workers.length === 0;
  const worker = Reflect.construct(target, missing ? ['setInterval(() => {}, 1000)', { eval: true }] : args);
  const id = workers.length;
  emit({ event: 'create', id, threadId: worker.threadId, missing });
  worker.on('error', error => emit({ event: 'error', id, error: String(error) }));
  worker.on('exit', code => emit({ event: 'exit', id, code }));
  const terminate = worker.terminate;
  worker.terminate = function() {
    emit({ event: 'terminate-call', id });
    return terminate.call(this).then(code => { emit({ event: 'terminate-joined', id, code }); return code; });
  };
  workers.push(worker); return worker;
} });
const recorder = require(root + '/tools/wasm-replay/record.js');
const bytes = Buffer.from([0,97,115,109,1,0,0,0,2,17,1,4,104,111,115,116,6,109,101,109,111,114,121,2,3,4,4]);
const memory = new WebAssembly.Memory({ initial: 4, maximum: 4, shared: true });
const file = dir + '/window.warp' + (compression === 'gzip' ? '.gz' : '');
const r = recorder.create({ file, memory, wasmBytes: bytes, from: 1, to: 3,
  maxPages: 4, scanThreads: 4, scanTimeoutMs: 2000, joinTimeoutMs: 200, compression, guest: {} });
wt.Worker = NativeWorker;
// Referenced keepalive handles intentionally recreate the diagnosed observer.
// Explicit producer completion must break their cycle through actual exit.
const holds = workers.map(worker => {
  const hold = setInterval(() => {}, 1000);
  worker.once('exit', () => clearInterval(hold)); return hold;
});
(async () => {
  let producerError = null, closeError = null;
  try {
    if (mode === 'unstarted') return;
    r.instantiate(new WebAssembly.Module(bytes), { host: { memory } });
    r.mark(1, 1);
    new Uint8Array(memory.buffer)[65000] = 77;
    r.mark(1, 2);
    if (mode === 'error') throw new Error('injected producer failure');
    if (mode === 'cancel') {
      await new Promise(resolve => {
        process.once('SIGTERM', () => { producerError = 'cancelled'; process.exitCode = 1; resolve(); });
        process.kill(process.pid, 'SIGTERM');
      });
    }
    if (mode === 'success') { r.mark(1, 3); emit({ event: 'final-MARK' }); }
    if (mode === 'early' || mode === 'cancel') process.exitCode = 1;
  } catch (error) { producerError = String(error); process.exitCode = 1; }
  finally {
    emit({ event: 'producer-close-begin' });
    try { await r.close(); } catch (error) { closeError = String(error); process.exitCode = 1; }
    emit({ event: 'producer-close-joined' });
    assert.equal(r.close(), r.close(), 'one cached completion promise');
    const eventCount = events.length;
    r.finish();
    assert.equal(events.length, eventCount, 'repeated finish cannot rearm retired scanners');
    const report = r.report();
    if (report.error || (report.to && !report.finalMark)) process.exitCode = 1;
    assert.equal(workers.length, 4);
    assert(report.scannerRows.every(row => row.joined));
    assert.equal(events.filter(row => row.event === 'exit').length, 4);
    for (const row of events.filter(row => row.event === 'terminate-call'))
      assert(events.some(join => join.event === 'terminate-joined' && join.id === row.id));
    if (mode === 'success') {
      assert(!producerError && !closeError && !report.error && report.finalMark && report.hash);
      assert(report.scannerRows.every(row => row.code === 0));
    } else assert(process.exitCode !== 0 && !report.finalMark);
    if (mode === 'missing-scanner') {
      assert.match(report.error, /scanner completion refused/);
      assert(closeError); assert(!report.hash);
      assert(events.some(row => row.event === 'terminate-joined'));
      assert(!fs.existsSync(file + '.transport.json'));
    }
    if (mode !== 'missing-scanner' && mode !== 'unstarted') {
      const raw = compression === 'gzip' ? require('node:zlib').gunzipSync(fs.readFileSync(file)) : fs.readFileSync(file);
      assert.equal(raw.readUInt32LE(raw.length - 4), require(root + '/tools/wasm-replay/log-format.js').T_END);
      const replay = require(root + '/tools/wasm-replay/replay-core.js');
      const WarpLog = require(root + '/tools/wasm-replay/log-format.js');
      const WasmSigs = require(root + '/tools/wasm-replay/wasm-sigs.js');
      const gzip = compression === 'gzip' ? require(root + '/tools/wasm-replay/gzip-reader.cjs').createGzipReader(file) : null;
      const log = gzip ? gzip.segment(0) : new Uint32Array(raw.buffer, raw.byteOffset, raw.length / 4);
      for (const hash of ['full', 'guest']) {
        const result = replay.run({ wasm: bytes, log, WasmSigs, WarpLog, hash, now: () => performance.now() });
        assert(result.ok && result.hash.ok, hash + ' complete END replay');
        emit({ event: 'replay-qualified', hash, ok: result.ok, counts: result.counts });
      }
    }
    assert(!holds.some(hold => !hold._destroyed));
    fs.writeFileSync(dir + '/control.json', JSON.stringify({ mode, compression, producerError, closeError, report, events, pass: true }, null, 2));
    console.log(JSON.stringify({ mode, pass: true, finalMark: report.finalMark, error: report.error }));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
