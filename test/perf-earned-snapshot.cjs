'use strict';
// Small authored native fixture; 512MiB includes all zero pages. No game media,
// retained run dependency, guest inputs, timing or capture campaign.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const E=require('../tools/perf-earned-snapshot.cjs'),W=require('../lib/snapshot/wasm-state.js');
const F=require('../lib/snapshot/format.js'),codec=require('../lib/snapshot/codec.js');
const {createSnapshotRegistry}=require('../lib/snapshot/registry.js');
const {compile}=require('../tools/watx.js');
const out=process.argv.find(a=>a.startsWith('--out='));assert(out,'--out=NEW-directory');
const root=path.resolve(out.slice(6));fs.mkdirSync(root);
const write=(name,value)=>{const f=path.join(root,name);fs.writeFileSync(f,JSON.stringify(value),{flag:'wx'});return E.pin(f);};
const source=Buffer.from(compile(`
 (import "host" "memory" (memory 8192 8192 shared))
 (global $a (mut i32) (i32.const 12))
 (global $b (mut i64) (i64.const 9223372036854775807))
 (global $c (mut f32) (f32.const -0))
 (global $d (mut f64) (f64.const 1.25))
 (func (export "get_present_frame_ends") (result i32) (global.get $a))
 (func (export "run") (effects) (global.set $a (i32.add (global.get $a) (i32.const 1))))
`,new Map(),{mode:'production'}).wasmBinary);
fs.writeFileSync(path.join(root,'module.wasm'),source);
const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
const moduleBytes=W.prepareModuleBytes(source),moduleObject=new WebAssembly.Module(moduleBytes);
const instances=[{kind:'main',tid:0},{kind:'coop',tid:7}];
const natives=instances.map(identity=>({...identity,exports:new WebAssembly.Instance(moduleObject,{host:{memory}}).exports}));
const registry=createSnapshotRegistry(),state={},batch=7,args=['--fixture=earned-native'];
const clock={tick:{batch:batch-1,callsInBatch:0,lastTick:30000,pausedMs:0},epoch:{batch:0,ms:0,step:5000},readers:null,startup:{active:false,offset:0}};
for(const id of ['clock','run-loop',...Array.from({length:17},(_,i)=>'authored-part-'+i)]){
  state[id]=id==='clock'?clock:{held:[],queue:[],blob:new Uint8Array([0,2,0,4])};
  registry.state(id,state[id]);
}
const parts=registry.save({batch}),hostSchema=parts.map(p=>({id:p.id,version:p.version}));
const meta={format:1,batch,moduleSha:E.pin(path.join(root,'module.wasm')).sha256,gexport:1,schema:registry.schemaHash(),parts:registry.ids(),instances,
  fingerprint:require('../lib/snapshot/session.js').runFingerprint(args)};
new Uint8Array(memory.buffer)[4097]=42;
const chunks=[{tag:'META',data:Buffer.from(JSON.stringify(meta))},{tag:'MEMM',data:W.saveMemory(memory).data,compress:true},
  {tag:'GLOB',data:Buffer.from(JSON.stringify(W.saveGlobals(natives.map(n=>n.exports),W.mutableGlobals(source))))},
  ...parts.map(p=>({tag:'HOST',id:p.id,data:Buffer.concat([Buffer.from(JSON.stringify({v:p.version})+'\0'),F.encodeHost(p.json,p.blobs)])})),
  {tag:'DIGS',data:Buffer.from(JSON.stringify(registry.digests({batch})))}];
