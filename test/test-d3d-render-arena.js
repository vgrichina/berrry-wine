#!/usr/bin/env node
'use strict';
// The software D3D renderer's own memory, the render arena
// (src/09ai1-d3d-render-arena.wat). Rendering allocates nothing from the
// guest heap; blocks are placed by lifetime, not size.
//
//   L  lifetimes: the draw-transient stack frees in any order and unwinds to
//      exactly where it started; the persistent pool is first fit, splits,
//      coalesces both ways and gives its top block back to the bump.
//   H  high water: the same draws repeated reuse the same addresses and the
//      transient peak stops moving after the first pass.
//   Z  zero guest-heap allocations: 240 Device draws (programmable and
//      fixed-function, keyed resident textures, unkeyed per-draw textures,
//      large streamed draws) leave the guest heap's allocation and free
//      counters exactly where they were; the arena is back at its mark.
//   F  frontend scope: shared native code called outside a draw scope (the
//      guest-side D3D9/GL frontends) still allocates from the guest heap,
//      inside a scope from the arena, and every block frees where it came from.
//   C  overflow chunks: resident textures past the pool's half of the slot go
//      to page-backed chunks from the sparse pool, still no guest heap; freed
//      chunk blocks are reused, chunks stay to the high-water mark and
//      retirement gives them back.
//   O  out of arena: a request that cannot be represented, a resident set
//      larger than the sparse pool and a draw whose transients cannot fit in
//      the slot each fail with 'render arena exhausted', count an event, and
//      leave the arena intact: the next draw renders the same pixels as a
//      fresh device.
//   S  slots: nothing is mapped until an instance first renders; instances
//      over one memory map disjoint slots from the sparse pool (as mapped
//      views the guest cannot VirtualFree); retirement
//      (d3d_render_retire_heap) unmaps the slot and its chunks.
const assert = require('assert');
const { compileSrcWasm } = require('./compile-src');
const sigs = require('../lib/host-import-sigs.generated.json').sigs;
const regions = require('../lib/region-map.generated');
const MB = 1 << 20;
const { Device } = require('../lib/d3d9-software-backend');
const fixtures = require('./fixtures/d3d9-lighting-cases');

const imageBase = 0x400000;
let compiled;
async function instance(memory) {
  compiled ||= await WebAssembly.compile(compileSrcWasm());
  memory ||= new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const host = { memory };
  for (const [name, signature] of Object.entries(sigs))
    host[name] = signature.results?.length ? () => 0 : () => {};
  const e = (await WebAssembly.instantiate(compiled, { host })).exports;
  e.init_thread(0, imageBase, 0, 0, 0, 0, 0);
  e.heap_init(regions.BASE.GUEST_HEAP_BASE - regions.GUEST_BASE + imageBase);
  return { e, memory };
}
const st = (e, i) => e.d3d_render_arena_stat(i) >>> 0;
// The slot is mapped lazily from the sparse pool; "in the arena" = in the
// current instance's slot (set by the block below that creates one).
let current;
const inArena = p => p >= st(current, 15) && p < st(current, 16);
const pool = { base: regions.BASE.VIRTUAL_BACKING_BASE, size: regions.SIZE.VIRTUAL_BACKING_BASE };
const inPool = p => p >= pool.base && p < pool.base + pool.size;
const heap = e => ({ allocs: Number(e.heap_stat(0)), frees: Number(e.heap_stat(1)) });

function triangles(count, { shader = true, texture = 'plain', key = 't0' } = {}) {
  const vertices = new Uint8Array(count * 3 * 24), v = new DataView(vertices.buffer);
  for (let i = 0; i < count; i++) for (let j = 0; j < 3; j++) {
    const at = (i * 3 + j) * 24;
    [-1 + (j === 1 ? 2 : 0), 1 - (j === 2 ? 2 : 0), .5].forEach((x, k) => v.setFloat32(at + k * 4, x, true));
    vertices.set([i & 1 ? 0 : 255, i & 1 ? 255 : 0, 0, 255], at + 12);
    v.setFloat32(at + 16, .5, true); v.setFloat32(at + 20, .5, true);
  }
  const level = texture === 'keyed' ? { width: 16, height: 16, key, pixels: new Uint8Array(16 * 16 * 4).fill(200) }
    : { width: 16, height: 16, pixels: new Uint8Array(16 * 16 * 4).fill(120) };
  const draw = { primitive: 4, primitiveCount: count, stride: 24, vertices,
    attributes: [{ register: 0, usage: 0, usageIndex: 0, type: 2, offset: 0 },
      { register: 1, usage: 10, usageIndex: 0, type: 4, offset: 12 }, { register: 2, usage: 5, usageIndex: 0, type: 1, offset: 16 }],
    state: { cull: 1 }, textures: [{ ...level, levels: undefined, sampler: { min: 1, mag: 1, mip: 0 } }] };
  if (texture === 'keyed') draw.textures = [{ width: 16, height: 16, levels: [level], sampler: { min: 1, mag: 1, mip: 0 } }];
  if (shader) {
    draw.vertexShader = new Uint32Array([0xfffe0101, 1, 0xc00f0000, 0x90e40000, 1, 0xd00f0000, 0x90e40001, 1, 0xe00f0000, 0x90e40002, 0xffff]);
    draw.pixelShader = new Uint32Array([0xffff0101, 66, 0xb00f0000, 5, 0x800f0000, 0xb0e40000, 0x90e40000, 0xffff]);
  } else return fixtures.draw();
  return draw;
}

