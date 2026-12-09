#!/usr/bin/env node
'use strict';
// One public XYZ overlapping-triangle scene: depth-only viewport change.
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
 const stack=alloc(8192)+4096,output=alloc(64),out=output+8,result=alloc(8);
 const bytes=(p,n)=>Array.from({length:n},(_,i)=>e.guest_read8(p+i));
 const fill=(p,n)=>{for(let i=0;i<n;i++)e.guest_write8(p+i,(i*17+83)&255);};
 fill(output,64);const outputBefore=bytes(output,64);
 const outputGuards=()=>{const b=bytes(output,64);assert.deepEqual(b.slice(0,8),outputBefore.slice(0,8));assert.deepEqual(b.slice(12),outputBefore.slice(12));};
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
  assert.equal(e.get_esp()>>>0,stack-16);outputGuards();calls++;return read(result);
 }
 const com=(obj,slot,...args)=>invoke([obj,...args],obj,slot);
 const ok=(obj,slot,...args)=>assert.equal(com(obj,slot,...args),0,`COM slot ${slot}`);
 const thunk=e.get_thunk_base()>>>0;
 const api=(name,args)=>{const saved=read(thunk+4);
  try{write(thunk+4,apis.find(a=>a.name===name).id);return invoke(args,0,0,thunk);}
  finally{write(thunk+4,saved);}
 };
 const string=s=>{const p=alloc(s.length+1);Buffer.from(s+'\0').forEach((v,i)=>e.guest_write8(p+i,v));return p;};
 const hwnd=api('CreateWindowExA',[0,string('STATIC'),string('D3D9 viewport depth range'),0x10000000,0,0,16,16,0,0,0,0]);assert(hwnd);
 const parent=api('Direct3DCreate9',[32]);assert(parent);
 const pp=alloc(64);for(let i=0;i<16;i++)write(pp+i*4,0);
 [7,6,22,1,0,0,1,hwnd,1].forEach((n,i)=>write(pp+i*4,n));
 ok(parent,16,0,1,hwnd,0x20,pp,out);const device=read(out);assert(device);
 const bits=n=>new Uint32Array(new Float32Array([n]).buffer)[0];
 let backbuffer=0,target=0,depth=0,observed,first,stats;
 const background=0xff25496d,red=0xffca3917,blue=0xff176bce;
 try{
  ok(device,18,0,0,0,out);backbuffer=read(out);assert(backbuffer);
  ok(device,28,7,6,21,0,0,1,out,0);target=read(out);assert(target);
  ok(device,29,7,6,80,0,0,0,out,0);depth=read(out);assert(depth);
  ok(device,37,0,target);ok(device,39,depth);
  const lock=alloc(32),lr=lock+8;fill(lock,32);const lockBefore=bytes(lock,32);
  const pixels=()=>{
   ok(target,13,lr,0,16);
   const after=bytes(lock,32);assert.deepEqual(after.slice(0,8),lockBefore.slice(0,8));
   assert.deepEqual(after.slice(16),lockBefore.slice(16),'LockRect writes exactly eight bytes');
   const pitch=read(lr),data=read(lr+4);assert.equal(pitch,28);assert(data);
   try{return Array.from({length:42},(_,i)=>read(data+Math.floor(i/7)*pitch+i%7*4));}
   finally{ok(target,14);}
  };
  ok(device,43,0,0,3,background,bits(.9),0);
  assert.deepEqual(pixels(),Array(42).fill(background),'literal full-target clear');
  const matrix=alloc(64);
  [1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1].forEach((n,i)=>write(matrix+i*4,bits(n)));
  for(const t of [256,2,3])ok(device,44,t,matrix);
  ok(device,89,0x42); // XYZ + DIFFUSE: ordinary untransformed input.
  for(const [k,v]of[[7,1],[14,1],[23,2],[15,0],[22,1],[27,0],[28,0],[29,0],[137,0],[168,15],[174,0]])ok(device,57,k,v);
  for(const [k,v]of[[1,2],[2,0],[4,2],[5,0]])ok(device,67,0,k,v);
  ok(device,67,1,1,1);
  const viewport=alloc(40),vp=viewport+8,getter=alloc(40),vertices=alloc(64),v=vertices+8;
  fill(viewport,40);fill(getter,40);fill(vertices,64);
  const getterBefore=bytes(getter,40),vertexBefore=bytes(vertices,64);
  const range=(min,max)=>{
   const fields=[2,1,4,4,bits(min),bits(max)];fields.forEach((n,i)=>write(vp+i*4,n));
   const before=bytes(viewport,40);ok(device,47,vp);
   assert.deepEqual(bytes(viewport,40),before,'SetViewport preserves entire guarded input');
   ok(device,48,getter+8);
   const expected=getterBefore.slice();fields.forEach((n,i)=>{for(let j=0;j<4;j++)expected[8+i*4+j]=(n>>>(j*8))&255;});
   assert.deepEqual(bytes(getter,40),expected,'GetViewport exact 24-byte output plus all guards');
   assert.deepEqual(bytes(viewport,40),before,'getter preserves source');
  };
  const triangle=(z,color)=>{
   [[-.75,.75],[.75,.75],[-.75,-.625]].forEach(([x,y],i)=>{
    [x,y,z].forEach((n,j)=>write(v+i*16+j*4,bits(n)));write(v+i*16+12,color);
   });
   const before=bytes(vertices,64);ok(device,83,4,1,v,16);
   assert.deepEqual(bytes(vertices,64),before,'draw preserves whole guarded vertex input');
   assert.deepEqual(before.slice(0,8),vertexBefore.slice(0,8));assert.deepEqual(before.slice(56),vertexBefore.slice(56));
  };
  // Both triangles have screen corners (2.5,1.5),(5.5,1.5),(2.5,4.25).
  // Only integer sample centres (3,2),(4,2),(3,3) are inside; none is on an edge.
  // Red .25 -> .625 in [.5,1]. Blue .75 -> .5 in [.125,.625], so LESS
  // must replace red. Ignoring either endpoint or the depth-only update fails.
  ok(device,41);range(.5,1);triangle(.25,red);ok(device,42);first=pixels();
  ok(device,41);range(.125,.625);triangle(.75,blue);ok(device,42);observed=pixels();
  stats={draws:e.d3d9_gps_stat(0)>>>0,declines:e.d3d9_gps_stat(12)>>>0};
 }finally{
  ok(device,39,0);if(depth)assert.equal(com(depth,2),0);
  if(backbuffer)ok(device,37,0,backbuffer);
  if(target)assert.equal(com(target,2),0);
  if(backbuffer)com(backbuffer,2);
  assert.equal(com(device,2),0);assert.equal(com(parent,2),0);
  assert.equal(api('DestroyWindow',[hwnd]),1);
 }
 const expected=color=>[
  background,background,background,background,background,background,background,
  background,background,background,background,background,background,background,
  background,background,background,color,color,background,background,
  background,background,background,color,background,background,background,
  background,background,background,background,background,background,background,
  background,background,background,background,background,background,background];
 console.log(JSON.stringify({moduleSHA256:sha(wasm),loaderPESHA256:sha(pe),calls,first,observed,expected:expected(blue),stats,cleanup:true}));
 assert.deepEqual(first,expected(red),'first triangle visible at literal three pixels');
 assert.deepEqual(observed,expected(blue),'nondefault viewport depth-only change makes blue win LESS');
 assert.deepEqual(stats,{draws:2,declines:0});
 console.log('PASS D3D9 viewport depth range: two public XYZ draws, 42 literal pixels, guarded outputs, ABI and cleanup');
})().catch(error=>{console.error(error);process.exitCode=1;});
