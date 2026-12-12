'use strict';
// INT 33h AX=7/8 after a wider range confines the cursor; it does not define a
// new coordinate grid. Arena sets x 0..615 / y 0..198 for the screen, then
// y 101..179 around a yes/no popup: the host pointer at screen y=125 has to
// stay y=125 (on "Yes"), not be stretched into the popup (onto "No").
const assert = require('node:assert/strict');
const { Machine } = require('../tools/toyvm/dos');
const { screenInput } = require('../tools/toyvm/mouse-callback');

function regs(values) {
  const r = { ...values };
  return { r, get: n => r[n] & 0xffff, set: (n, v) => { r[n] = v & 0xffff; } };
}
const int33 = (mouse, ax, cx = 0, dx = 0) => {
  const reg = regs({ ax, cx, dx, bx: 0 });
  Machine.prototype.int33.call({ mouse }, reg);
  return reg.r;
};

const mouse = { x: 0, y: 0, dx: 0, dy: 0, buttons: 0, pressed: [0, 0, 0], released: [0, 0, 0] };
int33(mouse, 0);
// No range: the frontend's conventional grid passes through.
assert.deepEqual(screenInput(mouse, 300, 120, 640, 200, 0, 0).slice(0, 2), [300, 120]);

// A full-screen range is the program's grid: positions scale into it.
int33(mouse, 7, 0, 615); int33(mouse, 8, 0, 198);
assert.deepEqual(screenInput(mouse, 320, 125, 640, 200, 0, 0).slice(0, 2), [308, 124]);

// A narrower range afterwards only clamps.
int33(mouse, 7, 138, 495); int33(mouse, 8, 101, 179);
assert.deepEqual(mouse.spanY, [0, 198]);
assert.deepEqual(screenInput(mouse, 320, 125, 640, 200, 0, 0).slice(0, 2), [308, 124]);
assert.deepEqual(screenInput(mouse, 0, 199, 640, 200, 0, 0).slice(0, 2), [138, 179]);

// A range reaching outside the grid is a new grid, not a confinement.
// Daggerfall sets 10..630 x 10..460, then 0..310 x 0..194 for its 320x200
// menus with no reset: "Go to Dungeon" at screen (40,85) must stay there.
{
  const dm = { x: 0, y: 0, dx: 0, dy: 0, buttons: 0, pressed: [0, 0, 0], released: [0, 0, 0] };
  int33(dm, 7, 10, 630); int33(dm, 8, 10, 460);
  int33(dm, 7, 0, 310); int33(dm, 8, 0, 194);
  assert.deepEqual([dm.spanX, dm.spanY], [[0, 310], [0, 194]]);
  assert.deepEqual(screenInput(dm, 40, 85, 320, 200, 0, 0).slice(0, 2), [39, 83]);
}

// A reset forgets the grid; the next range defines it again.
int33(mouse, 0);
assert.equal(mouse.spanX, undefined); assert.equal(mouse.spanY, undefined);
int33(mouse, 8, 0, 99);
assert.deepEqual(screenInput(mouse, 0, 199, 640, 200, 0, 0).slice(0, 2), [0, 99]);
console.log('PASS INT 33h AX=7/8 confinement clamps within the widest programmed grid');
