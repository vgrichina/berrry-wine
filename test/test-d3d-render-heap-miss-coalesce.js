#!/usr/bin/env node
'use strict';
// Coalesce-on-miss (src/09ai-d3d-render-lifetime.wat, $heap_alloc's miss path)
// replaced the software D3D9 backend's per-draw d3d_render_coalesce_heap.
// That call flushed the bins and merge-sorted the instance's whole free list
// before every draw -- headless that is main's, i.e. the guest's heap -- and
// the draw's own allocations then re-walked every small block the sort put in
// front: ~30% of wasm time in GTA III (docs/re-notes/gta3.md, Perf).
//
// Since 2026-12-10 the renderer's own blocks live in its render arena
// (src/09ai1-d3d-render-arena.wat) and never touch the guest's free list; the
// Device still arms coalesce-on-miss for the game's own heap churn.
//
//   A  allocator: an armed instance merges freed neighbours on a miss instead
//      of growing; an unarmed one is unchanged; no merge without new frees;
//      merged lists keep their invariants (no adjacent free pair, bytes
//      conserved, diagnostic valid).
//   R  random property run on an armed instance: live blocks never overlap
//      and never change, the heap stays bounded.
//   D  Device: many draws over a guest-like fragmented list leave the guest
//      heap exactly as it was: no allocation, no free-list step, no merge,
//      cursors flat; the Device arms the instance.
const assert = require('assert');
const { compileSrcWasm } = require('./compile-src');
const sigs = require('../lib/host-import-sigs.generated.json').sigs;
const regions = require('../lib/region-map.generated');
const { Device } = require('../lib/d3d9-software-backend');

const imageBase = 0x400000;
let compiled;
async function instance() {
  compiled ||= await WebAssembly.compile(compileSrcWasm());
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const host = { memory };
  for (const [name, signature] of Object.entries(sigs))
    host[name] = signature.results?.length ? () => 0 : () => {};
  const e = (await WebAssembly.instantiate(compiled, { host })).exports;
  e.init_thread(0, imageBase, 0, 0, 0, 0, 0);
  e.heap_init(regions.BASE.GUEST_HEAP_BASE - regions.GUEST_BASE + imageBase);
  return { e, memory };
}
const stat = (e, i) => Number(e.heap_stat(i));
const stats = e => ({ allocs: stat(e, 0), frees: stat(e, 1), steps: stat(e, 2), misses: stat(e, 3), merges: stat(e, 7) });

// Every free block of the instance: the list after a flush (get_free_list
// splices the bins back). Returns [{at, size}] in list order.
function freeBlocks(e, memory) {
  const out = [];
  for (let p = e.get_free_list() >>> 0; p; ) {
    const w = new Uint32Array(memory.buffer, e.guest_to_wasm(p) >>> 0, 2);
    out.push({ at: p, size: w[0] });
    p = w[1];
    assert(out.length < 1 << 20, 'free list terminates');
  }
  return out;
}
function noAdjacentPair(blocks, label) {
  const sorted = blocks.slice().sort((x, y) => x.at - y.at);
  for (let i = 1; i < sorted.length; i++) {
    assert(sorted[i - 1].at + sorted[i - 1].size <= sorted[i].at, `${label}: free blocks overlap`);
    assert.notStrictEqual(sorted[i - 1].at + sorted[i - 1].size, sorted[i].at, `${label}: adjacent free pair left unmerged`);
  }
}
const sum = blocks => blocks.reduce((n, b) => n + b.size, 0);

