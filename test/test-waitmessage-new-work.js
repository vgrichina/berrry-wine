'use strict';

// Whole production module, public x86 USER thunks. Hardware FIFO/clock and
// controlled synchronous host reentry are deterministic seams, not a Windows
// race oracle. Contract: Microsoft WaitMessage remarks (previously observed
// unread messages stay old; new input/posted work wakes without consuming).
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {bootRenderHarness} = require('./render-helper');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];

(async () => {
  const modulePath = process.argv.find(a => a.endsWith('.wasm'));
  const bytes = modulePath ? fs.readFileSync(modulePath) : require('./compile-src').compileSrcWasm();
  console.log('module SHA256=' + crypto.createHash('sha256').update(bytes).digest('hex'));
  let ticks = 0, current, polls = 0, onIdle, onPoll;
  const fifo = [], idle = [];
  const {exports:e, memory} = await bootRenderHarness({fonts:'none',
    prebuiltModule:new WebAssembly.Module(bytes), extraHostOverrides:{
      get_ticks:()=>ticks,
      check_input:()=>{polls++;if(onPoll){const f=onPoll;onPoll=null;f();} current=fifo.shift(); return current ? ((current.wp||65)<<16)|(current.msg||0x100) : 0;},
      check_input_hwnd:()=>current.hwnd, check_input_lparam:()=>0x12340001,
      input_pump_idle:(...scope)=>{idle.push(scope);if(onIdle){const f=onIdle;onIdle=null;f();}},
    }});
  const fixture = makeFixture();
  new Uint8Array(memory.buffer).set(fixture,e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(fixture.length))); e.set_api_log(0);
  const alloc = n => {const p=e.guest_alloc(n)>>>0;assert(p);return p;};
  const raw = (p,n) => new Uint8Array(memory.buffer,e.guest_to_wasm(p)>>>0,n);
  const wr = (p,v) => e.guest_write32(p,v>>>0);
  const rd = p => e.guest_read32(p)>>>0;
  const input = b => {const p=alloc(b.length);raw(p,b.length).set(b);return p;};
  const str = s => input(Buffer.from(s+'\0'));
  let stackBase=alloc(16384), stack=stackBase+12288;
  function start(entry,args) {
    raw(stackBase,16384).fill(0xa5);wr(stack,0);
    args.forEach((v,i)=>wr(stack+4+i*4,v));
    e.set_esp(stack);e.clear_yield();e.set_eip(entry);
    e.set_ebx(0x13572468);e.set_esi(0x24681357);e.set_edi(0x34567890);e.set_ebp(0x45678901);
    const frame=Buffer.from(raw(stack,4096));
    for(let i=0;i<64 && e.get_eip() && !e.get_yield_reason();i++) e.run(2048);
    const frameBytes=4+args.length*4;
    assert.deepEqual(Buffer.from(raw(stack+frameBytes,4096-frameBytes)),frame.subarray(frameBytes),
      'upper perimeter beyond consumed arguments preserved');
    assert(raw(stackBase,4096).every(b=>b===0xa5),'lower stack perimeter');
    return {eax:e.get_eax()>>>0,esp:e.get_esp()>>>0,eip:e.get_eip()>>>0,yield:e.get_yield_reason(),
      frameUnchanged:Buffer.from(raw(stack,frameBytes)).equals(frame.subarray(0,frameBytes))};
  }
  function finish(r,argc) {
    assert.equal(r.yield,0,'API completed without parking');assert.equal(r.eip,0,'public x86 return');
    assert.equal(r.esp,stack+4+argc*4,'exact stdcall cleanup');
    for(const [reg,v] of Object.entries({ebx:0x13572468,esi:0x24681357,edi:0x34567890,ebp:0x45678901}))
      assert.equal(e['get_'+reg]()>>>0,v,reg+' preserved');
    assert.equal(e.get_sync_msg_depth(),0,'no leaked callback');return r.eax;
  }
  const call = (entry,...args) => finish(start(entry,args),args.length);
  const user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));assert(user);
  const kernel=call(rd(iat('GetModuleHandleA')),str('kernel32.dll'));assert(kernel);
  const entries={};
  for(const name of ['CreateWindowExA','DestroyWindow','IsWindow','GetMessageA','PostMessageA',
    'WaitMessage','PeekMessageA','MsgWaitForMultipleObjects','MsgWaitForMultipleObjectsEx','GetQueueStatus','PostQuitMessage','InvalidateRect','ValidateRect','PostThreadMessageA','SetTimer','KillTimer','SetWindowsHookExA','UnhookWindowsHookEx','SetMessageExtraInfo','GetMessageExtraInfo']) {
    entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
  }
  const tidEntry=call(rd(iat('GetProcAddress')),kernel,str('GetCurrentThreadId'));
  const tid=call(tidEntry);
  const api = (name,...args) => call(entries[name],...args);
  const msg=alloc(28), guard=alloc(92), protectedMsg=guard+32;
  const peek=(remove=0)=>api('PeekMessageA',msg,0,0,0,remove);
  const shape=()=>Array.from({length:4},(_,i)=>rd(msg+i*4));
  const post=(id=0x500,wp=7,lp=8)=>assert.equal(api('PostMessageA',0,id,wp,lp),1);
  const count=()=>e.get_post_queue_count();
  function parked() {
    raw(guard,92).fill(0xa5);
    const n=count(),r=start(entries.WaitMessage,[]);
    console.log(JSON.stringify({case:'WaitMessage',result:r,queue:count()}));
    assert.equal(r.yield,7,'observed work must park');assert.equal(r.esp,stack);
    assert(r.frameUnchanged);assert.equal(count(),n,'wait retains queue');
    assert(raw(guard,92).every(b=>b===0xa5),'Wait never writes a MSG');
    assert.equal(e.resume_message_wait(),0,'spurious resume reparks');
    assert.equal(e.get_esp(),stack);assert.equal(e.get_yield_reason(),7);
    return Buffer.from(raw(stack,4));
  }
  function resumed(frame) {
    assert.equal(e.has_pending_message(),1,'new work makes scheduler ready');
    assert.equal(e.has_pending_message(),1,'readiness does not acknowledge newness');
    const n=count();assert.equal(e.resume_message_wait(),1);
    assert.equal(e.get_eax(),1);assert.equal(e.get_esp(),stack+4);
    assert.equal(e.get_yield_reason(),0);assert.equal(e.get_yield_flag(),0);
    for(const [reg,v] of Object.entries({ebx:0x13572468,esi:0x24681357,edi:0x34567890,ebp:0x45678901}))
      assert.equal(e['get_'+reg]()>>>0,v,'resume preserves '+reg);
    assert.equal(e.get_sync_msg_depth(),0);
    assert.deepEqual(Buffer.from(raw(stack,4)),frame,'return address retained');
    assert.equal(count(),n,'resume consumes no queue entries');
    assert.equal(e.resume_message_wait(),0,'exactly one completion');
    e.set_eip(rd(stack));
  }
  // Public documented failure before the fix. The same unread MSG remains.
  post();assert.equal(peek(),1);assert.deepEqual(shape(),[0,0x500,7,8]);
  let frame=parked();assert.equal(e.has_pending_message(),0,'old post is not scheduler readiness');
  // Post through the host-side public API on a separate stack, preserving the
  // suspended guest call. This models synchronous host callbacks too.
  const nestedBase=alloc(16384);
  function reenter(fn) {
    const yr=e.get_yield_reason(),yf=e.get_yield_flag();
    const saved={};for(const reg of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])saved[reg]=e['get_'+reg]();
    const base=stackBase,top=stack;stackBase=nestedBase;stack=nestedBase+12288;
    fn();stackBase=base;stack=top;
    for(const [reg,v] of Object.entries(saved))e['set_'+reg](v);
    e.set_yield_state(yr,yf);
  }
  reenter(()=>post(0x501,9,10));resumed(frame);
  assert.equal(count(),2);frame=parked();assert.equal(e.has_pending_message(),0,'second Wait cannot reuse first wake');
  reenter(()=>post(0x502,11,12));resumed(frame);
  for(const [id,wp,lp] of [[0x500,7,8],[0x501,9,10],[0x502,11,12]]){
    assert.equal(peek(1),1);assert.deepEqual(shape(),[0,id,wp,lp]);
  }
  // Positive control: an unobserved post completes at entry, without parking.
  post();assert.equal(api('WaitMessage'),1);assert.equal(count(),1);parked();
  assert.equal(peek(1),1);assert.equal(count(),0);
  // Every documented observation caller makes previously posted work old.
  for(const observe of [()=>peek(),()=>api('GetQueueStatus',0x108),
    ()=>api('MsgWaitForMultipleObjects',0,0,0,0,0x4ff),
    ()=>api('MsgWaitForMultipleObjectsEx',0,0,0,0x4ff,4)]) {
    post();observe();parked();assert.equal(peek(1),1);
  }
  post();api('GetQueueStatus',0);assert.equal(api('WaitMessage'),1,'zero status mask cannot observe posts');
  assert.equal(peek(1),1);
  post();api('GetQueueStatus',1);assert.equal(api('WaitMessage'),1,'key-only status leaves posts new');
  assert.equal(peek(1),1);
  post();post(0x501);assert.equal(api('GetMessageA',msg,0,0,0),1);
  assert.equal(count(),1);parked();assert.equal(peek(1),1);
  // Overflow remains FIFO and a new post wakes even when the 64-slot ring is
  // full. Removing from the old prefix does not turn its suffix new again.
  for(let i=0;i<70;i++)post(0x600+i,i,i+1);
  assert.equal(peek(),1);frame=parked();
  reenter(()=>post(0x700,77,78));resumed(frame);parked();
  for(let i=0;i<71;i++){
    assert.equal(peek(1),1);assert.deepEqual(shape(),[0,i<70?0x600+i:0x700,i<70?i:77,i<70?i+1:78]);
  }
  // Cached PM_NOREMOVE input is old. A fresh identical key behind it must
  // wake once, with both payloads retained for ordinary retrieval.
  fifo.push({hwnd:0});assert.equal(peek(),1);assert.equal(rd(msg+4),0x100);
  frame=parked();fifo.push({hwnd:0,wp:66});resumed(frame);parked();
  assert.equal(peek(1),1);assert.deepEqual(shape(),[0,0x100,65,0x12340001]);
  assert.equal(peek(1),1);assert.deepEqual(shape(),[0,0x100,66,0x12340001]);
  fifo.push({hwnd:0,wp:67});assert.equal(api('WaitMessage'),1,'fresh hardware wakes at entry');
  assert.equal(peek(1),1);assert.deepEqual(shape(),[0,0x100,67,0x12340001]);
  // A new timer still wakes when another due period remains unconsumed.
  ticks=100;const t1=api('SetTimer',0,91,100,0),t2=api('SetTimer',0,92,200,0);assert(t1&&t2);
  ticks=201;assert.equal(api('WaitMessage'),1);frame=parked();
  ticks=301;resumed(frame);parked();
  assert.equal(api('KillTimer',0,t1),1);assert.equal(api('KillTimer',0,t2),1);
  // A timer generated by PM_NOREMOVE stays old in the shared post queue.
  ticks=400;const t3=api('SetTimer',0,93,100,0);ticks=501;
  assert.equal(peek(),1);assert.equal(rd(msg+4),0x113);parked();
  assert.equal(peek(1),1);assert.equal(api('KillTimer',0,t3),1);
  // A post made inside a hook after the outer queue observation remains new.
  const hookCount=alloc(4);wr(hookCount,0);
  const hookCode=input([0xff,0x05,...u32(hookCount),0x6a,0,0x6a,0,0x68,...u32(0x777),0x6a,0,
    0xb8,...u32(entries.PostMessageA),0xff,0xd0,0x31,0xc0,0xc2,12,0]);
  const hook=api('SetWindowsHookExA',3,hookCode,0,tid);assert(hook);
  post();assert.equal(peek(),1);assert.equal(rd(hookCount),1);
  assert.equal(api('UnhookWindowsHookEx',hook),1);
  assert.equal(api('WaitMessage'),1,'nested HookProc post survives outer observation');
  assert.equal(count(),2);parked();assert.equal(peek(1),1);assert.equal(peek(1),1);
  // Nested WaitMessage during the host input probe acknowledges only its own
  // observed epoch. A later post in the same callback remains new to outer.
  onPoll=()=>reenter(()=>{post(0x780);assert.equal(api('WaitMessage'),1);post(0x781);});
  assert.equal(api('WaitMessage'),1,'outer wakes on post after nested Wait');
  parked();assert.equal(peek(1),1);assert.equal(peek(1),1);
  // A host callback can post before this query reaches its actual shared
  // queue scan. PM_NOREMOVE observes that late message, so it is old too.
  onPoll=()=>reenter(()=>post(0x782));
  assert.equal(peek(),1);assert.equal(rd(msg+4),0x782);parked();assert.equal(peek(1),1);
  // Two real production instances share the thread queues and observations.
  // The secondary instance uses its own initialized register/cache arenas.
  const second=await bootRenderHarness({fonts:'none',memory,prebuiltModule:new WebAssembly.Module(bytes),
    extraHostOverrides:{get_ticks:()=>ticks,check_input:()=>0}});
  // init_thread accepts the loaded image's public execution geometry.
  const e2=second.exports;
  e2.init_thread(1,e.get_image_base(),e.get_code_start(),e.get_code_end(),
    e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());
  function otherApi(name,args) {
    const sp=e2.guest_alloc(4096)+3072; e2.guest_write32(sp,0);
    args.forEach((v,i)=>e2.guest_write32(sp+4+i*4,v));
    e2.set_esp(sp);e2.clear_yield();e2.set_eip(entries[name]);
    for(let i=0;i<64&&e2.get_eip()&&!e2.get_yield_reason();i++)e2.run(2048);
    return {eax:e2.get_eax(),yield:e2.get_yield_reason(),esp:e2.get_esp(),sp};
  }
  assert.equal(otherApi('PostThreadMessageA',[tid,0x790,31,32]).eax,1);
  assert.equal(api('WaitMessage'),1,'cross-instance post is new to recipient');
  assert.equal(otherApi('PostThreadMessageA',[2,0x791,33,34]).eax,1);
  const otherWait=otherApi('WaitMessage',[]);
  assert.equal(otherWait.yield,0,'main observation does not acknowledge worker queue');
  assert.equal(otherWait.eax,1);assert.equal(otherWait.esp,otherWait.sp+4);
  frame=parked();assert.equal(e.has_pending_message(),0,'worker queue cannot wake main');
  assert.equal(otherApi('PostThreadMessageA',[tid,0x792,35,36]).eax,1);resumed(frame);
  assert.equal(peek(1),1);assert.deepEqual(shape(),[0,0x790,31,32]);
  assert.equal(peek(1),1);assert.deepEqual(shape(),[0,0x792,35,36]);
  assert.equal(otherApi('WaitMessage',[]).yield,7,'worker also cannot reuse its wake');
  assert.equal(otherApi('PeekMessageA',[protectedMsg,0,0,0,1]).eax,1);
  assert.equal(rd(protectedMsg+4),0x791);
  // Explicit quit is queue work, and a no-remove observation makes it old.
  api('PostQuitMessage',17);assert.equal(peek(),1);assert.equal(rd(msg+4),0x12);
  parked();assert.equal(peek(1),1);assert.equal(rd(msg+4),0x12);
  // A real HWND exercises PostMessage routing and independent paint work.
  const h=api('CreateWindowExA',0,str('STATIC'),str('WaitMessage'),0x90000000,
    0,0,40,30,0,0,0x400000,0);assert(h);
  api('ValidateRect',h,0);
  let drained=false;
  for(let i=0;i<64;i++){if(!peek(1)){drained=true;break;}api('ValidateRect',h,0);}
  assert(drained,'bounded startup drain');
  assert.equal(api('PostMessageA',h,0x7a0,41,42),1);assert.equal(peek(),1);
  assert.deepEqual(shape(),[h,0x7a0,41,42]);frame=parked();
  reenter(()=>assert.equal(api('PostMessageA',h,0x7a1,43,44),1));resumed(frame);
  assert.equal(peek(1),1);assert.deepEqual(shape(),[h,0x7a0,41,42]);
  assert.equal(peek(1),1);assert.deepEqual(shape(),[h,0x7a1,43,44]);
  assert.equal(api('InvalidateRect',h,0,0),1);assert.equal(api('WaitMessage'),1,'new paint wakes');
  frame=parked();reenter(()=>assert.equal(api('InvalidateRect',h,0,0),1));resumed(frame);
  assert.equal(api('ValidateRect',h,0),1);assert.equal(api('DestroyWindow',h),1);
  console.log('PASS full module WaitMessage: new/stale posts, frames, input, timers, overflow, threads, hooks/reentry, quit');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
