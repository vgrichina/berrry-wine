'use strict';
// Explicit qualification ONLY. No measurement receipt or raw admission change.
const fs=require('node:fs'),crypto=require('node:crypto'),{isDeepStrictEqual:equal}=require('node:util');
const C=require('./perf-compressed-endpoint-consumer.cjs');
const cp=require('node:child_process');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const check=(v,m)=>{if(!v)throw Error('compressed projection: '+m);};
function sameSourceManifest(sources,manifest){
  const path=require('node:path');
  if(!Array.isArray(sources)||!Array.isArray(manifest)||sources.length!==manifest.length)return false;
  const anchor=manifest.findIndex(v=>v.path==='host.js');
  if(anchor<0||typeof sources[anchor]?.path!=='string'||!path.isAbsolute(sources[anchor].path)||path.basename(sources[anchor].path)!=='host.js')return false;
  const root=path.dirname(sources[anchor].path);
  return sources.every((v,i)=>typeof v.path==='string'&&path.isAbsolute(v.path)&&
    typeof manifest[i].path==='string'&&v.sha256===manifest[i].sha256&&
    path.resolve(v.path)===path.resolve(root,manifest[i].path));
}
const G=require('./perf-original-gdi-adapter.cjs');
const load=(request,originalObservation)=>request?.kind==='compressed-gdi-endpoint-request'?
  G.loadRequest(request,originalObservation):C.loadRequest(request);
