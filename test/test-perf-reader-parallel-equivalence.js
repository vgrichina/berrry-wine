'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const B=require('../tools/perf-full-state-blocks.cjs');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
(async()=>{
 const pages=64,length=pages*B.BLOCK,memory=new WebAssembly.Memory({initial:pages,maximum:pages+1,shared:true});
 const raw=Buffer.from(memory.buffer);
 const serial=B.createNode(memory,{backend:'node-bank'}),simd=B.createNode(memory,{backend:'simd'});
 const binding=B.bindNode(memory,'node-parallel-full'),parallel=B.createNode(memory);
 const fm=new WebAssembly.Memory({initial:pages,maximum:pages,shared:true}),fb=B.bindNode(fm,'node-parallel-full');
 const flat=B.createNode(fm,{flatCrossings:true});let previous;
 const oracle=()=>{const meta=Buffer.alloc(12);meta.writeUInt32LE(length);meta.writeUInt32LE(B.BLOCK,4);meta.writeUInt32LE(pages,8);
  return sha(Buffer.concat([Buffer.from(B.ENCODING+'\0'),meta,...Array.from({length:pages},(_,i)=>Buffer.from(sha(raw.subarray(i*B.BLOCK,(i+1)*B.BLOCK)),'hex'))]));};
 try{
  const cases=[()=>{},()=>{raw[0]=1;raw[length-1]=2;},()=>raw.fill(0xa7),()=>raw.fill(0),
   ()=>{for(let i=0;i<pages;i++)raw.writeUInt32LE(0x12345678+i,i*B.BLOCK+7);},()=>raw.fill(0),()=>{raw[length-1]=91;},()=>{},()=>raw.fill(0)];
  for(const mutate of cases){const before=previous?.map(sha);mutate();Buffer.from(fm.buffer).set(raw);
   const banks=parallel.coverageScan(),other=serial.coverageScan(),fast=simd.coverageScan(),f=flat.coverageScan();
   for(let i=0;i<pages;i++){assert(banks[i].equals(raw.subarray(i*B.BLOCK,(i+1)*B.BLOCK)));assert(banks[i].equals(other[i]));assert(banks[i].equals(fast[i]));assert(banks[i].equals(f[i]));
    if(previous){assert.equal(sha(previous[i]),before[i]);assert.equal(previous[i]===banks[i],before[i]===sha(banks[i]));}}
   const scans=parallel.statistics().scans;assert.equal(parallel.crossHex(),oracle());assert.equal(serial.crossHex(),oracle());assert.equal(simd.crossHex(),oracle());assert.equal(flat.fullHex(),sha(raw));assert.equal(parallel.statistics().scans,scans);
   assert.deepEqual(parallel.coverageAfter(),banks);previous=banks;
  }
  raw[length-1]^=0xff;assert.equal(parallel.crossHex(),oracle(),'unprimed raw alias');
  assert.equal(parallel.fullHex(),sha(raw));assert.equal(binding.authenticate().actualThreads,2);
  memory.grow(0);assert.equal(parallel.crossHex(),oracle());memory.grow(1);assert.throws(()=>parallel.coverageScan(),/size changed/);
 }finally{await Promise.all([binding.close(),fb.close()]);}
 for(const b of [binding,fb]){const rows=b.lifecycle().threads;assert.equal(rows.length,2);assert(rows.every(r=>r.joined&&Number.isInteger(r.threadId)&&r.threadId>0&&r.code===0));}
{
const C=require('../tools/perf-compressed-endpoint-consumer.cjs'),W=require('../lib/snapshot/wasm-state.js');
const S=require('../tools/wasm-replay/wasm-sigs.js'),L=require('../tools/wasm-replay/log-format.js');
const wasmBytes=W.prepareModuleBytes(Buffer.from(require('../tools/watx.js').compile(`
 (import "host" "memory" (memory 2 2 shared)) (import "host" "input" (func $input))
 (global $n (mut i32) (i32.const 0)) (global $i (mut i64) (i64.const -1))
 (global $f (mut f32) (f32.const -0)) (global $d (mut f64) (f64.const nan))
 (func (export "read") (result i32) (i32.load8_u (i32.const 131071)))
 (func (export "run") (effects) (global.set $n (i32.add (global.get $n) (i32.const 1))) (global.set $i (i64.const 9223372036854775807)) (global.set $f (f32.const inf)) (global.set $d (f64.const -0)) (call $input))
 (func (export "trap") (effects) (global.set $i (i64.const -9223372036854775808)) (global.set $f (f32.const nan)) (global.set $d (f64.const inf)) (i32.store8 (i32.const 65535) (i32.const 9)) (unreachable))
`,new Map(),{mode:'production'}).wasmBinary));
async function observe(fused,mutation){
 let binding;
 let reader,fullCalls=0;const o=C.observer(WebAssembly,S.parse(wasmBytes),sha,L.valueWords,[2,3],m=>{
  if(fused==='node-parallel-full')binding=B.bindNode(m,fused);
  reader=fused?B.createNode(m,{flatCrossings:true,backend:fused}):{fullHex:()=>sha(new Uint8Array(m.buffer))};
  return {...reader,fullHex(){fullCalls++;return reader.fullHex();}};
 },require('../tools/perf-readonly-endpoint.cjs').create(WebAssembly));
 const m=new o.webAssembly.Memory({initial:2,maximum:2,shared:true}),b=new Uint8Array(m.buffer),rows=[];
 // Bind proofs to the actual compiled bytes, never export names.
 const module=o.webAssembly.Module(wasmBytes);
 for(let i=0;i<2;i++)rows.push(new o.webAssembly.Instance(module,{host:{memory:m,input(){
  if(mutation)b[b.length-1]=71;
  rows[1].exports.read(); // reentry denies reuse of the outer import's state
  if(mutation)b[b.length-1]=0;
 }}}));
 const marked=o.mark(1,2);assert.equal(marked.memorySha256,sha(b));
 rows[0].exports.run();rows[0].exports.read();
 assert.throws(()=>rows[1].exports.trap(),WebAssembly.RuntimeError);
 // A trap has written memory; the next boundary must use the actual bytes.
 const end=o.mark(1,3);assert.equal(end.memorySha256,sha(b));
 const result={proof:o.finish(),stats:reader.statistics?.(),fullCalls};if(binding){await binding.close();assert(binding.lifecycle().threads.every(t=>t.joined));}return result;
}
const oracle=await observe(false,true),parallel=await observe('node-parallel-full',true);
assert.deepEqual(parallel.proof,oracle.proof);assert.equal(parallel.fullCalls,oracle.fullCalls);
assert.notEqual(parallel.proof.crossings.sha256,(await observe('node-parallel-full',false)).proof.crossings.sha256);
for(const backend of ['simd','node-bank'])assert.deepEqual(parallel.proof,(await observe(backend,true)).proof);
console.log('PASS actual observer parallel reentry, raw-alias reversions, all scalar globals and traps');
}

 console.log('PASS parallel every bank/root/flat SIMD/bank/independent oracle, aliases, immutable banks, one-use and actual joins');
})().catch(e=>{console.error(e);process.exitCode=1;});
