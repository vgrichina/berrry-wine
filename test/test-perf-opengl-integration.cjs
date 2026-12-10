'use strict';
// Actual generic original observer + actual OpenGL acceptance/compositor. Native API exports below are authored
// allocation/readback plumbing only; the focused adapter test uses production
// WAT rasterization. No fixture here qualifies original game work.
// Authored Wasm/frames only: duration is schema test data, never game/CPU credit.
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const O=require('../tools/perf-original-observer.cjs'),D=require('../tools/perf-original-opengl-adapter.cjs');
const {compile}=require('../tools/watx.js'),W=require('../lib/snapshot/wasm-state.js'),F=require('../lib/snapshot/format.js'),codec=require('../lib/snapshot/codec.js');
const {Win98Renderer}=require('../lib/renderer.js'),{createCanvas}=require('../lib/raster-canvas.js'),{createHostImports}=require('../lib/host-imports.js');
const {createSnapshotRegistry}=require('../lib/snapshot/registry.js'),{registerHostParts}=require('../lib/snapshot/host-parts.js'),{makeProducer}=require('./gpu-stream-fixture.js');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex'),root=fs.mkdtempSync(path.join(os.tmpdir(),'perf-opengl-integration-'));
const pages=Math.ceil((require('../lib/region-map.generated.js').BASE.DX_OBJECTS+16384*32)/65536);
const source=Buffer.from(compile(`(import "host" "memory" (memory ${pages} ${pages} shared))
 (global $alloc (mut i32) (i32.const 1048576))
 (func (export "guest_alloc") (param $n i32) (result i32) (local $p i32) (local.set $p (global.get $alloc)) (global.set $alloc (i32.add (local.get $p) (local.get $n))) (local.get $p))
 (func (export "guest_free") (result i32) (i32.const 1))
 (func (export "guest_map_alloc") (param $n i32) (result i32) (local $p i32) (local.set $p (global.get $alloc)) (global.set $alloc (i32.add (local.get $p) (local.get $n))) (local.get $p))
 (func (export "guest_map_free") (result i32) (i32.const 1))
 (func (export "guest_to_wasm") (param $p i32) (result i32) (local.get $p))
 (func (export "d3d_shader_ir_compile") (result i32) (i32.const 1))
 (func (export "d3d_shader_ir_free") (result i32) (i32.const 1))
 (func (export "d3d_shader_vm_compile") (result i32) (i32.const 1))
 (func (export "d3d_shader_vm_free") (result i32) (i32.const 1))
 (func (export "d3d_fixed_compile") (result i32) (i32.const 1))
 (func (export "d3d_fixed_compile_vertex") (result i32) (i32.const 1))
 (func (export "d3d_fixed_compile_pixel") (result i32) (i32.const 1))
 (func (export "d3d_fixed_free") (result i32) (i32.const 1))
 (func (export "d3d_fixed_cache_create") (result i32) (i32.const 1))
 (func (export "d3d_fixed_cache_free") (result i32) (i32.const 1))
 (func (export "d3d_fixed_compile_cached") (result i32) (i32.const 1))
 (func (export "d3d_fixed_light_cached") (result i32) (i32.const 1))
 (func (export "d3d_software_bind_scissor") (result i32) (i32.const 1))
 (func (export "d3d_render_arena_alloc") (result i32) (i32.const 1))
 (func (export "d3d_render_arena_free") (result i32) (i32.const 1))
 (func (export "d3d_render_arena_scope_begin") (result i32) (i32.const 1))
 (func (export "d3d_render_arena_scope_end") (result i32) (i32.const 1))
 (func (export "d3d_render_arena_stat") (result i32) (i32.const 1))
 (func (export "d3d_software_samples") (result i32) (i32.const 1))
 (func (export "d3d_software_allocation_bound") (result i32) (i32.const 1))
 (func (export "d3d_software_retained_bound") (result i32) (i32.const 1))
 (func (export "d3d_software_bind_texture_mips") (result i32) (i32.const 1))
 (func (export "d3d_software_bind_depth_format") (result i32) (i32.const 1))
 (func (export "d3d_software_quantize_depth") (result i32) (i32.const 1))
 (func (export "d3d_software_bind_stencil") (result i32) (i32.const 1))
 (func (export "d3d_software_clear_stencil") (result i32) (i32.const 1))
 (func (export "d3d_software_bind_fill") (result i32) (i32.const 1))
 (func (export "d3d_software_bind_points") (result i32) (i32.const 1))
 (func (export "d3d_software_create") (result i32) (i32.const 1))
 (func (export "d3d_software_step") (result i32) (i32.const 1))
 (func (export "d3d_software_free") (result i32) (i32.const 1))
 (func (export "d3d_software_cancel") (result i32) (i32.const 1))
 (func (export "d3d_software_clear") (param i32 i32 i32 i32 i32 i32 i32 f64 i32) (result i32) (i32.const 0))
 (func (export "d3d_software_bind_texture") (result i32) (i32.const 1))
 (func (export "d3d_software_bind_projection") (result i32) (i32.const 1))
 (func (export "d3d_software_bind_bump") (result i32) (i32.const 1))
 (func (export "d3d_software_bind_blend") (result i32) (i32.const 1))
 (func (export "d3d_software_bind_alpha") (result i32) (i32.const 1))
 (global $tick (mut i32) (i32.const 5000)) (global $present (mut i32) (i32.const 0))
 (func (export "get_tick_count") (result i32) (global.get $tick))
 (func (export "get_present_frame_ends") (result i32) (global.get $present))
 (func (export "opengl_gps_window_present") (param i32 i32) (result i32) (i32.const 101))
 (func (export "get_opengl_cpu_present_seq") (result i32) (i32.const 0))
 (func (export "run") (global.set $tick (i32.add (global.get $tick) (i32.const 5000))))`,new Map(),{mode:'production'}).wasmBinary);
