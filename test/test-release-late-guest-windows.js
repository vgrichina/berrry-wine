'use strict';

// A Threads guest keeps running brokered calls until its Worker retirement
// completes, so a booting app can create and show windows *after* stop()
// removed its windows from the shared renderer. Those late records carry the
// stopped host's instance; when the final release then nulled the memory, the
// next launch's first repaint asked that instance for client geometry,
// reached getMemory() and failed the launch with "self.memory.buffer" of null
// (and the records pinned the 512MB). Found by
// test/test-browser-lifecycle-engines-web.js (WebKit and Chromium, close of
// an app still booting). The final release must drop every renderer window
// whose record still names this instance or memory.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const sandbox = {
  console, URLSearchParams,
  setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
  window: { WINE_THREADS: true }, location: { search: '' }, crossOriginIsolated: true,
};
const source = process.env.HOST_JS || path.join(__dirname, '..', 'host.js');
vm.runInNewContext(fs.readFileSync(source, 'utf8') + '\nglobalThis.WineAssembly = WineAssembly;', sandbox);

const instance = { exports: {} }, memory = { buffer: 'guest' };
const other = { instance: { exports: {} }, memory: { buffer: 'other' } };
const late = { hwnd: 0x30002, wasm: instance, wasmMemory: memory };
const lateByMemory = { hwnd: 0x30003, wasm: null, wasmMemory: memory };
const survivor = { hwnd: 0x40001, wasm: other.instance, wasmMemory: other.memory };
let repaints = 0;
const renderer = {
  windows: { 0x30002: late, 0x30003: lateByMemory, 0x40001: survivor },
  wasm: instance, wasmMemory: memory, mainWasm: other.instance, mainWasmMemory: other.memory,
  _foregroundWindow: late, _hoverWindow: survivor,
  scheduleRepaint() { repaints++; },
};
const wine = new sandbox.WineAssembly();
Object.assign(wine, { renderer, instance, memory, _stopped: true, guestWorker: null, threadManager: null,
  hostCtx: null, _hostImports: { memory }, logToUI: () => {} });
wine._releaseGuestMemory();

assert.deepStrictEqual(Object.keys(renderer.windows).map(Number), [0x40001],
  'late windows of the released instance must leave the shared renderer');
assert.strictEqual(renderer._foregroundWindow, null, 'single-window pointers to a late record are dropped');
assert.strictEqual(renderer._hoverWindow, survivor, 'another app\'s window pointer is kept');
assert.strictEqual(renderer.wasm, null);
assert.strictEqual(renderer.mainWasm, other.instance, 'another app\'s instance is kept');
assert(repaints > 0, 'the screen is recomposited without the removed records');
assert.strictEqual(wine.memory, null);
console.log('PASS final release drops renderer windows a retiring guest created after stop()');
