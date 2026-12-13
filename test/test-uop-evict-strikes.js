#!/usr/bin/env node
'use strict';

// --uop-evict-strikes (07d $uop_strike, docs/uop-tier-design.md section 50):
// a program the eviction cursor takes before it ran $uop_strike_blocks
// blocks is a strike on its head, kept in the head's map way as a small pc
// value; at N strikes the way gets the dead marker (pc 1) and $uop_try never
// compiles the head again until a flush-all. Generated x86 only.
//
// Compiles every loop of a set bigger than the main arena twice over (two
// laps of compiles, so a cold head is evicted twice) while a small hot set
// keeps running, then checks:
//   - strikes on (default N=2): cold heads end on the dead marker, the
//     struck counter moved, every hot loop is still live, and every loop
//     (live, struck or evicted) computes exactly what the interpreter does;
//   - a high block bar strikes as well, a bar of 1 block strikes only heads
//     whose programs never ran;
//   - strikes off (0): nothing is marked, no way keeps a strike;
//   - the regime gate: no strike before the arena evicted $uop_strike_regime
//     programs since its last flush-all (a bar above this run's evictions
//     strikes nothing; the default 2048 kills fewer heads than a bar of 0).
// The other scenarios set the bar to 0 so every eviction counts.
// --wasm=PATH runs a given module.
const assert = require('assert');
const fs = require('fs');
const crypto = require('crypto');
const { compileSrcWasm } = require('./compile-src');
const { createHostImports } = require('../lib/host-imports');
const le32 = n => [n, n >>> 8, n >>> 16, n >>> 24].map(v => v & 255);
const PAGE = 4096;

function fixturePE() {
  const b = Buffer.alloc(1024), pe = 0x80, opt = pe + 24, sec = opt + 224;
  b.writeUInt16LE(0x5a4d, 0); b.writeUInt32LE(pe, 0x3c);
  b.writeUInt32LE(0x4550, pe); b.writeUInt16LE(0x14c, pe + 4);
  b.writeUInt16LE(1, pe + 6); b.writeUInt16LE(224, pe + 20);
  b.writeUInt16LE(0x102, pe + 22); b.writeUInt16LE(0x10b, opt);
  for (const [off, value] of [[16, 0x1000], [28, 0x400000], [32, PAGE],
    [36, 512], [56, 0x2000], [60, 512], [72, 0x100000], [76, PAGE], [92, 16]])
    b.writeUInt32LE(value, opt + off);
  b.write('.text', sec);
  for (const [off, value] of [[8, PAGE], [12, PAGE], [16, 512], [20, 512], [36, 0xe0000020]])
    b.writeUInt32LE(value, sec + off);
  b[512] = 0xc3;
  return b;
}

async function boot(wasm) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const ctx = { exports: null, getMemory: () => memory.buffer };
  const imports = createHostImports(ctx), exits = [];
  Object.assign(imports.host, { memory, log() {}, log_i32() {},
    exit(code) { exits.push(code >>> 0); },
    crash_unimplemented(code) { throw new Error(`unexpected API ${code}`); } });
  const e = (await WebAssembly.instantiate(wasm, imports)).instance.exports;
  ctx.exports = e;
  const pe = fixturePE();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(e.load_pe(pe.length) >= 0, 'generated PE loads');
  e.set_api_log(0);
  return { e, memory, exits };
}

// Loop i: L: (add eax,a_k ; xor eax,x_k) x R ; dec ecx ; jnz L ; ret
const R = 24, STRIDE = 256, ITERS = 5, HOT = 6;
const imm = (i, k, s) => (Math.imul(i * 977 + k * 131 + s, 0x9E3779B1) >>> 0);
function loopBytes(i) {
  const b = [];
  for (let k = 0; k < R; k++) b.push(0x05, ...le32(imm(i, k, 1)), 0x35, ...le32(imm(i, k, 2)));
  b.push(0x49);
  const rel = -(b.length + 6);
  b.push(0x0f, 0x85, ...le32(rel), 0xc3);
  return b;
}
function expect(i, eax) {
  for (let n = 0; n < ITERS; n++)
    for (let k = 0; k < R; k++) eax = ((eax + imm(i, k, 1)) ^ imm(i, k, 2)) >>> 0;
  return eax;
}

