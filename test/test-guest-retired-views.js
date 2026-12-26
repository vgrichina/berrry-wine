'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { createAudioHost } = require('../lib/host-audio');

const source = require.resolve('../host.js');
const sandbox = { console, URLSearchParams, setTimeout, clearTimeout,
  require: require('node:module').createRequire(source) };
vm.runInNewContext(fs.readFileSync(source, 'utf8') + '\n;globalThis.WineAssembly = WineAssembly;', sandbox);

const guest = Object.create(sandbox.WineAssembly.prototype);
guest.memory = { buffer: new SharedArrayBuffer(64) };
guest.instance = {};
const sibling = { wasm: {}, wasmMemory: { buffer: new SharedArrayBuffer(64) } };
// Native DestroyWindow already deleted the records. Hover state outlives them.
guest.renderer = { windows: {}, _pointerMoves: {
  1: { window: { wasm: guest.instance } },
  2: { window: { wasmMemory: guest.memory } },
  3: { window: sibling },
} };
guest._dropRendererWindowRefs(new Set());
assert.deepEqual(Object.keys(guest.renderer._pointerMoves), ['3']);

const sharedMixer = {};
const ctx = { sharedMixer, getMemory: () => guest.memory.buffer };
createAudioHost(ctx, { readStr: () => '', readStrW: () => '', getHost: () => ({}) });
const other = { mem: new Uint8Array(sibling.wasmMemory.buffer) };
sharedMixer.pendingPcmPeaks = [other];
for (let i = 0; i < 2; i++) {
  // A late worker submission can arrive between stop and final retirement.
  sharedMixer.pendingPcmPeaks.push({ mem: new Uint8Array(guest.memory.buffer, 4) });
  ctx.stopAudio();
  assert.deepEqual(sharedMixer.pendingPcmPeaks, [other]);
}
console.log('PASS retired pointer and PCM references, sibling preserved');

const { createHostImports } = require('../lib/host-imports');
let arrival, releases = 0;
const wire = { pending: 1, addArrivalListener(fn) {
  arrival = fn;
  return () => { releases++; fn(); };
} };
const memory = new SharedArrayBuffer(65536);
const imports = createHostImports({ getMemory: () => memory, vlanWire: wire,
  renderer: null, resourceJson: {} });
const words = new Int32Array(memory);
imports.host.vlanAttachShared(words, { DEPTH: 0, VALID: 1, COMMITS: 2, APPLIED: 3 });
assert.equal(words[0], 1);
wire.pending = 2;
imports.releaseMemoryCaches();
imports.releaseMemoryCaches();
arrival();
imports.host.vlanRefresh();
assert.equal(releases, 1);
assert.equal(words[0], 1, 'retired guest receives no inbox publications');
console.log('PASS shared wire retirement and late arrival');
