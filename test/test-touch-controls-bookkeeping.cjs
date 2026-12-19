'use strict';

// Direct CommonJS regression for production touch key bookkeeping. The fake
// DOM follows test-touch-controls.js, without its app/binary prerequisites.
// Synthetic dispatch below models window capture then the widget, not a real
// browser's propagation, hit testing, layout, or TouchEvent implementation.
const assert = require('assert');
const TouchControls = require('../lib/touch-controls');

const added = [];
const removed = [];
const targets = [];
const captureOf = options => typeof options === 'boolean' ? options : !!(options && options.capture);

function makeTarget() {
  const target = {
    listeners: [],
    addEventListener(type, fn, options) {
      const record = { target, type, fn, capture: captureOf(options) };
      target.listeners.push(record);
      added.push(record);
    },
    removeEventListener(type, fn, options) {
      const capture = captureOf(options);
      const index = target.listeners.findIndex(r => r.type === type && r.fn === fn && r.capture === capture);
      removed.push({ target, type, fn, capture, matched: index >= 0 });
      if (index >= 0) target.listeners.splice(index, 1);
    },
    dispatch(type, event) {
      for (const r of target.listeners.slice()) if (r.type === type) r.fn(event);
    },
  };
  targets.push(target);
  return target;
}

function makeEl() {
  const classes = new Set();
  const el = Object.assign(makeTarget(), {
    children: [], parentNode: null, style: {}, className: '',
    classList: {
      add: name => classes.add(name), remove: name => classes.delete(name),
      contains: name => classes.has(name),
    },
    setAttribute() {},
    appendChild(child) { child.parentNode = el; el.children.push(child); return child; },
    removeChild(child) {
      const index = el.children.indexOf(child);
      assert.ok(index >= 0);
      el.children.splice(index, 1); child.parentNode = null; return child;
    },
    getBoundingClientRect: () => ({ left: 100, top: 300, width: 132, height: 132 }),
  });
  Object.defineProperty(el, 'firstChild', { get: () => el.children[0] || null });
  return el;
}

const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
const windowTarget = makeTarget();
windowTarget.__waMinKeyHoldMs = 0; // Test ownership, without wall-clock release deferral.
globalThis.window = windowTarget;
const wrap = makeEl();
const doc = Object.assign(makeTarget(), {
  body: makeEl(), head: makeEl(), createElement: makeEl,
  getElementById: id => id === 'screen-wrap' ? wrap : null,
});
const keys = [];
const liveTouches = new Map();
const renderer = {
  handleKeyDown: vk => keys.push(['down', vk]),
  handleKeyUp: vk => keys.push(['up', vk]),
};
function send(el, type, id, x = 0, y = 0) {
  const touch = { identifier: id, clientX: x, clientY: y };
  if (type === 'touchstart' || type === 'touchmove') liveTouches.set(id, touch);
  else liveTouches.delete(id);
  const event = { type, changedTouches: [touch], touches: [...liveTouches.values()], preventDefault() {} };
  windowTarget.dispatch(type, event);
  el.dispatch(type, event);
}
function expectKeys(expected, message) { assert.deepStrictEqual(keys, expected, message); }

