'use strict';

// Whole production module, public x86 API thunks, real Create/DestroyWindow
// and guest WH_GETMESSAGE callback. Only hardware FIFO and clock are seams.
// No game, private registry mutation, invalid MSG pointer or Windows oracle.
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
  let ticks = 0, current, polls = 0, onIdle;
  const fifo = [], idle = [];
  const {exports:e, memory} = await bootRenderHarness({fonts:'none',
    prebuiltModule:new WebAssembly.Module(bytes), extraHostOverrides:{
      get_ticks:()=>ticks,
      check_input:()=>{polls++; current=fifo.shift(); return current ? (65<<16)|0x100 : 0;},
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
    'SetTimer','KillTimer','SetWindowsHookExA','UnhookWindowsHookEx','SetMessageExtraInfo','GetMessageExtraInfo']) {
    entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
  }
  const tidEntry=call(rd(iat('GetProcAddress')),kernel,str('GetCurrentThreadId'));
  const tid=call(tidEntry);
  const api = (name,...args) => call(entries[name],...args);
  const klass=str('STATIC'), title=str('GetMessage invalid HWND');
  const create = parent => api('CreateWindowExA',0,klass,title,parent?0x40000000:0x80000000,
    0,0,40,30,parent,0,0x400000,0);
  const main=create(0), child=create(main), stale=create(main);assert(main&&child&&stale);
  assert.equal(e.get_main_hwnd()>>>0,main,'created main remains the process main window');
  assert.equal(api('DestroyWindow',stale),1);assert.equal(api('IsWindow',stale),0);
  assert.equal(api('IsWindow',main),1);assert.equal(api('IsWindow',child),1);
  const count=alloc(4);wr(count,0);
  const hookCode=input([0xff,0x05,...u32(count),0x31,0xc0,0xc2,12,0]);
  const hook=api('SetWindowsHookExA',3,hookCode,0,tid);assert(hook);
  let hooked=true;
  const out=alloc(92), msg=out+32;
  const shape = () => Array.from({length:7},(_,i)=>rd(msg+i*4));
  const sentinel=Array(7).fill(0xa5a5a5a5);
  const prepare = () => raw(out,92).fill(0xa5);
  const guards = () => {
    assert(raw(out,32).every(b=>b===0xa5));assert(raw(msg+28,32).every(b=>b===0xa5));
  };
  const get = (hwnd,min=0x500,max=min) => {prepare();const r=start(entries.GetMessageA,[msg,hwnd,min,max]);guards();return r;};
  const error = hwnd => {
    call(rd(iat('SetLastError')),0x1234);api('SetMessageExtraInfo',0x5678);
    const before={hooks:rd(count),polls,idle:idle.length};
    const r=get(hwnd);
    console.log(JSON.stringify({query:hwnd,result:r,msg:shape(),hooks:rd(count),polls,idle:idle.length}));
    assert.equal(r.eax,0xffffffff,'invalid HWND must return -1');finish(r,4);
    assert(r.frameUnchanged,'error does not write the original stdcall frame');
    assert.deepEqual(shape(),sentinel,'error leaves entire valid MSG unchanged');
    assert.equal(call(rd(iat('GetLastError'))),1400,'ERROR_INVALID_WINDOW_HANDLE');
    assert.equal(api('GetMessageExtraInfo'),0x5678,'error preserves message extra info');
    assert.deepEqual({hooks:rd(count),polls,idle:idle.length},before,'no hook, hardware poll or idle acknowledgement');
    assert.equal(api('IsWindow',main),1,'main stays live');
  };
  const deliver = (selector,target,message=0x500,wp=7,lp=8) => {
    const before=rd(count);assert.equal(finish(get(selector,message,message),4),1);
    assert.deepEqual(shape().slice(0,4),[target,message,wp,lp]);
    assert.equal(rd(count),before+Number(hooked),'WH_GETMESSAGE runs exactly when installed');
  };
  const invalids=process.argv.includes('--nonsense-only')?[0x7bad0002]:[stale,0x7bad0002,-2,0xffff];
  for(const hwnd of invalids) {
    error(hwnd);
    assert.equal(api('PostMessageA',child,0x500,7,8),1);error(hwnd);deliver(main,child);
    fifo.push({hwnd:child});error(hwnd);deliver(child,child,0x100,65,0x12340001);
    ticks=0;assert.equal(api('SetTimer',main,9,1000,0),9);ticks=1150;
    error(hwnd);deliver(main,main,0x113,9,0);assert.equal(api('KillTimer',main,9),1);
  }
  for(const [selector,target] of [[main,main],[main,child],[child,child],[0,child],[0,0],[-1,0]]) {
    assert.equal(api('PostMessageA',target,0x500,7,8),1);deliver(selector,target);
  }
  // Controlled lifetime seam: reentrant public DestroyWindow on the calling
  // thread at the empty-pump host callback, immediately before parking.
  // No registry mutation or foreign-thread DestroyWindow assumption.
  const doomed=create(main);assert(doomed);
  const nestedStack=alloc(16384);
  function reenter(fn) {
    const saved={};for(const reg of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])saved[reg]=e['get_'+reg]();
    const base=stackBase,top=stack;stackBase=nestedStack;stack=nestedStack+12288;
    fn();
    stackBase=base;stack=top;
    for(const [reg,v] of Object.entries(saved))e['set_'+reg](v);
  }
  onIdle=()=>reenter(()=>{
    assert.equal(api('DestroyWindow',doomed),1,'real reentrant child teardown');
    assert.equal(api('PostMessageA',main,0x500,21,22),1,'normal queued work wakes scheduler');
  });
  const before=rd(count);prepare();
  const parked=start(entries.GetMessageA,[msg,doomed,0x500,0x500]);
  assert.equal(parked.yield,7);assert.equal(parked.esp,stack);assert(parked.frameUnchanged);
  assert.deepEqual(shape(),sentinel);
  assert.equal(e.has_pending_message(),1,'normal host readiness sees retained main work');
  const frame=Buffer.from(raw(stack,20));
  assert.equal(e.resume_message_wait(),1,'destroyed explicit filter terminates park');
  assert.equal(e.get_eax()>>>0,0xffffffff);assert.equal(e.get_esp()>>>0,stack+20);
  assert.equal(e.get_yield_reason(),0);assert.equal(e.get_yield_flag(),0);
  assert.equal(e.resume_message_wait(),0,'completed error cannot resume a second time');
  assert.deepEqual(Buffer.from(raw(stack,20)),frame);assert.deepEqual(shape(),sentinel);guards();
  assert.equal(call(rd(iat('GetLastError'))),1400);
  assert.equal(api('IsWindow',doomed),0);assert.equal(api('IsWindow',main),1);
  assert.equal(rd(count),before);
  deliver(main,main,0x500,21,22);
  assert.equal(api('UnhookWindowsHookEx',hook),1);
  hooked=false;
  // The same resume must keep valid HWND/range queries scoped as well. Posts
  // arrive at the idle seam after the initial scan; no private queue writer.
  onIdle=()=>reenter(()=>{
    assert.equal(api('PostMessageA',main,0x500,11,12),1);
    assert.equal(api('PostMessageA',child,0x501,13,14),1);
    assert.equal(api('PostMessageA',child,0x500,7,8),1);
  });
  const waiting=get(child);assert.equal(waiting.yield,7);assert(waiting.frameUnchanged);
  assert.equal(e.resume_message_wait(),1);assert.equal(e.get_eax(),1);
  assert.equal(e.get_esp()>>>0,stack+20);assert.deepEqual(shape().slice(0,4),[child,0x500,7,8]);
  // Complete the host's ordinary successful resume to the saved return.
  e.set_eip(rd(stack));
  deliver(main,main,0x500,11,12);deliver(child,child,0x501,13,14);
  for(const h of [child,main])assert.equal(api('DestroyWindow',h),1);
  console.log('PASS full module invalid/destroyed HWND: public API, MSG/queue/timer/hardware/hook/ESP');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
