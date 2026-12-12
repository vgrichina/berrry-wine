'use strict';
// PCM decoding is defined by rate/channels/sample width/frame alignment.
// A file's descriptive average byte rate must not reject decodable PCM.
// Public x86 COM calls, actual Win32 TIDs 1..16 and the real host voice bridge.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {checkLoadPeEntry}=require('../lib/process-boot');
const {createHostImports}=require('../lib/host-imports');
const apis=require('../src/api_table.json');
(async()=>{
 const wasm=fs.readFileSync(process.argv[2]||path.join(__dirname,'../build/wine-assembly.wasm'));
 const module=await WebAssembly.compile(wasm),memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
 const ctx={getMemory:()=>memory.buffer,renderer:null,resourceJson:{},audioClockMs:()=>1000};
 const imports=createHostImports(ctx);Object.assign(imports.host,{memory,create_thread:()=>0,exit_thread:()=>0,terminate_thread:()=>0,create_event:()=>0,set_event:()=>0,reset_event:()=>0,wait_single:()=>0,wait_multiple:()=>0,com_create_instance:()=>0x80004002});
 const opened=[],played=[];
 for(const name of ['voice_open','voice_play_ring']){const real=imports.host[name];imports.host[name]=(...a)=>{if(name==='voice_open')opened.push(a);else played.push({args:a,head:Array.from(new Uint8Array(memory.buffer,a[1],16))});return real(...a);};}
 const owner=(await WebAssembly.instantiate(module,imports)).exports;
 const pe=fs.readFileSync(path.join(__dirname,'binaries/calc.exe'));new Uint8Array(memory.buffer).set(pe,owner.get_staging());
 assert(checkLoadPeEntry(owner.load_pe(pe.length)));owner.init_dx_com_thunks();
 let e=owner,calls=0;const failures=[];
 const rd=p=>e.guest_read32(p)>>>0,wr=(p,v)=>e.guest_write32(p,v>>>0),bytes=(p,n)=>Array.from({length:n},(_,i)=>e.guest_read8(p+i));
 const alloc=n=>{const p=owner.guest_alloc(n)>>>0;assert(p);return p;};
 const allocations=[],a=n=>{const p=alloc(n);allocations.push(p);return p;};
 const stack=a(8192)+4096,pc=a(128),result=a(8),out=a(8),fmt=a(20),desc=a(36),formatOut=a(32),lockOut=a(24);
 function invoke(obj,slot,args,target){
  const code=[],word=v=>code.push(v&255,v>>>8&255,v>>>16&255,v>>>24);
  for(const v of args.slice().reverse()){code.push(0x68);word(v);}
  if(obj){assert.equal(rd(rd(rd(obj)+slot*4)),0xcaca0010);code.push(0xb8);word(obj);code.push(0x8b,0,0xff,0x90);word(slot*4);}
  else{code.push(0xb8);word(target);code.push(0xff,0xd0);}
  code.push(0xa3);word(result);code.push(0x89,0x25);word(result+4);code.push(0xc3);assert(code.length<=128);
  code.forEach((v,i)=>e.guest_write8(pc+i,v));e.invalidate_code_range(pc,128);
  for(const [r,v] of Object.entries({ebx:0x13572468,ebp:0x24681357,esi:0x35792468,edi:0x46813579}))e['set_'+r](v);
  wr(stack,0xdeadbeef);e.set_esp(stack);e.call_func(pc,0,0,0,0);
  for(let i=0;i<100&&e.get_eip();i++)e.run(10000);
  assert.equal(e.get_eip(),0,'bounded synthetic caller continuation');assert.equal(rd(result+4),stack-20,'stdcall');assert.equal(e.get_esp()>>>0,stack-16);assert.equal(rd(stack),0xdeadbeef);
  for(const [r,v] of Object.entries({ebx:0x13572468,ebp:0x24681357,esi:0x35792468,edi:0x46813579}))assert.equal(e['get_'+r]()>>>0,v,r);
  assert.equal(e.guest_span_cursor_bytes(),0);assert.equal(e.guest_span_overflow_count(),0);calls++;return rd(result);
 }
 const com=(obj,slot,...args)=>invoke(obj,slot,[obj,...args]);
 const thunk=owner.get_thunk_base()>>>0,saved=rd(thunk+4);let root=0;
 try{
  wr(thunk+4,apis.find(a=>a.name==='DirectSoundCreate').id);assert.equal(invoke(0,0,[0,out,0],thunk),0);root=rd(out);assert(root);
 }finally{wr(thunk+4,saved);}
 function pcm(avg,align=4,channels=2,bits=16,tag=1,rate=44100){[tag|(channels<<16),rate,avg,align|(bits<<16),0].forEach((v,i)=>wr(fmt+i*4,v));[36,0x100e0,88720,0,fmt,0,0,0,0].forEach((v,i)=>wr(desc+i*4,v));}
 try{
  for(let tid=1;tid<=16;tid++){
   if(tid>1){e=(await WebAssembly.instantiate(module,imports)).exports;e.init_thread(tid-1,owner.get_image_base(),owner.get_code_start(),owner.get_code_end(),owner.get_thunk_base(),owner.get_thunk_end(),owner.get_num_thunks(),owner.get_rsrc_rva());}
   ctx.exports=e;assert.equal(e.get_current_thread_id(),tid,'actual TID');
   // Observed file-derived request and a separate underreported metadata rate.
   for(const avg of [176400,177436,176000]){
    pcm(avg);const input=bytes(fmt,20),descriptor=bytes(desc,36);wr(out,0xa5a5a5a5);wr(out+4,0x12345678);
    const hr=com(root,3,desc,out,0),buffer=rd(out);
    if(hr!==0){failures.push({tid,avg,hr,buffer});assert.equal(buffer,0,'failure clears output');continue;}
    assert(buffer);assert.equal(rd(out+4),0x12345678);assert.deepEqual(bytes(fmt,20),input);assert.deepEqual(bytes(desc,36),descriptor);
    for(let i=0;i<32;i++)e.guest_write8(formatOut+i,0xa6);assert.equal(com(buffer,5,formatOut+4,18,0),0);
    assert.deepEqual(bytes(formatOut,4),[166,166,166,166]);assert.deepEqual(bytes(formatOut+22,10),Array(10).fill(166));
    assert.deepEqual([rd(formatOut+4),rd(formatOut+8),rd(formatOut+12),rd(formatOut+16),e.guest_read8(formatOut+20)|e.guest_read8(formatOut+21)<<8],[0x20001,44100,176400,0x100004,0],'canonical decoder format');
    assert.equal(com(buffer,11,0,16,lockOut,lockOut+4,lockOut+8,lockOut+12,0),0);assert.equal(rd(lockOut+4),16);
    const p=rd(lockOut);assert(p);const sample=Array.from({length:16},(_,i)=>(i*31+tid)&255);sample.forEach((v,i)=>e.guest_write8(p+i,v));
    assert.equal(com(buffer,19,p,16,0,0),0);const n=opened.length,plays=played.length;
    assert.equal(com(buffer,12,0,0,0),0);assert(opened.length>=n);assert.deepEqual(opened.at(-1),[44100,2,16]);assert.equal(played.length,plays+1);assert.deepEqual(played.at(-1).head,sample);assert.equal(played.at(-1).args[2],88720,'real buffer size retained');
    assert.equal(com(buffer,18),0);assert.equal(com(buffer,2),0);
   }
   for(const bad of [[176400,3,2,16,1,44100],[176400,4,0,16,1,44100],[176400,4,2,24,1,44100],[176400,4,2,16,3,44100],[0,4,2,16,1,0]]){
    pcm(...bad);const before=bytes(fmt,20);wr(out,0xa5a5a5a5);assert.equal(com(root,3,desc,out,0),0x88780064,'unsupported decoder format stays BADFORMAT');assert.equal(rd(out),0);assert.deepEqual(bytes(fmt,20),before);
   }
  }
 }finally{
  e=owner;ctx.exports=e;if(root)assert.equal(com(root,2),0);for(const p of allocations.reverse())owner.guest_free(p);ctx.stopAudio?.();
 }
 assert.equal(Object.keys(ctx._voices?._map||{}).length,0,'all real voices released');
 console.log(JSON.stringify({moduleSHA256:crypto.createHash('sha256').update(wasm).digest('hex'),tids:16,calls,failures}));
 assert.deepEqual(failures,[],'decodable PCM survives descriptive byte-rate mismatch');console.log('PASS public PCM average metadata: real TIDs 1..16, storage/voice data/rate/format/guards/lifetime and unsupported format controls');
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
