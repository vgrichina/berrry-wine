#!/usr/bin/env node
'use strict';

// Actual DOM bridge -> Win98Renderer physical handlers -> actual inputQueue.
// Fake DOM/canvas context, guest exports (including a continuously held guest
// capture), timers, repaint and wake plumbing only. No browser, guest wndproc,
// gameplay, FPS or Windows reference run. Existing renderer modifier matrix
// tests cover injection and routing variants; this test covers bridge ordering.
const assert = require('node:assert/strict');
const { Win98Renderer } = require('../lib/renderer');

class FakeNode {}
function target() {
  const listeners = new Map();
  return Object.assign(new FakeNode(), {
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
    emit(type, e, phase) {
      // Window capture runs before canvas target handlers. At window's own
      // blur target, capture listeners precede non-capture listeners too.
      for (const capture of [true, false]) {
        if (phase !== undefined && capture !== phase) continue;
        for (const entry of [...(listeners.get(type) || [])]) {
          if (entry.capture === capture) entry.fn(e);
        }
      }
    },
    count(type, capture) {
      return (listeners.get(type) || []).filter(e => e.capture === capture).length;
    },
  });
}
const win = target();
const doc = Object.assign(target(), {
  body: new FakeNode(), documentElement: new FakeNode(),
  pointerLockElement: null, webkitPointerLockElement: null,
  hidden: false, visibilityState: 'visible',
  getElementById: () => null, querySelectorAll: () => [], elementFromPoint: () => null,
});
const canvas = Object.assign(target(), {
  width: 640, height: 480, style: {}, classList: { toggle() {} }, setAttribute() {},
  // Deliberately offset and scaled: DOM (120,80) -> screen (40,60).
  getBoundingClientRect: () => ({ left: 100, top: 50, width: 320, height: 240 }),
  focus() { doc.activeElement = canvas; },
  getContext() {
    return new Proxy({}, { get: (_, name) => name === 'measureText'
      ? () => ({ width: 0 }) : () => {} });
  },
});
const r = new Win98Renderer(canvas);
const actualQueue = r.inputQueue;
const sent = [];
const wasm = { exports: {
  get_capture_hwnd: () => 100,
  get_authoritative_capture_hwnd: () => 100,
  wnd_top_level: () => 100,
  wnd_mouse_msg_origin_x: () => 10, wnd_mouse_msg_origin_y: () => 20,
  wnd_window_screen_x: () => 10, wnd_window_screen_y: () => 20,
  ctrl_get_class: () => 0,
  send_message: (...args) => { sent.push(args); return 0; },
} };
r.wasm = wasm;
r.windows[100] = { hwnd: 100, visible: true, isChild: false, x: 10, y: 20,
  w: 400, h: 300, style: 0, zOrder: 1, wasm };
r.repaint = r.scheduleRepaint = r._wakeMessageWait = () => {};

