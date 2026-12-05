'use strict';
const assert = require('node:assert/strict');

// Recovered, authenticated material is supplied by the caller. This test never
// reads a retained run, the working renderer, or installed canvas packages.
async function exercise(session) {
  const {canvasCompat: api, createCanvas} = session.load();
  assert.deepEqual(Object.keys(api).sort(),
    ['Canvas', 'Image', 'ImageData', 'createCanvas', 'loadImage', 'registerFont'].sort());
  assert.equal(api.createCanvas, createCanvas);
  const canvas = new api.Canvas(606, 460), ctx = canvas.getContext('2d');
  assert.equal(canvas.width, 606); assert.equal(canvas.height, 460);
  assert.equal(ctx.canvas, canvas); assert.equal(canvas.getContext('2d'), ctx);
  const rgba = [17, 83, 149, 255, 201, 37, 91, 255];
  const image = new api.ImageData(new Uint8ClampedArray(rgba), 2, 1);
  ctx.putImageData(image, 604, 459);
  assert.deepEqual([...ctx.getImageData(604, 459, 2, 1).data], rgba);
  const copy = createCanvas(2, 1);
  copy.getContext('2d').drawImage(canvas, 604, 459, 2, 1, 0, 0, 2, 1);
  assert.deepEqual([...copy.getContext('2d').getImageData(0, 0, 2, 1).data], rgba);
  const decoded = await api.loadImage(copy.toBuffer('image/png'));
  assert(decoded instanceof api.Image);
  assert.deepEqual([...decoded.getContext('2d').getImageData(0, 0, 2, 1).data], rgba);
  ctx.clearRect(604, 459, 2, 1);
  assert.deepEqual([...ctx.getImageData(604, 459, 2, 1).data], Array(8).fill(0));
  canvas.width = 3; canvas.height = 2;
  assert.equal(canvas.getContext('2d').getImageData(0, 0, 3, 2).data.length, 24);
  assert.equal(api.registerFont('fixture-font-unused', {}), undefined);
  session.check();
  return {pass: true, checks: 9, constructor: true, dimensions: [606, 460],
    edgePixels: rgba, contextIdentity: true, cropBlit: true, pngRoundTrip: true,
    clearAndResize: true, fullExports: Object.keys(api).sort(), guestAllocated: false};
}
module.exports = {exercise};
