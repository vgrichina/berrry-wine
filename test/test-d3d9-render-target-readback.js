#!/usr/bin/env node
'use strict';
// One public x86 COM asymmetric Clear -> GetRenderTargetData -> LockRect.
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
 const read=p=>e.guest_read32(p)>>>0,write=(p,n)=>e.guest_write32(p,n>>>0);
 const allocations=[];
 const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
 const stack=alloc(8192)+4096,out=alloc(24),result=alloc(8),locked=alloc(24),desc=alloc(48);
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
 const bytes=(p,n)=>Array.from({length:n},(_,i)=>e.guest_read8(p+i));
 function guarded(p,n,size,call){
  for(let i=0;i<n;i++)e.guest_write8(p+i,(0x53+i*17)&255);
  const before=bytes(p,n);call(p+8);
  assert.deepEqual(bytes(p,8),before.slice(0,8),'prefix guard');
  assert.deepEqual(bytes(p+8+size,n-8-size),before.slice(8+size),'suffix guard');
 }
 const hwnd=api('CreateWindowExA',[0,string('STATIC'),string('D3D9 render target readback'),0x10000000,0,0,16,16,0,0,0,0]);assert(hwnd);
 const parent=api('Direct3DCreate9',[32]);assert(parent);
 let device=0,back=0,target=0,sys=0,isLocked=false;
 const B=0xa125496d,I=0x7bca3917,C=0xe3315f97;
 let pitch,bits,pixels;
 try{
  const pp=alloc(64);for(let i=0;i<16;i++)write(pp+i*4,0);
  [5,4,22,1,0,0,1,hwnd,1].forEach((n,i)=>write(pp+i*4,n));
  guarded(out,24,4,p=>ok(parent,16,0,1,hwnd,0x20,pp,p));device=read(out+8);assert(device);
  guarded(out,24,4,p=>ok(device,18,0,0,0,p));back=read(out+8);assert(back);
  // Non-lockable, non-multisampled A8R8G8B8 default-pool target.
  guarded(out,24,4,p=>ok(device,28,5,4,21,0,0,0,p,0));target=read(out+8);assert(target);
  guarded(out,24,4,p=>ok(device,36,5,4,21,2,p,0));sys=read(out+8);assert(sys);
  guarded(desc,48,32,p=>ok(sys,12,p));
  assert.deepEqual(Array.from({length:8},(_,i)=>read(desc+8+i*4)),[21,1,0,2,0,0,5,4],'system-memory surface description');
  ok(device,37,0,target);ok(device,39,0);
  const clear=(rect,color)=>ok(device,43,rect?1:0,rect,1,color,0x3f800000,0);
  const rect=alloc(16);
  clear(0,B);
  [1,0,4,2].forEach((v,i)=>write(rect+i*4,v));clear(rect,I);
  [3,2,5,4].forEach((v,i)=>write(rect+i*4,v));clear(rect,C);
  const inputBefore=bytes(rect,16);
  ok(device,32,target,sys); // GetRenderTargetData, no direct target LockRect.
  guarded(locked,24,8,p=>{ok(sys,13,p,0,16);isLocked=true;});
  pitch=read(locked+8);bits=read(locked+12);assert(bits);
  // Exact current software allocation contract; Windows may choose other pitches.
  assert.equal(pitch,20,'software 5-pixel A8R8G8B8 pitch in bytes');
  pixels=[];for(let y=0;y<4;y++)for(let x=0;x<5;x++)pixels.push(read(bits+y*pitch+x*4));
  assert.deepEqual(pixels,[
   B,I,I,I,B,
   B,I,I,I,B,
   B,B,B,C,C,
   B,B,B,C,C
  ],'all 20 literal asymmetric ARGB pixels read with returned pitch');
  assert.deepEqual(bytes(rect,16),inputBefore,'input rectangle unchanged');
  ok(sys,14);isLocked=false;
 }finally{
  if(isLocked)ok(sys,14);
  if(device&&back)ok(device,37,0,back);
  if(sys)assert.equal(com(sys,2),0);
  if(target)assert.equal(com(target,2),0);
  if(back)com(back,2);
  if(device)assert.equal(com(device,2),0);
  assert.equal(com(parent,2),0);assert.equal(api('DestroyWindow',[hwnd]),1);
  for(const p of allocations.reverse())e.guest_free(p);
 }
 console.log('PASS D3D9 render target readback '+JSON.stringify({moduleSHA256:sha(wasm),loaderPESHA256:sha(pe),calls,pitch,pixels}));
})().catch(error=>{console.error(error);process.exitCode=1;});
