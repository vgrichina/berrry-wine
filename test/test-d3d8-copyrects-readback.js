#!/usr/bin/env node
'use strict';
// IDirect3DDevice8_CopyRects from a render target or the back buffer into a
// system-memory image surface, through the public x86 COM calls. D3D8 has no
// GetRenderTargetData: this is how a game reads its drawing back, and how Game
// Maker's sprite_create_from_surface works (Jumper Three used the empty bitmap
// a failed copy left behind and jumped to 0).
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
 const hwnd=api('CreateWindowExA',[0,string('STATIC'),string('D3D8 CopyRects readback'),0x10000000,0,0,16,16,0,0,0,0]);assert(hwnd);
 const parent=api('Direct3DCreate8',[220]);assert(parent);
 let device=0,back=0,tex=0,target=0,sys=0,small=0,x8=0;
 const B=0xa125496d,I=0x7bca3917,INVALIDCALL=0x8876086c;
 const pixels=(surface,w,h)=>{
  ok(surface,9,locked,0,16); // LockRect, D3DLOCK_READONLY
  const pitch=read(locked),bits=read(locked+4),rows=[];
  for(let y=0;y<h;y++)rows.push(Array.from({length:w},(_,x)=>read(bits+y*pitch+x*4)));
  ok(surface,10);return rows;
 };
 const quad=(p,...v)=>{v.forEach((n,i)=>write(p+i*4,n));return p;};
 try{
  const pp=alloc(64),rect=alloc(32),point=alloc(16);
  for(let i=0;i<16;i++)write(pp+i*4,0);
  [5,4,22,1,0,1,hwnd,1].forEach((n,i)=>write(pp+i*4,n));
  ok(parent,15,0,1,hwnd,0x20,pp,out);device=read(out);assert(device);
  ok(device,16,0,0,out);back=read(out);assert(back);
  ok(device,20,5,4,1,1,21,0,out);tex=read(out);assert(tex); // CreateTexture RENDERTARGET, DEFAULT
  ok(tex,15,0,out);target=read(out);assert(target);
  ok(device,27,5,4,21,out);sys=read(out);assert(sys);
  ok(device,27,3,3,21,out);small=read(out);assert(small);
  ok(device,27,5,4,22,out);x8=read(out);assert(x8);
  ok(device,31,target,0); // SetRenderTarget
  ok(device,36,0,0,1,B,0x3f800000,0);
  ok(device,36,1,quad(rect,1,0,4,2),1,I,0x3f800000,0);
  const drawn=[[B,I,I,I,B],[B,I,I,I,B],[B,B,B,B,B],[B,B,B,B,B]];
  ok(device,28,target,0,0,sys,0);
  assert.deepEqual(pixels(sys,5,4),drawn,'whole render-target texture level');
  // As Game Maker calls it: one rect and one destination point.
  ok(device,28,target,quad(rect,3,1,5,3),1,small,quad(point,1,0));
  assert.deepEqual(pixels(small,3,3),[[0,I,B],[0,B,B],[0,0,0]],'one rect at a destination point');
  // Two rects, no points: each lands at its own source position.
  quad(rect,1,0,2,1);quad(rect+16,0,2,1,3);
  ok(device,28,target,rect,2,small,0);
  assert.deepEqual(pixels(small,3,3),[[0,I,B],[0,B,B],[B,0,0]],'two rects keep their positions');
  assert.equal(com(device,28,target,0,0,x8,0),INVALIDCALL,'formats must match');
  assert.equal(com(device,28,target,quad(rect,3,1,6,3),1,sys,0),INVALIDCALL,'rect outside the source');
  assert.deepEqual(pixels(sys,5,4),drawn,'a refused copy writes nothing');
  ok(device,31,back,0);
  ok(device,36,0,0,1,0xff336699,0x3f800000,0);
  ok(device,28,back,0,0,x8,0);
  assert.deepEqual(pixels(x8,5,4).flat().map(v=>v&0xffffff),Array(20).fill(0x336699),'back buffer');
 }finally{
  for(const o of [x8,small,sys,target,tex,back])if(o)com(o,2);
  if(device)com(device,2);
  com(parent,2);assert.equal(api('DestroyWindow',[hwnd]),1);
  for(const p of allocations.reverse())e.guest_free(p);
 }
 console.log('PASS D3D8 CopyRects render target readback ('+calls+' guest calls)');
})().catch(error=>{console.error(error);process.exitCode=1;});
