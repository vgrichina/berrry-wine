#!/usr/bin/env node
'use strict';
// Guest D3D9 compatibility: compiled-x86 COM GetTexture interface output, actual allocated HEAP_SHARED.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert=require('assert/strict'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const {createHostImports}=require('../lib/host-imports');
const apis=require('../src/api_table.json');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
(async()=>{
 const wasm=fs.readFileSync(process.argv[2]||path.join(__dirname,'../build/wine-assembly.wasm'));
 console.log('module sha256',sha(wasm));
 const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
 const ctx={getMemory:()=>memory.buffer,renderer:null,resourceJson:{},d3d9GpsBackend:'software',d3d9Programmable:true,
  createCanvas:(w,h)=>require('../lib/canvas-compat').createCanvas(w,h)};
 const imports=createHostImports(ctx);
 Object.assign(imports.host,{memory,create_thread:()=>0,exit_thread:()=>0,terminate_thread:()=>0,
  create_event:()=>0,set_event:()=>0,reset_event:()=>0,wait_single:()=>0,wait_multiple:()=>0,com_create_instance:()=>0x80004002});
 const {instance:{exports:e}}=await WebAssembly.instantiate(wasm,imports);ctx.exports=e;
 const pe=fs.readFileSync(path.join(__dirname,'binaries/calc.exe'));
 new Uint8Array(memory.buffer).set(pe,e.get_staging());assert(checkLoadPeEntry(e.load_pe(pe.length)));e.init_dx_com_thunks();
 const read=p=>e.guest_read32(p)>>>0,write=(p,n)=>e.guest_write32(p,n>>>0),allocations=[];
 const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
 const stackBase=alloc(8192),stack=stackBase+4096,out=alloc(4),result=alloc(8);
 let calls=0;
 function invoke(args,obj,slot,target){
  const code=[],word=n=>code.push(n&255,n>>>8&255,n>>>16&255,n>>>24&255);
  for(const a of args.slice().reverse()){code.push(0x68);word(a);}
  if(obj){
   const thunk=read(read(obj)+slot*4);assert(thunk,'published method');
   assert.equal(read(thunk),0xcaca0010,'real COM thunk');
   code.push(0xb8);word(obj);code.push(0x8b,0x00,0xff,0x90);word(slot*4);
  }else{code.push(0xb8);word(target);code.push(0xff,0xd0);}
  const returnedAt=code.length;
  code.push(0xa3);word(result);code.push(0x89,0x25);word(result+4);code.push(0xc3);
  const pc=alloc(code.length);code.forEach((v,i)=>e.guest_write8(pc+i,v));
  const stackExpected=Buffer.from(Array.from({length:8192},(_,i)=>(i*31+0x69)&255));
  stackExpected.fill(0,4096-20,4096);
  args.forEach((v,i)=>stackExpected.writeUInt32LE(v>>>0,4096-20-args.length*4+i*4));
  stackExpected.writeUInt32LE(pc+returnedAt,4096-24-args.length*4);
  for(let i=0;i<8192;i++)e.guest_write8(stackBase+i,stackExpected[i]);
  const guards={ebx:0x13572468,ebp:0x24681357,esi:0x35792468,edi:0x46813579};
  for(const [r,v]of Object.entries(guards))e['set_'+r](v);
  e.clear_yield();e.set_esp(stack);e.call_func(pc,0,0,0,0);
  for(let n=0;n<100&&e.get_eip();n++){
   e.run(10000);
   if(e.get_yield_reason()){
    assert.equal(e.get_yield_reason(),5,'only DLL unload yield');
    const outcome=require('../lib/dll-loader').serviceDllUnload({exports:e,memoryBuffer:memory.buffer});
    assert(outcome&&!outcome.terminal,'DLL unload serviced');
   }
  }
  assert.equal(e.get_eip(),0,'bounded guest return');
  for(const [r,v]of Object.entries(guards))assert.equal(e['get_'+r]()>>>0,v,'preserved '+r);
  assert.equal(read(result+4),stack-20,'stdcall cleanup');assert.equal(e.get_esp()>>>0,stack-16);
  assert.equal(e.guest_span_cursor_bytes(),0,'guest span released on every public return');
  assert.deepEqual(Buffer.from(Array.from({length:8192},(_,i)=>e.guest_read8(stackBase+i))),stackExpected,'full stack allocation and exact live frame');
  assert.equal(e.guest_span_overflow_count(),0,'no span overflow');
  calls++;return read(result);
 }
 const com=(obj,slot,...args)=>invoke([obj,...args],obj,slot);
 const ok=(obj,slot,...args)=>assert.equal(com(obj,slot,...args),0,`COM slot ${slot}`);
 const thunk=e.get_thunk_base()>>>0;
 const api=(name,args)=>{const saved=read(thunk+4);
  try{write(thunk+4,apis.find(a=>a.name===name).id);return invoke(args,0,0,thunk);}
  finally{write(thunk+4,saved);}
 };
 const string=s=>{const p=alloc(s.length+1);Buffer.from(s+'\0').forEach((v,i)=>e.guest_write8(p+i,v));return p;};
 let hwnd=0,parent=0,device=0,heap=0,dll=0,shared=0;const textures=[];
 const bytes=(p,n)=>Array.from({length:n},(_,i)=>e.guest_read8(p+i));
 try{
  dll=api('LoadLibraryA',[string('d3d9.dll')]);assert(dll);
  hwnd=api('CreateWindowExA',[0,string('STATIC'),string('D3D9 texture interface'),0x10000000,0,0,8,6,0,0,0,0]);assert(hwnd);
  parent=api('Direct3DCreate9',[32]);assert(parent);
  const pp=alloc(64);for(let i=0;i<16;i++)write(pp+i*4,0);
  [8,6,22,1,0,0,1,hwnd,1].forEach((n,i)=>write(pp+i*4,n));
  ok(parent,16,0,1,hwnd,0x20,pp,out);device=read(out);assert(device);
  assert.equal(read(read(read(device)+64*4)+4),apis.find(a=>a.name==='IDirect3DDevice9_GetTexture').id,'published Device9 slot 64');
  ok(device,23,4,2,1,0,21,1,out,0);const created=read(out);assert(created);textures.push(created);
  ok(device,65,3,created);
  heap=api('HeapCreate',[0x04000000,4096,0]);assert(heap);
  shared=api('HeapAlloc',[heap,8,64]);assert(shared);
  assert.equal(api('HeapSize',[heap,0,shared]),64);assert.equal(api('HeapValidate',[heap,0,shared]),1);
  const linear=alloc(64),desc=alloc(64),decoy=alloc(73),all=[linear,shared,desc,decoy],sizes=[64,64,64,73];
  assert.equal(new Set(all).size,4);
  all.forEach((p,k)=>{for(let i=0;i<sizes[k];i++)e.guest_write8(p+i,(0x53+k*31+i*17)&255);});
  const snapshot=()=>all.map((p,k)=>bytes(p,sizes[k]));
  function unchanged(before,dst,payload){
   all.forEach((p,k)=>{const want=before[k].slice();if(p===dst)want.splice(16,payload.length,...payload);assert.deepEqual(bytes(p,sizes[k]),want,'complete allocation, inactive buffer and unrelated guards '+k);});
  }
  // Independent authored D3DSURFACE_DESC: A8R8G8B8, SURFACE, usage 0,
  // MANAGED, no multisampling, width 4, height 2. Never a pointer literal oracle.
  const literal=Buffer.alloc(32);[21,1,0,1,0,0,4,2].forEach((v,i)=>literal.writeUInt32LE(v,i*4));
  function describe(texture){
   const before=snapshot();ok(texture,17,0,desc+16);unchanged(before,desc,literal);
  }
  for(const [label,p]of [['linear control',linear],['allocated HEAP_SHARED',shared]]){
   const before=snapshot();console.log(label+' GetTexture(3)');
   let failure;
   try{ok(device,64,3,p+16);}catch(error){failure=error;}
   const texture=failure?0:read(p+16);
   if(texture)textures.push(texture);
   const returned=Buffer.alloc(4);returned.writeUInt32LE(texture);
   unchanged(before,failure?0:p,returned);
   assert.equal(e.guest_span_cursor_bytes(),0,'no leaked span after getter or trap');
   if(failure)throw failure;
   assert(texture,'nonzero returned interface; no guessed numeric address');
   assert.equal(texture,created,'runtime CreateTexture identity, never a pointer literal');
   assert.equal(read(read(read(texture)+17*4)+4),apis.find(a=>a.name==='IDirect3DTexture9_GetLevelDesc').id,'published live Texture9');
   describe(texture);
   const refs=com(texture,1);assert(refs>=2,'AddRef acquires a live reference');
   assert.equal(com(texture,2),refs-1,'Release balances exactly one AddRef');
   const stable=snapshot();
   assert.equal(com(device,64,16,p+16),0x8876086c,'invalid stage');
   assert.equal(com(device,64,3,0),0x8876086c,'null output');
   unchanged(stable,0,[]);
   console.log(label+' PASS HRESULT, live interface, literal desc, guards, ABI and span');
  }
  ok(device,65,3,0);
  assert(com(textures.shift(),2)>0,'getter references survive unbind and creator Release');
  describe(textures[0]);describe(textures[1]);
  assert(com(textures.shift(),2)>0,'shared getter reference survives linear getter Release');
  describe(textures[0]);
  assert.equal(com(textures.pop(),2),0,'last getter reference retires texture');
  const before=snapshot();ok(device,64,3,linear+16);unchanged(before,linear,Buffer.alloc(4));
  assert.equal(read(linear+16),0,'stage3 is unbound');
  console.log('PASS getter-held references survive unbind and creator Release');
 }finally{
  const errors=[],clean=fn=>{try{fn();}catch(error){errors.push(error);}};
  if(device)clean(()=>ok(device,65,3,0));
  for(const texture of textures.reverse())clean(()=>com(texture,2));
  if(device)clean(()=>assert.equal(com(device,2),0));
  if(shared)clean(()=>assert.equal(api('HeapFree',[heap,0,shared]),1));
  if(heap)clean(()=>assert.equal(api('HeapDestroy',[heap]),1));
  if(parent)clean(()=>assert.equal(com(parent,2),0));
  if(hwnd)clean(()=>assert.equal(api('DestroyWindow',[hwnd]),1));
  if(dll)clean(()=>assert.equal(api('FreeLibrary',[dll]),1));
  for(const p of allocations.reverse())clean(()=>e.guest_free(p));
  if(errors.length)throw new AggregateError(errors,'fixture cleanup');
  console.log('cleanup PASS textures, device, shared heap, parent, window, DLL and all guest allocations');
 }
 console.log('PASS D3D9 allocated shared texture interface '+JSON.stringify({moduleSHA256:sha(wasm),loaderPESHA256:sha(pe),calls,outputBytes:4,allocationBytes:64,stackAllocationBytes:8192}));
})().catch(error=>{console.error(error);process.exitCode=1;});
