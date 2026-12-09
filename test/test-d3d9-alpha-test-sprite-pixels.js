#!/usr/bin/env node
'use strict';
// One public x86 COM alpha-tested sprite and disabled control, literal 8x8 oracles.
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
 const hwnd=api('CreateWindowExA',[0,string('STATIC'),string('D3D9 alpha-test sprite fixture'),0x10000000,0,0,16,16,0,0,0,0]);assert(hwnd);
 const parent=api('Direct3DCreate9',[32]);assert(parent);
 const pp=alloc(64);for(let i=0;i<16;i++)write(pp+i*4,0);
 [8,8,22,1,0,0,1,hwnd,1].forEach((n,i)=>write(pp+i*4,n));
 ok(parent,16,0,1,hwnd,0x20,pp,out);const device=read(out);assert(device);
 ok(device,18,0,0,0,out);const backbuffer=read(out);assert(backbuffer);
 ok(device,28,8,8,21,0,0,1,out,0);const target=read(out);assert(target);
 ok(device,37,0,target);ok(device,39,0);
 const background=0xff25496d,red=0x7fe13219,green=0x8027bd51,blue=0x81315fd9,yellow=0xffe6c823;
 const bits=n=>new Uint32Array(new Float32Array([n]).buffer)[0];
 const pixels=()=>{
  ok(target,13,lr,0,16);const pitch=read(lr),data=read(lr+4);assert(data);assert(pitch>=32);
  const words=[];for(let y=0;y<8;y++)for(let x=0;x<8;x++)words.push(read(data+y*pitch+x*4));
  ok(target,14);return words;
 };
 ok(device,43,0,0,1,background,bits(1),0);
 assert.deepEqual(pixels(),Array(64).fill(background),'all baseline pixels');
 // Managed, one-level 2x2 A8R8G8B8. Only LockRect-returned storage is written.
 ok(device,23,2,2,1,0,21,1,out,0);const texture=read(out);assert(texture);
 ok(texture,17,0,out);assert.equal(read(out),21);assert.equal(read(out+24),2);assert.equal(read(out+28),2);
 ok(texture,19,0,lr,0,0);const texturePitch=read(lr),textureData=read(lr+4);
 assert(textureData);assert(texturePitch>=8);
 [red,green,blue,yellow].forEach((n,i)=>write(textureData+(i>>1)*texturePitch+(i%2)*4,n));
 ok(texture,20,0);ok(device,65,0,texture);
 ok(device,64,0,out);assert.equal(read(out),texture);
 assert(com(texture,2)>0,'GetTexture reference released; caller texture remains alive');
 const matrix=alloc(64);
 [1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1].forEach((n,i)=>write(matrix+i*4,bits(n)));
 for(const transform of [256,2,3])ok(device,44,transform,matrix);
 ok(device,89,0x102); // XYZ + TEX1; no shaders, identity transforms.
 for(const [k,v]of[[7,0],[14,0],[15,1],[24,128],[25,5],[22,1],[27,0],[28,0],[29,0],[137,0],[168,15],[174,0],[194,0]])ok(device,57,k,v);
 for(const [k,v]of[[15,1],[24,128],[25,5],[27,0]]){
  ok(device,58,k,out);assert.equal(read(out),v,'render state '+k);
 }
 // SELECTARG1 TEXTURE for both RGB and alpha, set 0, no texture transform.
 for(const [k,v]of[[1,2],[2,2],[4,2],[5,2],[11,0],[24,0]]){
  ok(device,67,0,k,v);ok(device,66,0,k,out);assert.equal(read(out),v);
 }
 ok(device,67,1,1,1);
 // CLAMP U/V; POINT min/mag; mip NONE; no sRGB decode.
 for(const [k,v]of[[1,3],[2,3],[5,1],[6,1],[7,0],[11,0]]){
  ok(device,69,0,k,v);ok(device,68,0,k,out);assert.equal(read(out),v);
 }
 const vertices=alloc(120);
 // Target corners (.5,.5),(6.5,.5),(6.5,4.5),(.5,4.5).
 // Identity viewport: x=4*(ndc_x+1), y=4*(1-ndc_y).
 const corners=[[-.875,.875,-.25,-.25],[.625,.875,1.25,-.25],
  [.625,-.125,1.25,1.25],[-.875,-.125,-.25,1.25]];
 [0,1,2,0,2,3].forEach((c,i)=>{
  const [x,y,u,v]=corners[c];[x,y,.5,u,v].forEach((n,j)=>write(vertices+i*20+j*4,bits(n)));
 });
 // Independent oracle, integer D3D9 sample centers: x=1..6, y=1..4.
 // u=(x-.5)/4-.25: {-1/8,1/8,3/8,5/8,7/8,9/8}.
 // v=3*(y-.5)/8-.25: {-1/16,5/16,11/16,17/16}.
 // POINT floor(2*clamp(coord,0,1)), capped at 1, gives columns 000111,
 // rows 0011. Outside UVs exercise CLAMP. No coordinate is at .5.
 // All outer edges are half-integers; shared diagonal 2*x-3*y+.5=0
 // contains no integer sample. Thus neither coverage nor texels need tolerance.
 ok(device,41);ok(device,83,4,2,vertices,20);ok(device,42);
 const tested=pixels();
 // Independent literal ARGB oracle. GREATER 128 rejects top-left 127 and
 // top-right 128; bottom-left 129 and bottom-right 255 copy all four channels.
 assert.deepEqual(tested,[
  0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,
  0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,
  0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,
  0xff25496d,0x81315fd9,0x81315fd9,0x81315fd9,0xffe6c823,0xffe6c823,0xffe6c823,0xff25496d,
  0xff25496d,0x81315fd9,0x81315fd9,0x81315fd9,0xffe6c823,0xffe6c823,0xffe6c823,0xff25496d,
  0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,
  0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,
  0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d
 ],'all 64 ARGB pixels: twelve pass, twelve reject, forty unchanged exterior');
 // Disable only ALPHATESTENABLE, retaining ref/function and all texture state.
 // No Clear separates the draws; the previously rejected texels must appear.
 ok(device,57,15,0);
 for(const [k,v]of[[15,0],[24,128],[25,5],[27,0]]){
  ok(device,58,k,out);assert.equal(read(out),v,'disabled-control state '+k);
 }
 ok(device,41);ok(device,83,4,2,vertices,20);ok(device,42);
 const disabled=pixels();
 assert.deepEqual(disabled,[
  0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,
  0xff25496d,0x7fe13219,0x7fe13219,0x7fe13219,0x8027bd51,0x8027bd51,0x8027bd51,0xff25496d,
  0xff25496d,0x7fe13219,0x7fe13219,0x7fe13219,0x8027bd51,0x8027bd51,0x8027bd51,0xff25496d,
  0xff25496d,0x81315fd9,0x81315fd9,0x81315fd9,0xffe6c823,0xffe6c823,0xffe6c823,0xff25496d,
  0xff25496d,0x81315fd9,0x81315fd9,0x81315fd9,0xffe6c823,0xffe6c823,0xffe6c823,0xff25496d,
  0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,
  0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,
  0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d,0xff25496d
 ],'all 64 ARGB pixels: disabled test copies every texel, forty unchanged exterior');
 const stats={draws:e.d3d9_gps_stat(0)>>>0,clears:e.d3d9_gps_stat(2)>>>0,
  declines:e.d3d9_gps_stat(12)>>>0,readbacks:e.d3d9_gps_stat(6)>>>0,texUploads:e.d3d9_gps_stat(8)>>>0};
 assert.equal(stats.draws,2);assert.equal(stats.clears,1);assert.equal(stats.declines,0);assert.equal(stats.texUploads,1);
 ok(device,65,0,0);assert.equal(com(texture,2),0,'texture released');
 ok(device,37,0,backbuffer);assert.equal(com(target,2),0,'target released');
 com(backbuffer,2);assert.equal(com(device,2),0);assert.equal(com(parent,2),0);
 assert.equal(api('DestroyWindow',[hwnd]),1);
 const report={moduleSHA256:sha(wasm),loaderPESHA256:sha(pe),node:process.version,calls,stats,texturePitch,tested,disabled,
  scope:'Public compiled x86 COM texture lifecycle, POINT/CLAMP sprite and GREATER 128 alpha-test on/off; software A8R8G8B8 whole-target LockRect pixels only. Native Windows, WebGL, browser and games untested.'};
 if(process.env.D3D9_ALPHA_TEST_SPRITE_EVIDENCE)fs.writeFileSync(path.join(process.env.D3D9_ALPHA_TEST_SPRITE_EVIDENCE,'pixels.json'),JSON.stringify(report,null,2)+'\n');
 console.log('PASS D3D9 public COM alpha-test sprite pixels '+JSON.stringify(report));
})().catch(error=>{console.error(error);process.exitCode=1;});
