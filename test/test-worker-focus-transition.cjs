#!/usr/bin/env node
'use strict';

// JS-only host/renderer regression. Exports, canvas and guest focus arguments
// are fixtures; no guest Worker, WASM consumer or browser runs here.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createHostImports } = require('../lib/host-imports');
const { inputEventHwnd } = require('../lib/host-window');
const { Win98Renderer } = require('../lib/renderer');
const root = path.join(__dirname, '..');
const context = { console, createHostImports, inputEventHwnd,
  require: require('module').createRequire(path.join(root, 'host.js')) };
vm.runInNewContext(fs.readFileSync(path.join(root, 'host.js'), 'utf8') +
  '\n;globalThis.WineAssembly = WineAssembly;', context);

// Constructor-only canvas fixture: this test never draws or presents.
const canvas = { getContext: () => ({}) };
const token = () => ({ exports: { get_focus_hwnd() {
  throw Error('idle ownership token focus must not be read');
} } });

for (const multiApp of [false, true]) {
  const renderer = new Win98Renderer(canvas);
  const a = new context.WineAssembly();
  const b = new context.WineAssembly();
  const auxiliaryA = token();
  for (const wine of [a, b]) {
    wine.memory = { buffer: new ArrayBuffer(65536) };
    wine.instance = token();
    wine.guestWorker = {}; // Ownership marker only; no Worker is created.
    wine._workerFocusHwnd = 0x9999;
    wine.renderer = renderer;
    wine.logToUI = () => {};
    wine._multiApp = multiApp;
  }
  // Deliberately stale HWND ranges put each window in the other's range.
  a._hwndBase = 0x10000;
  b._hwndBase = 0x30000;
  renderer.mainWasm = a.instance;
  renderer._guestWorkerWasms = new WeakSet([a.instance, b.instance, auxiliaryA]);
  const winA = renderer.windows[0x30002] = { hwnd: 0x30002, visible: true,
    isChild: false, zOrder: 1, wasm: auxiliaryA, processId: a.processId,
    _lookupProcess: a._processObject };
  const winB = renderer.windows[0x10002] = { hwnd: 0x10002, visible: true,
    isChild: false, zOrder: 100, wasm: b.instance, processId: b.processId,
    _lookupProcess: b._processObject };
  const ha = a.getImports().host;
  const hb = b.getImports().host;
  const rows = () => renderer.inputQueue.map(e => [
    e.hwnd, e.msg, e.wParam,
    e.keyboardProcess === a._processObject ? 'A' :
      e.keyboardProcess === b._processObject ? 'B' : null,
  ]);

  // The actual renderer stamps A's auxiliary-thread key before activation
  // switches to B. B polls first while A's live focus snapshot is still stale.
  renderer._foregroundWindow = winA;
  renderer.handleKeyDown(65, { code: 'KeyA' });
  renderer._foregroundWindow = winB;
  renderer.handleKeyDown(66, { code: 'KeyB' });
  assert.deepStrictEqual(rows(), [[0, 0x100, 65, 'A'], [0, 0x100, 66, 'B']]);
  assert.strictEqual(hb.check_input(), 0x420100);
  assert.deepStrictEqual(rows(), [[0, 0x100, 65, 'A']]);
  assert.strictEqual(hb.check_input_hwnd(0x10013), 0x10013);
  assert.strictEqual(hb.check_input(), 0, 'B cannot steal A after draining its own key');
  assert.deepStrictEqual(rows(), [[0, 0x100, 65, 'A']]);
  assert.strictEqual(ha.check_input(), 0x410100);
  assert.deepStrictEqual(rows(), []);
  assert.strictEqual(ha.check_input_hwnd(0x30013), 0x30013);
  assert.strictEqual(ha.check_input_hwnd(0x30014), 0x30014,
    'callback focus changes within a slice beat the old snapshot');

  // Unstamped explicit events reach the actual host's window ownership rule.
  // Process ownership must beat both stale ranges and auxiliary WASM identity.
  renderer.inputQueue.push(
    { type: 'key', hwnd: 0x30002, msg: 0x100, wParam: 67 },
    { type: 'key', hwnd: 0x10002, msg: 0x100, wParam: 68 });
  assert.strictEqual(hb.check_input(), 0x440100);
  assert.deepStrictEqual(rows(), [[0x30002, 0x100, 67, null]]);
  assert.strictEqual(hb.check_input_hwnd(0x10013), 0x10002);
  assert.strictEqual(ha.check_input(), 0x430100);
  assert.deepStrictEqual(rows(), []);
  assert.strictEqual(ha.check_input_hwnd(0x30013), 0x30002);

  renderer._foregroundWindow = winA;
  renderer.handleKeyDown(69, { code: 'KeyE' });
  assert.deepStrictEqual(rows(), [[0, 0x100, 69, 'A']]);
  assert.strictEqual(ha.check_input(), 0x450100);
  assert.deepStrictEqual(rows(), []);
  assert.strictEqual(ha.check_input_hwnd(0), 0x30002,
    'zero live focus ignores the higher foreign foreground and accepts an auxiliary thread');
  winA.visible = false;
  renderer.windows[0x40002] = { hwnd: 0x40002, visible: true, isChild: false,
    zOrder: 2, wasm: auxiliaryA, processId: a.processId };
  renderer.windows[0x40003] = { hwnd: 0x40003, visible: true, isChild: true,
    zOrder: 1000, wasm: auxiliaryA, processId: a.processId };
  assert.strictEqual(ha.check_input_hwnd(0), 0x40002,
    'fallback follows visibility changes and excludes children');
  assert.strictEqual(a._workerFocusHwnd, 0x9999);
  assert.strictEqual(b._workerFocusHwnd, 0x9999);
  console.log('PASS Worker focus/ownership transition multiApp=' + multiApp);
}
