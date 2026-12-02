'use strict';

// Direct production CommonJS load; no source extraction or bookkeeping copy.
// Models window capture then widget dispatch, not browser propagation/layout.
// Renderer callbacks record literal transitions and externally held keys.
const assert = require('assert');
const TouchControls = require('../lib/touch-controls');

function target() {
  const listeners = [];
  return {
    listeners,
    addEventListener(type, fn, options) { listeners.push({ type, fn, options }); },
    removeEventListener(type, fn, options) {
      const capture = o => typeof o === 'boolean' ? o : !!(o && o.capture);
      const i = listeners.findIndex(r => r.type === type && r.fn === fn &&
        capture(r.options) === capture(options));
      assert.ok(i >= 0, 'remove registered listener');
      listeners.splice(i, 1);
    },
    dispatch(type, event) {
      for (const r of listeners.slice()) if (r.type === type) r.fn(event);
    },
  };
}

function element() {
  const classes = new Set();
  const el = Object.assign(target(), {
    children: [], parentNode: null, style: {}, className: '',
    classList: {
      add: c => classes.add(c), remove: c => classes.delete(c),
      contains: c => classes.has(c),
    },
    setAttribute() {},
    appendChild(child) { el.children.push(child); child.parentNode = el; return child; },
    removeChild(child) {
      const i = el.children.indexOf(child);
      assert.ok(i >= 0); el.children.splice(i, 1); child.parentNode = null; return child;
    },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 132, height: 132 }),
  });
  Object.defineProperty(el, 'firstChild', { get: () => el.children[0] || null });
  return el;
}

// A virtual monotonic clock and one-shot timer queue. Retain callbacks so tests
// can explicitly replay a delivered/cancelled callback to check idempotence.
let now = 1000;
let nextTimer = 1;
const pending = new Map();
const callbacks = new Map();
function schedule(fn, delay) {
  assert.ok(Number.isFinite(delay) && delay >= 0);
  const id = nextTimer++;
  pending.set(id, { at: now + delay, fn }); callbacks.set(id, fn);
  return id;
}
function advance(ms) {
  const end = now + ms;
  assert.ok(ms >= 0);
  for (;;) {
    const due = [...pending].filter(([, t]) => t.at <= end)
      .sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
    if (!due) break;
    const [id, timer] = due;
    now = timer.at; pending.delete(id); timer.fn();
  }
  now = end;
}
function onlyTimer() {
  assert.strictEqual(pending.size, 1, 'one deferred release');
  return [...pending.keys()][0];
}

