'use strict';
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const {compileSrcWasm}=require('./compile-src');
const {bootRenderHarness}=require('./render-helper');
const {makeFixture}=require('../tools/kernel32-native-fixture');
const {transform,CompactionObserver}=require('../tools/heap-compaction-observer.cjs');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const extra=`
(func (export "hco_test_compact") (param $n i32) (result i32) (call $heap_compact_free_list_bounded (local.get $n)))
(func (export "hco_test_arena") (param $p i32) (result i32) (call $heap_arena_find (local.get $p)))
(func (export "hco_test_head") (param $p i32) (global.set $free_list (local.get $p)))
(func (export "hco_test_bin") (param $i i32) (param $head i32) (param $tail i32)
 (call $heap_bin_set (local.get $i) (i64.or (i64.extend_i32_u (local.get $head)) (i64.shl (i64.extend_i32_u (local.get $tail)) (i64.const 32)))))
`;
async function exercise(observed){
 const bytes=compileSrcWasm((f,s)=>{
  for(const [,name,type]of [...s.matchAll(/\(global \$([A-Za-z0-9_]+) \(mut (i32|i64|f32|f64)\)/g)])s+='\n(func (export "hco_test_global_'+name+'") (result '+type+') (global.get $'+name+'))\n';
  if(f==='13-exports.wat')s+=extra;
  return observed?transform(f,s):s;
 });
 const module=new WebAssembly.Module(bytes),observer=new CompactionObserver();
 const h=await bootRenderHarness({prebuiltModule:module,fonts:'none',width:8,height:8,extraHostOverrides:observed?{compaction_observer:()=>{}}:{}});
 const make=()=> (observed?observer.instantiate(module,{host:h.host}):new WebAssembly.Instance(module,{host:h.host})).exports;
 const e=make(),peer=make(),pe=makeFixture();new Uint8Array(h.memory.buffer).set(pe,e.get_staging());assert(checkLoadPeEntry(e.load_pe(pe.length)));
 peer.init_thread(1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());
 const globals=()=>[e,peer].map(x=>Object.fromEntries(Object.entries(x).filter(([n])=>n.startsWith('hco_test_global_')).map(([n,f])=>[n,String(f())])));
 const checkpoints=[],results=[];
 const state=()=>({memory:sha(new Uint8Array(h.memory.buffer)),globals:globals()});
 const check=()=>checkpoints.push(state());
 const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);return p;},read=p=>e.guest_read32(p)>>>0;
 function compact(budget,expect,chain){
  const before=state(),r=e.hco_test_compact(budget);results.push(r);assert.equal(r,expect);
  if(r===-1){assert.equal(state().memory,before.memory,'refusal preserves entire 512MiB memory');
   const after=globals();for(let i=0;i<after.length;i++)for(const n of Object.keys(after[i]))if(n!=='hco_test_global_heap_compact_work')assert.equal(after[i][n],before.globals[i][n],n+' unchanged on refusal');}
  if(observed){const row=observer.records.at(-1);assert.deepEqual(row.failures.map(x=>x.branch),chain);if(chain.includes(12)){assert.equal(row.headerVisits,budget);assert.equal(row.workRemaining,0);}}
  check();return r;
 }
 // Real small-block bin chain in one ordinary production arena.
 const small=Array.from({length:800},()=>alloc(16)),guard=alloc(1024);e.guest_write32(guard,0x1234abcd);
 const peerLive=peer.guest_alloc(1024);assert(peerLive);peer.guest_write32(peerLive,0x5678abcd);
 for(const p of small)e.guest_free(p);
 check();compact(262144,-1,[12,31,40]);
 if(observed){const r=observer.records.at(-1);assert(!r.flushed);assert.equal(r.ordinaryNodes,0);assert(r.binNodes>1&&r.binNodes<800);}
 // Exact production header-walk cost, calculated independently from arena base.
 const rank=p=>{const rec=e.hco_test_arena(p-4)>>>0;assert(rec);let cur=new DataView(h.memory.buffer).getUint32(rec,true),n=0;while(cur<=p-4){n++;if(cur===p-4)return n;cur+=read(cur)&0xfffffff8;assert(n<10000);}assert.fail('boundary');};
 const costs=small.slice().reverse().map(rank);let remaining=262144,node=0;while(costs[node]<=remaining){remaining-=costs[node++];}
 if(observed){const r=observer.records.at(-1);assert.equal(r.binNodes,node+1);assert.equal(r.validator.workBefore,remaining);assert.equal(r.validator.guest,small.slice().reverse()[node]);}
 // Flush through the existing public getter, then prove ordinary-list budget.
 const head=e.get_free_list()>>>0;assert(head);compact(262144,-1,[12,42]);
 if(observed)assert(observer.records.at(-1).flushed);
 // Enough work succeeds, preserving live allocations and private peer state.
 const total=costs.reduce((a,b)=>a+b,0);compact(total-1,-1,[12,42]);
 const successful=e.hco_test_compact(total);assert(successful>0);results.push(successful);check();
 const saved=e.get_free_list()>>>0,size=read(saved);
 for(const bad of [8,size|1]){e.guest_write32(saved,bad);compact(262144,-1,bad===8?[23,42]:[43]);e.guest_write32(saved,size);}
 const interior=guard+128-4,old=[read(interior),read(interior+4)];e.guest_write32(interior,128);e.guest_write32(interior+4,0);e.hco_test_head(interior);compact(262144,-1,[27,42]);e.hco_test_head(saved);e.guest_write32(interior,old[0]);e.guest_write32(interior+4,old[1]);
 const tiny=alloc(16);e.guest_free(tiny);e.hco_test_bin(1,tiny-4,guard+124);compact(262144,-1,[33,40]);e.hco_test_bin(1,tiny-4,tiny-4);
 assert.equal(read(guard),0x1234abcd);assert.equal(read(peerLive),0x5678abcd);check();
 assert(Object.keys(globals()[0]).length>100);
 if(observed)assert(observer.report().complete);
 return{checkpoints,results,moduleSha256:sha(bytes),records:observer.records,report:observer.report(),independentCost:{node:node+1,remaining,fullCost:costs.reduce((a,b)=>a+b,0)}};
}
(async()=>{assert(process.versions.node.startsWith('24.'));const a=await exercise(false),b=await exercise(true);assert.deepEqual(b.results,a.results);assert.deepEqual(b.checkpoints,a.checkpoints,'entire512MiB and all private mutable globals identical');console.log(JSON.stringify({status:'PASS',checkpoints:b.checkpoints.length,baselineModule:a.moduleSha256,observedModule:b.moduleSha256,independentCost:b.independentCost,records:b.records,report:b.report}));})().catch(e=>{console.error(e);process.exitCode=1;});
