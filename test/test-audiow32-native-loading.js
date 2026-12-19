'use strict';
// Authored PE code only: the bundled library must follow the native loader,
// even when its importer uses ordinals exclusively.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const boot = require('../lib/process-boot');
const loader = require('../lib/dll-loader');
const registry = require('../lib/dll-registry');
const { findInstalledDll } = require('../lib/installed-dll-closure');
const { createHostImports } = require('../lib/host-imports');
const { pe, BASE, DATA } = require('./test-dll-lifecycle-real-pe');
const raw = r => r - 0x1000 + 0x200;
const le = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
function audio() {
  const b = pe([], true), o = 0x98;
  b.fill(0, raw(0x1800)); b.writeUInt32LE(0, o + 104); b.writeUInt32LE(0, o + 108);
  // DllMain counts real attach/detach callbacks in the authored EXE.
  Buffer.from([0x8b,0x44,0x24,8,0xff,0x04,0x85,...le(DATA),0xb8,1,0,0,0,0xc2,12,0]).copy(b,raw(0x1000));
  Buffer.from([0xb8,100,0,0,0,0xc3]).copy(b,raw(0x1100));
  Buffer.from([0x8b,0x44,0x24,4,0x03,0x44,0x24,8,0xc2,8,0]).copy(b,raw(0x1120));
  Buffer.from([0xb8,149,0,0,0,0xc3]).copy(b,raw(0x1140));
  b.writeUInt32LE(0x1c00,o+96); b.writeUInt32LE(0x200,o+100);
  const set=(r,v)=>b.writeUInt32LE(v,raw(r));
  set(0x1c0c,0x1d90);set(0x1c10,100);set(0x1c14,50);set(0x1c18,1);
  set(0x1c1c,0x1c40);set(0x1c20,0x1d20);set(0x1c24,0x1d30);
  set(0x1c40,0x1100);set(0x1c48,0x1120);set(0x1d04,0x1140);
  set(0x1d20,0x1d40);b.writeUInt16LE(2,raw(0x1d30));
  b.write('AuthoredSum\0',raw(0x1d40));b.write('AUDIOW32.DLL\0',raw(0x1d90));
  return b;
}
function importer() {
  const b=pe([],true);b.fill(0,raw(0x1800));
  const set=(r,v)=>b.writeUInt32LE(v>>>0,raw(r));
  set(0x1800,0x1940);set(0x180c,0x1880);set(0x1810,0x1950);
  b.write('AUDIOW32.DLL\0',raw(0x1880));
  [100,102,149].forEach((n,i)=>{set(0x1940+i*4,0x80000000|n);set(0x1950+i*4,0x80000000|n);});
  // Relocation-independent importer calls its ordinal IAT from DllMain.
  Buffer.from([0x53,0x8b,0x5c,0x24,8,0x6a,19,0x6a,23,0xff,0x93,...le(0x1954),
    0x89,0x83,...le(0x1700),0xb8,1,0,0,0,0x5b,0xc2,12,0]).copy(b,raw(0x1000));
  return b;
}
(async()=>{
  const dep=audio(),root=importer();
  const walk=boot.loadLibraryDependencies(root,'component.dll',new Set(),()=>false);
  let step=walk.next();assert.equal(step.done,false,'ordinal-only native dependency must be requested');
  assert.equal(step.value,'audiow32.dll');step=walk.next(dep);assert(step.done);assert.equal(step.value[0].bytes,dep);
  assert(registry.isLoadableDll('AUDIOW32.DLL'));assert.equal(registry.dllPath('audiow32.dll'),null);
  const wasm=fs.readFileSync(process.argv[2]||'build/wine-assembly.wasm');
  console.log('Module SHA-256:',require('node:crypto').createHash('sha256').update(wasm).digest('hex'));
  const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  const vfs=new (require('../lib/filesystem').VirtualFS)();
  vfs.files.set('c:\\games\\component.dll',{data:root,attrs:0x20});
  vfs.files.set('c:\\games\\audiow32.dll',{data:dep,attrs:0x20});
  const ctx={getMemory:()=>memory.buffer,vfs,onExit(){}};
  const imports=createHostImports(ctx);imports.host.memory=memory;
  const e=new WebAssembly.Instance(new WebAssembly.Module(wasm),imports).exports;ctx.exports=e;
  const exe=pe([]);new Uint8Array(memory.buffer,e.get_staging(),exe.length).set(exe);boot.checkLoadPeEntry(e.load_pe(exe.length));e.set_api_log(0);
  const str=s=>{const p=e.guest_alloc(s.length+1);[...s+'\0'].forEach((c,i)=>e.guest_write8(p+i,c.charCodeAt(0)));return p;};
  const requests=[];const find=(name,full)=>{requests.push(full);return findInstalledDll(vfs,full||name,'c:\\games\\fixture.exe')?.bytes||null;};
  const stack=e.guest_alloc(1024),sp=stack+768;
  function call(entry,args){
    const guards={ebx:0x12345678,ebp:0x23456789,esi:0x3456789a,edi:0x456789ab};
    for(const [r,v]of Object.entries(guards))e['set_'+r](v);
    e.set_esp(sp);e.clear_yield();e.call_func(entry,...args,...Array(4-args.length).fill(0));const before=e.get_esp()>>>0;
    for(let i=0;i<1000&&e.get_eip();i++){
      e.run(1000);if(e.get_yield_reason()===5)boot.serviceLoadLibraryYieldSync({exports:e,memoryBuffer:memory.buffer,findDllSync:find,log:console.log});
    }
    assert.equal(e.get_eip(),0,'bounded native return');assert.equal(e.get_yield_reason(),0);
    assert.equal(e.get_esp()>>>0,before+4*(args.length+1),'stdcall stack cleanup');
    for(const [r,v]of Object.entries(guards))assert.equal(e['get_'+r]()>>>0,v,r);
    return e.get_eax()>>>0;
  }
  const api=n=>e.guest_read32(BASE+0x1900+require('./test-dll-lifecycle-real-pe').API.indexOf(n)*4)>>>0;
  const h=call(api('LoadLibraryA'),[str('c:\\games\\component.dll')]);assert(h,JSON.stringify({requests,error:e.get_last_error?.(),eip:e.get_eip(),yield:e.get_yield_reason()}));
  assert(requests.includes('c:\\games\\audiow32.dll'),'normal VFS beside-module lookup');
  assert.equal(e.guest_read32(DATA+4),1,'dependency attach exactly once');
  assert.equal(e.guest_read32(h+0x1700),42,'importer initializer executed dependency export');
  const ah=call(api('GetModuleHandleA'),[str('audiow32.dll')]);assert(ah);
  for(const [ordinal,rva,args,value]of [[100,0x1100,[],100],[102,0x1120,[20,22],42],[149,0x1140,[],149]]){
    const target=call(api('GetProcAddress'),[ah,ordinal]);assert.equal(target,ah+rva);
    assert.equal(e.guest_read32(h+0x1950+({100:0,102:1,149:2}[ordinal])*4)>>>0,target,'IAT equals native export');
    assert.equal(call(target,args),value,'actual authored x86 export');
  }
  assert.equal(call(api('GetProcAddress'),[ah,str('AuthoredSum')]),ah+0x1120,'name and ordinal identity');
  for(const n of [99,101,150,65535])assert.equal(call(api('GetProcAddress'),[ah,n]),0,'boundary/hole '+n);
  assert.equal(call(api('GetProcAddress'),[ah,str('MissingExport')]),0);
  assert.equal(call(api('FreeLibrary'),[h]),1);assert.equal(e.guest_read32(DATA),1,'dependency detach exactly once');
  assert.equal(call(api('GetModuleHandleA'),[str('audiow32.dll')]),0,'dependency retired with importer');
  assert.equal(call(api('GetProcAddress'),[ah,102]),0,'retired native handle cannot resolve');
  console.log('PASS native app-local ordinal graph/VFS, base100/holes/name/IAT, x86 calls/ABI, attach/detach lifetime');
})().catch(err=>{console.error(err);process.exitCode=1;});
