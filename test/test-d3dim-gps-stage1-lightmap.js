#!/usr/bin/env node
'use strict';
// DX7 two-texture lightmapping through IDirect3DDevice7::DrawPrimitive, the
// way Deus Ex's D3DDrv draws every lit world surface: FVF 0x244
// (XYZRHW | DIFFUSE | TEX2), stage 0 MODULATE(TEXTURE, DIFFUSE) with the base
// texture, stage 1 MODULATE(TEXTURE, CURRENT) with the lightmap on
// TEXCOORDINDEX 1. Before stage 1 was carried (SetTexture(1) ignored, no
// second coordinate set in the vertex, the producer cutting a sampling stage
// 1) the lightmap was dropped and every surface showed base * diffuse only.
//
// The lightmap is 2x1, black on the left texel and white on the right, point
// sampled; set 0 addresses the left texel and set 1 the right one, so a
// pixel that took the wrong coordinate set (or no lightmap) is visibly
// wrong. Runs on the software executor and, when headless GL is available,
// the WebGL executor.
//
//   node test/test-d3dim-gps-stage1-lightmap.js
const assert = require('assert');
const path = require('path');
const { bootGpsDevice } = require('./helpers/d3dim-gps-device');

const ROOT = path.join(__dirname, '..');
const TOL = 3;
// IDirect3DDevice7::DrawPrimitive with its dwVertexCount on a guest stack.
const EXTRA = String.raw`
(func (export "gd_draw7") (param $dev i32) (param $prim i32) (param $fvf i32) (param $v i32) (param $n i32) (param $esp i32)
 (i32.store offset=16 (global.get $reg_base) (local.get $esp))
 (call $gs32 (i32.add (local.get $esp) (i32.const 20)) (local.get $n))
 (call $handle_IDirect3DDevice7_DrawPrimitive (local.get $dev) (local.get $prim) (local.get $fvf) (local.get $v) (local.get $n) (i32.const 0)))
`;
const ch = c => [(c >>> 16 & 255), (c >>> 8 & 255), (c & 255)];
const T = 0xFFC08040, D = 0xFF80A0C0, LIGHT = 0xFFFFFFFF, DARK = 0xFF000000;

