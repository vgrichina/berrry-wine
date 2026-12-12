'use strict';
// Supported basic OSVERSIONINFOA/W contract, through public guest x86 CALL/RET.
// Microsoft documents invalid dwOSVersionInfoSize => FALSE:
// https://learn.microsoft.com/en-us/windows/win32/api/sysinfoapi/nf-sysinfoapi-getversionexa
// https://learn.microsoft.com/en-us/windows/win32/api/sysinfoapi/nf-sysinfoapi-getversionexw
// Structures: five DWORDs plus CHAR[128] / WCHAR[128] => 148 / 276 bytes.
// https://learn.microsoft.com/en-us/windows/win32/api/winnt/ns-winnt-osversioninfoa
// https://learn.microsoft.com/en-us/windows/win32/api/winnt/ns-winnt-osversioninfow
// Version values/empty CSD are existing emulator configuration, not Windows
// historical evidence. No EX, invalid-pointer, error-code, failure atomicity,
// unused CSD tail, or Win98 historical W availability assertions.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {checkLoadPeEntry} = require('../lib/process-boot');
const {bootRenderHarness} = require('./render-helper');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const {systemOperation} = require('../lib/shared-heap');
// The production browser authority avoids millions of synchronous CLI socket
// transactions for full-allocation guards. It is the same live authority store,
// never a linear-memory mirror; the unchanged Node IPC regression covers that
// transport separately. Every instance joins the same browser authority.
const authority = ctx => {ctx.sharedHeapOperation=systemOperation;};
const profiles = [
  ['Win98', 0xc0000a04, [4, 10, 16384, 1]],
  ['Win95', 0x83b60004, [4, 0, 950, 1]],
  ['NT4', 0x05650004, [4, 0, 1381, 2]],
  ['Win2000', 0x08930005, [5, 0, 2195, 2]],
  ['configured CLI/app win2k', 0x05650005, [5, 0, 1381, 2]],
  ['XP', 0x0a280105, [5, 1, 2600, 2]],
];
const spellings = [['GetVersionExA', 148], ['GetVersionExW', 276], ['GetVersionEx', 148]];
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const stats = {calls:0, queries:0, assertions:0, failures:0, failed:{}, tids:[]};
function eq(label, actual, expected) {
  stats.assertions++;
  if (!(Buffer.isBuffer(actual) ? actual.equals(expected) : actual === expected)) {
    stats.failures++; stats.failed[label] = (stats.failed[label] || 0) + 1;
    if (stats.failures <= 12) console.error(label, {actual, expected});
  }
}
async function main() {
  const wasm = process.argv[2] ? fs.readFileSync(process.argv[2]) : require('./compile-src').compileSrcWasm();
  const module = new WebAssembly.Module(wasm);
  stats.moduleSHA256 = crypto.createHash('sha256').update(wasm).digest('hex');
  const owner = await bootRenderHarness({fonts:'none', prebuiltModule:module, beforeInstantiate:authority, width:8, height:8});
  const e = owner.exports, pe = makeFixture(), memory = owner.memory;
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  checkLoadPeEntry(e.load_pe(pe.length)); e.set_api_log(0);
  const alloc = n => {const p=e.guest_alloc(n)>>>0;assert(p);return p;};
  const wa = p => e.guest_to_wasm(p) >>> 0;
  const put = (p,b) => {
    if(p>=0x80000000&&p<0x81000000){
      let i=0;for(;i+4<=b.length;i+=4)e.guest_write32(p+i,b.readUInt32LE(i));
      for(;i<b.length;i++)e.guest_write8(p+i,b[i]);
    }
    else new Uint8Array(memory.buffer,wa(p),b.length).set(b);
  };
  const str = s => {const b=Buffer.from(s+'\0'),p=alloc(b.length);put(p,b);return p;};
  const caller=alloc(256),stackArea=alloc(4096),stack=stackArea+2048,result=alloc(8);
  const entries={}, contexts=[owner];
  function call(ctx, entry, args) {
    const t=ctx.exports, code=[];
    for(const v of [...args].reverse())code.push(0x68,...word(v));
    // Guest continuation stores EAX and counts executions before returning.
    code.push(0xba,...word(entry),0xff,0xd2,0xa3,...word(result),0xff,0x05,...word(result+4),0xc3);
    const image=Buffer.alloc(256,0xcc);Buffer.from(code).copy(image);
    put(caller,image);t.invalidate_code_range(caller,256);
    const expected=Buffer.alloc(4096,0x6d);expected.writeUInt32LE(0,2048);
    args.forEach((v,i)=>expected.writeUInt32LE(v>>>0,2048-args.length*4+i*4));
    expected.writeUInt32LE(caller+5*args.length+7,2048-args.length*4-4);
    put(stackArea,Buffer.alloc(4096,0x6d));t.guest_write32(stack,0);
    t.guest_write32(result,0xcccccccc);t.guest_write32(result+4,0);
    const saved={ebx:0x12345678,ebp:0x456789ab,esi:0x23456789,edi:0x3456789a};
    for(const [r,v]of Object.entries(saved))t['set_'+r](v);
    t.set_eax(0x81234567);t.set_esp(stack);t.clear_yield();t.set_eip(caller);
    for(let n=0;n<32&&t.get_eip();n++){t.run(128);assert.equal(t.get_yield_reason(),0,'synchronous call');}
    assert.equal(t.get_eip(),0,'finite guest return');
    eq('stdcall ESP',t.get_esp()>>>0,stack+4);
    eq('complete stack',Buffer.from(memory.buffer,wa(stackArea),4096),expected);
    for(const [r,v]of Object.entries(saved))eq('nonvolatile '+r,t['get_'+r]()>>>0,v);
    eq('guest continuation once',t.guest_read32(result+4),1);
    eq('guest EAX store',t.guest_read32(result)>>>0,t.get_eax()>>>0);
    eq('code guards',Buffer.from(memory.buffer,wa(caller),256),image);
    eq('span cursor',t.guest_span_cursor_bytes(),0);eq('span overflow',t.guest_span_overflow_count(),0);
    stats.calls++;return t.get_eax()>>>0;
  }
  const invoke=(entry,...args)=>call(owner,entry,args);
  const kernel=invoke(e.guest_read32(iat('GetModuleHandleA')),str('kernel32.dll'));assert(kernel);
  for(const name of [...spellings.map(s=>s[0]),'GetVersion','GetCurrentThreadId','HeapCreate','HeapAlloc','HeapFree','HeapDestroy']) {
    // Preserve the unsuffixed compatibility name's existing main-image lookup.
    entries[name]=invoke(e.guest_read32(iat('GetProcAddress')),name==='GetVersionEx'?e.get_image_base():kernel,str(name));
    assert(entries[name],name+' public callable export');
  }
  const heap=invoke(entries.HeapCreate,0x04000000,4096,0);assert(heap);
  const shared=invoke(entries.HeapAlloc,heap,8,1024);assert(shared>=0x80000000&&shared<0x81000000);
  assert.throws(()=>e.guest_to_wasm(shared),/ESHAREDHEAP_LINEAR_ACCESS/);
  const direct=alloc(1024), sparse=0x30000000,decoy=0x28000000;
  for(const p of [sparse,decoy,sparse+4096])assert.equal(e.test_virtual_map_commit(p,4096)>>>0,p);
  const first=wa(sparse),second=wa(sparse+4096),unrelated=wa(decoy);
  assert.notEqual(second,first+4096);assert.equal(unrelated,first+4096);
  const spans=[[wa(direct),1024],[first,4096],[second,4096],[unrelated,4096],[wa(0),32]];
  const actual=spans.map(([p,n])=>Buffer.from(memory.buffer,p,n));
  const layouts=[{name:'direct',base:direct,pages:[wa(direct)],extent:1024},
    {name:'HEAP_SHARED',base:shared,authority:true,extent:1024},
    {name:'split-shared-memory',base:sparse,pages:[first,second],extent:8192}];
  for(let tid=2;tid<=16;tid++) {
    const h=await bootRenderHarness({fonts:'none',prebuiltModule:module,beforeInstantiate:authority,memory,width:8,height:8});
    h.exports.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());
    h.exports.set_api_log(0);assert.equal(h.exports.get_current_thread_id(),tid);contexts.push(h);
  }
  function query(ctx,layout,offset,name,size,cb,fields) {
    const valid=cb===size, label=valid?'basic':'invalid size';
    actual.forEach((b,i)=>b.fill((0x53+i*29+stats.queries)%256));
    const sharedSeed=Buffer.alloc(1024,0xa7);put(shared,sharedSeed);
    const p=layout.base+offset; e.guest_write32(p,cb);
    const readShared=()=>{const b=Buffer.alloc(1024);for(let j=0;j<1024;j+=4)b.writeUInt32LE(e.guest_read32(shared+j)>>>0,j);return b;};
    const sharedBefore=readShared();
    const before=actual.map(b=>Buffer.from(b));
    const ret=call(ctx,entries[name],[p]);
    eq(label+' BOOL '+name,valid?ret!==0:ret,valid?true:0);
    if(valid) {
      eq('basic size input',ctx.exports.guest_read32(p)>>>0,size);
      fields.forEach((v,i)=>eq('literal field '+i,ctx.exports.guest_read32(p+4+i*4)>>>0,v));
      eq('CSD NUL CHAR',ctx.exports.guest_read8(p+20),0);
      if(name==='GetVersionExW')eq('CSD NUL WCHAR',ctx.exports.guest_read8(p+21),0);
    }
    // Permit any bytes INSIDE the supplied structure to change. Assertions
    // cover outside bounds and unrelated physical pages only. Invalid calls
    // have at least the full basic buffer available regardless of header;
    // its entire capacity may change. Failure output
    // atomicity and unused CSD bytes have no inferred Windows contract here.
    const allowed=valid?size:Math.min(Math.max(size,cb),layout.extent-offset);
    const expected=before.map(b=>Buffer.from(b)),sharedAfter=readShared(),sharedExpected=Buffer.from(sharedBefore);
    for(let i=0;i<allowed;i++) {
      if(layout.authority){sharedExpected[offset+i]=sharedAfter[offset+i];continue;}
      const off=offset+i, physical=layout.pages[Math.floor(off/4096)]+off%4096;
      const j=spans.findIndex(([a,n])=>physical>=a&&physical<a+n);assert(j>=0);
      expected[j][physical-spans[j][0]]=actual[j][physical-spans[j][0]];
    }
    actual.forEach((b,i)=>eq('caller bounds/physical guards '+label,b,expected[i]));
    eq('shared authority bounds '+label,sharedAfter,sharedExpected);
    stats.queries++;
  }
  try {
    for(const [i,ctx]of contexts.entries()) {
      const t=ctx.exports,tid=i+1;eq('public TID',call(ctx,entries.GetCurrentThreadId,[]),tid);stats.tids.push(tid);
      for(const [,raw,fields]of profiles) {
        t.set_winver(raw);eq('raw configured GetVersion',call(ctx,entries.GetVersion,[]),raw);
        for(const [name,size]of spellings) {
          for(const layout of layouts.slice(0,2))query(ctx,layout,32,name,size,size,fields);
          // Every byte split through cb, four DWORD fields, and WCHAR NUL.
          // Also place the exact caller-owned structure end on the page edge.
          for(const cut of [...Array.from({length:22},(_,j)=>j+1),size,size-1])
            query(ctx,layouts[2],4096-cut,name,size,size,fields);
          // All values below basic cannot denote either documented structure.
          // 149/277 and encoding mismatches are likewise neither basic nor EX.
          // EX sizes 156/284 and EX contents are deliberately excluded.
          for(const cb of [0,1,3,4,19,20,21,size-1,size+1,0x80000000,0xffffffff,name==='GetVersionExW'?148:276])
            for(const layout of layouts.slice(0,2))query(ctx,layout,32,name,size,cb,fields);
          for(const cut of [1,2,3])query(ctx,layouts[2],4096-cut,name,size,size-1,fields);
          // Causal control: malformed header followed by corrected header at
          // the same pointer with unchanged caller, mapping and profile.
          query(ctx,layouts[0],32,name,size,size,fields);
        }
      }
      console.log('TID '+tid+' completed queries='+stats.queries+' failures='+stats.failures);
    }
  } finally {
    eq('shared free',invoke(entries.HeapFree,heap,0,shared),1);
    eq('shared heap destroy',invoke(entries.HeapDestroy,heap),1);
    for(const h of contexts)if(h.hostCtx.stopAudio)h.hostCtx.stopAudio();
  }
  console.log(JSON.stringify(stats));assert.equal(stats.failures,0,'whole basic GetVersionEx batch');
  console.log('PASS basic GetVersionEx A/W + existing alias: literal profiles, x86 ABI, TIDs 1..16, caller bounds, fragmented/shared outputs and invalid sizes');
}
main().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