try {
  TouchControls.install({ document: doc, renderer });
  TouchControls.setLayout({
    viewToggle: false, keyboard: false,
    buttons: [
      { vk: 0x5A, label: 'Z', pos: 'bl' },
      { vk: 0x5A, label: 'Z spare', pos: 'br' },
    ],
    dpad: { pos: 'bl', ways: 4 },
  });
  assert.strictEqual(wrap.children.length, 1, 'overlay mounted');
  const [z, spare, pad] = TouchControls._widgets;
  assert.strictEqual(z.textContent, 'Z');
  assert.strictEqual(spare.textContent, 'Z spare');
  assert.strictEqual(pad.className, 'tc-dpad');

  send(z, 'touchstart', 1);
  send(spare, 'touchstart', 2);
  expectKeys([['down', 0x5A]], 'two widgets sharing Z send one keydown');
  send(z, 'touchend', 1);
  send(z, 'touchend', 1);
  expectKeys([['down', 0x5A]], 'release and duplicate release leave the second owner holding Z');
  send(spare, 'touchcancel', 2);
  send(spare, 'touchcancel', 2);
  expectKeys([['down', 0x5A], ['up', 0x5A]], 'last owner cancel releases Z exactly once');
  console.log('PASS same-VK two-widget ownership, duplicate release and cancel');

  keys.length = 0;
  send(z, 'touchstart', 3);
  send(z, 'touchstart', 4);
  send(z, 'touchend', 3);
  expectKeys([['down', 0x5A]], 'two fingers on one button also share ownership');
  send(z, 'touchend', 4);
  expectKeys([['down', 0x5A], ['up', 0x5A]], 'last finger releases the literal Z key');
  console.log('PASS same-button two-touch ownership');

  keys.length = 0;
  send(pad, 'touchstart', 5, 166, 366);
  send(pad, 'touchmove', 5, 220, 366); // pushed right from where it landed
  expectKeys([['down', 0x27]], 'right sends VK_RIGHT');
  send(pad, 'touchmove', 5, 166, 310);
  expectKeys([['down', 0x27], ['up', 0x27], ['down', 0x26]], 'swap releases Right before pressing Up');
  send(pad, 'touchmove', 5, 166, 310);
  expectKeys([['down', 0x27], ['up', 0x27], ['down', 0x26]], 'unchanged direction emits no duplicate press');
  send(pad, 'touchcancel', 5, 166, 310);
  send(pad, 'touchend', 5, 166, 310);
  expectKeys([['down', 0x27], ['up', 0x27], ['down', 0x26], ['up', 0x26]], 'cancel pairs Up once, even with a later end');
  console.log('PASS dpad literal direction swap and cancel pairing');

  keys.length = 0;
  send(z, 'touchstart', 6);
  TouchControls.releaseAll();
  TouchControls.releaseAll();
  send(z, 'touchend', 6);
  expectKeys([['down', 0x5A], ['up', 0x5A]], 'repeated releaseAll and late end do not duplicate keyup');
  console.log('PASS duplicate global release and late touchend');

  keys.length = 0;
  send(z, 'touchstart', 7);
  send(pad, 'touchstart', 8, 166, 366);
  send(pad, 'touchmove', 8, 110, 366);
  expectKeys([['down', 0x5A], ['down', 0x25]], 'Z and Left are held before destroy');
  assert.ok(added.some(r => r.target === windowTarget && r.capture), 'capture listeners exercised');
  assert.ok(added.some(r => r.target === z && !r.capture), 'widget listeners exercised');
  TouchControls.destroy();
  expectKeys([['down', 0x5A], ['down', 0x25], ['up', 0x5A], ['up', 0x25]], 'destroy pairs each held literal key');
  assert.strictEqual(wrap.children.length, 0, 'overlay detached');
  assert.strictEqual(TouchControls.installed, false);
  assert.strictEqual(TouchControls._touches.size, 0);
  assert.strictEqual(TouchControls._held.size, 0);
  assert.strictEqual(removed.length, added.length, 'every registration has a removal');
  for (const r of removed) assert.ok(r.matched, 'removal matches target, type, callback identity and capture');
  for (const target of targets) assert.strictEqual(target.listeners.length, 0, 'no listeners remain');
  send(z, 'touchstart', 9);
  send(pad, 'touchend', 8, 110, 366);
  TouchControls.destroy();
  TouchControls.releaseAll();
  expectKeys([['down', 0x5A], ['down', 0x25], ['up', 0x5A], ['up', 0x25]], 'detached widgets and repeated teardown emit nothing');
  assert.strictEqual(removed.length, added.length, 'second destroy removes nothing twice');
  console.log('PASS destroy while held, listener removal identity and inert detached widgets');
} finally {
  TouchControls.destroy();
  if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
  else delete globalThis.window;
}
