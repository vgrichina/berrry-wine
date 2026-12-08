'use strict';
// Passive ORIGINAL D3DIM GPS publication observer. Accepted GPU frames and
// compositor publications are separate streams; neither is a logical frame.
const fs=require('node:fs'),crypto=require('node:crypto'),{isDeepStrictEqual:equal}=require('node:util');
const {Win98Renderer}=require('../lib/renderer.js'),{Bridge}=require('../lib/d3dim-host.js');
const {Presenter}=require('../lib/gpu-stream-host.js');
const G=require('./perf-original-gdi-adapter.cjs'),codec=require('../lib/snapshot/codec.js');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const check=(v,m)=>{if(!v)throw Error('original D3DIM: '+m);};
const SOURCE='d3dim-completed-display-publications-v1',authored=new WeakMap();
const toolFiles=[__filename,require.resolve('./perf-original-gdi-adapter.cjs'),...['renderer.js','host-imports.js','d3dim-host.js','gpu-stream-host.js','snapshot/host-parts.js'].map(f=>require.resolve('../lib/'+f))];
const hashPattern=/^[a-f0-9]{64}$/;
const dimension=n=>Number.isSafeInteger(n)&&n>0&&n<=16384;
function audit(events,from,to){
  check(Array.isArray(events)&&events.length===to.publications-from.publications,'complete publication interval');
  let state={...from};
  for(const row of events){
    const {chain,...event}=row;
    check(event.source===SOURCE&&event.publication===state.publications+1&&event.previous===state.chain&&
      event.rendererSequence===state.rendererSequence+1&&chain===sha(JSON.stringify(event)),'publication chain/order');
    check(dimension(event.width)&&dimension(event.height)&&hashPattern.test(event.pixelsSha256),'complete published pixels');
    check(Array.isArray(event.d3dim)&&new Set(event.d3dim.map(s=>s.hwnd)).size===event.d3dim.length,'unique actual D3DIM sources');
    for(const s of event.d3dim)check(Number.isSafeInteger(s.hwnd)&&s.hwnd>0&&s.api==='d3dim-gps'&&s.kind==='gpu'&&
      Number.isSafeInteger(s.accepted)&&s.accepted>0&&Number.isSafeInteger(s.streamSequence)&&s.streamSequence>0&&s.streamSequence<=0xffffffff&&
      Number.isSafeInteger(s.cpuStamp)&&s.cpuStamp>=0&&s.cpuStamp<=0xffffffff&&dimension(s.width)&&dimension(s.height)&&
      hashPattern.test(s.pixelsSha256)&&Array.isArray(s.path)&&s.path.length>0&&s.path.every(p=>p.length===8&&p.every(Number.isFinite)&&p[2]>0&&p[3]>0&&p[6]>0&&p[7]>0),
      'accepted D3DIM source/transfer identity');
    state={publications:event.publication,presentations:state.presentations+(event.d3dim.length?1:0),rendererSequence:event.rendererSequence,chain};
  }
  check(equal(state,to),'publication cursor');
  return {source:SOURCE,presentations:to.presentations-from.presentations,publications:events.length,
    logicalGameFrames:null,physicalFPS:null,verification:'accepted-original-D3DIM-layer-to-completed-compositor-publication'};
}
function validateChain(ledger,boundaries,snapshots){
  check(ledger?.schemaVersion===1&&ledger.mode===SOURCE&&ledger.endpoints?.length===2,'explicit D3DIM ledger required');
  for(const [i,end] of ledger.endpoints.entries()){
    check(end.batch===boundaries[i].batch&&equal(end.cursor,boundaries[i].presentation.d3dim),'original boundary cursor');
    const saved=G.rendererState(snapshots[i]);
    check(equal(end.canonical,saved.canonical)&&end.cursor.rendererSequence===saved.canonical.publicationSequence,'canonical renderer endpoint');
  }
  const report=audit(ledger.events,ledger.endpoints[0].cursor,ledger.endpoints[1].cursor);
  check(equal(report,ledger.report),'publication report');return report;
}
// Hash chains authenticate continuity only. Measurement consumers must also
// authenticate the enclosing live original observer, and this unchanged live
// capability; JSON recovered from disk cannot mint a new measurement.
function authenticate(ledger){check(authored.get(ledger)===sha(JSON.stringify(ledger)),'unchanged live original D3DIM output required');return ledger;}
function attach({renderer,ctx,host,gdi,registry,identity}){
  check(renderer instanceof Win98Renderer&&Object.getPrototypeOf(renderer)===Win98Renderer.prototype&&ctx?.renderer===renderer&&host&&gdi,
    'actual original renderer/context required');
  const names=['repaint','_repaintOnce','observePresentationPublication','observePresentationTransfer'];
  check(names.every(n=>renderer[n]===Win98Renderer.prototype[n]),'prewrapped publication hooks');
  const getBridge=ctx.getD3dimBridge;check(typeof getBridge==='function','native D3DIM bridge getter required');
  const canonical=[];require('../lib/snapshot/host-parts.js').registerHostParts({registry:{register:p=>canonical.push(p),state(){}},ctx,host,gdi,renderer});
  const part=canonical.find(p=>p.id==='renderer'),hashes=Object.fromEntries(toolFiles.map(f=>[f,sha(fs.readFileSync(f))]));
  const events=[],endpoints=[],installed={},bindings=[],accepted=new WeakMap();
  let inRepaint=false,composed=false,closed=false,released=false,failure=null,graph=new Map(),acceptSequence=0;
  let cursor={publications:0,presentations:0,rendererSequence:renderer._immutablePublicationSequence||0,chain:'0'.repeat(64)};
  function bind(){
    const b=getBridge();if(!b)return;
    check(b instanceof Bridge&&Object.getPrototypeOf(b)===Bridge.prototype&&b.api==='d3dim-gps'&&
      b.options.getMemory()===ctx.getMemory()&&b.options.getExports()===(ctx.exports||ctx.instance?.exports),'native process D3DIM bridge');
    const p=b.presenter;check(p.options.acceptFrame===b.options.acceptFrame&&typeof p.options.acceptFrame==='function'&&p instanceof Presenter&&Object.getPrototypeOf(p)===Presenter.prototype&&p._renderer()===renderer,'native D3DIM presenter');
    if(bindings.some(v=>v.b===b))return;
    check(p.present===Presenter.prototype.present&&p._show===Presenter.prototype._show,'prewrapped D3DIM acceptance');
    let inPresent=false;
    const present=function(frame){check(!inPresent,'nested D3DIM acceptance');inPresent=true;try{return Presenter.prototype.present.call(this,frame);}finally{inPresent=false;}};
    const show=function(hwnd,surface,frame){
      check(inPresent&&this===p,'forged D3DIM acceptance');
      const result=Presenter.prototype._show.call(this,hwnd,surface,frame),win=renderer.windows[hwnd],layer=p.layer;
      if(win&&p.win===win&&layer===win._dxFrameLayer&&layer===win._gpuFrameLayer&&layer.canvas===surface&&
        layer.api==='d3dim-gps'&&layer.kind==='gpu'&&layer.d3dimWindow===win&&layer.d3dimInstance===win.wasm&&
        Number.isSafeInteger(frame.presentSeq)&&frame.presentSeq>0&&layer.d3dimPresentSeq===frame.presentSeq){
        accepted.set(surface,{b,p,win,layer,canvas:surface,wasm:win.wasm,accepted:++acceptSequence,streamSequence:frame.presentSeq,cpuStamp:frame.stamp>>>0});
      }
      return result;
    };
    p.present=present;p._show=show;bindings.push({b,p,present,show,options:p.options,acceptFrame:p.options.acceptFrame,onPresent:p.options.onPresent});
  }
  function valid(v){return getBridge()===v.b&&v.b.layer===v.layer&&v.b.win===v.win&&!v.b.workerClosing&&!v.b.workerAsyncError&&!v.b.endpoint?.closed&&
    renderer.windows[v.win.hwnd]===v.win&&v.win.visible&&v.layer===v.win._dxFrameLayer&&v.layer===v.win._gpuFrameLayer&&
    v.layer.api==='d3dim-gps'&&v.layer.kind==='gpu'&&v.layer.canvas===v.canvas&&v.layer.d3dimWindow===v.win&&v.win.wasm===v.wasm&&v.layer.d3dimInstance===v.wasm&&v.layer.d3dimPresentSeq===v.streamSequence&&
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
      for(const [id,o] of origins)target.set(id,{v:o.v,path:[...o.path,rect]});
      graph.set(destination,target);
    }
    return original.call(this,source,destination,geometry);
  });
  wrap('observePresentationPublication',original=>function(display,sequence){
    check(inRepaint&&composed&&this._repainting&&this._currentDisplayRecord?.display===display&&
      this._immutablePublicationSequence===sequence&&sequence===cursor.rendererSequence+1,'forged publication boundary');
    original.call(this,display,sequence);
    const canvas=display.output,bytes=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    const d3dim=[];
    for(const {v,path} of (graph.get(canvas)||new Map()).values())if(valid(v)){
      const c=v.canvas,pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      d3dim.push({hwnd:v.win.hwnd,api:'d3dim-gps',kind:'gpu',accepted:v.accepted,streamSequence:v.streamSequence,cpuStamp:v.cpuStamp,
        width:c.width,height:c.height,pixelsSha256:sha(pixels),path});
    }
    const event={source:SOURCE,publication:cursor.publications+1,previous:cursor.chain,rendererSequence:sequence,
      width:canvas.width,height:canvas.height,pixelsSha256:sha(bytes),d3dim};
    cursor={publications:event.publication,presentations:cursor.presentations+(d3dim.length?1:0),rendererSequence:sequence,chain:sha(JSON.stringify(event))};
    events.push({...event,chain:cursor.chain});
  });
  function integrity(){check(!failure&&!released&&ctx.getD3dimBridge===getBridge&&Object.entries(installed).every(([n,f])=>renderer[n]===f)&&
    bindings.every(v=>v.p.present===v.present&&v.p._show===v.show&&v.p.options===v.options&&v.p.options.acceptFrame===v.acceptFrame&&v.p.options.onPresent===v.onPresent),'publication/acceptance hook drift');
    check(Object.entries(hashes).every(([f,h])=>sha(fs.readFileSync(f))===h),'adapter/source drift');}
  function endpoint(batch,snapshot){
    integrity();bind();check(!closed&&endpoints.length<2,'closed/extra endpoint');
    const registered=registry.get('renderer');check(registered?.version===1&&registered.owner==='lib/snapshot/host-parts.js','canonical renderer part');
    const live=codec.digestEncoded(part.save()),saved=G.rendererState(snapshot);
    check(live===codec.digestEncoded(registered.save())&&live===saved.canonical.sha256&&cursor.rendererSequence===saved.canonical.publicationSequence,'live/saved canonical endpoint');
    endpoints.push({batch,cursor:{...cursor},canonical:saved.canonical});return {...cursor};
  }
  function finish(){integrity();check(!closed&&endpoints.length===2&&equal(cursor,endpoints[1].cursor),'complete unchanged endpoints');
    const window=events.slice(endpoints[0].cursor.publications,endpoints[1].cursor.publications),report=audit(window,endpoints[0].cursor,endpoints[1].cursor);
    closed=true;const ledger={schemaVersion:1,mode:SOURCE,identity,toolSha256:hashes,endpoints,events:window,report};authored.set(ledger,sha(JSON.stringify(ledger)));return ledger;}
  function release(){integrity();check(closed,'finish before release');for(const n of names)delete renderer[n];for(const v of bindings){delete v.p.present;delete v.p._show;}released=true;}
  bind();
  return {endpoint,finish,release};
}
module.exports={SOURCE,toolFiles,attach,audit,validateChain,authenticate};
