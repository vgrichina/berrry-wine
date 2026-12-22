'use strict';
const assert = require('assert');
const { bootGlGps } = require('./helpers/gl-gps-context');

(async () => {
  for (const gps of [0, 1]) {
    const g = await bootGlGps({ gps, size: 32 });
    g.clear([0, 0, 1, 1], 0x4100);
    g.call('glEnable', [0x0b71]); // depth test
    g.call('glDepthFunc', [0x0203]); // LEQUAL
    g.call('glColorMask', [0, 0, 0, 0]);
    // Sky occluder: only the region above y=0.5 should write depth.
    g.prim(6, [
      { x: -1, y: 0.5, z: -0.5 },
      { x: 1, y: 0.5, z: -0.5 },
      { x: 1, y: 1e30, z: -0.5 },
      { x: -1, y: 1e30, z: -0.5 },
    ], [1, 1, 1, 1]);
    g.call('glColorMask', [1, 1, 1, 1]);
    g.quad(-1, -1, 1, 1, [1, 0, 0, 1]);
    g.swap();
    const pic = g.front();
    for (let y = 0; y < pic.h; y++) {
      for (let x = 0; x < pic.w; x++) {
        assert.strictEqual(pic.px[y * pic.w + x], y < 8 ? 0x0000ff : 0xff0000,
          `gps=${gps} x=${x} y=${y}`);
      }
    }
  }
  console.log('PASS extreme sky polygon clipping, direct raster and GPU stream');
})().catch(error => { console.error(error); process.exit(1); });
