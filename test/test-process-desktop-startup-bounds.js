'use strict';

// Transport fixtures only: real Node Workers + production AF_UNIX desktop,
// without a guest, PE, snapshot, scratch evidence dependency or timeout change.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const threads = require('node:worker_threads');
const filename = require.resolve('../lib/process-desktop');
const productionRequire = createRequire(filename);
const source = fs.readFileSync(filename, 'utf8');

async function fixture(role, mode) {
  const workers = [], state = new Int32Array(new SharedArrayBuffer(12));
  let directory, desktop, failure, failureMs, atCatch;
  class FixtureWorker extends threads.Worker {
    constructor(file, options) {
      const selected = options.workerData.role === role;
      const body = `
        const { workerData, parentPort } = require('node:worker_threads');
        const state = new Int32Array(workerData.fixtureState);
        Atomics.store(state, 0, 1);
        if (workerData.fixtureMode === 'delay') {
          setTimeout(() => { Atomics.store(state, 1, 1); require(workerData.fixtureFile); }, 200);
        } else if (workerData.fixtureMode === 'error') {
          Atomics.store(state, 1, 1);
          throw new Error('fixture desktop bootstrap fault');
        } else if (workerData.fixtureMode === 'exit') {
          Atomics.store(state, 1, 1); process.exit(23);
        } else {
          // Notifications without ready=1 must never acknowledge a hello or
          // extend its deadline. Exercise the authority and client buffers.
          let buffer = workerData.buffer;
          parentPort.on('message', message => { if (message.buffer) buffer = message.buffer; });
          setInterval(() => {
            if (buffer) { Atomics.add(state, 2, 1); Atomics.notify(new Int32Array(buffer, 0, 2), 0); }
          }, 10);
        }
      `;
      super(selected ? body : file, selected ? { eval: true,
        workerData: { ...options.workerData, fixtureState: state.buffer,
          fixtureMode: mode, fixtureFile: file } } : options);
      const record = { worker: this, role: options.workerData.role, exited: false, error: null };
      record.exit = new Promise(resolve => this.once('exit', code => {
        record.exited = true; record.code = code; resolve(code);
      }));
      this.on('error', error => { record.error = error.message; });
      workers.push(record);
      directory = path.dirname(options.workerData.endpoint.path);
    }
  }
  const mod = { exports: {} };
  vm.runInNewContext(source, {
    module: mod, exports: mod.exports, __filename: filename,
    require: name => name === 'node:worker_threads' ? { ...threads, Worker: FixtureWorker }
      : productionRequire(name),
    process, Buffer, SharedArrayBuffer, Int32Array, Uint8Array, DataView, Atomics,
    performance, setTimeout, clearTimeout, console,
  }, { filename });
  let timer;
  const started = performance.now();
  try {
    try { desktop = new mod.exports.ProcessDesktop({ endpoint: null, observeDirectory: null }); }
    catch (error) {
      failure = error.code; failureMs = performance.now() - started;
      atCatch = { workerStarted: state[0], actionReached: state[1], notifications: state[2],
        deliveredWorkerErrors: workers.filter(w => w.error).length };
    }
    if (mode === 'delay') {
      assert.equal(failure, undefined, 'delayed bootstrap still authenticates');
      assert.equal(state[1], 1, 'readiness came after the controlled delay');
      assert(performance.now() - started >= 200);
      assert.equal(desktop.call({ op: 'snapshot' }).rows.length, 0);
      assert.equal(desktop.call({ op: 'foreground-query' }), 0);
      await desktop.close();
    } else {
      assert.equal(failure, 'ETIMEDOUT', 'current sync handshake cannot distinguish these failures');
      assert.equal(atCatch.workerStarted, 1);
      assert(failureMs >= 2900 && failureMs < 6500, 'unchanged finite 3000ms wait, including other worker bootstrap');
      if (mode === 'notify-without-ready') assert(atCatch.notifications > 10);
      else assert.equal(atCatch.actionReached, 1, 'worker fault/exit happened before rejection');
      // The parent event loop is blocked in receive(); its error callbacks
      // cannot explain the synchronous exception until it unwinds.
      assert.equal(atCatch.deliveredWorkerErrors, 0);
    }
    await Promise.race([
      Promise.all(workers.map(w => w.exit)),
      new Promise((_, reject) => { timer = setTimeout(() => reject(Error('startup cleanup exceeded 2000ms')), 2000); }),
    ]);
    clearTimeout(timer);
    // Worker exit precedes the close() continuation removing the directory.
    await new Promise(resolve => setImmediate(resolve));
    assert(workers.every(w => w.exited), 'production cleanup joined all created Workers');
    assert.equal(fs.existsSync(directory), false, 'production cleanup removed its socket directory');
    const selected = workers.find(w => w.role === role);
    if (mode === 'error') assert.match(selected.error, /fixture desktop bootstrap fault/);
    if (mode === 'exit') assert.equal(selected.code, 23);
    console.log(JSON.stringify({ role, mode, failure: failure ?? null, failureMs: failureMs ?? null,
      atCatch: atCatch ?? null, workers: workers.map(w => ({ role: w.role, code: w.code, error: w.error })),
      directoryRemoved: true, actualWorkerExits: workers.length }));
  } finally {
    clearTimeout(timer);
    // Test rescue is never counted as production retirement above.
    await desktop?.close();
    await Promise.all(workers.map(w => w.worker.terminate()));
    await Promise.all(workers.map(w => w.exit));
    if (directory) fs.rmSync(directory, { recursive: true, force: true });
  }
}

(async () => {
  for (const role of ['desktop-authority', 'desktop-client'])
    for (const mode of ['delay', 'error', 'exit', 'notify-without-ready']) await fixture(role, mode);
  console.log('PASS eight independent startup fixtures; historical timeout cause remains unresolved');
})().catch(error => { console.error(error); process.exitCode = 1; });
