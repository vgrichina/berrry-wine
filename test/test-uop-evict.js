#!/usr/bin/env node
'use strict';

// --uop-evict (07d $uop_place): a full uop arena evicts cold programs with a
// CLOCK cursor instead of flushing every program. Generated x86 only.
//
// Fills the main instance's arena about twice over with distinct loops while a
// small hot set keeps being entered, then checks:
//   - the ring evicted programs and never fell back to a full flush;
//   - every hot loop's program survived every lap;
//   - every loop, live, evicted or recompiled over a reclaimed address,
//     still computes exactly what the threaded interpreter computes (stale
//     enter ops naming reused addresses fall through);
//   - a guest store into a surviving program's code kills that program and
//     the next run sees the new code (its ranges outlived the evictions
//     around it);
//   - --uop-evict=0 still flushes (the control policy);
//   - an arena mapped from the backing pool (set_uop_arena_mb, the §47
//     size study) holds the same set without evicting, computes the same,
//     and set_uop_arena_mb(0) goes back to the region arena.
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
const R = 24, STRIDE = 256, ITERS = 5;
const imm = (i, k, s) => (Math.imul(i * 977 + k * 131 + s, 0x9E3779B1) >>> 0);
function loopBytes(i) {
  const b = [];
  for (let k = 0; k < R; k++) b.push(0x05, ...le32(imm(i, k, 1)), 0x35, ...le32(imm(i, k, 2)));
  b.push(0x49);
  const rel = -(b.length + 6);
  b.push(0x0f, 0x85, ...le32(rel), 0xc3);
  return b;
}
function expect(i, eax, iters, patchedK = -1, patched = 0) {
  for (let n = 0; n < iters; n++)
    for (let k = 0; k < R; k++) {
      eax = (eax + (k === patchedK ? patched : imm(i, k, 1))) >>> 0;
      eax = (eax ^ imm(i, k, 2)) >>> 0;
    }
  return eax;
}

