#!/usr/bin/env node
'use strict';
// $d3dim_gpu_decode_texture decodes whole rows (16/32bpp four texels at a
// time, 8bpp in one loop) and finishes a row's last 1-3 texels one by one.
// Every format, key mode and remainder must equal the per-texel definition,
// written out here independently: R,G,B,A bytes, 5/6/4-bit channels expanded
// by bit replication, key compared on RGB (8bpp: on the index).
//   16bpp: all 65536 pixel values, as 256x256
//   widths 1..9: remainders, and rows that must not touch their neighbour
const assert = require('assert');
const { bootGpsDevice } = require('./helpers/d3dim-gps-device');
const WAT = String.raw`
(func (export "dt_decode") (param $s i32) (param $keyed i32) (result i32)
 (call $d3dim_gpu_decode_texture (call $dx_from_this (local.get $s)) (local.get $keyed)))
(func (export "dt_row_pal") (param $src i32) (param $dst i32) (param $n i32) (param $pal i32) (param $pa i32) (param $keyed i32) (param $key i32)
 (call $d3dim_gpu_decode_row_pal (call $g2w (local.get $src)) (call $g2w (local.get $dst)) (local.get $n)
   (if (result i32) (local.get $pal) (then (call $g2w (local.get $pal))) (else (i32.const 0)))
   (local.get $pa) (local.get $keyed) (local.get $key)))
(func (export "dt_wa") (param $g i32) (result i32) (call $g2w (local.get $g)))
`;
const x5 = v => v << 3 | v >> 2, x6 = v => v << 2 | v >> 4, x4 = v => v * 17;
const ref = {
  rgb565: p => [x5(p >> 11), x6(p >> 5 & 63), x5(p & 31), 255],
  x1: p => [x5(p >> 10 & 31), x5(p >> 5 & 31), x5(p & 31), 255],
  a1: p => [x5(p >> 10 & 31), x5(p >> 5 & 31), x5(p & 31), p & 0x8000 ? 255 : 0],
  a4: p => [x4(p >> 8 & 15), x4(p >> 4 & 15), x4(p & 15), x4(p >> 12)],
  rgb32: p => [p >>> 16 & 255, p >>> 8 & 255, p & 255, 255],
  argb32: p => [p >>> 16 & 255, p >>> 8 & 255, p & 255, p >>> 24],
};
const keyedTexel = (c, hit, mode) => !mode || !hit ? c : mode === 2 ? [0, 0, 0, 0] : [c[0], c[1], c[2], 0];
let seed = 12345; const rnd = () => (seed = Math.imul(seed, 1103515245) + 12345 >>> 0) ^ seed >>> 13;

(async () => {
  const g = await bootGpsDevice({ extraWat: WAT, gpu: false }), { e } = g;
  let cases = 0, hits = 0;
  const check = (name, w, h, pixel) => {
    const wide = /32/.test(name), s = g.surface(w, h, { caps: 0x1000, pf: g.PF[name] }), m = new DataView(g.memory().buffer);
    const px = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = pixel(x, y); px.push(p);
      const a = g.dib(s) + y * g.pitch(s) + x * (wide ? 4 : 2); if (wide) m.setUint32(a, p, true); else m.setUint16(a, p, true); }
    for (const mode of [0, 1, 2]) for (const key of mode ? [px[0], px[px.length - 1], px[px.length >> 1]] : [0]) {
      m.setUint32(g.entry(s) + 24, key, true);
      const out = e.dt_decode(s, mode) >>> 0, got = new Uint8Array(g.memory().buffer, out, w * h * 4), k = ref[name](key >>> 0);
      px.forEach((p, i) => { const c = ref[name](p >>> 0), hit = c[0] === k[0] && c[1] === k[1] && c[2] === k[2]; if (hit && mode) hits++;
        const want = keyedTexel(c, hit, mode);
        for (let j = 0; j < 4; j++) if (got[i * 4 + j] !== want[j]) assert.fail(`${name} ${w}x${h} mode ${mode} texel ${i} pixel ${(p >>> 0).toString(16)}: ${[...got.slice(i * 4, i * 4 + 4)]} want ${want}`); });
      cases++;
    }
  };
  for (const name of ['rgb565', 'x1', 'a1', 'a4']) check(name, 256, 256, (x, y) => y << 8 | x);
  for (const name of Object.keys(ref)) for (let w = 1; w <= 9; w++) check(name, w, 3, () => /32/.test(name) ? rnd() >>> 0 : rnd() & 0xffff);
  // 8bpp rows
  const src = e.guest_alloc(256), dst = e.guest_alloc(1100), pal = e.guest_alloc(1024), u8 = () => new Uint8Array(g.memory().buffer);
  const S = e.dt_wa(src) >>> 0, D = e.dt_wa(dst) >>> 0, P = e.dt_wa(pal) >>> 0;
  for (let i = 0; i < 1024; i++) u8()[P + i] = rnd() & 255;
  for (let i = 0; i < 256; i++) u8()[S + i] = i;
  for (const n of [1, 3, 255, 256]) for (const p of [0, pal]) for (const pa of [0, 1]) for (const mode of [0, 1, 2]) for (const key of [0, 2, 300]) {
    u8().fill(0xEE, D, D + 1100); e.dt_row_pal(src, dst, n, p, pa, mode, key); const got = u8().slice(D, D + 1028);
    for (let i = 0; i < n; i++) { const c = p ? [...u8().slice(P + i * 4, P + i * 4 + 3), pa ? u8()[P + i * 4 + 3] : 255] : [i, i, i, 255];
      assert.deepStrictEqual([...got.slice(i * 4, i * 4 + 4)], keyedTexel(c, i === key, mode), `pal n ${n} p ${!!p} pa ${pa} mode ${mode} key ${key} i ${i}`); }
    assert.strictEqual(got[n * 4], 0xEE, 'wrote past the row'); cases++;
  }
  assert(hits > 100, 'colour keys were exercised');
  console.log(`PASS test-d3dim-gpu-decode-texture: ${cases} decodes, ${hits} keyed texels`);
})().catch(err => { console.error(err); process.exit(1); });
