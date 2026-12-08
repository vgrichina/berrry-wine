'use strict';
// Actual generic original observer + actual D3DIM acceptance/compositor.
// Authored Wasm/frames only: duration is schema test data, never game/CPU credit.
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const O=require('../tools/perf-original-observer.cjs'),D=require('../tools/perf-original-d3dim-adapter.cjs');
const {compile}=require('../tools/watx.js'),W=require('../lib/snapshot/wasm-state.js'),F=require('../lib/snapshot/format.js'),codec=require('../lib/snapshot/codec.js');
const {Win98Renderer}=require('../lib/renderer.js'),{createCanvas}=require('../lib/raster-canvas.js'),{createHostImports}=require('../lib/host-imports.js');
const {createSnapshotRegistry}=require('../lib/snapshot/registry.js'),{registerHostParts}=require('../lib/snapshot/host-parts.js'),{makeProducer}=require('./gpu-stream-fixture.js');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex'),root=fs.mkdtempSync(path.join(os.tmpdir(),'perf-d3dim-integration-'));
const pages=Math.ceil((require('../lib/region-map.generated.js').BASE.DX_OBJECTS+16384*32)/65536);
const source=Buffer.from(compile(`(import "host" "memory" (memory ${pages} ${pages} shared))
 (global $tick (mut i32) (i32.const 5000)) (global $present (mut i32) (i32.const 0))
 (func (export "get_tick_count") (result i32) (global.get $tick))
 (func (export "get_present_frame_ends") (result i32) (global.get $present))
 (func (export "d3dim_gps_window_present") (param i32 i32) (result i32) (i32.const 101))
 (func (export "get_d3dim_cpu_present_seq") (result i32) (i32.const 0))
 (func (export "run") (global.set $tick (i32.add (global.get $tick) (i32.const 5000))))`,new Map(),{mode:'production'}).wasmBinary);
let checks=0;
function execute(forged=false){
 const dir=path.join(root,forged?'forged':'valid');fs.mkdirSync(dir);const input=dir+'/input.json';fs.writeFileSync(input,'[]');
 const memory=new WebAssembly.Memory({initial:pages,maximum:pages,shared:true}),renderer=new Win98Renderer(createCanvas(8,8));
 const ctx={getMemory:()=>memory.buffer,renderer,sharedGdi:{},d3dimBackend:'null',d3dimCreateCanvas:createCanvas,exports:{}};
 const base=createHostImports(ctx),registry=createSnapshotRegistry();registerHostParts({registry,ctx,...base,renderer});
 const clock={tick:{batch:1,callsInBatch:0,lastTick:5000,pausedMs:0},epoch:{batch:0,ms:0,step:5000},readers:null,startup:{active:false,offset:0}};
 registry.state('clock',clock);registry.state('run-loop',{scheduledInputs:[],heldKeys:[]});
 const bridge=O.create({sourceBytes:source,memory,input,registry,startBatch:2,endBatch:4,serializedWriters:true,blockCrossings:true,
  sourceFiles:['host.js','test/run.js','lib/snapshot/session.js'].map(f=>path.resolve(__dirname,'..',f)),display:{kind:'d3dim',renderer,ctx,...base}});
 const instance=bridge.instantiate({host:{memory}});ctx.exports=instance.exports;renderer.wasm=instance;renderer.wasmMemory=memory;
 renderer.windows[7]={hwnd:7,x:0,y:0,w:8,h:8,visible:true,isChild:false,style:0,zOrder:7,wasm:instance,wasmMemory:memory};
 const producer=makeProducer({buffer:memory.buffer,api:2});producer.store('api',2);base.host.gpu_stream_kick(producer.header,1);
 const gpu=ctx.getD3dimBridge();a(gpu);
 const snapshots=[],boundaries=[];
 try{
  for(let batch=2;batch<=4;batch++){
   let snapshot,boundary;
   if(batch===2||batch===4){clock.tick.batch=batch-1;clock.tick.lastTick=(batch-1)*5000;
    const parts=registry.ids().map(id=>({id,version:registry.get(id).version}));
    const chunks=[{tag:'META',data:Buffer.from(JSON.stringify({format:1,batch,moduleSha:hash(source),gexport:1,schema:codec.digest(parts.map(p=>[p.id,p.version])),parts:parts.map(p=>p.id),instances:[{kind:'main',tid:0}],fingerprint:['AUTHORED D3DIM ONLY']}))},
     {tag:'MEMM',data:W.saveMemory(memory).data},{tag:'GLOB',data:Buffer.from(JSON.stringify(W.saveGlobals([instance.exports],W.mutableGlobals(source))))}];
    for(const p of parts){const enc=registry.get(p.id).save();chunks.push({tag:'HOST',id:p.id,data:Buffer.concat([Buffer.from(JSON.stringify({v:p.version})+'\0'),F.encodeHost(enc.json,enc.blobs)])});}
    snapshot=dir+'/'+batch+'.wasnap';F.writeSnapshot(snapshot,chunks);snapshots.push(snapshot);
    boundary={batch,guestMilliseconds:(batch-1)*5000,presentation:{guestMs:(batch-1)*5000,logical:null,rows:{main:{frameEnds:0}}}};
    if(forged&&batch===2)boundary.presentation.d3dim={presentations:1};
   }
   bridge.boundary({batch,snapshot,boundary});if(batch===4)break;
   instance.exports.run();if(batch===2){
    const pixels=new Uint8Array(256);for(let n=0;n<256;n+=4)pixels.set([11,77,122,255],n);
    gpu.presenter.present({hwnd:7,rt:7,stamp:0,presentSeq:101,width:8,height:8,pixels});renderer.repaint();
   }
  }
  const observation=bridge.finish();O.authenticate(observation);D.authenticate(observation.producer.d3dim);
  a.equal(observation.producer.d3dim.report.presentations,1);a.equal(observation.producer.directDraw,undefined);a.equal(observation.producer.gdi,undefined);checks++;
  a.equal(D.validateChain(observation.producer.d3dim,observation.producer.boundaries,snapshots).presentations,1);checks++;
  a.throws(()=>O.authenticate(structuredClone(observation)),/live original/);checks++;
  bridge.release();return observation;
 }finally{ctx.stopAudio();gpu.close();}
}
try{
 execute();a.throws(()=>execute(true),/caller-supplied D3DIM/);checks++;
 const config={app:'fixture',directory:root+'/fixture',commit:'a'.repeat(40),reviewedBy:'AUTHORED TEST ONLY',startBatch:2,endBatch:4,presentation:'d3dim',timeoutMs:1000};
 const file=root+'/config.json';fs.writeFileSync(file,JSON.stringify(config));
 const api=require('../tools/perf-production-runner.cjs').configure(['--perf-original='+file,'--no-build','--wasm=AUTHORED','--clock=batch','--live-present','--max-batches=5','--max-seconds=1']);
 a(api);a.throws(()=>api.attach({memory:new WebAssembly.Memory({initial:1})}),/full512/);checks++;
 a.throws(()=>require('../tools/perf-compressed-measurement.cjs').prepare({kind:'compressed-d3dim-endpoint-request'},{}),/live original/);checks++;
 console.log(JSON.stringify({checks,actualOriginalObserver:true,actualD3DIMPublication:true,cpu:null,fps:null}));
}finally{fs.rmSync(root,{recursive:true,force:true});}
