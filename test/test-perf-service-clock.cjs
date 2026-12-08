'use strict';
// Genuine native fixture, full memory/host proof, no media or game timing.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const E=require('../tools/perf-earned-snapshot.cjs'),Q=require('../tools/perf-crossbuild-qualify.cjs');
const C=require('../tools/perf-service-clock.cjs'),F=require('../lib/snapshot/format.js');
const W=require('../lib/snapshot/wasm-state.js'),codec=require('../lib/snapshot/codec.js');
const {createSnapshotSession,runFingerprint}=require('../lib/snapshot/session.js');
const {createServiceClock}=require('../lib/batch-clock.js');
const {compile}=require('../tools/watx.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'perf-service-clock-'));
const write=(name,v)=>{const f=path.join(root,name);fs.writeFileSync(f,JSON.stringify(v));return E.pin(f);};
let checks=0;
const test=(name,fn)=>{fn();checks++;console.log('PASS '+name);};
const source=Buffer.from(compile(`
 (import "host" "memory" (memory 8192 8192 shared))
 (global $ledger i32 (i32.const 4096))
 (global $blocks (mut i32) (i32.const 0))
 (global $last (mut i32) (i32.const 0))
 (global $bps (mut i32) (i32.const 0))
 (func $blocks_now (export "get_blocks_now") (result i32) (global.get $blocks))
 (func $flush (result i32) (local $now i32)
   (local.set $now (call $blocks_now))
   (drop (i64.atomic.rmw.add (global.get $ledger)
     (i64.extend_i32_u (i32.sub (local.get $now) (global.get $last)))))
   (global.set $last (local.get $now)) (local.get $now))
 (func (export "svc_flush") (result i32) (call $flush))
 (func (export "svc_attach") (param $rate i32) (result i32)
   (global.set $bps (local.get $rate)) (global.set $last (call $blocks_now)) (global.get $last))
 (func (export "run") (effects)
   (global.set $blocks (i32.add (global.get $blocks) (i32.const 37))))
`,new Map(),{mode:'production'}).wasmBinary);
const moduleFile=path.join(root,'module.wasm');fs.writeFileSync(moduleFile,source);
const args=['--clock=service','--cpu-blocks-per-second=7000','--no-build','--wasm='+moduleFile,'--live-present','--max-batches=49','--max-seconds=5'];
function boot(load){
  const opts={'snapshot-control':true,...(load?{'snapshot-load':load}:{})};
  const snap=createSnapshotSession({getArg:(k,d)=>opts[k]??d,hasFlag:k=>!!opts[k],fingerprint:runFingerprint(args),log:()=>{}});
  const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});snap.bindMemory(memory);
  const mod=new WebAssembly.Module(snap.prepareBytes(source)),clock=createServiceClock(7000);
  clock.bindMemory(memory.buffer,4096);const ex=[];
  for(const [kind,tid] of [['main',0],['coop',2],['coop',2]]){
    const native=new WebAssembly.Instance(mod,{host:{memory}});snap.addInstance(native.exports,kind,tid);ex.push(clock.wrapInstance(native).exports);
  }
  const startup={active:false,offset:0};
  snap.registry.state('clock',()=>({tick:clock.state,epoch:null,readers:clock.snapshotReaders(),startup}),{
    apply:(s)=>{Object.assign(clock.state,s.tick);Object.assign(startup,s.startup);clock.restoreReaders(s.readers);}});
  for(const id of ['run-loop',...Array.from({length:17},(_,i)=>'part-'+i)])snap.registry.state(id,{queue:[],blob:new Uint8Array([0,5,0,9])});
  return {snap,memory,clock,ex};
}
async function main(){
  test('legacy explicit tick step selects batch without changing snapshot fingerprint',()=>{
    const legacy=['--tick-ms-per-batch=16'];
    assert.deepEqual(C.declaration(legacy,{mode:'batch'}),{mode:'batch'});
    assert.deepEqual(runFingerprint(legacy),legacy);
    for(const flags of [[],['--tick-ms-per-batch=0'],['--tick-ms-per-batch=16','--tick-ms-per-batch=17'],
      ['--tick-ms-per-batch=16','--clock=service'],['--tick-ms-per-batch=16','--cpu-blocks-per-second=5000'],
      ['--tick-ms-per-batch=16','--real-ticks']])assert.throws(()=>C.declaration(flags,{mode:'batch'}));
  });
  const a=boot(),file=path.join(root,'earned.wasnap');
  a.clock.state.batch=6;a.clock.advanceIdle(23);
  for(let i=0;i<5;i++)a.ex[i%3].run();
  a.clock.getTicks();a.snap.requestSave(file);await a.snap.atLoopTop(7);
  const initial=Q.snapshot(file,source,true);assert.equal(initial.hostClock.publishedMilliseconds,49);
  const runtime=write('runtime.json',E.runtimeManifest());
  const hostSchema=a.snap.registry.save({batch:7}).map(p=>({id:p.id,version:p.version}));
  const recipePin=write('recipe.json',{schemaVersion:1,kind:'earned-snapshot-load-recipe',snapshot:E.pin(file),module:E.pin(moduleFile),executable:E.pin(moduleFile),runtime,hostSchema});
  const options={recipePin,source,args,startBatch:7};
  const admission=E.open(options);assert.deepEqual(admission.clock,{mode:'service',blocksPerSecond:7000});
  const b=boot(file);assert.equal(await b.snap.restoreAtStart(),7);
  admission.admitExecutable(moduleFile,source);const proof=admission.prove({snap:b.snap,batch:7,memory:b.memory});
  test('real earned-open unchanged native snapshot and actual restore all512/all ordinal globals/all19 JSON+blobs before STEP',()=>{
    assert.equal(proof.memoryBytes,536870912);assert.equal(proof.instances.length,3);assert.equal(proof.zeroPagesIncluded,true);assert.equal(proof.hostSchema.length,19);
    assert.deepEqual(b.clock.snapshotReaders(),a.clock.snapshotReaders());assert.equal(b.clock.batchTicks(),49);
  });
  const chunks=F.readSnapshot(file),host=chunks.find(x=>x.id==='clock'),z=host.data.indexOf(0),wire=F.decodeHost(host.data.subarray(z+1));
  const baseClock=codec.decode(wire.json,wire.blobs),memoryData=chunks.find(x=>x.tag==='MEMM').data;
  const base={source,meta:initial.meta,data:memoryData,globals:initial.globals,clock:baseClock,bodies:Q.bodies(source)};
  for(const [name,edit] of [
    ['readers missing',v=>v.clock.readers.pop()],['readers malformed',v=>v.clock.readers[0]=-1],
    ['reader array hole',v=>delete v.clock.readers[0]],
    ['future reader',v=>v.clock.readers[0]=50],['tick last',v=>v.clock.tick.lastTick=50],
    ['tick paused',v=>v.clock.tick.pausedMs++],['tick batch',v=>v.clock.tick.batch++],
    ['epoch substitution',v=>v.clock.epoch={}],['startup mapping',v=>v.clock.startup.offset=1],
    ['wall clock',v=>v.meta.fingerprint.push('--real-ticks')],['batch substitution',v=>v.meta.fingerprint.push('--clock=batch')],
    ['rate mismatch',v=>v.meta.fingerprint=['--clock=service','--cpu-blocks-per-second=6000']],
    ['unflushed globals',v=>v.globals[0][2]++],['rate globals',v=>v.globals[2][4]=6000],
    ['instance order',v=>v.meta.instances.reverse()],['missing globals',v=>v.globals.pop()],
    ['source mismatch',v=>v.bodies=[]]
  ])test(name+' rejected',()=>{const v={...base,meta:structuredClone(base.meta),clock:structuredClone(baseClock),globals:structuredClone(base.globals)};edit(v);assert.throws(()=>C.read(v),/service clock/);});
  for(const [name,edit] of [
    ['active ledger',b=>b.writeInt32LE(1,16)],
    ['negative retired ledger',b=>b.writeBigInt64LE(-1n,0)],
    ['negative paused ledger',b=>b.writeBigInt64LE(-1n,8)],
    ['paused ledger mismatch',b=>b.writeBigInt64LE(24n,8)]
  ])test(name+' rejected by snapshot reader',()=>{
    const data=Buffer.from(memoryData),pages=data.readUInt32LE(0),map=data.subarray(8,8+Math.ceil(pages/8));
    let at=8+map.length;for(let page=0;page<1;page++)if(map[page>>3]&(1<<(page&7)))at+=4096;
    assert(map[0]&2);edit(data.subarray(at,at+24));assert.throws(()=>C.read({...base,data}),/service clock/);
  });
  // The actual full-memory proof covers the ledger bytes too, including the
  // active count and reserved tail; never normalize them out of comparison.
  for(const at of [4096,4104,4112,4116,536870911])test('raw memory '+at+' mismatch rejected before STEP',()=>{
    const e=E.open(options);e.admitExecutable(moduleFile,source);const bytes=new Uint8Array(b.memory.buffer);bytes[at]^=1;
    assert.throws(()=>e.prove({snap:b.snap,batch:7,memory:b.memory}),/preSTEP memory/);bytes[at]^=1;
  });
  test('reader order is canonical raw host state before STEP',()=>{
    const e=E.open(options);e.admitExecutable(moduleFile,source);const p=b.snap.registry.get('clock'),save=p.save;
    p.save=()=>{const c=codec.decode(wire.json,wire.blobs);c.readers.reverse();return codec.encode(c);};
    assert.throws(()=>e.prove({snap:b.snap,batch:7,memory:b.memory}),/canonical host/);p.save=save;
  });
  for(let i=0;i<40;i++){for(const s of [a,b]){s.clock.state.batch=7+i;s.ex[i%3].run();s.clock.advanceIdle(i%3);s.clock.getTicks();}}
  const endA=path.join(root,'a-end.wasnap'),endB=path.join(root,'b-end.wasnap');
  a.snap.requestSave(endA);b.snap.requestSave(endB);await a.snap.atLoopTop(47);await b.snap.atLoopTop(47);
  test('ordinary +40 exact MEMM/GLOB/all HOST/blob/DIGS restore continuation and ledger publication',()=>{
    const x=F.readSnapshot(endA),y=F.readSnapshot(endB);
    for(let i=0;i<x.length;i++){assert.equal(x[i].tag,y[i].tag);assert.equal(x[i].id,y[i].id);if(x[i].tag!=='META')assert(x[i].data.equals(y[i].data));}
    const end=Q.snapshot(endA,source,true);assert.equal(end.hostClock.publishedMilliseconds,a.clock.batchTicks());
    assert.notEqual(end.hostClock.publishedMilliseconds-initial.hostClock.publishedMilliseconds,40*100);
  });
  const P=require('../tools/perf-production-runner.cjs');
  const config={directory:path.join(root,'fixture'),app:'fixture',commit:'a'.repeat(40),reviewedBy:'authored service admission test',
    startBatch:7,endBatch:47,timeoutMs:1000,clock:{mode:'service',blocksPerSecond:7000},snapshotLoad:recipePin};
  const productionArgs=[...args,'--snapshot-load='+file];
  const cfg=write('configure.json',{...config,snapshotLoad:undefined});
  const invoke=(extra,decl)=>{fs.writeFileSync(cfg.path,JSON.stringify({...config,snapshotLoad:undefined,clock:decl}));return P.configure([...productionArgs.filter(a=>!a.startsWith('--snapshot-load=')),...extra,'--perf-original='+cfg.path]);};
  for(const [name,extra,decl] of [
    ['undeclared service',[],undefined],['wrong rate',[],{mode:'service',blocksPerSecond:5000}],
    ['clock substitution',['--clock=batch'],config.clock],['scaling',['--time-scale=2'],config.clock],
    ['startup',['--startup-clock=2'],config.clock],['batch ticks',['--tick-ms-per-batch=100'],config.clock],
    ['external state',['--vlan=x'],config.clock],['wall',['--real-ticks'],config.clock]
  ])test('real configure '+name+' rejected before directory creation',()=>{assert.throws(()=>invoke(extra,decl));assert(!fs.existsSync(config.directory));});
  test('real configure explicit service with unchanged earned snapshot accepted without invoking runtime',()=>{fs.writeFileSync(cfg.path,JSON.stringify(config));assert(P.configure([...productionArgs,'--perf-original='+cfg.path]));});
  console.log('PASS '+checks+' service-clock checks; CPU/FPS null; authored fixture only');
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(root,{recursive:true,force:true}));
