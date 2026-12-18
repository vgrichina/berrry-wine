'use strict';
// Authored registry data only. Production canonical authority is the live
// registry, never a count, recipe assertion, or retained capture.
const assert = require('node:assert/strict');
const { createSnapshotRegistry } = require('../lib/snapshot/registry');
const codec = require('../lib/snapshot/codec');
const { validateHostSchema } = require('../tools/perf-earned-snapshot.cjs');
const registry = createSnapshotRegistry();
for (let i = 0; i < 21; i++) registry.state('fixture-part-' + i, {}, {version: i % 3 + 1});
const schema = registry.ids().map(id => ({id, version: registry.get(id).version}));
const metaFor = parts => ({parts: parts.map(p => p.id), schema: codec.digest(parts.map(p => [p.id, p.version]))});
const meta = metaFor(schema);
const validate = (parts, recipe = parts, metadata = metaFor(parts), live = registry) =>
  validateHostSchema(parts, recipe, metadata, live);
assert.doesNotThrow(() => validate(schema));
// Fully self-consistent forged recipes still fail against current authority.
assert.throws(() => validate(schema.slice(1)), /current canonical host schema/);
assert.throws(() => validate([...schema, schema[0]]), /unique versioned host/);
const unknown = structuredClone(schema); unknown[4].id = 'unregistered-part';
assert.throws(() => validate(unknown), /current canonical host schema/);
const version = structuredClone(schema); version[4].version++;
assert.throws(() => validate(version), /current canonical host schema/);
assert.throws(() => validate(schema, schema, {...meta, schema: '0'.repeat(64)}), /host recipe\/schema/);
assert.throws(() => validate(schema, schema.slice(1), meta), /host recipe\/schema/);
assert.throws(() => validate(schema, schema, {...meta, parts: meta.parts.slice().reverse()}), /host recipe\/schema/);
const malformed = structuredClone(schema); malformed[3].version = '2';
assert.throws(() => validate(malformed), /unique versioned host/);
assert.throws(() => validate(schema.slice().reverse()), /current canonical host schema/);
registry.state('new-current-part', {}, {version: 8});
assert.throws(() => validate(schema), /current canonical host schema/);
const updated = registry.ids().map(id => ({id, version: registry.get(id).version}));
assert.doesNotThrow(() => validate(updated));
console.log('PASS earned Host schema: complete live IDs/versions, missing, duplicate, unknown, schema, recipe, version, order, registry evolution');

