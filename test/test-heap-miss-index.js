'use strict';
// $heap_alloc's miss summary (src/10-helpers.wat, $heap_fl_*): the largest
// block sizes on $free_list, which let a certain miss skip the first-fit walk.
// It may only ever skip a walk that would have found nothing, so every
// address must be the walk's. One module, two process images (each its own
// memory, main instance plus a peer that frees into it, like a guest thread):
// image A runs as shipped, image B with heap_fl_skip_set(0), which keeps the
// summary but always walks -- the allocator before the summary existed. The
// same deterministic op stream goes to both and every returned address, every
// final list head and every list census must agree.
//
// Covered: small (binned) and medium/large (listed) alloc/free, HeapReAlloc
// growth and shrink-in-place ($heap_realloc / $heap_shrink, exported here by
// a compile-time transform), frees from a peer instance, bins flushes
// (get_free_list), HeapCompact coalescing, and bursts of requests larger than
// anything free -- the miss path the summary exists for, which must skip.

const assert = require('assert');
const { compileSrcWasm } = require('./compile-src');
const sigs = require('../lib/host-import-sigs.generated.json').sigs;
const regions = require('../lib/region-map.generated');

const TEST_EXPORTS = `
  (func (export "test_heap_realloc") (param $p i32) (param $n i32) (param $f i32) (result i32)
    (call $heap_realloc (local.get $p) (local.get $n) (local.get $f)))
  (func (export "test_heap_shrink") (param $p i32) (param $n i32) (result i32)
    (call $heap_shrink (local.get $p) (local.get $n)))
  (func (export "test_heap_compact") (result i32)
    (call $heap_compact_free_list))
`;

