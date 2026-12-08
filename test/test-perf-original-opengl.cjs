'use strict';
// Authored ring records through the maintained native software executor,
// presenter and compositor. These fixtures claim no game performance.
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {bootRenderHarness}=require('./render-helper.js'),{createCanvas}=require('../lib/raster-canvas.js');
const {createSnapshotRegistry}=require('../lib/snapshot/registry.js'),{registerHostParts}=require('../lib/snapshot/host-parts.js');
const F=require('../lib/snapshot/format.js'),GS=require('../lib/gpu-stream.js'),D=require('../tools/perf-original-opengl-adapter.cjs');
const {makeProducer}=require('./gpu-stream-fixture.js');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'perf-original-opengl-'));let checks=0;
async function fixture(label){
  const h=await bootRenderHarness({fonts:'none'}),{renderer,memory,instance,host,gdi}=h,ctx=h.hostCtx;
  renderer.canvas.width=8;renderer.canvas.height=8;ctx.glGpsBackend='software';ctx.createCanvas=createCanvas;
  renderer.windows[7]={hwnd:7,x:0,y:0,w:8,h:8,visible:true,isChild:false,style:0,zOrder:7,wasm:instance,wasmMemory:memory};
  const registry=createSnapshotRegistry();registerHostParts({registry,ctx,host,gdi,renderer});
  const b=ctx.ensureGlGpsBridge(),observer=D.attach({renderer,ctx,host,gdi,registry,identity:{authoredFixture:label}});
  const end=memory.buffer.byteLength-65536,p=makeProducer({buffer:memory.buffer,headerAddr:end,ringData:end+4096,arenaData:end+16384,ringBytes:8192,arenaBytes:8192});p.store('api',3);
  const kick=()=>host.gpu_stream_kick(p.header,1);
  p.emit('CREATE',{id:1,kind:GS.KIND.RT,fmt:GS.FMT.A8B8G8R8,levels:1,width:8,height:8});
  p.emit('TARGETS',{color:1,depth:0});kick();let stamp=0;
  function present(color=0xff0000ff){p.emit('CLEAR',{mask:1,colormask:15,rgba:color,z:1,left:0,top:0,right:8,bottom:8});
    p.emit('PRESENT',{rt:1,x:0,y:0,w:8,h:8,surface:7,stamp:++stamp});kick();}
  function endpoint(batch){const enc=registry.get('renderer').save(),file=path.join(dir,label+'-'+batch+'.wasnap');
    F.writeSnapshot(file,[{tag:'HOST',id:'renderer',data:Buffer.concat([Buffer.from('{"v":1}\0'),F.encodeHost(enc.json,enc.blobs)])}]);
    return {file,boundary:{batch,presentation:{opengl:observer.endpoint(batch,file)}}};}
  return {...h,ctx,b,p,kick,present,observer,endpoint,close(){ctx.stopAudio();b.close();}};
}
(async()=>{let h;
 try{
  h=await fixture('valid');const {renderer,b,observer}=h;renderer.repaint();const start=h.endpoint(1);
  a.throws(()=>b.presenter.present({hwnd:7,presentSeq:3}),/forged OpenGL/);checks++;
  a.throws(()=>b.presenter._show(7,createCanvas(8,8),{}),/forged OpenGL/);checks++;
  a.throws(()=>renderer.observePresentationPublication({output:renderer.canvas},123),/forged publication/);checks++;
  h.present();h.present(0xff00ff00);renderer.repaint(); // Coalesces two accepts into one publication.
  renderer.repaint(); // Same accepted layer cannot mint another participating event.
  renderer.windows[7].visible=false;h.present();renderer.repaint(); // Hidden native layer.
  renderer.windows[7].visible=true;renderer.repaint(); // Newly visible, still fresh.
  const original=renderer.windows[7].wasm;h.present();renderer.windows[7].wasm={exports:{}};renderer.repaint();
  renderer.windows[7].wasm=original;
  h.present();b.layer.stale=()=>true;renderer.repaint(); // Retired native arm.
  h.present(0xff112233);renderer.repaint();
  const end=h.endpoint(2),ledger=observer.finish(),boundaries=[start.boundary,end.boundary],snapshots=[start.file,end.file];
  D.authenticate(ledger);a.equal(D.validateChain(ledger,boundaries,snapshots).presentations,3);checks++;
  a(ledger.events.length>3);a.equal(ledger.events[0].opengl.length,1);a.equal(ledger.events[1].opengl.length,0);checks++;
  a(ledger.events.filter(e=>e.opengl.length).every(e=>e.opengl[0].path.length&&e.opengl[0].recordSha256));checks++;
  a.throws(()=>D.authenticate(JSON.parse(JSON.stringify(ledger))),/live original/);checks++;
  for(const edit of [v=>v.events.pop(),v=>v.events.push(v.events[0]),v=>v.events[0].source='d3dim-completed-display-publications-v1',
    v=>v.events[0].opengl[0].api='d3dim-gps',v=>v.events[0].opengl[0].streamSequence++,v=>v.events[0].pixelsSha256='0'.repeat(64),
    v=>v.endpoints[1].canonical.sha256='0'.repeat(64),v=>v.endpoints[1].cursor.presentations++]){
    const changed=structuredClone(ledger);edit(changed);a.throws(()=>D.validateChain(changed,boundaries,snapshots));checks++;
  }
  ledger.report.presentations++;a.throws(()=>D.authenticate(ledger),/unchanged live/);ledger.report.presentations--;checks++;
  observer.release();
  // A restored/preexisting layer has no acceptance provenance in a new scope.
  const fresh=D.attach({renderer,ctx:h.ctx,host:h.host,gdi:h.gdi,registry:(()=>{const r=createSnapshotRegistry();registerHostParts({registry:r,ctx:h.ctx,host:h.host,gdi:h.gdi,renderer});return r;})(),identity:{authoredFixture:'restored'}});
  // Canonical endpoint helpers below use the original equivalent registry.
  const reg=createSnapshotRegistry();registerHostParts({registry:reg,ctx:h.ctx,host:h.host,gdi:h.gdi,renderer});
  function ep(batch){const enc=reg.get('renderer').save(),file=path.join(dir,'restored-'+batch+'.wasnap');F.writeSnapshot(file,[{tag:'HOST',id:'renderer',data:Buffer.concat([Buffer.from('{"v":1}\0'),F.encodeHost(enc.json,enc.blobs)])}]);return {file,boundary:{batch,presentation:{opengl:fresh.endpoint(batch,file)}}};}
  const rs=ep(3);renderer.repaint();const re=ep(4),rl=fresh.finish();a.equal(D.validateChain(rl,[rs.boundary,re.boundary],[rs.file,re.file]).presentations,0);checks++;fresh.release();h.close();h=null;
  h=await fixture('wrong-api');h.p.store('api',2);h.p.emit('MARK',{frame:1,tag:1});a.throws(()=>h.b.kick(h.p.header,1),/native consumed OpenGL record/);checks++;h.close();h=null;
  h=await fixture('duplicate');h.present();h.renderer.repaint();
  const saved=h.p.load('seq_storage');h.p.store('seq_storage',saved-1);h.p.emit('PRESENT',{rt:1,x:0,y:0,w:8,h:8,surface:7,stamp:2});
  a.throws(()=>h.kick(),/duplicate\/stale OpenGL PRESENT/);checks++;h.close();h=null;
  h=await fixture('pixels');h.present();h.b.layer.canvas.getContext('2d').fillRect(0,0,1,1);
  a.throws(()=>h.renderer.repaint(),/pixels changed/);checks++;h.close();h=null;
  console.log(JSON.stringify({pass:true,checks,nativeSoftwareExecutor:true,completedCompositor:true,gameFrames:null,cpu:null,fps:null}));
 }finally{h?.close();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
