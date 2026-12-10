#!/usr/bin/env node
'use strict';
// The op-major batch samples a whole quad at once ($d3d_shader_vm_sample_quad,
// _sample_lod_quad); one-quad-at-a-time execution samples lane by lane
// through $d3d_shader_vm_sample4 / _sample_lod4. Batch size 0 disables the
// batch, so each scene is drawn both ways and the pixels must be identical:
// random triangles and UVs (negative, past 1, huge), POINT and LINEAR filters,
// single levels and mip chains with every mip filter, all address modes and
// the three RGBA8 formats.
const assert = require('assert/strict');
const path = require('path');
const { bootRenderHarness } = require(path.join(__dirname, 'render-helper'));
const { Device } = require(path.join(__dirname, '..', 'lib', 'd3d9-software-backend'));

const PS_TEX = new Uint32Array([0xffff0101, 0x42, 0xb00f0000, 1, 0x800f0000, 0xb0e40000, 0xffff]);
const SIZE = 48;
const FIXED = { lighting: false, specular: false, fog: false, textureFactor: 0xffffffff,
  stages: [{ colorOp: 2, colorArg1: 0, colorArg2: 1, alphaOp: 2, alphaArg1: 0, alphaArg2: 1,
    constant: 0xffffffff, texCoordIndex: 0, transformFlags: 0 }, { colorOp: 1 }] };
let seed = 0x2468ace1;
const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };

function triangles(count, uvScale) {
  const stride = 28, vertices = new Uint8Array(count * 3 * stride), v = new DataView(vertices.buffer);
  for (let j = 0; j < count * 3; j++) {
    const at = j * stride, w = 0.5 + rnd() * 2;
    [(rnd() * 1.4 - 0.2) * SIZE * w, (rnd() * 1.4 - 0.2) * SIZE * w, rnd() * w, w].forEach((c, k) => v.setFloat32(at + k * 4, c, true));
    vertices.set([255, 255, 255, 255], at + 16);
    v.setFloat32(at + 20, (rnd() * 2 - 0.5) * uvScale, true);
    v.setFloat32(at + 24, (rnd() * 2 - 0.5) * uvScale, true);
  }
  return { stride, vertices };
}
function texture(levels, sampler) {
  const chain = [];
  for (let n = 32; n >= 1 && chain.length < levels; n >>= 1) {
    const pixels = new Uint8Array(n * n * 4);
    for (let i = 0; i < pixels.length; i++) pixels[i] = (Math.imul(i + n, 2654435761) >>> 24) & 255;
    chain.push({ width: n, height: n, pixels });
  }
  return { ...chain[0], levels: chain, originalWidth: 32, originalHeight: 32, baseLOD: 0,
    sampler: { borderColor: 0x80406020, lodBias: 0, maxMipLevel: 0, ...sampler } };
}

(async () => {
  const h = await bootRenderHarness({ fonts: 'none' });
  const devices = new Map();
  const device = format => {
    if (!devices.has(format)) devices.set(format, new Device({ width: SIZE, height: SIZE, format,
      getExports: () => h.exports, getMemory: () => h.memory.buffer }));
    return devices.get(format);
  };
  const draw = (format, batch, tex, geometry) => {
    h.exports.d3d_software_set_batch_quads(batch);
    const d = device(format);
    d.clear([0, 0, 0, 1], 1);
    d.draw({ primitive: 4, primitiveCount: geometry.vertices.length / geometry.stride / 3,
      stride: geometry.stride, vertices: geometry.vertices, vertexShader: null, fixedFunction: FIXED,
      attributes: [{ register: 0, usage: 9, usageIndex: 0, type: 3, offset: 0 },
        { register: 1, usage: 10, usageIndex: 0, type: 4, offset: 16 },
        { register: 2, usage: 5, usageIndex: 0, type: 1, offset: 20 }],
      state: { cull: 1, zenable: false }, pixelShader: PS_TEX, textures: [tex] });
    d.present();
    return Buffer.from(d.readPixels());
  };
  let scenes = 0;
  for (const format of [21, 22])
    for (const filter of [1, 2])
      for (const mip of [0, 1, 2])
        for (const address of [1, 2, 3, 4, 5]) {
          const tex = texture(mip ? 6 : 1, { mag: filter, min: filter, mip, addressU: address, addressV: (address % 5) + 1 });
          for (const uvScale of [0.25, 1, 6, 3e9]) {
            const geometry = triangles(6, uvScale);
            const reference = draw(format, 0, tex, geometry);
            const batched = draw(format, 16, tex, geometry);
            assert.ok(reference.equals(batched),
              `format ${format} filter ${filter} mip ${mip} address ${address} uv x${uvScale}: batch differs`);
            scenes++;
          }
        }
  h.exports.d3d_software_set_batch_quads(16);
  for (const d of devices.values()) d.destroy();
  console.log(`PASS test-d3d-software-quad-sampler (${scenes} scenes)`);
})().catch(error => { console.error(error); process.exit(1); });
