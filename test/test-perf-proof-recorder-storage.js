'use strict';
// Exercise the real complete-effects recorder. Compression may change storage
// framing only: original boundary JSON bytes and every WARP byte must match.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),z=require('node:zlib');
const R=require('../tools/wasm-replay/record.js'),W=require('../lib/snapshot/wasm-state.js'),P=require('../tools/perf-proof-storage.cjs');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'proof-recorder-'));
const bytes=W.prepareModuleBytes(Buffer.from(require('../tools/watx.js').compile(`
 (import "host" "memory" (memory 1 1 shared))
 (global $n (mut i32) (i32.const 0))
 (func (export "work") (global.set $n (i32.add (global.get $n) (i32.const 1)))
   (i32.store8 (i32.const 65535) (global.get $n)))
 (func (export "trap") (unreachable))
 (func (export "run"))`,new Map(),{mode:'production'}).wasmBinary));
async function record(name,compressed,end=true){
 const file=path.join(root,name+'.warp'),boundary=path.join(root,name+'.jsonl'+(compressed?'.gz':''));
 const memory=new WebAssembly.Memory({initial:1,maximum:1,shared:true});
 const r=R.create({file,memory,wasmBytes:bytes,from:1,to:2,scanThreads:0,sync:'all',completeEffects:true,
  completeEffectsObservers:'crossings',completeEffectsSerializedWriters:true,boundaryGlobals:boundary,
  ...(compressed?{boundaryGlobalsCompression:'gzip'}:{})});
 const instance=r.instantiate(r.compileModule(),{host:{memory}});
 r.mark(1,1);instance.exports.work();assert.throws(()=>instance.exports.trap(),WebAssembly.RuntimeError);
 if(end)r.mark(1,2);await r.close();return {file,boundary,report:r.report()};
}
(async()=>{try{
 for(const compression of ['bad','gzip']){
  const file=path.join(root,'invalid-'+compression+'.warp');
  assert.throws(()=>R.create({file,memory:new WebAssembly.Memory({initial:1,maximum:1,shared:true}),
   wasmBytes:bytes,boundaryGlobalsCompression:compression}),/unsupported/);
  assert(!fs.existsSync(file),'invalid storage refuses before recorder output is opened');
 }
 const raw=await record('raw',false),packed=await record('packed',true);
 assert.deepEqual(fs.readFileSync(raw.file),fs.readFileSync(packed.file),'complete WARP bytes');
 const original=fs.readFileSync(raw.boundary),decoded=z.gunzipSync(fs.readFileSync(packed.boundary));
 assert.deepEqual(decoded,original,'literal original JSONL bytes, including every row/global');
 const close=packed.report.boundaryGlobalsStorage;assert(close.finish&&close.fsync);
 await P.recover({source:packed.boundary,destination:path.join(root,'NEW.jsonl'),...close});
 assert.deepEqual(fs.readFileSync(path.join(root,'NEW.jsonl')),original);
 assert.equal(raw.report.xcalls,packed.report.xcalls);assert.equal(raw.report.icalls,packed.report.icalls);
 assert.deepEqual(raw.report.hash,packed.report.hash);assert.deepEqual(raw.report.scannerRows,[]);assert.deepEqual(packed.report.scannerRows,[]);
 const partial=await record('incomplete',true,false);assert(partial.report.error);assert.equal(partial.report.boundaryGlobalsStorage,null);
 assert(!fs.existsSync(partial.boundary));assert(!fs.existsSync(partial.boundary+'.partial'));
 const T=require('../tools/test-tiers.js');assert(T.discoverTests().includes('test/test-perf-proof-recorder-storage.js'));assert.equal(T.conventionTier('test-perf-proof-recorder-storage.js'),'unit');
 console.log('PASS actual complete-effects recorder literal boundaries/all WARP bytes/newpath SHA; incomplete final boundary has no accepted journal; UNIT discovered');
}finally{fs.rmSync(root,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
