'use strict';
// Current emulator CPINFO contract, through public guest x86 calls. These
// literals preserve the existing legacy 18-byte / UTF 20-byte write policies;
// they do not extend the claimed Windows behavior of unspecified padding.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {bootRenderHarness} = require('./render-helper');
const {checkLoadPeEntry} = require('../lib/process-boot');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const {systemOperation} = require('../lib/shared-heap');
const authority = ctx => {ctx.sharedHeapOperation = systemOperation;};
const literals = new Map([
  [1252, Buffer.from([1,0,0,0,63,0,0,0,0,0,0,0,0,0,0,0,0,0])],
  [437, Buffer.from([1,0,0,0,63,0,0,0,0,0,0,0,0,0,0,0,0,0])],
  [932, Buffer.from([2,0,0,0,63,0,129,159,224,252,0,0,0,0,0,0,0,0])],
  [936, Buffer.from([2,0,0,0,63,0,129,254,0,0,0,0,0,0,0,0,0,0])],
  [949, Buffer.from([2,0,0,0,63,0,129,254,0,0,0,0,0,0,0,0,0,0])],
  [950, Buffer.from([2,0,0,0,63,0,129,254,0,0,0,0,0,0,0,0,0,0])],
  [1361, Buffer.from([2,0,0,0,63,0,132,211,216,222,224,249,0,0,0,0,0,0])],
  [65000, Buffer.from([5,0,0,0,63,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0])],
  [65001, Buffer.from([4,0,0,0,63,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0])],
]);
const legacy = [1252,437,932,936,949,950,1361];
for(const [cp,b] of literals) assert.equal(b.length,cp>=65000?20:18);
const stats = {calls:0,queries:0,assertions:0,failures:0,failed:{},exceptions:[],tids:[]};
function eq(label,actual,expected) {
  stats.assertions++;
  if(!(Buffer.isBuffer(actual)?actual.equals(expected):actual===expected)) {
    stats.failures++;stats.failed[label]=(stats.failed[label]||0)+1;
    if(stats.failures<=12)console.error(label,{actual,expected});
  }
}
const word=n=>[n&255,n>>>8&255,n>>>16&255,n>>>24&255];
const read=(e,p,n)=>{
  const b=Buffer.alloc(n);let i=0;
  for(;i+4<=n;i+=4)b.writeUInt32LE(e.guest_read32(p+i)>>>0,i);
  for(;i<n;i++)b[i]=e.guest_read8(p+i);
  return b;
};
const put=(e,p,b)=>{
  let i=0;for(;i+4<=b.length;i+=4)e.guest_write32(p+i,b.readUInt32LE(i));
  for(;i<b.length;i++)e.guest_write8(p+i,b[i]);
};
async function processFixture(module,pid) {
  const h=await bootRenderHarness({fonts:'none',prebuiltModule:module,beforeInstantiate:authority,width:8,height:8});
  const e=h.exports,peers=[h],allocations=[];
  const pe=makeFixture();new Uint8Array(h.memory.buffer).set(pe,e.get_staging());
  assert.ok(checkLoadPeEntry(e.load_pe(pe.length)));e.set_api_log(0);e.set_process_id(pid);
  const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
  const str=s=>{const b=Buffer.from(s+'\0'),p=alloc(b.length);put(e,p,b);return p;};
  const pc=alloc(256),stackArea=alloc(4096),stack=stackArea+2048,result=alloc(8);
  function call(t,entry,args=[]) {
    const code=[];for(const v of [...args].reverse())code.push(0x68,...word(v));
    code.push(0xba,...word(entry),0xff,0xd2,0xa3,...word(result),0xff,0x05,...word(result+4),0xc3);
    const image=Buffer.alloc(256,0xcc);Buffer.from(code).copy(image);put(t,pc,image);t.invalidate_code_range(pc,256);
    const expected=Buffer.alloc(4096,0x6d);put(t,stackArea,expected);t.guest_write32(stack,0);
    expected.writeUInt32LE(0,2048);
    args.forEach((v,i)=>expected.writeUInt32LE(v>>>0,2048-args.length*4+i*4));
    expected.writeUInt32LE(pc+5*args.length+7,2048-args.length*4-4);
    t.guest_write32(result,0xcccccccc);t.guest_write32(result+4,0);
    const saved={ebx:0x12345678,ebp:0x456789ab,esi:0x23456789,edi:0x3456789a};
    for(const [r,v]of Object.entries(saved))t['set_'+r](v);
    t.set_eax(0x81234567);t.set_esp(stack);t.clear_yield();t.set_eip(pc);
    for(let n=0;n<32&&t.get_eip();n++){t.run(128);assert.equal(t.get_yield_reason(),0,'synchronous call');}
    assert.equal(t.get_eip(),0,'finite x86 continuation');
    eq('stdcall ESP',t.get_esp()>>>0,stack+4);eq('whole caller stack',read(t,stackArea,4096),expected);
    for(const [r,v]of Object.entries(saved))eq('callee preserved '+r,t['get_'+r]()>>>0,v);
    eq('continuation once',t.guest_read32(result+4),1);
    eq('guest EAX store',t.guest_read32(result)>>>0,t.get_eax()>>>0);
    eq('caller code guards',read(t,pc,256),image);
    eq('span cursor',t.guest_span_cursor_bytes(),0);eq('span overflow',t.guest_span_overflow_count(),0);
    stats.calls++;return t.get_eax()>>>0;
  }
  const kernel=call(e,e.guest_read32(iat('GetModuleHandleA')),[str('kernel32.dll')]);assert(kernel);
  const entries={};
  for(const name of ['GetCPInfo','GetCurrentThreadId','GetCurrentProcessId','SetLastError','GetLastError',
    'HeapCreate','HeapAlloc','HeapSize','HeapValidate','HeapFree','HeapDestroy','VirtualAlloc','VirtualFree',
    'GetACP','GetConsoleOutputCP','SetConsoleOutputCP']) {
    entries[name]=call(e,e.guest_read32(iat('GetProcAddress')),[kernel,str(name)]);assert(entries[name],name);
  }
  // Verify resolver identity independently against the public PE export table.
  const nt=kernel+(e.guest_read32(kernel+0x3c)>>>0);assert.equal(e.guest_read32(nt),0x4550);
  const dir=kernel+(e.guest_read32(nt+120)>>>0),count=e.guest_read32(dir+24)>>>0;
  assert(count>0&&count<4096);let publicEntry=0;
  for(let i=0;i<count;i++) {
    const p=kernel+(e.guest_read32(kernel+(e.guest_read32(dir+32)>>>0)+4*i)>>>0);
    let name='';for(let j=0;j<128;j++){const c=e.guest_read8(p+j);if(!c)break;name+=String.fromCharCode(c);}
    if(name==='GetCPInfo') {
      const p=kernel+(e.guest_read32(dir+36)>>>0)+2*i;
      const ordinal=e.guest_read8(p)|(e.guest_read8(p+1)<<8);
      publicEntry=kernel+(e.guest_read32(kernel+(e.guest_read32(dir+28)>>>0)+4*ordinal)>>>0);break;
    }
  }
  assert.equal(entries.GetCPInfo,publicEntry,'actual public KERNEL32 export');
  const api=(t,name,...args)=>call(t,entries[name],args);
  const heap=api(e,'HeapCreate',0x04000000,4096,0);assert(heap);
  const shared=api(e,'HeapAlloc',heap,8,96);assert(shared>=0x80000000&&shared<0x81000000);
  assert.equal(api(e,'HeapSize',heap,0,shared),96);assert.equal(api(e,'HeapValidate',heap,0,shared),1);
  const linear=alloc(96),unrelated=alloc(96),virtual=[];
  for(const p of [0x30000000,0x28000000,0x30010000]) {
    assert.equal(api(e,'VirtualAlloc',p,65536,0x3000,4),p);virtual.push(p);
  }
  const first=e.guest_to_wasm(virtual[0])>>>0,spacer=e.guest_to_wasm(virtual[1])>>>0,second=e.guest_to_wasm(virtual[2])>>>0;
  assert.equal(spacer,first+65536);assert.notEqual(second,first+65536,'nonaffine output backing');
  // Output inspection bypasses guest load helpers: actual authority byte reads
  // for shared memory, and an independently recorded physical map otherwise.
  const mem=new Uint8Array(h.memory.buffer);
  function observe(p,n) {
    const b=Buffer.alloc(n);
    for(let i=0;i<n;i++) {
      const g=p+i;
      if(g>=0x80000000&&g<0x81000000)b[i]=systemOperation(10,g,1,0,0).value;
      else if(g>=virtual[0]&&g<virtual[0]+65536)b[i]=mem[first+g-virtual[0]];
      else if(g>=virtual[2]&&g<virtual[2]+65536)b[i]=mem[second+g-virtual[2]];
      else b[i]=mem[(g-e.get_image_base()+e.get_guest_base())>>>0];
    }
    return b;
  }
  const decoy=Buffer.alloc(65536,0xd3);put(e,virtual[1],decoy);
  const layouts=[['linear',linear],['HEAP_SHARED',shared],['sparse-page-local',virtual[0]+8192],
    ...Array.from({length:21},(_,i)=>['nonaffine-cut-'+i,virtual[2]-i-16])];
  const init=t=>{t.init_thread(15,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),
    e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());t.set_api_log(0);};
  async function thread(tid) {
    if(tid===1)return e;
    const peer=await bootRenderHarness({fonts:'none',prebuiltModule:module,beforeInstantiate:authority,memory:h.memory,width:8,height:8});
    peers.push(peer);const t=peer.exports;
    t.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());
    t.set_api_log(0);return t;
  }
  function audit(t,phase,selected=layouts) {
    const tid=api(t,'GetCurrentThreadId');eq('public process ID',api(t,'GetCurrentProcessId'),pid);
    assert.throws(()=>t.guest_to_wasm(shared),/ESHAREDHEAP_LINEAR_ACCESS/);
    assert.throws(()=>t.test_g2w_slow(shared),/ESHAREDHEAP_LINEAR_ACCESS/);
    function query(cp,resolved,kind,p,nullOutput=false) {
      const poison=(stats.queries*37+tid)%254+1,expected=Buffer.alloc(96,poison);
      const inactive=p===shared?linear:shared,guard=Buffer.alloc(96,0xb9);
      put(t,p,expected);put(t,inactive,guard);put(t,unrelated,guard);
      assert.deepEqual(observe(p,96),expected,'mapping is writable');
      const literal=nullOutput?undefined:literals.get(resolved),error=(0xa1230000+tid)>>>0;
      api(t,'SetLastError',error);
      try {eq('BOOL '+kind,api(t,'GetCPInfo',cp,nullOutput?0:p+16),literal?1:0);}
      catch(err) {
        eq('valid output must complete '+kind,err.code||err.message,'completed');
        if(stats.exceptions.length<32)stats.exceptions.push({pid,tid,cp,resolved,phase,kind,error:err.code||err.message});
        t.set_eip(0);t.clear_yield();
      }
      eq('LastError',api(t,'GetLastError'),literal?error:87);
      if(literal)literal.copy(expected,16);
      const actual=observe(p,96);
      eq('all fields padding and bounds '+kind,actual,expected);
      if(literal) {
        eq('MaxCharSize',actual.readUInt32LE(16),literal.readUInt32LE());
        eq('DefaultChar',actual.subarray(20,22),literal.subarray(4,6));
        eq('LeadByte all ranges and terminators',actual.subarray(22,34),literal.subarray(6,18));
        eq('current tail padding policy',actual.subarray(34,36),expected.subarray(34,36));
      }
      eq('inactive allocation',observe(inactive,96),guard);eq('unrelated allocation',observe(unrelated,96),guard);
      stats.queries++;
    }
    for(const cp of literals.keys()) {
      for(const [kind,p]of selected)query(cp,cp,kind,p);
      query(cp,cp,'NULL',linear,true);
    }
    for(const cp of [2,42,850,1200,12345,99999,0xffffffff]) {
      for(const [kind,p]of selected)query(cp,cp,kind,p);
      query(cp,cp,'invalid NULL',linear,true);
    }
    // Every supported ACP/OEM configuration, with different page pairs to
    // distinguish the aliases, at every nonaffine output split as well.
    for(const acp of legacy)for(const oem of legacy) {
      t.set_ansi_code_page(acp);eq('set OEM page',api(t,'SetConsoleOutputCP',oem),1);
      eq('public ACP',api(t,'GetACP'),acp);eq('public console output CP',api(t,'GetConsoleOutputCP'),oem);
      for(const [cp,resolved]of [[0,acp],[3,acp],[1,oem]]) {
        for(const [kind,p]of selected)query(cp,resolved,kind,p);
        query(cp,resolved,'alias NULL',linear,true);
      }
    }
    t.set_ansi_code_page(1252);eq('restore OEM',api(t,'SetConsoleOutputCP',437),1);
    eq('whole physical spacer',read(t,virtual[1],65536),decoy);
    eq('shared allocation size',api(t,'HeapSize',heap,0,shared),96);
    eq('shared allocation valid',api(t,'HeapValidate',heap,0,shared),1);
    console.log(JSON.stringify({phase,pid,tid,queries:stats.queries,failures:stats.failures}));
  }
  return {e,api,audit,thread,init,shared,linear,
    close(){
      eq('free shared',api(e,'HeapFree',heap,0,shared),1);eq('destroy shared heap',api(e,'HeapDestroy',heap),1);
      for(const p of virtual.reverse())eq('release virtual',api(e,'VirtualFree',p,0,0x8000),1);
      for(const p of allocations.reverse())e.guest_free(p);
      for(const peer of peers)peer.hostCtx.stopAudio?.();
    }};
}
(async()=>{
  const wasm=fs.readFileSync(process.argv[2]||'build/wine-assembly.wasm');
  stats.moduleSHA256=crypto.createHash('sha256').update(wasm).digest('hex');
  const module=new WebAssembly.Module(wasm),a=await processFixture(module,4024);let b;
  try {
    let last;
    for(let tid=1;tid<=16;tid++) {
      const t=await a.thread(tid);eq('real TID',a.api(t,'GetCurrentThreadId'),tid);stats.tids.push(tid);a.audit(t,'whole API');last=t;
    }
    a.init(last);eq('rejoined real TID',a.api(last,'GetCurrentThreadId'),16);a.audit(last,'instance rejoin');
    b=await processFixture(module,4025);
    const privateGuard=Buffer.alloc(96,0x5e);put(a.e,a.linear,privateGuard);
    a.api(last,'SetLastError',0x87654321);b.api(b.e,'SetLastError',0x12345678);b.audit(b.e,'separate process');
    eq('private memory isolated',read(a.e,a.linear,96),privateGuard);
    eq('A LastError isolated',a.api(last,'GetLastError'),0x87654321);
    b.audit(b.e,'system allocation owned by A',[['foreign HEAP_SHARED',a.shared]]);
    eq('authority visible from A',read(a.e,a.shared,96),read(b.e,a.shared,96));
    a.audit(last,'A after B');
  }finally{b?.close();a.close();}
  console.log(JSON.stringify(stats));assert.equal(stats.failures,0,'whole supported GetCPInfo API batch');
  console.log('PASS GetCPInfo supported pages/alias controls/invalid+NULL/18+20 byte policies/public x86 ABI/TIDs1..16/rejoin/two process memories/authority+all nonaffine cuts');
})().catch(err=>{console.error(err.stack||err);process.exitCode=1;});
