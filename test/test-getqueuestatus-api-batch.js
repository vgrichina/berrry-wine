'use strict';
// Public x86 calls against the entire canonical module. Host FIFO and clock
// are deterministic input/time seams. No WAT replacements or private exports.
// Oracle: Microsoft GetQueueStatus, PeekMessage and WaitMessage contracts.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
let passes = 0, failures = 0; const failedCases = {};
function check(label, actual, expected) {
  try { assert.deepEqual(actual, expected); passes++; }
  catch { failedCases[label] = (failedCases[label] || 0) + 1; failures++; if (failures <= 40) console.error('FAIL', label, {actual, expected}); }
}
(async () => {
  const file = process.argv.find(s => s.endsWith('.wasm'));
  const bytes = file ? fs.readFileSync(file) : require('./compile-src').compileSrcWasm();
  console.log('module SHA256=' + crypto.createHash('sha256').update(bytes).digest('hex'));
  const module = new WebAssembly.Module(bytes);
  let ticks = 100;
  async function instance(tid, owner, reload=false) {
    const fifo = []; let current;
    const h = await bootRenderHarness({fonts:'none', prebuiltModule:module,
      ...(owner ? {memory:owner.memory} : {}), extraHostOverrides:{
        get_ticks:()=>ticks, check_input:()=>{ current=fifo.shift(); return current ? (current.wp << 16) | current.msg : 0; },
        check_input_hwnd:()=>0, check_input_lparam:()=>0x12340001,
      }});
    const e = h.exports;
    if (owner && !reload) { const m=owner.e; e.init_thread(tid-1,m.get_image_base(),m.get_code_start(),m.get_code_end(),m.get_thunk_base(),m.get_thunk_end(),m.get_num_thunks(),m.get_rsrc_rva()); }
    else { const pe=makeFixture(); new Uint8Array(h.memory.buffer).set(pe,e.get_staging()); checkLoadPeEntry(e.load_pe(pe.length)); }
    e.set_api_log(0); assert.equal(e.get_current_thread_id(),tid);
    const guards=[], images=[];
    const raw=(p,n)=>new Uint8Array(h.memory.buffer,e.guest_to_wasm(p)>>>0,n);
    const alloc=n=>{const p=e.guest_alloc(n+32)>>>0;assert(p);raw(p,n+32).fill(0xa5);guards.push([p,p+16+n]);return p+16;};
    const wr=(p,v)=>e.guest_write32(p,v), rd=p=>e.guest_read32(p)>>>0;
    const input=b=>{const p=alloc(b.length);raw(p,b.length).set(b);return p;};
    const str=s=>input(Buffer.from(s+'\0'));
    const code=b=>{const p=input(b);images.push([p,Buffer.from(b)]);return p;};
    const stackBase=alloc(12288), stack=stackBase+8192, caller=alloc(512), continued=alloc(4);
    wr(continued,0);
    const continuation=code([0xff,0x05,...u32(continued),0xc3]);
    const entries={};
    function start(entry,args) {
      const body=[]; for(const v of [...args].reverse())body.push(0x68,...u32(v));
      body.push(0xba,...u32(entry),0xff,0xd2,0xba,...u32(continuation),0xff,0xe2);
      const image=Buffer.alloc(512,0xcc);Buffer.from(body).copy(image);raw(caller,512).set(image);e.invalidate_code_range(caller,512);
      raw(stackBase,12288).fill(0xa5);wr(stack,0);const n=rd(continued);
      e.set_esp(stack);e.clear_yield();e.set_eip(caller);
      const saved={ebx:0x13572468,esi:0x24681357,edi:0x34567890,ebp:0x45678901};
      for(const [reg,v] of Object.entries(saved))e['set_'+reg](v);
      function finish() {
        check('finite public return TID'+tid,[e.get_eip(),e.get_yield_reason()],[0,0]);
        assert.equal(e.get_eip(),0,'failed call must close');assert.equal(e.get_yield_reason(),0);
        check('stdcall cleanup',e.get_esp(),stack+4);check('guest continuation once',rd(continued),n+1);
        for(const [reg,v] of Object.entries(saved))check(reg,e['get_'+reg]()>>>0,v);
        check('caller immutable',Buffer.from(raw(caller,512)),image);
        if(entry===entries.GetQueueStatus)check('GetQueueStatus argument frame',Buffer.from(raw(stack-4-args.length*4,4+args.length*4)),Buffer.from([caller+args.length*5+7,...args].flatMap(u32)));
        check('lower stack canary',raw(stackBase,4096).every(b=>b===0xa5),true);
        check('upper stack canary',raw(stack+4,4092).every(b=>b===0xa5),true);
        return e.get_eax()>>>0;
      }
      for(let i=0;i<128 && e.get_eip();i++){if(e.get_yield_reason()===15)e.clear_yield();if(e.get_yield_reason())break;e.run(2048);}
      return {finish,n};
    }
    const invoke=(entry,...args)=>start(entry,args).finish();
    const user=invoke(rd(iat('GetModuleHandleA')),str('user32.dll'));
    const kernel=invoke(rd(iat('GetModuleHandleA')),str('kernel32.dll'));
    for(const n of ['GetQueueStatus','PostMessageA','PostThreadMessageA','PostThreadMessageW','PeekMessageA','PeekMessageW','GetMessageA','GetMessageW','WaitMessage','MsgWaitForMultipleObjectsEx','PostQuitMessage','SetTimer','KillTimer','RegisterHotKey','UnregisterHotKey','CreateWindowExA','DestroyWindow','ValidateRect','InvalidateRect','SendMessageA','GetCurrentThreadId','GetCurrentProcessId']) {
      entries[n]=invoke(rd(iat('GetProcAddress')),n.startsWith('GetCurrent')?kernel:user,str(n));assert(entries[n],n);
    }
    const api=(n,...a)=>invoke(entries[n],...a);
    const msg=alloc(28);
    const peek=(remove=1,min=0,max=0,wide=false)=>api(wide?'PeekMessageW':'PeekMessageA',msg,0,min,max,remove);
    const status=mask=>{const before=Buffer.from(raw(msg,28));const r=api('GetQueueStatus',mask);check('GetQueueStatus preserves MSG',Buffer.from(raw(msg,28)),before);return r;};
    const post=(id=0x512,wp=0x98765432,lp=0x76543210)=>check('post BOOL',api('PostMessageA',0,id,wp,lp),1);
    const shape=()=>Array.from({length:4},(_,i)=>rd(msg+i*4));
    function cleanup(){for(const [a,b] of guards)for(const p of [a,b])check('allocation perimeter',raw(p,16).every(v=>v===0xa5),true);for(const [p,b]of images)check('guest callback immutable',Buffer.from(raw(p,b.length)),b);}
    return {e,memory:h.memory,api,status,post,peek,shape,fifo,start,entries,rd,wr,alloc,str,code,msg,cleanup};
  }
  const a=await instance(1); a.e.set_process_id(3916);
  // Every supported Win98 flag and aggregate combination, including zero,
  // observes only selected bits; an unchanged message stays currently queued.
  for(let mask=0;mask<0x200;mask++) {
    a.post();check('empty MSG not needed',a.status(0),0);
    check('fresh post mask '+mask,a.status(mask),(((mask&0x108)<<16)|(mask&0x108))>>>0);
    check('repeat high only '+mask,a.status(mask),((mask&0x108)<<16)>>>0);
    check('unselected post bits survive '+mask,a.status(0x108),((0x108<<16)|(0x108&~mask))>>>0);
    check('retained post',a.peek(),1);check('post payload',a.shape(),[0,0x512,0x98765432,0x76543210]);
    check('empty all flags',a.status(0x1ff),0);
  }
  // Filtered PM_NOREMOVE clears POST but preserves ALLPOST. A/W both select
  // the retained FIFO, without treating its suffix as newly added.
  for(const wide of [false,true]) {
    a.post();check('filtered miss',a.peek(0,0x600,0x600,wide),0);
    check('filtered post observation',a.status(0x108),0x01080100);
    check('matching no remove',a.peek(0,0x512,0x512,wide),1);
    check('noremove high only',a.status(0x108),0x01080000);
    check('remove retained',a.peek(),1);
    a.post();a.post(0x513,21,22);
    check('filtered GetMessage',a.api(wide?'GetMessageW':'GetMessageA',a.msg,0,0x512,0x512),1);
    check('GetMessage filtered observes POST only',a.status(0x108),0x01080100);
    check('GetMessage retained suffix',a.peek(),1);check('suffix payload',a.shape(),[0,0x513,21,22]);
    a.post();check('unfiltered no remove',a.peek(0,0,0,wide),1);
    check('unfiltered observes both',a.status(0x108),0x01080000);a.peek();
  }
  const threads=[a];
  for(let tid=2;tid<=16;tid++)threads.push(await instance(tid,a));
  for(const [i,t] of threads.entries()) {
    const tid=i+1;check('actual public PID',t.api('GetCurrentProcessId'),3916);check('actual public TID',t.api('GetCurrentThreadId'),tid);
    const sender=threads[(i+7)%16];
    check('cross-thread post',sender.api(i%2?'PostThreadMessageW':'PostThreadMessageA',tid,0x520+tid,tid,~tid),1);
    check('owner only first',t.status(0x108),0x01080108);
    check('other queue empty',sender.status(0x108),0);
    check('owner high stays',t.status(0x108),0x01080000);
    check('owner receives',t.peek(),1);check('owner payload',t.shape(),[0,0x520+tid,tid,(~tid)>>>0]);
    // Real thread timers: readiness before retrieval, observation, maturity,
    // PM_NOREMOVE generation and KillTimer's already-generated retention.
    const timer=t.api('SetTimer',0,91,100,0);assert(timer);
    check('timer before due',t.status(0x10),0);ticks+=101;
    check('timer due first',t.status(0x10),0x00100010);
    check('timer still due',t.status(0x10),0x00100000);
    check('other timer not owned',sender.status(0x10),0);
    const later=t.api('SetTimer',0,92,200,0);assert(later);ticks+=201;
    check('independent due timer new while first unread',t.status(0x10),0x00100010);
    check('independent periods observed',t.status(0x10),0x00100000);
    check('kill second timer',t.api('KillTimer',0,later),1);
    check('timer no remove',t.peek(0,0x113,0x113),1);
    check('timer shape',t.shape(),[0,0x113,timer,0]);
    check('kill timer',t.api('KillTimer',0,timer),1);
    check('generated timer retained class',t.status(0x1ff),0x00100000);
    check('generated timer removed',t.peek(),1);check('timer gone',t.status(0x1ff),0);
    for(const [msg,bit,wp]of [[0x100,1,65],[0x101,1,65],[0x104,1,65],[0x105,1,65],[0x200,2,0],[0x201,4,1],[0x202,4,0],[0x204,4,2],[0x205,4,0],[0x207,4,16],[0x208,4,0],[0x203,4,1],[0x206,4,2],[0x209,4,16],[0x20a,4,120],[0x20b,4,32],[0x20c,4,0],[0x20d,4,32],[0x20e,4,120]]) {
      t.fifo.push({msg,wp});check('unrelated mask leaves input',t.status(0x108),0);
      check('input first '+msg,t.status(bit),((bit<<16)|bit)>>>0);
      check('input repeat',t.status(bit),bit<<16);check('input retained',t.peek(),1);
      check('input message',t.shape(),[0,msg,wp,0x12340001]);check('input gone',t.status(0x1ff),0);
    }
    check('register hotkey',t.api('RegisterHotKey',0,77,0,0x72),1);
    t.fifo.push({msg:0x100,wp:0x72});
    check('hotkey first',t.status(0x80),0x00800080);check('hotkey retained',t.status(0x80),0x00800000);
    check('hotkey peek',t.peek(),1);check('hotkey payload',t.shape(),[0,0x312,77,0x00720000]);
    check('unregister hotkey',t.api('UnregisterHotKey',0,77),1);
    check('no phantom after hotkey',t.status(0x1ff),0);
  }
  // FIFO overflow, selected-mask acknowledgement and no-remove retention.
  for(let i=0;i<80;i++)a.post(0x600+i,i,i+1);
  check('overflow first',a.status(0x108),0x01080108);check('overflow observed',a.status(0x108),0x01080000);
  a.post(0x700,81,82);check('post during unread backlog',a.status(0x108),0x01080108);
  for(let i=0;i<81;i++){check('overflow remove',a.peek(),1);check('overflow FIFO',a.shape(),i<80?[0,0x600+i,i,i+1]:[0,0x700,81,82]);}
  a.api('PostQuitMessage',0);check('quit first',a.status(0x108),0x01080108);check('quit observed',a.status(0x108),0x01080000);
  check('quit remove',a.peek(),1);check('quit payload',a.shape().slice(0,3),[0,0x12,0]);
  // Live HWND paint belongs to its actual creating thread, including TID16.
  for(const [i,t] of threads.entries()) {
    const hwnd=t.api('CreateWindowExA',0,t.str('STATIC'),t.str('queue status'),0x90000000,0,0,40,30,0,0,0x400000,0);assert(hwnd);
    t.api('ValidateRect',hwnd,0);
    let drained=false;for(let i=0;i<64;i++){if(!t.peek()){drained=true;break;}t.api('ValidateRect',hwnd,0);}assert(drained);
    t.status(0x1ff);
    check('invalidate',t.api('InvalidateRect',hwnd,0,0),1);
    check('paint first',t.status(0x20),0x00200020);check('paint repeat',t.status(0x20),0x00200000);
    check('foreign paint absent',(t===a?threads[15]:a).status(0x20),0);
    check('validate',t.api('ValidateRect',hwnd,0),1);check('paint gone',t.status(0x20),0);
    // A real public SendMessage parks its actual sending instance. The two
    // scheduler notification exports are the normal host delivery boundary;
    // no fabricated pending flag is tested without a parked sender/payload.
    const sender=threads[(i+7)%16];
    const send=sender.start(sender.entries.SendMessageA,[hwnd,0x0e,0,0]);
    check('sender parks',sender.e.get_yield_reason(),10);
    check('send destination TID',sender.e.get_send_target_tid(),i+1);
    check('send retained payload',[sender.e.get_send_hwnd()>>>0,sender.e.get_send_msg(),sender.e.get_send_wparam(),sender.e.get_send_lparam()],[hwnd,0x0e,0,0]);
    t.e.set_incoming_send_pending(1);
    check('pending remote send',t.status(0x40),0x00400040);
    check('pending remote send old',t.status(0x40),0x00400000);
    t.e.set_incoming_send_pending(0);
    check('native owner dispatch',t.e.thread_send_begin(hwnd,0x0e,0,0),0);
    const answer=t.e.get_eax();check('native reply',answer,'queue status'.length);
    sender.e.complete_thread_send(answer);
    for(let n=0;n<16&&sender.e.get_eip();n++)sender.e.run(2048);
    check('public send result',send.finish(),'queue status'.length);
    check('send no longer pending',t.status(0x40),0);
    check('local SendMessage result',t.api('SendMessageA',hwnd,0x0e,0,0),'queue status'.length);
    check('local send does not queue',t.status(0x40),0);
    check('destroy',t.api('DestroyWindow',hwnd),1);
  }
  // WaitMessage sees a zero-mask query as unobserved, and a selected query as
  // old. A fresh public post wakes the parked call once with no consumption.
  a.post();a.status(0);check('zero mask leaves WaitMessage wake',a.api('WaitMessage'),1);a.peek();
  a.post();a.status(0x108);
  const parked=a.start(a.entries.WaitMessage,[]);
  const waitSP=a.e.get_esp(), waitReturn=a.rd(waitSP);
  check('observed post parks',a.e.get_yield_reason(),7);
  check('stale scheduler probe',a.e.has_pending_message(),0);
  check('fresh other-thread public post',threads[15].api('PostThreadMessageA',1,0x799,71,72),1);
  check('fresh scheduler probe',a.e.has_pending_message(),1);check('probe does not consume',a.e.has_pending_message(),1);
  check('resume wait',a.e.resume_message_wait(),1);
  a.e.set_eip(waitReturn);
  for(let i=0;i<16&&a.e.get_eip();i++)a.e.run(2048);
  check('wait continuation',parked.finish(),1);a.peek();a.peek();
  // Back-to-back quits establish that removal retires an observation even
  // if the application does not issue an intervening empty status query.
  for(let i=0;i<2;i++){a.api('PostQuitMessage',0);check('fresh quit lifecycle',a.status(0x108),0x01080108);a.peek();}
  for(const t of threads)t.cleanup();
  // Reinitialize a real thread instance without replacing process memory.
  const r=threads[15], m=a.e;
  a.api('PostThreadMessageA',16,0x771,101,102);
  r.e.init_thread(15,m.get_image_base(),m.get_code_start(),m.get_code_end(),m.get_thunk_base(),m.get_thunk_end(),m.get_num_thunks(),m.get_rsrc_rva());
  check('same-process rejoin preserves queue newness',r.status(0x108),0x01080108);
  check('rejoined queue payload',r.peek(),1);check('rejoined message',r.shape(),[0,0x771,101,102]);
  // A separate guest process has its own memory, PID, queue and observations.
  const b=await instance(1);b.e.set_process_id(3917);
  check('actual separate PID',b.api('GetCurrentProcessId'),3917);
  a.post(0x780,51,52);b.post(0x781,53,54);
  check('process A new',a.status(0x108),0x01080108);
  check('process B new independently',b.status(0x108),0x01080108);
  check('process A own payload',a.peek(),1);check('A payload',a.shape(),[0,0x780,51,52]);
  check('process B own payload',b.peek(),1);check('B payload',b.shape(),[0,0x781,53,54]);b.cleanup();
  // Reload the main process on the same module/memory. Old lazily allocated
  // status rows must not point into the newly reset guest heap.
  const reload=await instance(1,a,true);
  const heap=[];for(let i=0;i<32;i++){const p=reload.alloc(96);for(let n=0;n<96;n++)reload.e.guest_write8(p+n,0x6d);heap.push(p);}
  reload.post(0x782,55,56);check('reload fresh category',reload.status(0x108),0x01080108);check('reload retrieve',reload.peek(),1);
  for(const p of heap)check('reload heap canary',Array.from({length:96},(_,n)=>reload.e.guest_read8(p+n)).every(v=>v===0x6d),true);
  reload.cleanup();
  console.log(JSON.stringify({passes,failures,threads:16,failedCases}));
  if(failures)process.exitCode=1;
})().catch(err=>{console.error(err.stack||err);process.exitCode=1;});
