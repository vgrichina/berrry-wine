#!/usr/bin/env node
'use strict';
// Public separate-alpha blend contract; exact endpoint factors, no rounding oracle.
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
  assert.equal(e.get_eax()>>>0,read(result),'exact EAX result');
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

 let hwnd=0,parent=0,device=0,back=0,target=0,sys=0,isLocked=false,inScene=false;
 let pitch,enabled,disabled,stats;
 try{
  hwnd=api('CreateWindowExA',[0,string('STATIC'),string('D3D9 separate alpha blend'),0x10000000,0,0,16,16,0,0,0,0]);assert(hwnd);
  parent=api('Direct3DCreate9',[32]);assert(parent);
  const pp=alloc(64);for(let i=0;i<16;i++)write(pp+i*4,0);
  [5,3,22,1,0,0,1,hwnd,1].forEach((n,i)=>write(pp+i*4,n));
  guarded(out,24,4,p=>ok(parent,16,0,1,hwnd,0x20,pp,p));device=read(out+8);assert(device);
  guarded(out,24,4,p=>ok(device,18,0,0,0,p));back=read(out+8);assert(back);
  guarded(out,24,4,p=>ok(device,28,5,3,21,0,0,0,p,0));target=read(out+8);assert(target);
  guarded(out,24,4,p=>ok(device,36,5,3,21,2,p,0));sys=read(out+8);assert(sys);
  guarded(desc,48,32,p=>ok(sys,12,p));
  assert.deepEqual(Array.from({length:8},(_,i)=>read(desc+8+i*4)),[21,1,0,2,0,0,5,3]);
  ok(device,37,0,target);ok(device,39,0);
  const bits=n=>new Uint32Array(new Float32Array([n]).buffer)[0];
  const matrix=alloc(64);
  [1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1].forEach((n,i)=>write(matrix+i*4,bits(n)));
  for(const transform of [256,2,3])ok(device,44,transform,matrix);
  ok(device,89,0x42); // XYZ | DIFFUSE, identity transforms, no shaders.
  // SELECTARG1 DIFFUSE for color and alpha; stage 1 disabled.
  for(const [k,v]of[[1,2],[2,0],[4,2],[5,0]])ok(device,67,0,k,v);
  ok(device,67,1,1,1);
  // ALPHABLENDENABLE; RGB ONE/ONE/ADD; alpha ZERO/ONE/ADD.
  // State numbers and semantics:
  // https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3drenderstatetype
  // https://learn.microsoft.com/en-us/windows/win32/direct3d9/render-target-alpha
  // https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3dblend
  // https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3dblendop
  const states=[[7,0],[14,0],[15,0],[22,1],[27,1],[28,0],[29,0],[137,0],
   [168,15],[174,0],[194,0],[19,2],[20,2],[171,1],[207,1],[208,2],[209,1]];
  for(const [k,v]of states)ok(device,57,k,v);
  function checkStates(separate){
   for(const [k,v]of [...states,[206,separate]]){
    guarded(out,24,4,p=>ok(device,58,k,p));assert.equal(read(out+8),v,'render state '+k);
   }
  }
  const vertices=alloc(96);
  // Viewport corners (.5,.5),(3.5,.5),(3.5,2.5),(.5,2.5).
  // Integer D3D9 sample centers cover x=1..3,y=1..2.
  // Outer edges are half-integers; diagonal 2*x-3*y+.5=0 contains no sample.
  const corners=[[-.8,2/3],[.4,2/3],[.4,-2/3],[-.8,-2/3]];
  [0,1,2,0,2,3].forEach((c,i)=>{
   const [x,y]=corners[c];[x,y,.5].forEach((n,j)=>write(vertices+i*16+j*4,bits(n)));
   write(vertices+i*16+12,0x33224411);
  });
  const vertexBefore=bytes(vertices,96),matrixBefore=bytes(matrix,64);
  function pixels(){
   ok(device,32,target,sys); // Public GetRenderTargetData to SYSTEMMEM.
   guarded(locked,24,8,p=>{ok(sys,13,p,0,16);isLocked=true;});
   pitch=read(locked+8);const data=read(locked+12);assert(data);assert(pitch>=20);assert.equal(pitch%4,0);
   const p=[];for(let y=0;y<3;y++)for(let x=0;x<5;x++)p.push(read(data+y*pitch+x*4));
   ok(sys,14);isLocked=false;return p;
  }
  const clear=()=>ok(device,43,0,0,1,0x55223344,bits(1),0);
  const draw=()=>{ok(device,41);inScene=true;ok(device,83,4,2,vertices,16);ok(device,42);inScene=false;};
  clear();
  assert.deepEqual(pixels(),[
   0x55223344,0x55223344,0x55223344,0x55223344,0x55223344,
   0x55223344,0x55223344,0x55223344,0x55223344,0x55223344,
   0x55223344,0x55223344,0x55223344,0x55223344,0x55223344
  ],'baseline all 15 ARGB pixels');
  ok(device,57,206,1);checkStates(1);draw();enabled=pixels();
  // RGB (34,68,17)+(34,51,68)=(68,119,85); alpha 51*0+85*1=85.
  // These are exact byte sums/copies, below saturation; no rounding choice.
  assert.deepEqual(enabled,[
   0x55223344,0x55223344,0x55223344,0x55223344,0x55223344,
   0x55223344,0x55447755,0x55447755,0x55447755,0x55223344,
   0x55223344,0x55447755,0x55447755,0x55447755,0x55223344
  ],'separate alpha preserves destination alpha; additive RGB, nine untouched exterior pixels');
  // Change ONLY separate-enable among render states, then restore identical
  // destination pixels by Clear. Disabled alpha must inherit RGB ONE/ONE/ADD.
  ok(device,57,206,0);checkStates(0);clear();draw();disabled=pixels();
  assert.deepEqual(disabled,[
   0x55223344,0x55223344,0x55223344,0x55223344,0x55223344,
   0x55223344,0x88447755,0x88447755,0x88447755,0x55223344,
   0x55223344,0x88447755,0x88447755,0x88447755,0x55223344
  ],'disabled alpha sums 51+85=136; same RGB and exterior');
  assert.deepEqual(bytes(vertices,96),vertexBefore,'input vertices unchanged');
  assert.deepEqual(bytes(matrix,64),matrixBefore,'input matrix unchanged');
  stats={draws:e.d3d9_gps_stat(0)>>>0,clears:e.d3d9_gps_stat(2)>>>0,declines:e.d3d9_gps_stat(12)>>>0};
  assert.deepEqual(stats,{draws:2,clears:2,declines:0});
 }finally{
  if(inScene)ok(device,42);
  if(isLocked)ok(sys,14);
  if(device&&back)ok(device,37,0,back);
  if(sys)assert.equal(com(sys,2),0);
  if(target)assert.equal(com(target,2),0);
  if(back)com(back,2);
  if(device)assert.equal(com(device,2),0);
  if(parent)assert.equal(com(parent,2),0);
  if(hwnd)assert.equal(api('DestroyWindow',[hwnd]),1);
  for(const p of allocations.reverse())e.guest_free(p);
 }
 const report={moduleSHA256:sha(wasm),loaderPESHA256:sha(pe),node:process.version,calls,pitch,stats,enabled,disabled,
  scope:'Public guest x86 COM software A8R8G8B8 only; Windows, WebGL, browsers and games untested.'};
 if(process.env.D3D9_SEPARATE_ALPHA_EVIDENCE)fs.writeFileSync(path.join(process.env.D3D9_SEPARATE_ALPHA_EVIDENCE,'pixels.json'),JSON.stringify(report,null,2)+'\n');
 console.log('PASS D3D9 public separate-alpha blend '+JSON.stringify(report));
})().catch(error=>{console.error(error);process.exitCode=1;});

