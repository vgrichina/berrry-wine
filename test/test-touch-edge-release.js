#!/usr/bin/env node
'use strict';

// Edge scrolling follows the cursor, and on a touchscreen the cursor stays
// wherever the finger left it. A drag-select ending at the screen edge (or a
// tap near it) left StarCraft- and Age-of-Empires-style maps scrolling until
// the next touch elsewhere. `touchControls.edgeInset: N` moves the guest
// cursor N pixels inside the game screen when a direct touch ends within N of
// its edge. Asserted against the real lib/browser-input.js bridge:
//   * a tap at the left edge of an exclusive 640x480 screen ends with a
//     teleported move to x = inset, after the click itself;
//   * a tap in the middle sends no extra move;
//   * without edgeInset the edge tap is left alone (opt-in per game).

const assert = require('assert');

const listeners = new Map();
const canvasListeners = new Map();
const canvas = {
  width: 640, height: 480, style: {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 480 }),
  focus() {}, setAttribute() {}, requestPointerLock() {},
  addEventListener(type, fn) { canvasListeners.set(type, fn); },
};
global.window = {
  addEventListener(type, fn) {
    listeners.set(type, (listeners.get(type) || []).concat(fn));
  },
  removeEventListener(type, fn) {
    listeners.set(type, (listeners.get(type) || []).filter(entry => entry !== fn));
  },
};
global.document = {
  pointerLockElement: null, activeElement: canvas,
  getElementById: () => null, querySelectorAll: () => [], elementFromPoint: () => null,
  visibilityState: 'visible', addEventListener() {},
};
global.setInterval = () => 1;
global.clearInterval = () => {};

const events = [];
// A scaled presentation, like a real one: the 640-pixel canvas shows a
// 576x432 guest screen, and canvas -> guest floors. Events are recorded in
// GUEST pixels, which is what the game sees. (With identity scaling the
// first version of the fix passed here and still landed one pixel short in
// StarCraft.)
const SCALE = 640 / 576;
const toGuest = v => Math.floor(v / SCALE);
const renderer = {
  windows: {}, _mouseX: 0, _mouseY: 0,
  _exclusivePresentationViewport: { nativeX: 0, nativeY: 0, nativeW: 576, nativeH: 432 },
  _unmapExclusiveInputPoint: (x, y) => ({ x: x * SCALE, y: y * SCALE }),
  _mapExclusiveInputPoint: (x, y) => ({
    x: Math.min(Math.max(toGuest(x), 0), 575), y: Math.min(Math.max(toGuest(y), 0), 431) }),
  wantsRelativeMouse: () => false,
  handleMouseMove(x, y, opts) {
    const guest = !!(opts && opts.guest);
    this._mouseX = guest ? x : toGuest(x); this._mouseY = guest ? y : toGuest(y);
    events.push(['move', this._mouseX, this._mouseY, !!(opts && opts.teleport)]);
  },
  handleMouseDown: (x, y, b) => events.push(['down', toGuest(x), toGuest(y), b]),
  handleMouseUp: (x, y, b) => events.push(['up', toGuest(x), toGuest(y), b]),
  handleMenuHover() {},
};
class RealRenderer {}
require('../lib/renderer-input').installInputHandlers(RealRenderer);
renderer.guestScreenBounds = RealRenderer.prototype.guestScreenBounds;
const runningApps = [{ name: 'starcraft_shareware', mobileTouch: 'direct',
  touchControls: { edgeInset: 8 }, wine: { running: true } }];
const timers = new Map(); let timerId = 0;
const browserInput = require('../lib/browser-input');
browserInput.wireCanvasInput(canvas, renderer, {
  runningApps, setTimeout: fn => {timers.set(++timerId, fn);return timerId;}, clearTimeout: id => timers.delete(id),
});

const touchStart = canvasListeners.get('touchstart');
const tev = (touches, changed) => ({ touches, changedTouches: changed || touches,
  preventDefault() {}, stopPropagation() {} });