async function scenario(wasm, evict, count, arenaMb = 0) {
  const m = await boot(wasm), { e, memory, exits } = m;
  const bytes = new Uint8Array(memory.buffer), wa = a => e.guest_to_wasm(a) >>> 0;
  const put = (a, b) => bytes.set(b, wa(a));
  const alloc = n => { const a = e.guest_alloc(n) >>> 0; assert(a, 'guest_alloc'); return a; };
  const area = alloc(count * STRIDE + 2 * PAGE), code = (area + PAGE - 1) & -PAGE;
  const stub = alloc(2 * PAGE), writer = (stub + PAGE - 1) & -PAGE;
  const stack = alloc(PAGE) + 3000;
  const head = i => code + i * STRIDE;
  for (let i = 0; i < count; i++) put(head(i), loopBytes(i));
  e.set_block_exec(0);
  e.set_uop(1);
  e.set_uop_evict(evict);
  assert.strictEqual(e.get_uop_evict(), evict, 'evict setter');
  const regionArena = e.uop_layout(0) >>> 0;
  if (arenaMb) {
    const w = e.set_uop_arena_mb(arenaMb) >>> 0;
    assert(w && w !== regionArena, 'a mapped arena');
    assert.strictEqual(e.uop_layout(0) >>> 0, w, 'the arena moved');
    assert(e.uop_layout(1) > (arenaMb - 1) * 0x100000, 'code bytes scale with the arena');
    assert.strictEqual(e.uop_jit_layout(3), Math.floor(arenaMb * 0x100000 / 384), 'ranges scale with the arena');
  }
  const run = (i, eax0) => {
    bytes.set(le32(0), wa(stack));
    e.set_eax(eax0); e.set_ecx(ITERS); e.set_esp(stack); e.set_eip(head(i));
    exits.length = 0;
    for (let s = 0; s < 64 && (e.get_eip() >>> 0); s++) e.run(100000);
    assert.strictEqual(e.get_eip() >>> 0, 0, `loop ${i}: returned`);
    assert.deepStrictEqual(exits, [], `loop ${i}: no fault`);
    return e.get_eax() >>> 0;
  };
  const check = (i, tag, patchedK, patched) => {
    const eax0 = (i * 0x01010101 + 7) >>> 0;
    assert.strictEqual(run(i, eax0), expect(i, eax0, ITERS, patchedK, patched), `loop ${i} ${tag}: exact result`);
  };
  const compile = i => {
    const pc = e.uop_compile(head(i)) >>> 0;
    assert(pc > 1, `loop ${i}: compiles`);
    e.uop_install(head(i), pc);
    return pc;
  };
  const HOT = 6, pcs = new Map(), reused = new Set();
  for (let i = 0; i < HOT; i++) { pcs.set(i, compile(i)); check(i, 'hot first'); }
  const flushes0 = e.uop_cstat(4);
  for (let i = HOT; i < count; i++) {
    const pc = compile(i);
    for (const [j, p] of pcs) if (p === pc && j !== i) reused.add(j);
    pcs.set(i, pc);
    // the hot set is entered between every compile; a few cold loops run too,
    // so the thread cache holds enter ops for programs that get evicted
    if (i % 4 === 0) for (let h = 0; h < HOT; h++) check(h, 'hot');
    if (i % 97 === 0) check(i, 'cold');
  }
  const st = { evicted: e.uop_stats(23), skips: e.uop_stats(24), reclaims: e.uop_stats(25),
    flushes: e.uop_cstat(4) - flushes0, kills: e.uop_stats(3), reused: reused.size,
    words: e.uop_cstat(5), codeBytes: e.uop_layout(1) };
  // every loop, whatever happened to its program
  const enters0 = e.uop_stats(4);
  for (let i = 0; i < count; i++) check(i, 'final');
  st.finalEnters = e.uop_stats(4) - enters0;
  st.liveHot = [...Array(HOT).keys()].filter(i => e.uop_head_live(head(i))).length;
  st.live = [...Array(count).keys()].filter(i => e.uop_head_live(head(i))).length;
  if (evict) {
    // a guest store into a live hot loop's first add immediate
    const hk = 0, hi = 0, patched = 0x13572468;
    assert(e.uop_head_live(head(hi)), 'hot loop live before the write');
    const target = head(hi) + 1 + hk * 10;
    put(writer, [0xc7, 0x05, ...le32(target), ...le32(patched), 0xc3]); // mov dword [target], imm32 ; ret
    bytes.set(le32(0), wa(stack)); e.set_esp(stack); e.set_eip(writer);
    for (let s = 0; s < 8 && (e.get_eip() >>> 0); s++) e.run(1000);
    assert.strictEqual(e.get_eip() >>> 0, 0, 'writer returned');
    assert(!e.uop_head_live(head(hi)), 'a store into a surviving program kills it');
    check(hi, 'after code write', hk, patched);
    st.afterWrite = 'ok';
  }
  if (arenaMb) {
    assert.strictEqual(e.set_uop_arena_mb(0) >>> 0, regionArena, 'back to the region arena');
    // (loop 0 carries the code write above)
    for (let i = 1; i < HOT; i++) { compile(i); check(i, 'region arena again'); }
    // the pool span went back: mapping it again succeeds
    assert(e.set_uop_arena_mb(arenaMb), 'remapped');
    for (let i = 1; i < HOT; i++) { compile(i); check(i, 'remapped'); }
  }
  return st;
}

async function main() {
  const args = process.argv.slice(2);
  const wasmArg = args.find(a => a.startsWith('--wasm='));
  const wasm = wasmArg ? fs.readFileSync(wasmArg.slice(7)) : compileSrcWasm();
  console.log(`module bytes=${wasm.length} sha256=${crypto.createHash('sha256').update(wasm).digest('hex')}`);
  const COUNT = 6500; // ~1 KB programs: the 2.9 MB big arena laps about twice
  const on = await scenario(wasm, 1, COUNT);
  console.log('evict=1', JSON.stringify(on));
  assert(on.evicted > 0, 'the ring evicted programs');
  assert.strictEqual(on.flushes, 0, 'the ring never fell back to a full flush');
  assert.strictEqual(on.liveHot, 6, 'every hot loop survived every lap');
  assert(on.reused > 0, 'some evicted program\'s address was reused by another head');
  const off = await scenario(wasm, 0, COUNT);
  console.log('evict=0', JSON.stringify(off));
  assert(off.flushes > 0, 'the control policy flushes');
  assert.strictEqual(off.evicted, 0, 'the control policy evicts nothing');
  const big = await scenario(wasm, 1, COUNT, 12);
  console.log('evict=1 arena=12MB', JSON.stringify(big));
  assert.strictEqual(big.evicted, 0, 'a 12 MB arena holds the whole set');
  assert.strictEqual(big.flushes, 0, 'and never flushes');
  assert.strictEqual(big.live, COUNT, 'every program stays live');
  console.log('PASS uop evict');
}

if (require.main === module) main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
