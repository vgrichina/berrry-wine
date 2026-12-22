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
{const m=new WebAssembly.Memory({initial:2,maximum:2}),b=new Uint8Array(m.buffer),r=B.createNode(m);
 const first=r.coverageScan();assert.throws(()=>r.coverageAfter(),/did not consume/);checks++;
 assert.equal(r.crossHex(),eager(m));assert.deepEqual(r.coverageAfter(),first);checks++;
 b[65535]=7;b[65536]=9;const next=r.coverageScan();assert.equal(first[0][65535],0);assert.equal(first[1][0],0);
 assert.equal(next[0][65535],7);assert.equal(next[1][0],9);assert.equal(r.crossHex(),eager(m));checks++;
 b.fill(0);assert.equal(r.crossHex(),eager(m));assert.equal(r.coverageAfter()[0][65535],0);checks++;}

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
function observe(mode,mutate,globalChange,recordDirectory){
 const make=mode==='eager'?m=>({fullHex:()=>hash(new Uint8Array(m.buffer)),crossHex:()=>eager(m),crossEncoding:B.ENCODING,globalsHash:hash}):B.createNode;
 const o=C.observer({Module:WebAssembly.Module,Memory:WebAssembly.Memory,Instance:WebAssembly.Instance},S.parse(bytes),hash,L.valueWords,[2,3],make),m=new o.webAssembly.Memory({initial:2,maximum:2,shared:true});
 const b=new Uint8Array(m.buffer),instances=[];
 const rec=recordDirectory?require('../tools/wasm-replay/record.js').create({file:recordDirectory+'/window.warp.gz',wasmBytes:bytes,memory:m,
   maxPages:2,from:2,to:3,compression:'gzip',outputBudget:1048576,segmentBytes:128,scanThreads:0,sync:'all',guest:null}):null;
 for(let i=0;i<2;i++){
  const imports={host:{memory:m,input:()=>{
   let target,old;if(globalChange){target=instances[0].exports['__wrg'+globalChange.index];old=target.value;target.value=globalChange.type===126?old+1n:Number(old)+1;}
   if(mutate)b[b.length-1]=1;instances[1].exports.nested();if(mutate)b[b.length-1]=0;
   if(target)target.value=old;
 }}};
  if(rec){const saved=WebAssembly.Instance;WebAssembly.Instance=o.webAssembly.Instance;
   try{instances.push(rec.instantiate(new WebAssembly.Module(bytes),imports));}finally{WebAssembly.Instance=saved;}}
  else instances.push(new o.webAssembly.Instance(new WebAssembly.Module(bytes),imports));
 }
 o.mark(1,2);if(rec)rec.mark(1,2);instances[0].exports.run();o.mark(1,3);if(rec){rec.mark(1,3);rec.finish();assert.ok(!rec.report().error,rec.report().error);}return o.finish();
}
assert.deepEqual(observe('node',true),observe('eager',true));checks++;
const plain=observe('node',false),changed=observe('node',true);
assert.deepEqual(plain.endpoints,changed.endpoints);assert.notEqual(plain.crossings.sha256,changed.crossings.sha256);checks++;
assert.equal(plain.crossings.encoding,'compressed-full-block-packed-crossings-sha256-v1');
assert.ok(plain.endpoints.every(e=>e.memorySha256&&!e.memoryBlocksSha256&&e.rows.length===2&&e.rows.every(r=>[127,126,125,124].every(t=>r.globals.some(g=>g.type===t)))));checks++;
for(const g of S.parse(bytes).globals.filter(g=>g.mutable)){
 const altered=observe('node',false,g);assert.deepEqual(altered,observe('eager',false,g));
 assert.deepEqual(altered.endpoints,plain.endpoints);assert.notEqual(altered.crossings.sha256,plain.crossings.sha256);checks++;
}
// Representative all-instance/global scale. Read every imported global fresh,
// and compare the raw byte grammar independently, including float edge values.
const gl=Array.from({length:4416},(_,index)=>({index,type:[127,126,125,124][index%4]}));
const types={127:'i32',126:'i64',125:'f32',124:'f64'},rows=Array.from({length:8},(_,instance)=>gl.map(g=>
 new WebAssembly.Global({value:types[g.type],mutable:true},g.type===126?BigInt(instance*10000+g.index):g.index%7===0?NaN:g.index%11===0?-0:instance+g.index/16)));
function reference(){const a=[0x31474c41,rows.length,gl.length];gl.forEach(g=>a.push(g.index,g.type,g.type===126||g.type===124?2:1));
 rows.forEach((row,i)=>{a.push(i);row.forEach((v,j)=>a.push(...L.valueWords(gl[j].type,v.value)));});
 const b=Buffer.alloc(a.length*4);a.forEach((v,i)=>b.writeUInt32LE(v>>>0,i*4));return b;}
