'use strict';
// Guest Win98 keyboard names only. Literal current supported English model;
// no layout, localization or NumLock behavior is inferred by this fixture.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {bootRenderHarness} = require('./render-helper');
const {checkLoadPeEntry} = require('../lib/process-boot');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const {systemOperation} = require('../lib/shared-heap');
const names = [
  [0x01,'Esc'],[0x0e,'Backspace'],[0x0f,'Tab'],[0x1c,'Enter'],[0x1d,'Ctrl'],
  [0x2a,'Shift'],[0x36,'Shift'],[0x38,'Alt'],[0x39,'Space'],[0x3a,'Caps Lock'],
  [0x45,'Num Lock'],[0x46,'Scroll Lock'],
  ...[...'1234567890'].map((s,i)=>[i+2,s]),
  ...[...'QWERTYUIOP'].map((s,i)=>[i+0x10,s]),
  ...[...'ASDFGHJKL'].map((s,i)=>[i+0x1e,s]),
  ...[...'ZXCVBNM'].map((s,i)=>[i+0x2c,s]),
  ...['F1','F2','F3','F4','F5','F6','F7','F8','F9','F10'].map((s,i)=>[i+0x3b,s]),
  [0x57,'F11'],[0x58,'F12'],
  [0x0c,'-'],[0x0d,'='],[0x1a,'['],[0x1b,']'],[0x27,';'],[0x28,"'"],
  [0x29,'`'],[0x2b,'\\'],[0x33,','],[0x34,'.'],[0x35,'/'],
  [0x37,'Num *'],[0x47,'Num 7'],[0x48,'Num 8'],[0x49,'Num 9'],[0x4a,'Num -'],
  [0x4b,'Num 4'],[0x4c,'Num 5'],[0x4d,'Num 6'],[0x4e,'Num +'],[0x4f,'Num 1'],
  [0x50,'Num 2'],[0x51,'Num 3'],[0x52,'Num 0'],[0x53,'Num .'],
  [0,'?'],[0x7f,'?'],[0xff,'?'],
].map(([scan,name])=>[scan<<16,name]);
const extended = [[0x47,'Home'],[0x48,'Up'],[0x49,'Page Up'],[0x4b,'Left'],
  [0x4d,'Right'],[0x4f,'End'],[0x50,'Down'],[0x51,'Page Down'],[0x52,'Insert'],[0x53,'Delete']];
