#!/usr/bin/env node
'use strict';
// One slot-0 target switch after an inset viewport: public compiled x86 COM.
// Literal GetViewport fields and independent whole-target pixel oracle.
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
 const hwnd=api('CreateWindowExA',[0,string('STATIC'),string('D3D9 target viewport reset'),0x10000000,0,0,16,16,0,0,0,0]);assert(hwnd);
 const parent=api('Direct3DCreate9',[32]);assert(parent);
 const pp=alloc(64);for(let i=0;i<16;i++)write(pp+i*4,0);
 [8,8,22,1,0,0,1,hwnd,1].forEach((n,i)=>write(pp+i*4,n));
 ok(parent,16,0,1,hwnd,0x20,pp,out);const device=read(out);assert(device);
 ok(device,18,0,0,0,out);const backbuffer=read(out);assert(backbuffer);
 ok(device,28,6,5,21,0,0,1,out,0);const a=read(out);assert(a);
 ok(device,28,8,8,21,0,0,1,out,0);const b=read(out);assert(b);assert.notEqual(a,b);
 const background=0xff25496d,inside=0xffca3917,untouched=0xff176bce;
 ok(device,35,a,0,untouched);ok(device,35,b,0,background);
 ok(device,37,0,a);ok(device,39,0);
 const bits=n=>new Uint32Array(new Float32Array([n]).buffer)[0];
 const viewport=alloc(32);write(viewport,0x12345678);write(viewport+28,0x87654321);
 const fields=()=>Array.from({length:6},(_,i)=>read(viewport+4+i*4));
 const inset=[2,1,3,3,0x3e800000,0x3f400000];
 inset.forEach((v,i)=>write(viewport+4+i*4,v));ok(device,47,viewport+4);
 ok(device,48,viewport+4);assert.deepEqual(fields(),inset,'inset installed on 6x5 target');
 ok(device,37,0,b);
 ok(device,48,viewport+4);const reset=fields();
 assert.deepEqual(reset,[0,0,8,8,0,0x3f800000],'new 8x8 target resets all six viewport fields');
 assert.equal(read(viewport),0x12345678);assert.equal(read(viewport+28),0x87654321);
 ok(device,38,0,out);assert.equal(read(out),b,'target zero binding');com(b,2);
 const pixels=(surface,w,h)=>{
  ok(surface,13,lr,0,16);const pitch=read(lr),data=read(lr+4);assert(data);assert(pitch>=w*4);
  const words=[];for(let y=0;y<h;y++)for(let x=0;x<w;x++)words.push(read(data+y*pitch+x*4));
  ok(surface,14);return words;
 };
 assert.deepEqual(pixels(a,6,5),Array(30).fill(untouched));
 assert.deepEqual(pixels(b,8,8),Array(64).fill(background));
 const matrix=alloc(64);
 [1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1].forEach((n,i)=>write(matrix+i*4,bits(n)));
 for(const transform of [256,2,3])ok(device,44,transform,matrix);
 ok(device,89,0x42); // XYZ + DIFFUSE: viewport must transform the vertices.
 for(const [k,v]of[[7,0],[14,0],[15,0],[22,1],[27,0],[28,0],[29,0],[137,0],[168,15],[174,0],[194,0]])ok(device,57,k,v);
 for(const [k,v]of[[1,2],[2,0],[4,2],[5,0]])ok(device,67,0,k,v);
 ok(device,67,1,1,1);
 const vertices=alloc(48);
 [[-.875,.875,.5],[.625,.875,.5],[-.875,-.125,.5]].forEach((v,i)=>{
  v.forEach((n,j)=>write(vertices+i*16+j*4,bits(n)));write(vertices+i*16+12,inside);
 });
 // Full 8x8 viewport maps to (.5,.5),(6.5,.5),(.5,4.5).
 // Strict interior integer centers: x>.5, y>.5, 2*x+3*y<14.5.
 // No sample touches an edge; the literal rows below contain 12 red pixels.
 ok(device,41);ok(device,83,4,1,vertices,16);ok(device,42);
 const drawn=pixels(b,8,8);
 assert.deepEqual(drawn,[
  background,background,background,background,background,background,background,background,
  background,inside,inside,inside,inside,inside,background,background,
  background,inside,inside,inside,inside,background,background,background,
  background,inside,inside,background,background,background,background,background,
  background,inside,background,background,background,background,background,background,
  background,background,background,background,background,background,background,background,
  background,background,background,background,background,background,background,background,
  background,background,background,background,background,background,background,background
 ],'all 64 literal pixels: twelve interior, fifty-two preserved background');
 const preserved=pixels(a,6,5);assert.deepEqual(preserved,Array(30).fill(untouched),'old target unchanged after draw');
 const stats={draws:e.d3d9_gps_stat(0)>>>0,declines:e.d3d9_gps_stat(12)>>>0};
 assert.equal(stats.draws,1);assert.equal(stats.declines,0);
 ok(device,37,0,backbuffer);assert.equal(com(a,2),0);assert.equal(com(b,2),0);
 com(backbuffer,2);assert.equal(com(device,2),0);assert.equal(com(parent,2),0);
 assert.equal(api('DestroyWindow',[hwnd]),1);
 console.log('PASS D3D9 target switch viewport reset '+JSON.stringify({moduleSHA256:sha(wasm),loaderPESHA256:sha(pe),calls,reset,drawn,preserved,stats}));
})().catch(error=>{console.error(error);process.exitCode=1;});
