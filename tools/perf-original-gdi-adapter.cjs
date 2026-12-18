'use strict';
// ORIGINAL completed publications only. No rendering, guest calls, recorder
// changes or replay rerasterization. Disk hashes are integrity, not authority:
// admission also requires the unchanged live original observer capability.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const A=require('../lib/gdi-display-audit.js'),codec=require('../lib/snapshot/codec.js');
const F=require('../lib/snapshot/format.js'),{Win98Renderer}=require('../lib/renderer.js');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const check=(v,m)=>{if(!v)throw Error('original GDI: '+m);};
const toolFiles=[__filename,require.resolve('../lib/gdi-display-audit.js'),require.resolve('../lib/renderer.js'),
  require.resolve('../lib/snapshot/host-parts.js')];
const cursor=s=>{const {pixels,transfers,...rest}=s;return rest;};
function rendererState(snapshot){
  const found=F.readSnapshot(snapshot).filter(c=>c.tag==='HOST'&&c.id==='renderer');
  check(found.length===1,'unique canonical renderer HOST required');
  const b=found[0].data,z=b.indexOf(0);check(z>0&&JSON.parse(b.subarray(0,z)).v===1,'canonical renderer version 1 required');
  const encoded=F.decodeHost(b.subarray(z+1));
  const data=codec.decode(encoded.json,encoded.blobs,{revive:t=>t});
  const state=data._gdiDisplayAudit;
  if(state){check(state.pixels instanceof Uint8Array&&state.pixels.length===state.width*state.height*4&&
    sha(state.pixels)===state.pixelsHash,'canonical renderer pixels/cursor mismatch');}
  return {canonical:{id:'renderer',version:1,sha256:codec.digestEncoded(encoded),
      publicationSequence:data._immutablePublicationSequence||0},
    cursor:state?cursor(state):{...A.INITIAL}};
}
function validateChain(gdi,boundaries,snapshots){
  check(gdi?.schemaVersion===1&&gdi.mode==='live-original-renderer-publications-v1'&&gdi.endpoints?.length===2,
    'explicit original renderer protocol required');
  const [from,to]=gdi.endpoints;
  check(Array.isArray(gdi.events)&&gdi.events.length===to.cursor.publications-from.cursor.publications,
    'complete unfiltered publication interval required');
  for(const [i,e] of gdi.events.entries()){
    check(e.publication===from.cursor.publications+i+1&&Number.isSafeInteger(e.rendererSequence)&&
      e.rendererSequence===from.canonical.publicationSequence+i+1,
      'publication order/renderer sequence');
    check(!e.dx&&!e.gpu&&e.sources.every(s=>s.directDraw===false),'mixed DX/GPU display excluded');
  }
  const report=A.audit(gdi.events,from.cursor,to.cursor);
  check(report.mixed===0,'mixed display excluded');
  check(to.canonical.publicationSequence-from.canonical.publicationSequence===report.publications,
    'missing canonical renderer publications');
  for(const [i,end] of gdi.endpoints.entries()){
    check(end.batch===boundaries[i].batch&&equal(end.cursor,boundaries[i].presentation.gdiDisplay),
      'original boundary cursor drift');
    const saved=rendererState(snapshots[i]);
    check(equal(end.canonical,saved.canonical)&&equal(end.cursor,saved.cursor),'canonical renderer endpoint drift');
    check(Object.values(boundaries[i].presentation.rows).every(r=>r.frameEnds===0),'GDI mixed DirectX counters');
  }
  check(equal(report,gdi.report),'ledger report mismatch');return report;
}
function attach({renderer,ctx,host,gdi,registry,instances,identity}){
  check(renderer instanceof Win98Renderer&&Object.getPrototypeOf(renderer)===Win98Renderer.prototype,
    'actual original Win98Renderer required');
  check(ctx?.renderer===renderer&&host&&gdi,'actual renderer host context required');
  const names=['repaint','_repaintOnce','observePresentationPublication','observePresentationTransfer'];
  check(names.every(n=>renderer[n]===Win98Renderer.prototype[n]),'prewrapped/forged publication hooks');
  // Generate a second canonical serializer through the existing production
  // factory; compare it to BOTH the registered part and saved HOST bytes.
  const canonical=[];
  require('../lib/snapshot/host-parts.js').registerHostParts({registry:{register:p=>canonical.push(p),state(){}},ctx,host,gdi,renderer});
  const part=canonical.find(p=>p.id==='renderer');
  const events=[],endpoints=[];let inRepaint=false,composed=false,closed=false;
  const hashes=Object.fromEntries(toolFiles.map(f=>[f,sha(fs.readFileSync(f))]));
  const read=A.install(renderer,{instances,emit:e=>{check(inRepaint&&composed&&!closed,'publication outside original compositor');events.push(structuredClone(e));}});
  const installed={};
  function wrap(name,make){const fn=make(renderer[name]);Object.defineProperty(renderer,name,{configurable:true,writable:true,value:fn});installed[name]=fn;}
  wrap('repaint',original=>function(...args){
    check(!closed,'closed original display scope');
    if(inRepaint)return original.apply(this,args);
    inRepaint=true;composed=false;try{return original.apply(this,args);}finally{inRepaint=false;}
  });
  wrap('_repaintOnce',original=>function(...args){check(inRepaint,'composition outside original repaint');const result=original.apply(this,args);composed=true;return result;});
  wrap('observePresentationPublication',original=>function(display,sequence){
    check(inRepaint&&composed&&this._repainting&&this._currentDisplayRecord?.display===display&&
      this._immutablePublicationSequence===sequence,'forged publication boundary');return original.call(this,display,sequence);
  });
  installed.observePresentationTransfer=renderer.observePresentationTransfer;
  function integrity(){
    check(!closed&&Object.entries(installed).every(([n,f])=>renderer[n]===f),'publication hook drift/closed scope');
    check(Object.entries(hashes).every(([f,h])=>sha(fs.readFileSync(f))===h),'renderer adapter/source drift');
    check(events.length===read().publications,'missing original renderer publications');
    A.audit(events,A.INITIAL,read());
  }
  function endpoint(batch,snapshot){
    integrity();check(endpoints.length<2,'extra renderer endpoint');
    const registered=registry.get('renderer');
    check(registered?.version===1&&registered.owner==='lib/snapshot/host-parts.js',
      'production canonical renderer part required');
    const live=codec.digestEncoded(part.save());
    check(live===codec.digestEncoded(registered.save()),'registered renderer is not canonical live state');
    const saved=rendererState(snapshot),at=read();
    check(saved.canonical.sha256===live&&equal(saved.cursor,at),'live renderer/saved canonical endpoint drift');
    endpoints.push({batch,cursor:at,canonical:saved.canonical});return structuredClone(at);
  }
  function finish(){
    integrity();check(endpoints.length===2&&equal(read(),endpoints[1].cursor),'renderer changed after end endpoint');
    const [from,to]=endpoints,window=events.slice(from.cursor.publications,to.cursor.publications);
    const report=A.audit(window,from.cursor,to.cursor);closed=true;
    return {schemaVersion:1,mode:'live-original-renderer-publications-v1',identity,toolSha256:hashes,
      endpoints,events:window,report};
  }
  function release(){
    check(closed,'finish display observation before release');
    // Return the ordinary renderer to its production hooks for normal guest
    // shutdown. No further publications can enter the sealed observation.
    for(const n of names)delete renderer[n];
  }
  return {endpoint,finish,release};
}
module.exports={attach,validateChain,rendererState,toolFiles};

