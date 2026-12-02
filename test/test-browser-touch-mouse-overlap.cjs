#!/usr/bin/env node
'use strict';

// Actual DOM bridge, using the fake targets from the multibutton fixture and
// injected touch timers from test-web-touch-input. No browser or guest runs.
// The renderer has one bit per guest button (renderer-input.js), not a count
// of physical owners. Two left DOWN calls therefore do not demand two guest
// held bits. Shared-left cases check routing/capture and final neutral state;
// distinct right-mouse/left-touch cases also check independent guest state.
const assert = require('node:assert/strict');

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
    emit(type, e) {
      // Capture runs before bubble at window. stopPropagation does not stop
      // other listeners on that same target; the caller handles the next node.
      for (const { fn } of [...(listeners.get(type) || [])].sort((a, b) => b.capture - a.capture)) fn(e);
    },
    captures(type) { return (listeners.get(type) || []).filter(e => e.capture).length; },
  };
}
function event(fields) {
  return { preventDefault() {}, stopPropagation() { this.stopped = true; }, ...fields };
}

function fixture(immediate, run) {
  const globals = new Map(['window', 'document', 'setInterval', 'clearInterval'].map(k =>
    [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  const modulePath = require.resolve('../lib/browser-input');
  const previousModule = require.cache[modulePath];
  const win = target();
  const doc = Object.assign(target(), {
    pointerLockElement: null, webkitPointerLockElement: null,
    body: {}, documentElement: {}, hidden: false, visibilityState: 'visible',
    getElementById: () => null, querySelectorAll: () => [], elementFromPoint: () => null,
  });
  const canvas = Object.assign(target(), {
    width: 640, height: 480, style: {}, classList: { toggle() {} }, setAttribute() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 480 }),
    focus() { doc.activeElement = canvas; },
  });
  const calls = [];
  const held = new Set(); // Shared guest bits, deliberately not physical refcounts.
  const timers = new Map();
  let nextTimer = 0;
  const renderer = {
    windows: {}, _mouseX: 411, _mouseY: 233,
    _unmapExclusiveInputPoint: (x, y) => ({ x, y }),
    handleMouseDown(...args) { calls.push(['down', ...args]); held.add(args[2]); },
    handleMouseUp(...args) { calls.push(['up', ...args]); held.delete(args[2]); },
    handleMouseMove(...args) { calls.push(['move', ...args]); },
    handleMenuHover(...args) { calls.push(['hover', ...args]); },
  };
  const physical = (button, buttons, x = 10, y = 20) => event({
    button, buttons, clientX: x, clientY: y, ctrlKey: false, shiftKey: false,
    // A real mouse on a touch-capable laptop, never a compatibility mouse event.
    sourceCapabilities: { firesTouchEvents: false },
  });
  function down(button, buttons) {
    const e = physical(button, buttons);
    win.emit('mousedown', e);
    if (!e.stopped) canvas.onmousedown(e);
  }
  function up(button, buttons, onCanvas = false) {
    const e = physical(button, buttons, 30, 40);
    win.emit('mouseup', e);
    if (onCanvas && !e.stopped) canvas.onmouseup(e);
  }
  function move(buttons) {
    win.emit('mousemove', physical(0, buttons, 15, 25));
  }
  function touch(type, x = 100, y = 120) {
    const t = { identifier: 7, clientX: x, clientY: y };
    const e = event({ type, changedTouches: [t], touches: /end|cancel/.test(type) ? [] : [t] });
    win.emit(type, e);
    if (type === 'touchstart' && !e.stopped) canvas.emit(type, e);
  }
  function capture(mouse, finger) {
    for (const type of ['mouseup', 'mousemove', 'blur']) assert.equal(win.captures(type), mouse, type);
    for (const type of ['touchmove', 'touchend', 'touchcancel']) assert.equal(win.captures(type), finger, type);
  }
  try {
    global.window = win; global.document = doc;
    global.setInterval = () => 1; global.clearInterval = () => {};
    delete require.cache[modulePath];
    require(modulePath).wireCanvasInput(canvas, renderer, {
      runningApps: [{ mobileTouch: 'direct', touchControls: { mouseJoystick: immediate }, wine: { running: true } }],
      setTimeout(fn) { const id = ++nextTimer; timers.set(id, fn); return id; },
      clearTimeout(id) { timers.delete(id); },
    });
    run({ calls, held, win, down, up, move, touch, capture, timers });
    capture(0, 0);
    assert.equal(held.size, 0, 'all guest button bits neutral after actual releases');
    assert.equal(timers.size, 0, 'touch timer retired');
  } finally {
    timers.clear();
    delete require.cache[modulePath];
    if (previousModule) require.cache[modulePath] = previousModule;
    for (const [k, descriptor] of globals) {
      if (descriptor) Object.defineProperty(globalThis, k, descriptor);
      else delete globalThis[k];
    }
  }
}

const mouseOptions = { ctrlKey: false, shiftKey: false };
let cases = 0;
function check(label, immediate, run) {
  fixture(immediate, run);
  console.log(`PASS ${label}`);
  cases++;
}

for (const button of [2, 0]) {
  for (const ending of ['touchend', 'touchcancel']) {
    for (const first of ['mouse', 'touch']) {
      check(`button=${button} ${ending} first=${first}`, true, f => {
        if (first === 'mouse') { f.down(button, button === 2 ? 2 : 1); f.touch('touchstart'); }
        else { f.touch('touchstart'); f.down(button, button === 2 ? 2 : 1); }
        const mouse = ['down', 10, 20, button, mouseOptions];
        const finger = [['move', 100, 120, { teleport: true }], ['down', 100, 120, 0]];
        const prefix = first === 'mouse' ? [mouse, ...finger] : [...finger, mouse];
        assert.deepEqual(f.calls, prefix);
        // A real physical drag sample, with the held mouse button bit, arrives
        // while the finger is also down. Touch events have no mouse buttons.
        f.move(button === 2 ? 2 : 1);
        prefix.push(['move', 15, 25]);
        assert.deepEqual(f.calls, prefix);
        f.capture(1, 1);
        f.touch(ending, 140, 160);
        const release = ending === 'touchend' ? ['up', 140, 160, 0] : ['up', 100, 120, 0];
        assert.deepEqual(f.calls, [...prefix, release]);
        f.capture(1, 0); // Finger retirement cannot remove physical drag capture.
        if (button === 2) assert.deepEqual([...f.held], [2], 'distinct right button remains down');
        // Actual release outside canvas must still reach the bridge.
        f.up(button, 0);
        assert.deepEqual(f.calls, [...prefix, release, ['up', 30, 40, button]]);
      });
    }
  }
  check(`physical button=${button} released while touch remains`, true, f => {
    f.touch('touchstart');
    f.down(button, button === 2 ? 2 : 1);
    f.up(button, 0, true);
    f.capture(0, 1);
    if (button === 2) assert.deepEqual([...f.held], [0], 'distinct touch left remains down');
    f.touch('touchmove', 140, 160);
    f.touch('touchend', 140, 160);
    assert.deepEqual(f.calls, [
      ['move', 100, 120, { teleport: true }], ['down', 100, 120, 0],
      ['down', 10, 20, button, mouseOptions], ['up', 30, 40, button],
      ['move', 140, 160], ['up', 140, 160, 0],
    ]);
  });
}

check('delayed direct touch drag ends while physical right remains', false, f => {
  f.down(2, 2);
  f.touch('touchstart');
  f.touch('touchmove', 140, 160); // Crosses the real direct-touch drag threshold.
  f.touch('touchend', 140, 160);
  f.capture(1, 0);
  assert.deepEqual([...f.held], [2]);
  f.up(2, 0);
  assert.deepEqual(f.calls, [
    ['down', 10, 20, 2, mouseOptions], ['move', 100, 120, { teleport: true }],
    ['move', 100, 120], ['down', 100, 120, 0], ['move', 140, 160],
    ['up', 140, 160, 0], ['up', 30, 40, 2],
  ]);
});

for (const onCanvas of [false, true]) {
  check(`blur then touchcancel, late physical up canvas=${onCanvas}, fresh presses`, true, f => {
    f.down(2, 2);
    f.touch('touchstart');
    f.win.emit('blur', event({ type: 'blur' }));
    // Blur cancels physical mouse capture; active touch has its own lifecycle.
    // Do not infer touchcancel solely from blur or require touch refcounting.
    f.capture(0, 1);
    assert.deepEqual([...f.held], [0]);
    f.up(2, 0, onCanvas);
    f.touch('touchcancel');
    f.capture(0, 0);
    f.down(2, 2);
    f.up(2, 0, true);
    f.touch('touchstart');
    f.touch('touchend', 140, 160);
    assert.deepEqual(f.calls, [
      ['down', 10, 20, 2, mouseOptions], ['move', 100, 120, { teleport: true }],
      ['down', 100, 120, 0], ['up', 411, 233, 2], ['up', 100, 120, 0],
      ['down', 10, 20, 2, mouseOptions], ['up', 30, 40, 2],
      ['move', 100, 120, { teleport: true }], ['down', 100, 120, 0], ['up', 140, 160, 0],
    ]);
  });
}

console.log(`PASS ${cases} actual-bridge overlap cases (mock DOM/renderer/timers; no gameplay/FPS)`);
