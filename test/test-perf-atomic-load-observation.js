'use strict';
// Small actual Host/GDI/registry integration. Full memory/global/crossing and
// independent recorder coverage comparisons, not a game performance sample.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const O=require('../tools/perf-original-observer.cjs'),B=require('../tools/perf-full-state-blocks.cjs');
const R=require('../tools/perf-readonly-endpoint.cjs'),C=require('../tools/perf-compressed-endpoint-consumer.cjs');
const W=require('../lib/snapshot/wasm-state.js'),F=require('../lib/snapshot/format.js'),codec=require('../lib/snapshot/codec.js');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'atomic-load-observation-'));
const readonlyRecorder=process.argv.includes('--readonly-recorder');
let checks=0;
const scanCounts=[];
function run(eager,kind,record=false){
 const root=path.join(dir,`${eager}-${kind}-${record}`);fs.mkdirSync(root);
 const memory=new WebAssembly.Memory({initial:2,maximum:2,shared:true}),bytes=new Uint8Array(memory.buffer);
 const renderer=new (require('../lib/renderer.js').Win98Renderer)(require('../lib/raster-canvas.js').createCanvas(8,8));
 const ctx={getMemory:()=>memory.buffer,renderer,resourceJson:{menus:{},dialogs:{},strings:{},bitmaps:{}}};
 const base=require('../lib/host-imports.js').createHostImports(ctx);
 const registry=require('../lib/snapshot/registry.js').createSnapshotRegistry();registry.state('clock',{});
 require('../lib/snapshot/host-parts.js').registerHostParts({registry,ctx,...base,renderer});
 const parts=registry.ids().map(id=>({id,version:registry.get(id).version}));
 const source=Buffer.from(require('../tools/watx.js').compile(`
  (import "host" "memory" (memory 2 2 shared))
  (import "host" "input" (func $input)) (import "host" "callback" (func $callback))
  (global $hint (mut i32) (i32.const 0))
  (export "fixture_hint" (global $hint))
  (global $fp (mut f64) (f64.const -0)) (global $wide (mut i64) (i64.const -1))
  (global $frame (mut i32) (i32.const 0))
  (func (export "get_present_frame_ends") (result i32) (global.get $frame))
  (func (export "wnd_lookup_slot") (param $s i32) (result i32)
    (if (result i32) (local.get $s) (then (i32.const -1)) (else (i32.const 7))))
  (func (export "wnd_lookup_live") (param i32) (result i32) (i32.const 1))
  (func (export "wnd_lookup_generation") (param i32) (result i64) (i64.const 1))
  (func (export "wnd_lookup_class") (param i32) (result i32) (i32.const 128))
  (func (export "wnd_lookup_title") (param i32) (result i32) (i32.const 0))
  (func (export "wnd_get_parent") (param i32) (result i32) (i32.const 0))
  (func (export "wnd_get_style_export") (param i32) (result i32) (i32.const 268435456))
  (func $read (param $h i32) (result i32)
    (global.set $hint (i32.add (global.get $hint) (i32.const 1)))
    ${kind==='writer'?'(i32.atomic.store8 (i32.const 65535) (i32.const 19))':''}
    ${kind==='reentrant'?'(call $callback)':''}
    (i32.atomic.load8_u (i32.const ${kind==='trap'?131072:131071})))
  (export "wnd_window_screen_x" (func $read)) (export "wnd_window_screen_y" (func $read))
  (export "wnd_screen_w" (func $read)) (export "wnd_screen_h" (func $read))
  (func (export "class_long_get") (param $h i32) (param i32) (result i32) (call $read (local.get $h)))
  (func (export "run") (effects) (call $input))
 `,new Map(),{mode:'production'}).wasmBinary);
 const wasm=W.prepareModuleBytes(source),input=root+'/input.json';fs.writeFileSync(input,'[]');
 const create=R.create,block=B.createNode;let reader;
 if(eager)R.create=wa=>{const p=create(wa);return {...p,eligible:()=>false};};
 B.createNode=(...args)=>(reader=block(...args));
 let bridge;
 try{bridge=O.create({sourceBytes:source,memory,input,registry,startBatch:2,endBatch:3,
   serializedWriters:true,blockCrossings:true,display:{renderer,ctx,...base},
   sourceFiles:['host.js','test/run.js','lib/snapshot/session.js'].map(f=>path.resolve(__dirname,'..',f))});
 }finally{R.create=create;}
 const rec=record?require('../tools/wasm-replay/record.js').create({file:root+'/window.warp.gz',wasmBytes:wasm,memory,
   maxPages:2,from:2,to:3,sync:'all',scanThreads:0,compression:'gzip',outputBudget:1048576,segmentBytes:1024,guest:null,
   ...(readonlyRecorder?{completeEffects:true,completeEffectsObservers:'crossings',completeEffectsSerializedWriters:true}:{})}):null;
 const rows=[];let nested=0;
 // Both fixture modules come from the locally authored exact `wasm` above.
 // Explicitly instantiate the recorder's compile, as the cooperative CLI does.
 // Never install a wrapper which substitutes arbitrary foreign Modules.
 const recordedModule=readonlyRecorder&&rec?rec.compileModule():null;
 const instantiate=rec?{instantiate:(m,h)=>rec.instantiate(recordedModule||m,h)}:{};
 for(let i=0;i<2;i++)rows.push(bridge.instantiate({host:{memory,input(){
   // Unknown Host writes must be seen at the nested getter, including a write
   // reverted before the outer API returns. The real Host invokes four nested
   // getters and writes the actual public RECT through its ordinary adapter.
   bytes[131071]=kind==='quiet'?0:71;
   if(kind==='metadata'){
     const desktop=require('../lib/process-desktop.js').ProcessDesktop;
     const published=desktop.prototype.rows.call({contexts:[{ctx}],read:desktop.prototype.read});
     assert.equal(published.length,1);assert.equal(published[0].hwnd,7);
   }
   base.host.get_window_rect(7,128);
   if(kind==='coercion')rows[1].exports.wnd_screen_w({valueOf(){bytes[65534]=23;return 7;}});
   bytes[131071]=0;bytes.fill(0,128,144);
  },callback(){nested++;bytes[65533]=29;rows[0].exports.get_present_frame_ends();bytes[65533]=0;}}},instantiate));
 ctx.exports=rows[0].exports;renderer.wasm=rows[0];renderer.wasmMemory=memory;
 renderer.windows[7]={hwnd:7,isChild:true,parentHwnd:0,x:0,y:0,w:8,h:8,zOrder:1,wasm:rows[1],wasmMemory:memory};
 let before,after,measuredNested;
 try{for(const batch of [2,3]){
   const clock={tick:{batch:batch-1,callsInBatch:0,lastTick:(batch-1)*10000,pausedMs:0},epoch:{batch:0,ms:0,step:10000},readers:null,startup:{active:false,offset:0}};
   const chunks=[{tag:'META',data:Buffer.from(JSON.stringify({format:1,batch,moduleSha:sha(source),gexport:1,schema:codec.digest(parts.map(p=>[p.id,p.version])),parts:parts.map(p=>p.id),instances:[{kind:'main',tid:0},{kind:'coop',tid:7}],fingerprint:['atomic actual Host fixture']}))},
    {tag:'MEMM',data:W.saveMemory(memory).data},{tag:'GLOB',data:Buffer.from(JSON.stringify(W.saveGlobals(rows.map(r=>r.exports),W.mutableGlobals(source))))}];
   for(const p of parts){const enc=p.id==='clock'?codec.encode(clock):registry.get(p.id).save();chunks.push({tag:'HOST',id:p.id,data:Buffer.concat([Buffer.from(JSON.stringify({v:p.version})+'\0'),F.encodeHost(enc.json,enc.blobs)])});}
   const snapshot=root+'/'+batch+'.wasnap';F.writeSnapshot(snapshot,chunks);
   bridge.boundary({batch,snapshot,boundary:{batch,guestMilliseconds:(batch-1)*10000,presentation:{guestMs:(batch-1)*10000,logical:null,rows:{main:{frameEnds:0},T7:{frameEnds:0}}}}});rec?.mark(1,batch);
   if(batch===2){before=reader.statistics();rows[0].exports.run();after=reader.statistics();measuredNested=nested;
     // Raw aliases between separate calls never acquire a readonly capability.
     bytes[65532]=37;rows[1].exports.wnd_screen_h(7);bytes[65532]=0;}
  }
  const proof=bridge.finish();bridge.release();rec?.finish();
  if(rec){const parsed=C.audit(root+'/window.warp.gz',wasm,1024);assert.deepEqual(parsed.inputCoverage,proof.inputCoverage);assert.equal(proof.crossings.events,2*(parsed.counts.xcalls+parsed.counts.icalls));}
  const hintIndex=require('../tools/wasm-replay/wasm-sigs.js').parse(wasm).exports.find(e=>e.name==='fixture_hint').index;
  return {proof:Object.fromEntries(['endpoints','crossings','inputCoverage'].map(k=>[k,proof[k]])),scans:after.scans-before.scans,nested:measuredNested,hintIndex,
   imports:proof.producer.imports,exports:proof.producer.exports,readonlyAbsorbs:rec?.report().readonlyAbsorbs||0};
 }finally{B.createNode=block;}
}
try{
 // Keep the strict binary grammar controls in the discovered UNIT route too.
 const child=require('node:child_process').spawnSync(process.execPath,[path.join(__dirname,'test-wasm-export-memory-effects.cjs')],
  {encoding:'utf8',timeout:15000,maxBuffer:1048576});
 assert.equal(child.status,0,child.stdout+'\n'+child.stderr);checks++;
 // The baseline explicitly refuses reuse. Same executed module, actual Host,
 // renderer, registered serializers and every proof event in both arms.
 for(const kind of ['pure','metadata','writer','reentrant','coercion']){
  const a=run(true,kind),b=run(false,kind,true);assert.deepEqual(a.proof,b.proof);checks++;
  assert.equal(a.imports,b.imports);assert.equal(a.exports,b.exports);
  if(kind==='pure'||kind==='metadata'||kind==='coercion')assert(b.scans<a.scans);
  else if(kind==='reentrant')assert.equal(a.scans-b.scans,b.nested,'only the nested pure counter saves a return scan');
  else assert.equal(b.scans,a.scans,'unknown/reentrant/trapping writer keeps full scans');checks++;
  if(kind==='reentrant')assert(b.nested>0);
  scanCounts.push({kind,eager:a.scans,proved:b.scans,imports:b.imports,exports:b.exports,readonlyAbsorbs:b.readonlyAbsorbs});
 }
 // A proved atomic LOAD may still trap. The consumer must perform the full
 // after scan on throw, including all globals changed before the exception.
 const trapBytes=W.prepareModuleBytes(Buffer.from(require('../tools/watx.js').compile(`
  (import "host" "memory" (memory 2 2 shared))
  (global $n (mut i32) (i32.const 0))
  (export "fixture_hint" (global $n))
  (func (export "run") (effects)
    (global.set $n (i32.const 73))
    (drop (i32.atomic.load (i32.const 131072))))
 `,new Map(),{mode:'production'}).wasmBinary));
 let trapReader;
 const sigs=require('../tools/wasm-replay/wasm-sigs.js').parse(trapBytes);
 const observer=C.observer(WebAssembly,sigs,sha,require('../tools/wasm-replay/log-format.js').valueWords,[2,3],
  m=>(trapReader=B.createNode(m)),R.create(WebAssembly));
 const trapMemory=new observer.webAssembly.Memory({initial:2,maximum:2,shared:true});
 const trapModule=observer.webAssembly.Module(trapBytes);
 const trapped=new observer.webAssembly.Instance(trapModule,{host:{memory:trapMemory}});
 assert.throws(()=>trapped.exports.run(),WebAssembly.RuntimeError);
 assert.equal(trapReader.statistics().scans,2,'trap cannot reuse its before state');
 assert.equal(trapped.exports.fixture_hint.value,73);assert.equal(observer.finish().crossings.events,2);checks++;
 const transient=run(false,'pure'),quiet=run(false,'quiet');
 assert.deepEqual(transient.proof.endpoints,quiet.proof.endpoints);
 assert.notEqual(transient.proof.crossings.sha256,quiet.proof.crossings.sha256);checks++;
 assert.equal(transient.proof.endpoints[1].rows[1].globals.find(g=>g.index===transient.hintIndex).words[0],5,'all hint-global writes remain observable');checks++;
 const tiers=require('../tools/test-tiers.js');
 assert(tiers.discoverTests().includes('test/test-perf-atomic-load-observation.js'));
 assert.equal(tiers.classifyTest('test-perf-atomic-load-observation.js'),'unit');checks++;
 console.log(JSON.stringify({checks,actualHost:true,actualGdiAdapter:true,independentRecorderCoverage:true,scanCounts,cpu:null}));
}finally{fs.rmSync(dir,{recursive:true,force:true});}
