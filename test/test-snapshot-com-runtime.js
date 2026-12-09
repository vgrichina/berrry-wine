#!/usr/bin/env node
'use strict';
// test-snapshot-com-runtime.js -- S8: an initialized worker-local COM runtime
// whose interfaces are all in-process is snapshot data.
//
//   tl;dr
//   A guest instance (notepad loaded, so the heap exists) gets a
//   ComInterfaceRuntime on a private ProcessDesktop, initialized as the first
//   com_interface_operation would. snapshotState() must give its bridge words
//   (no reason). A second runtime on a fresh desktop, as a Worker's adopt
//   builds it, initialize(savedApi)s to the same words WITHOUT allocating in
//   the guest heap, and registers its owner on the new desktop. Owned
//   proxies are data (test/test-snapshot-com.js round-trips them); an open
//   guest callback frame or a native automation object is a reason.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { compileSrcWasm } = require('./compile-src');
const { prepareModuleBytes } = require('../lib/snapshot/wasm-state');
const { ComInterfaceRuntime, comRuntimeSourcePin } = require('../lib/com-interface-runtime');
const { ProcessDesktop } = require('../lib/process-desktop');
const sigs = require('../lib/host-import-sigs.generated.json').sigs;

const bytes = prepareModuleBytes(compileSrcWasm(null));
const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
const host = { memory };
for (const name of Object.keys(sigs)) host[name] = () => 0;
const ex = new WebAssembly.Instance(new WebAssembly.Module(bytes), { host }).exports;
const modulePin = crypto.createHash('sha256').update(bytes).digest('hex');

const runtime = desktop => new ComInterfaceRuntime({ getExports: () => ex, getMemory: () => memory.buffer,
  desktop, modulePin, sourcePin: comRuntimeSourcePin(), scheduledActivation: true,
  information: () => 0, serviceYield: async () => false });

(async () => {
  const exe = fs.readFileSync(path.join(__dirname, 'binaries/notepad.exe'));
  new Uint8Array(memory.buffer).set(exe, ex.get_staging());
  assert(checkLoadPeEntry(ex.load_pe(exe.length)));
  const desktops = [new ProcessDesktop(), new ProcessDesktop()];
  try {
    const a = runtime(desktops[0]);
    assert.deepEqual(a.snapshotState(), { state: null }, 'never initialized: nothing to save');
    a.initialize();
    const saved = a.snapshotState();
    assert.equal(saved.reason, undefined);
    assert.equal(Object.keys(saved.state.api).length, 12, 'all twelve bridge words');
    for (const v of Object.values(saved.state.api)) assert(v >>> 0, 'bridge word is a guest vtable');
    const api = JSON.parse(JSON.stringify(saved.state.api));

    // Adopt on a fresh desktop: no guest allocation, same words, registered.
    const probeBefore = ex.guest_alloc(16) >>> 0; ex.guest_free(probeBefore);
    const heapBefore = [ex.get_heap_ptr ? ex.get_heap_ptr() : 0];
    const b = runtime(desktops[1]);
    b.initialize(api);
    const probeAfter = ex.guest_alloc(16) >>> 0; ex.guest_free(probeAfter);
    assert.equal(probeAfter, probeBefore, 'adopt allocated nothing in the guest heap');
    if (ex.get_heap_ptr) assert.equal(ex.get_heap_ptr(), heapBefore[0]);
    assert.deepEqual(b.snapshotState().state.api, api);
    assert.deepEqual(b.snapshotState().state.owner, { ...b.runtime.transport.owner });
    assert(b.runtime.transport.owner.thread === a.runtime.transport.owner.thread);

    // Held cross-process state is data; a JS frame or host type table is not.
    b.runtime.proxy.objects.set(1, { address: 1, kind: 'unknown', refs: 1 });
    assert.equal(b.snapshotState().reason, undefined);
    assert.equal(b.snapshotState().state.rows.length, 1);
    b.runtime.proxy.objects.clear();
    b.runtime.c.frames.push({});
    assert.match(b.snapshotState().reason, /guest callback frame/);
    b.runtime.c.frames.pop();
    // A native automation object (its host type table) is data too.
    b.runtime.automation.objects.set(1, { kind: 'factory', address: 1, table: 2, code: 3, refs: 1 });
    assert.equal(b.snapshotState().reason, undefined);
    assert.equal(b.snapshotState().state.automation.rows.length, 1);
    b.runtime.automation.objects.clear();
    console.log('test-snapshot-com-runtime: ok');
  } finally { for (const d of desktops) await d.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
