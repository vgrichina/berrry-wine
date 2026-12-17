'use strict';
// Authored data, complete memory and all scalar globals. No retained runs.
const assert=require('node:assert/strict'),crypto=require('node:crypto'),cp=require('node:child_process'),path=require('node:path');
const B=require('../tools/perf-full-state-blocks.cjs'),C=require('../tools/perf-compressed-endpoint-consumer.cjs');
const W=require('../lib/snapshot/wasm-state.js'),S=require('../tools/wasm-replay/wasm-sigs.js'),L=require('../tools/wasm-replay/log-format.js');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
let checks=0;
for(const shared of [false,true]){
 const memory=new WebAssembly.Memory({initial:2,maximum:3,shared}),r=B.createNode(memory,{flatCrossings:true});
 const first=r.coverageScan();assert.throws(()=>r.coverageAfter(),/did not consume/);
 assert.equal(r.fullHex(),sha(new Uint8Array(memory.buffer)));assert.equal(r.statistics().scans,1);
 assert.deepEqual(r.coverageAfter(),first);const zero=r.fullHex();
 assert.equal(r.statistics().scans,2);assert.equal(r.statistics().flatHashes,1);checks++;
 // A raw alias between calls is unknown custody: always scan it, even when
 // the previous call was read-only. Reversions also require a new flat SHA.
 const alias=new Uint8Array(memory.buffer);alias[alias.length-1]=91;
 assert.notEqual(r.fullHex(),zero);assert.equal(first[1][65535],0);
 assert.equal(r.fullHex(),sha(alias));alias[alias.length-1]=0;assert.equal(r.fullHex(),zero);
 assert.equal(r.statistics().scans,5);assert.equal(r.statistics().flatHashes,3);checks++;
 const before=r.statistics().scans;r.coverageScan();r.fullHex();r.coverageAfter();
 assert.equal(r.statistics().scans,before+1,'coverage/crossing share ONE scan');checks++;
 memory.grow(0);const replacement=new Uint8Array(memory.buffer);replacement[0]=23;
 assert.equal(r.fullHex(),sha(replacement));memory.grow(1);assert.throws(()=>r.fullHex(),/size changed/);checks++;
}
const bytes=W.prepareModuleBytes(Buffer.from(require('../tools/watx.js').compile(`
 (import "host" "memory" (memory 2 2 shared)) (import "host" "input" (func $input))
 (global $n (mut i32) (i32.const 0)) (global $i (mut i64) (i64.const -1))
 (global $f (mut f32) (f32.const -0)) (global $d (mut f64) (f64.const nan))
 (func (export "read") (result i32) (i32.load8_u (i32.const 131071)))
 (func (export "run") (effects) (call $input))
 (func (export "trap") (effects) (i32.store8 (i32.const 65535) (i32.const 9)) (unreachable))
`,new Map(),{mode:'production'}).wasmBinary));
function observe(fused,mutation){
 let reader,fullCalls=0;const o=C.observer(WebAssembly,S.parse(bytes),sha,L.valueWords,[2,3],m=>{
  reader=fused?B.createNode(m,{flatCrossings:true}):{fullHex:()=>sha(new Uint8Array(m.buffer))};
  return {...reader,fullHex(){fullCalls++;return reader.fullHex();}};
 },require('../tools/perf-readonly-endpoint.cjs').create(WebAssembly));
 const m=new o.webAssembly.Memory({initial:2,maximum:2,shared:true}),b=new Uint8Array(m.buffer),rows=[];
 // Bind proofs to the actual compiled bytes, never export names.
 const module=o.webAssembly.Module(bytes);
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
 return {proof:o.finish(),stats:reader.statistics?.(),fullCalls};
}
const oracle=observe(false,true),fused=observe(true,true);
assert.deepEqual(fused.proof,oracle.proof);assert.equal(fused.fullCalls,oracle.fullCalls);checks++;
assert.notEqual(fused.proof.crossings.sha256,observe(true,false).proof.crossings.sha256);checks++;
// This discovered entry also exercises the actual adapter, independent WARP
// coverage audit, intermediate MARK writes and reverted all-instance globals.
const child=cp.spawnSync(process.execPath,[path.join(__dirname,'perf-original-observer.cjs')],{encoding:'utf8',timeout:60000,maxBuffer:1024*1024});
assert.equal(child.status,0,child.stdout+'\n'+child.stderr);assert.match(child.stdout,/"checks":110/);checks++;
console.log(JSON.stringify({checks,adapterChecks:110,sameBoundaryScanFusion:true,unknownAliasReentryTrap:true,cpu:null}));
