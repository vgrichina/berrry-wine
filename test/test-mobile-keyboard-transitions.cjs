'use strict';

// Exercise the actual browser bridge and keyboard controller with fake DOM,
// virtual timer delivery, caret geometry and renderer. This does not emulate
// Safari, a real software keyboard, a guest, or gameplay/FPS.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const keyboard = require(path.join(root, 'lib/mobile-keyboard.js'));

function fixture() {
  let document;
  const focusCalls = [];
  class Target {
    constructor(tagName) { this.tagName = tagName; this.listeners = new Map(); this.value = ''; }
    addEventListener(type, fn) {
      const entries = this.listeners.get(type) || [];
      entries.push(fn); this.listeners.set(type, entries);
    }
    setAttribute() {}
    focus() { document.activeElement = this; focusCalls.push(this.tagName); }
    blur() {
      if (document.activeElement !== this) return;
      document.activeElement = document.body;
      for (const fn of this.listeners.get('blur') || []) fn({ target: this });
    }
  }
  const window = new Target(), canvas = new Target('CANVAS'), proxy = new Target('TEXTAREA');
  document = new Target();
  document.body = new Target('BODY');
  const classes = new Set();
  document.body.classList = {
    contains: n => classes.has(n),
    toggle: (n, on) => on ? classes.add(n) : classes.delete(n),
    remove: n => classes.delete(n),
  };
  document.documentElement = { clientHeight: 844 };
  document.activeElement = document.body;
  document.getElementById = id => id === 'mobile-keyboard-proxy' ? proxy : null;
  const timers = new Map();
  let nextTimer = 1, caret = null, enabled = true, toggleSyncs = 0;
  window.MobileKeyboard = keyboard;
  window.TouchControls = { syncKeyboardToggle() { toggleSyncs++; } };
  const context = { window, document, Node: Target,
    setInterval(fn, ms) { const id = nextTimer++; timers.set(id, { fn, ms }); return id; },
    clearInterval(id) { timers.delete(id); }, setTimeout() {}, clearTimeout() {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'lib/browser-input.js'), 'utf8'), context,
    { filename: 'lib/browser-input.js' });
  const apps = [{}];
  window.browserInput.wireCanvasInput(canvas, { caretRect: () => caret }, { runningApps: apps });
  // Wiring focuses the canvas before any keyboard transition. Assert this
  // baseline explicitly and retain it in every literal focus history below.
  assert.equal(document.activeElement, canvas, 'wiring starts with canvas focus');
  assert.deepEqual(focusCalls, ['CANVAS'], 'wiring focuses the canvas exactly once');
  const style = {}, changes = [];
  const viewportListeners = new Map();
  const viewport = { height: 844, offsetTop: 0, scale: 1,
    addEventListener(type, fn) { viewportListeners.set(type, fn); } };
  const offset = () => Number((style.transform || '').match(/-([\d.]+)px/)?.[1] || 0);
  const controller = keyboard.createKeyboardController({ viewport, document,
    enabled: () => enabled,
    element: () => ({ style, getBoundingClientRect: () =>
      ({ top: -offset(), bottom: 844 - offset(), height: 844 }) }),
    focusRect: () => caret && ({ top: caret.top - offset(), bottom: caret.bottom - offset() }),
    onChange: state => changes.push(state),
  });
  controller.attach(); controller.update();
  return { window, document, proxy, canvas, apps, controller, style, viewport, classes, changes,
    focusCalls, setCaret: value => { caret = value; }, setEnabled: value => { enabled = value; },
    toggleSyncs: () => toggleSyncs,
    poll() {
      const resync = [...timers.values()].filter(t => t.ms === 500);
      assert.equal(resync.length, 1, 'drive the registered keyboard resync timer');
      resync[0].fn();
    },
    event(type) { assert.ok(viewportListeners.has(type)); viewportListeners.get(type)(); },
  };
}

