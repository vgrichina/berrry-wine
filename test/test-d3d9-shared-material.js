#!/usr/bin/env node
'use strict';
// Public x86 COM material round trip through allocated HEAP_SHARED storage.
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
 const hwnd=api('CreateWindowExA',[0,string('STATIC'),string('D3D9 shared material'),0x10000000,0,0,16,16,0,0,0,0]);assert(hwnd);
 const parent=api('Direct3DCreate9',[32]);assert(parent);
 const pp=alloc(64);for(let i=0;i<16;i++)write(pp+i*4,0);
 [320,240,22,1,0,0,1,hwnd,1].forEach((n,i)=>write(pp+i*4,n));
 ok(parent,16,0,1,hwnd,0x20,pp,out);const device=read(out);assert(device);
 // Public allocation establishes that the D3DMATERIAL9 belongs to HEAP_SHARED authority.
 const heap=api('HeapCreate',[0x04000000,4096,0]);assert(heap);
 const source=api('HeapAlloc',[heap,8,84]),destination=api('HeapAlloc',[heap,8,84]);
 assert(source&&destination);assert.notEqual(source,destination);
 for(const p of [source,destination]){
  assert.equal(api('HeapSize',[heap,0,p]),84);
  assert.equal(api('HeapValidate',[heap,0,p]),1);
 }
 const linearSource=alloc(84),linearDestination=alloc(84);
 const bytes=p=>Array.from({length:84},(_,i)=>e.guest_read8(p+i));
 // RGBA Diffuse, Ambient, Specular, Emissive, then Power. Binary-exact floats.
 const a=[.125,.25,.375,.5, .625,.75,.875,1, 1.125,1.25,1.375,1.5, 1.625,1.75,1.875,2, 17.25];
 const b=[.9375,.8125,.6875,.5625, .4375,.3125,.1875,.0625, 1.9375,1.8125,1.6875,1.5625, 1.4375,1.3125,1.1875,1.0625, 43.5];
 const bits=v=>{const b=new ArrayBuffer(4);new DataView(b).setFloat32(0,v,true);return new DataView(b).getUint32(0,true);};
 function transfer(src,dst,values,label){
  for(const p of [src,dst])for(let i=0;i<84;i++)e.guest_write8(p+i,(i*17+0x53)&255);
  values.forEach((v,i)=>write(src+8+i*4,bits(v)));
  const beforeSource=bytes(src),beforeDestination=bytes(dst);
  console.log(label+' SetMaterial');ok(device,49,src+8);
  assert.deepEqual(bytes(src),beforeSource,'SetMaterial input immutable including guards');
  console.log(label+' GetMaterial');ok(device,50,dst+8);
  assert.deepEqual(Array.from({length:17},(_,i)=>read(dst+8+i*4)),values.map(bits),'all 17 exact material float fields');
  assert.deepEqual(bytes(src),beforeSource,'GetMaterial leaves source immutable');
  const after=bytes(dst);
  assert.deepEqual(after.slice(0,8),beforeDestination.slice(0,8),'eight prefix guard bytes');
  assert.deepEqual(after.slice(76),beforeDestination.slice(76),'eight suffix guard bytes');
  console.log(label+' PASS all diffuse/ambient/specular/emissive/power fields, immutable input, guards, HRESULT, stdcall and nonvolatile registers');
 }
 transfer(linearSource,linearDestination,a,'linear control');
 if(process.argv.includes('--linear-only')){}
 else if(process.argv.includes('--get-only'))transfer(linearSource,destination,b,'allocated shared getter');
 else{
  transfer(source,linearDestination,b,'allocated shared setter');
  transfer(linearSource,destination,a,'allocated shared getter');
  transfer(source,destination,b,'allocated shared round trip');
  // Unaligned storage and raw IEEE-754 payloads must survive without any
  // float conversion (including signed zero, subnormals, infinities and NaNs).
  const raw=[0,0x80000000,1,0x80000001,0x007fffff,0x807fffff,0x00800000,
   0x80800000,0x7f800000,0xff800000,0x7fc12345,0xffc54321,0x7f812345,
   0xff812345,0x3f800001,0xbf800001,0x422e0001];
  for(let repetition=0;repetition<4;repetition++){
   for(const p of [source,destination])for(let i=0;i<84;i++)e.guest_write8(p+i,(i*31+repetition)&255);
   const words=raw.slice(repetition).concat(raw.slice(0,repetition));
   words.forEach((v,i)=>write(source+7+i*4,v));
   const srcBefore=bytes(source),dstBefore=bytes(destination);
   ok(device,49,source+7);ok(device,50,destination+9);
   assert.deepEqual(bytes(source),srcBefore,'unaligned raw source and guards immutable');
   const expected=dstBefore.slice();
   words.forEach((v,i)=>{for(let j=0;j<4;j++)expected[9+i*4+j]=(v>>>(j*8))&255;});
   assert.deepEqual(bytes(destination),expected,'exact 68 raw bytes and every surrounding byte');
  }
  const untouchedSource=bytes(source),untouchedDestination=bytes(destination);
  assert.equal(com(device,49,0),0x8876086c,'NULL SetMaterial');
  assert.equal(com(device,50,0),0x8876086c,'NULL GetMaterial');
  assert.deepEqual(bytes(source),untouchedSource,'NULL calls preserve source');
  assert.deepEqual(bytes(destination),untouchedDestination,'NULL calls preserve destination');
  ok(device,50,linearDestination+8);
  assert.deepEqual(Array.from({length:17},(_,i)=>read(linearDestination+8+i*4)),
   raw.slice(3).concat(raw.slice(0,3)),'failed setter preserves all live material bits');
  // Recording a shared input delegates to the existing state-block policy:
  // it changes the recorded material, then Apply installs that exact payload.
  ok(device,60);
  a.forEach((v,i)=>write(source+8+i*4,bits(v)));
  ok(device,49,source+8);ok(device,61,out);const block=read(out);assert(block);
  ok(device,50,destination+8);
  assert.deepEqual(Array.from({length:17},(_,i)=>read(destination+8+i*4)),
   raw.slice(3).concat(raw.slice(0,3)),'recording leaves live material unchanged');
  ok(block,5);ok(device,50,destination+8);
  assert.deepEqual(Array.from({length:17},(_,i)=>read(destination+8+i*4)),a.map(bits),'Apply preserves recorded shared input');
  assert.equal(com(block,2),0,'state block released');
 }
 for(const p of [source,destination])assert.equal(api('HeapFree',[heap,0,p]),1);
 assert.equal(api('HeapDestroy',[heap]),1);
 assert.equal(com(device,2),0);assert.equal(com(parent,2),0);assert.equal(api('DestroyWindow',[hwnd]),1);
 console.log('PASS D3D9 allocated shared material '+JSON.stringify({moduleSHA256:sha(wasm),loaderPESHA256:sha(pe),calls,source,destination,a,b,adjacentBytesPerAllocation:16}));
})().catch(error=>{console.error(error);process.exitCode=1;});
