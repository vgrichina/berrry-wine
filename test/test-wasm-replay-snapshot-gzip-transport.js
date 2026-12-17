'use strict';
// Storage integration: identical recorder events and original gzip members.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),z=require('node:zlib');
const {compile}=require('../tools/watx'),{gexport}=require('../tools/wasm-replay/gexport');
const R=require('../tools/wasm-replay/record'),L=require('../tools/wasm-replay/log-format');
const F=require('../lib/snapshot/format'),P=require('../lib/snapshot/phase-storage');
const S=require('../tools/wasm-replay/snapshot-gzip-store.cjs'),T=require('../tools/wasm-replay/gzip-transport.cjs');
const {createGzipReader}=require('../tools/wasm-replay/gzip-reader.cjs');
const {OutputBudget}=require('../tools/wasm-replay/output-budget.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'warp-snapshot-transport-'));
async function main(){
 const data=crypto.randomBytes(256*1024),base=dir+'/dictionary.wasnap';F.writeSnapshot(base,[{tag:'MEMM',id:'',data,compress:true}]);const pin=P.identity(base);
 const wasm=gexport(Buffer.from(compile('(import "host" "memory" (memory 4 4 shared)) (import "host" "unknown" (func $unknown)) (global $n (mut i32) (i32.const 0)) (func (export "nested") (result i32) (global.get $n)) (func (export "step") (call $unknown) (global.set $n (i32.add (global.get $n) (i32.const 1))))',new Map(),{mode:'production'}).wasmBinary)).bytes;
 async function capture(name,dictionary){
  const file=dir+'/'+name+'.warp.gz',memory=new WebAssembly.Memory({initial:4,maximum:4,shared:true});new Uint8Array(memory.buffer).set(data);
  const budget=new OutputBudget(16*1024*1024),rec=R.create({file,memory,wasmBytes:wasm,maxPages:4,from:1,to:2,compression:'gzip',snapshotGzipDictionary:dictionary,outputBudget:budget,segmentBytes:64*1024,scanThreads:0,sync:'all',syncExports:'all',syncImports:'all',completeEffects:true,completeEffectsObservers:'crossings',guest:null});
  let second;const first=rec.instantiate(rec.compileModule(),{host:{memory,unknown(){new Uint8Array(memory.buffer)[memory.buffer.byteLength-1]=91;second.exports.nested();}}});second=rec.instantiate(rec.compileModule(),{host:{memory,unknown(){new Uint8Array(memory.buffer)[memory.buffer.byteLength-2]=73;}}});
  rec.mark(1,1);first.exports.step();second.exports.step();rec.mark(1,2);await rec.close();assert(!rec.report().error);assert(rec.report().completeEffects);
  const manifest=JSON.parse(fs.readFileSync(file+'.transport.json'));const physical=manifest.segments.reduce((n,r)=>n+fs.statSync(r.index?L.segmentPath(file,r.index):file).size,fs.statSync(file+'.transport.json').size);assert.equal(budget.used,physical,'only actual physical bytes, once');return{file,manifest,report:rec.report()};
 }
 const plain=await capture('plain'),stored=await capture('stored',pin);assert.deepEqual(stored.manifest,plain.manifest,'ALL logical raw/gzip identities unchanged');assert(stored.manifest.segments.length>1);
 const a=createGzipReader(plain.file),b=createGzipReader(stored.file);b.verifyAll();
 const replayReader=createGzipReader(stored.file),replay=require('../tools/wasm-replay/replay-core').run({wasm,log:replayReader.segment(0),segment:replayReader.segment,now:()=>0,hash:'full',WasmSigs:require('../tools/wasm-replay/wasm-sigs'),WarpLog:L});assert(replay.ok);assert.deepEqual(replay.counts,stored.report.counts,'emitted event counts independently checked by actual full replay');assert.deepEqual(replay.hash.replayed,stored.report.hash);
 for(const row of plain.manifest.segments){const source=row.index?L.segmentPath(stored.file,row.index):stored.file,ordinary=row.index?L.segmentPath(plain.file,row.index):plain.file;assert(S.isStored(source));assert(S.readPacked(source,row.gzipBytes).equals(fs.readFileSync(ordinary)),'EVERY original gzip byte');assert.deepEqual(b.segment(row.index),a.segment(row.index),'EVERY original WARP word');}
 let streamed=Buffer.alloc(0);for await(const chunk of S.stream(stored.file))streamed=Buffer.concat([streamed,chunk]);assert(streamed.equals(fs.readFileSync(plain.file)),'asynchronous exact gzip stream');
 const output=dir+'/recovered/log.warp',receipt=await T.recover(stored.file,output);assert(receipt.complete);
 for(const row of plain.manifest.segments){const ordinary=row.index?L.segmentPath(plain.file,row.index):plain.file,dest=row.index?L.segmentPath(output,row.index):output;assert(fs.readFileSync(dest).equals(z.gunzipSync(fs.readFileSync(ordinary))))}
 await assert.rejects(T.recover(stored.file,dir+'/limited/log.warp',{outputBudget:1}),/budget exceeded/);assert(!fs.existsSync(dir+'/limited'));
 assert.throws(()=>S.readPacked(stored.file,1),/packed size/);
 const original=fs.readFileSync(stored.file);fs.writeFileSync(stored.file,original.subarray(0,-1));assert.throws(()=>createGzipReader(stored.file).segment(0),/bounded store read/);await assert.rejects(T.recover(stored.file,dir+'/truncated/log.warp'));assert(!fs.existsSync(dir+'/truncated'));fs.writeFileSync(stored.file,original);
 const originalBase=fs.readFileSync(base);fs.writeFileSync(base,Buffer.from('drift'));assert.throws(()=>createGzipReader(stored.file).segment(0),/input drift/);fs.writeFileSync(base,originalBase);
 const opts={file:dir+'/bad',memory:new WebAssembly.Memory({initial:4,maximum:4,shared:true}),wasmBytes:wasm,from:1,to:2,snapshotGzipDictionary:pin};assert.throws(()=>R.create(opts),/requires gzip/);
 console.log('PASS snapshot gzip transport: actual complete-effects recorder/unknown writer/nested reentry; ALL original raw/gzip identities and bytes unchanged; multi-segment cold direct/stream/NEW-path recovery; physical-only shared budget; cap/drift/truncation refusal. Authored storage fixtures only.');
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(dir,{recursive:true,force:true}));
