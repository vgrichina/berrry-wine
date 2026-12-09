'use strict';

// Real PE + real ThreadProc RET, production ThreadManager and allocator. No
// game assets or retained-run dependencies. An optional module path supports
// checking the same contract against a historical module.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHostImports} = require('../lib/host-imports');
const {ThreadManager} = require('../lib/thread-manager');
const {makeFixture} = require('../tools/kernel32-native-fixture');
const regions = require('../lib/region-map.generated');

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
  const tlsAddresses = new Set();
  const mainTls = e.get_tls_slots() >>> 0;
  assert(mainTls);
  e.guest_write32(mainTls, 0x76543210);
  let completed = 0;
  try {
    // The historical leak fails on iteration 348, although every stack and
    // tid is reused. Passing substantially beyond it tests bounded reuse.
    for (let i=0; i<420; i++) {
      const handle = tm.createThread(start, 0, 0x100000, 0);
      assert(handle);
      tm.spawnPending();
      const t = tm.threads.get(handle), x = t.instance.exports;
      assert.equal(t.tid, 1);
      assert(x.get_tls_slots());
      assert.equal(x.guest_read32(x.get_tls_slots()), 0, 'new TLS values are zero');
      tlsAddresses.add(x.get_tls_slots() >>> 0);
      for (let n=0; n<10 && t.state!=='exited'; n++) tm.runSlice(100);
      assert.equal(t.state, 'exited');
      if (i===0) {
        // Retirement must respect the existing continuation custody barrier.
        const cleanup = t._exitCleanup;
        t._exitCleanup = {complete:false};
        tm._dropExitedSlotHandles(t.tid);
        assert(tm.threads.has(handle));
        assert(x.get_tls_slots(), 'TLS remains live while cleanup owns it');
        t._exitCleanup = cleanup;
      }
      tm._allocWorkerSlot();
      assert.equal(t.stackAlloc, 0);
      assert(!tm.threads.has(handle));
      // Old modules still reach the original allocation failure; validate the
      // new retirement postconditions only when the export exists.
      if (x.thread_retire_storage) {
        assert.equal(x.get_tls_slots(), 0);
        assert.equal(x.get_heap_ptr(), 0);
        assert.equal(x.get_heap_sparse_ptr(), 0);
      }
      completed++;
    }
    assert(e.thread_retire_storage, 'module must implement storage retirement');
    assert(tlsAddresses.size<8, 'metadata allocation is reused across normal returns');
    assert.equal(e.guest_read32(mainTls), 0x76543210, 'main TLS remains live');
    // Force both bump arenas and the separate large free list, keeping live
    // application-owned blocks and a TLS value across the owner's exit.
    const handle = tm.createThread(start, 0, 0x100000, 0);
    tm.spawnPending();
    const t = tm.threads.get(handle), x = t.instance.exports;
    // This small synthetic PE leaves most of the 60-MB image window free for
    // the low heap, so fill beyond it instead of assuming a 4-MB low limit.
    const blocks = Array.from({length:160}, ()=>x.guest_alloc(450000)>>>0);
    blocks.forEach((p,i)=>{assert(p); x.guest_write32(p, 0x12340000+i);});
    const large = x.guest_alloc(1048576)>>>0;
    assert(large); x.guest_free(large);
    const tlsValue = blocks[0];
    x.guest_write32(x.get_tls_slots(), tlsValue);
    for (let i=1;i<blocks.length;i+=2) x.guest_free(blocks[i]);
    assert(x.get_heap_sparse_ptr(), 'exercise a sparse bump tail too');
    for (let n=0;n<10 && t.state!=='exited';n++) tm.runSlice(100);
    assert.equal(t.state, 'exited');
    tm._allocWorkerSlot();
    assert(!tm.threads.has(handle));
    x.thread_retire_storage(t.fsBase); // idempotent retirement
    assert.equal(x.thread_take_heap_free(0), 0);
    assert.equal(x.thread_take_heap_free(1), 0);
    assert.equal(e.guest_alloc(1048576)>>>0, large, 'large list ownership transfers');
    const reused = e.guest_alloc(450000)>>>0;
    assert(reused);
    for (let i=0;i<blocks.length;i+=2) {
      assert.equal(e.guest_read32(blocks[i])>>>0, 0x12340000+i,
        'live guest allocations and TLS values survive their thread');
      e.guest_free(blocks[i]); // cross-instance free remains valid
    }
    // Only the main TLS registry node remains; no stale freed nodes may be
    // visited by later TlsAlloc/TlsFree operations.
    const root = regions.BASE.TLS_NEXT_INDEX_SHARED + 8;
    assert(Number.isSafeInteger(root));
    let node = new DataView(memory.buffer).getUint32(root, true), count=0;
    while (node) { assert(++count<=2); node=e.guest_read32(node)>>>0; }
    assert.equal(count, 1);
    assert(e.test_reserve_tls_index()>=0);
    console.log(JSON.stringify({passed:true, normalReturns:completed+1,
      tidReused:1, registryNodes:count, liveBlocksPreserved:blocks.length/2,
      lowAndSparseTails:true, largeListReused:true, cleanupBarrier:true}));
  } finally {
    ctx.stopAudio?.();
    if (completed<420) console.error(JSON.stringify({completed,
      nextThread:completed+1, failure:'normal-return allocation regression'}));
  }
})().catch(err=>{console.error(err); process.exitCode=1;});