// Exercise the real open/prove boundary with a native 512 MiB save/restore.
// A forged but self-consistent saved schema must stop before save/digest
// callbacks, memory reads, or any continuation can execute.
async function proveBoundary() {
  const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
  const {createSnapshotSession, runFingerprint} = require('../lib/snapshot/session');
  const {compile} = require('../tools/watx');
  const E = require('../tools/perf-earned-snapshot.cjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'earned-host-schema-'));
  try {
    const source = Buffer.from(compile('(import "host" "memory" (memory 8192 8192 shared)) (global (mut i32) (i32.const 5)) (func (export "run"))', new Map(), {mode:'production'}).wasmBinary);
    const wasm = path.join(dir, 'module.wasm'), saved = path.join(dir, 'saved.wasnap');
    fs.writeFileSync(wasm, source);
    const args = ['--clock=batch', '--tick-ms-per-batch=25'];
    const {SharedHeap,CAPACITY}=require('../lib/shared-heap');
    const {logicalState}=require('../lib/snapshot/shared-heap-part');
    const identities=prefix=>[{process:prefix+'-process',session:prefix+'-session',incarnation:prefix+'-incarnation',
      threads:[1,2].map(tid=>({tid,incarnation:prefix+'-thread-'+tid}))}];
    const oldIds=identities('saved'),freshIds=identities('restored');
    const heap=new SharedHeap({identities:oldIds}),p=oldIds[0];
    const actor=tid=>({process:p.process,session:p.session,processIncarnation:p.incarnation,tid,tidIncarnation:p.threads[tid-1].incarnation});
    const address=heap.call(3,heap.handle,8,64,0,actor(1)).value;
    for(const [op,tid] of [[20,1],[21,1],[22,1],[22,1],[22,2]])heap.call(op,address,tid,0,0,actor(tid));
    heap.bytes[CAPACITY-1]=77;
    const original=heap.exportState(oldIds),target=new SharedHeap({identities:freshIds});
    const tx=target.prepareImport(original,{sourceIdentities:oldIds,sourceGeneration:original.generation,
      expectedEpoch:target.epoch,expectedGeneration:target.generation,replace:false,
      bindings:[{sourceProcess:p.process,targetProcess:freshIds[0].process,threads:p.threads.map((t,i)=>({
        sourceTid:t.tid,sourceIncarnation:t.incarnation,targetTid:freshIds[0].threads[i].tid,targetIncarnation:freshIds[0].threads[i].incarnation}))}]});
    target.commitImport(tx);
    const envelope=state=>({state,sourceGeneration:state.generation,sourceIdentities:structuredClone(state.identities),
      holders:state.identities[0].threads.map((t,i)=>({handle:i?123:null,tid:t.tid,incarnation:t.incarnation}))});
    function boot(load) {
      const opts = {'snapshot-control':true, ...(load ? {'snapshot-load':load} : {})};
      const snap = createSnapshotSession({getArg:(k,d)=>opts[k]??d, hasFlag:k=>!!opts[k], fingerprint:runFingerprint(args), log:()=>{}});
      const memory = new WebAssembly.Memory({initial:8192, maximum:8192, shared:true});
      snap.bindMemory(memory);
      const instance = new WebAssembly.Instance(new WebAssembly.Module(snap.prepareBytes(source)), {host:{memory}});
      snap.addInstance(instance.exports, 'main', 0);
      snap.registry.state('clock', {tick:{batch:6,callsInBatch:0,lastTick:150,pausedMs:0},epoch:{batch:0,ms:0,step:25},readers:null,startup:{active:false,offset:0}});
      for (let i=0; i<19; i++) snap.registry.state('native-part-'+i, {value:i, blob:new Uint8Array([0,i])}, {version:i%3+1});
      let shared=envelope(load?target.exportState(freshIds):original);
      snap.registry.register({id:'shared-heap',version:1,owner:__filename,
        save:()=>codec.encode(shared),restore:()=>{},digest:()=>codec.digest(logicalState(shared.state))});
      return {snap,memory,get shared(){return shared;},set shared(value){shared=value;}};
    }
    const a=boot(); a.snap.requestSave(saved); await a.snap.atLoopTop(7);
    const b=boot(saved); assert.equal(await b.snap.restoreAtStart(),7);
    const put=(name,value)=>{const file=path.join(dir,name);fs.writeFileSync(file,JSON.stringify(value));return E.pin(file);};
    const hostSchema=a.snap.registry.ids().map(id=>({id,version:a.snap.registry.get(id).version}));
    const recipePin=put('recipe.json',{schemaVersion:1,kind:'earned-snapshot-load-recipe',snapshot:E.pin(saved),module:E.pin(wasm),executable:E.pin(wasm),runtime:put('runtime.json',E.runtimeManifest()),hostSchema});
    const options={recipePin,source,args,startBatch:7};
    const admission=()=>{const e=E.open(options); e.admitExecutable(wasm,source); return e;};
    const good=admission().prove({...b,batch:7});
    assert.equal(good.memoryBytes,536870912); assert.equal(good.hostSchema.length,21);
    assert.equal(good.sharedHeapIdentityMapping.length,1);
    const baseline=b.shared;
    for(const [label,change] of [
      ['missing identity',x=>x.state.identities=[]],
      ['duplicate identity',x=>x.state.identities.push(structuredClone(x.state.identities[0]))],
      ['duplicate thread',x=>x.state.identities[0].threads.push(structuredClone(x.state.identities[0].threads[0]))],
      ['dangling owner',x=>x.state.sections[0].owner.tidIncarnation+='stale'],
      ['dangling waiter',x=>x.state.sections[0].waiters[0].tidIncarnation+='stale'],
      ['missing holder',x=>x.holders.pop()],
      ['duplicate holder',x=>x.holders[1].handle=null],
      ['tail byte',x=>x.state.bytes[CAPACITY-1]^=1],
      ['allocation',x=>x.state.live[0].size--],
      ['holder handle',x=>x.holders[1].handle++],
      ['unknown envelope',x=>x.extra='significant'],
      ['generation',x=>x.sourceGeneration^=2],
      ['source census',x=>x.sourceIdentities[0].session+='stale']
    ]){
      b.shared=structuredClone(baseline);change(b.shared);
      const attempt=admission();assert.throws(()=>attempt.prove({...b,batch:7}),undefined,label);
      assert.equal(attempt.proved,false,label);
    }
    b.shared=envelope(original);
    assert.throws(()=>admission().prove({...b,batch:7}),/old identity aliases target|reused a physical/);
    b.shared=baseline;
    const digest=b.snap.registry.get('shared-heap').digest;
    b.snap.registry.get('shared-heap').digest=()=> '0'.repeat(64);
    assert.throws(()=>admission().prove({...b,batch:7}),/all host digests/);
    b.snap.registry.get('shared-heap').digest=digest;
    assert.equal(admission().prove({...b,batch:7}).sharedHeapIdentityMapping.length,1);
    console.log('PASS full preSTEP shared heap fresh physical mapping; missing/duplicate/dangling/nonidentity/DIGS negatives');
    for (const [label,edit] of [
      ['missing', s=>s.slice(1)], ['duplicate', s=>[...s,s[0]]],
      ['unknown', s=>s.map((p,i)=>i===2?{...p,id:'unknown'}:p)],
      ['version', s=>s.map((p,i)=>i===2?{...p,version:99}:p)],
      ['order', s=>s.reverse()], ['hash', s=>s]
    ]) {
      const changed=edit(structuredClone(hostSchema)); let callbacks=0;
      const live={ids:()=>changed.map(p=>p.id),get:id=>changed.find(p=>p.id===id),
        schemaHash:()=>label==='hash'?'wrong':codec.digest(changed.map(p=>[p.id,p.version])),
        save:()=>{callbacks++;throw Error('state callback ran');},digests:()=>{callbacks++;throw Error('digest callback ran');}};
      const e=admission();
      assert.throws(()=>e.prove({snap:{loadedMeta:()=>b.snap.loadedMeta(),registry:live},batch:7,
        memory:{get buffer(){throw Error('memory accessed before schema validation');}}}),/current canonical host schema/);
      assert.equal(callbacks,0,label); assert.equal(e.proved,false);
    }
    assert.throws(()=>admission().prove({snap:{loadedMeta:()=>b.snap.loadedMeta()},batch:7}),/live canonical host registry/);
    console.log('PASS native21 full512 restore proof and live missing/duplicate/unknown/version/order/hash rejected before callbacks or STEP');
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
}
proveBoundary().catch(error=>{console.error(error);process.exitCode=1;});