// GDI-only request loader. The full compressed consumer contract below is
// retained explicitly: only the DX-vs-GDI denominator branch differs. The
// frozen legacy consumer stays read-only and continues to reject this kind.
const C=require('./perf-compressed-endpoint-consumer.cjs'),Q=require('./perf-crossbuild-qualify.cjs');
const S=require('./wasm-replay/wasm-sigs.js'),L=require('./wasm-replay/log-format.js');
const read=f=>f.endsWith('.gz')?require('./perf-proof-storage.cjs').read(f):JSON.parse(fs.readFileSync(f,'utf8'));
const audit=C.audit;
function loadRequest(request,liveOriginal) {
  require('./perf-original-observer.cjs').authenticate(liveOriginal);
  check(request?.schemaVersion===1&&request.kind==='compressed-gdi-endpoint-request','request type');
  const loaded=require('./perf-suite.js').loadRecipe(request.recipeDirectory), {recipe:r,artifacts:a}=loaded;
  check(r.replayTransport&&!loaded.qualification,'original compressed recipe required');
  const e=read(a.evidence), base=loaded.directory;
  const pinned=artifact=>{
    check(e.logs.filter(x=>equal(x,artifact)).length===1,'unique original evidence pin required');
    // loadRecipe already verified every log's containment and SHA; repeat it
    // here rather than depend on its private verifyArtifact implementation.
    check(artifact&&typeof artifact.path==='string'&&!path.isAbsolute(artifact.path)&&!artifact.path.includes('\\')&&
      !artifact.path.split('/').includes('..'),'unsafe original artifact path');
    const root=fs.realpathSync(base),file=fs.realpathSync(path.join(root,artifact.path));
    check(file.startsWith(root+path.sep)&&fs.statSync(file).isFile()&&sha(fs.readFileSync(file))===artifact.sha256,'original artifact drift');return file;
  };
  const files=Object.fromEntries(['sourceBase','endSnapshot','sourceManifest','hostSchema','originalObservation','boundaryLog'].map(k=>[k,pinned(request[k])]));
  const source=fs.readFileSync(files.sourceBase), wasm=fs.readFileSync(a.wasm);
  check(require('../lib/snapshot/wasm-state.js').prepareModuleBytes(source).equals(wasm),'exact original snapshot twin required');
  const start=Q.snapshot(a.snapshot,source,true), end=Q.snapshot(files.endSnapshot,source,true);
  const host=read(files.hostSchema), codec=require('../lib/snapshot/codec.js');
  check(host.schemaVersion===1&&Array.isArray(host.parts)&&host.parts.length>0&&new Set(host.parts.map(p=>p.id)).size===host.parts.length&&
    host.parts.every(p=>typeof p.id==='string'&&Number.isSafeInteger(p.version)&&p.version>0),'canonical host-part descriptors');
  const ids=host.parts.map(p=>p.id), schema=codec.digest(host.parts.map(p=>[p.id,p.version]));
  const F=require('../lib/snapshot/format.js');
  for(const [s,f] of [[start,a.snapshot],[end,files.endSnapshot]]){
    check(s.meta.schema===schema&&equal(s.meta.parts,ids),'canonical host schema/parts mismatch');
    const chunks=F.readSnapshot(f).filter(c=>c.tag==='HOST');
    for(const part of host.parts){const c=chunks.filter(c=>c.id===part.id);check(c.length===1,'host part uniqueness');const z=c[0].data.indexOf(0);
      check(z>0&&JSON.parse(c[0].data.subarray(0,z)).v===part.version,'host part version');F.decodeHost(c[0].data.subarray(z+1));}
  }
  check(start.meta.batch===r.work.startBatch&&end.meta.batch===r.work.endBatch&&equal(start.meta.fingerprint,end.meta.fingerprint)&&
    equal(start.meta.instances,end.meta.instances),'original endpoint batch/fingerprint/instances');
  const original=read(files.originalObservation);
  check(equal(original,liveOriginal),'live original capability/artifact mismatch');
  const p=original.producer,g=p?.gdi,id=g?.identity;
  check(Array.isArray(p?.sources)&&p.sources.every(s=>sha(fs.readFileSync(s.path))===s.sha256),
    'stale original host/source evidence');
  check(id?.schemaVersion===1&&typeof id.session==='string'&&id.session.length===36&&
    equal(id.input,p.input)&&equal(id.sources,p.sources)&&id.sourceSha256===p.sourceSha256&&
    id.wasmSha256===p.wasmSha256&&id.startBatch===r.work.startBatch&&id.endBatch===r.work.endBatch,
    'display/original identity mismatch');
  check(equal(Object.keys(g.toolSha256).sort(),toolFiles.slice().sort())&&
    Object.entries(g.toolSha256).every(([f,h])=>sha(fs.readFileSync(f))===h),'display adapter/source identity');
  const gl=S.parse(wasm).globals.filter(g=>g.mutable), baseGl=S.parse(source).globals.filter(g=>g.mutable);
  check(original.schemaVersion===1&&original.kind==='original-full-state-observation'&&original.inputSha256===r.input.sha256,'original observation/input identity');
  const endpoints=original.endpoints;
  check(endpoints?.length===2,'both original endpoints required');
  for(const [n,s] of [start,end].entries()){
    const b=endpoints[n];check(b.batch===s.meta.batch&&b.memorySha256===s.memorySha256&&b.rows?.length===s.globals.length&&
      b.rows.length===s.meta.instances.length&&b.memoryBytes>0,'original full memory/instance endpoint');
    for(const [i,row] of b.rows.entries()){
      check(row.instance===i&&row.globals?.length===gl.length&&s.globals[i].length===baseGl.length,'every original mutable global required');
      for(const [j,g] of gl.entries()){
        const v=row.globals[j], idx=baseGl.findIndex(x=>x.index===g.index);
        check(v.index===g.index&&v.type===g.type&&equal(v.words,L.valueWords(g.type,idx<0?0:s.globals[i][idx])),'original global words mismatch');
      }
    }
  }
  const manifest=read(files.sourceManifest), paths=manifest.map(p=>p.path);
  check(new Set(paths).size===paths.length&&['host.js','test/run.js','lib/snapshot/session.js'].every(p=>paths.includes(p))&&
    manifest.every(p=>typeof p.path==='string'&&/^[a-f0-9]{64}$/.test(p.sha256)),'original host source manifest');
  const boundaries=fs.readFileSync(files.boundaryLog,'utf8').split('\n').filter(l=>l.startsWith('[replay-boundary] ')).map(l=>JSON.parse(l.slice(18)));
  check(boundaries.length===2,'original boundary pair');
  const clock=Q.getterGlobal(wasm,'get_tick_count'), present=Q.getterGlobal(wasm,'get_present_frame_ends');
  let presentations=0;
  for(const [n,b] of boundaries.entries()){
    check(b.batch===endpoints[n].batch&&b.guestMilliseconds===[start,end][n].hostClock.publishedMilliseconds&&
      b.presentation?.guestMs===b.guestMilliseconds&&b.presentation.logical===null,'original host clock boundary');
    const rows={};for(const [i,instance] of start.meta.instances.entries()){
      check(instance.kind===(i?'coop':'main')&&Number.isSafeInteger(instance.tid)&&instance.tid>=0&&(i||instance.tid===0),'instance denominator identity');
      const id=i?'T'+instance.tid:'main';check(!Object.hasOwn(rows,id),'duplicate thread denominator');
      rows[id]={frameEnds:endpoints[n].rows[i].globals.find(g=>g.index===present).words[0]>>>0};
    }
    check(equal(rows,b.presentation.rows),'all-instance presentation boundary');
  }
  for(let i=0;i<endpoints[0].rows.length;i++){
    const first=endpoints[0].rows[i].globals.find(g=>g.index===present).words[0]>>>0;
    const last=endpoints[1].rows[i].globals.find(g=>g.index===present).words[0]>>>0;
    check(last>=first,'presentation counter reversal');presentations+=last-first;
  }
  const display=validateChain(original.producer.gdi,boundaries,[a.snapshot,files.endSnapshot]);
  check(presentations===0&&boundaries[1].guestMilliseconds-boundaries[0].guestMilliseconds===r.work.guestMilliseconds&&
    display.gdiDisplayChanges>0&&display.gdiDisplayChanges===r.work.presentedFrames,'original GDI duration/presentation denominator');
  const parsed=audit(a.replay,wasm,r.replayTransport.maxSegmentBytes), expected=e.replayWindow;
  for(const k of ['counts','hash','firstMark','lastMark','runCalls'])check(equal(parsed[k],expected?.[k]),'original audit '+k+' mismatch');
  check(parsed.firstMark===r.work.startBatch&&parsed.lastMark===r.work.endBatch&&parsed.runCalls===r.work.replayCalls&&
    endpoints.every(b=>b.memoryBytes===parsed.memoryBytes),'fixed work/full memory size mismatch');
  check(equal(parsed.inputCoverage,original.inputCoverage),'original input coverage mismatch');
  // The live producer and native consumer already implement these distinct
  // complete crossing grammars. Endpoint memory SHA, every global, live
  // capability, independent input coverage and exact native chain equality
  // remain mandatory for each grammar.
  const c=original.crossings;check(['compressed-full-crossings-sha256-v1','compressed-full-block-crossings-sha256-v1','compressed-full-block-packed-crossings-sha256-v1'].includes(c?.encoding)&&c.events===2*(parsed.counts.xcalls+parsed.counts.icalls)&&/^[a-f0-9]{64}$/.test(c.sha256),'complete original crossings proof');
  return {loaded,files,original,parsed,clock,present,identities:{recipeSha256:loaded.recipeSha256,
    ...Object.fromEntries(Object.entries(files).map(([k,f])=>[k,sha(fs.readFileSync(f))]))}};
}

module.exports.loadRequest=loadRequest;
