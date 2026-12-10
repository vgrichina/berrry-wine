#!/usr/bin/env node
'use strict';
// The shader VM's inline tier ($d3d_vm_tier, src/09ag) must be invisible: the
// same packets run with the tier on and with every packet on the generic path
// leave bit-identical contexts (registers, texld cache, PC, retired count,
// status) after every budget slice. Random straight-line programs cover
// MOV/ADD/SUB/MAD/MUL/MIN/MAX/DP3/DP4/DEF with random swizzles, source
// modifiers, write masks, result modifiers, partial lane masks, destination
// aliasing and coissue pairs, plus TEXLD (raw, projected, dependent) whose
// unprojected channels the tier reads from the per-packet sample cache.
const assert = require('assert');
const { bootRenderHarness } = require('./render-helper');

(async () => {
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none', extraWat: `
    (func (export "shader_test_tier") (param $on i32) (global.set $d3d_vm_tier (local.get $on)))
    (func (export "shader_test_alloc") (param $n i32) (result i32)
      (call $g2w (call $heap_alloc (local.get $n))))` });
  const mem = memory || e.memory;
  const u8 = () => new Uint8Array(mem.buffer), u32 = () => new Uint32Array(mem.buffer);
  const bytes = e.d3d_shader_vm_context_bytes();
  let seed = 0x5eed1234;
  const rnd = n => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
  const pick = list => list[rnd(list.length)];
  const f2u = x => { const b = new DataView(new ArrayBuffer(4)); b.setFloat32(0, x, true); return b.getUint32(0, true); };
  const specials = [0, -0, 1, -1, 0.5, 2, 1e-38, -1e-40, 3.4e38, -3.4e38, Infinity, -Infinity, NaN, 0.25, 255, 1 / 3];
  const word = () => rnd(4) ? f2u((rnd(2001) - 1000) / 97) : rnd(8) ? f2u(pick(specials)) : (0x7fc00000 | rnd(0x400000)) >>> 0;
  // Source slots: temps r0..r7, inputs v0..v1, constants c0..c7, t0..t3.
  const slots = [0, 1, 2, 3, 4, 5, 6, 7, 128, 129, 256, 257, 258, 263, 384, 385, 386, 387];
  const arity = { 0: 1, 1: 2, 2: 2, 3: 3, 4: 2, 5: 2, 6: 2, 7: 2, 8: 2 };
  const flagsList = [0, 0, 0, 0, 1, 2, 32, 0x100, 0xff00, 0x101, 0xfe00 | 1, 0x200 | 32, 16];
  const modsList = [0, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 512, 512 | 1];

  function packet(p, i, words) { u32().set(words, (p + 16 + i * 64) / 4); }
  function program(n) {
    const p = e.shader_test_alloc(16 + n * 64);
    u32().fill(0, p / 4, (p + 16 + n * 64) / 4);
    u32().set([0x4453564d, 2, n, 16 + n * 64], p / 4);
    return p;
  }
  function source() { return [pick(slots), rnd(256), pick(modsList), 0]; }
  function alu(op) {
    const w = [op, rnd(8), rnd(9) ? 1 + rnd(15) : 0, pick(flagsList)];
    for (let j = 0; j < 3; j++) w.push(...(j < arity[op] || rnd(4) === 0 ? source() : [0, 0, 0, 0]));
    return w;
  }
  function texld(stage) {
    // Raw t# (projection applies), swizzled/modified (dependent) or a temp.
    const src = pick([[384 + stage, 228, 0], [384 + stage, 228, 0], [384 + stage, 0x1b, 0], [rnd(8), 228, 0], [384 + stage, 228, 1]]);
    return [51, rnd(8), 1 + rnd(15), 128, ...src, stage];
  }

  function runBoth(p, n, lanes, helper, setup) {
    const contexts = [0, 1].map(() => e.d3d_shader_vm_context(p, lanes) >>> 0);
    const fill = [];
    for (let k = 32; k < 32 + 512 * 64; k += 4) fill.push(word());
    const extra = setup ? setup() : null;
    for (const ctx of contexts) {
      u32().set(fill, (ctx + 32) / 4);
      u32()[(ctx + 24) / 4] = helper;
      if (extra) extra(ctx);
    }
    const budget = pick([1, 2, 3, 5, 1 << 20]);
    let guard = 0;
    for (;;) {
      const status = [1, 0].map((tier, k) => { e.shader_test_tier(tier); return e.d3d_shader_vm_run(contexts[k], budget); });
      const [a, b] = contexts.map(ctx => u8().slice(ctx, ctx + bytes));
      assert.strictEqual(status[0], status[1], 'status');
      if (Buffer.compare(Buffer.from(a), Buffer.from(b)) !== 0) {
        let at = 0; while (a[at] === b[at]) at++;
        const row = at & ~15, hex = x => Array.from(new Uint32Array(x.buffer.slice(row, row + 16)), v => v.toString(16));
        const words = Array.from({ length: n }, (_, i) => Array.from(u32().slice((p + 16 + i * 64) / 4, (p + 16 + i * 64) / 4 + 16)).join(' '));
        throw Error(`tier differs from generic at context byte ${at} (program ${n} packets, lanes ${lanes}, helper ${helper}, budget ${budget})\n` +
          `tier ${hex(a)}\ngeneric ${hex(b)}\n${words.join('\n')}`);
      }
      if (status[0] !== 1 || ++guard > 64) break;
    }
    e.shader_test_tier(1);
    contexts.forEach(ctx => e.d3d_shader_vm_free(ctx));
  }

  let cases = 0, packets = 0;
  // Straight-line ALU/DEF programs.
  for (let iter = 0; iter < 1500; iter++) {
    const n = 1 + rnd(10), p = program(n);
    for (let i = 0; i < n; i++) {
      const op = pick([0, 0, 1, 2, 3, 3, 4, 4, 5, 6, 7, 7, 8, 8, 14]);
      if (op === 14) packet(p, i, [14, 256 + rnd(8), rnd(16), pick([0, 0, 1, 0x100]), word(), word(), word(), word()]);
      else packet(p, i, alu(op));
      packets++;
    }
    // Coissue pair: a second packet flagged bit2 runs as the first one's partner.
    if (n >= 2 && rnd(6) === 0) { const k = rnd(n - 1); u32()[(p + 16 + (k + 1) * 64 + 12) / 4] |= 4; }
    runBoth(p, n, pick([15, 15, 15, 1, 5, 10, 7, 0]), pick([0, 0, 15, 3]));
    e.d3d_shader_vm_free(p); cases++;
  }
  // TEXLD mixed with ALU, one bound texture per stage, optional projection.
  const pixels = e.shader_test_alloc(16 * 8 * 4), desc = e.shader_test_alloc(36);
  for (let k = 0; k < 16 * 8; k++) u32()[pixels / 4 + k] = (Math.imul(k + 7, 2654435761) >>> 0);
  for (let iter = 0; iter < 400; iter++) {
    const n = 2 + rnd(6), p = program(n), stage = rnd(4);
    for (let i = 0; i < n; i++) { packet(p, i, rnd(3) ? texld(stage) : alu(pick([0, 1, 3, 4, 7, 8]))); packets++; }
    const projection = pick([0, 0, 3, 4]);
    runBoth(p, n, pick([15, 15, 5, 1]), pick([0, 15]), () => {
      u32().set([pixels, 16, 8, 64, pick([0, 21, 22, 62, 63]), pick([1, 2, 3, 4]), pick([1, 2, 3, 4]), pick([1, 2]), 0x80402010], desc / 4);
      // Coordinates in a useful range so filtering and addressing both matter;
      // drawn once so both contexts get the same ones. Zero and infinite q
      // lanes are what a projected sample masks to transparent black.
      const coords = Array.from({ length: 64 }, () => rnd(5) ? (rnd(4001) - 1000) / 1000 : pick([0, -0, Infinity, NaN]));
      return ctx => {
        new Float32Array(mem.buffer).set(coords, (ctx + 32 + 384 * 64) / 4);
        assert.strictEqual(e.d3d_shader_vm_bind_texture(ctx, stage, desc), 1);
        if (projection) assert.strictEqual(e.d3d_shader_vm_bind_projection(ctx, stage, projection), 1);
      };
    });
    e.d3d_shader_vm_free(p); cases++;
  }
  e.d3d_shader_vm_free(pixels); e.d3d_shader_vm_free(desc);
  console.log(`PASS shader VM tier: ${cases} random programs, ${packets} packets, tier == generic bit for bit after every budget slice`);
})().catch(error => { console.error(error); process.exitCode = 1; });