async function qualifyNative(options){
  const {engine}=options;check(['d8','sm'].includes(engine),'native engine');
  const executable=fs.realpathSync(options.executable),magic=Buffer.alloc(4),fd=fs.openSync(executable,'r');
  try{fs.readSync(fd,magic,0,4,0);}finally{fs.closeSync(fd);}
  check(magic.toString('hex')==='7f454c46'||['cffaedfe','feedfacf'].includes(magic.toString('hex')),'actual native engine binary');
  const executableSha256=sha(fs.readFileSync(executable)),adapterSha256=sha(fs.readFileSync(__filename));
  const version=cp.spawnSync(executable,['--version'],{encoding:'utf8',timeout:5000,maxBuffer:65536});
  check(!version.error&&version.status===0&&version.signal===null,'native version query closure');
  const text=version.stdout.trim();check(engine==='d8'?/^V8 version [0-9]/.test(text):/^JavaScript-C[0-9]/.test(text),'native engine family/version');
  // Reuse the consumer's validation and native source; own only finite launch
  // orchestration. The legacy qualifier's fixed timeout remains unchanged.
  const inputs=load(options.request,options.originalObservation),timeoutMs=options.timeoutMs??120000;
  const maximum=options.request?.kind==='compressed-gdi-endpoint-request'?900000:300000;
  check(Number.isSafeInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=maximum,'finite native timeout <= '+maximum+'ms');
  const files=[require.resolve('./perf-compressed-endpoint-consumer.cjs'),require.resolve('./perf-proof-storage.cjs'),executable,require.resolve('./perf-suite.js'),require.resolve('./perf-crossbuild-qualify.cjs'),require.resolve('./bench-box.js'),
    ...['format.js','codec.js','wasm-state.js'].map(n=>require.resolve('../lib/snapshot/'+n)),
    ...['replay-core.js','wasm-sigs.js','log-format.js','gzip-reader.cjs','gzip-native.cjs'].map(n=>require.resolve('./wasm-replay/'+n))];
  const memoryReader=options.memoryReader ? C.pinnedMemoryReader(options.memoryReader) : null;
  if(memoryReader)files.push(...memoryReader.files);
  const toolSha256=Object.fromEntries(files.map(f=>[f,sha(fs.readFileSync(f))]));
  if(options.request.kind==='compressed-gdi-endpoint-request')for(const f of G.toolFiles)toolSha256[f]=sha(fs.readFileSync(f));
  const script=require('node:path').join(options.scriptDirectory,'compressed-endpoints-'+engine+'.js');
  fs.writeFileSync(script,C.nativeSource(inputs,engine,options.memoryReader),{flag:'wx'});
  const retained=await require('./wasm-replay/gzip-native.cjs').runNative({log:inputs.loaded.artifacts.replay,maxSegmentBytes:inputs.loaded.recipe.replayTransport.maxSegmentBytes,executable,args:[script],timeoutMs});
  const observation=C.acceptNative(retained,inputs);
  check(equal(load(options.request,options.originalObservation).identities,inputs.identities)&&Object.entries(toolSha256).every(([f,h])=>sha(fs.readFileSync(f))===h),'native request/tool drift');
  const qualification={...(memoryReader?{memoryReader:{options:options.memoryReader,identity:memoryReader.identity}}:{}),kind:'compressed-endpoint-qualification',engine,identities:inputs.identities,toolSha256,parsed:inputs.parsed,observation,retained,qualifications:{authenticatedChain:true,fullMemoryEndpoints:true,allInstanceGlobalEndpoints:true,allCrossingStates:true,originalDurationAndPresentations:true,inputCoverage:true,canonicalHostParts:true},cpu:null,fps:null};
  check(sha(fs.readFileSync(executable))===executableSha256&&sha(fs.readFileSync(__filename))===adapterSha256,'native adapter/tool drift');
  return {...qualification,remaining:['Incompatible CPU accounting scope; equivalent quiet repeated samples and comparison admission required.',
    ...(options.request.kind==='compressed-gdi-endpoint-request'?[]:['GDI unsupported until an authenticated original display ledger interface is supplied.'])],nativeExecution:{engine,executable,executableSha256,version:text,adapterSha256}};
}
function checkOriginalToolIdentity(p,{isGdi,isDD,isD3dim,isOpenGL}){
  const originalTools=[require.resolve('../lib/renderer-input.js'),require.resolve('../lib/renderer.js'),require.resolve('../lib/host-imports.js'),require.resolve('./perf-original-observer.cjs'),require.resolve('./perf-compressed-endpoint-consumer.cjs'),require.resolve('./perf-crossbuild-qualify.cjs'),
    require.resolve('./perf-active-window.cjs'),require.resolve('./perf-proof-storage.cjs'),require.resolve('../lib/midi-service-write-set.js'),
    require.resolve('./perf-full-state-blocks.cjs'),
    require.resolve('./wasm-replay/wasm-sigs.js'),require.resolve('./wasm-replay/log-format.js'),
    ...['wasm-state.js','codec.js','format.js'].map(n=>require.resolve('../lib/snapshot/'+n)),
    require.resolve('../lib/batch-clock.js'),require.resolve('../lib/guest-clock.js'),
    ...['perf-readonly-endpoint.cjs','wasm-export-memory-effects.cjs','wasm-abi-diff.js'].map(n=>require.resolve('./'+n))];
  if(isGdi)originalTools.push(...G.toolFiles);
  if(isD3dim)originalTools.push(...require('./perf-original-d3dim-adapter.cjs').toolFiles);
  if(isOpenGL)originalTools.push(...require('./perf-original-opengl-adapter.cjs').toolFiles);
  if(isDD)originalTools.push(...require('./perf-original-directdraw-adapter.cjs').toolFiles);
  // Diagnostics are optional in the producer, but an included known tool
  // must still match its exact current bytes. No other extra pin is admitted.
  const costTool=require.resolve('./perf-observer-cost.cjs');
  if(Object.hasOwn(p.toolSha256||{},costTool))originalTools.push(costTool);
  check(p.toolSha256&&equal(Object.keys(p.toolSha256).sort(),[...new Set(originalTools)].sort())&&
    Object.entries(p.toolSha256).every(([f,h])=>sha(fs.readFileSync(f))===h),'original observer tool identity');
}
function project({request,qualifications,originalObservation,captureOnly=false}){
  const isGdi=request?.kind==='compressed-gdi-endpoint-request';
  const isDD=request?.kind==='compressed-directdraw-endpoint-request';
  const isD3dim=request?.kind==='compressed-d3dim-endpoint-request';
  const isOpenGL=request?.kind==='compressed-opengl-endpoint-request';
  check(!captureOnly||isDD||isD3dim||isOpenGL,'capture-only plan requires authenticated original display');
  const inputs=load(request,originalObservation),p=inputs.original.producer,r=inputs.loaded.recipe;
  check(p?.schemaVersion===1&&p.mode==='live-original-import-export-hooks-v1'&&p.serializedWriters===true,'authentic original observer interface required');
  check(p.adapterSha256===sha(fs.readFileSync(require.resolve('./perf-original-observer.cjs')))&&
    p.sourceSha256===request.sourceBase.sha256&&p.wasmSha256===r.wasm.sha256&&p.input?.sha256===r.input.sha256,'original adapter/module/input identity');
  checkOriginalToolIdentity(p,{isGdi,isDD,isD3dim,isOpenGL});
  const source=JSON.parse(fs.readFileSync(inputs.files.sourceManifest));
  check(sameSourceManifest(p.sources,source),'independent original source manifest');
  check(equal(p.hostSchema,JSON.parse(fs.readFileSync(inputs.files.hostSchema))),'exact original host schema');
  const boundaries=fs.readFileSync(inputs.files.boundaryLog,'utf8').trim().split('\n').map(l=>JSON.parse(l.slice(18)));
  check(equal(boundaries,p.boundaries),'independent original boundary pins');
  check(p.snapshots?.length===2&&p.snapshots[0].sha256===r.snapshot.sha256&&p.snapshots[1].sha256===request.endSnapshot.sha256,'original snapshot pins');
  check(p.instances===inputs.parsed.counts.insts&&p.imports===inputs.parsed.counts.icalls&&p.exports===inputs.parsed.counts.xcalls&&p.marks===inputs.parsed.marks,'actual original hook coverage');
  if(!captureOnly)check(Array.isArray(qualifications)&&qualifications.length===2&&equal(qualifications.map(q=>q.engine).sort(),['d8','sm']),'BOTH distinct native qualifications required');
  const native=[];
  for(const q of qualifications||[]){
    check(q.kind==='compressed-endpoint-qualification'&&equal(q.identities,inputs.identities)&&equal(q.parsed,inputs.parsed),'native original request identity');
    const tools=q.toolSha256,n=q.nativeExecution;
    check(n?.engine===q.engine&&n.adapterSha256===sha(fs.readFileSync(__filename))&&
      typeof n.executable==='string'&&fs.realpathSync(n.executable)===n.executable&&
      n.executableSha256===tools?.[n.executable]&&sha(fs.readFileSync(n.executable))===n.executableSha256&&
      (q.engine==='d8'?/^V8 version [0-9]/.test(n.version):/^JavaScript-C[0-9]/.test(n.version)),'native executable/family identity');
    const nativeTools=[require.resolve('./perf-compressed-endpoint-consumer.cjs'),require.resolve('./perf-proof-storage.cjs'),n.executable,require.resolve('./perf-suite.js'),require.resolve('./perf-crossbuild-qualify.cjs'),require.resolve('./bench-box.js'),
      ...['format.js','codec.js','wasm-state.js'].map(n=>require.resolve('../lib/snapshot/'+n)),
      ...['replay-core.js','wasm-sigs.js','log-format.js','gzip-reader.cjs','gzip-native.cjs'].map(n=>require.resolve('./wasm-replay/'+n))];
    if(isGdi)nativeTools.push(...G.toolFiles);
    if(q.memoryReader){const reader=C.pinnedMemoryReader(q.memoryReader.options);
      check(equal(reader.identity,q.memoryReader.identity),'memory reader identity drift');nativeTools.push(...reader.files);}
    check(tools&&equal(Object.keys(tools).sort(),nativeTools.sort()),'complete native consumer tool identity');
    check(Object.entries(tools).every(([f,h])=>sha(fs.readFileSync(f))===h),'native engine/tool drift');
    const observation=C.acceptNative(q.retained,inputs);
    check(equal(observation,q.observation),'retained native observation mismatch');
    native.push({engine:q.engine,identities:q.identities,toolSha256:tools,nativeExecution:n,...(q.memoryReader?{memoryReader:q.memoryReader}:{}),crossings:observation.proof.crossings});
  }
  check(isGdi||!p.gdi&&!boundaries.some(b=>b.presentation?.gdiDisplay),'GDI unsupported without explicit authenticated original ledger interface');
  const display=isGdi?G.validateChain(p.gdi,boundaries,[inputs.loaded.artifacts.snapshot,inputs.files.endSnapshot]):null;
  const dd=isDD?require('./perf-original-directdraw-adapter.cjs').validateChain(p.directDraw,boundaries,[inputs.loaded.artifacts.snapshot,inputs.files.endSnapshot]):null;
  const d3dim=isD3dim?require('./perf-original-d3dim-adapter.cjs').validateChain(p.d3dim,boundaries,[inputs.loaded.artifacts.snapshot,inputs.files.endSnapshot]):null;
  const opengl=isOpenGL?require('./perf-original-opengl-adapter.cjs').validateChain(p.opengl,boundaries,[inputs.loaded.artifacts.snapshot,inputs.files.endSnapshot]):null;
  return {schemaVersion:1,kind:'compressed-capture-qualification',app:r.app,recipeSha256:inputs.loaded.recipeSha256,
    identities:inputs.identities,expected:inputs.parsed,native,
    presentationDenominator:opengl||d3dim||dd|| (display?{...display,presentations:display.gdiDisplayChanges,logicalGameFrames:null}:
      {source:'presentation-events',presentations:r.work.presentedFrames,logicalGameFrames:null}),
    ...(display?{directXFrameEnds:0,originalDisplayIdentity:p.gdi.identity}:{}),
    qualifications:{authenticatedChain:true,fullMemoryEndpoints:true,allInstanceGlobalEndpoints:true,allCrossingStates:true,
      originalDurationAndPresentations:true,inputCoverage:true,canonicalHostParts:true,liveOriginalHooks:true,bothNativeEngines:!captureOnly,
      ...(dd?{liveOriginalDirectDrawPublications:true,canonicalRendererEndpoints:true}: {}),
      ...(d3dim?{liveOriginalD3DIMPublications:true,canonicalRendererEndpoints:true}: {}),
      ...(opengl?{liveOriginalOpenGLPublications:true,canonicalRendererEndpoints:true}: {}),
      ...(display?{liveOriginalRendererPublications:true,canonicalRendererEndpoints:true}: {})},
    measurementReady:false,cpu:null,fps:null,
    remaining:isDD||isD3dim||isOpenGL?['Quiet repeated native engine-process CPU samples with full-state qualification on every repetition required.']:
      ['Incompatible transport-host-and-native-shell CPU scope: sound equivalent accounted quiet repeated samples and comparison admission required.',
        ...(isGdi?[]:['GDI unsupported until a fully authenticated original display ledger interface is supplied.'])]};
}
module.exports={project,qualifyNative,sameSourceManifest};
