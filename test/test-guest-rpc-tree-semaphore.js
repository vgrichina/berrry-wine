#!/usr/bin/env node
'use strict';

// Named tree semaphore slots are references, not shared count mirrors. A
// nested guest Worker must ask the real broker even when the initial token
// is already available. Bound the regression so the old infinite wait fails.
const assert = require('node:assert/strict');
const path = require('node:path');
const { Worker } = require('node:worker_threads');
const RPC = require('../lib/guest-rpc');
const { ThreadManager } = require('../lib/thread-manager');

async function main() {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const manager = new ThreadManager({}, memory,
    { exports: { get_sync_table: () => RPC.SYNC_TABLE } }, () => ({ host: {} }));
  manager.bindEventTree(new Map());
  const sigs = {
    create_semaphore: { params: ['i32', 'i32', 'i32', 'i32'], results: ['i32'] },
    release_semaphore: { params: ['i32', 'i32', 'i32'], results: ['i32'] },
    wait_single: { params: ['i32', 'i32'], results: ['i32'] },
    wait_multiple: { params: ['i32', 'i32', 'i32', 'i32'], results: ['i32'] },
  };
  const localEvent = manager.createEvent(0, 1, '');
  const localSemaphore = manager.createSemaphore(1, 2, '');
  let created, waits = 0;
  const broker = RPC.createMainBroker(memory, {
    create_semaphore(initial, max) {
      created = manager.createSemaphore(initial, max, 'authored-driver-lock');
      return created;
    },
    release_semaphore: (...args) => manager.releaseSemaphore(...args),
    wait_single: (...args) => { waits++; return manager.waitSingle(...args); },
    wait_multiple: (...args) => { waits++; return manager.waitMultiple(...args); },
  }, sigs);
  const worker = new Worker(`
    const assert = require('node:assert/strict');
    const { parentPort, workerData: d } = require('node:worker_threads');
    const RPC = require(d.rpcPath);
    const h = RPC.createWorkerImports(d.memory, d.sigs,
      message => parentPort.postMessage(message), { getSyncMsgDepth: () => 1 }).imports.host;
    const semaphore = h.create_semaphore(1, 1, 0, 0);
    assert(semaphore);
    assert.equal(h.wait_single(semaphore, 0xffffffff), 0,
      'nested initial-token wait must complete through the broker');
    assert.equal(h.wait_single(semaphore, 0), 258);
    assert.equal(h.release_semaphore(semaphore, 1, 0), 1);
    const list = RPC.SYNC_TABLE + RPC.SYNC_OBJECTS * RPC.SYNC_ENTRY_INTS * 4;
    new Uint32Array(d.memory.buffer, list, 2).set([d.localEvent, semaphore]);
    assert.equal(h.wait_multiple(2, list, 1, 0), 0,
      'mixed wait-all is acquired once by the broker');
    assert.equal(h.wait_single(d.localEvent, 0), 258);
    assert.equal(h.wait_single(semaphore, 0), 258);
    assert.equal(h.wait_single(d.localSemaphore, 0), 0,
      'ordinary shared semaphores still consume locally');
    assert.equal(h.wait_single(d.localSemaphore, 0), 258);
    parentPort.postMessage({ done: true });
  `, { eval: true, workerData: {
    memory, sigs, localEvent, localSemaphore,
    rpcPath: path.join(__dirname, '..', 'lib', 'guest-rpc.js'),
  } });
  let timer;
  try {
    await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error(
        `nested tree-semaphore wait hung: created=${created}, broker waits=${waits}`)), 3000);
      worker.on('error', reject);
      worker.on('exit', code => { if (code) reject(new Error(`Worker exit ${code}`)); });
      worker.on('message', message => {
        if (message.done) resolve();
        else if (message.t === 'rpc') broker.serveRpc(message.slot);
      });
    });
    assert.equal(waits, 4, 'only broker-owned waits cross RPC; local event/semaphore waits stay local');
    assert.equal(manager.waitSingle(created, 0), 258, 'exactly one initial and one released token consumed');
  } finally {
    clearTimeout(timer);
    await worker.terminate();
    manager.retireEventTree();
  }
  console.log('PASS real Worker/broker named semaphore nested initial-token and mixed wait-all');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