{
  const f = fixture();
  assert.equal(f.window.__wineToggleKeyboard(), true);
  assert.equal(f.document.activeElement, f.proxy);
  f.poll();
  assert.deepEqual(f.focusCalls, ['CANVAS', 'TEXTAREA'], 'manual no-caret polling never refocuses');
  f.proxy.value = 'stale';
  assert.equal(f.window.__wineToggleKeyboard(), false);
  assert.equal(f.document.activeElement, f.canvas);
  assert.equal(f.proxy.value, '');
  assert.equal(f.window.__wineKeyboardOpen(), false);
  f.poll();
  assert.deepEqual(f.focusCalls, ['CANVAS', 'TEXTAREA', 'CANVAS']);
  console.log('PASS manual toggle survives polling and closes without a caret');
}
{
  const f = fixture();
  f.window.__wineSetKeyboard(true);
  f.proxy.blur(); // Model an OS dismissal by delivering the public blur route.
  assert.equal(f.toggleSyncs(), 1);
  assert.equal(f.window.__wineKeyboardOpen(), false);
  f.poll(); f.poll();
  assert.equal(f.document.activeElement, f.document.body);
  assert.deepEqual(f.focusCalls, ['CANVAS', 'TEXTAREA'], 'dismissal stays dismissed across resync');
  console.log('PASS proxy blur clears the manual override before subsequent polls');
}
{
  const f = fixture();
  f.setCaret({ top: 700, bottom: 713 });
  f.poll(); // A newly appearing guest caret requests focus asynchronously.
  assert.equal(f.document.activeElement, f.proxy);
  f.viewport.height = 508; f.event('resize');
  assert.equal(f.style.transform, 'translateY(-213px)');
  assert.equal(f.controller.frozenHeight(), 844);
  f.window.__wineSetKeyboard(true);
  assert.equal(f.window.__wineSetKeyboard(false), false);
  assert.equal(f.document.activeElement, f.proxy, 'caret keeps focus after manual off');
  f.setCaret(null); f.poll(); f.event('scroll');
  assert.equal(f.document.activeElement, f.canvas);
  assert.equal(f.style.transform, '', 'caret loss unshifts while viewport is still contracted');
  assert.equal(f.controller.inset(), 336);
  assert.equal(f.controller.frozenHeight(), 844, 'freeze lasts until viewport dismissal');
  assert.equal(f.classes.has('keyboard-open'), true);
  f.viewport.height = 844; f.event('resize');
  assert.equal(f.controller.frozenHeight(), 0);
  assert.equal(f.classes.has('keyboard-open'), false);
  assert.deepEqual(f.changes.map(s => [s.inset, s.shift]), [[336, 213], [336, 0], [0, 0]]);
  console.log('PASS caret loss and delayed viewport restoration preserve size then release it');
}
{
  const f = fixture();
  f.setCaret({ top: 700, bottom: 713 }); f.poll();
  f.viewport.height = 508; f.event('resize');
  f.window.__wineSetKeyboard(true);
  f.apps.length = 0; // Exit must override manual mode even with a stale renderer caret.
  f.poll();
  assert.equal(f.document.activeElement, f.canvas);
  assert.equal(f.window.__wineKeyboardOpen(), false);
  f.setEnabled(false); f.controller.reset();
  assert.deepEqual(f.changes.at(-1), { inset: 0, shift: 0, frozenHeight: 0 });
  f.event('scroll'); f.event('resize'); f.poll();
  assert.equal(f.style.transform, '');
  assert.equal(f.controller.inset(), 0);
  assert.equal(f.controller.frozenHeight(), 0);
  assert.equal(f.classes.has('keyboard-open'), false);
  assert.equal(f.changes.length, 2, 'disabled late viewport events do not resurrect the shift');
  console.log('PASS no-app polling clears manual focus and reset plus disabled mode survives late events');
}
console.log('PASS 4 mobile keyboard transition groups');

