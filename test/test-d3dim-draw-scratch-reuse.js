#!/usr/bin/env node
'use strict';
// Immediate FVF draws pack into the per-instance vertex scratch instead of a
// heap block per draw (Diablo II: ~1,900 draws a frame, each free walking the
// free list). Checks that a warm draw leaves the guest heap alone, that a
// small draw after a large one shows its own vertices, and that the expanded
// texture-transform copy, which a draw does own, is released.
const assert = require('assert');
const { bootGpsDevice } = require('./helpers/d3dim-gps-device');

const call = (name, handler) => String.raw`
(func (export "${name}") (param $dev i32) (param $fvf i32) (param $v i32) (param $n i32) (param $idx i32) (param $icount i32) (param $esp i32)
 (i32.store offset=16 (global.get $reg_base) (local.get $esp))
 (call $gs32 (i32.add (local.get $esp) (i32.const 20)) (local.get $n))
 (call $gs32 (i32.add (local.get $esp) (i32.const 24)) (local.get $idx))
 (call $gs32 (i32.add (local.get $esp) (i32.const 28)) (local.get $icount))
 (call $handle_${handler} (local.get $dev) (i32.const 4) (local.get $fvf) (local.get $v) (local.get $n) (i32.const 0)))`;
const FORMS = ['IDirect3DDevice3_DrawPrimitive', 'IDirect3DDevice7_DrawPrimitive', 'IDirect3DDevice7_DrawIndexedPrimitive'];
const BIG = 300;

(async () => {
  const g = await bootGpsDevice({ extraWat: FORMS.map((f, i) => call('dsr_' + i, f)).join('\n') }), { e, m } = g;
  const verts = e.guest_alloc(BIG * 24), stack = e.guest_alloc(64), indices = e.guest_alloc(BIG * 2);
  for (let i = 0; i < BIG; i += 2) g.w32(indices + i * 2, i | (i + 1) << 16);
  const rt = g.surface(8, 8, { caps: 0x2840, pf: g.PF.argb32 }), dev = g.device(rt);
  for (const [r, v] of [[7, 0], [14, 0], [27, 0], [15, 0], [28, 0], [22, 1]]) e.gd_rs(dev, r, v);
  e.gd_tss(dev, 0, 1, 2); e.gd_tss(dev, 0, 2, 0);      // SELECTARG1(DIFFUSE)
  const heap = () => [Number(e.heap_stat(0)), Number(e.heap_stat(1))];
  // n vertices of XYZRHW|DIFFUSE: every triangle covers the target.
  const draw = (form, n, color) => {
    for (let i = 0; i < n; i++) {
      const a = verts + i * 20, [x, y] = [[-1, -1], [30, -1], [-1, 30]][i % 3];
      g.f32(a, x); g.f32(a + 4, y); g.f32(a + 8, 0.5); g.f32(a + 12, 1); g.w32(a + 16, color);
    }
    e['dsr_' + form](dev, 0x44, verts, n, indices, n, stack);
  };
  const pixel = () => m.getUint32(g.dib(rt) + 3 * g.pitch(rt) + 12, true) & 0xffffff;

  for (let form = 0; form < FORMS.length; form++) {
    draw(form, BIG, 0xff102030); g.fence();
    assert.strictEqual(pixel(), 0x102030, `${FORMS[form]}: large draw`);
    // Two small draws back to back: each queued draw must keep its own copy.
    for (const color of [0xffc04020, 0xff20c040]) {
      const before = heap(), drawn = g.stat(0);
      draw(form, 3, color);
      assert.deepStrictEqual(heap(), before, `${FORMS[form]}: a warm draw leaves the heap alone`);
      assert.strictEqual(g.stat(0), drawn + 1, `${FORMS[form]}: the producer took the draw`);
      g.fence();
      assert.strictEqual(pixel(), color & 0xffffff, `${FORMS[form]}: small draw shows its own vertices`);
    }
    draw(form, 3, 0xff0000ff);
    for (let i = 0; i < 3; i++) g.w32(verts + i * 20 + 16, 0xffff0000);   // the guest reuses its array at once
    g.fence();
    assert.strictEqual(pixel(), 0x0000ff, `${FORMS[form]}: a queued draw does not see later guest writes`);
  }

  // XYZ|TEX1 with a stage-0 texture transform expands into an owned copy.
  e.gd_tss(dev, 0, 24, 2);
  for (let form = 1; form < FORMS.length; form++) {
    e['dsr_' + form](dev, 0x102, verts, 3, indices, 3, stack);
    const before = heap();
    for (let i = 0; i < 20; i++) e['dsr_' + form](dev, 0x102, verts, 3, indices, 3, stack);
    const [allocs, frees] = heap().map((v, i) => v - before[i]);
    assert(allocs >= 20, `${FORMS[form]}: the expanded path ran (${allocs} allocations)`);
    assert.strictEqual(allocs, frees, `${FORMS[form]}: every expanded copy is released`);
  }
  console.log(`PASS D3DIM immediate draws reuse vertex scratch (${FORMS.length} handlers)`);
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
