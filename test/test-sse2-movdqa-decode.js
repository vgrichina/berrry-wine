'use strict';
// Intel SDM: https://intel.github.io/SDM/instruction/PSRLDQ.html
// Authored bytes through real decode/run, with no guest instruction patches.
// A decoder failure at the following PSRLDQ reports the block's MOVDQA EIP.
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
 function check(label,op,transform,{pc,invalid=false,flags=0xad7,seed=0,pre=[],expectEax=0x71000000}={}){
  pc??=0x1800000+site++*512;
  const xmm=Array.from({length:8},(_,r)=>[0x81234567+r+seed,0x7f812345+r+seed,0xff800000+r+seed,0xfedcba98+r+seed]);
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
  assert.deepEqual(read(out+128,16),mm,label+' MMX preservation');
  assert.equal(e.guest_read32(out+192),flags,label+' EFLAGS');
  assert.deepEqual(read(out+224,3),before.slice(0,3),label+' x87 control/status/tags');
  assert.equal(e.guest_read32(out+280)>>>0,expectEax,label+' instruction result EAX');
  assert.equal(e.get_eax()>>>0,0x1234abcd,label+' next instruction length/prefix');
  gprs.slice(1).forEach((r,i)=>assert.equal(e['get_'+r]()>>>0,0x71000001+i,label+' '+r));
  count++;groups[label.split('/')[0]]=(groups[label.split('/')[0]]||0)+1;
 }
 // The exact original register copy is already supported. First isolate it.
 check('original-MOVDQA',[0x66,0x0f,0x6f,0xc8],v=>{v[1]=v[0].slice();},{pc:0xba5efc});
 if(process.env.MOVDQA_ONLY){console.log('MOVDQA exact 66 0f 6f c8 at 0xba5efc: PASS');return;}
 check('original-block',[0x66,0x0f,0x6f,0xc8,0x66,0x0f,0x73,0xd9,4],v=>{v[1]=[v[0][1],v[0][2],v[0][3],0];},{pc:0xba5efc});
 check('original-three-instructions',[0x66,0x0f,0x6f,0xc8,0x66,0x0f,0x73,0xd9,4,0x66,0x0f,0x7e,0xc8],v=>{v[1]=[v[0][1],v[0][2],v[0][3],0];},{expectEax:0x7f812345});
 // All registers, every unsigned immediate (including 16, 128 and 255), cold
 // and cached with changed input. Independent byte-array oracle.
 for(let r=0;r<8;r++)for(let n=0;n<256;n++){
  const pc=0x1800000+site++*512,op=[0x66,0x0f,0x73,0xd8|r,n];
  const expected=v=>{const b=Buffer.alloc(16);v[r].forEach((x,i)=>b.writeUInt32LE(x>>>0,4*i));const shifted=Buffer.alloc(16);if(n<16)b.copy(shifted,0,n);v[r]=Array.from({length:4},(_,i)=>shifted.readUInt32LE(4*i));};
  check('PSRLDQ/cold',op,expected,{pc});check('PSRLDQ/cached',op,expected,{pc,seed:0x100,flags:0x246});
 }
 for(const op of [0x6f,0x7f])for(let d=0;d<8;d++)for(let s=0;s<8;s++)for(const p of [[],[0x67],[0x64]]){
  check('MOVDQA/register',[...p,0x66,0x0f,op,0xc0|d<<3|s],v=>{if(op===0x6f)v[d]=v[s].slice();else v[s]=v[d].slice();});
 }
 for(const p of [[],[0x67],[0x64],[0x66]])check('PSRLDQ/prefix',[...p,0x66,0x0f,0x73,0xdf,8],v=>{v[7]=[v[7][2],v[7][3],0,0];});
 // Existing aligned MOVDQA memory operands retain their addressing and
 // 128-bit copy semantics; this repair does not expand their alignment scope.
 for(const operand of [[0x0d,...le(input)],[0x8b,...le(input-0x71000003)],[0x0c,0x25,...le(input)]])
  check('MOVDQA/load-memory',[0x66,0x0f,0x6f,...operand],v=>{v[1]=v[0].slice();});
 check('MOVDQA/store-memory',[0x66,0x0f,0x7f,0x0d,...le(input+256),0x0f,0x10,0x3d,...le(input+256)],v=>{v[7]=v[1].slice();});
 // Existing PSRLQ/PSLLQ siblings shift each 64-bit lane; they must not be
 // confused with the whole-register byte shift.
 for(const left of [false,true])check('qword-shift',[0x66,0x0f,0x73,left?0xf1:0xd1,8],v=>{v[1]=[0,2].flatMap(i=>{let q=BigInt(v[1][i])|(BigInt(v[1][i+1])<<32n);q=BigInt.asUintN(64,left?q<<8n:q>>8n);return [Number(q&0xffffffffn),Number(q>>32n)];});});
 // Only register PSRLDQ was admitted; unsupported prefix/memory groups still
 // reject. No new MOVDQA memory forms or alignment behavior are introduced.
 for(const op of [[0xf0,0x66,0x0f,0x73,0xd9,4],[0xf2,0x0f,0x73,0xd9,4],[0xf3,0x0f,0x73,0xd9,4],[0x0f,0x73,0xd9,4],
  [0x66,0x0f,0x73,0x1d,...le(input),4]])check('invalid',op,()=>{},{invalid:true});
 assert.equal(require('../tools/test-tiers').classifyTest('test-sse2-movdqa-decode.js'),'unit');
 console.log(JSON.stringify({test:'sse2-movdqa-decode',count,groups,invalid:5,tier:'unit'}));
})().catch(err=>{console.error(err);process.exitCode=1;});
