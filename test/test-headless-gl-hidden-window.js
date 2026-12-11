// A headless drawable must never map a desktop window. Bound native creation:
// on X11 a mapped window can wait indefinitely for VisibilityNotify.
'use strict';
const assert = require('node:assert');
const cp = require('node:child_process');
const hgl = require('../lib/headless-gl');

if (!hgl.available() || hgl.noDisplayReason()) {
  console.log('SKIP headless GL hidden drawable: optional native provider/display unavailable');
  process.exit(0);
}
if (!process.argv.includes('--child')) {
  const child = cp.spawnSync(process.execPath, [__filename, '--child'], {
    encoding: 'utf8', timeout: 10000, killSignal: 'SIGKILL',
  });
  process.stdout.write(child.stdout || '');
  process.stderr.write(child.stderr || '');
  assert.ifError(child.error);
  assert.strictEqual(child.status, 0, 'hidden drawable and literal pixel controls');
} else {
  const gl = hgl.createContext(4, 4, { alpha: false });
  assert.ok(gl, 'native drawable created');
  try {
    const glfw = require('@node-3d/glfw').glfw;
    assert.strictEqual(glfw.getWindowAttrib(gl.__wineDoc._window, glfw.VISIBLE), glfw.FALSE,
      'drawable remains hidden after construction');
    gl.viewport(0, 0, 4, 4);
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(1, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(1, 1, 2, 2);
    gl.clearColor(0, 1, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const pixels = new Uint8Array(4 * 4 * 4);
    gl.readPixels(0, 0, 4, 4, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const expected = x >= 1 && x < 3 && y >= 1 && y < 3 ? [0, 255, 0, 255] : [255, 0, 0, 255];
      assert.deepStrictEqual(Array.from(pixels.subarray((y * 4 + x) * 4, (y * 4 + x + 1) * 4)), expected,
        `literal RGBA at ${x},${y}`);
    }
    assert.strictEqual(gl.getError(), gl.NO_ERROR);
    console.log('PASS hidden native drawable and 16 literal red/green RGBA pixels');
  } finally { hgl.destroyContext(gl); }
}
