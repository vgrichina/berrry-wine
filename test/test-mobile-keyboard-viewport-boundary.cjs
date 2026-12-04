'use strict';

// Finite DOM geometry, not a browser/device or guest execution. Run the actual
// page construction, caret conversion and backing-size function, together with
// the exported page-fullscreen bridge. No replacement screen is invented.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createPageViewport } = require('../lib/page-viewport');
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
function section(start, end) {
  const a = html.indexOf(start), b = html.indexOf(end, a);
  assert.ok(a >= 0 && b > a, `page bridge anchors: ${start}`);
  return html.slice(a, b);
}
function fixture(seed = false, beforeOpenHeight = 800) {
  const classes = new Set(['single-app', 'app-running']);
  const listeners = new Map(), timers = [];
  const classList = {
    contains: n => classes.has(n),
    add: (...names) => names.forEach(n => classes.add(n)),
    remove: (...names) => names.forEach(n => classes.delete(n)),
    toggle(n, on) { if (on) classes.add(n); else classes.delete(n); },
  };
  const viewport = { width: 402, height: 844, offsetTop: 0, scale: 1,
    addEventListener(type, fn) { listeners.set(type, fn); } };
  const offset = () => Number((wrap.style.transform || '').match(/-([\d.]+)px/)?.[1] || 0);
  // The page-fullscreen CSS fills the page; the ordinary flex layout reserves
  // 44px for shell furniture. These are explicit fixture geometry inputs.
  let windowedHeight = 800;
  const height = () => classes.has('page-fullscreen') ? 844 : windowedHeight;
  const wrap = { style: {}, clientWidth: 402,
    get clientHeight() { return height(); },
    getBoundingClientRect: () => ({ top: -offset(), bottom: height() - offset(), height: height() }),
  };
  const canvas = { width: 402, height: 800, clientWidth: 402,
    get clientHeight() { return height(); },
    getBoundingClientRect: () => wrap.getBoundingClientRect(),
  };
  const controls = { style: {} };
  const elements = { 'screen-wrap': wrap, screen: canvas, 'touch-controls': controls };
  const document = { body: { classList }, documentElement: { clientHeight: 844, style: { removeProperty() {} } },
    getElementById: id => elements[id] || null, querySelector: () => null };
  let caret = { y: 700, h: 13 };
  const renderer = { caretRect: () => caret, windows: {}, singleAppStageShare: () => 1, repaint() {} };
  const window = { visualViewport: viewport, innerWidth: 402, innerHeight: 844,
    devicePixelRatio: 1, wineShell: { renderer }, navigator: {}, scrollTo() {} };
  const context = vm.createContext({ window, document, sharedRenderer: renderer, wine: null,
    setInterval(fn, ms) { timers.push({ fn, ms }); },
    applySingleAppMode() {}, syncWindowedPageFullscreen() {}, console: { log() {} },
    displayModeSize: () => null,
  });
  vm.runInContext(fs.readFileSync(path.join(root, 'lib/mobile-keyboard.js'), 'utf8'), context);
  vm.runInContext('let keyboardController = null; let SINGLE_APP_MODE = true; let lastStageShare = 1;', context);
  vm.runInContext(section('    function screenCanvasSize() {', '    // Resize canvas to match container'), context);
  vm.runInContext(section('    function resizeCanvas() {', '    window.resizeCanvas = resizeCanvas;'), context);
  vm.runInContext(section('    if (window.MobileKeyboard) {\n      keyboardController =', "    window.addEventListener('resize', resizeCanvas);"), context);
  const controller = vm.runInContext('keyboardController', context);
  const page = createPageViewport({ window, document, singleApp: () => true,
    getKeyboardController: () => controller, getRenderer: () => renderer,
    resizeCanvas: context.resizeCanvas });
  if (seed) controller.update(); // Same-input control: an ordinary closed viewport event.
  windowedHeight = beforeOpenHeight; // App/debug layout transition, no viewport event.
  context.resizeCanvas();
  return { controller, page, viewport, canvas, wrap, controls,
    event() { listeners.get('resize')(); },
    poll() { assert.equal(timers.length, 1); timers[0].fn(); },
    enable(value) { vm.runInContext(`SINGLE_APP_MODE = ${value}`, context); },
    setCaret(value) { caret = value; },
    dispose() { listeners.clear(); timers.length = 0; },
    sample(label) {
      const rect = canvas.getBoundingClientRect();
      return { label, backing: [canvas.width, canvas.height], frozen: controller.frozenHeight(),
        transform: wrap.style.transform || '', controls: controls.style.transform || '',
        caretBottom: caret ? rect.top + (caret.y + caret.h) * rect.height / canvas.height : null };
    },
  };
}

