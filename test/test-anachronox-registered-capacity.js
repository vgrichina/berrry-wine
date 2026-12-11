'use strict';
// Authored x86 regression for Anachronox's registered CPU capacity. A finite
// 6,000-block USER callback models the measured Miles startup workload. This
// tests capacity admission, not a change to timer/coalescing semantics.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {createServiceClock}=require('../lib/batch-clock');
const {createHostImports}=require('../lib/host-imports');
const {BASE}=require('../lib/region-map.generated');
const apis=require('../src/api_table.json');
const {checkLoadPeEntry}=require('../lib/process-boot');
const {APPS}=require('../lib/apps');
const {defaultCpuBlocksPerSecond}=require('../lib/startup-clock');
function pe(){const b=Buffer.alloc(1024),p=128,o=p+24,s=o+224;b.writeUInt16LE(0x5a4d);b.writeUInt32LE(p,60);b.writeUInt32LE(0x4550,p);b.writeUInt16LE(0x14c,p+4);b.writeUInt16LE(1,p+6);b.writeUInt16LE(224,p+20);b.writeUInt16LE(0x102,p+22);b.writeUInt16LE(0x10b,o);for(const [k,v]of [[16,4096],[28,0x400000],[32,4096],[36,512],[56,8192],[60,512],[72,0x100000],[76,4096],[92,16]])b.writeUInt32LE(v,o+k);b.write('.text',s);for(const [k,v]of [[8,4096],[12,4096],[16,512],[20,512],[36,0xe0000020]])b.writeUInt32LE(v,s+k);b[512]=0xc3;return b;}
const u32=n=>[n&255,n>>>8&255,n>>>16&255,n>>>24];
(async()=>{
 const rate=defaultCpuBlocksPerSecond({appCpuBlocksPerSecond:APPS.anachronox_demo.cliCpuBlocksPerSecond});
 const clock=createServiceClock(rate),memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
 const ctx={getMemory:()=>memory.buffer,guestNowMs:()=>clock.getTicks(),resourceJson:{menus:{},dialogs:{},strings:{},bitmaps:{}}};
 const imports=createHostImports(ctx);Object.assign(imports.host,{memory,log(){},log_i32(){},check_input(){return 0;}});clock.wrapImports(imports.host);
 const raw=await WebAssembly.instantiate(fs.readFileSync(__dirname+'/../build/wine-assembly.wasm'),imports);
 const e=ctx.exports=clock.wrapInstance(raw.instance).exports,image=pe();
 new Uint8Array(memory.buffer).set(image,e.get_staging());assert(checkLoadPeEntry(e.load_pe(image.length)));
 // init_thread's zero is an arena slot, distinct from real Win32 thread ID 1.
 const thunk=0x7500000,stack=0x510000,msg=0x520000,cb=0x403000,out=0x540000,work=0x402000;
 const names=['SetTimer','KillTimer','PeekMessageA','GetMessageA','DispatchMessageA'];
 e.init_thread(0,0x400000,0x400000,0x600000,thunk,thunk+names.length*8,names.length,0);e.set_current_thread_id(1);e.set_api_log(0);
 assert.equal(e.get_current_thread_id(),1,'real Win32 thread ID, not arena slot zero');
 const v=new DataView(memory.buffer),wa=p=>e.guest_to_wasm(p)>>>0,put=(p,n)=>v.setUint32(wa(p),n>>>0,true),read=p=>v.getUint32(wa(p),true);
 names.forEach((name,i)=>v.setUint32(BASE.THUNK_BASE+i*8+4,apis.find(a=>a.name===name).id,true));
 new Uint8Array(memory.buffer).set([0xb9,...u32(6000),0x49,0x75,0xfd,0xff,0x05,...u32(out),0xc2,16,0],wa(cb));
 new Uint8Array(memory.buffer).set([0xb9,...u32(300),0x49,0x75,0xfd,0xc3],wa(work));
 function run(p,args=[]){[0,...args].forEach((n,i)=>put(stack+4*i,n));e.clear_yield();e.set_esp(stack);e.set_eip(p);e.run(100000);assert.equal(e.get_eip(),0,'finite callback/API return');assert.equal(e.get_esp(),stack+4*(args.length+1),'stdcall balance');return e.get_eax()>>>0;}
 const api=(n,a)=>run(thunk+names.indexOf(n)*8,a);
 const id=api('SetTimer',[0,0,50,cb]);assert(id);
 let empty=false,callbacks=0,callbackBlocks=0n,callbackMs=0;
 // Reach the unchanged first deadline through paid work, without advancing clocks.
 while(clock.getTicks()<50)run(work);
 const start=clock.getTicks();
 for(let n=0;n<100;n++){
  if(!api('PeekMessageA',[msg,0,0,0,0])){empty=true;break;}
  assert.equal(read(msg+4),0x113);assert.equal(read(msg+8),id);assert.equal(read(msg+12),cb);
  assert(api('GetMessageA',[msg,0,0,0]));assert.equal(read(msg+4),0x113);
  const before=read(out), paid=clock.retiredBlocks(), tick=clock.getTicks();
  api('DispatchMessageA',[msg]);
  callbackBlocks=clock.retiredBlocks()-paid;callbackMs=clock.getTicks()-tick;
  assert(callbackBlocks>=6000n,'callback work remains fully charged');
  assert.equal(read(out),before+1,'callback runs once and returns');callbacks++;
 }
 assert.equal(clock.getTicks(),Number(clock.retiredBlocks()*1000n/BigInt(rate)),'all interpreted work charged');
 let interval=null;
 if(empty){
  // The TIMER table stores last phase, not delivery time. Read only: no clock
  // advance, deadline rewrite or timer masking is involved in this test.
  const row=Array.from({length:16},(_,i)=>BASE.TIMER_TABLE+i*20).find(p=>v.getUint32(p+4,true)===id);
  assert.notEqual(row,undefined);
  assert.equal(v.getUint32(row+8,true),50);
  assert.equal(v.getUint32(row+16,true),cb);
  const phase=v.getUint32(row+12,true), deadline=phase+50;
  assert.equal(phase%50,0,'original periodic phase retained');
  const begin=clock.getTicks(), paid=clock.retiredBlocks();
  run(work);run(work);run(work);
  assert.equal(api('PeekMessageA',[msg,0,0,0,0]),0,'useful paid work fits in a not-yet-due interval');
  assert(clock.getTicks()<deadline,'next original deadline remains in the future');
  interval={begin,end:clock.getTicks(),deadline,paidBlocks:(clock.retiredBlocks()-paid).toString()};
  assert(clock.retiredBlocks()-paid>=900n);
  // The unchanged next deadline still fires, once; reads alone never fire it.
  while(clock.getTicks()<deadline)run(work);
  assert(api('PeekMessageA',[msg,0,0,0,0]));
  assert(api('GetMessageA',[msg,0,0,0]));
  const before=read(out);api('DispatchMessageA',[msg]);assert.equal(read(out),before+1);
 }
 const now=clock.getTicks();for(let n=0;n<100;n++)assert.equal(clock.getTicks(),now,'reads stable');
 assert(api('KillTimer',[0,id]));assert.equal(api('PeekMessageA',[msg,0,0,0,1]),0,'cancel leaves empty queue');
 assert.equal(clock.getTicks(),Number(clock.retiredBlocks()*1000n/BigInt(rate)),'interval and cancellation work also charged');
 const data={rate,periodMs:50,callbacks,empty,elapsedMs:now-start,callbackBlocks:callbackBlocks.toString(),callbackMs,interval,retiredBlocks:clock.retiredBlocks().toString(),semantics:'callback returns, cancellation and stable reads pass'};
 console.log(JSON.stringify(data));
 assert(empty,'registered CPU must permit an empty queue after finite periodic callback work');
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
