'use strict';
// Whole canonical module, generated PE, public imports, actual x86 CALL/RET.
// Host ticks are deterministic; no source replacement/private handler exports.
// Microsoft: PostQuitMessage, WM_QUIT, GetMessageA/W, PeekMessageA/W.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {checkLoadPeEntry} = require('../lib/process-boot');
const {bootRenderHarness} = require('./render-helper');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
let passes=0, failures=0; const failedCases={};
function eq(name, actual, expected) {
  try {assert.deepEqual(actual,expected);passes++;}
  catch {failures++;failedCases[name]=(failedCases[name]||0)+1;if(failures<=32)console.error(name,{actual,expected});}
}
(async()=>{
  const file=process.argv.find(s=>s.endsWith('.wasm'));
  const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+crypto.createHash('sha256').update(bytes).digest('hex'));
  const module=new WebAssembly.Module(bytes);
  async function boot(tid,owner,reload=false) {
    const h=await bootRenderHarness({fonts:'none',prebuiltModule:module,...(owner?{memory:owner.memory}:{}),extraHostOverrides:{get_ticks:()=>12345}});
    const e=h.exports;
    if(owner&&!reload){const m=owner.e;e.init_thread(tid-1,m.get_image_base(),m.get_code_start(),m.get_code_end(),m.get_thunk_base(),m.get_thunk_end(),m.get_num_thunks(),m.get_rsrc_rva());}
    else {const pe=makeFixture();new Uint8Array(h.memory.buffer).set(pe,e.get_staging());checkLoadPeEntry(e.load_pe(pe.length));}
    e.set_api_log(0);assert.equal(e.get_current_thread_id(),tid);
    const raw=(p,n)=>new Uint8Array(h.memory.buffer,e.guest_to_wasm(p)>>>0,n);
    const rd=p=>e.guest_read32(p)>>>0, wr=(p,v)=>e.guest_write32(p,v);
    const guards=[];
    const alloc=n=>{const p=e.guest_alloc(n+32)>>>0;assert(p);raw(p,n+32).fill(0xa6);guards.push([p,p+16+n]);return p+16;};
    const str=s=>{const b=Buffer.from(s+'\0'),p=alloc(b.length);raw(p,b.length).set(b);return p;};
    const caller=alloc(512), stackArea=alloc(16384), stack=stackArea+12288, result=alloc(8), msg=alloc(28);
    const entries={};
    function call(entry,args) {
      const code=[];for(const a of [...args].reverse())code.push(0x68,...word(a));
      code.push(0xb8,...word(entry),0xff,0xd0,0xa3,...word(result),0xff,0x05,...word(result+4),0xc3);
      const image=Buffer.alloc(512,0xcc);Buffer.from(code).copy(image);raw(caller,512).set(image);e.invalidate_code_range(caller,512);
      raw(stackArea,16384).fill(0xa6);wr(stack,0);wr(result,0xcccccccc);wr(result+4,0);
      e.set_esp(stack);e.clear_yield();e.set_eip(caller);
      const saved={ebx:0x13572468,esi:0x87654321,edi:0x76543210,ebp:0x24681357};
      for(const [r,v]of Object.entries(saved))e['set_'+r](v);
      for(let n=0;n<128&&e.get_eip();n++){if(e.get_yield_reason()===15)e.clear_yield();if(e.get_yield_reason())break;e.run(2048);}
      assert.equal(e.get_eip(),0,'public call must finish');assert.equal(e.get_yield_reason(),0,'no terminal/parked post');
      eq('guest continuation once',rd(result+4),1);eq('guest result buffer',rd(result),e.get_eax()>>>0);
      eq('stdcall ESP',e.get_esp(),stack+4);
      for(const [r,v]of Object.entries(saved))eq('nonvolatile '+r,e['get_'+r]()>>>0,v);
      eq('code immutable',Buffer.from(raw(caller,512)),image);
      eq('low stack canary',raw(stackArea,4096).every(b=>b===0xa6),true);
      eq('high stack canary',raw(stack+4,4092).every(b=>b===0xa6),true);
      return rd(result);
    }
    const invoke=(entry,...args)=>call(entry,args);
    const user=invoke(rd(iat('GetModuleHandleA')),str('user32.dll'));
    const kernel=invoke(rd(iat('GetModuleHandleA')),str('kernel32.dll'));
    for(const n of ['PostQuitMessage','PeekMessageA','PeekMessageW','GetMessageA','GetMessageW','PostThreadMessageA','GetQueueStatus','WaitMessage','CreateWindowExA','DestroyWindow','ValidateRect','GetCurrentThreadId','GetCurrentProcessId']){
      entries[n]=invoke(rd(iat('GetProcAddress')),n.startsWith('GetCurrent')?kernel:user,str(n));assert(entries[n],n);
    }
    const api=(n,...args)=>invoke(entries[n],...args);
    const shape=()=>Array.from({length:4},(_,i)=>rd(msg+i*4));
    const peek=(wide=false,remove=1,hwnd=0,min=0,max=0)=>api(wide?'PeekMessageW':'PeekMessageA',msg,hwnd,min,max,remove);
    const get=(wide=false,hwnd=0,min=0,max=0)=>api(wide?'GetMessageW':'GetMessageA',msg,hwnd,min,max);
    const quit=code=>{raw(msg,28).fill(0x7d);const before=Buffer.from(raw(msg,28));api('PostQuitMessage',code);eq('post preserves MSG',Buffer.from(raw(msg,28)),before);eq('explicit quit diagnostic',e.get_quit_flag(),2);eq('quit ready without consumption',e.has_pending_message(),1);eq('repeat readiness retains quit',e.has_pending_message(),1);};
    function checkQuit(label,code){eq(label,shape(),[0,0x12,code>>>0,0]);}
    function canaries(){for(const [p,q]of guards)for(const edge of [p,q])eq('allocation canary',raw(edge,16).every(b=>b===0xa6),true);}
    return {e,memory:h.memory,api,peek,get,quit,shape,checkQuit,canaries,msg,str,raw};
  }
  const a=await boot(1);a.e.set_process_id(3936);
  const threads=[a];for(let tid=2;tid<=16;tid++)threads.push(await boot(tid,a));
  // Distinct simultaneously pending codes, using real 1-based public TIDs.
  for(const [i,t]of threads.entries()){
    eq('real TID',t.api('GetCurrentThreadId'),i+1);eq('real PID',t.api('GetCurrentProcessId'),3936);
    t.quit((0x91820000+i)>>>0);
  }
  for(const [i,t]of threads.entries()){
    eq('initial no remove',t.peek(false,0),1);t.checkQuit('isolated full-width code',0x91820000+i);
    eq('wide no remove',t.peek(true,0,-1,0x900,0x900),1);t.checkQuit('retained code',0x91820000+i);
    eq('GetMessage quit BOOL',t.get(i%2!==0,-1,0x500,0x600),0);t.checkQuit('get retained code',0x91820000+i);
    eq('removed exactly once',t.peek(),0);eq('status empty',t.api('GetQueueStatus',0x108),0);
  }
  // Zero, signed, high-word-only and mixed values across every retrieval API,
  // selectors, nonmatching message filters and repeated PM_NOREMOVE.
  for(const t of threads)for(const code of [0,1,0x10000,0x7fffffff,0x80000000,0xffffffff,0x89abcdef])for(const mode of [0,1,2,3]){
    t.quit(code);
    eq('new quit categories',t.api('GetQueueStatus',0x108),0x01080108);
    eq('old quit categories',t.api('GetQueueStatus',0x108),0x01080000);
    eq('noremove A',t.peek(false,0,0,0x600,0x6ff),1);t.checkQuit('A retained payload',code);
    eq('noremove W',t.peek(true,0,-1,0x100,0x100),1);t.checkQuit('W retained payload',code);
    eq('no-remove leaves current',t.api('GetQueueStatus',0x108),0x01080000);
    eq('remove return',mode<2?t.peek(mode===1,1,-1,0x400,0x500):t.get(mode===3,0,0x400,0x500),mode<2?1:0);
    t.checkQuit('final payload',code);eq('no duplicate',t.peek(),0);eq('removed queue categories',t.api('GetQueueStatus',0x108),0);
  }
  // Actual queue controls, no quit-versus-post ordering assertion: only inspect
  // the retained ordinary message after a sole quit has been removed.
  for(const t of threads){
    t.quit(0xa1234567);eq('post ordinary behind pending quit',t.api('PostThreadMessageA',t.api('GetCurrentThreadId'),0x712,0x11223344,0x88776655),1);
    // Remove quit while ordinary message is excluded by a different filter.
    eq('filtered quit retrieval',t.peek(false,1,-1,0x780,0x780),1);t.checkQuit('filtered quit code',0xa1234567);
    eq('ordinary survives quit',t.peek(),1);eq('ordinary payload',t.shape(),[0,0x712,0x11223344,0x88776655]);eq('ordinary removed',t.peek(),0);
  }
  // A new explicit quit wakes WaitMessage without terminating guest execution
  // or consuming the message. There is only one pending quit per lifecycle.
  for(const t of threads){t.quit(0xface0123);eq('new quit wakes WaitMessage',t.api('WaitMessage'),1);eq('wait leaves quit',t.peek(),1);t.checkQuit('wait retained exit code',0xface0123);}
  // Rejoin a new canonical instance over the same process memory and TID.
  // Only the replacement executes this thread after handoff.
  const last=threads[15];last.quit(0xfedcba98);
  const r=await boot(16,a);threads[15]=r;
  eq('rejoined pending no remove',r.peek(true,0),1);r.checkQuit('rejoin payload',0xfedcba98);
  eq('rejoin remove',r.peek(false,1),1);r.checkQuit('rejoin consumed code',0xfedcba98);eq('rejoin empty',r.peek(),0);
  // Normal host thread-lifetime boundary (used by ThreadManager on exit and
  // slot reuse), supplementary to the public guest ABI assertions above.
  r.quit(0xaabbccdd);a.quit(0x10203040);
  a.e.reset_thread_message_queue(16);
  const reused=await boot(16,a);threads[15]=reused;
  eq('new lifetime does not inherit quit',reused.peek(),0);eq('new lifetime status empty',reused.api('GetQueueStatus',0x108),0);
  eq('reset isolates other thread',a.peek(),1);a.checkQuit('other code survives reset',0x10203040);
  reused.quit(0xabcdef01);eq('new lifetime fresh quit',reused.peek(true),1);reused.checkQuit('new lifetime fresh code',0xabcdef01);
  // Live HWND selector still receives the windowless quit. DestroyWindow alone
  // must not masquerade as an explicit quit in a PeekMessage game loop (RCT).
  const hwnd=a.api('CreateWindowExA',0,a.str('STATIC'),a.str('quit batch'),0x90000000,0,0,40,30,0,0,0x400000,0);assert(hwnd);
  for(let n=0;n<64;n++){a.api('ValidateRect',hwnd,0);if(!a.peek())break;assert(n<63);}
  a.quit(0x80001234);eq('live HWND filter quit',a.peek(true,0,hwnd,0x600,0x600),1);a.checkQuit('windowless live selector',0x80001234);
  eq('destroy while explicit quit pending',a.api('DestroyWindow',hwnd),1);
  eq('pending survives window destruction',a.peek(),1);a.checkQuit('destruction preserves code',0x80001234);
  eq('destroy marker is not explicit peek quit',a.peek(),0);
  a.quit(0xf2345678);
  const replacement=a.api('CreateWindowExA',0,a.str('STATIC'),a.str('replacement'),0x90000000,0,0,40,30,0,0,0x400000,0);assert(replacement);
  eq('GetMessage live HWND ignores range',a.get(true,replacement,0x700,0x700),0);a.checkQuit('creation preserves explicit quit',0xf2345678);
  a.api('DestroyWindow',replacement);eq('recreated teardown not explicit',a.peek(false,1,0,0x12,0x12),0);
  // Independent processes, then loader reset on the same memory with pending
  // quit. New rows must not refer into the old heap or expose its exit code.
  const b=await boot(1);b.e.set_process_id(3937);
  a.quit(0x13579bdf);b.quit(0x2468ace0);
  eq('process A quit',a.peek(),1);a.checkQuit('process A payload',0x13579bdf);
  eq('process B quit',b.get(true),0);b.checkQuit('process B payload',0x2468ace0);b.canaries();
  for(const t of threads)t.canaries();
  a.quit(0xdeadbeef);
  const fresh=await boot(1,a,true);
  eq('reload diagnostic rejects old heap',fresh.e.get_quit_flag(),0);
  eq('reload pending gone',fresh.peek(),0);eq('reload categories empty',fresh.api('GetQueueStatus',0x108),0);
  fresh.quit(0x1234abcd);eq('reload fresh quit',fresh.get(),0);fresh.checkQuit('reload code',0x1234abcd);fresh.canaries();
  console.log(JSON.stringify({passes,failures,threads:16,failedCases}));if(failures)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
