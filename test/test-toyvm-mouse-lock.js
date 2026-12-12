'use strict';
// Pointer Lock mouse mode (live.bindInput opts.mouse === 'lock', dos.mouse in
// lib/apps.js): capture on click without leaking that click, movementX/Y as
// mickeys (AX=0Bh) with the driver position integrated and clamped (AX=03h),
// AX=0Fh ratios, button release on lock loss, and absolute mode unchanged.
// Esc while captured: the browser's Esc (a lock loss the binding did not ask
// for, page focused and visible, no Esc keydown around it) reaches the program
// as an Esc tap; Keyboard Lock is taken for Escape in full screen.
// DOM stubs + real LiveRun + Machine.int33; no browser, no guest execution.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
for (const name of ['Module', 'Memory', 'Instance', 'compile', 'instantiate']) {
  WebAssembly[name] = () => { throw new Error('forbidden Wasm ' + name); };
}
const source = require('../tools/toyvm/live');
const { Machine } = require('../tools/toyvm/dos');

// Canvas shown at 800x600 CSS px: MICKEYS_PER_WIDTH (640) / 800 = 0.8 mickeys
// per CSS px on both axes at scale 1.
function fixture(api, { opts, lockApi = true, pointer = true, keyboardApi = false } = {}) {
  const canvas = new EventTarget(), win = new EventTarget(), doc = new EventTarget();
  if (pointer) win.PointerEvent = function () {};
  // Fake timers and clock: the Esc forward is checked 100 ms after the lock
  // change and its keyup follows 100 ms later.
  let now = 1000, timers = [];
  win.performance = { now: () => now };
  win.setTimeout = (fn, ms) => { timers.push({ fn, at: now + ms }); return timers.length; };
  win.clearTimeout = (id) => { if (timers[id - 1]) timers[id - 1].fn = null; };
  const advance = (ms) => {
    const until = now + ms;
    for (;;) {
      const next = timers.filter(t => t.fn && t.at <= until).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      now = next.at; const fn = next.fn; next.fn = null; fn();
    }
    now = until;
  };
  const kbCalls = [];
  if (keyboardApi) win.navigator = { keyboard: { lock: (keys) => { kbCalls.push(['lock', keys]); return Promise.resolve(); }, unlock: () => kbCalls.push(['unlock']) } };
  doc.fullscreenElement = null;
  doc.hidden = false;
  let focused = true;
  doc.hasFocus = () => focused;
  doc.pointerLockElement = null;
  const requests = [];
  Object.assign(canvas, { width: 320, height: 200,
    getBoundingClientRect: () => ({ left: 100, top: 50, width: 800, height: 600 }),
    focus() {} });
  if (lockApi) canvas.requestPointerLock = () => { requests.push(1); return Promise.resolve(); };
  doc.exitPointerLock = () => { doc.pointerLockElement = null; doc.dispatchEvent(new Event('pointerlockchange')); };
  const run = new api.LiveRun({ canvas, files: {}, exe: 'never-executed.com' });
  run.machine = Object.assign(Object.create(Machine.prototype), {
    mouse: { x: 160, y: 100, buttons: 0, dx: 0, dy: 0,
      pressed: [0, 0, 0], released: [0, 0, 0], reads: 0 },
    vga: { bpp: 8 }, releaseKeys() {}, audio: {}, exited: false,
  });
  const keys = [];
  Object.assign(run.machine, {
    keyDown: (scan) => keys.push(['down', scan]), keyUp: (scan) => keys.push(['up', scan]),
    keyOnItsWay: () => false, blockedOnKey: false,
  });
  const detach = api.bindInput(canvas, () => run, win, doc, opts);
  const send = (kind, { buttons = 0, button = 0, mx = 0, my = 0, x = 500, y = 350, type = 'mouse', target = canvas } = {}) => {
    const e = new Event((pointer ? 'pointer' : 'mouse') + kind, { cancelable: true });
    Object.assign(e, { clientX: x, clientY: y, movementX: mx, movementY: my, buttons, button,
      ...(pointer ? { pointerType: type, pointerId: 1 } : {}) });
    target.dispatchEvent(e);
    return e;
  };
  const lock = (on) => { doc.pointerLockElement = on ? canvas : null; doc.dispatchEvent(new Event('pointerlockchange')); };
  const int33 = (ax, extra = {}) => {
    const regs = { ax, ...extra };
    assert.strictEqual(run.machine.int33({ get: k => regs[k] || 0, set: (k, v) => { regs[k] = v; } }), true);
    return regs;
  };
  const signed = v => (v << 16) >> 16;
  const motion = () => { const r = int33(0x0B); return [signed(r.cx), signed(r.dx)]; };
  const pos = () => { const r = int33(3); return [r.cx, r.dx, r.bx]; };
  const keyEvent = (type, code) => { const e = new Event(type, { cancelable: true }); Object.assign(e, { code, key: code, repeat: false }); canvas.dispatchEvent(e); };
  const blur = (on) => { focused = !on; };
  return { canvas, win, doc, run, send, lock, int33, motion, pos, requests, detach, advance, keys, keyEvent, blur, kbCalls };
}

