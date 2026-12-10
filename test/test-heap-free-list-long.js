'use strict';

// A heap free list longer than 65536 nodes is ordinary allocator state
// (Morrowind's main list holds 150-170K blocks), not a broken list. Three
// places used to treat it as one:
//
//   A. d3d_render_coalesce_heap, run by the software D3D9 backend (then on
//      every draw, now checkFreeList after a failed allocation),
//      refused the list as "invalid native free list": Morrowind without GL
//      died at batch 234411 on it.
//   B. d3d_render_adopt_free_list (render-worker heap handoff) refused it.
//   C. $heap_alloc's first-fit walk cut the list at step 65536, leaking every
//      block past the cut and bump-allocating instead of returning the fit.
//
// All three now validate with $heap_chain_tail / Brent cycle detection.
// Real PE, production allocator, ThreadManager and software Device. Each part
// reports separately, so a pre-fix image shows all three failures.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHostImports} = require('../lib/host-imports');
const {ThreadManager} = require('../lib/thread-manager');
const {makeFixture} = require('../tools/kernel32-native-fixture');
const {Device} = require('../lib/d3d9-software-backend');

const LONG = 70000; // > the old 65536 bound
const SMALL = 264;  // need 272: above the 256-byte bin ceiling, stays on the list

(async () => {
  const module = await WebAssembly.compile(fs.readFileSync(process.argv[2] ||
    path.join(__dirname, '../build/wine-assembly.wasm')));
  const memory = new WebAssembly.Memory({initial:8192, maximum:8192, shared:true});
  const ctx = {getMemory:()=>memory.buffer,
    resourceJson:{menus:{},dialogs:{},strings:{},bitmaps:{}}, onExit(){}};
  const imports = createHostImports(ctx);
  imports.host.memory = memory;
  const main = await WebAssembly.instantiate(module, imports), e = main.exports;
  ctx.exports = e;
  const pe = makeFixture();
  new Uint8Array(memory.buffer, e.get_staging(), pe.length).set(pe);
  assert(checkLoadPeEntry(e.load_pe(pe.length)));
  const tm = new ThreadManager(module, memory, main, ()=>imports);
  tm._log = ()=>{};

  // Walk a free list through its guest links: [size][next] headers.
  const nodes = (x, head) => {
    const out = [];
    for (let cur = head >>> 0; cur; cur = x.guest_read32(cur + 4) >>> 0) {
      out.push({hdr: cur, size: x.guest_read32(cur) >>> 0});
      assert(out.length <= 8 * LONG, 'free list is acyclic');
    }
    return out;
  };
  const stat = i => Number(e.heap_stat(i));
  let failed = 0;
  const part = (name, fn) => {
    try { console.log(`PASS ${name}: ${fn()}`); }
    catch (err) { failed++; console.log(`FAIL ${name}: ${err.stack || err}`); }
  };

  // A thread instance supplies the render-heap handoff's incoming list.
  // Spawn it first: spawning allocates TLS metadata from main.
  const start = e.guest_alloc(8) >>> 0;
  [0x31,0xc0,0xc2,4,0].forEach((v,i)=>e.guest_write8(start+i,v));
  const handle = tm.createThread(start, 0, 0x100000, 0);
  assert(handle);
  tm.spawnPending();
  const x = tm.threads.get(handle).instance.exports;

  // Main's long list, built by frees only (a free never walks the list).
  // Five distinct "deep" blocks are freed first, so they end up behind LONG
  // small blocks; each has a live guard after it and the small blocks
  // alternate live/free, so nothing coalesces.
  const deepSizes = [400, 500, 600, 700, 800];
  const deep = deepSizes.map(s => { const p = e.guest_alloc(s) >>> 0; assert(p); assert(e.guest_alloc(16)); return p; });
  const small = Array.from({length: 2 * LONG}, () => e.guest_alloc(SMALL) >>> 0);
  small.forEach(p => assert(p));
  deep.forEach(p => assert(e.guest_free(p)));
  for (let i = 0; i < small.length; i += 2) assert(e.guest_free(small[i]));
  assert(nodes(e, e.get_free_list()).length > 65536);

  // --- A. software D3D9 checkFreeList (d3d_render_coalesce_heap) ------------
  part('A software checkFreeList/coalesce', () => {
    const device = Object.create(Device.prototype);
    device.options = {getExports: () => e};
    const len = nodes(e, e.get_free_list()).length;
    try { device.checkFreeList(); }
    catch (err) { assert.doesNotMatch(String(err?.message || err), /invalid native free list/); }
    assert.equal(device.nativeFreeListFailure, undefined, 'no free-list failure recorded');
    const joined = e.d3d_render_coalesce_heap();
    assert(joined >= 0, `coalesce accepts a ${len}-node list (got ${joined})`);
    assert.equal(e.d3d_render_free_list_diagnostic(0), 0, 'diagnostic: valid');
    const validated = e.d3d_render_free_list_diagnostic(10);
    const sorted = nodes(e, e.get_free_list());
    assert.equal(validated, sorted.length, 'diagnostic validates every node');
    for (let i = 1; i < sorted.length; i++) assert(sorted[i - 1].size <= sorted[i].size, 'sorted by size');
    return `${len}-node list accepted by checkFreeList and coalesce, diagnostic validated ${validated}`;
  });

  // --- C. $heap_alloc first fit past node 65536 -----------------------------
  part('C $heap_alloc first fit', () => {
    let list = nodes(e, e.get_free_list());
    const deepAt = deep.map(p => list.findIndex(n => n.hdr === p - 4));
    assert(deepAt.every(i => i > 65536), `deep blocks sit past node 65536: ${deepAt}`);
    const smallBefore = list.filter(n => n.size === 272).length;
    // Reference: what an uncapped first fit returns, in list order.
    const firstFit = (lst, size) => {
      const need = Math.max(16, (size + 4 + 7) & ~7);
      return lst.find(n => n.size >= need);
    };
    const cuts0 = stat(6), misses0 = stat(3), skips0 = stat(5);
    const fits = [];
    for (const req of [650, 450, 550]) {
      list = nodes(e, e.get_free_list());
      const want = firstFit(list, req);
      assert(want, `a block on the list fits ${req}`);
      const got = e.guest_alloc(req) >>> 0;
      assert(got > want.hdr && got < want.hdr + want.size,
        `request ${req} served from the first fit at node ${list.indexOf(want)} ` +
        `(0x${want.hdr.toString(16)}+${want.size}), got 0x${got.toString(16)}`);
      fits.push(list.indexOf(want));
    }
    const after = nodes(e, e.get_free_list());
    const smallLeft = after.filter(n => n.size === 272).length;
    assert.equal(smallLeft, smallBefore, `all ${smallBefore} small blocks still on the list (no cut, no leak)`);
    assert.equal(stat(6), cuts0, 'no cycle cut on an acyclic list');
    assert.equal(stat(3), misses0, 'the three fits are not misses');
    return `fits at nodes ${fits.join(',')} of ${list.length}+, ${smallLeft} small blocks kept, cycleCuts=${stat(6) - cuts0}`;
  });

  // --- M. the miss summary stays exact on a long list ----------------------
  part('M miss summary', () => {
    const misses0 = stat(3), skips0 = stat(5);
    const after = nodes(e, e.get_free_list());
    // The miss summary stays exact on a long list: a request above every
    // block walks once, then the same request is a certain miss and skipped.
    const biggest = after.reduce((m, n) => Math.max(m, n.size), 0);
    assert(biggest + 8 < 0x7F000, `largest free block ${biggest} keeps the request off the large-block path`);
    const bump1 = e.guest_alloc(biggest) >>> 0; // need = biggest+8: walks the whole list
    const bump2 = e.guest_alloc(biggest) >>> 0; // summary: certain miss
    assert(bump1 && bump2);
    assert(!after.some(n => bump1 > n.hdr && bump1 < n.hdr + n.size), 'a miss bump-allocates');
    assert.equal(stat(3) - misses0, 2, 'two misses');
    assert.equal(stat(5) - skips0, 1, 'the second miss is skipped by the summary');
    assert.equal(nodes(e, e.get_free_list()).length, after.length, 'misses change no list');
    // A block freed onto the long list is admitted by the summary and found.
    assert(e.guest_free(bump1));
    assert.equal(e.guest_alloc(biggest) >>> 0, bump1, 'freed block is found again');
    return `${after.length}-node list: one walked miss, one skipped, freed block found again`;
  });

  // --- B. render-heap adoption (d3d_render_adopt_free_list) -----------------
  part('B render adopt', () => {
    const xs = Array.from({length: 2 * LONG}, () => x.guest_alloc(16) >>> 0);
    xs.forEach(p => assert(p));
    for (let i = 0; i < xs.length; i += 2) assert(x.guest_free(xs[i]));
    const incoming = x.d3d_render_retire_heap() >>> 0;
    const incomingLen = nodes(x, incoming).length;
    assert(incomingLen > 65536, `incoming ${incomingLen} nodes`);
    const receiving = nodes(e, e.get_free_list()).length;
    // A pre-fix image's C walk has already cut main's list at 65536 steps.
    assert(receiving > 60000, `receiving ${receiving} nodes`);
    const adopted = e.d3d_render_adopt_free_list(incoming);
    assert.equal(adopted, incomingLen, 'adopt returns the incoming node count');
    assert.equal(nodes(e, e.get_free_list()).length, receiving + incomingLen, 'both chains kept');
    // Real loops are still refused, and a refusal changes nothing.
    const a = x.guest_alloc(16) >>> 0, b = x.guest_alloc(16) >>> 0;
    assert(a && b);
    e.guest_write32(a, b - 4); e.guest_write32(b, a - 4);
    const head = e.get_free_list() >>> 0;
    assert.equal(e.d3d_render_adopt_free_list(a - 4), -1, 'cycle refused');
    assert.equal(e.d3d_render_adopt_free_list(head), -1, 'double adoption refused');
    assert.equal(e.get_free_list() >>> 0, head, 'refusal changes nothing');
    return `${incomingLen} incoming onto ${receiving}; cycle and double adoption refused`;
  });

  if (failed) { console.log(`${failed} part(s) failed`); process.exitCode = 1; }
  else console.log('PASS heap free lists past 65536 nodes: software checkFreeList, render adopt, first fit');
})().catch(err=>{console.error(err); process.exitCode=1;});
