'use strict';
// Actual host acceptance closures and production compositor; authored frames
// test the observer contract, and do not claim a game or CPU measurement.
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {Win98Renderer}=require('../lib/renderer.js'),{createCanvas}=require('../lib/raster-canvas.js');
const {createHostImports}=require('../lib/host-imports.js'),{registerHostParts}=require('../lib/snapshot/host-parts.js');
const {createSnapshotRegistry}=require('../lib/snapshot/registry.js'),F=require('../lib/snapshot/format.js');
const {makeProducer}=require('./gpu-stream-fixture.js'),D=require('../tools/perf-original-d3dim-adapter.cjs');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'perf-d3dim-'));
let serial=0,checks=0;
function fixture(){
  const renderer=new Win98Renderer(createCanvas(8,8));
  const memory={buffer:new ArrayBuffer(require('../lib/region-map.generated.js').BASE.DX_OBJECTS+16384*32)};
  let seq=101,stamp=0,rt=7;
  const ex={get_present_frame_ends:()=>0,d3dim_gps_window_present:(hwnd,target)=>hwnd===7&&(!target||target===rt)?seq:0,get_d3dim_cpu_present_seq:()=>stamp};
  renderer.wasm={exports:ex};renderer.wasmMemory=memory;
  const ctx={getMemory:()=>memory.buffer,exports:ex,renderer,sharedGdi:{},d3dimBackend:'null',d3dimCreateCanvas:createCanvas};
  const base=createHostImports(ctx),registry=createSnapshotRegistry();registerHostParts({registry,ctx,...base,renderer});
  renderer.windows[7]={hwnd:7,x:0,y:0,w:8,h:8,visible:true,isChild:false,style:0,zOrder:7,wasm:renderer.wasm,wasmMemory:memory};
  const p=makeProducer({buffer:memory.buffer,api:2});p.store('api',2);base.host.gpu_stream_kick(p.header,1);
  const bridge=ctx.getD3dimBridge();a(bridge);
  const observer=D.attach({renderer,ctx,...base,registry,identity:{authoredFixture:true}});
  function present(extra={}){const pixels=new Uint8Array(256);for(let n=0;n<256;n+=4)pixels.set([11,77,122,255],n);
    bridge.presenter.present({hwnd:7,rt,stamp,presentSeq:seq,width:8,height:8,pixels,...extra});}
  function endpoint(batch){const enc=registry.get('renderer').save(),file=path.join(root,(++serial)+'.wasnap');
    F.writeSnapshot(file,[{tag:'HOST',id:'renderer',data:Buffer.concat([Buffer.from('{"v":1}\0'),F.encodeHost(enc.json,enc.blobs)])}]);
    return {file,boundary:{batch,presentation:{d3dim:observer.endpoint(batch,file)}}};}
  function close(){observer.release();ctx.stopAudio();bridge.close();}
  return {renderer,ctx,bridge,observer,present,endpoint,close,setSeq:v=>seq=v,setStamp:v=>stamp=v};
}
function window(mutator,expected){const f=fixture();try{
  const start=f.endpoint(2);f.present();if(mutator)mutator(f);f.renderer.repaint();
  const end=f.endpoint(3),ledger=f.observer.finish();
  a.equal(D.validateChain(ledger,[start.boundary,end.boundary],[start.file,end.file]).presentations,expected);checks++;
  D.authenticate(ledger);a.throws(()=>D.authenticate(structuredClone(ledger)),/live original/);checks++;
  return {ledger,start,end};
}finally{f.close();}}
try{
  const {ledger,start,end}=window(null,1);
  a.equal(ledger.events.length,1);a.equal(ledger.events[0].d3dim[0].streamSequence,101);checks++;
  for(const edit of [v=>v.events.pop(),v=>v.events.push(v.events[0]),v=>v.events[0].pixelsSha256='0'.repeat(64),
    v=>v.events[0].d3dim=[],v=>v.events[0].d3dim[0].api='gl-gps',v=>v.endpoints[1].canonical.sha256='0'.repeat(64),
    v=>v.endpoints[1].cursor.presentations++,v=>v.mode='directdraw-completed-display-publications-v1']){
    const bad=structuredClone(ledger);edit(bad);a.throws(()=>D.validateChain(bad,[start.boundary,end.boundary],[start.file,end.file]));checks++;
  }
  for(const mutate of [f=>{f.setStamp(1);},f=>{f.setSeq(0);},f=>{f.renderer.windows[7].visible=false;},
    f=>{f.bridge.layer.d3dimInstance={};},f=>{f.bridge.layer.d3dimWindow={};},
    f=>{f.bridge.layer.api='gl-gps';},f=>{f.bridge.layer.mergedIntoWindow=true;},
    f=>{f.renderer.windows[7]._gpuFrameLayer={};},f=>{f.renderer.windows[7]._dxFrameLayer={...f.bridge.layer};},
    f=>{f.bridge.workerAsyncError=Error('closed');},f=>{f.renderer.windows[7].w=0;}])window(mutate,0);
  // Rejected wrong source/sequence never reaches the native accepted frame.
  for(const extra of [{rt:8},{presentSeq:100},{hwnd:8},{stamp:2}]){
    const f=fixture();try{const s=f.endpoint(1);f.present(extra);f.renderer.repaint();const e=f.endpoint(2),l=f.observer.finish();
      a.equal(D.validateChain(l,[s.boundary,e.boundary],[s.file,e.file]).presentations,0);checks++;}finally{f.close();}}
  // No accepted fresh frame: restored/forged metadata alone cannot mint one.
  const missing=fixture();try{const s=missing.endpoint(1),w=missing.renderer.windows[7];
    w._dxFrameLayer=w._gpuFrameLayer={api:'d3dim-gps',kind:'gpu',canvas:createCanvas(8,8),d3dimWindow:w,d3dimInstance:w.wasm,d3dimPresentSeq:101,stale:()=>false};
    missing.renderer.repaint();const e=missing.endpoint(2),l=missing.observer.finish();a.equal(D.validateChain(l,[s.boundary,e.boundary],[s.file,e.file]).presentations,0);checks++;
  }finally{missing.close();}
  const repeat=fixture();try{const s=repeat.endpoint(1);repeat.present();repeat.renderer.repaint();repeat.renderer.repaint();const e=repeat.endpoint(2),l=repeat.observer.finish();
    a.equal(l.report.presentations,2);a.equal(l.events[0].d3dim[0].streamSequence,l.events[1].d3dim[0].streamSequence);checks++;
    a.equal(D.validateChain(l,[s.boundary,e.boundary],[s.file,e.file]).logicalGameFrames,null);checks++;
  }finally{repeat.close();}
  const forged=fixture();try{
    a.throws(()=>forged.renderer.observePresentationPublication({output:forged.renderer.canvas},1),/forged publication/);checks++;
    a.throws(()=>forged.bridge.presenter._show(7,createCanvas(8,8),{}),/forged D3DIM/);checks++;
    const s=forged.endpoint(1);forged.renderer.repaint();const e=forged.endpoint(2);forged.observer.finish();forged.renderer.observePresentationTransfer=()=>{};
    a.throws(()=>forged.observer.release(),/hook drift/);checks++;
  }finally{forged.ctx.stopAudio();forged.bridge.close();}
  console.log('PASS '+checks+' D3DIM original acceptance/publication, source membership, stale/forged/missing/duplicate/other-source and provenance checks');
}finally{fs.rmSync(root,{recursive:true,force:true});}
