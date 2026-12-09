'use strict';

// Completed ORIGINAL compositor publications with a DirectDraw source that
// actually participated in composition. Guest pacing counters alone, MARKs,
// uploads, snapshots and GDI-only display changes cannot mint these events.
const fs=require('node:fs'),crypto=require('node:crypto'),{isDeepStrictEqual:equal}=require('node:util');
const {Win98Renderer}=require('../lib/renderer.js');
const G=require('./perf-original-gdi-adapter.cjs'),codec=require('../lib/snapshot/codec.js');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const check=(v,m)=>{if(!v)throw Error('original DirectDraw: '+m);};
const SOURCE='directdraw-completed-display-publications-v1';
const toolFiles=[__filename,require.resolve('./perf-original-gdi-adapter.cjs'),require.resolve('../lib/renderer.js'),
  require.resolve('../lib/host-imports.js'),require.resolve('../lib/snapshot/host-parts.js'),require.resolve('../lib/gdi-display-audit.js')];
function audit(events,from,to){
  let state={...from};
  check(events.length===to.publications-from.publications,'complete publication interval');
  for(const row of events){
    const {chain,...event}=row;
    check(event.source===SOURCE&&event.publication===state.publications+1&&event.previous===state.chain&&
      event.rendererSequence===state.rendererSequence+1&&chain===sha(JSON.stringify(event)),'publication chain/order');
    check(Array.isArray(event.directDraw)&&event.directDraw.every(s=>Number.isSafeInteger(s.hwnd)&&s.hwnd>0&&
      ['canonical-directdraw','directdraw-frame-layer'].includes(s.kind)),'actual DirectDraw source identity');
    check(event.width>0&&event.height>0&&/^[a-f0-9]{64}$/.test(event.pixelsSha256),'complete published pixels');
    state={publications:event.publication,presentations:state.presentations+(event.directDraw.length?1:0),
      rendererSequence:event.rendererSequence,chain};
  }
  check(equal(state,to),'publication cursor');
  return {source:SOURCE,presentations:to.presentations-from.presentations,publications:events.length,
    logicalGameFrames:null,physicalFPS:null,verification:'original-compositor-publications; no replay rerasterization'};
}
function validateChain(ledger,boundaries,snapshots){
  check(ledger?.schemaVersion===1&&ledger.mode===SOURCE&&ledger.endpoints?.length===2,'explicit DirectDraw ledger required');
  for(const [i,end] of ledger.endpoints.entries()){
    check(end.batch===boundaries[i].batch&&equal(end.cursor,boundaries[i].presentation.directDraw),'original boundary cursor');
    const saved=G.rendererState(snapshots[i]);
    check(equal(end.canonical,saved.canonical)&&end.cursor.rendererSequence===saved.canonical.publicationSequence,'canonical renderer endpoint');
  }
  const report=audit(ledger.events,ledger.endpoints[0].cursor,ledger.endpoints[1].cursor);
  check(equal(report,ledger.report),'publication report');return report;
}
function attach({renderer,ctx,host,gdi,registry,identity}){
  check(renderer instanceof Win98Renderer&&Object.getPrototypeOf(renderer)===Win98Renderer.prototype&&ctx?.renderer===renderer&&host&&gdi,
    'actual original renderer/context required');
  const names=['repaint','_repaintOnce','observePresentationPublication','observePresentationTransfer'];
  check(names.every(n=>renderer[n]===Win98Renderer.prototype[n]),'prewrapped publication hooks');
  const canonical=[];require('../lib/snapshot/host-parts.js').registerHostParts({registry:{register:p=>canonical.push(p),state(){}},ctx,host,gdi,renderer});
  const part=canonical.find(p=>p.id==='renderer');
  const hashes=Object.fromEntries(toolFiles.map(f=>[f,sha(fs.readFileSync(f))]));
  let inRepaint=false,composed=false,closed=false,released=false,copyFailure=null,transfers=[];
  let cursor={publications:0,presentations:0,rendererSequence:renderer._immutablePublicationSequence||0,chain:'0'.repeat(64)};
  const events=[],endpoints=[],installed={};
  const fallback=gdi.fallbackObservation,priorCopy=fallback?.copy;
  check(fallback&&priorCopy===null,'unwrapped native DirectDraw fallback observer');
  const onCopy=row=>{
    try{
    check(row.source==='selected-fallback'&&row.memory===ctx.getMemory()&&row.window===renderer.windows[row.hwnd]&&
      row.layer===row.window?._dxFrameLayer&&row.destination===row.layer?.canvas,'actual DirectDraw fallback copy');
    const receipt=row.layer.directDrawCopy;
    if(row.copied)check(equal(receipt,{source:'selected-fallback',hwnd:row.hwnd,slot:row.surface.slot,
      allocationGeneration:row.allocationGeneration,copyGeneration:row.copyGeneration}),'selected copy receipt');
    else check(!receipt,'empty clip retained copy receipt');
    }catch(e){copyFailure=e;throw e;}
  };
  fallback.copy=onCopy;
  const wrap=(name,make)=>{const fn=make(renderer[name]);Object.defineProperty(renderer,name,{configurable:true,writable:true,value:fn});installed[name]=fn;};
  wrap('repaint',original=>function(...args){
    check(!closed,'closed display scope');if(inRepaint)return original.apply(this,args);
    inRepaint=true;composed=false;transfers=[];try{return original.apply(this,args);}finally{inRepaint=false;}
  });
  wrap('_repaintOnce',original=>function(...args){check(inRepaint,'composition outside repaint');const r=original.apply(this,args);composed=true;return r;});
  wrap('observePresentationTransfer',original=>function(source,...args){
    check(inRepaint,'transfer outside composition');
    const p=source?._waCanonicalPresentation;
    if(p?.directDraw&&p.targetHwnd&&gdi.surfacePresentations.get(p.id)===p)
      transfers.push({hwnd:p.targetHwnd,kind:'canonical-directdraw'});
    // The host records this only at the actual copy. Renderer snapshots keep
    // it on the owning layer; old snapshots without it remain unknown. Do not
    // infer a receipt from current slot counters or pixel equality.
    for(const win of Object.values(this.windows)){
      const layer=win?._dxFrameLayer,copy=layer?.directDrawCopy;
      if(win.visible&&layer?.canvas===source&&copy){
        check(copy.source==='selected-fallback'&&copy.hwnd===win.hwnd&&
          Number.isSafeInteger(copy.slot)&&copy.slot>=0&&
          Number.isSafeInteger(copy.allocationGeneration)&&copy.allocationGeneration>=0&&
          Number.isSafeInteger(copy.copyGeneration)&&copy.copyGeneration>0,'layer copy receipt');
        transfers.push({hwnd:copy.hwnd,kind:'directdraw-frame-layer',slot:copy.slot,
          allocationGeneration:copy.allocationGeneration,copyGeneration:copy.copyGeneration});
      }
    }
    return original.call(this,source,...args);
  });
  wrap('observePresentationPublication',original=>function(display,sequence){
    if(!events.length&&!endpoints.length)cursor.rendererSequence=sequence-1;
    check(inRepaint&&composed&&this._repainting&&this._currentDisplayRecord?.display===display&&
      this._immutablePublicationSequence===sequence&&sequence===cursor.rendererSequence+1,'forged publication boundary');
    original.call(this,display,sequence);
    const canvas=display.output,bytes=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    const directDraw=[...new Map(transfers.map(v=>[v.hwnd+':'+v.kind,v])).values()];
    const event={source:SOURCE,publication:cursor.publications+1,previous:cursor.chain,rendererSequence:sequence,
      width:canvas.width,height:canvas.height,pixelsSha256:sha(bytes),directDraw};
    cursor={publications:event.publication,presentations:cursor.presentations+(directDraw.length?1:0),rendererSequence:sequence,chain:sha(JSON.stringify(event))};
    events.push({...event,chain:cursor.chain});
  });
  function integrity(){check(!copyFailure&&!released&&fallback.copy===onCopy&&Object.entries(installed).every(([n,f])=>renderer[n]===f),'publication hook drift');
    check(Object.entries(hashes).every(([f,h])=>sha(fs.readFileSync(f))===h),'adapter/source drift');}
  function endpoint(batch,snapshot){
    integrity();check(!closed&&endpoints.length<2,'closed/extra endpoint');
    const registered=registry.get('renderer');check(registered?.version===1&&registered.owner==='lib/snapshot/host-parts.js','canonical renderer part');
    const live=codec.digestEncoded(part.save()),saved=G.rendererState(snapshot);
    if(!events.length&&!endpoints.length)cursor.rendererSequence=saved.canonical.publicationSequence;
    check(live===codec.digestEncoded(registered.save())&&live===saved.canonical.sha256&&cursor.rendererSequence===saved.canonical.publicationSequence,'live/saved canonical endpoint');
    endpoints.push({batch,cursor:{...cursor},canonical:saved.canonical});return {...cursor};
  }
  function finish(){integrity();check(!closed&&endpoints.length===2&&equal(cursor,endpoints[1].cursor),'complete unchanged endpoints');
    const window=events.slice(endpoints[0].cursor.publications,endpoints[1].cursor.publications),report=audit(window,endpoints[0].cursor,endpoints[1].cursor);
    closed=true;return {schemaVersion:1,mode:SOURCE,identity,toolSha256:hashes,endpoints,events:window,report};}
  function release(){integrity();check(closed,'finish before release');for(const n of names)delete renderer[n];fallback.copy=priorCopy;released=true;}
  return {endpoint,finish,release};
}
module.exports={SOURCE,toolFiles,attach,audit,validateChain};