let checks=0;
function execute(forged=false){
 const dir=path.join(root,forged?'forged':'valid');fs.mkdirSync(dir);const input=dir+'/input.json';fs.writeFileSync(input,'[]');
 const memory=new WebAssembly.Memory({initial:pages,maximum:pages,shared:true}),renderer=new Win98Renderer(createCanvas(8,8));
 const ctx={getMemory:()=>memory.buffer,renderer,sharedGdi:{},glGpsBackend:'software',createCanvas,exports:{}};
 const base=createHostImports(ctx),registry=createSnapshotRegistry();registerHostParts({registry,ctx,...base,renderer});
 const clock={tick:{batch:1,callsInBatch:0,lastTick:5000,pausedMs:0},epoch:{batch:0,ms:0,step:5000},readers:null,startup:{active:false,offset:0}};
 registry.state('clock',clock);registry.state('run-loop',{scheduledInputs:[],heldKeys:[]});
 const bridge=O.create({sourceBytes:source,memory,input,registry,startBatch:2,endBatch:4,serializedWriters:true,blockCrossings:true,
  sourceFiles:['host.js','test/run.js','lib/snapshot/session.js'].map(f=>path.resolve(__dirname,'..',f)),display:{kind:'opengl',renderer,ctx,...base}});
 const instance=bridge.instantiate({host:{memory}});ctx.exports=instance.exports;renderer.wasm=instance;renderer.wasmMemory=memory;
 renderer.windows[7]={hwnd:7,x:0,y:0,w:8,h:8,visible:true,isChild:false,style:0,zOrder:7,wasm:instance,wasmMemory:memory};
 const producer=makeProducer({buffer:memory.buffer});producer.store('api',3);producer.emit('CREATE',{id:7,kind:require('../lib/gpu-stream.js').KIND.RT,fmt:require('../lib/gpu-stream.js').FMT.A8B8G8R8,levels:1,width:8,height:8});base.host.gpu_stream_kick(producer.header,1);
 const gpu=ctx.getGlGpsBridge();a(gpu);
 const snapshots=[],boundaries=[];
 try{
  for(let batch=2;batch<=4;batch++){
   let snapshot,boundary;
   if(batch===2||batch===4){clock.tick.batch=batch-1;clock.tick.lastTick=(batch-1)*5000;
    const parts=registry.ids().map(id=>({id,version:registry.get(id).version}));
    const chunks=[{tag:'META',data:Buffer.from(JSON.stringify({format:1,batch,moduleSha:hash(source),gexport:1,schema:codec.digest(parts.map(p=>[p.id,p.version])),parts:parts.map(p=>p.id),instances:[{kind:'main',tid:0}],fingerprint:['AUTHORED OpenGL ONLY']}))},
     {tag:'MEMM',data:W.saveMemory(memory).data},{tag:'GLOB',data:Buffer.from(JSON.stringify(W.saveGlobals([instance.exports],W.mutableGlobals(source))))}];
    for(const p of parts){const enc=registry.get(p.id).save();chunks.push({tag:'HOST',id:p.id,data:Buffer.concat([Buffer.from(JSON.stringify({v:p.version})+'\0'),F.encodeHost(enc.json,enc.blobs)])});}
    snapshot=dir+'/'+batch+'.wasnap';F.writeSnapshot(snapshot,chunks);snapshots.push(snapshot);
    boundary={batch,guestMilliseconds:(batch-1)*5000,presentation:{guestMs:(batch-1)*5000,logical:null,rows:{main:{frameEnds:0}}}};
    if(forged&&batch===2)boundary.presentation.opengl={presentations:1};
   }
   bridge.boundary({batch,snapshot,boundary});if(batch===4)break;
   instance.exports.run();if(batch===2){
    const pixels=new Uint8Array(256);for(let n=0;n<256;n+=4)pixels.set([11,77,122,255],n);
    producer.emit('PRESENT',{surface:7,rt:7,stamp:1,w:8,h:8});base.host.gpu_stream_kick(producer.header,1);renderer.repaint();
   }
  }
  const observation=bridge.finish();O.authenticate(observation);D.authenticate(observation.producer.opengl);
  a.equal(observation.producer.opengl.report.presentations,1);a.equal(observation.producer.directDraw,undefined);a.equal(observation.producer.gdi,undefined);checks++;
  a.equal(D.validateChain(observation.producer.opengl,observation.producer.boundaries,snapshots).presentations,1);checks++;
  a.throws(()=>O.authenticate(structuredClone(observation)),/live original/);checks++;
  bridge.release();return observation;
 }finally{ctx.stopAudio();
  // A deliberately failed observer forbids more native crossings. This
  // authored allocation-only fixture has no external GPU/process resources;
  // drop its memory rather than masking the intended rejection with a free.
  if(bridge.state!=='failed')gpu.close();
 }
}
try{
 execute();a.throws(()=>execute(true),/caller-supplied OpenGL/);checks++;
 const config={app:'fixture',directory:root+'/fixture',commit:'a'.repeat(40),reviewedBy:'AUTHORED TEST ONLY',startBatch:2,endBatch:4,presentation:'opengl',timeoutMs:1000};
 const file=root+'/config.json';fs.writeFileSync(file,JSON.stringify(config));
 const api=require('../tools/perf-production-runner.cjs').configure(['--perf-original='+file,'--no-build','--wasm=AUTHORED','--clock=batch','--live-present','--max-batches=5','--max-seconds=1']);
 a(api);a.throws(()=>api.attach({memory:new WebAssembly.Memory({initial:1})}),/full512/);checks++;
 a.throws(()=>require('../tools/perf-compressed-measurement.cjs').prepare({kind:'compressed-opengl-endpoint-request'},{}),/live original/);checks++;
 console.log(JSON.stringify({checks,actualOriginalObserver:true,actualOpenGLPublication:true,cpu:null,fps:null}));
}finally{fs.rmSync(root,{recursive:true,force:true});}
