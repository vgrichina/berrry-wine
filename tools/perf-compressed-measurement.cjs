'use strict';

// Original capture admission and native sample qualification are distinct.
// Every measured repetition executes the complete endpoint/crossing observer;
// a capture plan alone never grants CPU or replay qualification.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const C=require('./perf-compressed-endpoint-consumer.cjs');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const check=(v,m)=>{if(!v)throw Error('compressed measurement: '+m);};
function prepare(request,originalObservation,memoryReader=null){
  require('./perf-original-observer.cjs').authenticate(originalObservation);
  check(['compressed-directdraw-endpoint-request','compressed-d3dim-endpoint-request','compressed-opengl-endpoint-request'].includes(request.kind),'authenticated original display request required');
  const projection=require('./perf-compressed-projection.cjs').project({request,originalObservation,captureOnly:true});
  if(memoryReader)C.pinnedMemoryReader(memoryReader);
  return {schemaVersion:1,kind:'compressed-native-measurement-plan',request,projection,memoryReader,
    adapterSha256:sha(fs.readFileSync(__filename)),cpuScope:'engine-process',
    required:'every-sample-full-memory-all-instance-global-crossings-and-independent-engine-custody'};
}
function load(loaded){
  check(loaded.recipe.replayTransport?.cpuScope==='engine-process','engine-only transport required');
  const plan=JSON.parse(fs.readFileSync(path.join(loaded.directory,'measurement-plan.json')));
  check(plan.schemaVersion===1&&plan.kind==='compressed-native-measurement-plan'&&plan.cpuScope==='engine-process'&&
    plan.adapterSha256===sha(fs.readFileSync(__filename))&&plan.request.recipeDirectory===path.resolve(loaded.directory)&&
    ['compressed-directdraw-endpoint-request','compressed-d3dim-endpoint-request','compressed-opengl-endpoint-request'].includes(plan.request.kind),'complete maintained measurement plan required');
  // Recheck the original full512 snapshots, all globals, full host JSON/blobs,
  // exact input coverage, chain grammar, clock and real publication ledger.
  const inputs=C.loadRequest(plan.request),projection=require('./perf-compressed-projection.cjs').project({request:plan.request,captureOnly:true});
  if(plan.memoryReader)C.pinnedMemoryReader(plan.memoryReader);
  check(inputs.loaded.recipeSha256===loaded.recipeSha256&&equal(plan.projection,projection),'capture/plan drift');
  return {plan,inputs,projection};
}
function project(loaded){
  const {inputs,projection}=load(loaded),r=loaded.recipe;
  return {expected:inputs.parsed,segments:loaded.transport.manifest.segments.slice(1).map(s=>({path:r.replay.path+'.s'+s.index,sha256:s.gzipSha256})),
    presentationDenominator:projection.presentationDenominator};
}
function validateSample(record,loaded){
  const {inputs,projection}=load(loaded);
  C.validateObservation(record.compressedObservation,inputs);
  check(equal(record.presentationDenominator,projection.presentationDenominator),'sample presentation provenance');
  const retained=record.nativeAccounting;
  check(retained&&equal(require('./wasm-replay/native-accounting.cjs').accept(retained.stderr,retained.closure,retained.custody),record.cpu),
    'actual engine accounting receipt required');
  check(retained.custody.identity.sha256===record.engine.executableSha256,'accounted engine identity');
}
async function runJob(job){
  const perf=require('./perf-suite.js'),os=require('node:os'),cp=require('node:child_process');
  check(job?.schemaVersion===1&&job.operation==='fixed-work-replay','suite job');
  const loaded=perf.loadRecipe(job.directory),{inputs,projection,plan}=load(loaded),r=loaded.recipe;
  check(loaded.recipeSha256===job.recipeSha256&&perf.ENGINES.includes(job.engine?.name),'job/engine identity');
  const executable=fs.realpathSync(job.engine.executable),identity=require('./wasm-replay/native-accounting.cjs').identity(executable);
  check(identity.sha256===job.engine.executableSha256&&sha(fs.readFileSync(require.resolve('./perf-warp-runner.cjs')))===job.runnerSha256,'suite runner/executable drift');
  const version=cp.spawnSync(executable,['--version'],{encoding:'utf8',timeout:5000,maxBuffer:65536});
  const engine=job.engine.name==='d8'?'d8':'sm';
  check(!version.error&&version.status===0&&version.signal===null&&
    (engine==='d8'?/^V8 version [0-9]/:/^JavaScript-C[0-9]/).test(version.stdout.trim()),'actual native engine family/version');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'perf-compressed-sample-'));
  let retained;
  try{
    const script=path.join(dir,'sample.js');fs.writeFileSync(script,C.nativeSource(inputs,engine,plan.memoryReader));
    retained=await require('./wasm-replay/gzip-native.cjs').runNative({log:loaded.artifacts.replay,maxSegmentBytes:r.replayTransport.maxSegmentBytes,
      executable,args:[...(engine==='d8'?['--experimental-wasm-return-call']:[]),script],timeoutMs:900000});
    const observation=C.acceptNative(retained,inputs);
    const record={schemaVersion:1,kind:'game-measurement',synthetic:false,app:r.app,commit:r.commit,recipeSha256:loaded.recipeSha256,
      ...Object.fromEntries(['input','wasm','snapshot','replay'].map(k=>[k+'Sha256',r[k].sha256])),sourcePatchSha256:r.sourcePatch&&r.sourcePatch.sha256,
      runnerSha256:job.runnerSha256,engine:{name:job.engine.name,version:version.stdout.trim(),tier:'default mixed tiering (compile/restore/tier-up/verification included)',
        architecture:os.arch(),host:os.hostname()+' '+os.platform()+' '+os.release(),executableSha256:identity.sha256},
      status:'complete',exitCode:0,signal:null,replayVerified:true,snapshotRestored:true,work:r.work,cpu:retained.cpu,
      engineTermination:{status:'verified',source:'wait4-child-receipt',exitCode:0,signal:null},correctness:observation.result,
      compressedObservation:observation,nativeAccounting:{stderr:retained.stderr,closure:retained.closure,custody:retained.custody},
      presentationDenominator:projection.presentationDenominator};
    perf.validateRecord(record,loaded,job.engine.name);return record;
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
module.exports={prepare,load,project,validateSample,runJob};