function captureClickDoesNotLeak(api, pointer) {
  const f = fixture(api, { opts: { mouse: 'lock' }, pointer });
  try {
    f.send('move', { mx: 50, my: 50 });
    assert.deepStrictEqual(f.motion(), [0, 0], 'unlocked motion is not sent');
    const e = f.send('down', { buttons: 1, button: 0 });
    assert.strictEqual(f.requests.length, 1, 'click requests the lock');
    assert.strictEqual(e.defaultPrevented, true);
    assert.deepStrictEqual(f.pos(), [160, 100, 0], 'capturing click presses nothing');
    f.lock(true);
    f.send('move', { buttons: 1, mx: 0, my: 0 }); // still holding the capturing click
    assert.strictEqual(f.pos()[2], 0, 'held capturing click does not become a guest press');
    f.send('up', { buttons: 0, button: 0 });
    assert.strictEqual(f.int33(5, { bx: 0 }).bx, 0, 'no press counted');
    assert.strictEqual(f.int33(6, { bx: 0 }).bx, 0, 'no release counted');
  } finally { f.detach(); }
}

function lockedMotion(api, pointer) {
  const f = fixture(api, { opts: { mouse: 'lock' }, pointer });
  try {
    f.lock(true);
    f.send('move', { mx: 30, my: 15 });
    // 24 and 12 mickeys; ratio 8/16 -> +24 across, +6 down.
    assert.deepStrictEqual(f.motion(), [24, 12], 'AX=0Bh mickeys');
    assert.deepStrictEqual(f.motion(), [0, 0], 'AX=0Bh clears');
    assert.deepStrictEqual(f.pos(), [184, 106, 0], 'AX=03h integrates');
    f.send('move', { mx: -30, my: -15 });
    assert.deepStrictEqual(f.motion(), [-24, -12], 'negative mickeys');
    assert.deepStrictEqual(f.pos(), [160, 100, 0]);
    // Sub-mickey motion is carried, not dropped: 5 x 0.8 = 4.
    for (let i = 0; i < 5; i++) f.send('move', { mx: 1 });
    assert.deepStrictEqual(f.motion(), [4, 0], 'fractions accumulate');
    // AX=0Fh: 16 mickeys per 8 units across halves the cursor, not the counts.
    f.int33(0x0F, { cx: 16, dx: 16 });
    f.send('move', { mx: 30, my: 15 });
    assert.deepStrictEqual(f.motion(), [24, 12], 'ratio does not change mickeys');
    assert.deepStrictEqual(f.pos().slice(0, 2), [164 + 12, 100 + 6], 'ratio scales the position');
    // No range: clamped to the screen grid (640x200 for a 320x200 picture).
    f.send('move', { mx: 5000, my: 5000 });
    assert.deepStrictEqual(f.pos().slice(0, 2), [639, 199], 'clamped to the grid');
    // A programmed range clamps instead (AX=7/8).
    f.int33(7, { cx: 0, dx: 319 });
    f.int33(8, { cx: 0, dx: 99 });
    f.send('move', { mx: 10, my: 10 });
    assert.deepStrictEqual(f.pos().slice(0, 2), [319, 99], 'clamped to the range');
    f.send('move', { mx: -5000, my: -5000 });
    assert.deepStrictEqual(f.pos().slice(0, 2), [0, 0]);
    // Window copies of locked events are not counted twice.
    f.motion();
    f.send('move', { mx: 10, target: f.win });
    assert.deepStrictEqual(f.motion(), [0, 0], 'window-only event ignored while locked');
  } finally { f.detach(); }
}

