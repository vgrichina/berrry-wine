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
 const limited=rows.filter(r=>r.kind==='observer-cost-terminal');
 assert.equal(limited.length,1);assert.equal(limited[0].complete,true);
 assert.equal(limited[0].totals.find(r=>r.name==='scan').calls,10000);
 assert.throws(()=>c.mark(1),/closed/);assert.throws(()=>create(file),/EEXIST/);
 assert.throws(()=>create(path.join(dir,'bad'),{byteLimit:Infinity}),/byte limit/);
 const exactFile=path.join(dir,'exact.jsonl'),exact=create(exactFile);
 for(let i=0;i<3;i++)assert.equal(exact.measure('host','three',()=>value),value);
 for(let i=0;i<5;i++)assert.throws(()=>exact.measure('host','throws',()=>{throw err;}),e=>e===err);
 exact.close();exact.close();
 const terminal=JSON.parse(fs.readFileSync(exactFile,'utf8').trim().split('\n').at(-1));
 assert.equal(terminal.kind,'observer-cost-terminal');assert.equal(terminal.complete,true);
 assert.deepEqual(terminal.totals.map(({phase,name,calls,throws})=>({phase,name,calls,throws})),[
  {phase:'host',name:'three',calls:3,throws:0},{phase:'host',name:'throws',calls:5,throws:5}]);
 assert(terminal.totals.every(r=>BigInt(r.nanoseconds)>=0n));
 const censusFile=path.join(dir,'census.jsonl'),census=create(censusFile);
 for(let i=0;i<257;i++)census.measure('census','n'+i,()=>0);census.close();
 const censusBytes=fs.readFileSync(censusFile),censusEnd=JSON.parse(censusBytes.toString().trim().split('\n').at(-1));
 assert(censusBytes.length<=65536);assert.equal(censusEnd.complete,false);assert.match(censusEnd.reason,/name-limit/);
 const nested=create(path.join(dir,'nested.jsonl'));
 const sync=fs.fsyncSync,close=fs.closeSync;let syncs=0,closes=0;
 try{
  fs.fsyncSync=(...a)=>{syncs++;return sync(...a);};fs.closeSync=(...a)=>{closes++;return close(...a);};
  assert.throws(()=>nested.measure('export','outer',()=>nested.measure('host','inner',()=>{nested.close();assert.throws(()=>nested.mark(9),/closed/);throw err;})),e=>e===err);
  nested.close();assert.equal(syncs,1);assert.equal(closes,1);
 }finally{fs.fsyncSync=sync;fs.closeSync=close;}
 const nestedEnd=JSON.parse(fs.readFileSync(path.join(dir,'nested.jsonl'),'utf8').trim().split('\n').at(-1));
 assert.equal(nestedEnd.complete,true);assert.equal(nestedEnd.totals.length,2);
 assert(nestedEnd.totals.every(r=>r.calls===1&&r.throws===1));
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
