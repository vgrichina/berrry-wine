'use strict';
// Every WARP byte must match the independent full-scan recorder. Small actual
// Host/GDI callbacks below also compare their canonical registry/coverage proof.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const R=require('../tools/wasm-replay/record.js'),W=require('../lib/snapshot/wasm-state.js');
const {compile}=require('../tools/watx.js');
// The full-memory variant requires the caller's bounded two-slot custody.
const pages=process.argv.includes('--full512')?8192:2,last=pages*65536-1;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'readonly-absorb-'));
const bytes=W.prepareModuleBytes(Buffer.from(compile(`
 (import "host" "memory" (memory ${pages} ${pages} shared))
 (import "host" "callback" (func $callback))
 (global $n (mut i32) (i32.const 0))
 (export "hint" (global $n))
 (func (export "read") (param $p i32) (result i32)
   (global.set $n (i32.add (global.get $n) (i32.const 1)))
   (i32.atomic.load8_u (local.get $p)))
 (func (export "write") (i32.store8 (i32.const 65535) (i32.const 29)))
 (func (export "trap") (global.set $n (i32.const 71)) (unreachable))
 (func (export "run") (call $callback))
`,new Map(),{mode:'production'}).wasmBinary));
async function run(reuse,foreign=false){
 const memory=new WebAssembly.Memory({initial:pages,maximum:pages,shared:true}),b=new Uint8Array(memory.buffer),file=path.join(dir,`${reuse}-${foreign}.warp`);
 const r=R.create({file,memory,wasmBytes:bytes,from:1,to:2,scanThreads:0,sync:'all',completeEffects:true,completeEffectsObservers:'crossings',completeEffectsSerializedWriters:reuse});
 const module=foreign?new WebAssembly.Module(bytes):r.compileModule();
 let second;const rows=[];
 const host=()=>({memory,callback(){b[last]=43;assert.equal(second.exports.read(last),43);b[last]=0;second.exports.write();}});
 rows.push(r.instantiate(module,{host:host()}));second=r.instantiate(module,{host:host()});rows.push(second);
 r.mark(1,1);
 b[last]=11;assert.equal(rows[0].exports.read(last),11);
 b[last]=17;assert.equal(rows[0].exports.read(last),17);
 b[last]=0;
 let coerced=0;assert.equal(second.exports.read({valueOf(){coerced++;b[last-1]=31;rows[0].exports.write();return last-1;}}),31);assert.equal(coerced,1);
 rows[0].exports.run();
 const prior=r.report().readonlyAbsorbs;
 assert.throws(()=>second.exports.trap(),WebAssembly.RuntimeError);
 assert.equal(r.report().readonlyAbsorbs,prior,'traps always full-absorb, including prior global writes');
 assert.throws(()=>second.exports.read(last+1),WebAssembly.RuntimeError);
 assert.equal(r.report().readonlyAbsorbs,prior,'proved atomic load trap always full-absorb');
 r.mark(1,2);await r.close();
 const report=r.report();assert(report.finished&&!report.error);assert.deepEqual(report.scannerRows,[]);
 return {bytes:fs.readFileSync(file),report};
}
(async()=>{try{
 const a=await run(false);if(global.gc)global.gc();
 const b=await run(true);if(global.gc)global.gc();
 const foreign=await run(true,true);if(global.gc)global.gc();
 assert.deepEqual(a.bytes,b.bytes,'every event/byte/full HASH/GHASH remains identical');
 assert.deepEqual(a.bytes,foreign.bytes,'foreign exact-byte Module has no proof authority');
 assert.equal(a.report.readonlyAbsorbs,0);assert.equal(foreign.report.readonlyAbsorbs,0);
 assert.equal(b.report.readonlyAbsorbs,4);
 assert.equal(a.report.absorbs-b.report.absorbs,b.report.readonlyAbsorbs);
 assert.equal(a.report.diffs,b.report.diffs,'EVERY full before scan remains');
 assert.equal(a.report.icalls,b.report.icalls);assert.equal(a.report.xcalls,b.report.xcalls);
 // Reuse through the real Host/GDI/desktop fixture, with its independent
 // source effect, full-state chain, transient/nested/coercion/unknown checks.
 const child=require('node:child_process').spawnSync(process.execPath,
  [path.join(__dirname,'test-perf-atomic-load-observation.js'),'--readonly-recorder'],
  {encoding:'utf8',timeout:30000,maxBuffer:65536});
 assert.equal(child.status,0,child.stdout+'\n'+child.stderr);
 const actual=JSON.parse(child.stdout.trim().split('\n').at(-1));
 assert.equal(actual.checks,15);assert(actual.actualHost&&actual.actualGdiAdapter&&actual.independentRecorderCoverage);
 assert.equal(actual.scanCounts.length,5);assert(actual.scanCounts.some(r=>r.readonlyAbsorbs>0));
 const tiers=require('../tools/test-tiers.js');assert(tiers.discoverTests().includes('test/test-wasm-replay-readonly-absorb.js'));assert.equal(tiers.classifyTest('test-wasm-replay-readonly-absorb.js'),'unit');
 console.log(JSON.stringify({pass:true,memoryBytes:pages*65536,warpBytes:a.bytes.length,exactWarpBytes:true,fullBeforeDiffs:b.report.diffs,avoidedReadonlyAbsorbs:b.report.readonlyAbsorbs,actualAdapters:actual.scanCounts.length,cpu:null}));
}finally{fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
