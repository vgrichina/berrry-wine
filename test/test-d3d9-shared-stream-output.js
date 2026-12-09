#!/usr/bin/env node
'use strict';
// Public x86 COM GetStreamSource output through allocated HEAP_SHARED storage.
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
 const stack=alloc(8192)+4096,out=alloc(64),result=alloc(8);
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
 const hwnd=api('CreateWindowExA',[0,string('STATIC'),string('D3D9 shared stream output'),0x10000000,0,0,16,16,0,0,0,0]);assert(hwnd);
 const parent=api('Direct3DCreate9',[32]);assert(parent);
 const pp=alloc(64);for(let i=0;i<16;i++)write(pp+i*4,0);
 [320,240,22,1,0,0,1,hwnd,1].forEach((n,i)=>write(pp+i*4,n));
 ok(parent,16,0,1,hwnd,0x20,pp,out);const device=read(out);assert(device);
 // All outputs are independently allocated: never infer a shared pointer from a linear one.
 const heap=api('HeapCreate',[0x04000000,4096,0]);assert(heap);
 const shared=Array.from({length:3},()=>api('HeapAlloc',[heap,8,20]));
 assert.equal(new Set(shared).size,3);
 for(const p of shared){assert(p);assert.equal(api('HeapSize',[heap,0,p]),20);assert.equal(api('HeapValidate',[heap,0,p]),1);}
 const linear=Array.from({length:3},()=>alloc(20));
 const all=[...linear,...shared];assert.equal(new Set(all).size,6);
 const bytes=p=>Array.from({length:20},(_,i)=>e.guest_read8(p+i));
 function seed(){all.forEach((p,k)=>{for(let i=0;i<20;i++)e.guest_write8(p+i,(0x53+k*31+i*17)&255);});return all.map(bytes);}
 for(const [slot,name] of [[100,'SetStreamSource'],[101,'GetStreamSource'],[26,'CreateVertexBuffer']])
  assert.equal(read(read(read(device)+slot*4)+4),apis.find(a=>a.name==='IDirect3DDevice9_'+name).id,'published '+name);
 ok(device,26,512,0,0,1,out,0);const buffer=read(out);assert(buffer);
 const refs=()=>read(buffer+4),bindings=()=>read(buffer+20);assert.equal(refs(),1,'creator owns one external reference');assert.equal(bindings(),0);
 ok(device,100,3,buffer,28,36);assert.equal(bindings(),1,'one binding owns the buffer');assert.equal(refs(),1);
 function get(outputs,label,stream=3,expected=[buffer,28,36],retain=false){
  const before=seed(),oldRefs=refs(),oldBindings=bindings();console.log(label+' GetStreamSource');
  ok(device,101,stream,...outputs.map(p=>p+8));
  assert.deepEqual(outputs.map(p=>read(p+8)),expected,'exact pointer/offset/stride');
  all.forEach((p,k)=>{const actual=bytes(p),want=before[k].slice();
   if(outputs.includes(p)){const b=Buffer.alloc(4);b.writeUInt32LE(expected[outputs.indexOf(p)]);want.splice(8,4,...b);}
   assert.deepEqual(actual,want,'full allocation guards and unselected allocation '+k);
  });
  assert.equal(refs(),oldRefs+(expected[0]?1:0),'getter owns exactly one returned reference');
  assert.equal(bindings(),oldBindings,'getter preserves binding ownership');
  if(expected[0]&&!retain){assert.equal(com(read(outputs[0]+8),2),oldRefs,'public Release getter reference');assert.equal(refs(),oldRefs);}
  console.log(label+' PASS values, all guards, ownership, HRESULT and ABI');
 }
 get(linear,'linear control');
 // Each output is shared independently before all three are shared together.
 for(let k=0;k<3;k++)get(linear.map((p,i)=>i===k?shared[i]:p),'shared output '+k);
 get(shared,'all shared');
 get(shared,'unbound neighbor stream',2,[0,0,0]);
 for(const args of [[16,...shared.map(p=>p+8)],...Array.from({length:3},(_,k)=>[3,...shared.map((p,i)=>i===k?0:p+8)])]){
  const before=seed(),oldRefs=refs();assert.equal(com(device,101,...args),0x8876086c);
  assert.deepEqual(all.map(bytes),before,'invalid getter leaves all allocations untouched');assert.equal(refs(),oldRefs,'invalid getter adds no reference');
 }
 // Drop the creator reference while still bound, then obtain a usable owned reference.
 assert.equal(com(buffer,2),0);assert.equal(refs(),0);assert.equal(bindings(),1);
 get(shared,'creator released',3,[buffer,28,36],true);assert.equal(refs(),1);
 ok(device,100,3,0,0,0);assert.equal(refs(),1,'returned reference survives unbind');assert.equal(bindings(),0);
 assert.equal(com(read(shared[0]+8),1),2,'returned object still supports public AddRef');
 assert.equal(com(buffer,2),1);assert.equal(com(buffer,2),0);
 for(const p of shared)assert.equal(api('HeapFree',[heap,0,p]),1);
 assert.equal(api('HeapDestroy',[heap]),1);
 assert.equal(com(device,2),0);assert.equal(com(parent,2),0);assert.equal(api('DestroyWindow',[hwnd]),1);
 console.log('PASS D3D9 allocated shared stream output '+JSON.stringify({moduleSHA256:sha(wasm),loaderPESHA256:sha(pe),calls,shared,linear,stream:3,offset:28,stride:36,guardBytesPerAllocation:16}));
})().catch(error=>{console.error(error);process.exitCode=1;});
