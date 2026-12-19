'use strict';
// Intel SDM Vol. 2, PUNPCKLBW/PUNPCKLWD/PUNPCKLDQ: interleave low dwords, no flags.
// Authored public x86 bytes through real decode/run; no game binary is needed.
// This repair admits only the SSE2 register form; memory forms still fail fast.
const fs=require('fs'),assert=require('assert/strict');
const {checkLoadPeEntry}=require('../lib/process-boot');
const le=n=>[n&255,n>>>8&255,n>>>16&255,n>>>24];
(async()=>{
 const wasm=process.env.WINE_ASSEMBLY_WASM?fs.readFileSync(process.env.WINE_ASSEMBLY_WASM):require('./compile-src').compileSrcWasm();
 const mod=await WebAssembly.compile(wasm),memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true}),imports={};
 for(const i of WebAssembly.Module.imports(mod))(imports[i.module]||={})[i.name]=i.kind==='memory'?memory:()=>0;
 const e=(await WebAssembly.instantiate(mod,imports)).exports,mem=new Uint8Array(memory.buffer),pe=fs.readFileSync('test/binaries/notepad.exe');
 mem.set(pe,e.get_staging());assert(checkLoadPeEntry(e.load_pe(pe.length)));e.set_fault_unmapped(2);
 const input=0xc00000,out=0xc01000,sp=0x1108000,setup=0x1700000;
 const gprs=['eax','ecx','edx','ebx','ebp','esi','edi'];
 const write=(a,bytes)=>bytes.forEach((v,i)=>e.guest_write8(a+i,v));
 const read=(a,n)=>Array.from({length:n},(_,i)=>e.guest_read32(a+4*i)>>>0);
 const save=[...Array.from({length:8},(_,r)=>[0x0f,0x11,5|r<<3,...le(out+16*r)]).flat(),
  ...Array.from({length:8},(_,r)=>[0x0f,0x7f,5|r<<3,...le(out+128+8*r)]).flat(),
  0x9c,0x8f,5,...le(out+192),0xd9,0x35,...le(out+224)];
 function run(at){e.clear_yield();e.set_esp(sp);e.guest_write32(sp,0);e.set_eip(at);e.run(10000);assert.equal(e.get_eip(),0,'return EIP');assert.equal(e.get_esp(),sp+4,'RET length/stack');}
 let count=0,site=0;const groups={};
 function check(label,op,transform,{pc,invalid=false,flags=0xad7,seed=0,pre=[],expectEax=0x71000000,vectors,mmTransform}={}){
  pc??=0x1800000+site++*512;
  const xmm=Array.from({length:8},(_,r)=>[0x81234567+r+seed,0x7f812345+r+seed,0xff800000+r+seed,0xfedcba98+r+seed]);
  if(vectors) vectors.forEach((v,r)=>{if(v)xmm[r]=v.map(x=>x>>>0);});
  const mm=Array.from({length:16},(_,i)=>0xabcd0000+i+seed);
  xmm.flat().concat(mm).forEach((v,i)=>e.guest_write32(input+4*i,v));
  write(setup,[0xdb,0xe3,0xd9,0xe8,
   ...xmm.flatMap((_,r)=>[0x0f,0x10,5|r<<3,...le(input+16*r)]),
   ...Array.from({length:8},(_,r)=>[0x0f,0x6f,5|r<<3,...le(input+128+8*r)]).flat(),
   0xd9,0x35,...le(out+256),0x68,...le(flags),0x9d,0xc3]);run(setup);
  const before=read(out+256,7);gprs.forEach((r,i)=>e['set_'+r](0x71000000+i));
  const code=[...pre,...op,...save,
   // Prefix must not leak into this dword MOV. Branch skips a fail-fast opcode.
   0xa3,...le(out+280),0xb8,...le(0x1234abcd),flags&1?0x72:0x73,2,0x0f,0x0b,0xc3];
  // Repeated calls use the identical body at the same address; setup changes
  // the source values independently, exercising existing decoded code.
  const key=code.join(',');if(check.last?.[pc]!==key){write(pc,code);(check.last||={})[pc]=key;}
  if(invalid){assert.throws(()=>run(pc),WebAssembly.RuntimeError,label);return;}
  run(pc);const expected=xmm.map(v=>v.slice());transform(expected);
  assert.deepEqual(read(out,32),expected.flat(),label+' all XMM/source preservation');
  const expectedMM=mm.slice();if(mmTransform)mmTransform(expectedMM);
  assert.deepEqual(read(out+128,16),expectedMM,label+' MMX state');
  assert.equal(e.guest_read32(out+192),flags,label+' EFLAGS');
  assert.deepEqual(read(out+224,3),before.slice(0,3),label+' x87 control/status/tags');
  assert.equal(e.guest_read32(out+280)>>>0,expectEax,label+' instruction result EAX');
  assert.equal(e.get_eax()>>>0,0x1234abcd,label+' next instruction length/prefix');
  gprs.slice(1).forEach((r,i)=>assert.equal(e['get_'+r]()>>>0,0x71000001+i,label+' '+r));
  count++;groups[label.split('/')[0]]=(groups[label.split('/')[0]]||0)+1;
 }

 const unpack=(v,d,s)=>{const a=v[d].slice(),b=v[s].slice();v[d]=[a[0],b[0],a[1],b[1]];};
 const edge=[0x80000000,0x7fffffff,0xffffffff,0,1,0x80000001,0x7ffffffe,0xfffffffe];
 const vectors=Array.from({length:8},(_,r)=>Array.from({length:4},(_,i)=>edge[(r+i*3)%edge.length]));
 // Actual Rival opcode/address is first: the predecessor decoder must fail here.
 check('actual-register',[0x66,0x0f,0x62,0xc9],v=>unpack(v,1,1),{pc:0xba5e1d,vectors});
 for(let d=0;d<8;d++)for(let s=0;s<8;s++)for(let phase=0;phase<8;phase++){
  const pc=0x1800000+site++*512,op=[0x66,0x0f,0x62,0xc0|d<<3|s];
  const vectors=Array.from({length:8},(_,r)=>Array.from({length:4},(_,i)=>edge[(r+phase+i*3)%8]));
  check('PUNPCKLDQ/cold',op,v=>unpack(v,d,s),{pc,vectors});
  check('PUNPCKLDQ/cached',op,v=>unpack(v,d,s),{pc,vectors:vectors.map(v=>v.slice().reverse()),flags:0x246});
 }
 // Distinct low/high dwords and extreme bit patterns reveal lane order.
 for(const [a,b] of [
  [[0,0x80000000,0x7fffffff,0xffffffff],[0,0x80000000,0x7fffffff,0xffffffff]],
  [[0x80000000,0x7fffffff,0,0xffffffff],[0x7fffffff,0x80000000,0xffffffff,0]],
  [[1,2,3,4],[0,3,2,5]],[[0,3,2,5],[1,2,3,4]]])
  check('lane-asymmetry',[0x66,0x0f,0x62,0xcd],v=>unpack(v,1,5),{vectors:[,a,,,,b]});
 for(const p of [[0x67],[0x64],[0x66]])check('prefix',[...p,0x66,0x0f,0x62,0xc9],v=>unpack(v,1,1),{vectors});
 // CMP leaves a lazy flag producer pending: PUNPCKLDQ must preserve it too.
 check('lazy-flags',[0x66,0x0f,0x62,0xc9],v=>unpack(v,1,1),{vectors,flags:0x246,pre:[0x39,0xc0]});
 // No 66 means MMX, including immediately after SSE2; do not redirect this
 // one-low-dword neighbor to the two-low-dword XMM operation or leak prefix state.
 for(let d=0;d<8;d++)for(let s=0;s<8;s++){
  const mmTransform=m=>{const old=m.slice();m[2*d]=old[2*d];m[2*d+1]=old[2*s];};
  check('MMX-neighbor',[0x66,0x0f,0x62,0xc9,0x0f,0x62,0xc0|d<<3|s],v=>unpack(v,1,1),{vectors,mmTransform});
 }
 check('PCMPGTD-neighbor',[0x66,0x0f,0x66,0xcd],v=>{const a=v[1].slice(),b=v[5].slice();v[1]=a.map((x,i)=>(x|0)>(b[i]|0)?0xffffffff:0);},{vectors});
 check('PCMPEQD-neighbor',[0x66,0x0f,0x76,0xcd],v=>{v[1]=v[1].map((x,i)=>x===v[5][i]?0xffffffff:0);},{vectors});
 check('PSRLDQ-neighbor',[0x66,0x0f,0x73,0xd9,4],v=>{v[1]=[v[1][1],v[1][2],v[1][3],0];},{vectors});
 const invalid=[
  [0xf0,0x66,0x0f,0x62,0xc9],[0xf2,0x0f,0x62,0xc9],[0xf3,0x0f,0x62,0xc9],
  [0xf2,0x66,0x0f,0x62,0xc9],[0xf3,0x66,0x0f,0x62,0xc9],
  ...[input,input+1,0x3ffffff0].map(a=>[0x66,0x0f,0x62,0x0d,...le(a)])];
 for(const op of invalid)check('unsupported',op,()=>{},{invalid:true});
 assert.equal(require('../tools/test-tiers').classifyTest('test-sse2-punpckldq.js'),'unit');
 console.log(JSON.stringify({test:'sse2-punpckldq',count,groups,invalid:invalid.length,tier:'unit'}));
})().catch(err=>{console.error(err);process.exitCode=1;});
