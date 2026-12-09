'use strict';

// Cooperative thread retirement hands an exited thread's free lists to the
// surviving instance. The receiving list is ordinary allocator state and has
// no length limit: Morrowind's main heap holds ~152K free blocks when its
// title-music DirectShow threads exit, and the handoff used to refuse any list
// past 65536 nodes as if it were a cycle ("Invalid cooperative thread heap
// handoff" from _allocWorkerSlot, run 20261208-coop-heap-handoff).
//
// Real PE, real ThreadProc RET, production ThreadManager and allocator.
// Covers: a long RECEIVING list, a long INCOMING list, several exited threads
// retired in one slot scan, and that a real cycle / double adoption is still
// refused.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHostImports} = require('../lib/host-imports');
const {ThreadManager} = require('../lib/thread-manager');
const {makeFixture} = require('../tools/kernel32-native-fixture');

const LONG = 70000; // > the old 65536-node walk bound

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
  const start = e.guest_alloc(8) >>> 0;
  [0x31,0xc0,0xc2,4,0].forEach((v,i)=>e.guest_write8(start+i,v));
  const tm = new ThreadManager(module, memory, main, ()=>imports);
  tm._log = ()=>{};

  // Count a free list through its guest links (header +4 = next).
  const listLength = (x, head) => {
    let n = 0;
    for (let cur = head >>> 0; cur; cur = x.guest_read32(cur + 4) >>> 0)
      assert(++n <= 4 * LONG, 'free list is acyclic');
    return n;
  };
  // Allocate `count` small blocks and free every other one, so nothing
  // coalesces and each freed block is its own free-list node.
  const fragment = (x, count) => {
    const blocks = Array.from({length:2*count}, ()=>x.guest_alloc(16)>>>0);
    blocks.forEach(p=>assert(p));
    for (let i=0; i<blocks.length; i+=2) assert(x.guest_free(blocks[i]));
    return blocks;
  };
  const spawn = () => {
    const handle = tm.createThread(start, 0, 0x100000, 0);
    assert(handle);
    tm.spawnPending();
    return tm.threads.get(handle);
  };
  const runToExit = t => {
    for (let n=0; n<10 && t.state!=='exited'; n++) tm.runSlice(100);
    assert.equal(t.state, 'exited');
  };

  // Several threads exit before the next slot allocation; one of them brings
  // its own list longer than the old bound, and the receiving (main) list is
  // longer than it too. Spawn first: spawning allocates TLS metadata from
  // main, and $heap_alloc's own 65536-step miss walk cuts a longer list, so
  // main is fragmented only after the last main-side allocation.
  const threads = [spawn(), spawn(), spawn()];
  fragment(e, LONG);
  const kept = threads.map((t, i) => {
    const x = t.instance.exports;
    const blocks = fragment(x, i === 1 ? LONG : 100);
    const live = blocks[1];
    x.guest_write32(live, 0x51ED0000 + i);
    return {t, live};
  });
  threads.forEach(runToExit);
  const incoming = kept.reduce((n, k) => n + listLength(k.t.instance.exports,
    k.t.instance.exports.get_free_list()), 0);
  assert(incoming > 65536, `incoming free lists ${incoming} nodes`);
  const mainBefore = listLength(e, e.get_free_list());
  assert(mainBefore > 65536, `main free list ${mainBefore} nodes`);

  tm._allocWorkerSlot(); // retires all three exited slots in one scan
  for (const {t} of kept) assert(![...tm.threads.values()].includes(t), 'slot retired');
  const mainAfter = listLength(e, e.get_free_list());
  assert(mainAfter >= mainBefore + incoming,
    `adopted ${mainAfter - mainBefore} of ${incoming} incoming free nodes`);
  kept.forEach(({live}, i) =>
    assert.equal(e.guest_read32(live) >>> 0, 0x51ED0000 + i,
      'live blocks survive their thread'));

  // The receiver still allocates from the adopted list and a new thread runs.
  assert(e.guest_alloc(16));
  const after = spawn();
  runToExit(after);
  tm._allocWorkerSlot();

  // 3. The walk is still a validation, not a pass-through: a cyclic chain and
  //    a chain that is already on the receiving list are both refused, and a
  //    refusal leaves the receiving list untouched.
  const a = e.guest_alloc(16)>>>0, b = e.guest_alloc(16)>>>0;
  const ha = a - 4, hb = b - 4; // block headers: size, then next at the user pointer
  assert.equal(e.guest_read32(ha) & 7, 0, 'header size is 8-aligned');
  e.guest_write32(ha + 4, hb);
  e.guest_write32(hb + 4, ha);
  const headBefore = e.get_free_list() >>> 0;
  assert.equal(e.thread_adopt_heap_free(ha, 0), -1, 'cycle refused (incoming invalid)');
  assert.equal(e.get_free_list() >>> 0, headBefore, 'refusal changes nothing');
  assert.equal(e.thread_adopt_heap_free(headBefore, 0), -3,
    'double adoption refused');
  assert.equal(e.get_free_list() >>> 0, headBefore);

  console.log(JSON.stringify({passed:true, mainBefore, incoming, mainAfter,
    threadsRetiredInOneScan:threads.length, cycleRefused:true,
    doubleAdoptionRefused:true}));
})().catch(err=>{console.error(err); process.exitCode=1;});
