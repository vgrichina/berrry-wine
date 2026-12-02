#!/usr/bin/env node
'use strict';

// Integrate the actual browser bridge and renderer input helpers. The fake DOM
// follows capture-before-target ordering (pointer-lock-release fixture). Guest
// exports/geometry/repaint are mocked as in dialog-release-transitions; no guest
// procedure, real browser, gameplay or FPS is exercised.
const assert = require('node:assert/strict');
const { installInputHandlers } = require('../lib/renderer-input');
class Renderer {}
installInputHandlers(Renderer);

function target() {
  const listeners = new Map();
  return {
    addEventListener(type, fn, options) {
      const capture = options === true || !!options?.capture;
      const entries = listeners.get(type) || [];
      if (!entries.some(e => e.fn === fn && e.capture === capture)) entries.push({ fn, capture });
      listeners.set(type, entries);
    },
    removeEventListener(type, fn, options) {
      const capture = options === true || !!options?.capture;
      listeners.set(type, (listeners.get(type) || []).filter(e => e.fn !== fn || e.capture !== capture));
    },
    emit(type, event = {}) {
      const entries = [...(listeners.get(type) || [])];
      for (const capture of [true, false]) {
        for (const e of entries) if (e.capture === capture) e.fn(event);
      }
    },
    count(type, capture) {
      return (listeners.get(type) || []).filter(e => e.capture === capture).length;
    },
  };
}