async function run(label, makeExecutor) {
  const g = await bootGpsDevice({ makeExecutor, extraWat: EXTRA }), { e, m } = g;
  const verts = e.guest_alloc(256), stack = e.guest_alloc(64);
  const rt = g.surface(8, 8, { caps: 0x2840, pf: g.PF.argb32 }), dev = g.device(rt);
  const base = g.surface(1, 1, { caps: 0x1000, pf: g.PF.argb32 });
  const lightmap = g.surface(2, 1, { caps: 0x1000, pf: g.PF.argb32 });
  g.fill32(base, T);
  m.setUint32(g.dib(lightmap), DARK, true);
  m.setUint32(g.dib(lightmap) + 4, LIGHT, true);
  g.cpuWrote(lightmap);
  const rs = (r, v) => e.gd_rs(dev, r, v), tss = (stage, ty, v) => e.gd_tss(dev, stage, ty, v);
  rs(7, 0); rs(14, 0); rs(27, 0); rs(15, 0); rs(28, 0); rs(22, 1);
  e.gd_bind(dev, 0, base);
  e.gd_bind(dev, 1, lightmap);
  // COLOROP, COLORARG1, COLORARG2, ALPHAOP, ALPHAARG1, ALPHAARG2.
  [[4, 2, 0, 2, 2, 0], [4, 2, 1, 3, 2, 1], [1, 2, 1, 1, 2, 1]]
    .forEach((row, stage) => [1, 2, 3, 4, 5, 6].forEach((ty, k) => tss(stage, ty, row[k])));
  for (const stage of [0, 1]) { tss(stage, 16, 1); tss(stage, 17, 1); tss(stage, 18, 1); } // POINT
  // 36-byte FVF 0x244 vertices: x y z rhw, diffuse, u0 v0, u1 v1.
  const write = (u0, u1) => [[-1, -1], [30, -1], [-1, 30]].forEach(([x, y], i) => {
    const a = verts + i * 36;
    g.f32(a, x); g.f32(a + 4, y); g.f32(a + 8, 0.5); g.f32(a + 12, 1);
    g.w32(a + 16, D); g.f32(a + 20, u0); g.f32(a + 24, 0.5); g.f32(a + 28, u1); g.f32(a + 32, 0.5);
  });
  const pixel = () => ch(m.getUint32(g.dib(rt) + 3 * g.pitch(rt) + 3 * 4, true));
  const mod = (a, b) => ch(a).map((v, i) => v * ch(b)[i] / 255);
  const lit = mod(T, D), unlit = [0, 0, 0];
  const cases = [
    { name: 'TCI 1 samples the lightmap with set 1 (lit texel)', tci: 1, u0: 0.25, u1: 0.75, want: lit },
    { name: 'TCI 1 samples the lightmap with set 1 (dark texel)', tci: 1, u0: 0.75, u1: 0.25, want: unlit },
    { name: 'TCI 0 samples the lightmap with set 0', tci: 0, u0: 0.75, u1: 0.25, want: lit },
  ];
  for (const c of cases) {
    tss(1, 11, c.tci);
    write(c.u0, c.u1);
    g.fill32(rt, 0x5a5a5a5a);
    const draws = g.stat(0), declined = g.stat(14), multi = g.stat(46), cut = g.stat(47);
    e.gd_draw7(dev, 4, 0x244, verts, 3, stack);
    g.fence();
    assert.strictEqual(g.stat(0), draws + 1, `${label} ${c.name}: the producer took the draw`);
    assert.strictEqual(g.stat(14), declined, `${label} ${c.name}: nothing declined`);
    assert.strictEqual(g.stat(47), cut, `${label} ${c.name}: stage 1 was not cut`);
    assert.strictEqual(g.stat(46), multi + 1, `${label} ${c.name}: drawn as a two-stage cascade`);
    const got = pixel();
    assert(got.every((v, i) => Math.abs(v - c.want[i]) <= TOL),
      `${label} ${c.name}: rgb ${got} != expected ${c.want.map(Math.round)}`);
  }
  // Stage 1 disabled again: the lightmap binding stays but is not sampled.
  tss(1, 1, 1);
  write(0.25, 0.25);
  g.fill32(rt, 0x5a5a5a5a);
  e.gd_draw7(dev, 4, 0x244, verts, 3, stack);
  g.fence();
  const got = pixel();
  assert(got.every((v, i) => Math.abs(v - lit[i]) <= TOL), `${label} stage 1 DISABLE: rgb ${got} != ${lit.map(Math.round)}`);
  assert.strictEqual(g.stat(1), 0, `${label}: no software fallback`);
  return cases.length + 1;
}

(async () => {
  const counts = [`software ${await run('software', null)}`];
  const hgl = require(path.join(ROOT, 'lib', 'headless-gl'));
  if (hgl.available() && !process.argv.includes('--software-only')) {
    const { createCanvas } = require(path.join(ROOT, 'lib', 'canvas-compat'));
    const { WebGLBackend } = require(path.join(ROOT, 'lib', 'gpu-backend'));
    const WebGL = require(path.join(ROOT, 'lib', 'gpu-stream-webgl'));
    let usable = true;
    try { new WebGLBackend(createCanvas(8, 8)); } catch (error) { usable = false; counts.push(`webgl SKIP (${error.message})`); }
    if (usable) counts.push(`webgl ${await run('webgl', () => {
      const canvas = createCanvas(8, 8);
      return new WebGL.Executor({ canvas, backend: new WebGLBackend(canvas) });
    })}`);
  } else counts.push(`webgl SKIP (${hgl.available() ? '--software-only' : hgl.unavailableReason()})`);
  console.log(`PASS D3DIM stage-1 lightmap (FVF 0x244, TEXCOORDINDEX): ${counts.join(', ')} cases`);
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
