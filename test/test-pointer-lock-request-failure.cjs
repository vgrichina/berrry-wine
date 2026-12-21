#!/usr/bin/env node
'use strict';

// Actual wireCanvasInput with mock DOM/renderer and controlled native Promises.
// Window capture runs before canvas property handlers; no browser/game claims.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../lib/browser-input'), 'utf8');
function target() {
  const listeners = new Map();
  return {
    addEventListener(type, fn, options) {
      const capture = options === true || !!options?.capture;
      const entries = listeners.get(type) || [];
      if (!entries.some(entry => entry.fn === fn && entry.capture === capture)) entries.push({ fn, capture });
      listeners.set(type, entries);
    },
    removeEventListener(type, fn, options) {
      const capture = options === true || !!options?.capture;
      listeners.set(type, (listeners.get(type) || []).filter(entry => entry.fn !== fn || entry.capture !== capture));
    },
    emit(type, e = {}) {
      for (const { fn } of [...(listeners.get(type) || [])].sort((a, b) => b.capture - a.capture)) fn(e);
    },
    count(type) { return listeners.get(type)?.length || 0; },
  };
}
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
function fixture(prefixed, automatic) {
  const win = target();
  const doc = Object.assign(target(), {
    pointerLockElement: null, webkitPointerLockElement: null,
    body: {}, documentElement: {}, visibilityState: 'visible',
    getElementById: () => null, querySelectorAll: () => [], elementFromPoint: () => null,
  });
  const canvas = Object.assign(target(), {
    width: 640, height: 480, style: {}, classList: { toggle() {} }, setAttribute() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 480 }),
    focus() { doc.activeElement = canvas; },
  });
  doc.activeElement = canvas;
  const calls = [], held = new Set();
  const renderer = {
    windows: {}, _exclusiveTransform: { hwnd: 1 }, _mouseX: 320, _mouseY: 240,
    wantsRelativeMouse: () => true,
    _unmapExclusiveInputPoint: (x, y) => ({ x, y }), handleMenuHover() {},
    handleMouseDown(x, y, b) {
      assert.ok(!held.has(b), 'DOWN requires retired previous ownership');
      calls.push(['down', x, y, b]); held.add(b);
    },
    handleMouseMove(x, y) { calls.push(['move', x, y]); this._mouseX = x; this._mouseY = y; },
    handleMouseUp(x, y, b) {
      assert.ok(held.has(b), 'UP requires an unmatched DOWN');
      calls.push(['up', x, y, b]); held.delete(b);
    },
    handleRelativeMouseMove(x, y, options) {
      assert.equal(options.guestCounts, true); calls.push(['relative', x, y]);
    },
  };
  let request = () => {}, requests = 0;
  canvas[prefixed ? 'webkitRequestPointerLock' : 'requestPointerLock'] = function(...args) {
    assert.equal(this, canvas); assert.deepEqual(args, []); requests++; return request();
  };
  const context = vm.createContext({ window: win, document: doc, module: { exports: {} },
    setInterval: () => 1, clearInterval() {}, setTimeout: () => 1, clearTimeout() {} });
  vm.runInContext(source, context, { filename: 'lib/browser-input.js' });
  const app = { ...(automatic ? {} : { relativeMouse: true }), wine: { running: true } };
  const apps = [app];
  context.module.exports.wireCanvasInput(canvas, renderer, { runningApps: apps });
  function mouse(x = 10, y = 20, button = 0, buttons = 1) {
    return { clientX: x, clientY: y, button, buttons, movementX: 7, movementY: -3,
      preventDefault() {}, stopPropagation() { this.stopped = true; } };
  }
  function move(x, y, buttons = 1) {
    const e = mouse(x, y, 0, buttons);
    win.emit('mousemove', e);
    if (!e.stopped) canvas.onmousemove(e);
  }
  function down(e = mouse()) {
    win.emit('mousedown', e);
    if (!e.stopped) canvas.onmousedown(e);
  }
  function up(button = 0, buttons = 0) {
    const e = mouse(80, 90, button, buttons);
    win.emit('mouseup', e);
    if (!e.stopped) canvas.onmouseup(e);
  }
  function lock(on) {
    doc[prefixed ? 'webkitPointerLockElement' : 'pointerLockElement'] = on ? canvas : null;
    doc.emit(prefixed ? 'webkitpointerlockchange' : 'pointerlockchange');
  }
  return { win, doc, canvas, calls, held, renderer, mouse, down, move, up, lock, app, apps,
    error: () => doc.emit(prefixed ? 'webkitpointerlockerror' : 'pointerlockerror'),
    request: fn => { request = fn; }, requests: () => requests };
}
const pair = [['down', 10, 20, 0], ['move', 80, 90], ['up', 80, 90, 0]];
async function main() {
  let cases = 0;
  for (const prefixed of [false, true]) for (const automatic of [false, true]) {
    for (const mode of ['throw', 'error-event', 'promise-reject', 'event-and-reject']) {
      const f = fixture(prefixed, automatic), pending = deferred();
      const label = `${prefixed ? 'WebKit' : 'standard'} ${automatic ? 'auto' : 'explicit'} ${mode}`;
      f.request(() => {
        if (mode === 'throw') throw new Error('request denied synchronously');
        return mode === 'error-event' ? undefined : pending.promise;
      });
      f.down();
      if (mode !== 'throw') {
        f.move(30, 40);
        assert.deepEqual(f.calls, [['down', 10, 20, 0]], `${label}: pending movement held`);
        // A browser error task may both reject the promise and dispatch error.
        // Promise reactions run only at the microtask checkpoint after dispatch.
        if (mode !== 'error-event') pending.reject(new Error('request denied asynchronously'));
        if (mode !== 'promise-reject') f.error();
        await Promise.resolve();
      }
      f.move(80, 90); f.up();
      assert.deepEqual(f.calls, pair, `${label}: literal absolute fallback DOWN/MOVE/UP`);
      assert.equal(f.held.size, 0, label);
      assert.equal(f.win.count('mousemove'), 0, label);
      assert.equal(f.win.count('mouseup'), 0, label);
      assert.equal(f.requests(), 1, `${label}: no untrusted retry`);

      // Fresh activation succeeds: the acquisition click is gated until UP,
      // then normal relative motion resumes. No failed-press state leaks.
      f.calls.length = 0;
      const success = deferred(); f.request(() => success.promise);
      f.down(); f.lock(true); success.resolve();
      await Promise.resolve();
      f.move(1, 2); f.up(); f.move(1, 2, 0);
      assert.deepEqual(f.calls, [['down', 10, 20, 0], ['up', 80, 90, 0], ['relative', 7, -3]],
        `${label}: fresh successful press and resumed counts`);
      assert.equal(f.held.size, 0, label);
      assert.equal(f.requests(), 2, label);
      console.log(`PASS ${label}`); cases++;
    }
  }
  for (const prefixed of [false, true]) {
    const fallback = fixture(prefixed, false);
    delete fallback.canvas.requestPointerLock;
    delete fallback.canvas.webkitRequestPointerLock;
    fallback.down(); fallback.move(80, 90); fallback.up();
    assert.deepEqual(fallback.calls, pair, 'failure fallback matches unavailable pointer-lock API');
    console.log(`PASS ${prefixed ? 'WebKit' : 'standard'} unavailable API fallback contract`);
    cases++;

    const chord = fixture(prefixed, false), denied = deferred();
    chord.request(() => denied.promise);
    chord.down();
    chord.down(chord.mouse(10, 20, 2, 3));
    denied.reject(new Error('both requests denied')); chord.error();
    await Promise.resolve();
    chord.move(80, 90, 3); chord.up(0, 2); chord.move(100, 110, 2); chord.up(2);
    assert.deepEqual(chord.calls, [
      ['down', 10, 20, 0], ['down', 320, 240, 2], ['move', 80, 90],
      ['up', 80, 90, 0], ['move', 100, 110], ['up', 80, 90, 2],
    ], 'failed overlapping requests preserve both presses and absolute drag/release order');
    assert.equal(chord.held.size, 0);
    assert.equal(chord.win.count('mouseup'), 0);
    console.log(`PASS ${prefixed ? 'WebKit' : 'standard'} failed overlapping left/right requests`);
    cases++;

    for (const owner of ['same', 'cancelled-replacement', 'retired-replacement']) {
      const f = fixture(prefixed, false), old = deferred(), fresh = deferred();
      f.request(() => old.promise); f.down(); f.up();
      assert.equal(f.requests(), 1, 'physical UP does not settle native acquisition');
      if (owner !== 'same') {
        if (owner === 'cancelled-replacement') f.win.emit('blur');
        f.app.wine.running = false;
        f.apps.splice(0, 1, { relativeMouse: true, wine: { running: true } });
      }
      f.calls.length = 0;
      f.request(() => fresh.promise); f.down();
      assert.equal(f.requests(), 1, 'unresolved old native request cannot be replaced by a fresh press');
      f.move(30, 40);
      const beforeRejection = [['down', 10, 20, 0], ...(owner === 'same' ? [] : [['move', 30, 40]])];
      assert.deepEqual(f.calls, beforeRejection,
        'same guest shares pending gate; cancelled or retired owner leaves fresh press absolute');
      old.reject(new Error('delayed old rejection')); await Promise.resolve();
      f.move(80, 90); f.up();
      assert.deepEqual(f.calls, [...beforeRejection, ['move', 80, 90], ['up', 80, 90, 0]],
        'old rejection preserves fresh press ownership and absolute fallback');
      assert.equal(f.held.size, 0);
      assert.equal(f.win.count('mouseup'), 0);

      // Only after the old native outcome may another trusted DOWN issue a
      // genuinely fresh request. Native Promises settle once: another reject
      // cannot invoke the old reaction again. Its untagged error task may lag.
      f.calls.length = 0;
      f.down();
      assert.equal(f.requests(), 2, 'fresh gate belongs to a distinct native request');
      old.reject(new Error('already settled old rejection')); f.error();
      await Promise.resolve();
      f.move(80, 90);
      assert.deepEqual(f.calls, [['down', 10, 20, 0]], 'stale rejection cannot clear fresh pending gate');
      f.lock(true); fresh.resolve(); await Promise.resolve();
      f.error(); // Defensive late error while actually locked must have no effect.
      f.up(); f.move(1, 2, 0);
      assert.deepEqual(f.calls, [['down', 10, 20, 0], ['up', 80, 90, 0], ['relative', 7, -3]]);
      assert.equal(f.held.size, 0);
      f.lock(false);
      console.log(`PASS ${prefixed ? 'WebKit' : 'standard'} ${owner} guest stale outcome/fresh gate`);
      cases++;
    }
  }
  console.log(`PASS ${cases} pointer-lock failure cases (mock DOM/renderer; no gameplay/FPS)`);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
