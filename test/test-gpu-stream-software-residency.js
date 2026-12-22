'use strict';
// Real stream executor/native raster path, default 64 MiB, with the MDK2
// failure's texture-size distribution, 640x480 attachments and queued draws.
// No synthetic budget charge or padding allocation. All images remain live.
const assert=require('assert/strict');
const GS=require('../lib/gpu-stream');
const {Executor}=require('../lib/gpu-stream-software');
const Tiles=require('../lib/d3d-raster-tiles');
const {makeProducer,packLayout}=require('./gpu-stream-fixture');
const {compileSrcWasm}=require('./compile-src');
const {scene}=require('./fixtures/raster-tiles-scene');
const regions=require('../lib/region-map.generated');
const sigs=require('../lib/host-import-sigs.generated.json').sigs;
const SHAPES=[[512,10,21],[256,9,32],[128,8,58],[512,1,6],
  [256,1,12],[128,1,21],[32,6,7],[64,7,23],[64,1,23]];
function pixelIR(){
  const u=new Uint32Array(40);
  u.set([0x44534952,1,1,0xffff0104,1,3,160,1]);
  u.set([66,1,2,0,0,0,15,0,3,0,228,10],8);
  return new Uint8Array(u.buffer);
}
(async()=>{
  const module=await WebAssembly.compile(compileSrcWasm());
  const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  const host={memory};for(const [name,sig]of Object.entries(sigs))host[name]=sig.results?.length?()=>0:()=>{};
  host.math_pow=Math.pow;host.math_log2=Math.log2;
  const e=(await WebAssembly.instantiate(module,{host})).exports;
  e.init_thread(0,0x400000,0,0,0,0,0);e.heap_init(regions.BASE.GUEST_HEAP_BASE-regions.GUEST_BASE+0x400000);
  const mapped=new Set();let rejectBind=false;
  const exports={...e,
    guest_map_alloc(n){const p=e.guest_map_alloc(n);if(p)mapped.add(p);return p;},
    guest_map_free(p){const ok=e.guest_map_free(p);if(ok===1)assert(mapped.delete(p),'free a currently owned mapping');return ok;},
    d3d_software_bind_texture_mips(...args){return rejectBind?0:e.d3d_software_bind_texture_mips(...args);},
  };
  globalThis.__waRasterTilesHost={module,memory};Tiles.configure({size:64,helpers:1});
  let frame;
  const ex=new Executor({getExports:()=>exports,getMemory:()=>memory.buffer,onPresent:f=>{frame=f;}});
  const p=makeProducer({ringBytes:16384,arenaBytes:4194304,memBytes:8388608}),ring=p.ring();
  const emit=(op,fields,tail)=>{p.emit(op,fields,tail);GS.drain([ring],ex);};
  const arena=bytes=>{const at=p.arenaAlloc(bytes.length);p.arenaView(at,bytes.length).set(bytes);return at;};
  const bind=id=>emit('BIND',{count:1},packLayout('GpsBindEntry',{slot:0,texture:id,sampler:6}));
  const draw=count=>{
    const f=new Float32Array(count*3*12);
    for(let i=0;i<count;i++)for(let j=0;j<3;j++)f.set([
      (i%10)*64+(j===1?64:0),(Math.floor(i/10)%8)*60+(j===2?60:0),0,1,
      1,1,1,1,.5,.5,0,1],(i*3+j)*12);
    const bytes=new Uint8Array(f.buffer);
    emit('DRAW_UP',{prim:4,ps:7,layout:1,voff:arena(bytes),stride:48,count:count*3,vcount:count*3});
  };
  const present=()=>emit('PRESENT',{rt:3,x:0,y:0,w:640,h:480});
  const color=id=>[id&255,40,90,255];
  const texture=(id,width,levels)=>{
    emit('CREATE',{id,kind:GS.KIND.TEX2D,fmt:GS.FMT.A8B8G8R8,width,height:width,levels});
    for(let level=0;level<levels;level++){
      const w=Math.max(1,width>>level),bytes=new Uint8Array(w*w*4);
      for(let i=0;i<bytes.length;i+=4)bytes.set(color(id),i);
      emit('UPLOAD',{id,level,x:0,y:0,w,h:w,pitch:w*4,src:arena(bytes),bytes:bytes.length});
    }
  };
  const pixel=()=>Array.from(frame.pixels.slice((2*640+2)*4,(2*640+2)*4+4));
  let native,bodyError;
  try{
    for(const id of [2,3])emit('CREATE',{id,kind:GS.KIND.RT,fmt:GS.FMT.A8B8G8R8,width:640,height:480,levels:1});
    native=ex.native;assert.equal(native.budget,67108864);assert.equal(native.quality,0);
    const free=native.free.bind(native);
    native.free=block=>{assert(!block?.pins,'no prepared, queued or helper reader may lose its storage');return free(block);};
    emit('CREATE',{id:4,kind:GS.KIND.DS,fmt:GS.FMT.D16,width:640,height:480,levels:1});
    emit('TARGETS',{color:3,depth:4});
    const elems=[[9,3,0],[10,3,16],[5,1,32]].map(([usage,type,offset])=>packLayout('GpsLayoutElem',{slot:0,type,usage,index:0,offset}));
    const tail=new Uint8Array(24);elems.forEach((v,i)=>tail.set(v,i*8));emit('LAYOUT',{id:1,count:3,stride:48},tail);
    const ps=pixelIR();emit('SHADER',{id:7,stage:1,ir_bytes:ps.length},ps);
    emit('SAMPLER',{id:6,address_u:3,address_v:3,min:1,mag:1,mip:2});
    emit('RASTER',{depth_mode:0,zfunc:8,zwrite:0,cull:1,blend:1,src_rgb:2,dst_rgb:1,src_alpha:2,dst_alpha:1,blend_op:1,blend_op_alpha:1,
      linear:1,alpha_func:8,colormask:15,fill:3,scissor_right:640,scissor_bottom:480});
    let id=20;
    for(const [width,levels,count]of SHAPES)for(let n=0;n<count;n++,id++){
      texture(id,width,levels);bind(id);draw(1);native.idle();
    }
    assert.equal(native.residentTextures.size,1227);
    assert.equal([...native.residentTextures.values()].reduce((n,b)=>n+b.bytes,0),57343812);
    await new Promise(resolve=>setTimeout(resolve,300));
    // Keep newly loaded mip resources live across subsequent queued work.
    // Baseline fails native draw reservation even after its pressure flush.
    for(let n=1;n<=4;n++){
      bind(id-1);for(let q=0;q<1+n%8;q++)draw(1+(n*17+q*29)%80);
      texture(1000+n,256,9);bind(1000+n);draw(1);present();
      assert.deepEqual(pixel(),color(1000+n),'pressure preserved exact sampled RGBA');
      assert.deepEqual(Array.from(frame.pixels.slice((2*640+66)*4,(2*640+66)*4+4)),color(id-1),
        'queued old readers preserved their exact pixels beside the new image');
      assert(native.bytes<=native.budget,'actual charges remain bounded');
    }
    assert(native.residency.evictions>0,'the regression exercised reclamation');
    const old=ex.res.get(20),key=`gps/20/${old.gen}/0/0`;
    assert(!native.residentTextures.has(key),'oldest unpinned upload was reclaimed');
    // Existing key-only native callers must be reconstructed from their
    // exact current-generation owner; no stale-generation resurrection.
    const level={key,width:512,height:512};
    const wa=native.residentLevel(level,false);
    assert.deepEqual([...new Uint8Array(memory.buffer,wa,4)],color(20));
    const bgra=native.residentLevel(level,true);
    assert.deepEqual([...new Uint8Array(memory.buffer,bgra,4)],[90,40,20,255]);
    bind(20);draw(1);present();assert.deepEqual(pixel(),color(20),'re-use after native reclamation');
    // UPLOAD flushes queued old readers, invalidates all native variants and
    // advances generation. Re-using the numeric ID cannot recover old pixels.
    bind(20);draw(1);
    const bytes=new Uint8Array(512*512*4);for(let i=0;i<bytes.length;i+=4)bytes.set([3,5,7,255],i);
    emit('UPLOAD',{id:20,level:0,x:0,y:0,w:512,h:512,pitch:2048,src:arena(bytes),bytes:bytes.length});
    assert.equal(ex._residentBacking(key),null);
    assert(!native.residentTextures.has(key)&&!native.residentTextures.has(key+':bgra'));
    assert.throws(()=>native.residentLevel(level,false),/not resident/);
    draw(1);present();assert.deepEqual(pixel(),[3,5,7,255]);
    emit('RELEASE',{id:20});texture(20,512,1);bind(20);draw(1);present();assert.deepEqual(pixel(),color(20));
    // Quiesce helpers before a separately deferred native reader. Suspending
    // JS between setup and completion cannot permit a release underneath it.
    native.quiesceTiles();
    const resource=ex.res.get(20),liveKey=`gps/20/${resource.gen}/0/0`;
    const snapshot={...scene(9,1)[0],state:{cull:1,zenable:false,zwrite:false},textures:[{width:512,height:512,
      levels:[{key:liveKey,width:512,height:512}],sampler:{min:1,mag:1,mip:0}}]};
    let prepared=native.prepare(snapshot,true),status=1;
    while(prepared.setup&&status===1)status=native.step(prepared);
    await new Promise(resolve=>setImmediate(resolve));
    assert(native.residentTextures.get(liveKey).pins>0);
    assert.throws(()=>native.releaseTextures([liveKey]),/in flight/);
    const samples=native.completedSamples;native.cancel();
    assert.equal(native.completedSamples,samples,'cancel publishes no completion');
    assert.equal(native.residentTextures.get(liveKey).pins,0);
    native.clear([0,0,0,1],3);
    prepared=native.prepare(snapshot,true);status=1;
    while(status===1){status=native.step(prepared);await new Promise(resolve=>setImmediate(resolve));}
    assert.equal(status,0);native.completeDraw(prepared);native.release(prepared);
    assert.equal(native.residentTextures.get(liveKey).pins,0);
    const completedPixels=native.readPixels();
    native.clear([0,0,0,1],3);native.draw(snapshot);
    assert.deepEqual(native.readPixels(),completedPixels,'deferred completion matches synchronous pixels');
    rejectBind=true;assert.throws(()=>native.draw(snapshot),/binding rejected/);rejectBind=false;
    assert.equal(native.active,null);assert.equal(native.residentTextures.get(liveKey).pins,0);
    // The owner resolver is optional. Disable it: key-only resident entries
    // cannot be silently freed, and genuine insufficient-budget errors remain.
    const resolver=native.options.getTextureLevel;native.options.getTextureLevel=undefined;
    const held=native.residentTextures.get(liveKey);
    assert.throws(()=>native.alloc(native.budget),/allocation budget exceeded/);
    assert(held.live&&native.residentTextures.get(liveKey)===held);
    native.options.getTextureLevel=resolver;
    // Leave an asynchronously prepared reader active for close/destroy.
    // Teardown must cancel it before freeing its actual pinned allocation.
    prepared=native.prepare(snapshot,true);status=1;
    while(prepared.setup&&status===1)status=native.step(prepared);
    await new Promise(resolve=>setImmediate(resolve));
    assert(native.residentTextures.get(liveKey).pins>0);
    console.log('PASS public 64MiB residency pressure, exact pixels, key-only/BGRA recovery, generation/upload/release, deferred completion/cancel/failure');
  }catch(error){bodyError=error;}finally{
    try{
      ex.close();delete globalThis.__waRasterTilesHost;Tiles.configure(null);
      assert.equal(native?.bytes,0);assert.equal(native?.residentTextures.size,0);
      assert.equal(native?.active,null,'destroy cancelled the active pinned reader');
      assert.equal(mapped.size,0,'every actual owned mapping freed');
      assert.equal(e.d3d_render_arena_stat(5),0,'every actual persistent allocation freed');
      assert.equal(e.d3d_render_arena_stat(12),0,'no native scope remains');
    }catch(error){
      if(bodyError)throw new AggregateError([bodyError,error],'residency regression and teardown both failed');
      throw error;
    }
  }
  if(bodyError)throw bodyError;
})().catch(error=>{console.error(error);process.exitCode=1;});
