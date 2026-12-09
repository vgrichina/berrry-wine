#!/usr/bin/env node
'use strict';
// Guest D3D9 compatibility: compiled-x86 COM clip status, actual allocated HEAP_SHARED.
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
 let hwnd=0,parent=0,device=0,heap=0,dll=0;const shared=[];
 try{
  dll=api('LoadLibraryA',[string('d3d9.dll')]);assert(dll);
  hwnd=api('CreateWindowExA',[0,string('STATIC'),string('D3D9 clip status'),0x10000000,0,0,8,8,0,0,0,0]);assert(hwnd);
  parent=api('Direct3DCreate9',[32]);assert(parent);
  const pp=alloc(64);for(let i=0;i<16;i++)write(pp+i*4,0);
  [8,8,22,1,0,0,1,hwnd,1].forEach((n,i)=>write(pp+i*4,n));
  ok(parent,16,0,1,hwnd,0x20,pp,out);device=read(out);assert(device);
  for(const [slot,name]of [[62,'SetClipStatus'],[63,'GetClipStatus']]){
   assert.equal(read(read(read(device)+slot*4)+4),apis.find(a=>a.name==='IDirect3DDevice9_'+name).id,'published Device9 '+name);
  }
  heap=api('HeapCreate',[0x04000000,4096,0]);assert(heap);
  for(let n=0;n<2;n++){
   const p=api('HeapAlloc',[heap,8,64]);assert(p);shared.push(p);
   assert.equal(api('HeapSize',[heap,0,p]),64);assert.equal(api('HeapValidate',[heap,0,p]),1);
  }
  const linear=[alloc(64),alloc(64)],all=[...linear,...shared],decoy=alloc(73);
  assert.equal(new Set(all).size,4);
  const bytes=(p,n=64)=>Array.from({length:n},(_,i)=>e.guest_read8(p+i));
  for(const p of all)for(let i=0;i<64;i++)e.guest_write8(p+i,(0x53+i*17)&255);
  for(let i=0;i<73;i++)e.guest_write8(decoy+i,(i*19+0x35)&255);
  const decoyBefore=bytes(decoy,73);
  // D3DCS_LEFT=1, TOP=4, FRONT=16: asymmetric union 0x15, intersection 0x04.
  // Independent expected bytes; never use getter output or private device state as oracle.
  const cases=process.argv.includes('--shared')?[[shared[0],shared[1],'shared both']]:[[linear[0],linear[1],'linear control']];
  const initialDst=cases[0][1],initialBefore=all.map(p=>bytes(p));
  ok(device,63,initialDst+16);
  for(let i=0;i<all.length;i++){
   const want=initialBefore[i].slice();
   if(all[i]===initialDst)want.splice(16,8,0,0,0,0,255,255,255,255);
   assert.deepEqual(bytes(all[i]),want,'initial status and whole-allocation guards');
  }
  assert.deepEqual(bytes(decoy,73),decoyBefore);
  // Distinct authored DWORDs and independent little-endian expectations.
  // Include PLANE5 and the documented reset sentinel to catch truncation.
  const statuses=[
   {words:[0x15,0x04],literal:[0x15,0,0,0,0x04,0,0,0]},
   {words:[0x822,0x800],literal:[0x22,8,0,0,0,8,0,0]},
   {words:[0,0xffffffff],literal:[0,0,0,0,255,255,255,255]},
  ];
  for(const [src,dst,label]of cases)for(const {words,literal}of statuses){
   words.forEach((v,i)=>write(src+16+i*4,v));
   const before=all.map(p=>bytes(p));let failure;
   try{
    console.log(label+' SetClipStatus');ok(device,62,src+16);console.log(label+' setter HRESULT0 ABI/full-stack PASS');
    for(let i=0;i<all.length;i++)assert.deepEqual(bytes(all[i]),before[i],'setter leaves all allocations immutable');
    // Caller memory may be reused immediately; the device owns a value copy.
    for(let i=0;i<8;i++)e.guest_write8(src+16+i,0xa9);
    before[all.indexOf(src)].splice(16,8,...Array(8).fill(0xa9));
    for(const bad of [0,0xfffffffc,0x90000000])for(const slot of [62,63]){
     assert.equal(com(device,slot,bad),0x8876086c,'invalid status pointer rejected');
     for(let i=0;i<all.length;i++)assert.deepEqual(bytes(all[i]),before[i],'invalid call leaves all allocations intact');
    }
    console.log(label+' GetClipStatus');ok(device,63,dst+16);
    ok(device,63,dst+16); // Reading does not consume or reset status.
   }catch(error){failure=error;}
   for(let i=0;i<all.length;i++){
    const want=before[i].slice();if(all[i]===dst&&!failure)want.splice(16,8,...literal);
    assert.deepEqual(bytes(all[i]),want,'complete allocation including inactive input and prefix/suffix guards');
   }
   assert.deepEqual(bytes(decoy,73),decoyBefore,'unrelated allocation intact');
   assert.equal(e.guest_span_cursor_bytes(),0,'no leaked span after success or trap');
   if(failure){console.error(label+' FAILED '+failure.message);throw failure;}
   else console.log(label+' PASS literal '+Buffer.from(literal).toString('hex')+', full allocation/inactive/decoy/stack guards, ABI and span');
  }

 }finally{
  const errors=[],clean=fn=>{try{fn();}catch(error){errors.push(error);}};
  for(const p of shared)clean(()=>assert.equal(api('HeapFree',[heap,0,p]),1));
  if(heap)clean(()=>assert.equal(api('HeapDestroy',[heap]),1));
  if(device)clean(()=>assert.equal(com(device,2),0));
  if(parent)clean(()=>assert.equal(com(parent,2),0));
  if(hwnd)clean(()=>assert.equal(api('DestroyWindow',[hwnd]),1));
  if(dll)clean(()=>assert.equal(api('FreeLibrary',[dll]),1));
  for(const p of allocations.reverse())clean(()=>e.guest_free(p));
  if(errors.length)throw new AggregateError(errors,'fixture cleanup');
  console.log('cleanup PASS shared allocations, heap, device, parent, window, DLL and all guest allocations');
 }
 console.log('PASS D3D9 allocated shared clip status '+JSON.stringify({moduleSHA256:sha(wasm),loaderPESHA256:sha(pe),calls,shared,outputBytes:8,allocationBytes:64,stackAllocationBytes:8192}));
})().catch(error=>{console.error(error);process.exitCode=1;});
