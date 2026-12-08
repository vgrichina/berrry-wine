'use strict';
// Small actual production compositor/host fixture, no retained run dependency.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {Win98Renderer}=require('../lib/renderer.js'),{createCanvas}=require('../lib/raster-canvas.js');
const {createHostImports}=require('../lib/host-imports.js'),{registerHostParts}=require('../lib/snapshot/host-parts.js');
const {createSnapshotRegistry}=require('../lib/snapshot/registry.js'),F=require('../lib/snapshot/format.js');
const D=require('../tools/perf-original-directdraw-adapter.cjs');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'perf-ddraw-'));
const renderer=new Win98Renderer(createCanvas(8,8));
const memory={buffer:new ArrayBuffer(require('../lib/region-map.generated.js').BASE.DX_OBJECTS+16384*32)};
const ex={get_present_frame_ends:()=>0};renderer.wasm={exports:ex};renderer.wasmMemory=memory;
const ctx={getMemory:()=>memory.buffer,exports:ex,renderer,sharedGdi:{}};
const base=createHostImports(ctx),registry=createSnapshotRegistry();registerHostParts({registry,ctx,...base,renderer});
const observer=D.attach({renderer,ctx,...base,registry,identity:{authoredFixture:true}});
function make(hwnd,id,visible=true){renderer.windows[hwnd]={hwnd,x:0,y:0,w:8,h:8,visible,isChild:false,style:0,zOrder:hwnd,wasm:renderer.wasm,wasmMemory:memory};
  assert.equal(base.host.gdi_surface_create(id,8,8,32,hwnd*4096,32,1,0,0),1);assert.equal(base.host.gdi_surface_attach(id,hwnd),1);}
function upload(hwnd,id,color){const b=new Uint8Array(memory.buffer);for(let p=hwnd*4096;p<hwnd*4096+256;p+=4)b.set([color,0,0,255],p);
  assert.equal(base.host.gdi_surface_upload(id,0,0,8,8),1);}
function endpoint(batch){const enc=registry.get('renderer').save(),file=path.join(root,batch+'.wasnap');
  F.writeSnapshot(file,[{tag:'HOST',id:'renderer',data:Buffer.concat([Buffer.from('{"v":1}\0'),F.encodeHost(enc.json,enc.blobs)])}]);
  return {file,boundary:{batch,presentation:{directDraw:observer.endpoint(batch,file),rows:{main:{frameEnds:0}}}}};}
try{
  make(7,0x200001);upload(7,0x200001,33);renderer.flushRepaint();const start=endpoint(2);
  upload(7,0x200001,66);upload(7,0x200001,99);renderer.flushRepaint();
  const end=endpoint(3),ledger=observer.finish(),boundaries=[start.boundary,end.boundary],snapshots=[start.file,end.file];
  assert.equal(D.validateChain(ledger,boundaries,snapshots).presentations,1);
  assert.equal(ledger.events.length,1);assert.equal(ledger.events[0].directDraw[0].kind,'canonical-directdraw');
  for(const edit of [v=>v.events.pop(),v=>v.events.push(v.events[0]),v=>v.events[0].pixelsSha256='0'.repeat(64),
    v=>v.events[0].directDraw=[],v=>v.endpoints[1].canonical.sha256='0'.repeat(64),v=>v.endpoints[1].cursor.presentations++]){
    const changed=structuredClone(ledger);edit(changed);assert.throws(()=>D.validateChain(changed,boundaries,snapshots));
  }
  observer.release();
  const gdi=D.attach({renderer,ctx,...base,registry,identity:{authoredFixture:true}});
  renderer.windows[7].visible=false;make(8,8);upload(8,8,33);renderer.flushRepaint();
  function ep(batch){const enc=registry.get('renderer').save(),file=path.join(root,batch+'.wasnap');F.writeSnapshot(file,[{tag:'HOST',id:'renderer',data:Buffer.concat([Buffer.from('{"v":1}\0'),F.encodeHost(enc.json,enc.blobs)])}]);return {file,boundary:{batch,presentation:{directDraw:gdi.endpoint(batch,file)}}};}
  const a=ep(4);upload(8,8,99);renderer.flushRepaint();const z=ep(5),g=gdi.finish();
  assert.equal(D.validateChain(g,[a.boundary,z.boundary],[a.file,z.file]).presentations,0);
  gdi.release();
  renderer.windows[8].visible=false;
  renderer.windows[9]={hwnd:9,x:0,y:0,w:8,h:8,visible:true,isChild:false,style:0,zOrder:9,wasm:renderer.wasm,wasmMemory:memory};
  ex.get_main_hwnd=()=>9;
  const dv=new DataView(memory.buffer),entry=require('../lib/region-map.generated.js').BASE.DX_OBJECTS+3*32,bits=0x20000;
  dv.setUint32(entry,2,true);dv.setUint16(entry+12,8,true);dv.setUint16(entry+14,8,true);
  dv.setUint16(entry+16,32,true);dv.setUint16(entry+18,32,true);dv.setUint32(entry+20,bits,true);dv.setUint32(entry+28,1,true);
  function rawEndpoint(adapter,batch){const enc=registry.get('renderer').save(),file=path.join(root,batch+'.wasnap');
    F.writeSnapshot(file,[{tag:'HOST',id:'renderer',data:Buffer.concat([Buffer.from('{"v":1}\0'),F.encodeHost(enc.json,enc.blobs)])}]);
    return {file,boundary:{batch,presentation:{directDraw:adapter.endpoint(batch,file)}}};}
  const raw=D.attach({renderer,ctx,...base,registry,identity:{authoredFixture:true}});
  new Uint8Array(memory.buffer).fill(33,bits,bits+256);
  assert.equal(base.gdi.presentBestDxOffscreen(true),1);renderer.flushRepaint();const rs=rawEndpoint(raw,6);
  new Uint8Array(memory.buffer).fill(99,bits,bits+256);
  assert.equal(base.gdi.presentBestDxOffscreen(true),1);renderer.flushRepaint();const re=rawEndpoint(raw,7),rl=raw.finish();
  assert.equal(D.validateChain(rl,[rs.boundary,re.boundary],[rs.file,re.file]).presentations,1);
  assert.equal(rl.events[0].directDraw[0].kind,'directdraw-frame-layer');raw.release();
  // A preexisting/restored DX canvas has no fresh selected-copy provenance.
  const restored=D.attach({renderer,ctx,...base,registry,identity:{authoredFixture:true}}),ss=rawEndpoint(restored,8);
  renderer.repaint();const se=rawEndpoint(restored,9),sl=restored.finish();
  assert.equal(D.validateChain(sl,[ss.boundary,se.boundary],[ss.file,se.file]).presentations,0);restored.release();
  const forged=D.attach({renderer,ctx,...base,registry,identity:{authoredFixture:true}});
  assert.throws(()=>renderer.observePresentationPublication({output:renderer.canvas},123),/forged publication/);
  renderer.observePresentationPublication=()=>{};assert.throws(()=>forged.endpoint(6,z.file),/hook drift/);
  console.log('PASS actual DirectDraw composition/coalescing, GDI exclusion, ledger/endpoint tampering and forged-hook rejection');
}finally{ctx.stopAudio();fs.rmSync(root,{recursive:true,force:true});}
