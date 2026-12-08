'use strict';
// Node 24+ supplies the same multi-memory Wasm helper used by native shells.
// No game, retained run, elapsed-time benchmark or gameplay qualification.
const assert=require('node:assert/strict'),crypto=require('node:crypto'),vm=require('node:vm');
const B=require('../tools/perf-full-state-blocks.cjs'),C=require('../tools/perf-compressed-endpoint-consumer.cjs');
const S=require('../tools/wasm-replay/wasm-sigs.js'),L=require('../tools/wasm-replay/log-format.js');
const W=require('../lib/snapshot/wasm-state.js'),{compile}=require('../tools/watx.js');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function eager(memory){const b=new Uint8Array(memory.buffer),d=Buffer.alloc(b.length/65536*32);
  for(let i=0;i<b.length;i+=65536)Buffer.from(hash(b.subarray(i,i+65536)),'hex').copy(d,i/65536*32);
  const header=Buffer.alloc(12);header.writeUInt32LE(b.length);header.writeUInt32LE(65536,4);header.writeUInt32LE(d.length/32,8);
  return hash(Buffer.concat([Buffer.from('full-state-blocks-sha256-v1\0'),header,d]));}
let checks=0;
for(const shared of [false,true]){
  const memory=new WebAssembly.Memory({initial:3,maximum:4,shared}),bytes=new Uint8Array(memory.buffer);
  const node=B.createNode(memory),native=vm.runInNewContext(B.nativeSource(bytes.length),{WebAssembly,SharedArrayBuffer,Uint8Array,Uint32Array,DataView});
  const reader=native.create(memory,{fullHex:()=>hash(bytes),hex:(at,n)=>hash(bytes.subarray(at,at+n))},C.portableSha);
  function verify(){const saved=Buffer.from(bytes),expected=eager(memory);assert.equal(node.crossHex(),expected);assert.equal(reader.crossHex(),expected);
    assert.deepEqual(Buffer.from(bytes),saved);assert.equal(node.fullHex(),hash(bytes));assert.equal(reader.fullHex(),hash(bytes));checks++;}
  verify();verify();
  for(const at of [0,15,16,65535,65536,131071,131072,bytes.length-1]){bytes[at]^=127;verify();bytes[at]^=127;verify();}
  for(let i=0;i<bytes.length;i++)bytes[i]=(i*73+19)&255;verify();verify();bytes.fill(0);verify();
  assert.ok(reader.statistics().changedBlocks>0);memory.grow(1);
  assert.throws(()=>node.crossHex(),/size changed/);assert.throws(()=>reader.crossHex(),/size changed/);checks+=2;
}
// Nested import/export crossings, all scalar globals and reverted memory must
// agree with an independent eager full-bank oracle, while flat endpoints stay.
const bytes=W.prepareModuleBytes(Buffer.from(compile(`
 (import "host" "memory" (memory 2 2 shared))
 (import "host" "input" (func $input))
 (global $n (mut i32) (i32.const 0))
 (global $big (mut i64) (i64.const -1))
 (global $f (mut f32) (f32.const -0))
 (global $d (mut f64) (f64.const 1.25))
 (func (export "nested") (global.set $n (i32.add (global.get $n) (i32.const 1))) (global.set $big (i64.add (global.get $big) (i64.const 1))) (global.set $f (f32.add (global.get $f) (f32.const 1))) (global.set $d (f64.add (global.get $d) (f64.const 1))))
 (func (export "getN") (result i32) (global.get $n)) (func (export "getBig") (result i64) (global.get $big)) (func (export "getF") (result f32) (global.get $f)) (func (export "getD") (result f64) (global.get $d)) (func (export "run") (effects) (call $input))
`,new Map(),{mode:'production'}).wasmBinary));
function observe(mode,mutate){
 const make=mode==='eager'?m=>({fullHex:()=>hash(new Uint8Array(m.buffer)),crossHex:()=>eager(m),crossEncoding:B.ENCODING}):B.createNode;
 const o=C.observer(WebAssembly,S.parse(bytes),hash,L.valueWords,[0,1],make),m=new o.webAssembly.Memory({initial:2,maximum:2,shared:true});
 const b=new Uint8Array(m.buffer),instances=[];
 for(let i=0;i<2;i++)instances.push(new o.webAssembly.Instance(new WebAssembly.Module(bytes),{host:{memory:m,input:()=>{
   if(mutate)b[b.length-1]=1;instances[1].exports.nested();if(mutate)b[b.length-1]=0;
 }}}));
 o.mark(1,0);instances[0].exports.run();o.mark(1,1);return o.finish();
}
assert.deepEqual(observe('node',true),observe('eager',true));checks++;
const plain=observe('node',false),changed=observe('node',true);
assert.deepEqual(plain.endpoints,changed.endpoints);assert.notEqual(plain.crossings.sha256,changed.crossings.sha256);checks++;
assert.equal(plain.crossings.encoding,'compressed-full-block-crossings-sha256-v1');
assert.ok(plain.endpoints.every(e=>e.memorySha256&&!e.memoryBlocksSha256&&e.rows.length===2&&e.rows.every(r=>[127,126,125,124].every(t=>r.globals.some(g=>g.type===t)))));checks++;
assert.throws(()=>B.scanner(65537,false),/layout/);checks++;
console.log(JSON.stringify({checks,fullByteCoverage:true,nativeHelper:true,cpu:null,fps:null}));