const snapshotFile=path.join(root,'earned.wasnap');F.writeSnapshot(snapshotFile,chunks);
const runtime=E.runtimeManifest();
for(const helper of ['test/main-timing-waits.js','test/input-consumption-trace.js','test/cli-wave-callback-owner.js','test/runner-experiments.js','test/runner-experiment-report.js','tools/region-layout-hash.js'])assert(runtime.files.some(p=>p.path===path.resolve(helper)),'runtime helper pin '+helper);
const runtimePin=write('runtime.json',runtime),recipe={schemaVersion:1,kind:'earned-snapshot-load-recipe',snapshot:E.pin(snapshotFile),module:E.pin(path.join(root,'module.wasm')),executable:E.pin(path.join(root,'module.wasm')),runtime:runtimePin,hostSchema};
const recipePin=write('recipe.json',recipe),options={recipePin,source,args,startBatch:batch};
const snap={loadedMeta:()=>meta,natives,registry};
const prove=(o=options)=>{const a=E.open(o);a.admitExecutable(path.join(root,'module.wasm'),source);return a.prove({snap,batch,memory});};
let checks=0;
function test(name,fn){fn();checks++;console.log('PASS '+name);}
test('positive actual native full512 every instance/global/19 part preSTEP proof',()=>{
  const proof=prove();assert.equal(proof.memoryBytes,536870912);assert.equal(proof.zeroPagesIncluded,true);
  assert.equal(proof.instances.length,2);assert.equal(proof.globalsPerInstance,W.mutableGlobals(source).length);assert.equal(proof.hostSchema.length,19);
  write('proof.json',proof);
});
test('wrong module bytes rejected at admission',()=>assert.throws(()=>E.open({...options,source:Buffer.concat([source,Buffer.from([0])])}),/exact module/));
test('proof requires actual loaded executable admission',()=>assert.throws(()=>E.open(options).prove({snap,batch,memory}),/loaded executable must be admitted/));
test('different actual executable bytes rejected before STEP',()=>assert.throws(()=>E.open(options).admitExecutable(path.join(root,'module.wasm'),Buffer.from('different')),/loaded executable differs/));
function modified(name,change){const r=structuredClone(recipe);change(r);return {...options,recipePin:write(name+'.json',r)};}
test('wrong snapshot pin rejected before restore',()=>assert.throws(()=>E.open(modified('bad-snapshot',r=>r.snapshot.sha256='0'.repeat(64))),/pin drift/));
test('wrong host schema pin rejected before restore',()=>assert.throws(()=>E.open(modified('bad-host',r=>r.hostSchema[3].version++)),/host recipe/));
test('wrong runtime source pin rejected before restore',()=>{
  const m=structuredClone(runtime);m.files.find(p=>p.path===path.resolve('test/main-timing-waits.js')).sha256='0'.repeat(64);
  assert.throws(()=>E.open(modified('bad-runtime',r=>r.runtime=write('wrong-runtime.json',m))),/pin drift/);
});
test('wrong Node pin rejected before restore',()=>{
  const m=structuredClone(runtime);m.node.version='v0.0.0';
  assert.throws(()=>E.open(modified('bad-node',r=>r.runtime=write('wrong-node.json',m))),/exact Node/);
});
test('wrong Node options rejected before restore',()=>{
  const m=structuredClone(runtime);m.node.execArgv=['--jitless'];
  assert.throws(()=>E.open(modified('bad-node-options',r=>r.runtime=write('wrong-node-options.json',m))),/Node runtime options/);
});
test('wrong region-map recipe rejected before restore',()=>{
  const m=structuredClone(runtime);m.regionMap=E.pin(path.join(root,'module.wasm'));
  assert.throws(()=>E.open(modified('bad-region-map',r=>r.runtime=write('wrong-region-map.json',m))),/region-map recipe/);
});
test('wrong absolute batch rejected before restore',()=>assert.throws(()=>E.open({...options,startBatch:batch+1}),/absolute startBatch/));
test('wrong host execution recipe rejected before restore',()=>assert.throws(()=>E.open({...options,args:['--fixture=changed']}),/fingerprint/));
test('last zero byte mismatch rejected before STEP',()=>{
  const b=new Uint8Array(memory.buffer);b[b.length-1]=1;assert.throws(()=>prove(),/preSTEP memory/);b[b.length-1]=0;
});
test('nonzero saved page mismatch rejected before STEP',()=>{
  const b=new Uint8Array(memory.buffer);b[4097]=43;assert.throws(()=>prove(),/preSTEP memory/);b[4097]=42;
});
test('host save side effect on a zero page is caught before STEP',()=>{
  const p=registry.get('run-loop'),save=p.save,b=new Uint8Array(memory.buffer);
  p.save=()=>{const result=save();b[b.length-1]=1;return result;};
  assert.throws(()=>prove(),/preSTEP memory/);p.save=save;b[b.length-1]=0;
});
test('host digest side effect on a saved global is caught before STEP',()=>{
  const p=registry.get('run-loop'),digest=p.digest,g=natives[1].exports['__wrg'+W.mutableGlobals(source)[0].index],v=g.value;
  p.digest=()=>{g.value=typeof v==='bigint'?v+1n:v+1;return digest();};
  assert.throws(()=>prove(),/preSTEP global/);p.digest=digest;g.value=v;
});
for(let i=0;i<natives.length;i++)for(const g of W.mutableGlobals(source))test('instance '+i+' global '+g.index+' mismatch rejected before STEP',()=>{
  const obj=natives[i].exports['__wrg'+g.index],v=obj.value;obj.value=typeof v==='bigint'?v-1n:v+1;
  assert.throws(()=>prove(),/preSTEP global/);obj.value=v;
});
test('extra instance rejected before STEP',()=>{
  snap.natives=natives.concat(natives[1]);assert.throws(()=>prove(),/instance identity/);snap.natives=natives;
});
for(const id of registry.ids())test(id+' canonical mismatch rejected even with unchanged digest seam',()=>{
  const p=registry.get(id),save=p.save;p.save=()=>codec.encode({different:true});
  assert.throws(()=>prove(),/preSTEP canonical host/);p.save=save;
});
test('JSON proof cannot mint live original authority',()=>assert.throws(()=>require('../tools/perf-original-observer.cjs').authenticate(JSON.parse(fs.readFileSync(path.join(root,'proof.json')))),/live original/));
write('checks.json',{checks,actualNative:true,memoryBytes:536870912,instances:2,globalsPerInstance:W.mutableGlobals(source).length,hostParts:19,originalGame:false,cpu:null,fps:null});
console.log('PASS '+checks+' earned snapshot checks');
