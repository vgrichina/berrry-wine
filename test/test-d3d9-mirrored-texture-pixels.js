#!/usr/bin/env node
'use strict';
// One public x86 COM MIRROR quad and CLAMP control, literal independent 18x4 oracles.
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
  // Distinct stdcall nonvolatile register sentinels, set by ordinary x86.
  const saved=[[0xbb,'ebx',0x13579bdf],[0xbd,'ebp',0x2468ace0],
   [0xbe,'esi',0x31415926],[0xbf,'edi',0x27182818]];
  for(const [op,,value]of saved){code.push(op);word(value);}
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
  assert.equal(e.get_esp()>>>0,stack-16);for(const [,reg,value]of saved)assert.equal(e['get_'+reg]()>>>0,value,reg+' preserved');
  assert.equal(e.get_eax()>>>0,read(result),'exact EAX result');calls++;return read(result);
 }
 const com=(obj,slot,...args)=>invoke([obj,...args],obj,slot);
 const ok=(obj,slot,...args)=>assert.equal(com(obj,slot,...args),0,`COM slot ${slot}`);
 const thunk=e.get_thunk_base()>>>0;
 const api=(name,args)=>{const saved=read(thunk+4);
  try{write(thunk+4,apis.find(a=>a.name===name).id);return invoke(args,0,0,thunk);}
  finally{write(thunk+4,saved);}
 };
 const string=s=>{const p=alloc(s.length+1);Buffer.from(s+'\0').forEach((v,i)=>e.guest_write8(p+i,v));return p;};
 const hwnd=api('CreateWindowExA',[0,string('STATIC'),string('D3D9 mirrored-texture fixture'),0x10000000,0,0,16,16,0,0,0,0]);assert(hwnd);
 const parent=api('Direct3DCreate9',[32]);assert(parent);
 const pp=alloc(64);for(let i=0;i<16;i++)write(pp+i*4,0);
 [18,4,22,1,0,0,1,hwnd,1].forEach((n,i)=>write(pp+i*4,n));
 ok(parent,16,0,1,hwnd,0x20,pp,out);const device=read(out);assert(device);
 ok(device,18,0,0,0,out);const backbuffer=read(out);assert(backbuffer);
 ok(device,28,18,4,21,0,0,1,out,0);const target=read(out);assert(target);
 ok(device,37,0,target);ok(device,39,0);
 const background=0xff25496d,red=0xffe13219,green=0xff27bd51,blue=0xff315fd9,yellow=0xffe6c823;
 const bits=n=>new Uint32Array(new Float32Array([n]).buffer)[0];
 const pixels=()=>{
  ok(target,13,lr,0,16);const pitch=read(lr),data=read(lr+4);assert(data);assert(pitch>=72);
  const words=[];for(let y=0;y<4;y++)for(let x=0;x<18;x++)words.push(read(data+y*pitch+x*4));
  ok(target,14);return words;
 };
 ok(device,43,0,0,1,background,bits(1),0);
 assert.deepEqual(pixels(),Array(72).fill(background),'all baseline pixels');
 // Managed, one-level nonsymmetric 4x1 A8R8G8B8. Only LockRect-returned storage is written.
 ok(device,23,4,1,1,0,21,1,out,0);const texture=read(out);assert(texture);
 ok(texture,17,0,out);assert.equal(read(out),21);assert.equal(read(out+24),4);assert.equal(read(out+28),1);
 ok(texture,19,0,lr,0,0);const texturePitch=read(lr),textureData=read(lr+4);
 assert(textureData);assert(texturePitch>=16);
 [red,green,blue,yellow].forEach((n,i)=>write(textureData+i*4,n));
 ok(texture,20,0);ok(device,65,0,texture);
 ok(device,64,0,out);assert.equal(read(out),texture);assert(com(texture,2)>0); // GetTexture reference; caller still owns it.
 const matrix=alloc(64);
 [1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1].forEach((n,i)=>write(matrix+i*4,bits(n)));
 for(const transform of [256,2,3])ok(device,44,transform,matrix);
 ok(device,89,0x102); // XYZ + TEX1; no shaders, identity transforms.
 for(const [k,v]of[[7,0],[14,0],[15,0],[22,1],[27,0],[28,0],[29,0],[137,0],[168,15],[174,0],[194,0]])ok(device,57,k,v);
 // SELECTARG1 TEXTURE for both RGB and alpha, set 0, no texture transform.
 for(const [k,v]of[[1,2],[2,2],[4,2],[5,2],[11,0],[24,0]]){
  ok(device,67,0,k,v);ok(device,66,0,k,out);assert.equal(read(out),v);
 }
 ok(device,67,1,1,1);
 // MIRROR U, CLAMP V; POINT min/mag; mip NONE; no sRGB decode.
 for(const [k,v]of[[1,2],[2,3],[5,1],[6,1],[7,0],[11,0]]){
  ok(device,69,0,k,v);ok(device,68,0,k,out);assert.equal(read(out),v);
 }
 const vertices=alloc(120);
 // Target corners (.5,.5),(16.5,.5),(16.5,2.5),(.5,2.5).
 // Identity viewport: x=9*(ndc_x+1), y=2*(1-ndc_y).
 const corners=[[-17/18,.75,-2,.5],[5/6,.75,2,.5],
  [5/6,-.25,2,.5],[-17/18,-.25,-2,.5]];
 [0,1,2,0,2,3].forEach((c,i)=>{
  const [x,y,u,v]=corners[c];[x,y,.5,u,v].forEach((n,j)=>write(vertices+i*20+j*4,bits(n)));
 });
 // Integer pixel centers x=1..16,y=1..2. u=(x-.5)/4-2 gives
 // -15/8,-13/8,...,15/8; v=1/2 is the sole row's center.
 // Each U is a texel center, 1/8 from a boundary. Mirroring at every
 // integer gives ABCD DCBA ABCD DCBA. CLAMP gives AAAAAAAAA BC DDDDD.
 // The half-integer exterior edges and shared diagonal y=(x+3.5)/8
 // avoid integer sample centers. Float32 endpoint rounding is far below
 // the texel/coverage margins. No production oracle or tolerance is used.
 ok(device,41);ok(device,83,4,2,vertices,20);ok(device,42);
 const drawn=pixels();
 assert.deepEqual(drawn,[
  background,background,background,background,background,background,background,background,background,background,background,background,background,background,background,background,background,background,
  background,red,green,blue,yellow,yellow,blue,green,red,red,green,blue,yellow,yellow,blue,green,red,background,
  background,red,green,blue,yellow,yellow,blue,green,red,red,green,blue,yellow,yellow,blue,green,red,background,
  background,background,background,background,background,background,background,background,background,background,background,background,background,background,background,background,background,background
 ],'MIRROR: all 72 literal ARGB pixels, including 40 untouched exterior');
 ok(device,69,0,1,3);ok(device,68,0,1,out);assert.equal(read(out),3);
 ok(device,43,0,0,1,background,bits(1),0);
 ok(device,41);ok(device,83,4,2,vertices,20);ok(device,42);
 const clamped=pixels();
 assert.deepEqual(clamped,[
  background,background,background,background,background,background,background,background,background,background,background,background,background,background,background,background,background,background,
  background,red,red,red,red,red,red,red,red,red,green,blue,yellow,yellow,yellow,yellow,yellow,background,
  background,red,red,red,red,red,red,red,red,red,green,blue,yellow,yellow,yellow,yellow,yellow,background,
  background,background,background,background,background,background,background,background,background,background,background,background,background,background,background,background,background,background
 ],'CLAMP control: all 72 literal ARGB pixels');
 assert.notDeepEqual(drawn,clamped,'ADDRESSU affects pixels');
 ok(texture,19,0,lr,0,16);assert.equal(read(lr),texturePitch);
 assert.deepEqual(Array.from({length:16},(_,i)=>e.guest_read8(read(lr+4)+i)),
  [0x19,0x32,0xe1,0xff,0x51,0xbd,0x27,0xff,0xd9,0x5f,0x31,0xff,0x23,0xc8,0xe6,0xff],
  'all source texture bytes preserved after both draws');
 ok(texture,20,0);
 const stats={draws:e.d3d9_gps_stat(0)>>>0,clears:e.d3d9_gps_stat(2)>>>0,
  declines:e.d3d9_gps_stat(12)>>>0,readbacks:e.d3d9_gps_stat(6)>>>0,texUploads:e.d3d9_gps_stat(8)>>>0};
 assert.equal(stats.draws,2);assert.equal(stats.clears,2);assert.equal(stats.declines,0);assert.equal(stats.texUploads,1);
 ok(device,65,0,0);assert.equal(com(texture,2),0,'texture released');
 ok(device,37,0,backbuffer);assert.equal(com(target,2),0,'target released');
 com(backbuffer,2);assert.equal(com(device,2),0);assert.equal(com(parent,2),0);
 assert.equal(api('DestroyWindow',[hwnd]),1);
 const report={moduleSHA256:sha(wasm),loaderPESHA256:sha(pe),node:process.version,calls,stats,texturePitch,drawn,clamped,
  scope:'Public compiled x86 COM texture lifecycle and POINT/MIRROR draw and CLAMP control; software A8R8G8B8 whole-target LockRect pixels only. Native Windows, WebGL, browser and games untested.'};
 if(process.env.D3D9_MIRROR_EVIDENCE)fs.writeFileSync(path.join(process.env.D3D9_MIRROR_EVIDENCE,'pixels.json'),JSON.stringify(report,null,2)+'\n');
 console.log('PASS D3D9 public COM mirrored texture pixels '+JSON.stringify(report));
})().catch(error=>{console.error(error);process.exitCode=1;});
