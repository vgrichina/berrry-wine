#!/usr/bin/env node
'use strict';
// Software quality (docs/software-quality.md): exact is the default and is
// what every frame hash records; fast/fastest are per-draw sampler
// relaxations applied when the draw binds. Each relaxation must equal the
// exact rasterizer drawing the relaxed state outright, so the option is a
// state rewrite and nothing else.
const assert = require('assert/strict');
const crypto = require('crypto');
const path = require('path');
const { bootRenderHarness } = require(path.join(__dirname, 'render-helper'));
const { Device, softwareQualityFlags } = require(path.join(__dirname, '..', 'lib', 'd3d9-software-backend'));

const PS_TEX = new Uint32Array([0xffff0101, 0x42, 0xb00f0000, 1, 0x800f0000, 0xb0e40000, 0xffff]);
const SIZE = 64;
const FIXED = { lighting: false, specular: false, fog: false, textureFactor: 0xffffffff,
  stages: [{ colorOp: 2, colorArg1: 0, colorArg2: 1, alphaOp: 2, alphaArg1: 0, alphaArg2: 1,
    constant: 0xffffffff, texCoordIndex: 0, transformFlags: 0 }, { colorOp: 1 }] };

function quad(repeat) {
  const stride = 28, vertices = new Uint8Array(6 * stride), v = new DataView(vertices.buffer);
  [[0, 0], [SIZE, 0], [0, SIZE], [SIZE, 0], [SIZE, SIZE], [0, SIZE]].forEach(([x, y], j) => {
    const at = j * stride;
    [x, y, 0.5, 1].forEach((c, k) => v.setFloat32(at + k * 4, c, true));
    vertices.set([255, 255, 255, 255], at + 16);
    v.setFloat32(at + 20, repeat * x / SIZE + 0.013, true);
    v.setFloat32(at + 24, repeat * y / SIZE + 0.029, true);
  });
  return { stride, vertices };
}
function texture(levels, sampler) {
  const build = n => {
    const pixels = new Uint8Array(n * n * 4);
    for (let i = 0; i < n * n; i++) {
      pixels[i * 4] = (i * 7) & 255; pixels[i * 4 + 1] = (i >> 2) & 255;
      pixels[i * 4 + 2] = (i * 13 >> 3) & 255; pixels[i * 4 + 3] = 255;
    }
    return { width: n, height: n, pixels };
  };
  const chain = [];
  for (let n = 128; n >= 1 && chain.length < levels; n >>= 1) chain.push(build(n));
  return { ...chain[0], levels: chain, originalWidth: 128, originalHeight: 128, baseLOD: 0,
    sampler: { addressU: 1, addressV: 1, borderColor: 0, lodBias: 0, maxMipLevel: 0, ...sampler } };
}

(async () => {
  const h = await bootRenderHarness({ fonts: 'none' });
  const devices = new Map();
  const device = quality => {
    if (!devices.has(quality)) devices.set(quality, new Device({ width: SIZE, height: SIZE, softwareQuality: quality,
      getExports: () => h.exports, getMemory: () => h.memory.buffer }));
    return devices.get(quality);
  };
  const pixels = (quality, tex, repeat) => {
    const d = device(quality), { stride, vertices } = quad(repeat);
    d.clear([0, 0, 0, 1], 1);
    d.draw({ primitive: 4, primitiveCount: 2, stride, vertices, vertexShader: null, fixedFunction: FIXED,
      attributes: [{ register: 0, usage: 9, usageIndex: 0, type: 3, offset: 0 },
        { register: 1, usage: 10, usageIndex: 0, type: 4, offset: 16 },
        { register: 2, usage: 5, usageIndex: 0, type: 1, offset: 20 }],
      state: { cull: 1, zenable: false }, pixelShader: PS_TEX, textures: [tex] });
    d.present();
    return Buffer.from(d.readPixels());
  };
  const render = (quality, tex, repeat) => crypto.createHash('sha256').update(pixels(quality, tex, repeat)).digest('hex');
  const maxError = (a, b) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; };

  assert.equal(softwareQualityFlags(undefined), 0, 'exact is the default');
  assert.equal(softwareQualityFlags('fast'), 1);
  assert.equal(softwareQualityFlags('fastest'), 7);
  assert.throws(() => softwareQualityFlags('turbo'), /exact, fast, fastest/);
  assert.equal(h.exports.d3d_shader_vm_set_quality(32), 0, 'unknown flags are refused');

  // Magnified single level: fast = the exact rasterizer with POINT filters.
  const linear = texture(1, { mag: 2, min: 2, mip: 0 }), point = texture(1, { mag: 1, min: 1, mip: 0 });
  const exact = render('exact', linear, 0.5);
  assert.equal(render(0, linear, 0.5), exact, 'flags 0 is exact');
  const fast = render('fast', linear, 0.5);
  assert.notEqual(fast, exact, 'fast changes a bilinear draw');
  assert.equal(fast, render('exact', point, 0.5), 'fast is exact POINT filtering');
  // Quality is per device, re-selected per draw: exact after fast is exact.
  assert.equal(render('exact', linear, 0.5), exact, 'a fast draw leaves exact draws exact');

  // Minified mip chain: fastest = POINT filters, POINT mip, LOD bias +1.
  const trilinear = texture(8, { mag: 2, min: 2, mip: 2 });
  const relaxed = texture(8, { mag: 1, min: 1, mip: 1, lodBias: 1 });
  const exactMip = render('exact', trilinear, 4);
  const fastest = render('fastest', trilinear, 4);
  assert.notEqual(fastest, exactMip, 'fastest changes a trilinear draw');
  assert.equal(fastest, render('exact', relaxed, 4), 'fastest is exact POINT/POINT/+1 bias');
  assert.equal(render(2, trilinear, 4), render('exact', texture(8, { mag: 2, min: 2, mip: 1 }), 4),
    'flag 2 alone is POINT mip selection');
  // Bits 8 and 16 relax arithmetic, not state: a constant-W triangle's 1/W
  // and constant varyings skip interpolation (8), and bilinear taps are
  // lerped as 0..255 then scaled once (16). Both stay within one step.
  for (const flag of [8, 16, 24]) {
    const relaxedPixels = pixels(flag, linear, 0.5), exactPixels = pixels(0, linear, 0.5);
    assert.ok(maxError(relaxedPixels, exactPixels) <= 1, 'flag ' + flag + ' is within one step of exact');
    assert.ok(maxError(pixels(flag, trilinear, 4), pixels(0, trilinear, 4)) <= 1, 'flag ' + flag + ' trilinear within one step');
  }
  render(24, linear, 0.5);
  assert.equal(render('exact', linear, 0.5), exact, 'exact after flags 8|16 is exact');
  for (const d of devices.values()) d.destroy();
  console.log('PASS test-d3d-software-quality');
})().catch(error => { console.error(error); process.exit(1); });
