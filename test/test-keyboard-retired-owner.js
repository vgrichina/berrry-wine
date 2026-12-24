#!/usr/bin/env node
'use strict';
// Actual renderer and host Stop/import paths with the canonical native module.
// This models guest Windows 98 input; it never observes real user input.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { createHostImports } = require('../lib/host-imports');
const { inputEventHwnd } = require('../lib/host-window');
const { Win98Renderer } = require('../lib/renderer');
const { createCanvas } = require('../lib/raster-canvas');
const RenderWorker = require('../lib/render-worker');
const context = { console, createHostImports, inputEventHwnd, performance,
  require: require('node:module').createRequire(require.resolve('../host.js')),
  setTimeout, clearTimeout, setInterval, clearInterval, WebAssembly };
vm.runInNewContext(fs.readFileSync(require.resolve('../host.js'), 'utf8') +
  '\n;globalThis.WineAssembly = WineAssembly;', context);
const moduleBytes = fs.readFileSync(process.env.KEYUP_MODULE || require.resolve('../build/wine-assembly.wasm'));
const wasm = new WebAssembly.Module(moduleBytes);
const renderer = new Win98Renderer(createCanvas(320, 200));
function host(base) {
  const w = new context.WineAssembly();
  w.renderer = renderer; w._multiApp = true; w._hwndBase = base; w.logToUI = () => {};
  w.memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const imports = w.getImports(); imports.host.memory = w.memory;
  const native = new WebAssembly.Instance(wasm, imports);
  w.instance = RenderWorker.observeInstance(native, () => null);
  w.instance.exports.init_thread(0, 0x400000, 0x401000, 0x402000, 0x7500000, 0x7510000, 0, 0);
  return { w, h: imports.host, native, memory: w.memory };
}
function windowFor(p, hwnd) {
  p.w.instance.exports.wnd_table_set(hwnd, 0xffff0001);
  p.h.create_window(hwnd, 0x90000000, 0, 0, 320, 200, 0, 0);
  renderer.showWindow(hwnd, 5); p.h.activate_window(hwnd);
  return renderer.windows[hwnd];
}
function poll(p, expected) {
  assert.notEqual(p.h.check_input(), 0);
  assert.equal(p.h.check_input_wparam(), expected);
}
function retiredRefs(p) {
  assert.equal(renderer.inputQueue.some(e => e.keyboardProcess === p.w._processObject ||
    e.keyboardOwner?.exports?.memory === p.memory ||
    e.keyboardOwner?.nativeInstance === p.native), false);
  for (const key of ['wasm','mainWasm','_keyboardInputWasm'])
    assert.notEqual(renderer[key]?.exports?.memory, p.memory, key);
  for (const value of renderer._keyboardPressOwners.values())
    assert.notEqual(value?.keyboardOwner?.exports?.memory, p.memory);
}
const a = host(0x10000), b = host(0x20000);
const aw = windowFor(a, 0x10001), bw = windowFor(b, 0x20001);
// Queue a surviving sibling character, then hold a press in A. Focus changes
// before release do not transfer the process that owns the physical press.
a.h.activate_window(aw.hwnd);
renderer.handleKeyDown(65, { code: 'KeyA' });
b.h.activate_window(bw.hwnd);
renderer.handleKeyUp(65, { code: 'KeyA' });
assert.equal(b.h.check_input(), 0);
poll(a,65); poll(a,65);
renderer.handleKeyPress(66);
// A different observed facade of the SAME native instance reproduces the
// exact-identity cleanup miss without substituting a fake result or counter.
const alias = RenderWorker.observeInstance(a.native, () => null);
aw.wasm = alias;
a.h.activate_window(aw.hwnd);
renderer.mainWasm = alias; renderer.mainWasmMemory = a.w.memory;
renderer.handleKeyDown(13, { code: 'Enter' });
poll(a,13);
const queue = renderer.inputQueue;
a.h.exit(0); // Production ExitProcess host import -> ordinary Stop.
assert.equal(a.w._processObject.exited, true);
retiredRefs(a);
renderer.handleKeyUp(13, { code: 'Enter' });
renderer.handleKeyUp(13, { code: 'Enter' });
assert.equal(renderer.peekKeyDownState(13), 0);
assert.equal(renderer.inputQueue, queue);
assert.deepEqual(queue.map(e => e.wParam), [66]);
poll(b,66); assert.equal(b.h.check_input(), 0);
retiredRefs(a);
// Retired press stays fenced even after B activates and a typematic arrives.
b.h.activate_window(bw.hwnd);
renderer.handleKeyDown(13, { code: 'Enter', repeat: true });
renderer.handleKeyUp(13, { code: 'Enter' });
assert.equal(queue.length, 0);
renderer.handleKeyDown(13, { code: 'Enter' });
renderer.handleKeyUp(13, { code: 'Enter' });
poll(b,13); poll(b,13);
// Native focus remains a dequeue-time decision inside the live process.
renderer.handleKeyDown(38, { code: 'ArrowUp' });
b.w.instance.exports.set_focus_hwnd(0x20009);
renderer.handleKeyUp(38, { code: 'ArrowUp' });
poll(b,38); assert.equal(b.h.check_input_hwnd(0x20009),0x20009); poll(b,38);
// Windowless live owners remain legal. A known process lifetime persists in
// the existing weak owner directory even when its last window is destroyed.
b.h.destroy_window(bw.hwnd);
renderer.wasm = b.w.instance;
renderer.handleKeyDown(67, { code: 'KeyC' });
renderer.handleKeyUp(67, { code: 'KeyC' });
assert(queue.every(e => e.keyboardProcess === b.w._processObject));
poll(b,67); poll(b,67);
b.w.stop({ repaint: false }); retiredRefs(b);
renderer.handleKeyUp(67, { code: 'KeyC' });
assert.equal(queue.length,0);
console.log('PASS retired key owner: real native/facade identity, ordinary ExitProcess/Stop, late Enter, duplicate/repeat, focus/sibling/windowless live delivery');
