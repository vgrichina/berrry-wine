'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {create}=require('../tools/perf-observer-cost.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'observer-cost-'));
try{
 const file=path.join(dir,'cost.jsonl'),c=create(file,{byteLimit:1024});
 const value={};assert.equal(c.measure('export','run',()=>value),value);
 const err=new Error('guest trap');assert.throws(()=>c.measure('host','throw',()=>{throw err;}),e=>e===err);
 for(let i=0;i<10000;i++){c.measure('coverage','scan',()=>0);if(i<100)c.mark(i);}
 c.close();c.close();
 const bytes=fs.readFileSync(file),rows=bytes.toString().trim().split('\n').map(s=>JSON.parse(s));
 assert(bytes.length<=1024);assert.equal(rows.filter(r=>r.kind==='observer-cost-limit').length,1);
 assert(rows.some(r=>r.phase==='host'&&r.throws===1));assert(rows.some(r=>r.phase==='export'&&r.calls===1));
 assert(rows.filter(r=>r.nanoseconds!==undefined).every(r=>BigInt(r.nanoseconds)>=0n));
 assert.throws(()=>c.mark(1),/closed/);assert.throws(()=>create(file),/EEXIST/);
 assert.throws(()=>create(path.join(dir,'bad'),{byteLimit:Infinity}),/byte limit/);
 const nested=create(path.join(dir,'nested.jsonl'));
 assert.throws(()=>nested.measure('export','outer',()=>nested.measure('host','inner',()=>{nested.close();throw err;})),e=>e===err);
 // Real maintained original adapter: diagnostics must preserve every proof
 // field for flat and full-bank readers, including a host memory write.
 const O=require('../tools/perf-original-observer.cjs'),W=require('../lib/snapshot/wasm-state.js');
 const F=require('../lib/snapshot/format.js'),codec=require('../lib/snapshot/codec.js');
 const {createSnapshotRegistry}=require('../lib/snapshot/registry.js');
 const source=Buffer.from(require('../tools/watx.js').compile(`
  (import "host" "memory" (memory 2 2 shared)) (import "host" "input" (func $input))
  (global $n (mut i32) (i32.const 0))
  (func (export "get_present_frame_ends") (result i32) (global.get $n))
  (func (export "run") (effects) (call $input) (global.set $n (i32.add (global.get $n) (i32.const 1))))
 `,new Map(),{mode:'production'}).wasmBinary);
 const hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
 function execute(blockCrossings,diagnostics){
  const sub=path.join(dir,`${blockCrossings}-${diagnostics}`);fs.mkdirSync(sub);
  const memory=new WebAssembly.Memory({initial:2,maximum:2,shared:true}),registry=createSnapshotRegistry();
  registry.state('clock',{}, {version:1});
  const input=path.join(sub,'input.json');fs.writeFileSync(input,'[]');
  const adapter=O.create({sourceBytes:source,memory,input,registry,startBatch:2,endBatch:3,
   serializedWriters:true,blockCrossings,costFile:diagnostics?path.join(sub,'cost.jsonl'):null,
   sourceFiles:['host.js','test/run.js','lib/snapshot/session.js'].map(f=>path.resolve(__dirname,'..',f))});
  const x=adapter.instantiate({host:{memory,input(){new Uint8Array(memory.buffer)[131071]=99;}}});
  for(const batch of [2,3]){
   const clock={tick:{batch:batch-1,callsInBatch:0,lastTick:(batch-1)*10000,pausedMs:0},epoch:{batch:0,ms:0,step:10000},readers:null,startup:{active:false,offset:0}};
   const enc=codec.encode(clock),snapshot=path.join(sub,batch+'.wasnap');
   F.writeSnapshot(snapshot,[{tag:'META',data:Buffer.from(JSON.stringify({format:1,batch,moduleSha:hash(source),gexport:1,schema:codec.digest([['clock',1]]),parts:['clock'],instances:[{kind:'main',tid:0}],fingerprint:['authored fixture']}))},
    {tag:'MEMM',data:W.saveMemory(memory).data},{tag:'GLOB',data:Buffer.from(JSON.stringify(W.saveGlobals([x.exports],W.mutableGlobals(source))))},
    {tag:'HOST',id:'clock',data:Buffer.concat([Buffer.from('{"v":1}\0'),F.encodeHost(enc.json,enc.blobs)])}]);
   adapter.boundary({batch,snapshot,boundary:{batch,guestMilliseconds:(batch-1)*10000,presentation:{guestMs:(batch-1)*10000,logical:null,rows:{main:{frameEnds:batch-2}}}}});
   if(batch===2)x.exports.run();
  }
  const proof=adapter.finish();adapter.release();
  if(diagnostics){const rows=fs.readFileSync(path.join(sub,'cost.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
   for(const phase of ['coverage','host-body','host','export','reader'])assert(rows.some(r=>r.phase===phase),phase);
   assert.deepEqual(rows.filter(r=>r.kind==='observer-cost-batch').map(r=>r.batch),[2,3]);}
  return Object.fromEntries(['endpoints','crossings','inputCoverage'].map(k=>[k,proof[k]]));
 }
 for(const blocks of [false,true])assert.deepEqual(execute(blocks,true),execute(blocks,false));
 console.log('PASS observer diagnostics preserve values/traps; bounded valid JSONL, finite census, fsync/close and NEW output');
}finally{fs.rmSync(dir,{recursive:true,force:true});}
