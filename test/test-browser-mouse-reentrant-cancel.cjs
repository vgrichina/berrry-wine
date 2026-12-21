#!/usr/bin/env node
'use strict';

// Actual DOM bridge; fake DOM, renderer and timers only. No guest/gameplay/FPS.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../lib/browser-input'), 'utf8');
function fixture() {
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
      emit(type, e = {}) {
        const entries = [...(listeners.get(type) || [])];
        entries.sort((a, b) => Number(b.capture) - Number(a.capture));
        for (const { fn } of entries) fn(e);
      },
      captures(type) { return (listeners.get(type) || []).filter(e => e.capture).length; },
    };
  }
  const win = target();
  const doc = Object.assign(target(), {
    pointerLockElement: null, webkitPointerLockElement: null,
    body: {}, documentElement: {}, visibilityState: 'visible', hidden: false,
    getElementById: () => null, querySelectorAll: () => [], elementFromPoint: () => null,
  });
  const canvas = Object.assign(target(), {
    width: 640, height: 480, style: {}, classList: { toggle() {} }, setAttribute() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 480 }),
    // Lock changes below are external grants. Pending native request ownership
    // is covered by the acquisition/latch tests; a no-op request here would
    // invent a cancelled native request whose unlock never arrives.
    focus() { doc.activeElement = canvas; },
  });
  doc.activeElement = canvas;
  const calls = [], held = new Set(), physical = new Set();
  let hook = () => {}, depth = 0, maxDepth = 0;
  function record(type, x, y, button) {
    assert.ok(++depth <= 8, 'renderer callback recursion must be bounded');
    maxDepth = Math.max(maxDepth, depth);
    try {
      calls.push([type, x, y, button]);
      if (type === 'down') {
        assert.ok(!held.has(button), `literal DOWN ${button} requires retired previous ownership`);
        held.add(button);
      } else {
        assert.ok(held.has(button), `literal UP ${button} requires an unmatched DOWN`);
        held.delete(button);
      }
      hook(type, button);
    } finally { depth--; }
  }
  const renderer = {
    windows: {}, _exclusiveTransform: { hwnd: 1 }, _mouseX: 411, _mouseY: 233,
    _unmapExclusiveInputPoint: (x, y) => ({ x, y }), wantsRelativeMouse: () => true,
    handleMouseMove() {}, handleRelativeMouseMove() {}, handleMenuHover() {},
    handleMouseDown: (x, y, b) => record('down', x, y, b),
    handleMouseUp: (x, y, b) => record('up', x, y, b),
  };
  const context = { window: win, document: doc, module: { exports: {} },
    setInterval() { return 1; }, clearInterval() {}, setTimeout() { return 1; }, clearTimeout() {} };
  vm.runInNewContext(source, context, { filename: 'browser-input.js' });
  context.module.exports.wireCanvasInput(canvas, renderer, {
    runningApps: [{ relativeMouse: true, wine: { running: true } }],
  });
  const mouse = button => ({ button,
    buttons: [...physical].reduce((mask, b) => mask | (b === 2 ? 2 : b === 1 ? 4 : 1), 0),
    clientX: 10, clientY: 20,
    preventDefault() {}, stopPropagation() { this.stopped = true; } });
  return {
    calls, held, hook(fn) { hook = fn; }, maxDepth: () => maxDepth,
    down(button) {
      physical.add(button);
      const e = mouse(button);
      canvas.onmousedown(e);
    },
    up(button) {
      physical.delete(button);
      // Deliberately distinct from both DOWN and virtual cursor coordinates:
      // unlocked fresh presses use this point; relative chords keep virtual.
      const e = { ...mouse(button), clientX: 51, clientY: 62 }; win.emit('mouseup', e);
      if (!e.stopped) canvas.onmouseup(e);
    },
    lock(type) {
      doc[type === 'webkitpointerlockchange' ? 'webkitPointerLockElement' : 'pointerLockElement'] = canvas;
      doc.emit(type === 'webkitpointerlockchange' ? type : 'pointerlockchange');
    },
    cancel(type) {
      if (type === 'blur') win.emit('blur');
      else if (type === 'visibilitychange') {
        doc.visibilityState = 'hidden'; doc.hidden = true; doc.emit(type);
      } else {
        doc.pointerLockElement = doc.webkitPointerLockElement = null; doc.emit(type);
      }
    },
    capture(count) {
      for (const type of ['mouseup', 'mousemove', 'blur']) assert.equal(win.captures(type), count, type);
    },
  };
}
const D = (b, locked = false) => ['down', locked ? 411 : 10, locked ? 233 : 20, b];
const U = (b, relative = true) => ['up', relative ? 411 : 51, relative ? 233 : 62, b];
let cases = 0;
for (const cancel of ['blur', 'visibilitychange', 'pointerlockchange', 'webkitpointerlockchange']) {
  {
    const f = fixture(); f.down(0); f.lock(cancel); f.down(2);
    f.hook(type => { if (type === 'up') f.cancel('blur'); });
    f.cancel(cancel);
    assert.deepEqual(f.calls, [D(0), D(2, true), U(0), U(2)], `${cancel}: nested blur releases both once`);
    assert.equal(f.held.size, 0); f.capture(0);
    f.up(0); f.up(2); f.cancel(cancel);
    assert.equal(f.calls.length, 4, 'late physical releases cannot duplicate cancellation');
    assert.ok(f.maxDepth() <= 2); cases++;
  }
  {
    const f = fixture();
    const locked = cancel.endsWith('pointerlockchange');
    if (locked) f.lock(cancel); // A lock-loss event needs a preceding grant.
    f.hook(type => { if (type === 'down') f.cancel(cancel); });
    f.down(0);
    assert.deepEqual(f.calls, [D(0, locked), U(0)], `${cancel}: DOWN callback sees established ownership`);
    assert.equal(f.held.size, 0); f.capture(0); f.up(0);
    assert.equal(f.calls.length, 2); assert.equal(f.maxDepth(), 2); cases++;
  }
  {
    const f = fixture(); f.down(0); f.lock(cancel); f.down(2);
    let replaced = false;
    f.hook((type, button) => {
      if (type !== 'up' || button !== 0 || replaced) return;
      replaced = true; f.down(0);
    });
    f.cancel(cancel);
    // The old right press still owns the relative latch, even after lock loss.
    const expected = [D(0), D(2, true), U(0), D(0, true), U(2)];
    assert.deepEqual(f.calls, expected, `${cancel}: fresh left survives remaining old right cancellation`);
    assert.deepEqual([...f.held], [0]); f.capture(1);
    f.up(0); f.up(2);
    assert.deepEqual(f.calls, [...expected, U(0)]);
    assert.equal(f.held.size, 0); f.capture(0); assert.ok(f.maxDepth() <= 2); cases++;
  }
  // Nested blur retires the old right ownership, then replaces it before the
  // outer cancellation resumes its snapshot. The new press must survive.
  for (const fresh of [0, 2]) {
    const f = fixture(); f.down(0); f.lock(cancel); f.down(2);
    let replaced = false;
    f.hook((type, button) => {
      if (type !== 'up' || button !== 0 || replaced) return;
      replaced = true; f.cancel('blur'); f.down(fresh);
    });
    f.cancel(cancel);
    const stillLocked = cancel === 'blur' || cancel === 'visibilitychange';
    const expected = [D(0), D(2, true), U(0), U(2), D(fresh, stillLocked)];
    assert.deepEqual(f.calls, expected, `${cancel}: preserve fresh ${fresh} after nested cancellation`);
    assert.deepEqual([...f.held], [fresh]); f.capture(1);
    f.up(fresh);
    assert.deepEqual(f.calls, [...expected, U(fresh, stillLocked)],
      'fresh physical UP balances fresh DOWN at the virtual or unlocked event point');
    assert.equal(f.held.size, 0); f.capture(0);
    f.up(fresh === 0 ? 2 : 0);
    assert.equal(f.calls.length, 6, 'other cancelled physical UP stays suppressed');
    assert.ok(f.maxDepth() <= 2); cases++;
  }
  console.log(`PASS ${cancel}: nested UP blur, immediate DOWN cancellation, fresh left/right ownership`);
}
console.log(`PASS ${cases} reentrant mouse cases (mock DOM/renderer/timers; no gameplay/FPS)`);
