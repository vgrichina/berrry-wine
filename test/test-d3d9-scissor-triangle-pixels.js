#!/usr/bin/env node
'use strict';
// One ordinary public x86 COM triangle with scissor on/off; literal 7x6 oracles.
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
 // Existing PE supplies loader context only; none of its application code runs.
 const pe=fs.readFileSync(path.join(__dirname,'binaries/calc.exe'));
 new Uint8Array(memory.buffer).set(pe,e.get_staging());assert(checkLoadPeEntry(e.load_pe(pe.length)));e.init_dx_com_thunks();
 const read=p=>e.guest_read32(p)>>>0,write=(p,n)=>e.guest_write32(p,n>>>0);
 const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);return p;};
 const stack=alloc(8192)+4096,out=alloc(64),lr=alloc(16),result=alloc(8);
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
  e.set_esp(stack);e.call_func(pc,0,0,0,0);
  for(let n=0;n<100&&e.get_eip();n++)e.run(10000);
  assert.equal(e.get_eip(),0,'bounded guest return');assert.equal(read(result+4),stack-20,'stdcall cleanup');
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
 const hwnd=api('CreateWindowExA',[0,string('STATIC'),string('D3D9 scissor triangle fixture'),0x10000000,0,0,16,16,0,0,0,0]);assert(hwnd);
 const parent=api('Direct3DCreate9',[32]);assert(parent);
 const pp=alloc(64);for(let i=0;i<16;i++)write(pp+i*4,0);
 [7,6,22,1,0,0,1,hwnd,1].forEach((n,i)=>write(pp+i*4,n));
 ok(parent,16,0,1,hwnd,0x20,pp,out);const device=read(out);assert(device);
 ok(device,18,0,0,0,out);const backbuffer=read(out);assert(backbuffer);
 ok(device,28,7,6,21,0,0,1,out,0);const target=read(out);assert(target);
 ok(device,37,0,target);ok(device,39,0);
 const background=0xff25496d,inside=0xffca3917,control=0xff38b759;
 const bits=n=>new Uint32Array(new Float32Array([n]).buffer)[0];
 const pixels=()=>{
  ok(target,13,lr,0,16);const pitch=read(lr),data=read(lr+4);assert(data);assert(pitch>=28);
  const words=[];for(let y=0;y<6;y++)for(let x=0;x<7;x++)words.push(read(data+y*pitch+x*4));
  ok(target,14);return words;
 };
 ok(device,43,0,0,1,background,bits(1),0);
 assert.deepEqual(pixels(),Array(42).fill(background),'all baseline pixels');
 const matrix=alloc(64);
 [1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1].forEach((n,i)=>write(matrix+i*4,bits(n)));
 for(const transform of [256,2,3])ok(device,44,transform,matrix);
 ok(device,89,0x42); // XYZ + DIFFUSE; identity WORLD/VIEW/PROJECTION.
 for(const [k,v]of[[7,0],[14,0],[15,0],[22,1],[27,0],[28,0],[29,0],[137,0],[168,15],[174,0]])ok(device,57,k,v);
 for(const [k,v]of[[1,2],[2,0],[4,2],[5,0]])ok(device,67,0,k,v);
 ok(device,67,1,1,1);ok(device,65,0,0); // DIFFUSE only, no texture.
 const viewport=alloc(24);
 [0,0,7,6,0,bits(1)].forEach((n,i)=>write(viewport+i*4,n));ok(device,47,viewport);
 const vertices=alloc(48);
 [[-6/7,5/6],[6/7,5/6],[-6/7,-.75]].forEach(([x,y],i)=>{
  [x,y,.5].forEach((n,j)=>write(vertices+i*16+j*4,bits(n)));
  write(vertices+i*16+12,inside);
 });
 // Independently: x_rt=3.5*(x_ndc+1), y_rt=3*(1-y_ndc).
 // Corners (.5,.5),(6.5,.5),(.5,5.25). Strict interior integer samples:
 // y=1: x=1..5; y=2: x=1..4; y=3: x=1..3; y=4: x=1..2.
 // Diagonal 19*x+24*y=135.5; no integer sample lies on any edge.
 // Float32 input rounding is far below the smallest sample-edge distance.
 // Scissor [2,1,4,4) keeps x=2,3 at y=1,2,3: SIX pixels.
 // x=1, x=4 and y=4 witnesses distinguish every half-open boundary.
 const rect=alloc(16);[2,1,4,4].forEach((n,i)=>write(rect+i*4,n));
 ok(device,75,rect);ok(device,57,174,1); // SetScissorRect, SCISSORTESTENABLE.
 ok(device,76,out);assert.deepEqual([0,4,8,12].map(i=>read(out+i)),[2,1,4,4]);
 ok(device,58,174,out);assert.equal(read(out),1);
 ok(device,41);ok(device,83,4,1,vertices,16);ok(device,42);
 const clipped=pixels();
 assert.deepEqual(clipped,[
  background,background,background,background,background,background,background,
  background,background,inside,inside,background,background,background,
  background,background,inside,inside,background,background,background,
  background,background,inside,inside,background,background,background,
  background,background,background,background,background,background,background,
  background,background,background,background,background,background,background
 ],'all 42 ARGB pixels: six scissored triangle samples, 36 unchanged background');
 // Retain the rectangle, disable only its enable state, and redraw the same
 // triangle in a distinct color. No Clear can conceal untouched pixels.
 ok(device,57,174,0);ok(device,58,174,out);assert.equal(read(out),0);
 for(let i=0;i<3;i++)write(vertices+i*16+12,control);
 ok(device,41);ok(device,83,4,1,vertices,16);ok(device,42);
 const disabled=pixels();
 assert.deepEqual(disabled,[
  background,background,background,background,background,background,background,
  background,control,control,control,control,control,background,
  background,control,control,control,control,background,background,
  background,control,control,control,background,background,background,
  background,control,control,background,background,background,background,
  background,background,background,background,background,background,background
 ],'all 42 ARGB pixels: disabled scissor exposes fourteen triangle samples, 28 untouched background');
 const stats={draws:e.d3d9_gps_stat(0)>>>0,clears:e.d3d9_gps_stat(2)>>>0,
  declines:e.d3d9_gps_stat(12)>>>0,readbacks:e.d3d9_gps_stat(6)>>>0};
 assert.equal(stats.draws,2,'two public ring draws');assert.equal(stats.clears,1);
 assert.equal(stats.declines,0,'no production decline');
 ok(device,37,0,backbuffer);com(target,2);com(backbuffer,2);com(device,2);com(parent,2);
 assert.equal(api('DestroyWindow',[hwnd]),1);
 const report={moduleSHA256:sha(wasm),loaderPESHA256:sha(pe),node:process.version,calls,stats,clipped,disabled,
  scope:'Public compiled x86 COM XYZ triangle, SetScissorRect and SetRenderState; software A8R8G8B8 full-target LockRect proof. Native Windows, WebGL, browser and games untested.'};
 if(process.env.D3D9_SCISSOR_TRIANGLE_EVIDENCE)fs.writeFileSync(path.join(process.env.D3D9_SCISSOR_TRIANGLE_EVIDENCE,'pixels.json'),JSON.stringify(report,null,2)+'\n');
 console.log('PASS D3D9 public COM scissor triangle pixels '+JSON.stringify(report));
})().catch(error=>{console.error(error);process.exitCode=1;});