function lockedButtonsAndLoss(api, pointer) {
  const f = fixture(api, { opts: { mouse: 'lock' }, pointer });
  try {
    f.lock(true);
    f.send('down', { buttons: 1, button: 0 });
    assert.strictEqual(f.pos()[2], 1, 'locked press reaches the guest');
    f.send('up', { buttons: 0, button: 0 });
    assert.strictEqual(f.pos()[2], 0);
    f.send('down', { buttons: 2, button: 2 });
    assert.strictEqual(f.pos()[2], 2);
    f.lock(false); // Esc
    assert.strictEqual(f.pos()[2], 0, 'lock loss releases held buttons');
    assert.strictEqual(f.int33(6, { bx: 1 }).bx, 1, 'release counted');
    f.send('up', { buttons: 0, button: 2 });
    f.send('move', { buttons: 2, mx: 40 });
    assert.deepStrictEqual(f.motion(), [0, 0], 'no motion after lock loss');
    assert.strictEqual(f.pos()[2], 0);
    // Re-capture, press, blur.
    f.send('down', { buttons: 1, button: 0 });
    assert.strictEqual(f.requests.length, 1);
    f.lock(true);
    f.send('up', { buttons: 0 });
    f.send('down', { buttons: 1, button: 0 });
    assert.strictEqual(f.pos()[2], 1);
    f.win.dispatchEvent(new Event('blur'));
    assert.strictEqual(f.pos()[2], 0, 'blur releases');
  } finally { f.detach(); }
}

function callbackGetsMickeys(api) {
  const f = fixture(api, { opts: { mouse: 'lock', mouseScale: 2 } });
  try {
    f.int33(0x0C, { cx: 1, es: 0x1234, dx: 0x10 });
    f.lock(true);
    f.send('move', { mx: 10, my: 5 }); // scale 2: 1.6 per px -> 16, 8
    const ev = f.run.machine.mouse.events;
    assert.strictEqual(ev.length, 1, 'motion queues the callback');
    assert.deepStrictEqual([ev[0].x, ev[0].y, ev[0].dx, ev[0].dy], [176, 104, 16, 8], 'callback CX/DX/SI/DI');
  } finally { f.detach(); }
}

function disposeExitsLock(api) {
  const f = fixture(api, { opts: { mouse: 'lock' } });
  f.lock(true);
  f.send('down', { buttons: 1 });
  f.detach();
  assert.strictEqual(f.doc.pointerLockElement, null, 'closing the window frees the pointer');
  assert.strictEqual(f.run.machine.mouse.buttons, 0);
}

function absoluteUnchanged(api, pointer) {
  for (const options of [{ opts: undefined }, { opts: { mouse: 'absolute' } }, { opts: { mouse: 'lock' }, lockApi: false }]) {
    const f = fixture(api, { ...options, pointer });
    try {
      f.send('down', { buttons: 1, x: 500, y: 350 });
      assert.strictEqual(f.requests.length, 0, 'absolute mode never requests a lock');
      // (500-100)/800 of 640 = 320, (350-50)/600 of 200 = 100.
      assert.deepStrictEqual(f.pos(), [320, 100, 1], 'absolute position and press');
      f.send('up', { buttons: 0, x: 500, y: 350 });
      f.doc.pointerLockElement = f.canvas;
      f.send('move', { x: 700, y: 350 });
      assert.deepStrictEqual(f.pos().slice(0, 2), [320, 100], 'absolute mode ignores locked events');
    } finally { f.detach(); }
  }
}