(async () => {
  // 13-exports.wat is a self-balanced fragment: module fields append at its end.
  const wasm = compileSrcWasm((file, src) => (file === '13-exports.wat' ? src + TEST_EXPORTS : undefined));
  const module = await WebAssembly.compile(wasm);
  const imageBase = 0x400000;

  async function image(skip) {
    const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
    const host = { memory };
    for (const [name, signature] of Object.entries(sigs))
      host[name] = signature.results?.length ? () => 0 : () => {};
    const main = (await WebAssembly.instantiate(module, { host })).exports;
    const peer = (await WebAssembly.instantiate(module, { host })).exports;
    main.init_thread(0, imageBase, 0, 0, 0, 0, 0);
    main.heap_init(regions.BASE.GUEST_HEAP_BASE - regions.GUEST_BASE + imageBase);
    peer.init_thread(1, imageBase, 0, 0, 0, 0, 0);
    main.heap_fl_skip_set(skip ? 1 : 0);
    peer.heap_fl_skip_set(skip ? 1 : 0);
    const bytes = new Uint8Array(memory.buffer);
    return { main, peer, bytes, wa: p => main.guest_to_wasm(p) >>> 0 };
  }
  const A = await image(true), B = await image(false);
  const stat = (img, i) => Number(img.main.heap_stat(i));

  // Deterministic xorshift, so a failure names a reproducible op index.
  let seed = 0x6d2b79f5;
  const rand = n => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) % n; };
  const size = () => {
    const r = rand(100);
    if (r < 45) return 1 + rand(250);          // binned
    if (r < 85) return 257 + rand(4000);       // listed, the bulk of the list
    if (r < 97) return 4096 + rand(60000);     // listed, large
    return 70000 + rand(300000);                // above everything free: misses
  };

  const live = [];       // [{ p, size, tag }], same p in A and B
  let tagNext = 1;
  const same = (op, what, a, b) => {
    if ((a >>> 0) !== (b >>> 0))
      assert.fail(`op ${op}: ${what}: shipped 0x${(a >>> 0).toString(16)} != walk-always 0x${(b >>> 0).toString(16)}`);
  };
  const fill = (p, n) => {
    const tag = tagNext = (tagNext % 250) + 1;
    A.bytes.fill(tag, A.wa(p), A.wa(p) + n);
    B.bytes.fill(tag, B.wa(p), B.wa(p) + n);
    return tag;
  };
  const check = (e, op) => {
    for (const img of [A, B]) {
      const w = img.wa(e.p);
      for (let i = 0; i < e.size; i++)
        if (img.bytes[w + i] !== e.tag)
          assert.fail(`op ${op}: live block 0x${e.p.toString(16)}+${i} changed`);
    }
  };

  const OPS = 30000;
  for (let op = 0; op < OPS; op++) {
    const r = rand(1000);
    if (r < 470 || live.length === 0) {
      const n = size();
      const pa = A.main.guest_alloc(n), pb = B.main.guest_alloc(n);
      same(op, `alloc(${n})`, pa, pb);
      if (pa) live.push({ p: pa >>> 0, size: n, tag: fill(pa >>> 0, n) });
    } else if (r < 900) {
      const e = live.splice(rand(live.length), 1)[0];
      check(e, op);
      const byPeer = rand(5) === 0;
      same(op, 'free', (byPeer ? A.peer : A.main).guest_free(e.p), (byPeer ? B.peer : B.main).guest_free(e.p));
    } else if (r < 960) {
      // HeapReAlloc: grow (may move, frees the old block) or same-size.
      const i = rand(live.length), e = live[i];
      check(e, op);
      const n = rand(4) === 0 ? e.size : e.size + 1 + rand(20000);
      const pa = A.main.test_heap_realloc(e.p, n, 0), pb = B.main.test_heap_realloc(e.p, n, 0);
      same(op, `realloc(0x${e.p.toString(16)}, ${n})`, pa, pb);
      if (pa) {
        const keep = Math.min(e.size, n);
        live[i] = { p: pa >>> 0, size: keep, tag: e.tag };
        check(live[i], op);
      }
    } else if (r < 985) {
      // Shrink in place: the tail goes to the free list.
      const i = rand(live.length), e = live[i];
      const n = Math.max(1, e.size >> 1 + rand(2));
      same(op, 'shrink', A.main.test_heap_shrink(e.p, n), B.main.test_heap_shrink(e.p, n));
      live[i] = { p: e.p, size: n, tag: e.tag };
      check(live[i], op);
    } else if (r < 995) {
      same(op, 'get_free_list', A.main.get_free_list(), B.main.get_free_list());
    } else {
      same(op, 'compact', A.main.test_heap_compact(), B.main.test_heap_compact());
    }
    if (op % 2000 === 1999) for (const e of live) check(e, op);
  }

  // A burst on the miss path: a list of ~2K medium blocks, then requests
  // bigger than all of them. The first walks; the rest must skip.
  const keep = [];
  for (let i = 0; i < 4000; i++) {
    const n = 300 + (i % 37) * 50;
    const pa = A.main.guest_alloc(n), pb = B.main.guest_alloc(n);
    same(`burst ${i}`, 'fill alloc', pa, pb);
    keep.push(pa >>> 0);
  }
  for (let i = 0; i < keep.length; i += 2) {
    A.main.guest_free(keep[i]); B.main.guest_free(keep[i]);
  }
  const misses0 = stat(A, 3), skips0 = stat(A, 5), missSteps0 = stat(A, 4), walkSteps0 = stat(B, 4);
  for (let i = 0; i < 200; i++) {
    const n = 100000 + i * 64;
    same(`burst ${i}`, `big alloc(${n})`, A.main.guest_alloc(n), B.main.guest_alloc(n));
  }
  // Some of the 200 still fit a large block left over from the random phase.
  const burstMisses = stat(A, 3) - misses0, burstSkips = stat(A, 5) - skips0;
  const burstSteps = stat(A, 4) - missSteps0, walkSteps = stat(B, 4) - walkSteps0;
  assert(burstMisses >= 150, `the burst is mostly misses (${burstMisses}/200)`);
  assert(burstMisses - burstSkips <= 1, `all but the first burst miss skip the walk (${burstSkips}/${burstMisses})`);
  assert(walkSteps >= burstMisses * 2000, `walk-always image walks the 2K+-block list each miss (${walkSteps})`);
  assert(burstSteps <= walkSteps / burstMisses + 16, `shipped image walks it once (${burstSteps} steps)`);

  // Same final allocator state, bins flushed into the list on both sides.
  same('end', 'free_list', A.main.get_free_list(), B.main.get_free_list());
  for (let b = 4; b <= 32; b++)
    same('end', `census(${b})`, A.main.heap_free_census(b), B.main.heap_free_census(b));
  for (const i of [0, 1, 3]) assert.strictEqual(stat(A, i), stat(B, i), `heap_stat(${i}) agrees`);
  assert.strictEqual(stat(B, 5), 0, 'walk-always image never skips');
  const totalSkips = stat(A, 5), misses = stat(A, 3);
  assert(totalSkips > misses / 4, `random stream skips a real share of its misses (${totalSkips}/${misses})`);
  console.log(`PASS  heap miss index: ${OPS} random ops + 200-miss burst, addresses identical to the walk; ` +
    `${totalSkips}/${misses} misses skipped, miss steps ${stat(A, 4)} vs ${stat(B, 4)} walking`);
})().catch(err => { console.error(err); process.exit(1); });
