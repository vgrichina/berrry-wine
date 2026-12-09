'use strict';
// Focused observation contract, not another broad surface-lifetime fixture.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict'), crypto = require('node:crypto');
const {compileSrcWasm} = require('./compile-src');
const {bootRenderHarness} = require('./render-helper');
const {makeFixture} = require('../tools/kernel32-native-fixture');
const {transform, AllocationObserver} = require('../tools/heap-allocation-observer.cjs');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const extra = '\n(func (export "hao_test_compact") (result i32) (call $heap_compact_free_list_bounded (i32.const 65536)))\n';
async function exercise(observed) {
 const bytes = compileSrcWasm((f,s) => {
  const names = [...s.matchAll(/\(global \$([A-Za-z0-9_]+) \(mut (i32|i64|f32|f64)\)/g)];
  for (const [,name,type] of names) s += '\n(func (export "hao_test_global_' + name + '") (result ' + type + ') (global.get $' + name + '))\n';
  if (f === '13-exports.wat') s += extra;
  return observed ? transform(f,s) : s;
 });
 const module = new WebAssembly.Module(bytes), observer = new AllocationObserver({size: 400000});
 const h = await bootRenderHarness({prebuiltModule: module, fonts: 'none', width: 8, height: 8,
  extraHostOverrides: observed ? {allocation_observer: () => {}} : {}});
 // The harness boots normally; use fresh actual instances with the same host.
 const create = () => observed ? observer.instantiate(module, {host: h.host}) : new WebAssembly.Instance(module, {host: h.host});
 const main = create().exports, peer = create().exports, pe = makeFixture();
 new Uint8Array(h.memory.buffer).set(pe, main.get_staging()); assert(checkLoadPeEntry(main.load_pe(pe.length)));
 peer.init_thread(1,main.get_image_base(),main.get_code_start(),main.get_code_end(),main.get_thunk_base(),main.get_thunk_end(),main.get_num_thunks(),main.get_rsrc_rva());
 const pointers = [], checkpoints = [];
 const globals = e => Object.fromEntries(Object.entries(e).filter(([k])=>k.startsWith('hao_test_global_')).map(([k,v])=>[k,String(v())]));
 function check() {
  const before = [globals(main), globals(peer)], mem = sha(new Uint8Array(h.memory.buffer));
  if (observed) observer.instances.forEach(s => observer.census(s));
  assert.equal(sha(new Uint8Array(h.memory.buffer)), mem, 'observer writes no memory');
  assert.deepEqual([globals(main), globals(peer)], before, 'observer changes no exported globals');
  checkpoints.push({memory: mem, globals: before});
 }
 const alloc = (e,n) => {const p=e.guest_alloc(n)>>>0;assert(p);pointers.push(p);return p;};
 const p=alloc(main,400000), guard=alloc(main,1024); main.guest_write32(guard,0x12345678);check();
 peer.guest_free(p);check();
 const q=alloc(peer,120000);check();assert(q>=p&&q<p+400000,'overlapping reuse on freeing peer');
 peer.guest_free(q);peer.hao_test_compact();check();
 const r=alloc(peer,400000);check();assert.equal(r,p,'coalesced exact reuse');
 assert.equal(main.guest_read32(guard)>>>0,0x12345678);
 peer.guest_free(r);main.guest_free(guard);check();
 // Invalid unrelated frees still reach and retain production's refusal path.
 main.guest_free(0);check();
 if(observed){
  assert(observer.report().complete);
  assert(Object.keys(globals(main)).length > 100, 'private mutable globals observed');
  assert(observer.records.some(x=>x.op==='free-after'&&x.instance===1&&x.b===1&&x.owners[1].overlap.length));
  assert(observer.records.some(x=>x.op==='allocate-after'&&x.instance===1&&x.a===120000&&x.extent));
  assert(observer.records.some(x=>x.op==='compact-after'&&x.owners[1].fit.length));
  assert(observer.records.some(x=>x.op==='allocate-before'&&x.instance===1&&x.owners[1].fit.length));
  const capped=new AllocationObserver({size:400000,maxRecords:1});
  const s=capped.instantiate(module,{host:h.host}).exports;
  assert.throws(()=>s.guest_alloc(400000),/trace record budget/);assert(!capped.report().complete);
  const failed=new AllocationObserver({size:0x70000000});
  const f=failed.instantiate(module,{host:h.host}).exports;
  assert.equal(f.guest_alloc(0x70000000),0);
  assert(failed.report().complete);
  assert.equal(failed.records.at(-1).op,'allocate-after');
  assert.equal(failed.records.at(-1).b,0);
  assert.equal(failed.records.at(-1).extent,null);
 }
 return {pointers, checkpoints, report:observed?observer.report():null, records:observed?observer.records:null, moduleSha256:sha(bytes)};
}
(async()=>{
 assert(process.versions.node.startsWith('24.'));
 const a=await exercise(false),b=await exercise(true);
 assert.deepEqual(b.pointers,a.pointers,'same production allocation results');
 assert.deepEqual(b.checkpoints,a.checkpoints,'same complete 512MiB memory and exported globals at every checkpoint');
 console.log(JSON.stringify({status:'PASS',checkpoints:b.checkpoints.length,baselineModule:a.moduleSha256,observedModule:b.moduleSha256,report:b.report,records:b.records}));
})().catch(e=>{console.error(e);process.exitCode=1;});
