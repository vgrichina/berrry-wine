'use strict';
// Public x86 LoadLibrary/GetProcAddress/call, not a handler model. DLLVERSIONINFO:
// https://learn.microsoft.com/en-us/windows/win32/api/shlwapi/ns-shlwapi-dllversioninfo
// https://learn.microsoft.com/en-us/windows/win32/api/shlwapi/nc-shlwapi-dllgetversionproc
// 4.72.3110 is the existing emulated COMCTL32 component identity, not a VM trace.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {bootRenderHarness} = require('./render-helper');
const {checkLoadPeEntry} = require('../lib/process-boot');
const {systemOperation} = require('../lib/shared-heap');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
async function main() {
  const module = new WebAssembly.Module(process.argv[2] ? fs.readFileSync(process.argv[2]) : require('./compile-src').compileSrcWasm());
  const options = {fonts:'none',prebuiltModule:module,width:8,height:8,beforeInstantiate:c=>{c.sharedHeapOperation=systemOperation;}};
  const owner=await bootRenderHarness(options),e=owner.exports,pe=makeFixture(),contexts=[owner];
  new Uint8Array(owner.memory.buffer).set(pe,e.get_staging());checkLoadPeEntry(e.load_pe(pe.length));e.set_api_log(0);
  const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);return p;};
  const str=s=>{const p=alloc(s.length+1);for(let i=0;i<=s.length;i++)e.guest_write8(p+i,i<s.length?s.charCodeAt(i):0);return p;};
  const code=alloc(256),stackArea=alloc(4096),stack=stackArea+2048,result=alloc(4);
  let calls=0,queries=0,missing=0;
  function call(ctx,entry,args=[]) {
    const t=ctx.exports,b=[];for(const v of [...args].reverse())b.push(0x68,...word(v));
    b.push(0xba,...word(entry),0xff,0xd2,0xa3,...word(result),0xc3);
    for(let i=0;i<256;i++)t.guest_write8(code+i,b[i]??0xcc);
    t.invalidate_code_range(code,256);t.guest_write32(stack,0);
    for(const [r,v]of Object.entries({ebx:0x12345678,ebp:0x456789ab,esi:0x23456789,edi:0x3456789a}))t['set_'+r](v);
    t.set_esp(stack);t.clear_yield();t.set_eip(code);
    for(let n=0;n<32&&t.get_eip();n++){t.run(128);assert.equal(t.get_yield_reason(),0,'synchronous call');}
    assert.equal(t.get_eip(),0,'guest continuation completed');assert.equal(t.get_esp()>>>0,stack+4,'stdcall stack');
    for(const [r,v]of Object.entries({ebx:0x12345678,ebp:0x456789ab,esi:0x23456789,edi:0x3456789a}))assert.equal(t['get_'+r]()>>>0,v,'nonvolatile '+r);
    assert.equal(t.guest_read32(result)>>>0,t.get_eax()>>>0);calls++;return t.get_eax()>>>0;
  }
  const invoke=(p,...a)=>call(owner,p,a),get=(h,n)=>invoke(e.guest_read32(iat('GetProcAddress')),h,str(n));
  const kernel=invoke(e.guest_read32(iat('GetModuleHandleA')),str('kernel32.dll'));
  const user=invoke(e.guest_read32(iat('LoadLibraryA')),str('user32.dll'));
  const comctl=invoke(e.guest_read32(iat('LoadLibraryA')),str('comctl32.dll'));assert(comctl);
  const fn=get(comctl,'DllGetVersion');if(!fn)missing++;
  for(const h of [kernel,user,e.get_image_base()])assert.equal(get(h,'DllGetVersion'),0,'no invented export on another module');
  assert.equal(get(comctl,'dllgetversion'),0,'case-sensitive export name');
  assert.equal(get(comctl,'NoSuchComponentExport'),0);
  const thread=get(kernel,'GetCurrentThreadId'),setError=e.guest_read32(iat('SetLastError')),getError=e.guest_read32(iat('GetLastError'));
  const heap=invoke(get(kernel,'HeapCreate'),0x04000000,4096,0),shared=invoke(get(kernel,'HeapAlloc'),heap,8,128);assert(shared>=0x80000000&&shared<0x81000000);
  assert.throws(()=>e.guest_to_wasm(shared),/ESHAREDHEAP_LINEAR_ACCESS/);
  const direct=alloc(128),sparse=0x30000000,decoy=0x28000000;
  for(const p of [sparse,decoy,sparse+4096])assert.equal(e.test_virtual_map_commit(p,4096)>>>0,p);
  assert.notEqual(e.guest_to_wasm(sparse+4096),e.guest_to_wasm(sparse)+4096);
  const layouts=[{base:direct,size:128,p:direct+24},{base:shared,size:128,p:shared+24},
    {base:sparse,size:8192,p:sparse+4094}];
  for(let tid=2;tid<=16;tid++){
    const h=await bootRenderHarness({...options,memory:owner.memory});
    h.exports.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());h.exports.set_api_log(0);contexts.push(h);
  }
  for(let tid=1;tid<=16;tid++){
    const ctx=contexts[tid-1],t=ctx.exports;assert.equal(call(ctx,thread),tid,'real guest TID');
    const ownFn=call(ctx,e.guest_read32(iat('GetProcAddress')),[comctl,str('DllGetVersion')]);assert.equal(!!ownFn,!!fn);
    for(const l of layouts){
      for(let j=0;j<l.size;j++)t.guest_write8(l.base+j,0xa7);
      t.guest_write32(l.p,20);const before=Buffer.alloc(l.size);for(let j=0;j<l.size;j++)before[j]=t.guest_read8(l.base+j);
      if(!ownFn){missing++;continue;}
      call(ctx,setError,[0x12345678]);assert.equal(call(ctx,ownFn,[l.p]),0,'S_OK');
      assert.equal(call(ctx,getError),0x12345678,'HRESULT API leaves last-error alone');
      const expected=Buffer.from(before);[20,4,72,3110,1].forEach((v,j)=>expected.writeUInt32LE(v,l.p-l.base+j*4));
      const after=Buffer.alloc(l.size);for(let j=0;j<l.size;j++)after[j]=t.guest_read8(l.base+j);
      assert.deepEqual(after,expected,'component fields and complete caller bounds');queries++;
      for(const size of [0,4,19,21,32,0xffffffff]){t.guest_write32(l.p,size);assert.equal(call(ctx,ownFn,[l.p]),0x80070057,'unsupported cbSize');}
    }
  }
  // Existing real-image exports must win over the builtin component lookup.
  const real=owner,r=real.exports,exportPe=makeFixture();
  exportPe.fill(0,0x390,0x3b0);exportPe.write('DllGetVersion\0',0x390);
  new Uint8Array(real.memory.buffer).set(exportPe,r.get_staging());checkLoadPeEntry(r.load_pe(exportPe.length));r.set_api_log(0);
  // Reload the fixture in the same process memory, then use an independent guest caller.
  const name=r.guest_alloc(32),c=r.guest_alloc(64),s=r.guest_alloc(64)+32;for(let i=0;i<14;i++)r.guest_write8(name+i,'DllGetVersion\0'.charCodeAt(i));
  function realCall(entry,args){const b=[];for(const v of [...args].reverse())b.push(0x68,...word(v));b.push(0xba,...word(entry),0xff,0xd2,0xc3);b.forEach((v,i)=>r.guest_write8(c+i,v));r.invalidate_code_range(c,64);r.guest_write32(s,0);r.set_esp(s);r.clear_yield();r.set_eip(c);for(let i=0;i<16&&r.get_eip();i++)r.run(128);assert.equal(r.get_eip(),0);return r.get_eax()>>>0;}
  const exported=realCall(r.guest_read32(iat('GetProcAddress')),[r.get_image_base(),name]);assert(exported);assert.equal(realCall(exported,[]),0x12345678,'real export retained');
  console.log(JSON.stringify({calls,queries,tids:16,missing}));assert.equal(missing,0,'COMCTL32 DllGetVersion available');
}
main().catch(e=>{console.error(e.stack);process.exitCode=1;});