const read=B.globalVector(WebAssembly,gl,rows,L.valueWords);assert.deepEqual(Buffer.from(read()),reference());checks++;
for(const row of rows)for(let i=0;i<row.length;i++)row[i].value=gl[i].type===126?-9223372036854775808n:gl[i].type===127?-2147483648:i%2?Infinity:-Infinity;
assert.deepEqual(Buffer.from(read()),reference());checks++;
// Execute the COMPLETE serialized native-shell program, consuming segmented
// gzip protocol bytes. Node VM is a correctness harness, never native timing.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'perf-block-shell-'));
try{
 const proof=observe('eager',true,null,dir);fs.writeFileSync(dir+'/module.wasm',bytes);
 const helpers=require('../tools/full-memory-sha256-build.cjs').build(),memoryReader={kind:'full-memory-sha256-block-crossings-v1'};
 for(const kind of ['shared','unshared']){memoryReader[kind]=dir+'/'+kind+'.wasm';fs.writeFileSync(memoryReader[kind],helpers.modules[kind].bytes);}
 const reader=require('../tools/wasm-replay/gzip-reader.cjs').createGzipReader(dir+'/window.warp.gz',{maxSegmentBytes:65536}),lines=[];
 for(let n=0;n<reader.segments;n++){const w=reader.segment(n),b=Buffer.from(w.buffer,w.byteOffset,w.byteLength);lines.push('WARP-GZIP '+n+' '+b.length);
  for(let at=0;at<b.length;at+=16384)lines.push(b.subarray(at,at+16384).toString('hex'));lines.push('WARP-GZIP-END '+n);}
 let result,privateRootHashes=0;const outputs=[],program=C.nativeSource({original:proof,loaded:{artifacts:{wasm:dir+'/module.wasm'}}},'d8',memoryReader);
 const nativeWA={Module:WebAssembly.Module,Memory:WebAssembly.Memory,Global:WebAssembly.Global,Table:WebAssembly.Table,
  Instance:function(module,imports){const instance=new WebAssembly.Instance(module,imports);
   if(!instance.exports.sha256)return instance;
   const exports={...instance.exports,sha256:(at,n)=>{
    const b=new Uint8Array(imports.input.memory.buffer,Number(at),Number(n)),domain=Buffer.from('full-state-blocks-sha256-v1\0');
    if(Buffer.from(b.subarray(0,domain.length)).equals(domain))privateRootHashes++;
    return instance.exports.sha256(at,n);
   }};return {exports};}};
 vm.runInNewContext(program,{WebAssembly:nativeWA,SharedArrayBuffer,ArrayBuffer,Uint8Array,Uint32Array,DataView,
  readbuffer:f=>{const b=fs.readFileSync(f);return b.buffer.slice(b.byteOffset,b.byteOffset+b.length);},readline:()=>lines.shift(),print:s=>outputs.push(s)},{timeout:20000});
 result=JSON.parse(outputs.find(s=>s.startsWith('ENDPOINT-OBSERVATION ')).slice(21));
 assert.deepEqual(result.proof,proof);assert.equal(result.plan.exhausted,true);assert.equal(lines.length,0);assert.ok(outputs.includes('WARP-GZIP-DONE'));checks++;
 assert.ok(privateRootHashes>1,'initial and changed-bank roots use the established private Wasm SHA helper');checks++;
 // At 512 MiB the root is larger than the small fixture's global vector.
 // Exercise the generated factory with authored zero memory, without running
 // a replay or touching/scanning the large guest allocation. This catches a
 // workspace sized for globals alone. The real helper hashes the full root.
 const largeBytes=536870912,largeProof=structuredClone(proof);
 largeProof.endpoints.forEach(e=>{e.memoryBytes=largeBytes;});
 let largeRoot=false;
 const largeWA={...nativeWA,Instance:function(module,imports){const instance=new WebAssembly.Instance(module,imports);
  if(!instance.exports.sha256)return instance;
  return {exports:{...instance.exports,sha256:(at,n)=>{
   const rootLength=B.root(b=>b.byteLength,new Uint8Array(largeBytes/65536*32),largeBytes);
   if(Number(n)===rootLength){
    assert.equal(imports.input.memory.buffer.byteLength,Math.ceil(rootLength/65536)*65536);
    largeRoot=true;
   }
   return instance.exports.sha256(at,n);
  }}};}};
 const factoryProgram=C.nativeSource({original:largeProof,loaded:{artifacts:{wasm:dir+'/module.wasm'}}},'d8',memoryReader);
 assert.ok(factoryProgram.includes('var observation=adjacentLibrary.execute('));
 vm.runInNewContext(factoryProgram.replace('var observation=adjacentLibrary.execute(','var observation=inspectFactory('),{
  WebAssembly:largeWA,SharedArrayBuffer,ArrayBuffer,Uint8Array,Uint32Array,DataView,
  readbuffer:f=>{const b=fs.readFileSync(f);return b.buffer.slice(b.byteOffset,b.byteOffset+b.length);},readline:()=>{throw Error('no replay requested');},print:()=>{},
  inspectFactory:(WA,sigs,log,replay,observe,hash,make)=>{
   const memory=new WebAssembly.Memory({initial:largeBytes/65536,maximum:largeBytes/65536});
   assert.equal(make(memory).crossEncoding,B.ENCODING);return {authoredFactoryOnly:true};
  },
 },{timeout:20000});
 assert.ok(largeRoot,'complete large root is hashed in the actual private workspace');checks++;
}finally{fs.rmSync(dir,{recursive:true,force:true});}
assert.throws(()=>B.scanner(65537,false),/layout/);checks++;
console.log(JSON.stringify({checks,fullByteCoverage:true,nativeHelper:true,cpu:null,fps:null}));