async function scenario(wasm, strikes, blocks, count, regime = 0) {
  const { e, memory, exits } = await boot(wasm);
  const bytes = new Uint8Array(memory.buffer), wa = a => e.guest_to_wasm(a) >>> 0;
  const alloc = n => { const a = e.guest_alloc(n) >>> 0; assert(a, 'guest_alloc'); return a; };
  const area = alloc(count * STRIDE + 2 * PAGE), code = (area + PAGE - 1) & -PAGE;
  const stack = alloc(PAGE) + 3000;
  const head = i => code + i * STRIDE;
  for (let i = 0; i < count; i++) bytes.set(loopBytes(i), wa(head(i)));
  e.set_block_exec(0);
  e.set_uop(1);
  e.set_uop_evict(1);
  e.set_uop_evict_strikes(strikes);
  if (blocks) e.set_uop_strike_blocks(blocks);
  if (regime !== null) e.set_uop_strike_regime(regime);
  assert.strictEqual(e.get_uop_evict_strikes(), strikes, 'strikes setter');
  const check = (i, tag) => {
    const eax0 = (i * 0x01010101 + 7) >>> 0;
    bytes.set(le32(0), wa(stack));
    e.set_eax(eax0); e.set_ecx(ITERS); e.set_esp(stack); e.set_eip(head(i));
    exits.length = 0;
    for (let s = 0; s < 64 && (e.get_eip() >>> 0); s++) e.run(100000);
    assert.strictEqual(e.get_eip() >>> 0, 0, `loop ${i} ${tag}: returned`);
    assert.deepStrictEqual(exits, [], `loop ${i} ${tag}: no fault`);
    assert.strictEqual(e.get_eax() >>> 0, expect(i, eax0), `loop ${i} ${tag}: exact result`);
  };
  const compile = i => {
    const pc = e.uop_compile(head(i)) >>> 0;
    assert(pc > 1, `loop ${i}: compiles`);
    e.uop_install(head(i), pc);
  };
  for (let i = 0; i < HOT; i++) { compile(i); check(i, 'hot first'); }
  for (let lap = 0; lap < 2; lap++)
    for (let i = HOT; i < count; i++) {
      // a head the strikes marked dead is what $uop_try would no longer compile
      if (e.uop_head_marker(head(i)) === 1) continue;
      compile(i);
      if (i % 4 === 0) for (let h = 0; h < HOT; h++) check(h, 'hot');
    }
  const markers = [...Array(count).keys()].map(i => e.uop_head_marker(head(i)));
  const st = { evicted: e.uop_stats(23), struck: e.uop_strike_dead(),
    dead: markers.filter(m => m === 1).length, striking: markers.filter(m => m >= 2 && m < 16).length,
    liveHot: [...Array(HOT).keys()].filter(i => e.uop_head_live(head(i))).length };
  for (let i = 0; i < count; i++) check(i, 'final');
  return st;
}

async function main() {
  const args = process.argv.slice(2);
  const wasmArg = args.find(a => a.startsWith('--wasm='));
  const wasm = wasmArg ? fs.readFileSync(wasmArg.slice(7)) : compileSrcWasm();
  console.log(`module bytes=${wasm.length} sha256=${crypto.createHash('sha256').update(wasm).digest('hex')}`);
  const COUNT = 3000; // ~1 KB programs: two laps of compiles overflow the 2.9 MB big arena
  const on = await scenario(wasm, 2, 0, COUNT);
  console.log('strikes=2', JSON.stringify(on));
  assert(on.evicted > 0, 'the ring evicted programs');
  assert(on.struck > 0 && on.dead > 0, 'cold heads evicted twice unpaid end on the dead marker');
  assert.strictEqual(on.liveHot, HOT, 'every hot loop survived');
  const one = await scenario(wasm, 1, 0, COUNT);
  console.log('strikes=1', JSON.stringify(one));
  assert(one.dead >= on.dead, 'one strike marks at least as many heads as two');
  assert.strictEqual(one.striking, 0, 'with N=1 no way keeps a count below the marker');
  const off = await scenario(wasm, 0, 0, COUNT);
  console.log('strikes=0', JSON.stringify(off));
  assert(off.evicted > 0, 'the control evicts too');
  assert.strictEqual(off.struck, 0, 'strikes off marks nothing');
  assert.strictEqual(off.dead + off.striking, 0, 'strikes off leaves no marker or count');
  const gated = await scenario(wasm, 2, 0, COUNT, 1 << 30);
  console.log('strikes=2 regime=2^30', JSON.stringify(gated));
  assert(gated.evicted > 0, 'the gated run evicts');
  assert.strictEqual(gated.struck + gated.dead + gated.striking, 0, 'below the regime bar nothing is struck');
  const dflt = await scenario(wasm, 2, 0, COUNT, null);
  console.log('strikes=2 regime=default', JSON.stringify(dflt));
  assert(dflt.evicted > 2048, 'the default run crosses the bar');
  assert(dflt.struck + dflt.striking > 0 && dflt.struck < on.struck, 'past the default bar evictions strike, fewer heads die than with a bar of 0');
  assert.strictEqual(dflt.liveHot, HOT, 'every hot loop survived the default bar');
  console.log('PASS uop evict strikes');
}

if (require.main === module) main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