const extMap = new Map(extended);
const variants = [...names,...names.map(([lp,name])=>[lp|0x1000000,extMap.get(lp>>>16)||name])];
const stats={calls:0,queries:0,assertions:0,failures:0,failed:{},exceptions:[],tids:[]};
function eq(label,a,b) {
  stats.assertions++;
  if(!(Buffer.isBuffer(a)?a.equals(b):a===b)) {
    stats.failures++;stats.failed[label]=(stats.failed[label]||0)+1;
    if(stats.failures<=12)console.error(label,{actual:a,expected:b});
  }
}
const word=n=>[n&255,n>>>8&255,n>>>16&255,n>>>24&255];
function read(e,p,n) {const b=Buffer.alloc(n);for(let i=0;i<n;i++)b[i]=e.guest_read8(p+i);return b;}
function put(e,p,b) {for(let i=0;i<b.length;i++)e.guest_write8(p+i,b[i]);}
async function fixture(module,pid) {
  const options={fonts:'none',prebuiltModule:module,width:8,height:8,
    beforeInstantiate(ctx){ctx.sharedHeapOperation=systemOperation;}};
  const h=await bootRenderHarness(options),e=h.exports,peers=[h],allocations=[];
  const pe=makeFixture();new Uint8Array(h.memory.buffer).set(pe,e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length)));e.set_api_log(0);e.set_process_id(pid);
  const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
  const str=s=>{const b=Buffer.from(s+'\0'),p=alloc(b.length);put(e,p,b);return p;};
  const pc=alloc(256),stackArea=alloc(512),stack=stackArea+256,result=alloc(8);
  function call(t,entry,args=[]) {
    const code=[];for(const v of [...args].reverse())code.push(0x68,...word(v));
    code.push(0xba,...word(entry),0xff,0xd2,0xa3,...word(result),0xff,0x05,...word(result+4),0xc3);
    const image=Buffer.alloc(256,0xcc);Buffer.from(code).copy(image);put(t,pc,image);t.invalidate_code_range(pc,256);
    const expected=Buffer.alloc(512,0x6d);put(t,stackArea,expected);t.guest_write32(stack,0);expected.writeUInt32LE(0,256);
    args.forEach((v,i)=>expected.writeUInt32LE(v>>>0,256-args.length*4+i*4));
    expected.writeUInt32LE(pc+5*args.length+7,256-args.length*4-4);
    t.guest_write32(result,0xcccccccc);t.guest_write32(result+4,0);
    const saved={ebx:0x12345678,ebp:0x456789ab,esi:0x23456789,edi:0x3456789a};
    for(const [r,v]of Object.entries(saved))t['set_'+r](v);
    t.set_eax(0x81234567);t.set_esp(stack);t.clear_yield();t.set_eip(pc);
    for(let n=0;n<32&&t.get_eip();n++){t.run(128);assert.equal(t.get_yield_reason(),0,'synchronous call');}
    assert.equal(t.get_eip(),0,'finite x86 continuation');
    eq('stdcall ESP',t.get_esp()>>>0,stack+4);eq('whole caller stack',read(t,stackArea,512),expected);
    for(const [r,v]of Object.entries(saved))eq('preserved '+r,t['get_'+r]()>>>0,v);
    eq('continuation once',t.guest_read32(result+4),1);eq('guest EAX',t.guest_read32(result)>>>0,t.get_eax()>>>0);
    eq('caller code',read(t,pc,256),image);eq('span cursor',t.guest_span_cursor_bytes(),0);
    eq('span overflow',t.guest_span_overflow_count(),0);stats.calls++;return t.get_eax()>>>0;
  }
  const kernel=call(e,e.guest_read32(iat('GetModuleHandleA')),[str('kernel32.dll')]);assert(kernel);
  const user=call(e,e.guest_read32(iat('LoadLibraryA')),[str('user32.dll')]);assert(user);
  const entries={};
  for(const name of ['GetKeyNameTextA','GetKeyNameTextW','GetCurrentThreadId','GetCurrentProcessId',
    'SetLastError','GetLastError','HeapCreate','HeapAlloc','HeapSize','HeapValidate','HeapFree','HeapDestroy','VirtualAlloc','VirtualFree']) {
    entries[name]=call(e,e.guest_read32(iat('GetProcAddress')),[name.startsWith('GetKeyName')?user:kernel,str(name)]);assert(entries[name],name);
  }
  const api=(t,name,...args)=>call(t,entries[name],args);
  const heap=api(e,'HeapCreate',0x04000000,4096,0);assert(heap);
  const shared=api(e,'HeapAlloc',heap,8,128);assert(shared>=0x80000000&&shared<0x81000000);
  const linear=alloc(128),unrelated=alloc(128),virtual=[0x30000000,0x28000000,0x30010000];
  for(const p of virtual)assert.equal(api(e,'VirtualAlloc',p,65536,0x3000,4),p);
  const first=e.guest_to_wasm(virtual[0])>>>0,spacer=e.guest_to_wasm(virtual[1])>>>0,second=e.guest_to_wasm(virtual[2])>>>0;
  assert.equal(spacer,first+65536);assert.notEqual(second,first+65536,'nonaffine output backing');
  const mem=new Uint8Array(h.memory.buffer),decoy=Buffer.alloc(65536,0xd3);put(e,virtual[1],decoy);
  function observe(p,n) {
    const b=Buffer.alloc(n);for(let i=0;i<n;i++) {
      const g=p+i;
      if(g>=0x80000000&&g<0x81000000)b[i]=systemOperation(10,g,1,0,0).value;
      else if(g>=virtual[0]&&g<virtual[0]+65536)b[i]=mem[first+g-virtual[0]];
      else if(g>=virtual[2]&&g<virtual[2]+65536)b[i]=mem[second+g-virtual[2]];
      else b[i]=mem[(g-e.get_image_base()+e.get_guest_base())>>>0];
    }return b;
  }
  const layouts=[['direct',linear],['HEAP_SHARED',shared],['sparse local',virtual[0]+8192]];
  async function thread(tid) {
    if(tid===1)return e;
    const peer=await bootRenderHarness({...options,memory:h.memory});peers.push(peer);
    init(peer.exports,tid);return peer.exports;
  }
  function init(t,tid=16) {
    t.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());t.set_api_log(0);
  }
  function audit(t,phase,full=false,selected=layouts) {
    const tid=api(t,'GetCurrentThreadId');eq('public process ID',api(t,'GetCurrentProcessId'),pid);
    assert.throws(()=>t.guest_to_wasm(shared),/ESHAREDHEAP_LINEAR_ACCESS/);
    assert.throws(()=>t.test_g2w_slow(shared),/ESHAREDHEAP_LINEAR_ACCESS/);
    function query(wide,lp,name,size,kind,p,nullOutput=false) {
      const expected=Buffer.alloc(128,(stats.queries*37+tid)%254+1),guard=Buffer.alloc(128,0xb9);
      const inactive=p===shared?linear:shared;
      put(t,p,expected);put(t,inactive,guard);put(t,unrelated,guard);
      // Re-arm the physically adjacent decoy each query, so every cut detects
      // writes into an unrelated allocation as well as missing output bytes.
      mem.fill(0xd3,spacer,spacer+128);
      assert.deepEqual(observe(p,128),expected,'writable output mapping');
      const copy=size>0&&!nullOutput?name.slice(0,size-1):'';
      if(size>0&&!nullOutput)Buffer.from(copy+'\0',wide?'utf16le':'latin1').copy(expected,16);
      const error=(0xa1230000+tid)>>>0;api(t,'SetLastError',error);
      const allocBefore=t.heap_stat(0),freeBefore=t.heap_stat(1);
      try {eq('return '+kind,api(t,wide?'GetKeyNameTextW':'GetKeyNameTextA',lp,nullOutput?0:p+16,size),copy.length);}
      catch(err) {
        eq('valid output completes '+kind,err.code||err.message,'completed');
        if(stats.exceptions.length<32)stats.exceptions.push({pid,tid,phase,wide,lp,size,kind,error:err.code||err.message});
        t.set_eip(0);t.clear_yield();
      }
      const scratch=wide&&size>0&&!nullOutput?1n:0n;
      eq('scratch allocation lifecycle',t.heap_stat(0)-allocBefore,scratch);
      eq('scratch free lifecycle',t.heap_stat(1)-freeBefore,scratch);
      eq('LastError',api(t,'GetLastError'),error);
      eq('literal output and guards '+kind,observe(p,128),expected);
      eq('inactive allocation',observe(inactive,128),guard);eq('unrelated allocation',observe(unrelated,128),guard);
      eq('physical adjacent decoy',Buffer.from(mem.subarray(spacer,spacer+128)),decoy.subarray(0,128));
      stats.queries++;
    }
    // Branch coverage on ordinary/shared/page-local destinations. Rotate
    // capacity classes on workers; main additionally covers each class/name.
    const cases=full?variants:[[0x460000,'Scroll Lock'],[0x1510000,'Page Down'],[0x1e0000,'A'],[0x440000,'F10'],[0x7f0000,'?']];
    for(const [lp,name]of cases)for(const wide of [false,true])for(const [kind,p]of selected) {
      const sizes=full?new Set([-1,0,1,2,name.length,name.length+1,32]):new Set([0,1,name.length,name.length+1]);
      for(const size of sizes)query(wide,lp,name,size,kind,p);
      query(wide,lp|0xe2000001,name,32,kind,p); // bit25 and irrelevant status bits
      if(full)query(wide,lp|0x02000000,name,32,kind,p); // supported bit25 policy alone
    }
    // Every byte boundary through each output string INCLUDING the NUL and
    // both bytes of each WCHAR. Full main branch sweep; representative workers.
    for(const [lp,name]of cases)for(const wide of [false,true]) {
      for(let cut=0;cut<=(name.length+1)*(wide?2:1);cut++)
        query(wide,lp,name,name.length+1,'nonaffine cut '+cut,virtual[2]-cut-16);
    }
    // Capacity and mapping interaction needs only representative formatter
    // branches, rather than a Cartesian product of every single-letter name.
    if(full)for(const [lp,name]of [[0x460000,'Scroll Lock'],[0x1510000,'Page Down'],
      [0x1d0000,'Ctrl'],[0x440000,'F10'],[0x1e0000,'A'],[0x7f0000,'?']])
      for(const wide of [false,true])for(const size of new Set([-1,0,1,2,name.length]))
        for(let cut=0;cut<=Math.max(1,Math.min(name.length+1,size))*(wide?2:1);cut++)
          query(wide,lp,name,size,'nonaffine capacity cut '+cut,virtual[2]-cut-16);
    // W's existing NULL early return and both nonpositive paths: no policy
    // assertion is invented for A with a positive-size NULL destination.
    for(const size of [-1,0,1,32])query(true,0x460000,'Scroll Lock',size,'W NULL',linear,true);
    for(const size of [-1,0])query(false,0x460000,'Scroll Lock',size,'A NULL nonpositive',linear,true);
    eq('shared size',api(t,'HeapSize',heap,0,shared),128);eq('shared heap valid',api(t,'HeapValidate',heap,0,shared),1);
    eq('whole physical spacer',Buffer.from(mem.subarray(spacer,spacer+65536)),decoy);
    console.log(JSON.stringify({phase,pid,tid,queries:stats.queries,failures:stats.failures}));
  }
  return {e,api,audit,thread,init,linear,shared,observe,close(){
    eq('free shared',api(e,'HeapFree',heap,0,shared),1);eq('destroy shared heap',api(e,'HeapDestroy',heap),1);
    for(const p of [...virtual].reverse())eq('release virtual',api(e,'VirtualFree',p,0,0x8000),1);
    for(const p of allocations.reverse())e.guest_free(p);for(const peer of peers)peer.hostCtx.stopAudio?.();
  }};
}
(async()=>{
  const wasm=fs.readFileSync(process.argv[2]||'build/wine-assembly.wasm');
  stats.moduleSHA256=crypto.createHash('sha256').update(wasm).digest('hex');
  const module=new WebAssembly.Module(wasm),a=await fixture(module,4036);let b;
  try {
    let last;for(let tid=1;tid<=16;tid++) {
      const t=await a.thread(tid);eq('real TID',a.api(t,'GetCurrentThreadId'),tid);stats.tids.push(tid);a.audit(t,'API batch',tid===1);last=t;
    }
    a.init(last);eq('rejoin TID',a.api(last,'GetCurrentThreadId'),16);a.audit(last,'rejoin');
    b=await fixture(module,4037);
    const guard=Buffer.alloc(128,0x5e);put(a.e,a.linear,guard);
    a.api(last,'SetLastError',0x87654321);b.audit(b.e,'separate process');
    eq('private memory isolated',read(a.e,a.linear,128),guard);eq('LastError isolated',a.api(last,'GetLastError'),0x87654321);
    b.audit(b.e,'foreign system heap',false,[['foreign HEAP_SHARED',a.shared]]);
    eq('authority visible from A',a.observe(a.shared,128),b.observe(a.shared,128));
  }finally{b?.close();a.close();}
  console.log(JSON.stringify(stats));assert.equal(stats.failures,0,'whole GetKeyNameTextA/W output API');
  console.log('PASS literal names/branches/capacities/guards/A+W public x86 ABI/TIDs1..16/rejoin/two memories/shared authority/all string byte cuts');
})().catch(err=>{console.error(err.stack||err);process.exitCode=1;});
