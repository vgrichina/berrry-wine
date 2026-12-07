'use strict';
// Small authored native compositor fixture. No game, retained run, browser,
// fabricated publication boundary or performance measurement is used.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {Win98Renderer}=require('../lib/renderer.js'),{createCanvas}=require('../lib/raster-canvas.js');
const {createHostImports}=require('../lib/host-imports.js'),{registerHostParts}=require('../lib/snapshot/host-parts.js');
const {createSnapshotRegistry}=require('../lib/snapshot/registry.js'),F=require('../lib/snapshot/format.js');
const A=require('../lib/gdi-display-audit.js'),G=require('../tools/perf-original-gdi-adapter.cjs');
const arg=process.argv.find(a=>a.startsWith('--out='));
const root=arg?path.resolve(arg.slice(6)):fs.mkdtempSync(path.join(os.tmpdir(),'original-gdi-'));
if(arg)fs.mkdirSync(root);
let checks=0;
function test(name,fn){fn();checks++;console.log('PASS '+name);}
function fixture(name){
  const dir=path.join(root,name);fs.mkdirSync(dir);
  const renderer=new Win98Renderer(createCanvas(8,8));
  const memory={buffer:new ArrayBuffer(require('../lib/region-map.generated.js').BASE.DX_OBJECTS+16384*32)};
  let dx=0;const ex={get_present_frame_ends:()=>dx};
  renderer.wasm={exports:ex};renderer.wasmMemory=memory;
  const ctx={getMemory:()=>memory.buffer,exports:ex,renderer,sharedGdi:{}};
  const base=createHostImports(ctx),registry=createSnapshotRegistry();registerHostParts({registry,ctx,...base,renderer});
  const observer=G.attach({renderer,ctx,...base,registry,instances:()=>[ex],identity:{authoredFixture:true}});
  function make(id,x=0,visible=true){renderer.windows[id]={hwnd:id,x,y:0,w:8,h:8,visible,isChild:false,style:0,zOrder:id,wasm:renderer.wasm,wasmMemory:memory};
    assert.equal(base.host.gdi_surface_create(id,8,8,32,id*4096,32,1,0,0),1);assert.equal(base.host.gdi_surface_attach(id,id),1);}
  function upload(id,color){const bytes=new Uint8Array(memory.buffer);for(let p=id*4096;p<(id*4096)+256;p+=4)bytes.set([color[2],color[1],color[0],0],p);
    assert.equal(base.host.gdi_surface_upload(id,0,0,8,8),1);}
  function snapshot(batch){const p=registry.get('renderer'),enc=p.save(),file=path.join(dir,batch+'.wasnap');
    F.writeSnapshot(file,[{tag:'HOST',id:'renderer',data:Buffer.concat([Buffer.from('{"v":1}\0'),F.encodeHost(enc.json,enc.blobs)])}]);
    return file;}
  function endpoint(batch){const file=snapshot(batch);return {file,boundary:{batch,presentation:{gdiDisplay:observer.endpoint(batch,file),rows:{main:{frameEnds:dx}}}}};}
  return {renderer,memory,base,registry,observer,make,upload,snapshot,endpoint,setDx:v=>{dx=v;},stop:()=>ctx.stopAudio()};
}
try{
  const f=fixture('positive');
  try{
    f.make(7);f.upload(7,[255,0,0]);f.renderer.flushRepaint();const start=f.endpoint(2);
    f.upload(7,[0,255,0]);f.upload(7,[0,0,255]);f.renderer.flushRepaint();
    test('actual compositor coalesces two uploads into one changed display',()=>assert.equal(A.snapshot(f.renderer).gdiChanges,start.boundary.presentation.gdiDisplay.gdiChanges+1));
    const changed=A.snapshot(f.renderer).gdiChanges;
    f.upload(7,[0,0,255]);f.renderer.flushRepaint();f.renderer.repaint();
    f.make(8,0,false);f.upload(8,[255,0,255]);f.renderer.flushRepaint();
    f.renderer.windows[8].visible=true;f.renderer.windows[8].x=20;f.upload(8,[0,255,255]);f.renderer.flushRepaint();
    test('actual identical hidden and offscreen writes excluded',()=>assert.equal(A.snapshot(f.renderer).gdiChanges,changed));
    f.renderer.windows[8].x=0;f.renderer.repaint();
    const end=f.endpoint(3),gdi=f.observer.finish(),bd=[start.boundary,end.boundary],sn=[start.file,end.file];
    test('full actual renderer chain and versioned canonical endpoints',()=>assert.equal(G.validateChain(gdi,bd,sn).gdiDisplayChanges,2));
    test('no logical frames or replay rerasterization claim',()=>{assert.equal(gdi.report.logicalFrames,null);assert.match(gdi.report.verification,/no replay rerasterization/);});
    for(const [name,edit] of [
      ['truncated',g=>g.events.pop()],['missing first',g=>g.events.shift()],['extra outside cursor',g=>g.events.push(g.events[0])],
      ['reordered',g=>g.events.reverse()],['modified',g=>g.events[0].pixelsHash='0'.repeat(64)],
      ['kind relabelled',g=>g.events[0].kind='other'],['hidden credit',g=>{const e=g.events.find(e=>!e.changed);e.kind='gdi-change';}],
      ['counter drift',g=>g.endpoints[1].cursor.gdiChanges++],['renderer endpoint drift',g=>g.endpoints[1].canonical.sha256='0'.repeat(64)],
      ['old protocol',g=>g.mode='historical-ledger'],['renderer version',g=>g.endpoints[1].canonical.version++],
      ['DX flag',g=>g.events[0].dx=true],['GPU flag',g=>g.events[0].gpu=true],['DirectDraw source',g=>g.events[0].sources[0].directDraw=true],
    ])test('reject '+name,()=>{const g=structuredClone(gdi);edit(g);assert.throws(()=>G.validateChain(g,bd,sn));});
    test('reject original boundary drift',()=>{const b=structuredClone(bd);b[1].presentation.gdiDisplay.publications++;assert.throws(()=>G.validateChain(gdi,b,sn));});
    test('reject nonzero DX endpoint',()=>{const b=structuredClone(bd);b[1].presentation.rows.main.frameEnds=1;assert.throws(()=>G.validateChain(gdi,b,sn),/DirectX/);});
    test('closed display cannot publish',()=>assert.throws(()=>f.renderer.repaint(),/closed/));
    fs.writeFileSync(path.join(root,'actual-chain.json'),JSON.stringify(gdi,null,2));
  }finally{f.stop();}
  for(const kind of ['dx','gpu','directDraw']){
    const f=fixture('mixed-'+kind);try{
      f.make(7);f.upload(7,[255,0,0]);f.renderer.flushRepaint();const start=f.endpoint(2);
      if(kind==='dx')f.setDx(1);else if(kind==='gpu')f.renderer.windows[7]._gpuFrameLayer={};
      else f.base.gdi.surfacePresentations.get(7).directDraw=true;
      f.upload(7,[0,255,0]);f.renderer.flushRepaint();const end=f.endpoint(3),g=f.observer.finish();
      test('actual '+kind+' scene excluded from GDI acceptance',()=>{assert.equal(g.events.at(-1).kind,'mixed');assert.equal(g.report.gdiDisplayChanges,0);assert.throws(()=>G.validateChain(g,[start.boundary,end.boundary],[start.file,end.file]),/mixed/);});
    }finally{f.stop();}
  }
  const forged=fixture('forged');try{
    test('caller cannot supply publication boundary',()=>assert.throws(()=>forged.renderer.observePresentationPublication({output:forged.renderer.canvas},1),/forged publication/));
    test('missing publication hooks detected',()=>{forged.renderer.observePresentationPublication=()=>{};assert.throws(()=>forged.endpoint(2),/hook drift/);});
    test('forged renderer object rejected',()=>assert.throws(()=>G.attach({renderer:{}}),/actual original/));
  }finally{forged.stop();}
  fs.writeFileSync(path.join(root,'checks.json'),JSON.stringify({checks,actualRenderer:true,authoredFixture:true,cpu:null,fps:null}));
  console.log(JSON.stringify({checks,cpu:null,fps:null}));
}finally{if(!arg)fs.rmSync(root,{recursive:true,force:true});}