(async () => {
  // --- L. lifetimes --------------------------------------------------------
  {
    const { e } = await instance(); current = e;
    assert.strictEqual(st(e, 0), 0, 'no slot until the first render allocation');
    assert.strictEqual(e.d3d_render_arena_scope_begin(), 1);
    const slot = st(e, 11), mark = st(e, 1);
    assert(slot >= 31 << 20, `slot holds a 2950-triangle draw's 22MB of batches (${slot})`);
    const a = e.d3d_render_arena_alloc(1000, 0) >>> 0, b = e.d3d_render_arena_alloc(70000, 0) >>> 0, c = e.d3d_render_arena_alloc(24, 0) >>> 0;
    assert([a, b, c].every(inArena), 'transients are arena addresses');
    assert([a, b, c].every(p => p % 16 === 0), '16-aligned payloads');
    assert(b < a && c < b, 'the transient stack grows down');
    e.d3d_render_arena_free(b);                     // a hole: nothing pops yet
    assert.strictEqual(st(e, 1), mark + 1024 + 70016 + 48);
    e.d3d_render_arena_free(c);                     // pops c and the hole b
    assert.strictEqual(st(e, 1), mark + 1024);
    e.d3d_render_arena_free(a);
    assert.strictEqual(st(e, 1), mark, 'the stack unwinds to its mark');
    assert.strictEqual(e.d3d_render_arena_scope_end(), 0, 'a clean scope leaves nothing');
    // Persistent pool.
    const base = st(e, 3);
    const p = [100, 5000, 100, 9000, 100].map(n => e.d3d_render_arena_alloc(n, 1) >>> 0);
    assert(p.every(inArena) && p[1] > p[0] && p[4] > p[3], 'the pool grows up');
    e.d3d_render_arena_free(p[1]); e.d3d_render_arena_free(p[3]);
    assert.strictEqual(e.d3d_render_arena_alloc(4000, 1) >>> 0, p[1], 'first fit takes the lower hole');
    const tail = e.d3d_render_arena_alloc(900, 1) >>> 0;
    assert.strictEqual(tail, p[1] + 4016, 'the split tail stays free and serves the next fit');
    e.d3d_render_arena_free(p[2]);                  // merges with nothing live
    e.d3d_render_arena_free(tail); e.d3d_render_arena_free(p[1]);   // merge forward and back
    assert.strictEqual(e.d3d_render_arena_alloc(5000 + 16 + 100, 1) >>> 0, p[1], 'coalesced holes serve one larger block');
    for (const q of [p[0], p[1], p[4]]) e.d3d_render_arena_free(q);
    assert.strictEqual(st(e, 3), base, 'freeing the top block lowers the bump back to empty');
    assert.strictEqual(st(e, 5), 0, 'no persistent bytes live');
    console.log('PASS L lifetimes: LIFO-with-holes transients, first-fit coalescing pool');
  }

  // --- H/Z. Device draws: high water, zero guest-heap allocations ----------
  {
    const { e, memory } = await instance(); current = e;
    const d = new Device({ width: 8, height: 8, getExports: () => e, getMemory: () => memory.buffer });
    const base = d.bytes, h0 = heap(e), contexts = new Set();
    const kinds = i => [
      triangles(1 + (i * 37) % 200, { shader: true }),
      triangles(1 + (i * 11) % 60, { shader: false }),
      triangles(1 + (i * 7) % 100, { shader: true, texture: 'keyed', key: `k${i % 5}` }),
      triangles(300 + (i % 3) * 100, { shader: true }),                  // > 256: batched
    ][i % 4];
    let peak, mark;
    for (let i = 0; i < 240; i++) {
      if (i === 40) { peak = st(e, 2); mark = st(e, 1); }
      assert.strictEqual(d.draw(kinds(i)), 1);
      assert.strictEqual(d.bytes - base, [...d.residentTextures.values()].reduce((n, b) => n + b.bytes, 0), 'draw released everything it owned');
      assert.strictEqual(st(e, 12), 0, 'no scope left open');
    }
    const h1 = heap(e);
    assert.deepStrictEqual(h1, h0, `zero guest-heap allocations or frees across 240 draws (${JSON.stringify(h0)} -> ${JSON.stringify(h1)})`);
    assert.strictEqual(st(e, 8), 0, 'no scope ended with leaked transients');
    assert.strictEqual(st(e, 1), mark, 'transient stack back at its mark');
    assert.strictEqual(st(e, 2), peak, `transient high water flat after warm-up (${peak})`);
    assert(st(e, 9) > 240 * 5, 'draws allocate from the transient stack');
    assert(st(e, 5) > 0, 'resident textures and the fixed cache live in the pool');
    // Same draw twice: same context address (the high-water bytes reused).
    for (let i = 0; i < 2; i++) {
      const before = st(e, 1); const ptr = e.d3d_render_arena_scope_begin() && e.d3d_render_arena_alloc(64, 0);
      contexts.add(ptr >>> 0); e.d3d_render_arena_free(ptr); e.d3d_render_arena_scope_end();
      assert.strictEqual(st(e, 1), before);
    }
    assert.strictEqual(contexts.size, 1, 'a repeated draw reuses the same transient addresses');
    d.destroy();
    assert.strictEqual(st(e, 5), 0, 'destroy returns every persistent block (textures, fixed cache)');
    assert.strictEqual(st(e, 3), 0, 'and the pool bump to the slot base');
    assert.deepStrictEqual(heap(e), h0, 'device construction and destroy touch no guest heap either');
    console.log(`PASS H/Z 240 draws: 0 guest-heap allocs, ${st(e, 9)} arena transients, transient peak ${peak} B flat`);
  }

  // --- F. frontend scope ---------------------------------------------------
  {
    const { e, memory } = await instance(); current = e;
    const words = new Uint32Array([0xfffe0101, 1, 0xc00f0000, 0x90e40000, 0xffff]);
    const g = e.guest_alloc(words.byteLength) >>> 0, wa = e.guest_to_wasm(g) >>> 0;
    new Uint32Array(memory.buffer, wa, words.length).set(words);
    let h0 = heap(e);
    const outside = e.d3d_shader_ir_compile(wa, words.length) >>> 0;
    assert(outside && !inArena(outside), 'outside a scope: guest heap (frontend lifetime)');
    assert(heap(e).allocs > h0.allocs);
    e.d3d_shader_ir_free(outside);
    assert.strictEqual(e.d3d_render_arena_scope_begin(), 1);
    h0 = heap(e);
    const inside = e.d3d_shader_ir_compile(wa, words.length) >>> 0;
    assert(inArena(inside), 'inside a scope: the arena');
    e.d3d_shader_ir_free(inside);
    assert.deepStrictEqual(heap(e), h0, 'a scoped compile touches no guest heap');
    assert.strictEqual(e.d3d_render_arena_scope_end(), 0);
    console.log('PASS F shared native code: guest heap outside a draw scope, arena inside');
  }

  const big = (i, side = 2048) => { const t = triangles(1, { texture: 'keyed', key: `big${i}` }); t.textures[0].levels[0] = { width: side, height: side, key: `big${i}`, pixels: new Uint8Array(side * side * 4).fill(i) }; t.textures[0].width = t.textures[0].height = side; return t; };

  // --- C. overflow chunks ----------------------------------------------------
  {
    const { e, memory } = await instance(); current = e;
    const d = new Device({ width: 8, height: 8, maxBytes: 1 << 30, getExports: () => e, getMemory: () => memory.buffer });
    const h0 = heap(e), slot = st(e, 11);
    for (let i = 0; i < 6; i++) d.draw(big(i, 1024));               // 6 x 4MB resident
    const blocks = [...d.residentTextures.values()];
    assert(st(e, 13) > 0, 'textures past the pool half took overflow chunks');
    assert(st(e, 3) <= slot / 2, 'the pool bump stays in its half of the slot');
    assert(blocks.some(b => !inArena(b.wa)) && blocks.some(b => inArena(b.wa)), 'residents in the slot and in chunks');
    assert(blocks.every(b => inPool(b.wa)), 'slot and chunks are sparse-pool pages');
    assert.deepStrictEqual(heap(e), h0, 'overflow touches no guest heap');
    const chunks = st(e, 13), chunkBytes = st(e, 14);
    d.releaseTextures([...d.residentTextures.keys()]);
    for (let i = 0; i < 6; i++) d.draw(big(i + 10, 1024));          // the same set again
    assert.strictEqual(st(e, 13), chunks, 'freed chunk space is reused, no new chunk');
    assert.strictEqual(st(e, 14), chunkBytes);
    d.destroy();
    assert.strictEqual(st(e, 5), 0, 'destroy frees every persistent block');
    assert.strictEqual(st(e, 13), chunks, 'chunks stay at the high-water mark until retirement');
    e.d3d_render_retire_heap();
    assert.strictEqual(st(e, 13), 0, 'retirement returns the chunks');
    assert.deepStrictEqual(heap(e), h0);
    console.log(`PASS C overflow: ${chunks} chunks (${chunkBytes} B) past the slot, reused, released on retire, 0 guest-heap allocs`);
  }

  // --- O. out of arena -----------------------------------------------------
  {
    const { e, memory } = await instance(); current = e;
    const d = new Device({ width: 8, height: 8, maxBytes: 1 << 30, getExports: () => e, getMemory: () => memory.buffer });
    const reference = (() => { d.draw(triangles(3)); return d.readPixels(); })();
    assert.strictEqual(e.d3d_render_arena_alloc(0x7FFFFFF0, 1) >>> 0, 0, 'an unrepresentable request fails');
    assert.strictEqual(st(e, 7), 1, 'and counts an out-of-arena event');
    // Resident 2048x2048 levels (16MB each) until the sparse pool has no room.
    let i = 0, error;
    try { for (; i < 24; i++) d.draw(big(i)); } catch (caught) { error = caught; }
    assert(error && /render arena exhausted/.test(error.message), `resident overflow fails loudly (${error && error.message})`);
    assert(i >= 4 && i < 24, `many levels fit first, in chunks (${i})`);
    assert.strictEqual(st(e, 12), 0, 'the failed draw closed its scope');
    assert.strictEqual(st(e, 8), 0, 'and left no transients');
    // A draw whose unkeyed per-draw texture (16MB) cannot fit beside the
    // transients already held: an outer scope leaves it 8MB. Transients live
    // only in the slot, never in a chunk, so this is a loud failure too.
    assert.strictEqual(e.d3d_render_arena_scope_begin(), 1);
    const filler = e.d3d_render_arena_alloc(st(e, 6) - (8 << 20), 0) >>> 0;
    assert(filler, 'the filler fits');
    const transient = triangles(1); transient.textures[0] = { width: 2048, height: 2048, pixels: new Uint8Array(2048 * 2048 * 4), sampler: { min: 1, mag: 1, mip: 0 } };
    assert.throws(() => d.draw(transient), /render arena exhausted/);
    assert.strictEqual(st(e, 12), 1, 'the failed draw closed its own scope, not ours');
    e.d3d_render_arena_free(filler); e.d3d_render_arena_scope_end();
    assert.strictEqual(st(e, 12), 0); assert.strictEqual(st(e, 8), 0);
    // Release the residents: the next draw renders exactly what a fresh device does.
    d.releaseTextures([...d.residentTextures.keys()]);
    d.clear([0, 0, 0, 1], 3);
    d.draw(triangles(3));
    assert.deepStrictEqual(d.readPixels(), reference, 'the arena is intact after exhaustion');
    d.destroy();
    assert.strictEqual(st(e, 5), 0);
    console.log(`PASS O out of arena: ${st(e, 7)} events, every one a loud failure, arena intact`);
  }

  // --- S. slots ------------------------------------------------------------
  {
    const { e: a, memory } = await instance(); current = a;
    const { e: b } = await instance(memory);
    const { e: c } = await instance(memory);
    const views = () => new DataView(memory.buffer).getUint32(regions.BASE.MAPPED_VIEW_TABLE, true);
    const v0 = views();
    assert.strictEqual(st(a, 0), 0, 'no slot until the first render allocation');
    for (const x of [a, b, c]) assert.strictEqual(x.d3d_render_arena_scope_begin(), 1);
    assert.strictEqual(views(), v0 + 3, 'each slot is a registered mapped view');
    const span = x => [st(x, 15), st(x, 16)];
    const spans = [a, b, c].map(span);
    assert(spans.every(([lo]) => inPool(lo)), 'slots come from the sparse pool');
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++)
      assert(spans[i][1] <= spans[j][0] || spans[j][1] <= spans[i][0], 'instances map disjoint slots');
    const pa = a.d3d_render_arena_alloc(64, 0) >>> 0;
    assert(pa >= spans[0][0] && pa < spans[0][1]);
    a.d3d_render_arena_free(pa); a.d3d_render_arena_scope_end();
    a.d3d_render_retire_heap();
    assert.strictEqual(st(a, 0), 0, 'retirement unmaps the slot');
    assert.strictEqual(views(), v0 + 2, 'and unregisters its view');
    for (const x of [b, c]) { x.d3d_render_arena_scope_end(); x.d3d_render_retire_heap(); }
    assert.strictEqual(views(), v0);
    console.log('PASS S slots: lazy per-instance slots from the sparse pool, disjoint, unmapped on retire');
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