const names = ['window', 'document', 'Node', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'];
const saved = new Map(names.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
const timers = new Set();
Object.assign(globalThis, {
  window: win, document: doc, Node: FakeNode,
  setInterval: fn => { timers.add(fn); return fn; }, clearInterval: fn => timers.delete(fn),
  setTimeout: fn => { timers.add(fn); return fn; }, clearTimeout: fn => timers.delete(fn),
});

let shift = false, ctrl = false;
function event(type, extra = {}) {
  return { type, target: canvas, shiftKey: shift, ctrlKey: ctrl, altKey: false, metaKey: false,
    stopped: false, preventDefault() {}, stopPropagation() { this.stopped = true; }, ...extra };
}
function key(type, vk) {
  if (vk === 16) shift = type === 'keydown';
  else ctrl = type === 'keydown';
  const e = event(type, { keyCode: vk, key: vk === 16 ? 'Shift' : 'Control',
    code: vk === 16 ? 'ShiftLeft' : 'ControlLeft', location: 1, repeat: false });
  win.emit(type, e, true);
  if (!e.stopped) win.emit(type, e, false);
}
function mouse(type, x, y, button, buttons, captured = true) {
  const e = event(type, { clientX: x, clientY: y, button, buttons });
  // No direct renderer calls: use actual registered window listeners, then
  // the real canvas handler only if propagation reached the target.
  win.emit(type, e, true);
  if (!e.stopped) canvas[`on${type}`](e);
  if (!e.stopped) win.emit(type, e, false);
  if (type !== 'mousedown') assert.equal(e.stopped, captured, `${type}: window capture ordering`);
}
function rows() {
  assert.equal(r.inputQueue, actualQueue, 'renderer constructor queue retained');
  return r.inputQueue.map(e => e.type === 'key' ? ['key', e.msg, e.wParam] :
    ['mouse', e.hwnd, e.msg, e.wParam, e.lParam >>> 0, e.mouseX, e.mouseY, e.mouseButtons]);
}
function verify(label, expected) {
  const actual = rows();
  // Print complete ordered evidence even on the first failure, then stop.
  console.log(JSON.stringify({ label, expected, actual }));
  assert.deepEqual(actual, expected, label);
  assert.deepEqual(sent, [], 'custom guest window input stayed queued');
  assert.equal(r._mouseButtonsMask, 0, 'all mouse buttons released');
  assert.equal(r.peekKeyDownState(16), 0, 'Shift released');
  assert.equal(r.peekKeyDownState(17), 0, 'Ctrl released');
  assert.equal(win.count('mouseup', true), 0, 'mouse capture removed');
  assert.equal(win.count('mousemove', true), 0, 'drag capture removed');
  r.inputQueue.length = 0;
  console.log(`PASS ${label}`);
}

// Literal oracles: MK_LBUTTON=1, MK_RBUTTON=2, MK_SHIFT=4, MK_CONTROL=8.
// Mouse rows: type, hwnd, message, wParam, client lParam, screen X/Y, buttons.
// Key rows remain in FIFO order to prove queued key UP changes physical state
// before later mouse messages without draining the real renderer queue.
const cases = [
  { label: 'Shift chord / left UP first', vk: 16, first: 0, expected: [
    ['key', 0x100, 16],
    ['mouse', 100, 0x201, 5, 0x0028001e, 40, 60, 1],
    ['mouse', 100, 0x200, 5, 0x00320028, 50, 70, 1],
    ['mouse', 100, 0x204, 7, 0x00320028, 50, 70, 3],
    ['mouse', 100, 0x200, 7, 0x003c0032, 60, 80, 3],
    ['mouse', 100, 0x202, 6, 0x0046003c, 70, 90, 2],
    ['mouse', 100, 0x200, 6, 0x00500046, 80, 100, 2],
    ['mouse', 100, 0x205, 4, 0x005a0050, 90, 110, 0],
    ['key', 0x101, 16],
  ] },
  { label: 'Shift chord / right UP first', vk: 16, first: 2, expected: [
    ['key', 0x100, 16],
    ['mouse', 100, 0x201, 5, 0x0028001e, 40, 60, 1],
    ['mouse', 100, 0x200, 5, 0x00320028, 50, 70, 1],
    ['mouse', 100, 0x204, 7, 0x00320028, 50, 70, 3],
    ['mouse', 100, 0x200, 7, 0x003c0032, 60, 80, 3],
    ['mouse', 100, 0x205, 5, 0x0046003c, 70, 90, 1],
    ['mouse', 100, 0x200, 5, 0x00500046, 80, 100, 1],
    ['mouse', 100, 0x202, 4, 0x005a0050, 90, 110, 0],
    ['key', 0x101, 16],
  ] },
  { label: 'Ctrl chord / left UP first', vk: 17, first: 0, expected: [
    ['key', 0x100, 17],
    ['mouse', 100, 0x201, 9, 0x0028001e, 40, 60, 1],
    ['mouse', 100, 0x200, 9, 0x00320028, 50, 70, 1],
    ['mouse', 100, 0x204, 11, 0x00320028, 50, 70, 3],
    ['mouse', 100, 0x200, 11, 0x003c0032, 60, 80, 3],
    ['mouse', 100, 0x202, 10, 0x0046003c, 70, 90, 2],
    ['mouse', 100, 0x200, 10, 0x00500046, 80, 100, 2],
    ['mouse', 100, 0x205, 8, 0x005a0050, 90, 110, 0],
    ['key', 0x101, 17],
  ] },
  { label: 'Ctrl chord / right UP first', vk: 17, first: 2, expected: [
    ['key', 0x100, 17],
    ['mouse', 100, 0x201, 9, 0x0028001e, 40, 60, 1],
    ['mouse', 100, 0x200, 9, 0x00320028, 50, 70, 1],
    ['mouse', 100, 0x204, 11, 0x00320028, 50, 70, 3],
    ['mouse', 100, 0x200, 11, 0x003c0032, 60, 80, 3],
    ['mouse', 100, 0x205, 9, 0x0046003c, 70, 90, 1],
    ['mouse', 100, 0x200, 9, 0x00500046, 80, 100, 1],
    ['mouse', 100, 0x202, 8, 0x005a0050, 90, 110, 0],
    ['key', 0x101, 17],
  ] },
  { label: 'Shift release during drag / left UP first', vk: 16, first: 0, release: true, expected: [
    ['key', 0x100, 16],
    ['mouse', 100, 0x201, 5, 0x0028001e, 40, 60, 1],
    ['mouse', 100, 0x200, 5, 0x00320028, 50, 70, 1],
    ['mouse', 100, 0x204, 7, 0x00320028, 50, 70, 3],
    ['key', 0x101, 16],
    ['mouse', 100, 0x200, 3, 0x003c0032, 60, 80, 3],
    ['mouse', 100, 0x202, 2, 0x0046003c, 70, 90, 2],
    ['mouse', 100, 0x200, 2, 0x00500046, 80, 100, 2],
    ['mouse', 100, 0x205, 0, 0x005a0050, 90, 110, 0],
  ] },
  { label: 'Ctrl release before mouse UP / right UP first', vk: 17, first: 2, release: true, expected: [
    ['key', 0x100, 17],
    ['mouse', 100, 0x201, 9, 0x0028001e, 40, 60, 1],
    ['mouse', 100, 0x200, 9, 0x00320028, 50, 70, 1],
    ['mouse', 100, 0x204, 11, 0x00320028, 50, 70, 3],
    ['key', 0x101, 17],
    ['mouse', 100, 0x200, 3, 0x003c0032, 60, 80, 3],
    ['mouse', 100, 0x205, 1, 0x0046003c, 70, 90, 1],
    ['mouse', 100, 0x200, 1, 0x00500046, 80, 100, 1],
    ['mouse', 100, 0x202, 0, 0x005a0050, 90, 110, 0],
  ] },
];

try {
  require('../lib/browser-input').wireCanvasInput(canvas, r, {
    runningApps: [{ wine: { running: true } }],
  });
  for (const c of cases) {
    key('keydown', c.vk);
    mouse('mousedown', 120, 80, 0, 1);
    mouse('mousemove', 125, 85, 0, 1);
    mouse('mousedown', 125, 85, 2, 3);
    if (c.release) key('keyup', c.vk);
    mouse('mousemove', 130, 90, 0, 3);
    const remaining = c.first === 0 ? 2 : 1;
    mouse('mouseup', 135, 95, c.first, remaining);
    assert.equal(win.count('mouseup', true), 1, 'other button retains browser capture');
    mouse('mousemove', 140, 100, 0, remaining);
    mouse('mouseup', 145, 105, c.first === 0 ? 2 : 0, 0);
    if (!c.release) key('keyup', c.vk);
    verify(c.label, c.expected);
  }

  key('keydown', 16); key('keydown', 17);
  mouse('mousedown', 120, 80, 0, 1);
  mouse('mousedown', 125, 85, 2, 3);
  mouse('mousemove', 130, 90, 0, 3);
  win.emit('blur', event('blur', { target: win }));
  // Blur capture cancels mouse first at the current virtual cursor; the
  // non-capture key cancellation then queues modifier releases. A later
  // physical mouse/key UP must add nothing, even at unrelated DOM coords.
  const afterBlur = rows();
  shift = ctrl = false;
  mouse('mouseup', 200, 150, 2, 1, false);
  mouse('mouseup', 210, 160, 0, 0, false);
  key('keyup', 17); key('keyup', 16);
  win.emit('blur', event('blur', { target: win }));
  assert.deepEqual(rows(), afterBlur, 'late physical releases / repeated blur add no messages');
  verify('Shift+Ctrl chord / blur cancellation', [
    ['key', 0x100, 16], ['key', 0x100, 17],
    ['mouse', 100, 0x201, 13, 0x0028001e, 40, 60, 1],
    ['mouse', 100, 0x204, 15, 0x00320028, 50, 70, 3],
    ['mouse', 100, 0x200, 15, 0x003c0032, 60, 80, 3],
    ['mouse', 100, 0x202, 14, 0x003c0032, 60, 80, 2],
    ['mouse', 100, 0x205, 12, 0x003c0032, 60, 80, 0],
    ['key', 0x101, 16], ['key', 0x101, 17],
  ]);

  // Fresh ownership after cancellation, including Ctrl UP before blur.
  key('keydown', 17);
  mouse('mousedown', 120, 80, 0, 1);
  mouse('mousedown', 125, 85, 2, 3);
  key('keyup', 17);
  mouse('mousemove', 130, 90, 0, 3);
  win.emit('blur', event('blur', { target: win }));
  verify('fresh Ctrl chord / Ctrl released before blur', [
    ['key', 0x100, 17],
    ['mouse', 100, 0x201, 9, 0x0028001e, 40, 60, 1],
    ['mouse', 100, 0x204, 11, 0x00320028, 50, 70, 3],
    ['key', 0x101, 17],
    ['mouse', 100, 0x200, 3, 0x003c0032, 60, 80, 3],
    ['mouse', 100, 0x202, 2, 0x003c0032, 60, 80, 2],
    ['mouse', 100, 0x205, 0, 0x003c0032, 60, 80, 0],
  ]);
  console.log('PASS 8 actual bridge/renderer chord scenarios (mock DOM/guest exports; no gameplay/FPS)');
} finally {
  timers.clear();
  for (const [name, descriptor] of saved) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globalThis[name];
  }
}