const finger = (identifier, clientX, clientY) => ({ identifier, clientX, clientY });
const tap = (id, x, y) => {
  const f = finger(id, x, y);
  touchStart(tev([f], [f]));
  (listeners.get('touchend') || []).at(-1)(tev([], [f]));
};

// Left edge (canvas 1,201 = guest 0,180): the click lands where the finger
// was, then the cursor steps edgeInset guest pixels in -- exactly 8, not 7.
events.length = 0;
tap(1, 1, 201);
const up = events.findIndex(e => e[0] === 'up');
assert(up >= 0, 'the edge tap should still click');
assert.deepStrictEqual(events[up], ['up', 0, 180, 0], 'the click belongs to the touched point');
assert.deepStrictEqual(events.slice(up + 1), [['move', 8, 180, true]],
  'after the click the cursor should move exactly edgeInset guest pixels inside, as a teleport');

// Bottom-right corner (guest 575,431 on a 576x432 screen) clamps both axes.
events.length = 0;
tap(2, 639, 479);
assert.deepStrictEqual(events.at(-1), ['move', 567, 423, true],
  'a corner release should clamp both axes inside the inset');

// Away from the edges nothing extra happens.
events.length = 0;
tap(3, 321, 241);
assert.deepStrictEqual(events.at(-1), ['up', 288, 216, 0],
  'a tap away from the edge should end with its own release');

// Opt-in: without edgeInset an edge tap leaves the cursor where it was.
delete runningApps[0].touchControls;
events.length = 0;
tap(4, 1, 201);
assert.deepStrictEqual(events.at(-1), ['up', 0, 180, 0],
  'without touchControls.edgeInset the bridge must not move the cursor');

console.log('PASS  touch release near the screen edge parks the cursor inside edgeInset');

// Native controls stay directly tappable even for relative/aim-only games.
for (const aimOnly of [false, true]) {
  runningApps[0].mobileTouch = 'trackpad';
  runningApps[0].touchControls = { aimOnly };
  renderer.touchWantsImmediatePress = (x, y) => x >= 400 && y >= 200;
  renderer._mouseX = 20; renderer._mouseY = 30;
  events.length = 0;
  tap(10 + Number(aimOnly), 450, 250);
  assert.deepStrictEqual(events.filter(e => e[0] === 'down' || e[0] === 'up'),
    [['down', toGuest(450), toGuest(250), 0], ['up', toGuest(450), toGuest(250), 0]],
    'native button must receive paired input at the finger, independent of aim mode');
}
console.log('PASS native controls override relative touch mode');

// A game-surface tap keeps trackpad/aim-only semantics.
renderer.touchWantsImmediatePress = () => false;
for (const aimOnly of [false, true]) {
  runningApps[0].touchControls = { aimOnly };
  renderer._mouseX = 20; renderer._mouseY = 30;
  events.length = 0;
  tap(20 + Number(aimOnly), 250, 150);
  assert.deepStrictEqual(events.filter(e => e[0] === 'down' || e[0] === 'up'),
    aimOnly ? [] : [['down', 20, 30, 0], ['up', 20, 30, 0]],
    'game surface retains relative tap or aim-only semantics');
}

// Exercise the real renderer predicate for menus in scaled phone coordinates.
class MenuRenderer {}
require('../lib/renderer-input').installInputHandlers(MenuRenderer);
const mr = new MenuRenderer();
let menuOpen = false, bar = true;
mr._mapExclusiveInputPoint = (x,y) => ({x:x/2,y:y/2,outside:x<0});
mr._openMenuContext = () => menuOpen ? {} : null;
mr._inputWindowAtPoint = () => ({hwnd:1});
mr._hasMenuBar = () => bar;
mr._ensureWatMenu = () => {};
mr._menuBarPos = () => ({barX:10,barY:20,barH:18});
assert.strictEqual(mr.touchWantsImmediatePress(80,50),true,'native menu bar uses direct touch');
assert.strictEqual(mr.touchWantsImmediatePress(80,100),false,'game client stays relative');
bar=false;assert.strictEqual(mr.touchWantsImmediatePress(80,50),false,'no menu means no override');
menuOpen=true;assert.strictEqual(mr.touchWantsImmediatePress(80,100),true,'open menu receives direct touch');
assert.strictEqual(mr.touchWantsImmediatePress(-1,100),false,'outside presentation remains outside');

