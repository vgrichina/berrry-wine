// Deterministic overlapping-triangle scene for the tiled raster tests
// (test-d3d-raster-tiles.js in Node, test-raster-tiles-helpers-web.js in a
// browser Worker): depth-tested, partly blended, textured, mostly small
// triangles plus a few screen-spanning ones. UMD: require() or importScripts.
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RasterTilesScene = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  function rng(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
  const VS = new Uint32Array([0xfffe0101, 1, 0xc00f0000, 0x90e40000, 1, 0xd00f0000, 0x90e40001, 1, 0xe00f0000, 0x90e40002, 0xffff]);
  const PS = new Uint32Array([0xffff0101, 66, 0xb00f0000, 5, 0x800f0000, 0xb0e40000, 0x90e40000, 0xffff]);
  function scene(seed, draws) {
    const r = rng(seed), out = [];
    for (let d = 0; d < draws; d++) {
      const count = 1 + Math.floor(r() * 40), blend = r() < 0.3;
      const vertices = new Uint8Array(count * 3 * 24), v = new DataView(vertices.buffer);
      for (let i = 0; i < count; i++) {
        const cx = r() * 2.4 - 1.2, cy = r() * 2.4 - 1.2, s = r() < 0.15 ? 2.5 : r() * 0.5;
        for (let j = 0; j < 3; j++) {
          const at = (i * 3 + j) * 24;
          v.setFloat32(at, cx + (r() - 0.5) * s, true); v.setFloat32(at + 4, cy + (r() - 0.5) * s, true);
          v.setFloat32(at + 8, 0.05 + r() * 0.9, true);
          vertices.set([r() * 256, r() * 256, r() * 256, 64 + r() * 192], at + 12);
          v.setFloat32(at + 16, r(), true); v.setFloat32(at + 20, r(), true);
        }
      }
      const pixels = new Uint8Array(16 * 16 * 4);
      for (let i = 0; i < pixels.length; i++) pixels[i] = (i * 37 + d * 11) & 255;
      out.push({ primitive: 4, primitiveCount: count, stride: 24, vertices,
        attributes: [{ register: 0, usage: 0, usageIndex: 0, type: 2, offset: 0 },
          { register: 1, usage: 10, usageIndex: 0, type: 4, offset: 12 }, { register: 2, usage: 5, usageIndex: 0, type: 1, offset: 16 }],
        state: { cull: 1, zenable: true, zwrite: !blend, zfunc: 4,
          ...(blend ? { blend: true, srcblend: 5, dstblend: 6 } : {}) },
        textures: [{ width: 16, height: 16, levels: [{ width: 16, height: 16, key: `t${d % 3}`, pixels }],
          sampler: { min: 2, mag: 2, mip: 0 } }],
        vertexShader: VS, pixelShader: PS });
    }
    return out;
  }
  return { scene };
});
