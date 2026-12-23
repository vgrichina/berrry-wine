'use strict';
// Functional comparison only. No game, timing measurement or production patch.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const crypto=require('node:crypto'),assert=require('node:assert/strict');
const dir=__dirname,root=path.resolve(__dirname,'..'),sourceFile=path.join(root,'tools/perf-full-state-blocks.cjs');
const node='/home/user/.nvm/versions/node/v24.18.1/bin/node';

const available=Number(fs.readFileSync('/proc/meminfo','utf8').match(/^MemAvailable:\s+(\d+)/m)[1])*1024;
const disk=fs.statfsSync('/home',{bigint:true});

const source=fs.readFileSync(sourceFile,'utf8'),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const sourceSHA256=sha(source),BLOCK=65536,PAGES=256,LENGTH=PAGES*BLOCK;
const fastModule=require('../tools/perf-full-state-blocks.cjs'),fallbackModule=fastModule;
assert.equal(WebAssembly.validate(fastModule.scanner(LENGTH,true,true)),true,'real SIMD multi-memory backend required');
const memory=new WebAssembly.Memory({initial:PAGES,maximum:PAGES+1,shared:true});
const bytes=new Uint8Array(memory.buffer),raw=Buffer.from(memory.buffer),words=new Uint32Array(memory.buffer);
const fast=fastModule.createNode(memory),fallback=fallbackModule.createNode(memory,{backend:'node-whole-shadow'});
const flatFast=fastModule.createNode(memory,{flatCrossings:true,backend:'simd'});
const flatFallback=fallbackModule.createNode(memory,{flatCrossings:true,backend:'node-whole-shadow'});
const bank=fastModule.createNode(memory,{backend:'node-bank'}),flatBank=fastModule.createNode(memory,{flatCrossings:true,backend:'node-bank'});
const readers=[fast,fallback,flatFast,flatFallback,bank,flatBank];
function referenceRoot(){
  const domain=Buffer.from('full-state-blocks-sha256-v1\0'),meta=Buffer.alloc(12),digests=[];
  meta.writeUInt32LE(LENGTH,0);meta.writeUInt32LE(BLOCK,4);meta.writeUInt32LE(PAGES,8);
  for(let bank=0;bank<PAGES;bank++)digests.push(Buffer.from(sha(raw.subarray(bank*BLOCK,(bank+1)*BLOCK)),'hex'));
  return sha(Buffer.concat([domain,meta,...digests]));
}
let previous=null;const results=[];
function verify(name,mutate){
  const before=previous?.map(banks=>banks.map(b=>sha(b)));
  mutate();
  const wantedRoot=referenceRoot(),wantedFlat=sha(raw),banks=readers.map(r=>r.coverageScan());
  for(let r=0;r<readers.length;r++)for(let bank=0;bank<PAGES;bank++){
    assert.equal(banks[r][bank].length,BLOCK);
    assert(banks[r][bank].equals(raw.subarray(bank*BLOCK,(bank+1)*BLOCK)),`${name}: every byte bank ${bank}`);
    if(previous){
      assert.equal(sha(previous[r][bank]),before[r][bank],`${name}: prior immutable bank changed`);
      const unchanged=before[r][bank]===sha(banks[r][bank]);
      assert.equal(previous[r][bank]===banks[r][bank],unchanged,`${name}: exact identity/change contract`);
    }
  }
  const scans=readers.map(r=>r.statistics().scans);
  assert.equal(fast.crossHex(),wantedRoot);assert.equal(fallback.crossHex(),wantedRoot);
  assert.equal(flatFast.fullHex(),wantedFlat);assert.equal(flatFallback.fullHex(),wantedFlat);assert.equal(bank.crossHex(),wantedRoot);assert.equal(flatBank.fullHex(),wantedFlat);
  assert.deepEqual(readers.map(r=>r.statistics().scans),scans,'one-use coverage handshake must not rescan');
  for(let r=0;r<readers.length;r++){
    const after=readers[r].coverageAfter();
    for(let bank=0;bank<PAGES;bank++)assert.equal(after[bank],banks[r][bank]);
  }
  assert.equal(fast.fullHex(),wantedFlat);assert.equal(fallback.fullHex(),wantedFlat);
  previous=banks;
  results.push({name,banks:PAGES,bytes:LENGTH,root:wantedRoot,flat:wantedFlat,allBytesCompared:true,immutableBanks:true});
}
verify('initial zeros',()=>{});
verify('first and last byte of every bank',()=>{
  for(let bank=0;bank<PAGES;bank++){bytes[bank*BLOCK]=(bank%251)+1;bytes[(bank+1)*BLOCK-1]=255-(bank%251);}
});
verify('unchanged repeated crossing',()=>{});
verify('raw Buffer aliases, unaligned writes and changed suffix',()=>{
  for(let bank=0;bank<PAGES;bank++){
    raw.writeUInt32LE((0xfedcba98^bank)>>>0,bank*BLOCK+3);
    for(const delta of [15,16,17])raw[bank*BLOCK+BLOCK-64+delta]^=0x5a;
  }
});
verify('raw Uint32Array aliases across every bank',()=>{
  for(let bank=0;bank<PAGES;bank++)words[(bank*BLOCK+BLOCK-8)/4]=(0x12345678+bank)>>>0;
});
verify('restore all bytes to zero',()=>bytes.fill(0));
verify('only final memory byte changes after zero restore',()=>{bytes[LENGTH-1]=73;});
// No preceding coverage call: unknown raw aliases must still be found.
bytes[BLOCK*7+123]^=0x7f;
assert.equal(fast.crossHex(),referenceRoot());assert.equal(fallback.crossHex(),referenceRoot());
assert.equal(flatFast.fullHex(),sha(raw));assert.equal(flatFallback.fullHex(),sha(raw));
results.push({name:'unannounced raw alias without coverage priming',allBytesCompared:true});
// Dense data forces complete copies/hashes after early mismatches in every bank.
verify('dense full-memory aliases',()=>raw.fill(0xa7));
verify('dense reversion to zero',()=>raw.fill(0));
for(const r of readers)assert(Object.isFrozen(fastModule.readerIdentity(r)));
assert(fallback.statistics().wholeMatches>0);assert.equal(fallback.statistics().shadowBytes,LENGTH);
// A source mutation skipping the final bank must fail this independent root.
bytes[LENGTH-1]=73;
const needle='for(let i=0;i<banks.length;i++){const b=views[i];';
assert.equal(source.split(needle).length,2);
const mod={exports:{}};
vm.runInNewContext(source.replace(needle,'for(let i=0;i<banks.length-1;i++){const b=views[i];'),
 {module:mod,exports:mod.exports,require,Buffer,WebAssembly,SharedArrayBuffer,ArrayBuffer,Uint8Array,Uint32Array,DataView},
 {filename:sourceFile,timeout:5000});
