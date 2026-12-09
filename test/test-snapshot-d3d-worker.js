#!/usr/bin/env node
'use strict';
// test-snapshot-d3d-worker.js -- S10: the --d3d-worker render Worker
// (lib/d3d-command-stream.js Encoder + lib/d3d-render-worker.js) is saved and
// adopted, never silently dropped.
//
//   tl;dr
//   A guest instance (the snapshot gexport twin) loads notepad so the shared
//   heap exists. An Encoder's real Worker replays one batch, which gives it
//   its workspace: d3dim_worker_init + a guest_alloc from the SHARED heap
//   cursor. The part's settle/quiesce/save run; a second, fresh Encoder (a
//   restore's) adopts the SNAP and must hold the same Worker globals, the same
//   slot sequences and control words, and must NOT allocate a second arena
//   on its next batch (the shared cursor stays where the save left it).
//   A batch in flight is waited for by settle (nothing refuses); a save of
//   state settle has not seen throws a snapshot invariant.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const { Worker } = require('worker_threads');
const { compileSrcWasm } = require('./compile-src');
const { prepareModuleBytes } = require('../lib/snapshot/wasm-state');
const { Encoder, CTRL } = require('../lib/d3d-command-stream');
const { createSnapshotRegistry: createRegistry } = require('../lib/snapshot/registry');
const { registerD3dWorkerPart } = require('../lib/snapshot/d3d-worker-part');
const sigs = require('../lib/host-import-sigs.generated.json').sigs;

const module_ = new WebAssembly.Module(prepareModuleBytes(compileSrcWasm(null)));
const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
const host = { memory };
for (const name of Object.keys(sigs)) host[name] = () => 0;
const main = new WebAssembly.Instance(module_, { host });
const ex = main.exports;

const newEncoder = () => new Encoder({ memory, module: module_, sigs, strictReady: true,
  workerFactory: () => {
    const worker = new Worker(path.resolve(__dirname, '../lib/d3d-render-worker.js'));
    return { postMessage: m => worker.postMessage(m), terminate: () => worker.terminate(),
      set onerror(fn) { worker.on('error', fn); }, set onmessage(fn) { worker.on('message', data => fn({ data })); } };
  },
  getImageBase: () => ex.get_image_base() >>> 0 });
// One empty batch: the Worker initializes its workspace and completes it.
const emptyBatch = e => {
  const seq = (Atomics.add(e.control, CTRL.SUBMITTED, 1) + 1) >>> 0;
  e.lastSubmitted = seq;
  e.worker.postMessage({ t: 'batch', index: e.current, bytes: 0, commands: 0, seq, imageBase: ex.get_image_base() >>> 0 });
  return seq;
};
const heapCursor = () => ex.guest_alloc(16) >>> 0;

(async () => {
  const exe = fs.readFileSync(path.join(__dirname, 'binaries/notepad.exe'));
  new Uint8Array(memory.buffer).set(exe, ex.get_staging());
  assert(checkLoadPeEntry(ex.load_pe(exe.length)));

  const ctx = { d3dCommands: newEncoder() };
  const reg = createRegistry();
  registerD3dWorkerPart(reg, ctx);
  const a = ctx.d3dCommands;
  assert(a.ready());

  // In flight: settle waits until it has replayed (never refuses).
  const seq = emptyBatch(a);
  await reg.settle({});
  assert.equal(Atomics.load(a.control, CTRL.COMPLETED), seq, 'settle waited for the batch to replay');
  assert.equal(reg.quiesce({}), null);
  const before = heapCursor();
  const chunks = reg.save({});
  const digest = reg.digests({})['d3d-worker'];
  const savedWorker = JSON.parse(JSON.stringify((await a.snapshotWorker())));
  assert(savedWorker.verticesGuest, 'the Worker allocated its workspace');
  assert(savedWorker.initializedImage, 'the Worker initialized');
  a.stop();

  // A restore: the run's own fresh Encoder adopts.
  const b = ctx.d3dCommands = newEncoder();
  await reg.restore(chunks, {});
  const adopted = await b.snapshotWorker();
  assert.deepEqual(adopted, savedWorker, 'the adopting Worker holds the saved globals and workspace');
  assert.equal(b.lastSubmitted, seq); assert.equal(Atomics.load(b.control, CTRL.COMPLETED), seq);
  assert.equal(Atomics.load(b.control, CTRL.BATCHES), 1);
  assert.equal(reg.digests({})['d3d-worker'], digest, 'same digest after adopt');
  // Its next batch reuses the restored arena: no second allocation.
  const after = heapCursor();
  assert(b._waitFor(emptyBatch(b)));
  assert.equal(heapCursor() - after, after - before, 'no new Worker arena taken from the shared heap');
  assert.equal((await b.snapshotWorker()).verticesGuest, savedWorker.verticesGuest);

  // Unsettled state is an invariant break, never a refusal.
  emptyBatch(b);
  assert.throws(() => reg.save({}), /snapshot invariant: d3d-worker: render Worker state not settled/);
  await reg.settle({});
  assert.equal(reg.quiesce({}), null);
  b.stop();
  console.log('test-snapshot-d3d-worker: ok');
})().catch(error => { console.error(error); process.exitCode = 1; });
