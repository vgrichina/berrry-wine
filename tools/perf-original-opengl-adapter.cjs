'use strict';
// ORIGINAL, synchronous native software GL-GPS only. A consumed PRESENT is
// provenance, not a frame count: count a fresh accepted layer only after its
// actual transfer reaches a completed compositor publication. Async endpoints
// need their own custody proof and are deliberately refused by this adapter.
const fs=require('node:fs'),crypto=require('node:crypto'),{isDeepStrictEqual:equal}=require('node:util');
const {Win98Renderer}=require('../lib/renderer.js'),{Bridge,Presenter}=require('../lib/gpu-stream-host.js');
const {Executor}=require('../lib/gpu-stream-software.js'),GS=require('../lib/gpu-stream.js');
const G=require('./perf-original-gdi-adapter.cjs'),codec=require('../lib/snapshot/codec.js');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const check=(v,m)=>{if(!v)throw Error('original OpenGL: '+m);};
const SOURCE='opengl-completed-display-publications-v1',authored=new WeakMap();
const toolFiles=[__filename,require.resolve('./perf-original-gdi-adapter.cjs'),...['renderer.js','host-imports.js','gpu-stream-host.js','gpu-stream-software.js','gpu-stream.js','snapshot/host-parts.js'].map(f=>require.resolve('../lib/'+f))];
const dimension=n=>Number.isSafeInteger(n)&&n>0&&n<=16384,hash=h=>/^[a-f0-9]{64}$/.test(h);
function audit(events,from,to){
  check(Array.isArray(events)&&events.length===to.publications-from.publications,'complete publication interval');
  let state={...from};const seen=new Set();
  for(const row of events){
    const {chain,...event}=row;
    check(event.source===SOURCE&&event.publication===state.publications+1&&event.previous===state.chain&&
      event.rendererSequence===state.rendererSequence+1&&chain===sha(JSON.stringify(event)),'publication chain/order');
    check(dimension(event.width)&&dimension(event.height)&&hash(event.pixelsSha256),'complete published pixels');
    check(Array.isArray(event.opengl)&&new Set(event.opengl.map(s=>s.hwnd)).size===event.opengl.length,'unique actual OpenGL sources');
    for(const s of event.opengl){
      check(s.api==='gl-gps'&&s.kind==='gpu'&&Number.isSafeInteger(s.hwnd)&&s.hwnd>0&&
        Number.isSafeInteger(s.accepted)&&s.accepted>0&&!seen.has(s.accepted)&&
        [s.ring,s.streamSequence,s.rt,s.writeSequence].every(n=>Number.isSafeInteger(n)&&n>0&&n<=0xffffffff)&&
        Number.isSafeInteger(s.cpuStamp)&&s.cpuStamp>=0&&s.cpuStamp<=0xffffffff&&
        dimension(s.width)&&dimension(s.height)&&hash(s.pixelsSha256)&&hash(s.recordSha256)&&
        Array.isArray(s.path)&&s.path.length>0&&s.path.every(p=>p.length===8&&p.every(Number.isFinite)&&p[2]>0&&p[3]>0&&p[6]>0&&p[7]>0),
        'fresh consumed OpenGL source/transfer identity');seen.add(s.accepted);
    }
    state={publications:event.publication,presentations:state.presentations+(event.opengl.length?1:0),rendererSequence:event.rendererSequence,chain};
  }
  check(equal(state,to),'publication cursor');
  return {source:SOURCE,presentations:to.presentations-from.presentations,publications:events.length,
    logicalGameFrames:null,physicalFPS:null,verification:'fresh-native-OpenGL-layer-to-completed-compositor-publication'};
}
function validateChain(ledger,boundaries,snapshots){
  check(ledger?.schemaVersion===1&&ledger.mode===SOURCE&&ledger.endpoints?.length===2,'explicit OpenGL ledger required');
  for(const [i,end] of ledger.endpoints.entries()){
    check(end.batch===boundaries[i].batch&&equal(end.cursor,boundaries[i].presentation.opengl),'original boundary cursor');
    const saved=G.rendererState(snapshots[i]);
    check(equal(end.canonical,saved.canonical)&&end.cursor.rendererSequence===saved.canonical.publicationSequence,'canonical renderer endpoint');
  }
  const report=audit(ledger.events,ledger.endpoints[0].cursor,ledger.endpoints[1].cursor);
  check(equal(report,ledger.report),'publication report');return report;
}
// Disk JSON can verify continuity, but can never recreate live authority.
function authenticate(ledger){check(authored.get(ledger)===sha(JSON.stringify(ledger)),'unchanged live original OpenGL output required');return ledger;}
function attach({renderer,ctx,host,gdi,registry,identity}){
  check(renderer instanceof Win98Renderer&&Object.getPrototypeOf(renderer)===Win98Renderer.prototype&&ctx?.renderer===renderer&&host&&gdi,
    'actual original renderer/context required');
  const names=['repaint','_repaintOnce','observePresentationPublication','observePresentationTransfer'];
  check(names.every(n=>renderer[n]===Win98Renderer.prototype[n]),'prewrapped publication hooks');
  const getBridge=ctx.getGlGpsBridge;check(typeof getBridge==='function','native OpenGL bridge getter required');
  const canonical=[];require('../lib/snapshot/host-parts.js').registerHostParts({registry:{register:p=>canonical.push(p),state(){}},ctx,host,gdi,renderer});
  const part=canonical.find(p=>p.id==='renderer'),hashes=Object.fromEntries(toolFiles.map(f=>[f,sha(fs.readFileSync(f))]));
  const events=[],endpoints=[],installed={},bindings=[],accepted=new WeakMap(),used=new Set();
  let inRepaint=false,composed=false,closed=false,released=false,failure=null,graph=new Map(),acceptSequence=0;
  let cursor={publications:0,presentations:0,rendererSequence:renderer._immutablePublicationSequence||0,chain:'0'.repeat(64)};
  function bind(){
    const b=getBridge();if(!b)return;
    check(b instanceof Bridge&&Object.getPrototypeOf(b)===Bridge.prototype&&b.api==='gl-gps'&&
      b.options.getMemory()===ctx.getMemory()&&b.options.getExports()===(ctx.exports||ctx.instance?.exports),'native process OpenGL bridge');
    check(!b.nodeOwner&&!b.endpointReady&&!b.options.createNodeRenderOwner&&!b._useWorker()&&b.options.backend==='software'&&!b.options.createExecutor,
      'synchronous native software OpenGL boundary required');
    if(bindings.some(v=>v.b===b))return;
    const p=b.presenter;
    check(p instanceof Presenter&&Object.getPrototypeOf(p)===Presenter.prototype&&p._renderer()===renderer&&
      p.options.api==='gl-gps'&&!p.options.acceptFrame,'native OpenGL presenter');
    check(b.kick===Bridge.prototype.kick&&b._openLocal===Bridge.prototype._openLocal&&
      p.present===Presenter.prototype.present&&p._show===Presenter.prototype._show,'prewrapped OpenGL acceptance');
    let inKick=false,inPresent=false,current=null,pending=[],lastSequence=null;
    const executors=[];
    function bindExecutor(e){
      if(executors.some(v=>v.e===e))return;
      check(e instanceof Executor&&Object.getPrototypeOf(e)===Executor.prototype&&e.execute===Executor.prototype.execute&&
        e.options.getMemory()===ctx.getMemory()&&e.options.getExports()===(ctx.exports||ctx.instance?.exports),'native unwrapped software executor');
      const execute=function(rec){
        check(inKick&&this===e&&b.executor===e&&rec.ring===b.ring&&rec.ring.api===3&&rec.ring.word('api')===3&&
          rec.raw.buffer===ctx.getMemory()&&rec.ring.getBuffer()===ctx.getMemory()&&
          rec.raw.byteOffset===rec.ring.ringData+(rec.ring.readPos&(rec.ring.ringBytes-1)),
          'native consumed OpenGL record');
        check(!current,'nested OpenGL record');current=rec;
        try{return Executor.prototype.execute.call(this,rec);}finally{current=null;}
      };
      e.execute=execute;executors.push({e,execute,options:e.options,onPresent:e.options.onPresent});
    }
    const open=function(){const e=Bridge.prototype._openLocal.call(this);bindExecutor(e);return e;};
    const kick=function(...args){
      check(this===b&&!inKick,'nested/foreign OpenGL kick');inKick=true;pending=[];
      try{const r=Bridge.prototype.kick.apply(this,args);check(r===1,'incomplete native OpenGL drain');
        for(const v of pending){check(v.ring.errorCode===0&&!GS.seqBefore(v.ring.doneSeq,v.streamSequence),'uncompleted OpenGL PRESENT');accepted.set(v.canvas,v);}
        return r;
      }catch(e){failure=e;throw e;}finally{inKick=false;pending=[];}
    };
    const present=function(frame){
      check(this===p&&inKick&&current?.op===GS.OP.PRESENT&&!inPresent,'forged OpenGL acceptance');
      const f=current.fields;
      check(frame.presentSeq===current.seq&&frame.hwnd===f.surface&&frame.rt===f.rt&&frame.stamp===f.stamp&&
        frame.width===f.w&&frame.height===f.h&&frame.dstX===f.dst_x&&frame.dstY===f.dst_y,'OpenGL record/frame identity');
      check(lastSequence===null||GS.seqBefore(lastSequence,frame.presentSeq),'duplicate/stale OpenGL PRESENT');
      inPresent=true;try{return Presenter.prototype.present.call(this,frame);}finally{inPresent=false;}
    };
    const show=function(hwnd,surface,frame){
      check(this===p&&inPresent&&current,'forged OpenGL show');
      const r=Presenter.prototype._show.call(this,hwnd,surface,frame),win=renderer.windows[hwnd],layer=p.layer;
      // The original observer exposes the native instance through its exact
      // export facade so every crossing is observed. Preserve that live
      // object identity; requiring instanceof would reject the maintained O.
      check(win&&win.wasm?.exports===(ctx.exports||ctx.instance?.exports)&&win.wasmMemory?.buffer===ctx.getMemory()&&
        p.win===win&&layer===win._dxFrameLayer&&layer===win._gpuFrameLayer&&layer.canvas===surface&&
        layer.api==='gl-gps'&&layer.kind==='gpu','live OpenGL window/instance/layer');
      lastSequence=frame.presentSeq;
      pending.push({b,p,win,layer,canvas:surface,wasm:win.wasm,ring:current.ring,ringAddress:current.ring.addr,
        accepted:++acceptSequence,streamSequence:frame.presentSeq,cpuStamp:frame.stamp>>>0,rt:frame.rt,
        writeSequence:layer.writeSeq,recordSha256:sha(current.raw),pixelsSha256:sha(surface.getContext('2d').getImageData(0,0,surface.width,surface.height).data)});
      return r;
    };
    b.kick=kick;b._openLocal=open;p.present=present;p._show=show;
    bindings.push({b,p,kick,open,present,show,executors,options:b.options,pOptions:p.options,onPresent:p.options.onPresent});
    if(b.executor)bindExecutor(b.executor);
  }
  function valid(v){return !used.has(v.accepted)&&getBridge()===v.b&&v.b.layer===v.layer&&v.b.win===v.win&&!v.b.workerClosing&&!v.b.workerAsyncError&&
    !v.b.nodeOwner&&!v.b.endpointReady&&!v.b.executor?.closed&&v.ring===v.b.ring&&v.ring.errorCode===0&&
    !GS.seqBefore(v.ring.doneSeq,v.streamSequence)&&renderer.windows[v.win.hwnd]===v.win&&v.win.visible&&
    v.layer===v.win._dxFrameLayer&&v.layer===v.win._gpuFrameLayer&&v.layer.api==='gl-gps'&&v.layer.kind==='gpu'&&
    v.layer.canvas===v.canvas&&v.win.wasm===v.wasm&&v.wasm.exports===(ctx.exports||ctx.instance?.exports)&&
    v.win.wasmMemory.buffer===ctx.getMemory()&&v.layer.writeSeq===v.writeSequence&&
    typeof v.layer.stale==='function'&&!v.layer.stale()&&!v.layer.mergedIntoWindow;}
  const wrap=(n,make)=>{const f=make(renderer[n]);Object.defineProperty(renderer,n,{configurable:true,writable:true,value:f});installed[n]=f;};
  wrap('repaint',original=>function(...args){
    check(!closed,'closed display scope');if(inRepaint)return original.apply(this,args);
    bind();inRepaint=true;composed=false;graph=new Map();try{return original.apply(this,args);}catch(e){failure=e;throw e;}finally{inRepaint=false;}
  });
  wrap('_repaintOnce',original=>function(...args){check(inRepaint,'composition outside repaint');const r=original.apply(this,args);composed=true;return r;});
  wrap('observePresentationTransfer',original=>function(source,destination,geometry){
    check(inRepaint&&this._repainting,'transfer outside composition');
    const rect=geometry.length===2?[0,0,source.width,source.height,...geometry,source.width,source.height]:geometry.slice();
    check(rect.length===8&&rect.every(Number.isFinite),'transfer geometry');
    if(rect[2]>0&&rect[3]>0&&rect[6]>0&&rect[7]>0&&rect[4]<destination.width&&rect[5]<destination.height&&rect[4]+rect[6]>0&&rect[5]+rect[7]>0){
      const origins=new Map(graph.get(source)||[]),v=accepted.get(source);
      if(v&&valid(v))origins.set(v.accepted,{v,path:[]});
      const target=new Map(graph.get(destination)||[]);
      for(const [id,o] of origins)target.set(id,{v:o.v,path:[...o.path,rect]});graph.set(destination,target);
    }
    return original.call(this,source,destination,geometry);
  });
  wrap('observePresentationPublication',original=>function(display,sequence){
    if(!events.length&&!endpoints.length)cursor.rendererSequence=sequence-1;
    check(inRepaint&&composed&&this._repainting&&this._currentDisplayRecord?.display===display&&
      this._immutablePublicationSequence===sequence&&sequence===cursor.rendererSequence+1,'forged publication boundary');
    original.call(this,display,sequence);
    const canvas=display.output,bytes=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data,opengl=[];
    for(const {v,path} of (graph.get(canvas)||new Map()).values())if(valid(v)){
      const c=v.canvas,pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      check(sha(pixels)===v.pixelsSha256,'accepted OpenGL pixels changed before publication');
      opengl.push({hwnd:v.win.hwnd,api:'gl-gps',kind:'gpu',accepted:v.accepted,ring:v.ringAddress,
        streamSequence:v.streamSequence,cpuStamp:v.cpuStamp,rt:v.rt,writeSequence:v.writeSequence,recordSha256:v.recordSha256,
        width:c.width,height:c.height,pixelsSha256:sha(pixels),path});used.add(v.accepted);
    }
    const event={source:SOURCE,publication:cursor.publications+1,previous:cursor.chain,rendererSequence:sequence,
      width:canvas.width,height:canvas.height,pixelsSha256:sha(bytes),opengl};
    cursor={publications:event.publication,presentations:cursor.presentations+(opengl.length?1:0),rendererSequence:sequence,chain:sha(JSON.stringify(event))};
    events.push({...event,chain:cursor.chain});
  });
  function integrity(){check(!failure&&!released&&ctx.getGlGpsBridge===getBridge&&Object.entries(installed).every(([n,f])=>renderer[n]===f)&&
    bindings.every(v=>v.b.kick===v.kick&&v.b._openLocal===v.open&&v.p.present===v.present&&v.p._show===v.show&&v.b.options===v.options&&
      v.p.options===v.pOptions&&v.p.options.onPresent===v.onPresent&&v.executors.every(x=>x.e.execute===x.execute&&x.e.options===x.options&&x.e.options.onPresent===x.onPresent)),
    'publication/acceptance hook drift');check(Object.entries(hashes).every(([f,h])=>sha(fs.readFileSync(f))===h),'adapter/source drift');}
  function endpoint(batch,snapshot){
    integrity();bind();check(!closed&&endpoints.length<2,'closed/extra endpoint');
    const registered=registry.get('renderer');check(registered?.version===1&&registered.owner==='lib/snapshot/host-parts.js','canonical renderer part');
    const live=codec.digestEncoded(part.save()),saved=G.rendererState(snapshot);
    if(!events.length&&!endpoints.length)cursor.rendererSequence=saved.canonical.publicationSequence;
    check(live===codec.digestEncoded(registered.save())&&live===saved.canonical.sha256&&cursor.rendererSequence===saved.canonical.publicationSequence,'live/saved canonical endpoint');
    endpoints.push({batch,cursor:{...cursor},canonical:saved.canonical});return {...cursor};
  }
  function finish(){integrity();check(!closed&&endpoints.length===2&&equal(cursor,endpoints[1].cursor),'complete unchanged endpoints');
    const window=events.slice(endpoints[0].cursor.publications,endpoints[1].cursor.publications),report=audit(window,endpoints[0].cursor,endpoints[1].cursor);
    closed=true;const ledger={schemaVersion:1,mode:SOURCE,identity,toolSha256:hashes,endpoints,events:window,report};authored.set(ledger,sha(JSON.stringify(ledger)));return ledger;}
  function release(){integrity();check(closed,'finish before release');for(const n of names)delete renderer[n];for(const v of bindings){
    delete v.b.kick;delete v.b._openLocal;delete v.p.present;delete v.p._show;for(const x of v.executors)delete x.e.execute;
  }released=true;}
  bind();return {endpoint,finish,release};
}
module.exports={SOURCE,toolFiles,attach,audit,validateChain,authenticate};
