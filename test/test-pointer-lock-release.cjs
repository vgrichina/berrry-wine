#!/usr/bin/env node
'use strict';

// Actual DOM bridge, fake event targets/renderer; no browser or guest runs.
const assert = require('node:assert/strict');

function target() {
  const listeners = new Map();
  return {
    addEventListener(type, fn, options) {
      const capture = options === true || !!options?.capture;
      const entries = listeners.get(type) || [];
      if (!entries.some(entry => entry.fn === fn && entry.capture === capture)) {
        entries.push({ fn, capture });
      }
      listeners.set(type, entries);
    },
    removeEventListener(type, fn, options) {
      const capture = options === true || !!options?.capture;
      listeners.set(type, (listeners.get(type) || []).filter(entry =>
        entry.fn !== fn || entry.capture !== capture));
    },
    emit(type, event = {}) {
      for (const { fn } of [...(listeners.get(type) || [])].sort((a, b) => b.capture - a.capture)) fn(event);
    },
    count(type, capture) {
      return (listeners.get(type) || []).filter(entry => entry.capture === capture).length;
    },
  };
}

const saved = new Map(['window', 'document', 'setInterval', 'clearInterval'].map(name =>
  [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
const intervals = [];
global.setInterval = fn => { intervals.push(fn); return intervals.length; };
global.clearInterval = () => {};
const win = target();
const doc = Object.assign(target(), {
  pointerLockElement: null, webkitPointerLockElement: null,
  body: {}, documentElement: {}, visibilityState: 'visible', hidden: false,
  getElementById: () => null, querySelectorAll: () => [], elementFromPoint: () => null,
});
let requests = 0;
const canvas = Object.assign(target(), {
  width: 640, height: 480, style: {}, classList: { toggle() {} },
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 480 }),
  setAttribute() {}, focus() { doc.activeElement = canvas; },
});
doc.activeElement = canvas;
global.window = win;
global.document = doc;
const calls = [];
const held = new Set();
const renderer = {
  windows: {}, _exclusiveTransform: { hwnd: 1 }, _mouseX: 320, _mouseY: 240,
  _unmapExclusiveInputPoint: (x, y) => ({ x, y }),
  wantsRelativeMouse: () => true,
  handleMouseMove() {}, handleRelativeMouseMove() {}, handleMenuHover() {},
  handleMouseDown(x, y, button) {
    assert.ok(!held.has(button), 'DOWN requires retired previous ownership');
    calls.push(['down', x, y, button]); held.add(button);
  },
  handleMouseUp(x, y, button) { calls.push(['up', x, y, button]); held.delete(button); },
};
function mouse(button) {
  return { clientX: 10, clientY: 20, button, buttons: [1, 4, 2][button],
    ctrlKey: false, shiftKey: false, stopped: false,
    preventDefault() {}, stopPropagation() { this.stopped = true; } };
}
function physicalUp(button, onCanvas) {
  const e = mouse(button);
  e.buttons = 0;
  // Capture listeners precede the target property handler in a real DOM.
  win.emit('mouseup', e);
  if (onCanvas && !e.stopped) canvas.onmouseup(e);
}

try {
  require('../lib/browser-input').wireCanvasInput(canvas, renderer, {
    runningApps: [{ relativeMouse: true, wine: { running: true } }],
  });
  let cases = 0;
  for (const prefixed of [false, true]) {
    const field = prefixed ? 'webkitPointerLockElement' : 'pointerLockElement';
    const change = prefixed ? 'webkitpointerlockchange' : 'pointerlockchange';
    const otherChange = prefixed ? 'pointerlockchange' : 'webkitpointerlockchange';
    delete canvas.requestPointerLock;
    delete canvas.webkitRequestPointerLock;
    canvas[prefixed ? 'webkitRequestPointerLock' : 'requestPointerLock'] = function() {
      assert.equal(this, canvas);
      requests++;
    };
    for (const button of [0, 1, 2]) {
      // The renderer's numeric 1 is its historical left alias. DOM auxiliary
      // input must use the explicit middle identity introduced by cf714cbce.
      const guestButton = button === 1 ? 'middle' : button;
      for (const onCanvas of [false, true]) {
        const label = `${change} button=${button} laterUp=${onCanvas ? 'canvas' : 'outside'}`;
        calls.length = 0;
        renderer._mouseX = 320; renderer._mouseY = 240;
        const before = requests;
        canvas.onmousedown(mouse(button));
        assert.equal(requests, before + 1, label);
        doc[field] = canvas;
        doc.emit(change);
        assert.deepEqual(calls, [['down', 10, 20, guestButton]], `${label}: acquisition keeps down`);
        renderer._mouseX = 411; renderer._mouseY = 233;
        doc[field] = null;
        doc.emit(change);
        const pair = [['down', 10, 20, guestButton], ['up', 411, 233, guestButton]];
        assert.deepEqual(calls, pair, `${label}: loss cancels at virtual cursor`);
        assert.equal(held.size, 0, `${label}: no held renderer button`);
        assert.equal(win.count('mouseup', true), 0, `${label}: capture removed`);
        assert.equal(win.count('mousemove', true), 0, `${label}: drag removed`);
        doc.emit(change);
        doc.emit(otherChange);
        assert.deepEqual(calls, pair, `${label}: duplicate loss is idempotent`);
        physicalUp(button, onCanvas);
        assert.deepEqual(calls, pair, `${label}: later real mouseup must not duplicate up`);
        physicalUp(button, true);
        assert.deepEqual(calls, pair, `${label}: repeated unowned up stays retired`);
        canvas.onmousedown(mouse(button));
        // This fresh request needs its own native acquisition and unlock;
        // physical UP alone does not settle a browser acquisition request.
        doc[field] = canvas;
        doc.emit(change);
        physicalUp(button, true);
        assert.deepEqual(calls, [...pair, ['down', 10, 20, guestButton], ['up', 411, 233, guestButton]],
          `${label}: fresh press has exactly one down/up pair`);
        assert.equal(held.size, 0, label);
        assert.equal(win.count('mouseup', true), 0, label);
        doc[field] = null;
        doc.emit(change);
        console.log(`PASS ${label}`);
        cases++;
      }
    }
  }
  console.log(`PASS ${cases} pointer-lock cancellation cases (mock DOM/renderer)`);
  // Ordinary absolute clicks/drags keep their window capture release path.
  delete canvas.requestPointerLock;
  delete canvas.webkitRequestPointerLock;
  renderer.wantsRelativeMouse = () => false;
  for (const button of [0, 1, 2]) {
    const guestButton = button === 1 ? 'middle' : button;
    for (const drag of [false, true]) {
      calls.length = 0;
      canvas.onmousedown(mouse(button));
      if (drag) {
        win.emit('mousemove', { ...mouse(button), clientX: 80, clientY: 90 });
      }
      physicalUp(button, !drag);
      assert.deepEqual(calls, [['down', 10, 20, guestButton], ['up', 10, 20, guestButton]],
        `ordinary button=${button} drag=${drag}: exactly one absolute pair`);
      assert.equal(held.size, 0);
      assert.equal(win.count('mouseup', true), 0);
      assert.equal(win.count('mousemove', true), 0);
    }
  }
  // A cancellation latch belongs only to its button, not other producers.
  calls.length = 0;
  canvas.onmousedown(mouse(0));
  win.emit('blur');
  physicalUp(2, true);
  assert.deepEqual(calls, [['down', 10, 20, 0], ['up', 411, 233, 0], ['up', 10, 20, 2]],
    'cancelled left does not swallow an unrelated right release');
  physicalUp(0, true);
  assert.equal(calls.length, 3, 'cancelled left remains retired');
  console.log('PASS 6 ordinary click/drag cases and per-button cancellation ownership');
} finally {
  for (const [name, descriptor] of saved) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globalThis[name];
  }
}
