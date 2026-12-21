'use strict';

// DOM auxiliary presses must reach USER as WM_MBUTTON*, including capture,
// chords and cancellation. Legacy renderer numeric 1 remains left for CLI.
// https://www.w3.org/TR/uievents/#dom-mouseevent-button
// https://learn.microsoft.com/windows/win32/inputdev/wm-mbuttondown
const assert = require('assert/strict');
const { Win98Renderer } = require('../lib/renderer');
const regions = require('../lib/region-map.generated');
const listeners = new Map();
const add = (name, fn) => {
  if (!listeners.has(name)) listeners.set(name, new Set());
  listeners.get(name).add(fn);
};
const remove = (name, fn) => listeners.get(name)?.delete(fn);
const emit = (name, event = {}) => {
  for (const fn of [...listeners.get(name) || []]) fn(event);
};
const noop = () => {};
const ctx = new Proxy({}, { get: (_, key) => key === 'measureText'
  ? () => ({ width: 0 }) : noop });
const canvas = {
  width: 640, height: 480, style: {},
  getContext: () => ctx,
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 480 }),
  addEventListener: add, removeEventListener: remove,
  setAttribute: noop, focus: noop,
  classList: { toggle: noop },
};
global.window = { addEventListener: add, removeEventListener: remove };
global.document = {
  pointerLockElement: null, body: {}, documentElement: {}, activeElement: canvas,
  visibilityState: 'visible', addEventListener: add,
  getElementById: () => null, querySelectorAll: () => [], elementFromPoint: () => null,
};
const originalInterval = global.setInterval;
global.setInterval = () => ({ unref: noop });
const r = new Win98Renderer(canvas);
const memory = new WebAssembly.Memory({
  initial: Math.ceil((regions.BASE.DI_MOUSE_INPUT_STATE + 512) / 65536),
  maximum: Math.ceil((regions.BASE.DI_MOUSE_INPUT_STATE + 512) / 65536), shared: true,
});
r.wasmMemory = memory;
let capture = 0;
const wasm = { exports: {
  get_capture_hwnd: () => capture,
  get_authoritative_capture_hwnd: () => capture,
  wnd_top_level: hwnd => hwnd,
} };
r.wasm = wasm;
r.windows[100] = {
  hwnd: 100, visible: true, isChild: false, x: 10, y: 10, w: 200, h: 160,
  hasCaption: false, style: 0, zOrder: 1, wasm,
};
const event = (button, buttons, x = 40, y = 60) => ({
  button, buttons, clientX: x, clientY: y, ctrlKey: false, shiftKey: false,
  preventDefault: noop, stopPropagation: noop,
});
const messages = () => r.inputQueue.filter(e => e.msg >= 0x200 && e.msg <= 0x209);
try {
  require('../lib/browser-input').wireCanvasInput(canvas, r, {
    runningApps: [{ wine: { running: true } }], debugMode: false,
  });
  canvas.onmousedown(event(1, 4));
  assert.deepEqual(messages().map(e => [e.hwnd, e.msg, e.wParam, e.lParam]),
    [[100, 0x207, 16, (50 << 16) | 30]], 'DOM middle must not become a left press');
  assert.equal(r.getAsyncKeyState(4), 0x8001, 'middle held and press bit');
  assert.equal(r.getAsyncKeyState(4), 0x8000, 'middle press bit consumed once');
  assert.equal(r.getAsyncKeyState(1), 0, 'middle never presses left');
  emit('mousemove', event(1, 4, 80, 90));
  assert.equal(messages().find(e => e.msg === 0x200).wParam, 16);
  emit('mouseup', event(1, 0, 80, 90));
  const up = messages().at(-1);
  assert.deepEqual([up.hwnd, up.msg, up.wParam, up.lParam],
    [100, 0x208, 0, (80 << 16) | 70]);
  assert.equal(r.getAsyncKeyState(4), 0);
  const words = new Int32Array(memory.buffer), base = regions.BASE.DI_MOUSE_INPUT_STATE >>> 2;
  const types = [];
  for (let i = words[base + 2]; i < words[base + 3]; i++) types.push(words[base + 4 + i % 64] >>> 28);
  assert(types.includes(7) && types.includes(8), 'real middle DirectInput edges');
  assert(!types.includes(1) && !types.includes(2), 'no left DirectInput edges');

  r.inputQueue.length = 0;
  canvas.onmousedown(event(0, 1));
  canvas.onmousedown(event(1, 5));
  assert.equal(messages().at(-1).wParam, 17, 'left plus middle chord');
  emit('mouseup', event(1, 1));
  assert.equal(messages().at(-1).msg, 0x208);
  assert.equal(messages().at(-1).wParam, 1, 'middle release preserves left');
  emit('mouseup', event(0, 0));
  assert.equal(messages().at(-1).msg, 0x202);

  canvas.onmousedown(event(1, 4));
  emit('blur');
  assert.equal(messages().at(-1).msg, 0x208, 'blur releases the same middle button');
  assert.equal(r.peekAsyncKeyState(4), 0);
  canvas.onmousedown(event(1, 4));
  emit('mousemove', event(1, 0));
  assert.equal(messages().at(-1).msg, 0x208, 'physical loss retires middle only');

  r.inputQueue.length = 0;
  capture = 100;
  r.handleMouseDown(300, 240, 'middle', { doubleClick: true });
  assert.equal(messages().at(-1).msg, 0x209, 'captured middle double press');
  assert.equal(messages().at(-1).wParam, 16);
  r.handleMouseUp(300, 240, 'middle');
  assert.equal(messages().at(-1).msg, 0x208, 'captured middle release outside window');
  assert.equal(messages().at(-1).lParam, (230 << 16) | 290);
  capture = 0;
  for (const [button, down, up, mask] of [[0, 0x201, 0x202, 1], [1, 0x201, 0x202, 1], [2, 0x204, 0x205, 2]]) {
    r.handleMouseDown(40, 60, button);
    assert.equal(messages().at(-1).msg, down, 'legacy renderer button identity');
    assert.equal(messages().at(-1).wParam, mask);
    r.handleMouseUp(40, 60, button);
    assert.equal(messages().at(-1).msg, up);
  }
  console.log('PASS DOM middle USER messages, masks, VK/DI, chord, cancellation, capture and legacy neighbors');
} finally {
  global.setInterval = originalInterval;
}
