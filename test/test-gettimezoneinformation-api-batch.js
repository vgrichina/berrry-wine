'use strict';
// Public guest x86 ABI for the emulator's existing TIME_ZONE_INFORMATION model.
// Layout: LONG Bias; WCHAR StandardName[32]; SYSTEMTIME StandardDate;
// LONG StandardBias; WCHAR DaylightName[32]; SYSTEMTIME DaylightDate;
// LONG DaylightBias => 172 bytes, with no unspecified padding asserted.
// Empty names/rules and zero seasonal biases are the existing emulator model,
// not a Windows 98 reference or a claim about global Windows DST policy.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {bootRenderHarness} = require('./render-helper');
const {checkLoadPeEntry} = require('../lib/process-boot');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const {systemOperation} = require('../lib/shared-heap');
const authority = ctx => {ctx.sharedHeapOperation = systemOperation;};
const stats = {calls:0, queries:0, assertions:0, failures:0, failed:{}, tids:[]};
function eq(label, actual, expected) {
  stats.assertions++;
  if (!(Buffer.isBuffer(actual) ? actual.equals(expected) : actual === expected)) {
    stats.failures++; stats.failed[label] = (stats.failed[label] || 0) + 1;
    if (stats.failures <= 12) console.error(label, {actual, expected});
  }
}
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const read = (e,p,n) => {
  const b=Buffer.alloc(n);let i=0;
  for(;i+4<=n;i+=4)b.writeUInt32LE(e.guest_read32(p+i)>>>0,i);
  for(;i<n;i++)b[i]=e.guest_read8(p+i);
  return b;
};
const put = (e,p,b) => {
  let i=0;for(;i+4<=b.length;i+=4)e.guest_write32(p+i,b.readUInt32LE(i));
  for(;i<b.length;i++)e.guest_write8(p+i,b[i]);
};
async function processFixture(module,pid) {
  const h=await bootRenderHarness({fonts:'none',prebuiltModule:module,beforeInstantiate:authority,width:8,height:8});
  const e=h.exports, peers=[h], allocations=[];
  const pe=makeFixture();new Uint8Array(h.memory.buffer).set(pe,e.get_staging());
  checkLoadPeEntry(e.load_pe(pe.length));e.set_api_log(0);e.set_process_id(pid);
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
  for(const name of ['GetTimeZoneInformation','GetCurrentThreadId','GetCurrentProcessId','SetLastError','GetLastError',
    'HeapCreate','HeapAlloc','HeapSize','HeapValidate','HeapFree','HeapDestroy','VirtualAlloc','VirtualFree',
    'FileTimeToLocalFileTime','LocalFileTimeToFileTime']) {
    entries[name]=call(e,e.guest_read32(iat('GetProcAddress')),[kernel,str(name)]);assert(entries[name],name);
  }
  const api=(t,name,...args)=>call(t,entries[name],args);
  const heap=api(e,'HeapCreate',0x04000000,4096,0);assert(heap);
  const shared=api(e,'HeapAlloc',heap,8,256);assert(shared>=0x80000000&&shared<0x81000000);
  assert.equal(api(e,'HeapSize',heap,0,shared),256);assert.equal(api(e,'HeapValidate',heap,0,shared),1);
  const linear=alloc(256),unrelated=alloc(256),conversion=alloc(32);
  const virtual=[];
  for(const p of [0x30000000,0x28000000,0x30010000]) {
    assert.equal(api(e,'VirtualAlloc',p,65536,0x3000,4),p);virtual.push(p);
  }
  const first=e.guest_to_wasm(virtual[0])>>>0,spacer=e.guest_to_wasm(virtual[1])>>>0,second=e.guest_to_wasm(virtual[2])>>>0;
  assert.equal(spacer,first+65536,'physical decoy immediately follows first output allocation');
  assert.notEqual(second,first+65536,'guest-adjacent output allocations really nonaffine');
  const decoy=Buffer.alloc(65536,0xd3);put(e,virtual[1],decoy);
  const layouts=[['linear',linear],['HEAP_SHARED',shared],['sparse-page-local',virtual[0]+8192],
    ...Array.from({length:173},(_,i)=>['nonaffine-cut-'+i,virtual[2]-i-32])];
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
    // Both translations stay forbidden. The live browser authority is the
    // production byte store; no linear alias, transport shim or guard bypass.
    assert.throws(()=>t.guest_to_wasm(shared),/ESHAREDHEAP_LINEAR_ACCESS/);
    assert.throws(()=>t.test_g2w_slow(shared),/ESHAREDHEAP_LINEAR_ACCESS/);
    for(const [kind,p]of selected) {
      const label=phase+'/TID'+tid+'/'+kind;
      const poison=(stats.queries*37+tid)%254+1,expected=Buffer.alloc(256,poison);
      const inactive=p===shared?linear:shared,guard=Buffer.alloc(256,0xb9);
      put(t,p,expected);put(t,inactive,guard);put(t,unrelated,guard);
      assert.deepEqual(read(t,p,256),expected,'actual mapping writable '+label);
      const error=(0xa1230000+tid)>>>0;api(t,'SetLastError',error);
      // Independent current-host oracle, sampled on both sides to reject a
      // timezone transition during a query. Do not replace wall_clock or TZ.
      const bias=new Date().getTimezoneOffset();
      try {
        eq('TIME_ZONE_ID_UNKNOWN',api(t,'GetTimeZoneInformation',p+32),0);
      } catch(err) {
        eq('valid output must complete '+kind,err.code||err.message,'completed');
        t.set_eip(0);t.clear_yield();
      }
      assert.equal(new Date().getTimezoneOffset(),bias,'stable host offset during sample');
      eq('LastError preserved',api(t,'GetLastError'),error);
      const structure=Buffer.alloc(172);structure.writeInt32LE(bias,0);structure.copy(expected,32);
      const actual=read(t,p,256);
      eq('all172 fields and caller bounds '+kind,actual,expected);
      // Explicit semantic boundaries in addition to the complete-byte check.
      eq('Bias signed minutes',actual.readInt32LE(32),bias);
      for(const off of [4,88])eq('UTF16 empty name terminator '+off,actual.readUInt16LE(32+off),0);
      for(const [off,n]of [[4,64],[68,16],[84,4],[88,64],[152,16],[168,4]])
        eq('model field bytes '+off,actual.subarray(32+off,32+off+n),Buffer.alloc(n));
      eq('inactive allocation',read(t,inactive,256),guard);eq('unrelated allocation',read(t,unrelated,256),guard);
      stats.queries++;
    }
    eq('whole physical spacer',read(t,virtual[1],65536),decoy);
    eq('shared allocation size',api(t,'HeapSize',heap,0,shared),256);
    eq('shared allocation valid',api(t,'HeapValidate',heap,0,shared),1);
    // Independent time arithmetic, not a production conversion helper. The
    // current bias applies to this literal FILETIME under the existing model.
    const utc=125911234567890123n,bias=new Date().getTimezoneOffset();
    const b=Buffer.alloc(32,0xc7);b.writeBigUInt64LE(utc,0);put(t,conversion,b);
    eq('FileTimeToLocal BOOL',api(t,'FileTimeToLocalFileTime',conversion,conversion+8),1);
    eq('independent host bias conversion',read(t,conversion+8,8).readBigUInt64LE(),utc-BigInt(bias)*600000000n);
    eq('LocalFileTimeToFile BOOL',api(t,'LocalFileTimeToFileTime',conversion+8,conversion+16),1);
    eq('independent inverse conversion',read(t,conversion+16,8).readBigUInt64LE(),utc);
    eq('conversion end guard',read(t,conversion+24,8),Buffer.alloc(8,0xc7));
    assert.equal(new Date().getTimezoneOffset(),bias);
    console.log(JSON.stringify({phase,pid,tid,queries:stats.queries,failures:stats.failures,hostBias:bias}));
  }
  return {e,api,audit,thread,init,shared,linear,layouts,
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
  const module=new WebAssembly.Module(wasm),a=await processFixture(module,4012);
  let b;
  try {
    let last;
    for(let tid=1;tid<=16;tid++) {
      const t=await a.thread(tid);eq('real TID',a.api(t,'GetCurrentThreadId'),tid);stats.tids.push(tid);a.audit(t,'whole API');last=t;
    }
    a.init(last);eq('rejoined real TID',a.api(last,'GetCurrentThreadId'),16);a.audit(last,'instance rejoin');
    b=await processFixture(module,4013);
    // Separate process memory must not inherit private data or LastError;
    // HEAP_SHARED is deliberately system visible across those processes.
    const privateGuard=Buffer.alloc(256,0x5e);put(a.e,a.linear,privateGuard);
    a.api(last,'SetLastError',0x87654321);b.api(b.e,'SetLastError',0x12345678);
    b.audit(b.e,'separate process');
    eq('private memory isolated',read(a.e,a.linear,256),privateGuard);
    eq('A LastError isolated',a.api(last,'GetLastError'),0x87654321);
    b.audit(b.e,'system allocation owned by A',[['foreign HEAP_SHARED',a.shared]]);
    eq('authority visible from A',read(a.e,a.shared,256),read(b.e,a.shared,256));
    a.audit(last,'A after B');
  } finally {b?.close();a.close();}
  console.log(JSON.stringify(stats));assert.equal(stats.failures,0,'whole supported GetTimeZoneInformation API batch');
  console.log('PASS GetTimeZoneInformation whole172/x86 ABI/TIDs1..16/rejoin/process isolation/linear+authority+all nonaffine cuts/current host bias');
})().catch(err=>{console.error(err.stack||err);process.exitCode=1;});