const observations = [];
let failures = 0;
for (const [seed, beforeOpenHeight] of [[false, 800], [true, 800], [false, 760], [true, 760]]) {
  const f = fixture(seed, beforeOpenHeight), samples = [];
  f.viewport.height = 508; f.event();
  samples.push(f.sample('open'));
  f.poll(); f.poll();
  samples.push(f.sample('stable polls'));
  f.page.enterPageFullscreen(); f.poll();
  samples.push(f.sample('enter page fullscreen'));
  f.page.exitPageFullscreen(); f.poll();
  samples.push(f.sample('exit page fullscreen'));
  observations.push({ seedClosedEvent: seed, beforeOpenHeight, samples });
  try {
    for (const sample of samples) {
      assert.deepEqual(sample.backing, [402, beforeOpenHeight], `${sample.label}: original guest backing`);
      assert.equal(sample.frozen, beforeOpenHeight, `${sample.label}: original display height`);
      assert.ok(sample.caretBottom <= 500.5 && sample.caretBottom > 0,
        `${sample.label}: caret clears keyboard with the rounded 8px margin`);
    }
    assert.equal(samples[0].transform, 'translateY(-213px)');
    assert.deepEqual(samples[1], { ...samples[0], label: 'stable polls' });
    assert.equal(samples[2].transform, beforeOpenHeight === 800 ? 'translateY(-252px)' : 'translateY(-292px)');
    assert.equal(samples[3].transform, 'translateY(-213px)');
    // Close/reopen, then the real app-exit reset while the viewport is still
    // contracted. The page controller is long-lived, not per-app listeners.
    f.viewport.height = 844; f.event();
    assert.equal(f.controller.frozenHeight(), 0);
    assert.equal(f.wrap.style.transform, '');
    f.viewport.height = 508; f.event();
    assert.equal(f.controller.frozenHeight(), beforeOpenHeight);
    // The enabled dependency can change on a responsive mode transition.
    // Keep the viewport contracted through both updates: no close event may
    // be invented to refresh the cached height or clear an old transform.
    f.enable(false); f.event();
    assert.equal(f.controller.inset(), 0);
    assert.equal(f.wrap.style.transform, '');
    f.enable(true); f.event();
    f.poll(); // Re-measure the caret after onChange restores phone backing size.
    assert.equal(f.controller.frozenHeight(), beforeOpenHeight);
    assert.equal(f.wrap.style.transform, 'translateY(-213px)');
    f.setCaret(null); f.controller.reset();
    assert.equal(f.controller.inset(), 0, 'synchronous resize callback preserves reset');
    assert.equal(f.controller.frozenHeight(), 0);
    assert.equal(f.wrap.style.transform, '');
    assert.equal(f.controls.style.transform, '');
    f.enable(false); f.event();
    assert.equal(f.controller.inset(), 0);
    f.viewport.height = 844; f.event();
    f.enable(true); f.event();
    assert.equal(f.wrap.style.transform, '', 'no stale caret shift after app exit');
    f.setCaret({ y: 700, h: 13 });
    f.viewport.height = 508; f.event();
    assert.equal(f.controller.frozenHeight(), beforeOpenHeight);
    assert.equal(f.wrap.style.transform, 'translateY(-213px)');
    f.viewport.height = 844; f.event();
    console.log(`PASS real page bridge, seeded=${seed}, height=${beforeOpenHeight}`);
  } catch (error) { failures++; console.error(error.message); }
  finally { f.dispose(); }
}
console.log(JSON.stringify(observations, null, 2));
if (failures) process.exitCode = 1;
