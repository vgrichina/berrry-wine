#!/usr/bin/env node
'use strict';
// ONE ordinary public COM Clear on a normally allocated 5x4 software target.
// Real x86 vtable calls; literal whole-target oracle, then scissor disabled.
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
 const hwnd=api('CreateWindowExA',[0,string('STATIC'),string('D3D9 scissor Clear fixture'),0x10000000,0,0,16,16,0,0,0,0]);assert(hwnd);
 const parent=api('Direct3DCreate9',[32]);assert(parent);
 const pp=alloc(64);for(let i=0;i<16;i++)write(pp+i*4,0);
 [5,4,22,1,0,0,1,hwnd,1].forEach((n,i)=>write(pp+i*4,n));
 ok(parent,16,0,1,hwnd,0x20,pp,out);const device=read(out);assert(device);
 ok(device,18,0,0,0,out);const backbuffer=read(out);assert(backbuffer);
 ok(device,28,5,4,21,0,0,1,out,0);const target=read(out);assert(target);
 ok(device,37,0,target);ok(device,39,0);
 const background=0xff25496d,inside=0xffca3917,control=0xff315f97;
 const clear=color=>ok(device,43,0,0,1,color,0x3f800000,0);
 const pixels=()=>{
  ok(target,13,lr,0,16);const pitch=read(lr),bits=read(lr+4);assert(bits);assert(pitch>=20);
  const words=[];for(let y=0;y<4;y++)for(let x=0;x<5;x++)words.push(read(bits+y*pitch+x*4));
  ok(target,14);return words;
 };
 // A distinct baseline proves unchanged outside pixels, including every edge.
 clear(background);assert.deepEqual(pixels(),Array(20).fill(background),'baseline literal target');
 const rect=alloc(16);[1,1,4,3].forEach((n,i)=>write(rect+i*4,n));
 ok(device,75,rect);ok(device,57,174,1); // SetScissorRect, SCISSORTESTENABLE.
 clear(inside);const clipped=pixels();
 assert.deepEqual(clipped,[
  background,background,background,background,background,
  background,inside,inside,inside,background,
  background,inside,inside,inside,background,
  background,background,background,background,background
 ],'all 20 literal ARGB pixels: six inside, fourteen unchanged outside');
 ok(device,57,174,0);clear(control);const disabled=pixels();
 assert.deepEqual(disabled,Array(20).fill(control),'disabled scissor clears every pixel with rectangle retained');
 const stats={clears:e.d3d9_gps_stat(2)>>>0,declines:e.d3d9_gps_stat(12)>>>0,readbacks:e.d3d9_gps_stat(6)>>>0};
 assert.equal(stats.clears,3,'three real ring Clears');assert.equal(stats.declines,0,'no production decline');
 ok(device,37,0,backbuffer);com(target,2);com(backbuffer,2);com(device,2);com(parent,2);
 assert.equal(api('DestroyWindow',[hwnd]),1);
 const report={moduleSHA256:sha(wasm),node:process.version,calls,stats,clipped,disabled,
  scope:'Shipped production public COM software render target plus LockRect readback; no WebGL, display, game, depth/stencil or explicit Clear rectangle proof.'};
 if(process.env.D3D9_SCISSOR_EVIDENCE)fs.writeFileSync(path.join(process.env.D3D9_SCISSOR_EVIDENCE,'pixels.json'),JSON.stringify(report,null,2)+'\n');
 console.log('PASS ordinary D3D9 public COM scissor Clear pixels '+JSON.stringify(report));
})().catch(error=>{console.error(error);process.exitCode=1;});