// Opted-in taps remain pressed across a guest poll, then pair exactly once.
runningApps[0].touchControls = {trackpadTapHoldMs:100};
events.length=0;tap(30,250,150);
assert.deepStrictEqual(events.filter(e=>e[0]==='down'||e[0]==='up'),[['down',20,30,0]]);
assert.strictEqual(timers.size,1);[...timers.values()][0]();
assert.deepStrictEqual(events.filter(e=>e[0]==='down'||e[0]==='up'),[['down',20,30,0],['up',20,30,0]]);
assert.strictEqual(timers.size,0);

// Clear tap-drag history through an aim-only gesture, then verify blur cleanup.
runningApps[0].touchControls={aimOnly:true};tap(31,250,150);
runningApps[0].touchControls={trackpadTapHoldMs:100};events.length=0;tap(32,250,150);
assert.strictEqual(timers.size,1);
for(const fn of listeners.get('blur')||[])fn();
assert.strictEqual(timers.size,0,'blur cancels deferred release');
assert.deepStrictEqual(events.filter(e=>e[0]==='down'||e[0]==='up'),[['down',20,30,0],['up',20,30,0]]);
for(const fn of listeners.get('blur')||[])fn();
assert.strictEqual(events.filter(e=>e[0]==='up').length,1,'cleanup is idempotent');

