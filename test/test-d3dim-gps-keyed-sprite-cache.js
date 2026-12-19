#!/usr/bin/env node
'use strict';
// Source-keyed BltFast onto a drawn 3D target: sprites come from the content
// cache ($d3g_key_texture). Pixels are compared with a plain JS model, and
// UPLOAD records are counted at the executor.
const assert = require('node:assert/strict');
const { Executor } = require('../lib/gpu-stream-software');
const { bootGpsDevice } = require('./helpers/d3dim-gps-device');

// BltFast(dst <- src, SRCCOLORKEY) of one rect. The CPU copy under a keyed
// GPU blit is irrelevant here: the rect is owned by the GPU until readback.
const extraWat = String.raw`
  (func (export "ks_blt") (param $dst i32) (param $src i32) (param $dx i32) (param $dy i32)
      (param $sx i32) (param $sy i32) (param $w i32) (param $h i32) (result i32)
    (local $d i32) (local $s i32)
    (local.set $d (call $dx_from_this (local.get $dst)))
    (local.set $s (call $dx_from_this (local.get $src)))
    (if (i32.eqz (call $d3dim_gps_blt_begin (local.get $d) (local.get $s) (i32.const 1))) (then (return (i32.const 0))))
    (call $d3dim_gps_blt_end (local.get $d) (local.get $s) (local.get $dx) (local.get $dy)
      (local.get $sx) (local.get $sy) (local.get $w) (local.get $h) (i32.const 1))
    (i32.const 1))
  (func (export "ks_key") (param $s i32) (param $key i32)
    (store.field DxObject misc2 (call $dx_from_this (local.get $s)) (local.get $key)))
  (func (export "ks_cache") (result i32) (i32.load offset=23288 (call $d3g_pb)))`;

async function main() {
  let uploads = 0, live = 0;
  const g = await bootGpsDevice({ extraWat, makeExecutor: opts => {
    const x = new Executor(opts), run = x.execute;
    x.execute = function (rec) {
      if (rec.name === 'UPLOAD') uploads++;
      if (rec.name === 'CREATE') live++;
      if (rec.name === 'RELEASE') live--;
      return run.call(this, rec);
    };
    return x;
  } });
  const { e } = g, W = 600, H = 520, KEY = 0x00ff00ff;
  const rt = g.surface(W, H, { caps: 0x2040 }), src = g.surface(W, H);
  // The producer clears only a target the GPU has drawn on: prime it.
  const v = e.guest_alloc(96); g.vertices(v, [[0, 0], [4, 0], [0, 4]]); e.gd_draw(g.device(rt), 4, v, 3);
  const mem = () => new Uint32Array(g.memory().buffer);
  const at = (s, x, y) => (g.dib(s) + y * g.pitch(s)) / 4 + x;
  const model = new Uint32Array(W * H);
  const frame = () => { assert.equal(e.gd_clear(rt, 1, 0xff102030 | 0, 1, 0, 0, W, H, 0), 1); model.fill(0x102030); };
  const paint = (x0, y0, w, h, seed) => { const m = mem(); let r = seed * 2654435761 >>> 0 || 1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { r ^= r << 13; r ^= r >>> 17; r ^= r << 5; r >>>= 0;
      m[at(src, x0 + x, y0 + y)] = r % 3 ? r & 0xffffff : KEY; } };
  let key = KEY;
  const setKey = k => { key = k; e.ks_key(src, k); };
  const blt = (dx, dy, sx, sy, w, h) => {
    assert.equal(e.ks_blt(rt, src, dx, dy, sx, sy, w, h), 1, 'keyed copy stays on the GPU');
    const m = mem();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = m[at(src, sx + x, sy + y)]; if (p !== key) model[(dy + y) * W + dx + x] = p & 0xffffff; }
  };
  const check = what => { e.gd_fence(0, 0); const m = mem(); let bad = 0, first = '';
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const p = m[at(rt, x, y)] & 0xffffff; if (p !== model[y * W + x]) { if (!bad++) first = `${x},${y} ${p.toString(16)} want ${model[y * W + x].toString(16)}`; } }
    assert.equal(bad, 0, `${what}: ${bad} wrong pixels, first ${first}`); };
  const hits = () => e.d3dim_gps_stat(52) >>> 0;
  const flush = () => e.gd_fence(0, 0);
  setKey(KEY);

  // A frame of text: every glyph composed at the same place in one scratch surface.
  const text = () => { for (let i = 0; i < 12; i++) { paint(3, 5, 8 + (i % 3), 8, 1 + i % 5 + 10 * (i % 3)); blt(10 + i * 12, 20, 3, 5, 8 + (i % 3), 8); } };
  frame(); text(); check('first frame');
  let u = uploads, h = hits();
  frame(); text(); flush();
  assert.equal(uploads, u, 'a repeated frame uploads nothing');
  assert.equal(hits(), h + 12); check('repeated frame');

  // One pixel, the key, or the shape alone must each make a new sprite.
  // (No flush in between: a fence leaves the target clean, and a copy onto a
  // clean target takes the CPU path.)
  const misses = () => (e.d3dim_gps_stat(32) >>> 0) - hits();
  let n; const makes = (k, what, fn) => { n = misses(); fn(); assert.equal(misses() - n, k, what); };
  frame(); paint(0, 0, 16, 16, 7);
  makes(1, 'new sprite', () => blt(0, 0, 0, 0, 16, 16));
  makes(0, 'same sprite elsewhere', () => { paint(100, 90, 16, 16, 7); blt(200, 0, 100, 90, 16, 16); });
  mem()[at(src, 15, 15)] ^= 1; makes(1, 'last pixel changed', () => blt(20, 0, 0, 0, 16, 16));
  setKey(0xabcdef); makes(1, 'colour key changed', () => blt(40, 0, 0, 0, 16, 16)); setKey(KEY);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) mem()[at(src, x, y)] = 0x123456;
  makes(3, 'same pixels, other shape', () => { blt(60, 0, 0, 0, 8, 32); blt(80, 0, 0, 0, 32, 8); blt(120, 0, 0, 0, 16, 16); });
  check('near misses');

  // More distinct sprites than slots, revisited at random.
  frame(); let r = 99; const rnd = n => (r ^= r << 13, r ^= r >>> 17, r ^= r << 5, (r >>> 0) % n);
  n = misses(); for (let i = 0; i < 2500; i++) { const s = rnd(400), w = 1 + s % 29, hh = 1 + s % 17; paint(40, 40, w, hh, 1000 + s); blt(rnd(W - w), rnd(H - hh), 40, 40, w, hh); }
  assert.ok(misses() - n > 500, 'the cache evicted and refilled'); check('400 sprites through 256 slots');
  assert.ok(live < 280, `evicted textures are released (${live} live)`);
  // Byte budget: 1 MB sprites (the largest cached) and one above it.
  frame(); for (let i = 0; i < 12; i++) { paint(0, 0, 512, 512, 50 + i % 6); blt(i, i % 8, 0, 0, 512, 512); } check('byte budget');
  frame(); u = uploads; h = hits(); for (let i = 0; i < 2; i++) { paint(0, 0, 520, 510, 70); blt(5, 5, 0, 0, 520, 510); } flush();
  assert.equal(hits(), h, 'oversized sprites bypass the cache'); assert.ok(uploads >= u + 2); check('oversized');
  const c = e.ks_cache() >>> 2; assert.ok(mem()[c + 3] <= mem()[c + 2], 'cache stays inside its byte budget');
  console.log(`PASS keyed sprite cache: ${hits()} hits, ${uploads} uploads`);
}
main().catch(err => { console.error(err); process.exitCode = 1; });
