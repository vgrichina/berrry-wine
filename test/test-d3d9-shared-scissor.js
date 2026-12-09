#!/usr/bin/env node
'use strict';
// Public x86 COM scissor RECT round trip through allocated HEAP_SHARED storage.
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
 const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);return p;};
 const stack=alloc(8192)+4096,out=alloc(64),result=alloc(8);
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
  for(const [r,v]of Object.entries(guards))assert.equal(e['get_'+r]()>>>0,v,'preserved '+r);
  assert.equal(e.get_eip(),0,'bounded guest return');assert.equal(read(result+4),stack-20,'stdcall cleanup');
  assert.equal(e.guest_span_cursor_bytes(),0,'guest span released on every public return');
  assert.equal(e.get_esp()>>>0,stack-16);calls++;return read(result);
 }
 const com=(obj,slot,...args)=>invoke([obj,...args],obj,slot);
 const ok=(obj,slot,...args)=>assert.equal(com(obj,slot,...args),0,`COM slot ${slot}`);
 const thunk=e.get_thunk_base()>>>0;
 const api=(name,args)=>{const saved=read(thunk+4);
  try{write(thunk+4,apis.find(a=>a.name===name).id);return invoke(args,0,0,thunk);}
  finally{write(thunk+4,saved);}
 };
 const string=s=>{const p=alloc(s.length+1);Buffer.from(s+'\0').forEach((v,i)=>e.guest_write8(p+i,v));return p;};
 const hwnd=api('CreateWindowExA',[0,string('STATIC'),string('D3D9 shared scissor'),0x10000000,0,0,16,16,0,0,0,0]);assert(hwnd);
 const parent=api('Direct3DCreate9',[32]);assert(parent);
 const pp=alloc(64);for(let i=0;i<16;i++)write(pp+i*4,0);
 [320,240,22,1,0,0,1,hwnd,1].forEach((n,i)=>write(pp+i*4,n));
 ok(parent,16,0,1,hwnd,0x20,pp,out);const device=read(out);assert(device);
 // Public allocation establishes that the RECT belongs to HEAP_SHARED authority.
 const heap=api('HeapCreate',[0x04000000,4096,0]);assert(heap);
 const source=api('HeapAlloc',[heap,8,32]),destination=api('HeapAlloc',[heap,8,32]);
 assert(source&&destination);assert.notEqual(source,destination);
 for(const p of [source,destination]){
  assert.equal(api('HeapSize',[heap,0,p]),32);
  assert.equal(api('HeapValidate',[heap,0,p]),1);
 }
 const linearSource=alloc(32),linearDestination=alloc(32);
 const bytes=p=>Array.from({length:32},(_,i)=>e.guest_read8(p+i));
 const a=[3,7,103,179],b=[11,19,211,229];
 function transfer(src,dst,values,label){
  for(const p of [src,dst])for(let i=0;i<32;i++)e.guest_write8(p+i,(i*17+0x53)&255);
  values.forEach((v,i)=>write(src+8+i*4,v));
  const beforeSource=bytes(src),beforeDestination=bytes(dst);
  console.log(label+' SetScissorRect');ok(device,75,src+8);
  assert.deepEqual(bytes(src),beforeSource,'SetScissorRect input immutable including guards');
  console.log(label+' GetScissorRect');ok(device,76,dst+8);
  assert.deepEqual(Array.from({length:4},(_,i)=>read(dst+8+i*4)|0),values,'four exact signed LONG fields');
  assert.deepEqual(bytes(src),beforeSource,'GetScissorRect leaves source immutable');
  const after=bytes(dst);
  assert.deepEqual(after.slice(0,8),beforeDestination.slice(0,8),'eight prefix guard bytes');
  assert.deepEqual(after.slice(24),beforeDestination.slice(24),'eight suffix guard bytes');
  console.log(label+' PASS four signed fields, immutable input, guards, HRESULT, stdcall and nonvolatile registers');
 }
 transfer(linearSource,linearDestination,a,'linear control');
 if(process.argv.includes('--get-only'))transfer(linearSource,destination,b,'allocated shared getter');
 else{
  transfer(source,linearDestination,b,'allocated shared setter');
  transfer(linearSource,destination,a,'allocated shared getter');
  transfer(source,destination,b,'allocated shared round trip');
 }
 for(const p of [source,destination])assert.equal(api('HeapFree',[heap,0,p]),1);
 assert.equal(api('HeapDestroy',[heap]),1);
 assert.equal(com(device,2),0);assert.equal(com(parent,2),0);assert.equal(api('DestroyWindow',[hwnd]),1);
 console.log('PASS D3D9 allocated shared scissor '+JSON.stringify({moduleSHA256:sha(wasm),loaderPESHA256:sha(pe),calls,source,destination,a,b,adjacentBytesPerAllocation:16}));
})().catch(error=>{console.error(error);process.exitCode=1;});