function touchUnaffected(api) {
  const f = fixture(api, { opts: { mouse: 'lock' } });
  try {
    f.send('down', { buttons: 1, type: 'touch' });
    assert.strictEqual(f.requests.length, 0, 'touch never requests a lock');
    assert.deepStrictEqual(f.pos(), [160, 100, 0]);
  } finally { f.detach(); }
}

// Scancode 01h is Esc.
function escForwarded(api) {
  const f = fixture(api, { opts: { mouse: 'lock' } });
  try {
    f.lock(true);
    f.lock(false);                       // the browser's Esc: no keydown came
    f.advance(50);
    assert.deepStrictEqual(f.keys, [], 'not before the check');
    f.advance(60);
    assert.deepStrictEqual(f.keys, [['down', 1]], 'Esc pressed for the program');
    f.advance(100);
    assert.deepStrictEqual(f.keys, [['down', 1], ['up', 1]], 'and released');
    f.keyEvent('keyup', 'Escape');      // the browser's lone keyup changes nothing
    assert.strictEqual(f.keys.length, 2);
  } finally { f.detach(); }
}

function escNotDoubled(api) {
  // A browser that does send the keydown (before or just after the lock
  // change): the program gets exactly that one Esc.
  for (const order of ['before', 'after']) {
    const f = fixture(api, { opts: { mouse: 'lock' } });
    try {
      f.lock(true);
      if (order === 'before') f.keyEvent('keydown', 'Escape');
      f.lock(false);
      if (order === 'after') { f.advance(30); f.keyEvent('keydown', 'Escape'); }
      f.keyEvent('keyup', 'Escape');
      f.advance(500);
      // (Before: the lock loss releases held keys through machine.releaseKeys.)
      assert.deepStrictEqual(f.keys.filter(k => k[0] === 'down'), [['down', 1]], order);
    } finally { f.detach(); }
  }
}

function lockLossWithoutEsc(api) {
  // Switching away (blur), a hidden page, and the binding's own exit are not Esc.
  let f = fixture(api, { opts: { mouse: 'lock' } });
  try { f.lock(true); f.blur(true); f.lock(false); f.advance(500); assert.deepStrictEqual(f.keys, [], 'blur'); } finally { f.detach(); }
  f = fixture(api, { opts: { mouse: 'lock' } });
  try { f.lock(true); f.doc.hidden = true; f.lock(false); f.advance(500); assert.deepStrictEqual(f.keys, [], 'hidden'); } finally { f.detach(); }
  f = fixture(api, { opts: { mouse: 'lock' } });
  f.lock(true); f.detach(); f.advance(500);
  assert.deepStrictEqual(f.keys, [], 'dispose');
  // Absolute mode never forwards: Esc there was never taken by a capture.
  f = fixture(api, { opts: {} });
  try { f.lock(true); f.lock(false); f.advance(500); assert.deepStrictEqual(f.keys, [], 'absolute'); } finally { f.detach(); }
}

function keyboardLockInFullscreen(api) {
  const f = fixture(api, { opts: { mouse: 'lock' }, keyboardApi: true });
  try {
    assert.deepStrictEqual(f.kbCalls, [], 'not locked while windowed');
    const frame = { contains: (n) => n === f.canvas };
    f.doc.fullscreenElement = frame; f.doc.dispatchEvent(new Event('fullscreenchange'));
    assert.deepStrictEqual(f.kbCalls, [['lock', ['Escape']]], 'Escape locked in full screen');
    // With Esc locked a short Esc is a plain keydown/keyup, and the capture stays.
    f.lock(true);
    f.keyEvent('keydown', 'Escape'); f.keyEvent('keyup', 'Escape');
    f.advance(500);
    assert.deepStrictEqual(f.keys, [['down', 1], ['up', 1]]);
    f.doc.fullscreenElement = null; f.doc.dispatchEvent(new Event('fullscreenchange'));
    assert.deepStrictEqual(f.kbCalls[1], ['unlock'], 'released on leaving full screen');
  } finally { f.detach(); }
  const g = fixture(api, { opts: {}, keyboardApi: true });
  try {
    g.doc.fullscreenElement = { contains: () => true }; g.doc.dispatchEvent(new Event('fullscreenchange'));
    assert.deepStrictEqual(g.kbCalls, [], 'absolute mode keeps the browser Esc');
  } finally { g.detach(); }
}

