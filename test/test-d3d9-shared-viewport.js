#!/usr/bin/env node
'use strict';
// Public x86 COM viewport/stateblock round trip through allocated HEAP_SHARED storage.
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
 const hwnd=api('CreateWindowExA',[0,string('STATIC'),string('D3D9 shared viewport'),0x10000000,0,0,16,16,0,0,0,0]);assert(hwnd);
 const parent=api('Direct3DCreate9',[32]);assert(parent);
 const pp=alloc(64);for(let i=0;i<16;i++)write(pp+i*4,0);
 [320,240,22,1,0,0,1,hwnd,1].forEach((n,i)=>write(pp+i*4,n));
 ok(parent,16,0,1,hwnd,0x20,pp,out);const device=read(out);assert(device);
 // HEAP_SHARED is authority-backed guest storage, not merely SharedArrayBuffer
 // linear memory. Never manufacture a pointer into its reserved address range.
 const heap=api('HeapCreate',[0x04000000,4096,0]);assert(heap);
 const source=api('HeapAlloc',[heap,8,40]),destination=api('HeapAlloc',[heap,8,40]);
 assert(source&&destination);assert.notEqual(source,destination);
 for(const p of [source,destination]){
  assert.equal(api('HeapSize',[heap,0,p]),40);
  assert.equal(api('HeapValidate',[heap,0,p]),1);
 }
 const bytes=p=>Array.from({length:40},(_,i)=>e.guest_read8(p+i));
 for(const p of [source,destination])for(let i=0;i<40;i++)e.guest_write8(p+i,(i*17+0x53)&255);
 const sourceGuards=bytes(source),destinationGuards=bytes(destination);
 const a=[4,6,100,80,0x3e800000,0x3f400000],b=[10,20,200,180,0,0x3f800000];
 const put=values=>values.forEach((v,i)=>write(source+8+i*4,v));
 const checkGuards=()=>{
  for(const [p,before]of [[source,sourceGuards],[destination,destinationGuards]]){
   const after=bytes(p);assert.deepEqual(after.slice(0,8),before.slice(0,8),'eight prefix bytes');
   assert.deepEqual(after.slice(32),before.slice(32),'eight suffix bytes');
  }
 };
 const get=expected=>{
  const before=bytes(source);ok(device,48,destination+8);
  assert.deepEqual(Array.from({length:6},(_,i)=>read(destination+8+i*4)),expected,'all six viewport DWORDs including exact float bits');
  assert.deepEqual(bytes(source),before,'GetViewport leaves source untouched');checkGuards();
 };
 put(a);const initial=bytes(source);ok(device,47,source+8);assert.deepEqual(bytes(source),initial,'SetViewport input immutable');get(a);
 ok(device,60); // BeginStateBlock
 put(b);const recorded=bytes(source);ok(device,47,source+8);assert.deepEqual(bytes(source),recorded);get(a);
 ok(device,61,out);const block=read(out);assert(block); // EndStateBlock
 put(a);ok(block,5);get(b); // Apply copies the recorded value despite source reuse.
 ok(device,47,source+8);get(a);ok(block,4); // Capture the changed live value.
 put(b);ok(device,47,source+8);get(b);ok(block,5);get(a);
 assert.equal(com(block,2),0);
 for(const p of [source,destination])assert.equal(api('HeapFree',[heap,0,p]),1);
 assert.equal(api('HeapDestroy',[heap]),1);
 assert.equal(com(device,2),0);assert.equal(com(parent,2),0);assert.equal(api('DestroyWindow',[hwnd]),1);
 console.log('PASS D3D9 allocated shared viewport '+JSON.stringify({moduleSHA256:sha(wasm),loaderPESHA256:sha(pe),calls,source,destination,a,b,adjacentBytes:32}));
})().catch(error=>{console.error(error);process.exitCode=1;});
