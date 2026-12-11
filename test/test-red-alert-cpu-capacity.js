'use strict';
// Paid main-thread work must leave room for every original multimedia timer.
// This control executes authored x86 through the production interpreter/APIs.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {createServiceClock}=require('../lib/batch-clock');
const {createHostImports}=require('../lib/host-imports');
const regions=require('../lib/region-map.generated'),apis=require('../src/api_table.json');
const {APPS}=require('../lib/apps');
const {defaultCpuBlocksPerSecond,defaultCliClockMode}=require('../lib/startup-clock');
const {checkLoadPeEntry}=require('../lib/process-boot');
function pe(){const b=Buffer.alloc(1024),p=128,o=p+24,s=o+224;b.writeUInt16LE(0x5a4d);b.writeUInt32LE(p,60);b.writeUInt32LE(0x4550,p);b.writeUInt16LE(0x14c,p+4);b.writeUInt16LE(1,p+6);b.writeUInt16LE(224,p+20);b.writeUInt16LE(0x102,p+22);b.writeUInt16LE(0x10b,o);for(const [k,v]of [[16,4096],[28,0x400000],[32,4096],[36,512],[56,8192],[60,512],[72,0x100000],[76,4096],[92,16]])b.writeUInt32LE(v,o+k);b.write('.text',s);for(const [k,v]of [[8,4096],[12,4096],[16,512],[20,512],[36,0xe0000020]])b.writeUInt32LE(v,s+k);b[512]=0xc3;return b;}
const u32=n=>[n&255,n>>>8&255,n>>>16&255,n>>>24];
async function probe(rate){
 const clock=createServiceClock(rate),memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
 const ctx={getMemory:()=>memory.buffer,guestNowMs:()=>clock.getTicks(),resourceJson:{menus:{},dialogs:{},strings:{},bitmaps:{}}};
 const imports=createHostImports(ctx);Object.assign(imports.host,{memory,log(){},log_i32(){},check_input(){return 0;}});clock.wrapImports(imports.host);
 const raw=await WebAssembly.instantiate(fs.readFileSync('build/wine-assembly.wasm'),imports);
 const e=ctx.exports=clock.wrapInstance(raw.instance).exports;
 const image=pe();new Uint8Array(memory.buffer).set(image,e.get_staging());assert(checkLoadPeEntry(e.load_pe(image.length)));
 const thunk=0x7500000,stack=0x510000,msg=0x520000,work=0x402000,out=0x540000;
 const names=['timeSetEvent','timeKillEvent','PeekMessageA','DispatchMessageA'];
 e.init_thread(0,0x400000,0x400000,0x600000,thunk,thunk+names.length*8,names.length,0);e.set_current_thread_id(1);e.set_mm_timer_thread_mode(0);
 const dv=new DataView(memory.buffer),wa=p=>e.guest_to_wasm(p)>>>0;
 const put=(p,v)=>dv.setUint32(wa(p),v>>>0,true),read=p=>dv.getUint32(wa(p),true);
 names.forEach((name,i)=>dv.setUint32(regions.BASE.THUNK_BASE+i*8+4,apis.find(a=>a.name===name).id,true));
 // Mirror the production loader's multimedia callback return continuation.
 dv.setUint32(regions.BASE.THUNK_BASE+names.length*8,0xCACA000A,true);
 e.sync_thunk_state(thunk+(names.length+1)*8,names.length+1);
 new Uint8Array(memory.buffer).set([0xb9,...u32(4000),0x49,0x75,0xfd,0xc3],wa(work));
 function run(p,args=[]){
  [0,...args].forEach((v,i)=>put(stack+4*i,v));e.clear_yield();e.set_esp(stack);e.set_eip(p);e.run(100000);
  assert.equal(e.get_eip(),0,'finite authored return');assert.equal(e.get_esp(),stack+4*(args.length+1),'stdcall balance');return e.get_eax();
 }
 const api=(n,args)=>run(thunk+names.indexOf(n)*8,args),peek=()=>api('PeekMessageA',[msg,0,0x7ff0,0x7ff0,1]);
 const periods=[16,25,16,16],ids=[];
 for(let i=0;i<4;i++){
  const cb=0x403000+i*32;
  new Uint8Array(memory.buffer).set([0xff,0x05,...u32(out+i*4),0xc2,20,0],wa(cb));
  ids.push(api('timeSetEvent',[periods[i],0,cb,i+1,1]));assert(ids[i]);
 }
 let empty=false;
 for(let n=0;n<200;n++){
  run(work);
  const deadlines=periods.map((period,i)=>e.dbg_mm_timer(i,4)+period);
  if(peek()){
   assert.equal(read(msg+4),0x7ff0);const i=ids.indexOf(read(msg+8));assert(i>=0);
   assert.equal(read(msg),i+1,'callback user value retained');
   assert(clock.getTicks()>=deadlines[i],'callback cannot run before its unchanged deadline');
   const before=read(out+i*4);api('DispatchMessageA',[msg]);
   assert.equal(read(out+i*4),before+1,'one dispatch invokes the real callback once');
  }else empty=true;
 }
 periods.forEach((period,i)=>assert.equal(e.dbg_mm_timer(i,1),period,'period remains unchanged'));
 const counts=periods.map((_,i)=>read(out+i*4));
 assert.equal(clock.getTicks(),Number(clock.retiredBlocks()*1000n/BigInt(rate)),'every interpreted block charged');
 const now=clock.getTicks();for(let n=0;n<100;n++)assert.equal(clock.getTicks(),now,'reads cannot advance time');
 ids.forEach(id=>api('timeKillEvent',[id]));assert.equal(peek(),0,'cancellation still retires all timers');
 return {counts,empty};
}
(async()=>{
 const old=await probe(5000);assert(old.counts[0]>0);assert.deepEqual(old.counts.slice(1),[0,0,0],'old CPU continually services only the first overdue timer');
 const app=APPS.red_alert_95_demo;
 assert.equal(defaultCliClockMode({appTickMsPerBatch:app.cliTickMsPerBatch,startupClock:app.startupClock}),'service');
 const paid=await probe(defaultCpuBlocksPerSecond({appCpuBlocksPerSecond:app.cliCpuBlocksPerSecond}));
 assert(paid.empty,'registered CPU must leave a not-yet-due interval');
 assert(paid.counts.every(n=>n>0),'all four unchanged periodic callbacks must execute');
 console.log('PASS Red Alert paid main work, all four multimedia callbacks, read stability and cancellation',JSON.stringify({old,paid}));
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
