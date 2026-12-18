'use strict';
// Metadata work only. Every actual state/crossing/coverage proof remains in
// the actual Host + renderer + registry controls below. No game timing claim.
const assert=require('node:assert/strict');
const E=require('../tools/wasm-export-memory-effects.cjs');
const R=require('../tools/perf-readonly-endpoint.cjs');
const S=require('../tools/wasm-replay/wasm-sigs.js');
const O=require('../tools/wasm-replay/observe-state.cjs');
const W=require('../lib/snapshot/wasm-state.js');
const {compile}=require('../tools/watx.js');
const source=Buffer.from(compile(`
 (import "host" "memory" (memory 1 1 shared))
 (import "host" "callback" (func $callback))
 (global $n (mut i32) (i32.const 0))
 (global $fixed i32 (i32.const 7))
 (export "alias" (global $n)) (export "fixedAlias" (global $fixed))
 (func (export "read") (result i32) (i32.atomic.load (i32.const 0)))
 (func (export "write") (i32.store (i32.const 0) (i32.const 9)))
 (func (export "nested") (call $callback))
 (func (export "trap") (unreachable))
 (func (export "run"))
`,new Map(),{mode:'production'}).wasmBinary);
const bytes=W.prepareModuleBytes(source);
const analyze=E.analyze,proof=E.readonlyExportProof,seen=new Map();let total=0;
E.readonlyExportProof=function(report,name,sha){
 let names=seen.get(report);if(!names)seen.set(report,names=new Map());
 const count=(names.get(name)||0)+1;names.set(name,count);total++;
 assert.equal(count,1,'immutable effect decision must resolve once per exact compiled module/export: '+name);
 return proof(report,name,sha);
};
try {
 const p=R.create(WebAssembly),m=p.compile(bytes),other=p.compile(bytes),foreign=new WebAssembly.Module(bytes);
 for(let i=0;i<5;i++) {
  assert.equal(p.eligible(m,'read',[]),true);
  assert.equal(p.eligible(m,'trap',[]),true,'static readonly still requires full runtime trap observation');
  for(const name of ['write','nested','unknown'])assert.equal(p.eligible(m,name,[]),false);
 }
 assert.equal(total,5,'cache positive AND negative metadata decisions');
 assert.equal(p.eligible(other,'read',[]),true);assert.equal(total,6,'distinct compile bindings');
 assert.equal(p.eligible(foreign,'read',[]),false);
 assert.equal(p.eligible(m,'read',[{valueOf(){throw Error('must not coerce');}}]),false);
 assert.equal(p.eligible(m,'read',[undefined]),false);
 assert.equal(p.eligible(m,'read',[0,0n]),true);
 // Exact compilation owns a copy. Changing the caller's source later cannot
 // promote its old proof to another module or change the compiled code.
 const mutable=Uint8Array.from(bytes),owned=p.compile(mutable);mutable.fill(0);
 assert.equal(p.eligible(owned,'read',[]),true);
 assert.throws(()=>p.compile(mutable));

 // The actual binary table is read once, preserving ordered aliases of all
 // mutable AND immutable cells. Count table visits, never elapsed fixture time.
 const parse=S.parse;let visits=0;
 S.parse=function(b){const m=parse(b);m.exports=new Proxy(m.exports,{get(t,k,r){
  if(k===Symbol.iterator)return function*(){for(const e of t){visits++;yield e;}};
  if(k==='filter')return function(fn){return t.filter((...args)=>{visits++;return fn(...args);});};
  return Reflect.get(t,k,r);
 }});return m;};
 let globals;try{globals=O.globalExports(bytes);}finally{S.parse=parse;}
 const parsed=parse(bytes);assert.equal(visits,parsed.exports.length);
 assert.deepEqual(globals,parsed.globals.map(g=>{const aliases=parsed.exports.filter(e=>e.kind==='global'&&e.index===g.index).map(e=>e.name);return {...g,name:aliases[0],aliases};}));
 const memory=new WebAssembly.Memory({initial:1,maximum:1,shared:true});
 const native=new WebAssembly.Instance(m,{host:{memory,callback(){}}});
 assert.equal(O.readRows([native.exports],globals)[0].globals.length,parsed.globals.length);
 // Aliases are still actually read on every observation, never memoized values.
 native.exports.alias.value=23;
 const aliasIndex=parsed.exports.find(e=>e.name==='alias').index;
 assert.equal(O.readRows([native.exports],globals)[0].globals.find(g=>g.index===aliasIndex).words[0],23);
 const forged={...native.exports,alias:new WebAssembly.Global({value:'i32',mutable:true},24)};
 assert.throws(()=>O.readRows([forged],globals),/aliases differ/);

 // Authored actual adapters exercise nested metadata writes, transient state,
 // raw aliases, coercion, pure/unknown/reentrant bodies and traps. Enforce the
 // one-proof rule throughout those real callbacks, not only direct policy calls.
 require('./test-perf-atomic-load-observation.js');
 const tiers=require('../tools/test-tiers.js');
 assert(tiers.discoverTests().includes('test/test-perf-observer-metadata.js'));
 assert.equal(tiers.classifyTest('test-perf-observer-metadata.js'),'unit');
 console.log(JSON.stringify({pass:true,liveBindings:seen.size,staticProofResolutions:total,exportTableVisits:visits,actualHostGdiRegistry:true,cpu:null}));
} finally {E.analyze=analyze;E.readonlyExportProof=proof;}