function specs() {
  const { APPS } = require('../lib/apps');
  const { dosLaunchSpec } = require('../lib/dos-app');
  const scorch = dosLaunchSpec(APPS.dos_scorch);
  assert.strictEqual(scorch.mouse, 'lock');
  assert.strictEqual(scorch.mouseScale, 2);
  // The mouse-turning shooters: mickeys per full turn at each game's default
  // in-game sensitivity, measured headless (dos-app-run.js rmove; frame
  // identity after a whole turn, or the angle word via mem-step-find.js).
  // 400 px of the default 640-px window must turn about 90 degrees.
  const perTurn = { dos_wolf3d: 5760, dos_blakestone: 5760, dos_doom: 8192, dos_heretic: 8192,
    dos_hexen_demo: 8192, dos_rott: 4900, dos_duke3d: 1820, dos_descent: 1333 };
  const { MICKEYS_PER_WIDTH } = require('../tools/toyvm/mouse-callback');
  for (const [id, turn] of Object.entries(perTurn)) {
    const spec = dosLaunchSpec(APPS[id]);
    assert.strictEqual(spec.mouse, 'lock', id);
    const degrees = 400 * MICKEYS_PER_WIDTH / 640 * spec.mouseScale / turn * 360;
    assert.ok(degrees > 80 && degrees < 100, `${id}: 400 px turns ${degrees.toFixed(1)} degrees`);
  }
  // Duke3D reads the mouse only with SETUP's "Keyboard and Mouse" lines.
  const duke = dosLaunchSpec(APPS.dos_duke3d).config.find(c => c.name === 'DUKE3D.CFG').text;
  assert.ok(/ControllerType = 1/.test(duke) && /MouseAnalogAxes0 = "analog_turning"/.test(duke)
    && /MouseButton0 = "Fire"/.test(duke), 'Duke3D seed enables the mouse');
  for (const id of Object.keys(APPS).filter(id => APPS[id].dos && !APPS[id].dos.mouse)) {
    const spec = dosLaunchSpec(APPS[id]);
    assert.deepStrictEqual([spec.mouse, spec.mouseScale], ['absolute', 1], id);
  }
}

const sandbox = {};
new Function('self', 'atob', fs.readFileSync(path.join(__dirname,
  '../docs/dos-corpus/live/toyvm-bundle.js'), 'utf8'))(sandbox,
  s => Buffer.from(s, 'base64').toString('binary'));
const bundled = sandbox.ToyVM.require('tools/toyvm/live.js');
let failures = 0, passes = 0;
function check(name, fn) {
  try { fn(); passes++; console.log('PASS ' + name); }
  catch (e) { failures++; console.log('FAIL ' + name + ': ' + e.message); }
}
check('launch specs', specs);
for (const [name, api] of [['source', source], ['bundle', bundled]]) {
  for (const pointer of [true, false]) {
    const mode = pointer ? 'pointer' : 'fallback';
    check(`${name} ${mode} capture click does not leak`, () => captureClickDoesNotLeak(api, pointer));
    check(`${name} ${mode} locked motion`, () => lockedMotion(api, pointer));
    check(`${name} ${mode} locked buttons and lock loss`, () => lockedButtonsAndLoss(api, pointer));
    check(`${name} ${mode} absolute unchanged`, () => absoluteUnchanged(api, pointer));
  }
  check(`${name} callback gets mickeys`, () => callbackGetsMickeys(api));
  check(`${name} dispose exits lock`, () => disposeExitsLock(api));
  check(`${name} touch unaffected`, () => touchUnaffected(api));
  check(`${name} browser Esc reaches the program`, () => escForwarded(api));
  check(`${name} Esc not doubled`, () => escNotDoubled(api));
  check(`${name} lock loss without Esc`, () => lockLossWithoutEsc(api));
  check(`${name} keyboard lock in full screen`, () => keyboardLockInFullscreen(api));
}
console.log(JSON.stringify({ passes, failures, scope: 'DOM/INT33 state only; no browser/guest' }));
process.exitCode = failures ? 1 : 0;