(async () => {
  // --- A. allocator ----------------------------------------------------------
  {
    const run = async armed => {
      const { e, memory } = await instance();
      if (armed) assert.strictEqual(e.d3d_render_heap_miss_coalesce(), 0, 'no merges yet');
      const ps = [];
      for (let i = 0; i < 64; i++) ps.push(e.guest_alloc(1000) >>> 0);
      for (const p of ps) e.guest_free(p);           // 64 adjacent blocks, unmerged
      const heap = e.get_heap_ptr() >>> 0, before = stats(e);
      const big = e.guest_alloc(8000) >>> 0;          // fits no single free block
      assert(big, 'allocation served');
      return { e, memory, heap, before, after: stats(e), big, ps };
    };
    const plain = await run(false), armed = await run(true);
    assert.strictEqual(plain.after.merges, 0, 'unarmed instance never merges');
    assert((plain.e.get_heap_ptr() >>> 0) > plain.heap, 'unarmed instance grows the heap on the miss');
    assert.strictEqual(armed.after.merges, 1, 'armed instance merges once on the miss');
    assert.strictEqual(armed.e.get_heap_ptr() >>> 0, armed.heap, 'armed instance reuses the merged run, no growth');
    assert(armed.big >= armed.ps[0] && armed.big < armed.ps[63] + 1000, 'served from the freed range');
    const blocks = freeBlocks(armed.e, armed.memory);
    noAdjacentPair(blocks, 'after merge');
    assert.strictEqual(sum(blocks), 64 * 1008 - 8008, 'free bytes conserved across merge + split');
    assert.strictEqual(armed.e.d3d_render_free_list_diagnostic(0), 0, 'merged list validates');
    // Threshold: nothing freed since the merge, so a miss grows without merging.
    const heap = armed.e.get_heap_ptr() >>> 0;
    assert(armed.e.guest_alloc(200000) >>> 0);
    assert.strictEqual(stats(armed.e).merges, 1, 'no merge without new frees');
    assert((armed.e.get_heap_ptr() >>> 0) > heap, 'that miss grows');
    console.log('PASS A allocator: armed merges on miss and reuses; unarmed grows; threshold; invariants');
  }

  // --- R. random property run, armed ------------------------------------------
  {
    const { e, memory } = await instance();
    e.d3d_render_heap_miss_coalesce();
    const bytes = new Uint8Array(memory.buffer), wa = p => e.guest_to_wasm(p) >>> 0;
    let seed = 0x9e3779b9;
    const rand = n => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) % n; };
    const live = new Map();
    let tag = 1;
    const span = (p, size) => [p - 4, p - 4 + ((size + 4 + 7) & ~7)];
    for (let op = 0; op < 12000; op++) {
      if (rand(100) < 52 || !live.size) {
        const r = rand(100), size = r < 60 ? 1 + rand(250) : r < 95 ? 257 + rand(6000) : 6000 + rand(60000);
        const p = e.guest_alloc(size) >>> 0;
        assert(p, `op ${op}: alloc(${size})`);
        const [lo, hi] = span(p, size);
        for (const [q, b] of live) {
          const [qlo, qhi] = span(q, b.size);
          if (lo < qhi && qlo < hi) assert.fail(`op ${op}: 0x${p.toString(16)} overlaps live 0x${q.toString(16)}`);
        }
        tag = tag % 250 + 1; bytes.fill(tag, wa(p), wa(p) + size); live.set(p, { size, tag });
      } else {
        const keys = [...live.keys()], p = keys[rand(keys.length)], b = live.get(p);
        for (let i = 0; i < b.size; i += 61) if (bytes[wa(p) + i] !== b.tag) assert.fail(`op ${op}: live block changed`);
        live.delete(p); e.guest_free(p);
      }
    }
    for (const [p, b] of live) for (let i = 0; i < b.size; i += 61) assert.strictEqual(bytes[wa(p) + i], b.tag, 'live block intact');
    const s = stats(e);
    assert(s.merges > 0, 'the random run exercised merges');
    assert.strictEqual(e.d3d_render_free_list_diagnostic(0), 0, 'list validates');
    console.log(`PASS R random: 12000 ops, ${s.merges} merges, ${s.misses} misses, no overlap or corruption`);
  }

  // --- D. Device: many draws, no leak, counter perf bound ---------------------
  const draw = count => {
    const vertices = new Uint8Array(count * 3 * 24), v = new DataView(vertices.buffer);
    for (let i = 0; i < count; i++) for (let j = 0; j < 3; j++) {
      const at = (i * 3 + j) * 24;
      [-1 + (j === 1 ? 2 : 0), 1 - (j === 2 ? 2 : 0), .5].forEach((x, k) => v.setFloat32(at + k * 4, x, true));
      vertices.set([i & 1 ? 0 : 255, i & 1 ? 255 : 0, 0, 255], at + 12);
      v.setFloat32(at + 16, .5, true); v.setFloat32(at + 20, .5, true);
    }
    return { primitive: 4, primitiveCount: count, stride: 24, vertices,
      attributes: [{ register: 0, usage: 0, usageIndex: 0, type: 2, offset: 0 },
        { register: 1, usage: 10, usageIndex: 0, type: 4, offset: 12 }, { register: 2, usage: 5, usageIndex: 0, type: 1, offset: 16 }],
      vertexShader: new Uint32Array([0xfffe0101, 1, 0xc00f0000, 0x90e40000, 1, 0xd00f0000, 0x90e40001, 1, 0xe00f0000, 0x90e40002, 0xffff]),
      pixelShader: new Uint32Array([0xffff0101, 66, 0xb00f0000, 5, 0x800f0000, 0xb0e40000, 0x90e40000, 0xffff]),
      state: { cull: 1 }, textures: [{ width: 16, height: 16, pixels: new Uint8Array(16 * 16 * 4).fill(200), sampler: { min: 1, mag: 1, mip: 0 } }] };
  };
  {
    const { e, memory } = await instance();
    // A guest-like heap: ~1000 free blocks of mixed sizes that cannot merge
    // (every other block stays live), like GTA III's main list.
    let seed = 7; const rand = n => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) % n; };
    const guest = [];
    for (let i = 0; i < 2000; i++) guest.push(e.guest_alloc([24, 40, 56, 120, 500, 2000, 9000][rand(7)]) >>> 0);
    for (let i = 0; i < guest.length; i += 2) e.guest_free(guest[i]);
    const d = new Device({ width: 8, height: 8, getExports: () => e, getMemory: () => memory.buffer }), base = d.bytes;
    assert.strictEqual(e.d3d_render_heap_miss_coalesce(), 0, 'the Device armed the instance');
    const s0 = stats(e), cursor0 = { heap: e.get_heap_ptr() >>> 0, sparse: e.get_heap_sparse_ptr() >>> 0 }, free0 = freeBlocks(e, memory).length;
    for (let i = 0; i < 240; i++) {
      assert.strictEqual(d.draw(draw(1 + (i * 37) % 300)), 1);
      assert.strictEqual(d.bytes, base, 'draw released everything it owned');
    }
    assert.deepStrictEqual(stats(e), s0, 'no guest-heap allocation, free, step or merge across 240 draws');
    assert.deepStrictEqual({ heap: e.get_heap_ptr() >>> 0, sparse: e.get_heap_sparse_ptr() >>> 0 }, cursor0, 'cursors flat');
    assert.strictEqual(freeBlocks(e, memory).length, free0, 'the guest free list is untouched');
    d.destroy();
    assert.strictEqual(e.d3d_render_free_list_diagnostic(0), 0, 'list validates after destroy');
    console.log('PASS D device: 240 draws over an armed fragmented guest heap, zero guest-heap work');
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