const saved = new Map(['window', 'performance', 'setTimeout', 'clearTimeout']
  .map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
const win = target(); // No __waMinKeyHoldMs override: pin the production default.
const wrap = element();
const doc = Object.assign(target(), {
  body: element(), head: element(), createElement: element,
  getElementById: id => id === 'screen-wrap' ? wrap : null,
});
const keys = [];
const held = new Set();
const live = new Map();
const renderer = {
  handleKeyDown(vk) { keys.push(['down', vk]); held.add(vk); },
  handleKeyUp(vk) { keys.push(['up', vk]); held.delete(vk); },
};
function send(el, type, id) {
  const touch = { identifier: id, clientX: 20, clientY: 20 };
  if (type === 'touchstart') live.set(id, touch); else live.delete(id);
  const event = { type, changedTouches: [touch], touches: [...live.values()], preventDefault() {} };
  win.dispatch(type, event); el.dispatch(type, event);
}
function expect(sequence, externalHeld, owners, touches, timers, message) {
  assert.deepStrictEqual(keys, sequence, message + ': literal key sequence');
  assert.deepStrictEqual([...held], externalHeld, message + ': renderer held keys');
  assert.deepStrictEqual([...TouchControls._held], owners, message + ': touch owner counts');
  assert.strictEqual(TouchControls._touches.size, touches, message + ': tracked touches');
  assert.strictEqual(pending.size, timers, message + ': scheduler pending');
  assert.strictEqual(TouchControls._keyUpTimers.size, timers, message + ': production pending');
}
function clean() {
  assert.strictEqual(pending.size, 0);
  assert.strictEqual(held.size, 0);
  assert.strictEqual(TouchControls._held.size, 0);
  assert.strictEqual(TouchControls._touches.size, 0);
  keys.length = 0; live.clear();
}

try {
  for (const [k, value] of Object.entries({ window: win, performance: { now: () => now },
    setTimeout: schedule, clearTimeout: id => pending.delete(id) })) {
    Object.defineProperty(globalThis, k, { configurable: true, writable: true, value });
  }
  TouchControls.install({ document: doc, renderer });
  TouchControls.setLayout({ viewToggle: false, keyboard: false, buttons: [
    { vk: 0x5A, label: 'Z', pos: 'bl' },
    { vk: 0x5A, label: 'Z spare', pos: 'br' },
    { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
  ] });
  const [z, spare, esc] = TouchControls._widgets;
  assert.deepStrictEqual([z.textContent, spare.textContent, esc.textContent], ['Z', 'Z spare', 'Esc']);

  send(z, 'touchstart', 1);
  advance(10); send(z, 'touchend', 1);
  expect([['down', 0x5A]], [0x5A], [], 0, 1, 'quick tap defers up');
  const first = onlyTimer();
  send(z, 'touchend', 1); send(z, 'touchcancel', 1);
  assert.strictEqual(onlyTimer(), first, 'duplicate release does not replace timer');
  advance(89);
  expect([['down', 0x5A]], [0x5A], [], 0, 1, 'still held at 99 ms');
  advance(1);
  expect([['down', 0x5A], ['up', 0x5A]], [], [], 0, 0, 'up at 100 ms');
  callbacks.get(first)(); send(z, 'touchend', 1); advance(500);
  expect([['down', 0x5A], ['up', 0x5A]], [], [], 0, 0, 'duplicate callback and release inert');
  console.log('PASS quick tap default 100 ms boundary and duplicate timer/release');
  clean();

  send(z, 'touchstart', 2); advance(10); send(z, 'touchend', 2);
  const cancelled = onlyTimer();
  advance(20); send(z, 'touchstart', 3);
  expect([['down', 0x5A], ['up', 0x5A], ['down', 0x5A]], [0x5A], [[0x5A, 1]], 1, 0,
    'new touch flushes old up before new down');
  callbacks.get(cancelled)(); advance(70); // original deadline, new finger still down
  expect([['down', 0x5A], ['up', 0x5A], ['down', 0x5A]], [0x5A], [[0x5A, 1]], 1, 0,
    'cancelled callback cannot release the new held touch');
  send(z, 'touchend', 3); advance(29);
  expect([['down', 0x5A], ['up', 0x5A], ['down', 0x5A]], [0x5A], [], 0, 1,
    'second press gets its own minimum hold');
  advance(1);
  expect([['down', 0x5A], ['up', 0x5A], ['down', 0x5A], ['up', 0x5A]], [], [], 0, 0,
    'second up at second deadline');
  console.log('PASS retouch flush ordering, cancelled callback and restarted hold');
  clean();

  send(z, 'touchstart', 4); advance(10); send(spare, 'touchstart', 5);
  expect([['down', 0x5A]], [0x5A], [[0x5A, 2]], 2, 0, 'two owners share one down');
  send(z, 'touchend', 4); advance(10);
  expect([['down', 0x5A]], [0x5A], [[0x5A, 1]], 1, 0, 'first owner schedules no release');
  send(spare, 'touchend', 5); advance(79);
  expect([['down', 0x5A]], [0x5A], [], 0, 1, 'last owner defers to original press deadline');
  advance(1);
  expect([['down', 0x5A], ['up', 0x5A]], [], [], 0, 0, 'one up for two owners');
  console.log('PASS same-VK owners and last-owner deferred release');
  clean();

  send(esc, 'touchstart', 6); const pulse = onlyTimer();
  send(esc, 'touchcancel', 6); send(esc, 'touchcancel', 6);
  expect([['down', 0x1B]], [0x1B], [], 0, 1, 'cancel with pulse timer pending');
  assert.strictEqual(onlyTimer(), pulse, 'cancel retains one minimum-hold release');
  advance(100); callbacks.get(pulse)();
  expect([['down', 0x1B], ['up', 0x1B]], [], [], 0, 0, 'cancelled pulse pairs once');
  send(z, 'touchstart', 7); advance(5); send(z, 'touchcancel', 7);
  expect([['down', 0x1B], ['up', 0x1B], ['down', 0x5A]], [0x5A], [], 0, 1,
    'held-button cancel also respects minimum hold');
  advance(95);
  expect([['down', 0x1B], ['up', 0x1B], ['down', 0x5A], ['up', 0x5A]], [], [], 0, 0,
    'held cancel releases at deadline');
  console.log('PASS cancel with existing pulse timer and held-button cancel');
  clean();

  send(z, 'touchstart', 8); advance(5); send(z, 'touchend', 8);
  const globalRelease = onlyTimer();
  TouchControls.releaseAll(); TouchControls.releaseAll(); callbacks.get(globalRelease)();
  advance(200); send(z, 'touchend', 8);
  expect([['down', 0x5A], ['up', 0x5A]], [], [], 0, 0, 'releaseAll flushes pending exactly once');
  console.log('PASS repeated releaseAll with pending timer and stale callback');
  clean();

  send(z, 'touchstart', 9); advance(5); send(z, 'touchend', 9);
  const destroyed = onlyTimer();
  TouchControls.destroy(); TouchControls.destroy(); callbacks.get(destroyed)(); advance(200);
  send(z, 'touchend', 9); send(z, 'touchstart', 10);
  expect([['down', 0x5A], ['up', 0x5A]], [], [], 0, 0, 'destroy flushes pending and detaches input');
  assert.strictEqual(TouchControls.installed, false);
  assert.strictEqual(wrap.children.length, 0);
  assert.strictEqual(win.listeners.length, 0);
  console.log('PASS destroy with pending timer, duplicate destroy and detached events');
} finally {
  TouchControls.destroy();
  pending.clear(); callbacks.clear();
  for (const [k, descriptor] of saved) {
    if (descriptor) Object.defineProperty(globalThis, k, descriptor); else delete globalThis[k];
  }
}
