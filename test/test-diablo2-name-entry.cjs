'use strict';
const assert = require('node:assert/strict');
const { PNG } = require('pngjs');
const { characterNameChanged } = require('./test-diablo2-demo-gameplay');

const blank = new PNG({ width: 640, height: 480 });
const frame = () => {
  const png = new PNG({ width: 640, height: 480 });
  blank.data.copy(png.data);
  return png;
};
function paint(png, x, y, w, h) {
  for (let py = y; py < y + h; py++) for (let px = x; px < x + w; px++) {
    const at = (py * png.width + px) * 4;
    png.data.fill(255, at, at + 4);
  }
}

// Reproduce the false positive: thousands of animation pixels, the caret,
// and the pointer change while no text has been presented in the name box.
const waiting = frame();
paint(waiting, 270, 150, 80, 110);
paint(waiting, 261, 426, 7, 2);
paint(waiting, 320, 420, 16, 10);
assert.equal(characterNameChanged(blank, waiting), false);
assert.equal(characterNameChanged(blank, blank), false);
assert.equal(characterNameChanged(blank, new PNG({ width: 800, height: 600 })), false);

// A delayed presentation must remain false until text reaches the crop.
const named = frame();
for (let letter = 0; letter < 4; letter++) paint(named, 261 + letter * 8, 416, 5, 8);
const observations = [blank, waiting, waiting, named];
assert.deepEqual(observations.map(png => characterNameChanged(blank, png)),
  [false, false, false, true]);
assert.equal(characterNameChanged(named, named), false);
console.log('PASS Diablo II name readiness: delayed text, animation/caret/pointer rejection, size mismatch');
