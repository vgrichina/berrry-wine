#!/usr/bin/env node
'use strict';
// Public x86 COM SYSTEMMEM -> DEFAULT UpdateTexture after asymmetric AddDirtyRect.
// Unchanged source exterior permits conservative expanded uploads (Microsoft contract).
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
 const hwnd=api('CreateWindowExA',[0,string('STATIC'),string('D3D9 UpdateTexture dirty rectangle fixture'),0x10000000,0,0,16,16,0,0,0,0]);assert(hwnd);
 const parent=api('Direct3DCreate9',[32]);assert(parent);
 const pp=alloc(64);for(let i=0;i<16;i++)write(pp+i*4,0);
 [8,8,22,1,0,0,1,hwnd,1].forEach((n,i)=>write(pp+i*4,n));
 ok(parent,16,0,1,hwnd,0x20,pp,out);const device=read(out);assert(device);
 ok(device,18,0,0,0,out);const backbuffer=read(out);assert(backbuffer);
 ok(device,28,8,8,21,0,0,1,out,0);const target=read(out);assert(target);
 ok(device,37,0,target);ok(device,39,0);
 const background=0xff25496d,red=0xffe13219,green=0xff27bd51,blue=0xff315fd9,yellow=0xffe6c823;
 const bits=n=>new Uint32Array(new Float32Array([n]).buffer)[0];
 const pixels=()=>{
  ok(target,13,lr,0,16);const pitch=read(lr),data=read(lr+4);assert(data);assert(pitch>=32);
  const words=[];for(let y=0;y<8;y++)for(let x=0;x<8;x++)words.push(read(data+y*pitch+x*4));
  ok(target,14);return words;
 };
 ok(device,43,0,0,1,background,bits(1),0);
 assert.deepEqual(pixels(),Array(64).fill(background),'all baseline pixels');
 // Both are one-level A8R8G8B8: SYSTEMMEM source, DEFAULT sampling destination.
 ok(device,23,2,2,1,0,21,2,out,0);const source=read(out);assert(source);
 ok(device,23,2,2,1,0,21,0,out,0);const texture=read(out);assert(texture);
 ok(texture,17,0,out);assert.equal(read(out),21);assert.equal(read(out+24),2);assert.equal(read(out+28),2);
 ok(source,19,0,lr,0,0);const texturePitch=read(lr),textureData=read(lr+4);
 assert(textureData);assert(texturePitch>=8);
 [red,green,blue,yellow].forEach((n,i)=>write(textureData+(i>>1)*texturePitch+(i%2)*4,n));
 ok(source,20,0);ok(device,31,source,texture);ok(device,65,0,texture);
 ok(device,64,0,out);assert.equal(read(out),texture);com(texture,2); // GetTexture reference.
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
 const before=pixels();
 const baseline=[
  background,background,background,background,background,background,background,background,
  background,red,red,red,green,green,green,background,
  background,red,red,red,green,green,green,background,
  background,blue,blue,blue,yellow,yellow,yellow,background,
  background,blue,blue,blue,yellow,yellow,yellow,background,
  background,background,background,background,background,background,background,background,
  background,background,background,background,background,background,background,background,
  background,background,background,background,background,background,background,background
 ];
 assert.deepEqual(before,baseline,'initial UpdateTexture sampled all four texels');
 // Per the API contract the first UpdateTexture consumes the initial dirty state.
 // Write only the right column under NO_DIRTY_UPDATE, then explicitly dirty
 // [1,0,2,2): nonzero left, width 1, height 2. Its transpose misses a texel.
 const rect=alloc(16),purple=0xffa72dc9,orange=0xffeb861f;
 [1,0,2,2].forEach((n,i)=>write(rect+i*4,n));
 ok(source,19,0,lr,rect,0x8000);
 const dirtyPitch=read(lr),dirtyData=read(lr+4);assert.equal(dirtyPitch,texturePitch);
 write(dirtyData,purple);write(dirtyData+dirtyPitch,orange);
 ok(source,20,0);ok(source,21,rect);ok(device,31,source,texture);
 ok(device,41);ok(device,83,4,2,vertices,20);ok(device,42);
 const drawn=pixels(),expected=baseline.map(n=>n===green?purple:n===yellow?orange:n);
 assert.deepEqual(drawn,expected,'all 64 pixels after asymmetric dirty update');
 let changed=0,unchanged=0;
 for(let i=0;i<64;i++){
  if(baseline[i]===green||baseline[i]===yellow){assert.notEqual(drawn[i],before[i]);changed++;}
  else{assert.equal(drawn[i],before[i],'unchanged texture exterior and target background');unchanged++;}
 }
 assert.equal(changed,12);assert.equal(unchanged,52);
 const stats={draws:e.d3d9_gps_stat(0)>>>0,clears:e.d3d9_gps_stat(2)>>>0,
  declines:e.d3d9_gps_stat(12)>>>0,readbacks:e.d3d9_gps_stat(6)>>>0,texUploads:e.d3d9_gps_stat(8)>>>0};
 assert.equal(stats.draws,2);assert.equal(stats.clears,1);assert.equal(stats.declines,0);assert.equal(stats.texUploads,2);
 ok(device,65,0,0);assert.equal(com(texture,2),0,'texture released');assert.equal(com(source,2),0,'source released');
 ok(device,37,0,backbuffer);assert.equal(com(target,2),0,'target released');
 com(backbuffer,2);assert.equal(com(device,2),0);assert.equal(com(parent,2),0);
 assert.equal(api('DestroyWindow',[hwnd]),1);
 const report={moduleSHA256:sha(wasm),loaderPESHA256:sha(pe),node:process.version,calls,stats,texturePitch,dirtyPitch,dirtyRect:[1,0,2,2],changed,unchanged,before,drawn,
  scope:'Public compiled x86 COM SYSTEMMEM UpdateTexture, AddDirtyRect, POINT/CLAMP draws; software A8R8G8B8 whole-target LockRect pixels only. Native Windows, WebGL, browser and games untested.'};
 if(process.env.D3D9_DIRTY_EVIDENCE)fs.writeFileSync(path.join(process.env.D3D9_DIRTY_EVIDENCE,'pixels.json'),JSON.stringify(report,null,2)+'\n');
 console.log('PASS D3D9 public COM UpdateTexture dirty rectangle pixels '+JSON.stringify(report));
})().catch(error=>{console.error(error);process.exitCode=1;});
