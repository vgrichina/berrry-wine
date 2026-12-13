'use strict';
// Whole canonical module, public PE imports. No source matching or JS API mirror.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {MiniPe}=require('./helpers/mini-pe');
const {bootRenderHarness}=require('./render-helper');
const {checkLoadPeEntry}=require('../lib/process-boot');
(async()=>{
 const p=new MiniPe({imports:{'KERNEL32.dll':['OpenProcess','CloseHandle','GetLastError','GetCurrentProcessId'],'USER32.dll':['WaitForInputIdle','PeekMessageA','GetMessageA','PostThreadMessageA','WaitMessage','MsgWaitForMultipleObjectsEx']}});
 p.label('entry');p.ret();const pe=p.build('entry');
 const bytes=fs.readFileSync(process.env.QUERY_WASM||'build/wine-assembly.wasm');
 const snapshot=process.argv.includes('--snapshot')?require('../lib/snapshot/wasm-state'):null;
 const {exports:e,memory,gdi}=await bootRenderHarness({fonts:'none',prebuiltModule:new WebAssembly.Module(snapshot?snapshot.prepareModuleBytes(bytes):bytes)});
 new Uint8Array(memory.buffer).set(pe,e.get_staging());assert(checkLoadPeEntry(e.load_pe(pe.length)));e.set_api_log(0);
 const stackBase=e.guest_alloc(16384)>>>0,sp=stackBase+12288,msg=e.guest_alloc(28)>>>0;
 let frame,argc;
 const enter=(name,args=[])=>{
  // Each independent imported-call drive starts with scheduler control clear;
  // queue and readiness memory are changed only by the public guest APIs.
  argc=args.length;e.clear_yield();e.set_yield_state(0,0);e.guest_write32(sp,0);args.forEach((v,i)=>e.guest_write32(sp+4+i*4,v));
  e.set_esp(sp);e.set_eip(e.guest_read32(p.iat.get(name)));
  for(const [r,v]of Object.entries({ebx:0x13572468,esi:0x24681357,edi:0x34567890,ebp:0x45678901}))e['set_'+r](v);
  frame=Array.from({length:argc+1},(_,i)=>e.guest_read32(sp+i*4)>>>0);e.run(4096);
 };
 const finish=()=>{
  assert.equal(e.get_yield_reason(),0);assert.equal(e.get_eip(),0);assert.equal(e.get_esp()>>>0,sp+4+argc*4,'stdcall');
  for(const [r,v]of Object.entries({ebx:0x13572468,esi:0x24681357,edi:0x34567890,ebp:0x45678901}))assert.equal(e['get_'+r]()>>>0,v,r);
  return e.get_eax()>>>0;
 };
 const api=(name,...args)=>{enter(name,args);return finish()};
 const idle=(h,ms=0)=>api('WaitForInputIdle',h,ms);
 assert.equal(idle(0xffffffff),0,'self without queue');
 for(const h of [0,0x1234,0x000e2123,0xfffffffe,0x00e40000,0x00e6fffe]){assert.equal(idle(h),0xffffffff);assert.equal(api('GetLastError'),6);}
 const pid=api('GetCurrentProcessId'),h=api('OpenProcess',0x100400,0,pid);assert(h);
 assert.equal(idle(h),0);assert.equal(api('CloseHandle',h),1);assert.equal(idle(h),0xffffffff);assert.equal(api('GetLastError'),6);
 assert.equal(api('PeekMessageA',msg,0,0,0,0),0);assert.equal(idle(0xffffffff),258,'empty Peek creates queue but does not wait');
 const start=performance.now();enter('WaitForInputIdle',[0xffffffff,80]);
 assert.equal(e.get_yield_reason(),14);assert.equal(e.get_esp()>>>0,sp,'parked frame');
 assert.deepEqual(Array.from({length:3},(_,i)=>e.guest_read32(sp+i*4)>>>0),frame);
 while(e.get_yield_reason()) { await new Promise(ok=>setTimeout(ok,4));e.clear_yield();e.run(4096); }
 assert.equal(finish(),258);assert(performance.now()-start>=75,'finite wait must elapse');
 // A previously observed pending message is not input-idle, even while a
 // filtered GetMessage or WaitMessage actually parks on other/new work.
 assert.equal(api('PostThreadMessageA',1,0x8123,0,0),1);assert.equal(api('PeekMessageA',msg,0,0,0,0),1);
 enter('GetMessageA',[msg,0,0x9000,0x9000]);assert.equal(e.get_yield_reason(),7);
 assert.equal(idle(0xffffffff),258,'filtered-out pending input prevents latch');
 enter('WaitMessage');assert.equal(e.get_yield_reason(),7);assert.equal(idle(0xffffffff),258,'observed pending input prevents latch');
 assert.equal(api('PeekMessageA',msg,0,0,0,1),1);
 enter('GetMessageA',[msg,0,0,0]);assert.equal(e.get_yield_reason(),7);
 assert.equal(idle(0xffffffff),0,'actual empty GetMessage wait latches');
 assert.equal(api('PostThreadMessageA',1,0x8124,0,0),1);assert.equal(idle(0xffffffff),0,'latched while busy');
 assert.equal(api('PeekMessageA',msg,0,0,0,0),1);assert.equal(idle(0xffffffff),0,'queue re-entry does not reset first-idle');
 const real=api('OpenProcess',0x100400,0,pid);assert(real);assert.equal(idle(real),0,'real self sees same latch');
 const saved=snapshot?{memory:snapshot.saveMemory(memory).data,globals:snapshot.saveGlobals([e],snapshot.mutableGlobals(bytes)),refs:gdi.processReferences.save()}:null;
 assert.equal(api('CloseHandle',real),1);assert.equal(idle(real),0xffffffff);
 assert.equal(api('PeekMessageA',msg,0,0,0,1),1,'drain the retained public post before loader reuse');
 // Reload the public PE into this same memory: no latch survives a new lifetime.
 new Uint8Array(memory.buffer).set(pe,e.get_staging());assert(checkLoadPeEntry(e.load_pe(pe.length)));
 assert.equal(api('PeekMessageA',msg,0,0,0,0),0);assert.equal(idle(0xffffffff),258,'new process lifetime');
 if(saved){
  snapshot.restoreMemory(memory,saved.memory);snapshot.restoreGlobals([e],snapshot.mutableGlobals(bytes),saved.globals);gdi.processReferences.restore(saved.refs);
  assert.equal(idle(real),0,'snapshot restores durable real reference and first-idle latch');
  assert.equal(api('PeekMessageA',msg,0,0,0,0),1,'snapshot preserves pending busy queue');
 }
 // Qualify other existing real queue-wait paths without manufacturing state.
 const reload=()=>{while(api('PeekMessageA',msg,0,0,0,1)){}new Uint8Array(memory.buffer).set(pe,e.get_staging());assert(checkLoadPeEntry(e.load_pe(pe.length)));assert.equal(api('PeekMessageA',msg,0,0,0,0),0);assert.equal(idle(0xffffffff),258);};
 reload();enter('WaitMessage');assert.equal(e.get_yield_reason(),7);assert.equal(idle(0xffffffff),0,'empty WaitMessage really waits');
 for(const style of [1,2]){reload();e.set_msgwait_park(style);enter('MsgWaitForMultipleObjectsEx',[0,0,500,0x4ff,0]);assert.equal(e.get_yield_reason(),style===1?1:15);assert.equal(idle(0xffffffff),0,'real finite MsgWait park style '+style);}
 reload();e.set_msgwait_park(0);enter('MsgWaitForMultipleObjectsEx',[0,0,500,0x4ff,0]);assert.equal(e.get_eax()>>>0,258);assert.equal(idle(0xffffffff),258,'legacy immediate MsgWait fallback is not idle');
 console.log('PASS public WaitForInputIdle invalid/stdcall/queue/real-timeout/first-idle/lifetime');
})().catch(error=>{console.error(error);process.exitCode=1;});