// Holding a finger at a side scrolls: the cursor goes to the LAST pixel, which
// is what these games test, and stays there until the finger lifts. The
// picture is inset in the canvas here, 576x432 shown 1:1 at (32, 24), so there
// are black bars on all four sides.
{
  runningApps[0].mobileTouch = 'direct';
  runningApps[0].touchControls = { edgeInset: 8 };
  renderer.getPresentedRectClient = () => ({ x: 32, y: 24, w: 576, h: 432 });
  renderer._mapExclusiveInputPoint = (x, y) => ({
    x: Math.min(Math.max(Math.floor(x) - 32, 0), 575),
    y: Math.min(Math.max(Math.floor(y) - 24, 0), 431) });
  renderer.handleMouseMove = function(x, y, opts) {
    const p = opts && opts.guest ? { x, y } : this._mapExclusiveInputPoint(x, y);
    this._mouseX = p.x; this._mouseY = p.y;
    events.push(['move', p.x, p.y]);
  };
  const fire = (type, touches, changed) => (listeners.get(type) || []).at(-1)(tev(touches, changed));
  const buttons = () => events.filter(e => e[0] !== 'move');
  const at = () => [renderer._mouseX, renderer._mouseY];
  const runTimers = () => { const all = [...timers.values()]; timers.clear(); all.forEach(fn => fn()); };
  let id = 100;
  const press = (x, y) => { timers.clear(); events.length = 0; const t = finger(++id, x, y);
    touchStart(tev([t], [t])); return t; };
  const lift = t => fire('touchend', [], [t]);

  for (const [name, x, y, hold, after] of [
    ['right bar', 625, 200, [575, 176], [567, 176]],
    ['left bar', 5, 200, [0, 176], [8, 176]],
    ['bottom bar', 300, 470, [268, 431], [268, 423]],
    ['top bar', 300, 5, [268, 0], [268, 8]],
    ['corner bar', 625, 470, [575, 431], [567, 423]],
  ]) {
    const t = press(x, y);
    assert.deepStrictEqual(at(), hold, name + ' holds the cursor on the last pixel at once');
    assert.strictEqual(timers.size, 0, name + ' arms no right click');
    lift(t);
    assert.deepStrictEqual(at(), after, name + ' stops scrolling on release');
    assert.deepStrictEqual(buttons(), [], name + ' never presses a button');
  }

  // Sliding from a bar over the picture is still only a cursor.
  let t = press(625, 200);
  fire('touchmove', [finger(id, 320, 240)], [finger(id, 320, 240)]);
  assert.deepStrictEqual(at(), [288, 216]);
  lift(finger(id, 320, 240));
  assert.deepStrictEqual(buttons(), [], 'a slide out of a bar is not a drag or a click');

  // On the picture's own side: a tap clicks where it landed, a hold scrolls.
  t = press(600, 200);
  lift(t);
  assert.deepStrictEqual(buttons(), [['down', toGuest(600), toGuest(200), 0], ['up', toGuest(600), toGuest(200), 0]],
    'a tap near a side is still a click');
  t = press(600, 200);
  assert.deepStrictEqual(at(), [568, 176], 'nothing moves to the side until the hold is certain');
  runTimers();
  assert.deepStrictEqual(at(), [575, 176], 'the hold reaches the last pixel');
  lift(t);
  assert.deepStrictEqual(at(), [567, 176]);
  assert.deepStrictEqual(buttons(), [], 'and is neither a right click nor a click');
  t = press(600, 200);
  fire('touchmove', [finger(id, 560, 200)], [finger(id, 560, 200)]);
  assert.deepStrictEqual(buttons().map(e => e[0]), ['down'], 'a finger that moves at once still drags');
  lift(finger(id, 560, 200));

  // Away from the sides the hold is still the right click.
  t = press(320, 240);
  runTimers();
  assert.deepStrictEqual(buttons().map(e => [e[0], e[3]]), [['down', 2], ['up', 2]]);
  lift(t);

  // A pinch and a cancel both end the scroll.
  t = press(5, 200);
  touchStart(tev([t, finger(900, 320, 240)], [finger(900, 320, 240)]));
  assert.deepStrictEqual(at(), [8, 176], 'a second finger takes the hold over');
  fire('touchend', [], [t, finger(900, 320, 240)]);
  t = press(5, 200);
  fire('touchcancel', [], [t]);
  assert.deepStrictEqual(at(), [8, 176], 'a cancelled hold does not keep scrolling');

  // Games that did not ask for it keep the bars as they were.
  runningApps[0].touchControls = {};
  t = press(625, 200);
  runTimers();
  assert.deepStrictEqual(buttons().map(e => e[3]), [2, 2], 'no edgeInset, no edge hold');
  lift(t);
}
console.log('PASS  a finger held at a side or in the black bars scrolls, and only that');

// The renderer's half: sides are those of the whole game screen even when Fill
// shows a crop of it, and letting go returns the cursor.
{
  const r = new RealRenderer();
  const moves = [];
  r._exclusivePresentationViewport = { nativeX: 100, nativeY: 0, nativeW: 600, nativeH: 600,
    cropX: 100, cropY: 0, cropBase: { x: 0, y: 0, w: 800, h: 600 } };
  r.handleMouseMove = function(x, y, opts) {
    assert(opts.guest && opts.teleport);
    this._mouseX = x; this._mouseY = y; moves.push([x, y]);
  };
  r._mouseX = 300; r._mouseY = 200;
  r.holdCursorAtEdge(1, 0); r.holdCursorAtEdge(1, -1); r.holdCursorAtEdge(-1, 0); r.holdCursorAtEdge(0, 1);
  r.holdCursorAtEdge(0, 0);
  assert.deepStrictEqual(moves, [[799, 300], [799, 0], [0, 300], [400, 599], [300, 200]]);
  r.holdCursorAtEdge(1, 0);
  r._mouseX = 50; r._mouseY = 60;
  r.holdCursorAtEdge(0, 0);
  assert.deepStrictEqual([r._mouseX, r._mouseY], [50, 60], 'a cursor moved meanwhile is left alone');
}
console.log('PASS  the edge pad holds and returns the guest cursor');
