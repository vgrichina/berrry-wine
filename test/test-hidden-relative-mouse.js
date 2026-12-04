#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createCanvas } = require('../lib/canvas-compat');
const { Win98Renderer } = require('../lib/renderer');
const { createWindowHost } = require('../lib/host-window');

const renderer = new Win98Renderer(createCanvas(640, 480));
let cursorCount = -1;
let currentCursor = 0x67F00;
const guestExports = {
  get_cursor_display_count: () => cursorCount,
  get_cursor: () => currentCursor,
  clip_cursor_active: () => 0,
};
const wasm = { exports: guestExports };
renderer.wasm = wasm;
renderer.windows[1] = {
  hwnd: 1, visible: true, isChild: false, x: 0, y: 0, w: 640, h: 480,
  wasm, zOrder: 1,
};

assert.strictEqual(renderer.wantsHiddenMouse(320, 240), true,
  'a negative ShowCursor display count should hide the browser cursor');
assert.strictEqual(renderer.wantsRelativeMouse(320, 240), false,
  'a hidden cursor alone must not capture an ordinary desktop window');

renderer._exclusiveTransform = {
  hwnd: 1,
  srcX: 0, srcY: 0, srcW: 640, srcH: 480,
  dstX: 0, dstY: 0, dstW: 640, dstH: 480,
};
assert.strictEqual(renderer.wantsRelativeMouse(320, 240), false,
  'an exclusive software cursor must not imply relative capture');
assert.strictEqual(renderer.wantsRelativeMouse(320, 240, true), true,
  'explicit relative input remains available');

cursorCount = 0;
assert.strictEqual(renderer.wantsHiddenMouse(320, 240), false,
  'a nonnegative ShowCursor count should restore the browser cursor');
assert.strictEqual(renderer.wantsRelativeMouse(320, 240), false,
  'a visible unclipped guest should retain absolute browser input');

currentCursor = 0;
assert.strictEqual(renderer.wantsHiddenMouse(320, 240), true,
  'SetCursor(NULL) should hide the browser cursor independently of ShowCursor');
assert.strictEqual(renderer.wantsRelativeMouse(320, 240), false,
  'SetCursor(NULL) alone should not force an absolute-pointer game into relative capture');

const browserSource = fs.readFileSync(path.join(__dirname, '..', 'lib/browser-input.js'), 'utf8');
const pageSource = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
assert(browserSource.includes('mouseButtonPoint(e, pointerLocked())'),
  'a locked button-down should use the moving guest cursor rather than frozen client coordinates');
assert(pageSource.includes('canvas.guest-cursor-hidden { cursor: none !important; }'),
  'guest cursor hiding must outrank inline SetCursor styles');

// Original games change ShowCursor/SetCursor without moving the pointer.
// Run the actual adapter with an inert DOM and captured timers: no sleeps,
// live intervals, global DOM replacement, or copied cursor decision logic.
const canvas = renderer.canvas;
const classes = new Set();
Object.assign(canvas, {
  style: {},
  classList: {
    toggle(name, on) { if (on) classes.add(name); else classes.delete(name); },
  },
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 480 }),
  addEventListener() {},
  removeEventListener() {},
  setAttribute() {},
  focus() {},
});
const timers = new Map();
let timerId = 0;
const context = vm.createContext({
  window: { addEventListener() {}, removeEventListener() {} },
  document: {
    body: {}, documentElement: {}, activeElement: canvas,
    getElementById: () => null,
    addEventListener() {},
  },
  setInterval(fn, ms) { timers.set(++timerId, { fn, ms }); return timerId; },
  clearInterval(id) { timers.delete(id); },
  setTimeout() { throw new Error('stationary cursor test must not schedule timeouts'); },
  clearTimeout() {},
});
const { imports: host } = createWindowHost({ renderer }, {});
renderer._exclusiveTransform = null;
cursorCount = 0;
currentCursor = 0x67F00;
try {
  vm.runInContext(browserSource, context, { filename: 'lib/browser-input.js' });
  context.window.browserInput.wireCanvasInput(canvas, renderer, {
    runningApps: [{ wine: { running: true } }],
  });
  const polls = [...timers.values()].filter(timer => timer.ms === 100);
  assert.strictEqual(polls.length, 1, 'register exactly one 100ms cursor poll');
  const poll = polls[0].fn;
  // This is the only pointer event. Every later observation uses the same
  // registered callback, including restoration after NULL and negative count.
  canvas.onmousemove({ clientX: 320, clientY: 240 });
  host.set_cursor(currentCursor);
  const expectCursor = (hidden, style, message) => {
    assert.deepStrictEqual([classes.has('guest-cursor-hidden'), canvas.style.cursor],
      [hidden, style], message);
  };
  expectCursor(false, 'default', 'arrow at count zero is visible');
  cursorCount = -2;
  poll();
  expectCursor(true, 'default', 'negative count hides without changing selected arrow');
  cursorCount = -1;
  poll();
  expectCursor(true, 'default', 'increment to minus one remains hidden');
  cursorCount = 0;
  currentCursor = 0;
  host.set_cursor(currentCursor);
  poll();
  expectCursor(true, 'none', 'NULL independently hides at nonnegative count');
  currentCursor = 0x67F03;
  host.set_cursor(currentCursor);
  poll();
  expectCursor(false, 'crosshair', 'restoring a handle at zero clears NULL hiding');
  cursorCount = -1;
  host.set_cursor(currentCursor);
  poll();
  expectCursor(true, 'crosshair', 'selecting a handle cannot defeat negative count hiding');
  cursorCount = 0;
  poll();
  expectCursor(false, 'crosshair', 'zero reveals the preserved selected crosshair');
} finally {
  // The fake scheduler owns all intervals, including the unrelated keyboard
  // poll. Discard its callbacks even if an assertion fails; none were live.
  timers.clear();
}
assert.strictEqual(timers.size, 0, 'all captured interval callbacks released');

console.log('PASS  hidden cursors: renderer visibility, relative capture, stationary browser polling');