const saved = new Map(['window', 'document', 'setInterval', 'clearInterval'].map(name =>
  [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
const intervals = new Set();
global.setInterval = fn => { intervals.add(fn); return fn; };
global.clearInterval = fn => intervals.delete(fn);
const win = target();
const doc = Object.assign(target(), {
  pointerLockElement: null, webkitPointerLockElement: null,
  body: {}, documentElement: {}, visibilityState: 'visible', hidden: false,
  getElementById: () => null, querySelectorAll: () => [], elementFromPoint: () => null,
});
const canvas = Object.assign(target(), {
  width: 640, height: 480, style: {}, classList: { toggle() {} },
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 480 }),
  setAttribute() {}, focus() { doc.activeElement = canvas; },
});
global.window = win;
global.document = doc;
const state = { capture: 0 };
const sent = [], routed = [];
const wasm = { exports: {
  get_capture_hwnd: () => state.capture,
  get_authoritative_capture_hwnd: () => state.capture,
  wnd_top_level: () => 0x10001,
  wnd_mouse_msg_origin_x: () => 40,
  wnd_mouse_msg_origin_y: () => 50,
  ctrl_get_class: () => 0,
  wnd_get_proc_export: () => 0x00412345,
  modal_dialog_hwnd: () => 0x10001,
  send_message: (...args) => { sent.push(args); return 0; },
  dialog_route_mouse_screen: (...args) => { routed.push(args); return 0; },
} };
const r = new Renderer();
const dialog = { hwnd: 0x10001, visible: true, isChild: false,
  x: 20, y: 20, w: 300, h: 220, wasm };
Object.assign(r, {
  wasm, windows: { [dialog.hwnd]: dialog }, inputQueue: [], _mouseButtonsMask: 0,
  _hitTestDeepChild: () => ({ hwnd: 0x10002, sx: 40, sy: 50 }),
  _mapExclusiveInputPoint: (x, y) => ({ x, y, outside: false }),
  _unmapExclusiveInputPoint: (x, y) => ({ x, y }),
  _applyCursorClip: (x, y) => ({ x, y }),
  _inputWindowAtPoint: () => dialog,
  _inputWasmAtPoint: () => wasm,
  _handleNativeScrollbarUp: () => false,
  _signalDirectInputDevice() {},
  _setMousePoint(x, y) { this._mouseX = x; this._mouseY = y; },
  _wakeMessageWait() {}, scheduleRepaint() {}, repaint() {},
});
const down = {
  type: 'mouse', hwnd: 0x10002, msg: 0x0201, wParam: 1,
  lParam: 0x000D000C, pointerProcess: undefined,
  mouseX: 52, mouseY: 63, mouseButtons: 1, cursorWarpSerial: 0,
};
const up = {
  type: 'mouse', hwnd: 0x10002, msg: 0x0202, wParam: 0,
  lParam: 0x0014000F, pointerProcess: undefined,
  mouseX: 55, mouseY: 70, mouseButtons: 0, cursorWarpSerial: 0,
};
function mouse(x, y, buttons) {
  return { clientX: x, clientY: y, button: 0, buttons,
    ctrlKey: false, shiftKey: false, stopped: false,
    preventDefault() {}, stopPropagation() { this.stopped = true; } };
}
function press() {
  canvas.onmousedown(mouse(52, 63, 1));
  assert.equal(win.count('mouseup', true), 1, 'bridge owns window capture');
  // Model guest dispatch of DOWN acquiring capture. Keep it set after UP is
  // queued: no mocked export clears capture on behalf of an unrun guest.
  state.capture = 0x10002;
}
function physicalUp(onCanvas) {
  const e = mouse(55, 70, 0);
  win.emit('mouseup', e);
  if (onCanvas && !e.stopped) canvas.onmouseup(e);
  return e;
}

try {
  require('../lib/browser-input').wireCanvasInput(canvas, r, {
    runningApps: [{ wine: { running: true } }],
  });
  for (const cancellation of [null, 'blur', 'hidden']) {
    for (const onCanvas of [false, true]) {
      const label = `${cancellation || 'normal'} physical UP ${onCanvas ? 'canvas' : 'outside'}`;
      r.inputQueue = [];
      state.capture = 0;
      press();
      assert.deepEqual(r.inputQueue, [down], `${label}: actual renderer DOWN`);
      if (cancellation) {
        // Cancellation uses the current virtual cursor, not stale DOM coords.
        r._mouseX = 55; r._mouseY = 70;
        if (cancellation === 'blur') win.emit('blur');
        else {
          doc.hidden = true; doc.visibilityState = 'hidden';
          doc.emit('visibilitychange');
        }
        assert.deepEqual(r.inputQueue, [down, up], `${label}: cancellation pair`);
        assert.equal(win.count('mouseup', true), 0);
      }
      const event = physicalUp(onCanvas);
      assert.equal(event.stopped, !cancellation, `${label}: capture precedes target`);
      assert.deepEqual(r.inputQueue, [down, up], `${label}: one UP per physical press`);
      assert.equal(state.capture, 0x10002, 'queued UP has not dispatched');
      assert.equal(r._mouseButtonsMask, 0);
      assert.equal(r._directMouseDown, null);
      assert.equal(win.count('mouseup', true), 0);
      assert.equal(win.count('mousemove', true), 0);
      // Repeated page cancellation cannot add another release either.
      win.emit('blur'); doc.emit('visibilitychange');
      assert.deepEqual(r.inputQueue, [down, up], `${label}: cancellation is idempotent`);
      doc.hidden = false; doc.visibilityState = 'visible';
      doc.emit('visibilitychange');
      press();
      assert.deepEqual(r.inputQueue, [down, up, down], `${label}: fresh DOWN`);
      assert.equal(physicalUp(true).stopped, true);
      assert.deepEqual(r.inputQueue, [down, up, down, up], `${label}: fresh pair`);
      assert.deepEqual([sent, routed], [[], []], 'native input stayed queued');
      assert.equal(state.capture, 0x10002, 'capture still awaits guest UP dispatch');
      console.log(`PASS ${label}; fresh press; literal renderer pairs`);
    }
  }
  console.log('PASS 6 bridge/renderer scenarios, 12 physical presses (mock DOM/guest exports; no gameplay/FPS)');
} finally {
  intervals.clear();
  for (const [name, descriptor] of saved) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globalThis[name];
  }
}
