#!/usr/bin/env node
'use strict';
// Emulator guest compatibility: public compiled-x86 Texture9 GetLevelDesc output.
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
 const stack=alloc(8192)+4096,out=alloc(4),result=alloc(8);
 let calls=0;
 function invoke(args,obj,slot,target){
  const code=[],word=n=>code.push(n&255,n>>>8&255,n>>>16&255,n>>>24&255);
  for(const a of args.slice().reverse()){code.push(0x68);word(a);}
  if(obj){
   const thunk=read(read(obj)+slot*4);assert(thunk,'published method');
   assert.equal(read(thunk),0xcaca0010,'real COM thunk');
   code.push(0xb8);word(obj);code.push(0x8b,0x00,0xff,0x90);word(slot*4);
  }else{code.push(0xb8);word(target);code.push(0xff,0xd0);}
  code.push(0xa3);word(result);code.push(0x89,0x25);word(result+4);code.push(0xc3);
  const pc=alloc(code.length);code.forEach((v,i)=>e.guest_write8(pc+i,v));
  const guards={ebx:0x13572468,ebp:0x24681357,esi:0x35792468,edi:0x46813579};
  for(const [r,v]of Object.entries(guards))e['set_'+r](v);
  e.set_esp(stack);e.call_func(pc,0,0,0,0);
  for(let n=0;n<100&&e.get_eip();n++)e.run(10000);
  assert.equal(e.get_eip(),0,'bounded guest return');
  for(const [r,v]of Object.entries(guards))assert.equal(e['get_'+r]()>>>0,v,'preserved '+r);
  assert.equal(read(result+4),stack-20,'stdcall cleanup');assert.equal(e.get_esp()>>>0,stack-16);
  assert.equal(e.guest_span_cursor_bytes(),0,'guest span released on every public return');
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
 let hwnd=0,parent=0,device=0,texture=0,heap=0,shared=0;
 try{
  hwnd=api('CreateWindowExA',[0,string('STATIC'),string('D3D9 shared texture level descriptor'),0x10000000,0,0,8,8,0,0,0,0]);assert(hwnd);
  parent=api('Direct3DCreate9',[32]);assert(parent);
  const pp=alloc(64);for(let i=0;i<16;i++)write(pp+i*4,0);
  [8,8,22,1,0,0,1,hwnd,1].forEach((n,i)=>write(pp+i*4,n));
  ok(parent,16,0,1,hwnd,0x20,pp,out);device=read(out);assert(device);
  assert.equal(read(read(read(device)+23*4)+4),apis.find(a=>a.name==='IDirect3DDevice9_CreateTexture').id,'published CreateTexture slot');
  // One ordinary 4x2 A8R8G8B8 texture, one level, usage 0, MANAGED.
  ok(device,23,4,2,1,0,21,1,out,0);texture=read(out);assert(texture);
  assert.equal(read(read(read(texture)+17*4)+4),apis.find(a=>a.name==='IDirect3DTexture9_GetLevelDesc').id,'published Texture9 GetLevelDesc slot');
  // Format=21, SURFACE=1, usage=0, MANAGED=1, NONE=0, quality=0, width=4, height=2.
  // Literal authored DWORDs, independent of private resource layout and linear output.
  const fields=[21,1,0,1,0,0,4,2];
  const literal=[21,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,4,0,0,0,2,0,0,0];
  heap=api('HeapCreate',[0x04000000,4096,0]);assert(heap);
  shared=api('HeapAlloc',[heap,8,64]);assert(shared);
  assert.equal(api('HeapSize',[heap,0,shared]),64);assert.equal(api('HeapValidate',[heap,0,shared]),1);
  assert(shared>=0x80000000 && shared<0x81000000,'allocated shared authority');
  const linear=alloc(64),all=[linear,shared],bytes=p=>Array.from({length:64},(_,i)=>e.guest_read8(p+i));
  assert.notEqual(linear,shared);
  for(const p of all)for(let i=0;i<64;i++)e.guest_write8(p+i,(0x53+i*17)&255);
  for(const [label,p]of [['linear control',linear],['allocated HEAP_SHARED',shared]]){
   const before=all.map(bytes),want=before[all.indexOf(p)].slice();want.splice(16,32,...literal);
   console.log(label+' GetLevelDesc');ok(texture,17,0,p+16);
   assert.deepEqual(fields.map((_,i)=>read(p+16+i*4)),fields,'eight literal authored descriptor fields');
   assert.deepEqual(bytes(p),want,'exact 32-byte descriptor plus sixteen prefix and sixteen suffix guard bytes');
   const other=1-all.indexOf(p);assert.deepEqual(bytes(all[other]),before[other],'other allocation untouched');
   console.log(label+' PASS '+JSON.stringify(literal)+' HRESULT, stdcall, nonvolatiles, span cleanup');
  }
 }finally{
  const errors=[],clean=fn=>{try{fn();}catch(error){errors.push(error);}};
  if(shared)clean(()=>assert.equal(api('HeapFree',[heap,0,shared]),1));
  if(heap)clean(()=>assert.equal(api('HeapDestroy',[heap]),1));
  if(texture)clean(()=>assert.equal(com(texture,2),0,'Release sole texture reference'));
  if(device)clean(()=>assert.equal(com(device,2),0));
  if(parent)clean(()=>assert.equal(com(parent,2),0));
  if(hwnd)clean(()=>assert.equal(api('DestroyWindow',[hwnd]),1));
  for(const p of allocations.reverse())clean(()=>e.guest_free(p));
  if(errors.length)throw new AggregateError(errors,'fixture cleanup');
  console.log('cleanup PASS shared allocation, heap, texture, device, parent, window and all guest allocations');
 }
 console.log('PASS D3D9 allocated shared texture level descriptor '+JSON.stringify({moduleSHA256:sha(wasm),loaderPESHA256:sha(pe),calls,shared,fields:[21,1,0,1,0,0,4,2],outputBytes:32,guardBytes:32}));
})().catch(error=>{console.error(error);process.exitCode=1;});