assert.notEqual(mod.exports.createNode(memory,{backend:'node-whole-shadow'}).crossHex(),referenceRoot());
// A broken whole comparator omitting the final suffix must also fail:
// prime the last byte, then revert only the last byte back to zero.
const suffix={exports:{}};
const equalsNeedle='shadow.equals(Buffer.from(live))';assert.equal(source.split(equalsNeedle).length,2);
vm.runInNewContext(source.replace(equalsNeedle,'shadow.subarray(0,length-17).equals(Buffer.from(live,0,length-17))'),
 {module:suffix,exports:suffix.exports,require,Buffer,WebAssembly,SharedArrayBuffer,ArrayBuffer,Uint8Array,Uint32Array,DataView},
 {filename:sourceFile,timeout:5000});
bytes.fill(0);bytes[LENGTH-1]=91;
const bad=suffix.exports.createNode(memory,{backend:'node-whole-shadow'});
assert.notEqual(bad.crossHex(),referenceRoot(),'omitting final bytes must be detected');
memory.grow(0);bytes[0]=42;
for(const r of readers)assert.equal(r.fullHex(),sha(Buffer.from(memory.buffer)));
memory.grow(1);
for(const r of readers)assert.throws(()=>r.coverageScan(),/memory size changed/);
assert.equal(sha(fs.readFileSync(sourceFile)),sourceSHA256,'production source must remain unchanged');
console.log(JSON.stringify({pass:true,cases:results.length,banks:PAGES,bytes:LENGTH,realSIMD:true,explicitBankBackend:true,cpu:null}));

const B=fastModule,C=require('../tools/perf-compressed-endpoint-consumer.cjs'),W=require('../lib/snapshot/wasm-state.js');
const S=require('../tools/wasm-replay/wasm-sigs.js'),L=require('../tools/wasm-replay/log-format.js');let checks=0;
const wasmBytes=W.prepareModuleBytes(Buffer.from(require('../tools/watx.js').compile(`
 (import "host" "memory" (memory 2 2 shared)) (import "host" "input" (func $input))
 (global $n (mut i32) (i32.const 0)) (global $i (mut i64) (i64.const -1))
 (global $f (mut f32) (f32.const -0)) (global $d (mut f64) (f64.const nan))
 (func (export "read") (result i32) (i32.load8_u (i32.const 131071)))
 (func (export "run") (effects) (global.set $n (i32.add (global.get $n) (i32.const 1))) (global.set $i (i64.const 9223372036854775807)) (global.set $f (f32.const inf)) (global.set $d (f64.const -0)) (call $input))
 (func (export "trap") (effects) (global.set $i (i64.const -9223372036854775808)) (global.set $f (f32.const nan)) (global.set $d (f64.const inf)) (i32.store8 (i32.const 65535) (i32.const 9)) (unreachable))
`,new Map(),{mode:'production'}).wasmBinary));
function observe(fused,mutation){
 let reader,fullCalls=0;const o=C.observer(WebAssembly,S.parse(wasmBytes),sha,L.valueWords,[2,3],m=>{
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
 return {proof:o.finish(),stats:reader.statistics?.(),fullCalls};
}
const oracle=observe(false,true),fused=observe('node-whole-shadow',true);
assert.deepEqual(fused.proof,oracle.proof);assert.equal(fused.fullCalls,oracle.fullCalls);checks++;
assert.notEqual(fused.proof.crossings.sha256,observe('node-whole-shadow',false).proof.crossings.sha256);checks++;
assert.deepEqual(fused.proof,observe('simd',true).proof);assert.deepEqual(fused.proof,observe('node-bank',true).proof);console.log('PASS whole shadow real observer full-state bank/SIMD/oracle reentry, raw aliases, globals and trap equality');
