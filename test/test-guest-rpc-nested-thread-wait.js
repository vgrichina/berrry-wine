#!/usr/bin/env node
'use strict';

// Real Worker/import/broker calls against ThreadManager's thread-handle waits.
// A recursive callback must receive a Win32 result, never the scheduler yield
// sentinel, and its Begin/End pump lifetime must include the complete wait.
const assert = require('node:assert/strict');
const { Worker } = require('node:worker_threads');
const RPC = require('../lib/guest-rpc');
const { ThreadManager } = require('../lib/thread-manager');
const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
const manager = new ThreadManager({}, memory, { exports: {
  get_sync_table: () => RPC.SYNC_TABLE, get_heap_ptr: () => 0, set_heap_ptr() {},
} }, () => ({ host: {} }));
manager._log = () => {};
const handle = 0xe1001;
const target = { tid: 1, state: 'active' };
manager.threads.set(handle, target);
const sigs = {
  wait_single: { params: ['i32', 'i32'], results: ['i32'] },
  wait_multiple: { params: ['i32', 'i32', 'i32', 'i32'], results: ['i32'] },
};
let calls = [], active = false, begun = 0, ended = 0, signal, failBroker = false;
const broker = RPC.createMainBroker(memory, {
  wait_single(h, timeout) {
    if (failBroker) throw new Error('test broker failure');
    calls.push(timeout >>> 0); return manager.waitSingle(h, timeout >>> 0, 1);
  },
  wait_multiple(n, p, all, timeout) { calls.push(timeout >>> 0); return manager.waitMultiple(n, p, all, timeout >>> 0, 1); },
}, sigs);
const source = `
const { parentPort, workerData: w } = require('node:worker_threads');
const RPC = require(w.rpc);
let depth = 1;
const built = RPC.createWorkerImports(w.memory, w.sigs, m => parentPort.postMessage(m),
  { getSyncMsgDepth: () => depth });
parentPort.on('message', c => {
  depth = c.depth;
  try {
    const result = built.imports.host[c.name](...c.args);
    parentPort.postMessage({ t: 'result', result: result >>> 0 });
  } catch (e) { parentPort.postMessage({ t: 'error', error: e.stack }); }
});
parentPort.postMessage({ t: 'ready' });
`;
(async () => {
  const worker = new Worker(source, { eval: true, workerData: {
    rpc: require.resolve('../lib/guest-rpc'), memory, sigs,
  } });
  let reply;
  const ready = new Promise((resolve, reject) => {
    worker.on('error', reject);
    worker.on('message', m => {
      if (m.t === 'ready') resolve();
      else if (m.t === 'nestedWaitBegin') {
        assert.equal(active, false); active = true; begun++;
        if (signal) signal();
      } else if (m.t === 'nestedWaitEnd') { assert.equal(active, true); active = false; ended++; }
      else if (m.t === 'rpc') broker.serveRpc(m.slot, m.waitEntry);
      else if (m.t === 'result' || m.t === 'error') reply(m);
    });
  });
  const timers = new Set();
  const after = (ms, fn) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };
  const run = async (name, args, options = {}) => {
    target.state = 'active'; calls = []; signal = options.exit ? () => after(35, () => { target.state = 'exited'; }) : null;
    const result = new Promise((resolve, reject) => {
      reply = m => m.t === 'error' ? reject(new Error(m.error)) : resolve(m.result);
    });
    const deadline = setTimeout(() => { reply({ t: 'error', error: 'finite test watchdog' }); }, 3000);
    worker.postMessage({ name, args, depth: options.depth ?? 1 });
    try { return await result; } finally { clearTimeout(deadline); }
  };
  try {
    await ready;
    assert.equal(await run('wait_single', [handle, -1], { exit: true }), 0,
      'nested infinite thread wait completes after actual broker-owned thread exits');
    assert.equal(active, false); assert.equal(begun, ended);
    assert(calls.length >= 2); assert(calls.every(t => t === 0), 'nested thread wait uses broker ready-now acquisitions');
    const started = Date.now();
    assert.equal(await run('wait_single', [handle, 50]), 0x102, 'finite nested thread timeout');
    assert(Date.now() - started >= 45, 'timeout is not shortened to the first broker poll');
    assert.equal(await run('wait_single', [handle, 0]), 0x102, 'zero-time nested thread poll');
    const event = manager.createEvent(false, true);
    new Uint32Array(memory.buffer, 0x1000, 2).set([event, handle]);
    assert.equal(await run('wait_multiple', [2, 0x1000, 1, -1], { exit: true }), 0,
      'mixed wait-all preserves event until thread exit');
    assert.equal(manager.waitSingle(event, 0), 0x102, 'successful wait-all consumes auto-reset event');
    assert.equal(await run('wait_multiple', [2, 0x1000, 0, -1], { exit: true }), 1,
      'mixed wait-any returns thread index');
    const alias = manager.duplicateCurrentThread(2);
    assert(alias); assert.equal(manager.closeSyncHandle(alias), true);
    for (const invalid of [alias, 0x12345678]) {
      manager.setEvent(event);
      new Uint32Array(memory.buffer, 0x1000, 2).set([event, invalid]);
      assert.equal(await run('wait_multiple', [2, 0x1000, 0, -1]), 0xffffffff,
        'invalid/closed thread alias fails before consuming a ready event');
      assert.equal(manager.waitSingle(event, 0), 0);
      assert.equal(active, false); assert.equal(begun, ended);
    }
    failBroker = true;
    await assert.rejects(run('wait_single', [handle, -1]), /host import wait_single threw/);
    failBroker = false;
    assert.equal(active, false, 'broker exception closes the nested pump lifetime');
    assert.equal(begun, ended);
    const before = begun;
    assert.equal(await run('wait_single', [handle, -1], { depth: 0 }), 0xffff,
      'ordinary scheduler path retains its yield');
    assert.equal(begun, before); assert.equal(active, false); assert.equal(begun, ended);
    console.log('PASS nested Worker thread waits preserve callback frame, pump lifetime, timeouts and mixed waits');
  } finally {
    for (const t of timers) clearTimeout(t);
    await worker.terminate();
    broker.stop?.();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
