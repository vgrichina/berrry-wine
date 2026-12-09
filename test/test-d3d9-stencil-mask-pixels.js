#!/usr/bin/env node
'use strict';
// One D24S8 two-pass mask through compiled x86 public COM, with literal pixels.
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
 // Loader context only: no calc application code executes.
 const pe=fs.readFileSync(path.join(__dirname,'binaries/calc.exe'));
 new Uint8Array(memory.buffer).set(pe,e.get_staging());assert(checkLoadPeEntry(e.load_pe(pe.length)));e.init_dx_com_thunks();
 const read=p=>e.guest_read32(p)>>>0,write=(p,n)=>e.guest_write32(p,n>>>0);
 const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);return p;};
 const stack=alloc(8192)+4096,out=alloc(64),lr=alloc(16),result=alloc(24);
 const sentinels=[0x13579bdf,0x2468ace0,0x3579bdf1,0x468ace02]; // EBX, ESI, EDI, EBP.
 let calls=0;
 function invoke(args,obj,slot,target){
  const code=[],word=n=>code.push(n&255,n>>>8&255,n>>>16&255,n>>>24&255);
  for(const [i,opcode]of[0xbb,0xbe,0xbf,0xbd].entries()){code.push(opcode);word(sentinels[i]);}
  for(const a of args.slice().reverse()){code.push(0x68);word(a);}
  if(obj){
   const thunk=read(read(obj)+slot*4);assert(thunk,'published method');
   assert.equal(read(thunk),0xcaca0010,'real COM thunk');
   code.push(0xb8);word(obj);code.push(0x8b,0x00,0xff,0x90);word(slot*4);
  }else{code.push(0xb8);word(target);code.push(0xff,0xd0);}
  code.push(0xa3);word(result);code.push(0x89,0x25);word(result+4);
  for(const [i,modrm]of[0x1d,0x35,0x3d,0x2d].entries()){code.push(0x89,modrm);word(result+8+i*4);}
  code.push(0xc3);
  const pc=alloc(code.length);code.forEach((v,i)=>e.guest_write8(pc+i,v));
  e.set_esp(stack);e.call_func(pc,0,0,0,0);
  for(let n=0;n<100&&e.get_eip();n++)e.run(10000);
  assert.equal(e.get_eip(),0,'bounded guest return');assert.equal(read(result+4),stack-20,'stdcall cleanup');
  assert.equal(e.get_esp()>>>0,stack-16,'outer return stack');
  assert.deepEqual(sentinels.map((_,i)=>read(result+8+i*4)),sentinels,'all four nonvolatile registers');
  calls++;return read(result);
 }
 const com=(obj,slot,...args)=>invoke([obj,...args],obj,slot);
 const ok=(obj,slot,...args)=>assert.equal(com(obj,slot,...args),0,`D3D_OK slot ${slot} call ${calls}`);
 const thunk=e.get_thunk_base()>>>0;
 const api=(name,args)=>{const saved=read(thunk+4);
  try{write(thunk+4,apis.find(a=>a.name===name).id);return invoke(args,0,0,thunk);}
  finally{write(thunk+4,saved);}
 };
 const string=s=>{const p=alloc(s.length+1);Buffer.from(s+'\0').forEach((v,i)=>e.guest_write8(p+i,v));return p;};
 const hwnd=api('CreateWindowExA',[0,string('STATIC'),string('D3D9 stencil mask fixture'),0x10000000,0,0,16,16,0,0,0,0]);assert(hwnd);
 const parent=api('Direct3DCreate9',[32]);assert(parent);
 const pp=alloc(64);for(let i=0;i<16;i++)write(pp+i*4,0);
 [7,6,22,1,0,0,1,hwnd,1].forEach((n,i)=>write(pp+i*4,n));
 ok(parent,16,0,1,hwnd,0x20,pp,out);const device=read(out);assert(device);
 ok(device,18,0,0,0,out);const backbuffer=read(out);assert(backbuffer);
 ok(device,28,7,6,21,0,0,1,out,0);const target=read(out);assert(target);
 ok(device,29,7,6,75,0,0,0,out,0);const depth=read(out);assert(depth); // D24S8.
 ok(device,37,0,target);ok(device,39,depth);
 const B=0xff25496d,M=0xffca3917,C=0xff38b759;
 const bits=n=>new Uint32Array(new Float32Array([n]).buffer)[0];
 const pixels=()=>{
  ok(target,13,lr,0,16);const pitch=read(lr),data=read(lr+4);assert(data);assert(pitch>=28);
  const words=[];for(let y=0;y<6;y++)for(let x=0;x<7;x++)words.push(read(data+y*pitch+x*4));
  ok(target,14);return words;
 };
 // Explicit full-target viewport. Depth is cleared to zero (hostile to LESS),
 // but both depth testing and writes are deliberately disabled for both passes.
 const viewport=alloc(24);[0,0,7,6,0,bits(1)].forEach((n,i)=>write(viewport+i*4,n));ok(device,47,viewport);
 ok(device,43,0,0,7,B,bits(0),0); // TARGET | ZBUFFER | STENCIL; stencil = 0.
 const empty=[
  B,B,B,B,B,B,B,
  B,B,B,B,B,B,B,
  B,B,B,B,B,B,B,
  B,B,B,B,B,B,B,
  B,B,B,B,B,B,B,
  B,B,B,B,B,B,B
 ];
 assert.deepEqual(pixels(),empty,'all 42 baseline pixels');
 const matrix=alloc(64);[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1].forEach((n,i)=>write(matrix+i*4,bits(n)));
 for(const transform of[256,2,3])ok(device,44,transform,matrix);
 ok(device,89,0x42); // XYZ + DIFFUSE, identity WORLD/VIEW/PROJECTION.
 for(const [k,v]of[[7,0],[14,0],[23,2],[15,0],[22,1],[27,0],[28,0],[29,0],[137,0],[174,0],[185,0]])ok(device,57,k,v);
 for(const [k,v]of[[1,2],[2,0],[4,2],[5,0]])ok(device,67,0,k,v);
 ok(device,67,1,1,1);ok(device,65,0,0); // DIFFUSE only; no texture.
 // STENCILENABLE, FAIL=KEEP, ZFAIL=KEEP, PASS=REPLACE, FUNC=ALWAYS,
 // REF=1, read/write masks=255, COLORWRITEENABLE=0.
 for(const [k,v]of[[52,1],[53,1],[54,1],[55,3],[56,8],[57,1],[58,255],[59,255],[168,0]])ok(device,57,k,v);
 const vertices=alloc(48);
 const triangle=(positions,color)=>{
  positions.forEach(([x,y],i)=>{
   [x,y,.5].forEach((n,j)=>write(vertices+i*16+j*4,bits(n)));write(vertices+i*16+12,color);
  });
  ok(device,83,4,1,vertices,16);
 };
 // Independently x_rt=3.5*(x_ndc+1), y_rt=3*(1-y_ndc).
 // Mask corners (1.5,1.5),(5.5,1.5),(1.5,4.25): strict integer samples
 // ONLY (2,2),(3,2),(4,2),(2,3),(3,3). The 3+2 footprint is asymmetric.
 // Diagonal 11*x+16*y=84.5; no edge ties.
 // Float32 rounding is much smaller than the nearest sample-edge distance.
 ok(device,41);triangle([[-4/7,.5],[4/7,.5],[-4/7,-5/12]],M);ok(device,42);
 const masked=pixels();assert.deepEqual(masked,empty,'mask pass writes stencil without changing ANY color pixel');
 // Restore all color channels; EQUAL reference 1; keep stencil on all outcomes.
 ok(device,57,168,15);ok(device,57,56,3);ok(device,57,55,1);
 // Larger triangle corners (.5,.5),(6.5,.5),(.5,5.25).
 // Its 14 strict samples are y1:x1..5, y2:x1..4, y3:x1..3, y4:x1..2.
 // Diagonal 19*x+24*y=135.5; all five mask pixels are inside.
 // Nine other covered pixels must fail EQUAL; 28 exterior pixels stay B.
 ok(device,41);triangle([[-6/7,5/6],[6/7,5/6],[-6/7,-.75]],C);ok(device,42);
 const drawn=pixels();
 assert.deepEqual(drawn,[
  B,B,B,B,B,B,B,
  B,B,B,B,B,B,B,
  B,B,C,C,C,B,B,
  B,B,C,C,B,B,B,
  B,B,B,B,B,B,B,
  B,B,B,B,B,B,B
 ],'all 42 exact ARGB pixels: five masked green, nine stencil-rejected, 28 outside larger triangle');
 const stats={draws:e.d3d9_gps_stat(0)>>>0,clears:e.d3d9_gps_stat(2)>>>0,
  declines:e.d3d9_gps_stat(12)>>>0,readbacks:e.d3d9_gps_stat(6)>>>0};
 assert.equal(stats.draws,2);assert.equal(stats.clears,1);assert.equal(stats.declines,0);
 // Unbind owned surfaces before ordinary Release calls; retained backbuffer
 // reference is returned after restoring it as the device render target.
 ok(device,39,0);assert.equal(com(depth,2),0,'depth final reference');ok(device,37,0,backbuffer);
 assert.equal(com(target,2),0,'target final reference');
 assert.equal(com(backbuffer,2),1,'backbuffer device reference remains');
 assert.equal(com(device,2),0,'device final reference');assert.equal(com(parent,2),0,'parent final reference');
 assert.equal(api('DestroyWindow',[hwnd]),1);
 const report={moduleSHA256:sha(wasm),loaderPESHA256:sha(pe),node:process.version,calls,stats,masked,drawn,
  scope:'One compiled-x86 public COM D24S8 mask, two XYZ triangle draws, software A8R8G8B8 whole-target LockRect. No native Windows, WebGL, browser or game validation; KEEP persistence after the final draw is not separately read.'};
 if(process.env.D3D9_STENCIL_MASK_EVIDENCE)fs.writeFileSync(path.join(process.env.D3D9_STENCIL_MASK_EVIDENCE,'pixels.json'),JSON.stringify(report,null,2)+'\n');
 console.log('PASS D3D9 public COM stencil mask pixels '+JSON.stringify(report));
})().catch(error=>{console.error(error);process.exitCode=1;});
