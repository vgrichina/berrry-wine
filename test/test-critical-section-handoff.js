'use strict';
// A real x86 owner repeatedly unlocks/relocks inside one large cooperative
// slice. A previously parked peer must get the released section before the
// owner consumes the rest of that slice. No timers or guest-clock changes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHostImports } = require('../lib/host-imports');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { ThreadManager } = require('../lib/thread-manager');
const apis = require('../src/api_table.json');
const regions = require('../lib/region-map.generated');
function pe() {
  const b=Buffer.alloc(1024),p=128,o=p+24,s=o+224;
  b.writeUInt16LE(0x5a4d,0);b.writeUInt32LE(p,60);b.writeUInt32LE(0x4550,p);
  b.writeUInt16LE(0x14c,p+4);b.writeUInt16LE(1,p+6);b.writeUInt16LE(224,p+20);b.writeUInt16LE(0x102,p+22);b.writeUInt16LE(0x10b,o);
  for(const [k,v] of [[16,4096],[28,0x400000],[32,4096],[36,512],[56,8192],[60,512],[72,0x100000],[76,4096],[92,16]])b.writeUInt32LE(v,o+k);
  b.write('.text',s);for(const [k,v] of [[8,4096],[12,4096],[16,512],[20,512],[36,0xe0000020]])b.writeUInt32LE(v,s+k);b[512]=0xc3;return b;
}
const u32=n=>[n&255,n>>>8&255,n>>>16&255,n>>>24];
(async()=>{
  const bytes=fs.readFileSync(process.env.WINE_TEST_WASM || 'build/wine-assembly.wasm');
  const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  const peers=new Map(), scheduler={threads:peers,mainInstance:null,workerBackend:null};
  const release=cs=>ThreadManager.prototype.criticalSectionReleased.call(scheduler,cs);
  async function instance() {
    const ctx={getMemory:()=>memory.buffer,resourceJson:{menus:{},dialogs:{},strings:{},bitmaps:{}}};
    const imports=createHostImports(ctx);Object.assign(imports.host,{memory,cs_released:release,log(){},log_i32(){},check_input(){return 0;}});
    const {instance}=await WebAssembly.instantiate(bytes,imports);ctx.exports=instance.exports;return instance;
  }
  const main=await instance(), e=main.exports;
  scheduler.mainInstance=main;
  const image=pe();new Uint8Array(memory.buffer).set(image,e.get_staging());checkLoadPeEntry(e.load_pe(image.length));
  const thunk=0x7500000, names=['EnterCriticalSection','LeaveCriticalSection'];
  e.init_thread(0,0x400000,0x400000,0x600000,thunk,thunk+16,2,0);e.set_current_thread_id(1);
  const worker=await instance(), w=worker.exports;
  w.init_thread(1,0x400000,0x400000,0x600000,thunk,thunk+16,2,0);w.set_current_thread_id(2);
  peers.set(1,{instance:worker,state:'active',suspendCount:0});
  assert.equal(e.get_current_thread_id(),1);assert.equal(w.get_current_thread_id(),2);
  const dv=new DataView(memory.buffer), wa=p=>e.guest_to_wasm(p)>>>0;
  const put=(p,v)=>dv.setUint32(wa(p),v>>>0,true), read=p=>dv.getUint32(wa(p),true);
  names.forEach((name,i)=>dv.setUint32(regions.BASE.THUNK_BASE+i*8+4,apis.find(a=>a.name===name).id,true));
  const code=0x402000, work=0x403000, cs=0x500000, out=cs+64, stack=0x510000, ws=0x520000;
  const call=(at,target)=>[0xe8,...u32(target-at-5)];
  function emit(p,b){new Uint8Array(memory.buffer).set(b,wa(p));e.page_watch_write(wa(p),b.length);}
  // Owner starts holding the section, then loops Leave / Enter forever.
  const b=[0x68,...u32(cs),...call(code+5,thunk+8),0x68,...u32(cs),...call(code+15,thunk),0xeb,0xea];emit(code,b);
  const b2=[0x68,...u32(cs),...call(work+5,thunk),0xff,0x05,...u32(out),0x68,...u32(cs),...call(work+21,thunk+8),0xc3];emit(work,b2);
  e.test_cs_init(cs);assert.equal(e.test_cs_enter(cs),0);
  put(ws,0);w.set_esp(ws);w.set_eip(work);w.run(4000);
  assert.equal(w.get_yield_reason(),9);assert.equal(read(out),0);assert.equal(read(cs+12),1);
  assert.equal(release(wa(cs)),1,'a real parked peer requests a handoff');
  assert.equal(release(wa(cs+128)),0,'unrelated releases retain their slice');
  peers.get(1).suspendCount=1;assert.equal(release(wa(cs)),0,'suspended peers cannot consume a handoff');peers.get(1).suspendCount=0;
  scheduler.workerBackend={};assert.equal(release(wa(cs)),0,'preemptive Workers do not need cooperative handoff');scheduler.workerBackend=null;
  put(stack,0);e.set_esp(stack);e.set_eip(code);e.clear_yield();e.run(4000);
  assert.equal(read(cs+12),0,'owner must end its slice after releasing to a parked waiter');
  assert.equal(e.get_esp(),stack,'Leave completes exactly once with its stdcall frame balanced');
  assert.equal(e.get_eip(),code+10,'owner resumes after the completed Leave');
  w.clear_yield();w.run(4000);
  assert.equal(read(out),1,'previously starved peer executes its actual protected work');
  assert.equal(w.get_eip(),0);assert.equal(w.get_esp(),ws+4);assert.equal(read(cs+12),0);
  assert.equal(release(wa(cs)),0,'acquired peer clears its parked address');
  e.clear_yield();e.run(4000);assert.equal(e.get_yield_reason(),0,'uncontended execution remains ordinary');
  console.log('PASS cooperative critical-section release handoff: real x86 waiter progresses, stdcall/ownership retained');
})().catch(err=>{console.error(err.stack);process.exitCode=1;});
