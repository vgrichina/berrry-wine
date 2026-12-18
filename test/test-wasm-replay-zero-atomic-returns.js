'use strict';
// Conditional zero atomic ADD returns may reuse only a proved unchanged shadow.
// Compare EVERY byte with a full-scan reference, including unknown host writes.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {compile}=require('../tools/watx.js'),W=require('../lib/snapshot/wasm-state.js'),R=require('../tools/wasm-replay/record.js');
const pages=2,scannerThreads=0,last=pages*65536-1;
const compileResult=compile(`
 (import "host" "memory" (memory ${pages} ${pages} shared)) (import "host" "callback" (func $callback))
 (global $now (mut i32) (i32.const 5)) (global $last (mut i32) (i32.const 5))
 (func $flush (export "renamed_service") (result i32) (local $v i32)
  (local.set $v (global.get $now))
  (drop (i64.atomic.rmw.add (i32.const 0) (i64.extend_i32_u (i32.sub (local.get $v) (global.get $last)))))
  (global.set $last (local.get $v)) (local.get $v))
 (func (export "set_state") (param $a i32) (param $b i32) (global.set $now (local.get $a)) (global.set $last (local.get $b)))
 (func (export "argument") (param $a i32) (result i32) (call $flush))
 (func (export "reentry") (call $callback))
 (func (export "write") (i32.store8 (i32.const ${last}) (i32.const 29)))
 (func (export "zero_oob") (result i32) (drop (i64.atomic.rmw.add (i32.const ${last+1}) (i64.const 0))) (i32.const 0))
 (func (export "trap") (unreachable)) (func (export "run") (call $callback))
 `,new Map(),{mode:'production',standardWat:true,runtimeBuiltins:false});assert(compileResult.wasmBinary,compileResult.error);const bytes=W.prepareModuleBytes(Buffer.from(compileResult.wasmBinary)),dir=fs.mkdtempSync(path.join(os.tmpdir(),'warp-zero-atomic-'));
async function run(enabled,foreign=false,guard=enabled){
 const memory=new WebAssembly.Memory({initial:pages,maximum:pages,shared:true}),b=new Uint8Array(memory.buffer),file=path.join(dir,`${enabled}-${foreign}-${guard}.warp`);
 const r=R.create({file,memory,wasmBytes:bytes,from:1,to:2,scanThreads:scannerThreads,sync:'all',completeEffects:true,completeEffectsObservers:'crossings',completeEffectsSerializedWriters:enabled,completeEffectsZeroAtomicReturns:guard});const module=foreign?new WebAssembly.Module(bytes):r.compileModule();let a,c,coercions=0;
 const host=()=>({memory,callback(){b[last]=77;assert.equal(c.exports.renamed_service(),5);b[last]=0;c.exports.write();}});
 a=r.instantiate(module,{host:host()});c=r.instantiate(module,{host:host()});r.mark(1,1);
 b[last]=11;assert.equal(a.exports.renamed_service(),5);
 b[last]=17;assert.equal(a.exports.renamed_service(),5);
 a.exports.set_state(6,5);assert.equal(a.exports.renamed_service(),6);a.exports.set_state(-1,-1);assert.equal(a.exports.renamed_service(),-1);a.exports.set_state(0,-1);assert.equal(a.exports.renamed_service(),0);a.exports.set_state(5,5);
 assert.equal(a.exports.argument({valueOf(){coercions++;b[last-1]=31;c.exports.write();return 0;}}),5);assert.equal(coercions,1);
 a.exports.reentry();
 const count=r.report().identityAbsorbs;assert.throws(()=>a.exports.zero_oob(),WebAssembly.RuntimeError);assert.throws(()=>a.exports.trap(),WebAssembly.RuntimeError);assert.equal(r.report().identityAbsorbs,count,'throw paths always full-absorb');
 r.mark(1,2);await r.close();const report=r.report();assert(report.finished&&!report.error);return{bytes:fs.readFileSync(file),report};
}
(async()=>{const reference=await run(false);if(global.gc)global.gc();const candidate=await run(true);if(global.gc)global.gc();const foreign=await run(true,true);const defaultOff=await run(true,false,false);assert.deepEqual(reference.bytes,defaultOff.bytes);assert.equal(defaultOff.report.identityAbsorbs,0);assert.equal(defaultOff.report.zeroAtomicReturns,false);if(global.gc)global.gc();assert.deepEqual(reference.bytes,candidate.bytes,'EVERY full-scan WARP byte');assert.deepEqual(reference.bytes,foreign.bytes,'foreign exact-byte Module has no proof authority');assert.equal(reference.report.identityAbsorbs,0);assert.equal(foreign.report.identityAbsorbs,0);assert.equal(candidate.report.identityAbsorbs,4);assert.equal(reference.report.diffs,candidate.report.diffs,'EVERY full entry scan preserved');assert.equal(reference.report.absorbs-candidate.report.absorbs,4+candidate.report.readonlyAbsorbs);assert.equal(reference.report.icalls,candidate.report.icalls);assert.equal(reference.report.xcalls,candidate.report.xcalls);for(const result of [reference,candidate,foreign,defaultOff]){assert.equal(result.report.scannerRows.length,scannerThreads);assert(result.report.scannerRows.every(row=>row.joined&&row.code===0));}for(const config of [{completeEffectsZeroAtomicReturns:'yes'},{completeEffectsZeroAtomicReturns:true,completeEffects:false},{completeEffectsZeroAtomicReturns:true,completeEffectsSerializedWriters:false},{completeEffectsZeroAtomicReturns:true,completeEffectsObservers:'marks'}])assert.throws(()=>R.create({file:dir+'/must-not-open.warp',memory:new WebAssembly.Memory({initial:pages,maximum:pages,shared:true}),wasmBytes:bytes,completeEffects:true,completeEffectsSerializedWriters:true,...config}),/zero-atomic/);assert(!fs.existsSync(dir+'/must-not-open.warp'));const tiers=require('../tools/test-tiers.js');assert.equal(tiers.classifyTest('test-wasm-replay-zero-atomic-returns.js'),'unit');assert(tiers.discoverTests().includes('test/test-wasm-replay-zero-atomic-returns.js'));
console.log(JSON.stringify({pass:true,memoryBytes:pages*65536,everyWarpByteEqual:true,fullEntryScans:candidate.report.diffs,guardedIdentityReturns:4,defaultOffGuardHits:defaultOff.report.identityAbsorbs,foreignModuleGuardHits:foreign.report.identityAbsorbs,negativeUnknownWriterReentryCoercionNonzeroThrowAndWrapping:true}));
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{assert.equal(path.dirname(dir),os.tmpdir());assert(path.basename(dir).startsWith('warp-zero-atomic-'));fs.rmSync(dir,{recursive:true});});
