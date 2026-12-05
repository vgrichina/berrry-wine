#!/usr/bin/env node
'use strict';
// One explicit quiet-box job; no scheduler and no shared-host timing mode.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {isDeepStrictEqual:eq}=require('node:util');
const {execFileSync}=require('node:child_process');
const B=require('./bench-box.js'),P=require('./perf-suite.js');
const ROOT=path.resolve(__dirname,'..'),MANIFEST=path.join(__dirname,'canonical-cpu-gate.json');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const check=(v,m)=>{if(!v)throw Error(m);};
const Q=require('./perf-crossbuild-qualify.cjs');
const pin=p=>({path:fs.realpathSync(p),sha256:hash(fs.readFileSync(p))});
function verified(p){check(p && path.isAbsolute(p.path) && pin(p.path).sha256===p.sha256,'candidate artifact drift');return p.path;}
function verifyCandidate(c){
  check(c?.schemaVersion===1 && /^[a-f0-9]{40}$/.test(c.commit),'exact candidate source commit required');
  const facts=read(verified(c.facts)),base=fs.readFileSync(verified(c.base)),module=fs.readFileSync(verified(c.module));
  verified(c.sourcePatch);
  check(facts.schema==='watx-facts' && facts.canonical===true && facts.build?.version===1 && facts.artifact?.sha256===hash(base) && facts.artifact.bytes===base.length,'candidate build facts/module mismatch');
  check(c.moduleSha256===hash(module) && c.sourceIdentitySha256===hash(JSON.stringify({commit:c.commit,patch:c.sourcePatch.sha256,compiler:facts.compiler,build:facts.build,inputs:facts.inputs})),'candidate source identity mismatch');
  check(require('../lib/snapshot/wasm-state.js').prepareModuleBytes(base).equals(module),'candidate snapshot twin derivation mismatch');
  return c;
}
function prepareCandidate(out){
  const v=require('./watx-facts.js').verifyBuildProvenance();
  const paths=['src',...require('./watx-facts.js').BUILD_FILES,'tools/watx-src','lib/snapshot/wasm-state.js','tools/wasm-replay/gexport.js','tools/wasm-replay/wasm-sigs.js'];
  check(!execFileSync('git',['ls-files','--others','--exclude-standard','--',...paths],{cwd:ROOT,encoding:'utf8'}).trim(),'untracked compiler/build inputs require a retained source patch before candidate preparation');
  const commit=execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim();
  const patch=execFileSync('git',['diff','--binary','HEAD','--',...paths],{cwd:ROOT,maxBuffer:32*1024*1024});
  // Recheck freshness after reading the source delta; a shared-tree edit
  // during preparation must never be labelled as the source of this module.
  check(require('./watx-facts.js').verifyBuildProvenance().sha256===v.sha256,'build changed during candidate preparation');
  fs.mkdirSync(out,{recursive:false});
  fs.writeFileSync(path.join(out,'source.patch'),patch);
  fs.copyFileSync(v.moduleFile,path.join(out,'base.wasm'));fs.copyFileSync(path.join(ROOT,'build/watx-facts.json'),path.join(out,'facts.json'));
  fs.writeFileSync(path.join(out,'candidate.wasm'),require('../lib/snapshot/wasm-state.js').prepareModuleBytes(fs.readFileSync(v.moduleFile)));
  const c={schemaVersion:1,commit,base:pin(path.join(out,'base.wasm')),module:pin(path.join(out,'candidate.wasm')),facts:pin(path.join(out,'facts.json')),sourcePatch:pin(path.join(out,'source.patch'))};
  c.moduleSha256=c.module.sha256;c.sourceIdentitySha256=hash(JSON.stringify({commit,patch:c.sourcePatch.sha256,compiler:v.facts.compiler,build:v.facts.build,inputs:v.facts.inputs}));
  verifyCandidate(c);write(path.join(out,'candidate-build.json'),c);return c;
}
function captureIdentity(g){return gameIdentity({...g,moduleSha256:g.captureModuleSha256||g.moduleSha256});}
function write(p,v){const t=p+'.tmp-'+process.pid;fs.writeFileSync(t,JSON.stringify(v,null,2)+'\n');fs.renameSync(t,p);}
function disk(){const s=fs.statfsSync('/home');check(s.bavail*s.bsize>1560000000,'/home disk guard');}
const gameIdentity=g=>Object.fromEntries(['app','commit','recipeSha256','work','presentationDenominator','expected','moduleSha256','recordingSha256','segmentSha256'].map(k=>[k,g[k]]));
function admit(batch,manifest){
  check(manifest.schemaVersion===1 && manifest.repeats===5 && manifest.cpuMetric==='user+system' && manifest.requireAllGlobals===true && manifest.requireFullMemoryEndpoints===true,'invalid canonical policy');
  check(manifest.captures.length===6 && new Set(manifest.captures.map(c=>c.identity.app)).size===6,'six distinct canonical captures required');
  check(batch.repeats===5 && batch.cpuMetric==='user+system' && batch.games.length===6,'six games, five combined-CPU repetitions required');
  check(eq(batch.games.map(captureIdentity),manifest.captures.map(c=>c.identity)),'incomparable: canonical capture/module/work identity changed');
  for(const g of batch.games)if(g.testedBuild){
    verifyCandidate(g.testedBuild);
    check(g.moduleSha256===g.testedBuild.moduleSha256 && g.captureModuleSha256===manifest.captures.find(c=>c.identity.app===g.app)?.identity.moduleSha256,'candidate module binding mismatch');
    check(g.expected.memoryBoundaries?.length===2,'candidate requires FULL memory at both endpoints');
    const original=P.loadRecipe(g.directory);
    check(eq(g.compatibility,Q.compatible(fs.readFileSync(original.artifacts.wasm),fs.readFileSync(g.testedBuild.module.path))),'candidate compatibility proof drift');
  }else check(!g.captureModuleSha256,'unbound candidate module');
  check(batch.games.every(g=>g.expected.globalBoundaries?.boundaries.length===2),'both all-global endpoints required');
  const sol=batch.games.find(g=>g.app==='sol');
  check(sol?.work.guestMilliseconds===10000 && sol.work.presentedFrames===2 && sol.presentationDenominator.logicalGameFrames===null && sol.presentationDenominator.source==='gdi-only-changed-display-publications-v1','canonical Sol GDI publication identity required');
  return batch;
}
async function plan(manifest=read(MANIFEST),candidate=null){
  const batch=await B.plan({...manifest,recipes:manifest.captures.map(c=>path.resolve(ROOT,c.directory))});
  if(candidate){
    verifyCandidate(candidate);
    for(const g of batch.games){
      const f=batch.files.find(f=>f.remote==='/home/user/bench/'+g.app+'/module.wasm');
      // The maintained qualifier rejects changed declarations/layout/indices
      // and unsupported hidden state; no fingerprint bypass or guest hash.
      try{g.compatibility=Q.compatible(fs.readFileSync(f.local),fs.readFileSync(candidate.module.path));}
      catch(e){throw Error('incomparable: '+g.app+': '+e.message);}
      batch.files.push({...f,remote:'/home/user/bench/'+g.app+'/recording-module.wasm'});
      f.local=candidate.module.path;f.sha256=candidate.moduleSha256;
      g.captureModuleSha256=g.moduleSha256;g.moduleSha256=candidate.moduleSha256;g.testedBuild=candidate;
    }
  }
  return admit(batch,manifest);
}
function localReplay(batch,index){
  const vm=require('node:vm'),g=batch.games[index],files=new Map(batch.files.map(f=>[f.remote,f]));
  const bytes=p=>{const f=files.get(p);check(f && hash(fs.readFileSync(f.local))===f.sha256,'local replay input drift');return new Uint8Array(fs.readFileSync(f.local));};
  let result;
  const scope={WebAssembly,WasmSigs:require('./wasm-replay/wasm-sigs.js'),WarpLog:require('./wasm-replay/log-format.js'),readbuffer:p=>bytes(p).buffer,performance:{now:()=>0},print:s=>{result=JSON.parse(s.slice(12));}};
  // Isolate the observer's constructor interception from the parent runtime.
  scope.WebAssembly={Instance:WebAssembly.Instance,Module:WebAssembly.Module,Memory:WebAssembly.Memory};
  vm.createContext(scope);vm.runInContext(fs.readFileSync(path.join(__dirname,'wasm-replay/replay-core.js'),'utf8'),scope);
  vm.runInContext(B.shellSource(g,'v8'),scope);B.validateReplay(result,g.expected);return result;
}
function nativePreflightSource(batch,g,engine){
  const paths=Object.fromEntries(batch.files.map(f=>[f.remote,f.local]));
  const libraries=['wasm-sigs.js','log-format.js','replay-core.js'].map(name=>{
    const f=batch.files.find(f=>f.remote==='/home/user/bench/tools/wasm-replay/'+name);
    check(f && hash(fs.readFileSync(f.local))===f.sha256,'preflight tool drift');
    return fs.readFileSync(f.local,'utf8').replace(/^if \(typeof module.*$/m,'');
  }).join('\n');
  const shell=B.shellSource(g,engine).replace('readbuffer(p)','readbuffer(__paths[p])').replace("os.file.readFile(p,'binary')","os.file.readFile(__paths[p],'binary')").replace('performance.now()','0');
  return libraries+'\nvar __paths='+JSON.stringify(paths)+';\n'+shell;
}
// Only reserved exit 200 proves flock never started the engine. A completed
// probe releases its lock before another probe or any admission sleep.
async function replaySlot(probe,{signal,timeoutMs=180000,pollMs=250}={}){
  const start=performance.now(),deadline=start+timeoutMs;
  let attempts=0;
  try{
    for(;;){
      for(let slot=1;slot<=3;slot++){
        signal?.throwIfAborted();
        check(performance.now()<deadline,'local replay slot admission expired after '+timeoutMs+'ms; no runtime started');
        const value=await probe(slot,++attempts);
        signal?.throwIfAborted();
        if(!(value.exit===200 && !value.signal && value.leaked===false))
          return {value,slot,attempts,admissionMilliseconds:performance.now()-start};
      }
      signal?.throwIfAborted();
      const remaining=deadline-performance.now();
      check(remaining>0,'local replay slot admission expired after '+timeoutMs+'ms; no runtime started');
      await require('node:timers/promises').setTimeout(Math.min(pollMs,remaining),undefined,{signal});
    }
  }catch(e){e.admission={attempts,admissionMilliseconds:performance.now()-start};throw e;}
}
async function preflight(batch,out){
  const controller=new AbortController();
  const abort=()=>controller.abort(Error('local replay admission cancelled'));
  process.on('SIGINT',abort);process.on('SIGTERM',abort);
  try{return await preflightWithSignal(batch,out,controller.signal);}
  finally{process.off('SIGINT',abort);process.off('SIGTERM',abort);}
}
async function preflightWithSignal(batch,out,signal){
  fs.mkdirSync(out,{recursive:false});write(path.join(out,'plan.json'),batch);
  const receipts=[];
  const base=path.join(require('node:os').homedir(),'.jsvu/engines');
  for(const g of batch.games)for(const engine of ['v8','sm']){
    disk();
    for(const f of batch.files)check(hash(fs.readFileSync(f.local))===f.sha256,'preflight input drift');
    check(g.expected.memoryBoundaries.every(b=>b.bytes<=512*1024*1024),'local preflight >512MiB requires two-slot admission; unsupported');
    const identity=B.nativeIdentity(path.join(base,engine==='v8'?'v8/v8':'spidermonkey/spidermonkey'),engine==='v8'?['--snapshot_blob='+path.join(base,'v8/snapshot_blob.bin'),'--experimental-wasm-return-call']:[],engine==='sm'?{LD_LIBRARY_PATH:path.join(base,'spidermonkey')}:{});
    const label=g.app+'.'+engine,script=path.join(out,label+'.js');
    fs.writeFileSync(script,nativePreflightSource(batch,g,engine));
    let admission;
    try{admission=await replaySlot(async(slot,attempt)=>{
      disk();
      const run=path.join(out,label+'-attempt-'+attempt+'-slot-'+slot);fs.mkdirSync(run);
      const stdout=fs.openSync(path.join(run,'stdout'),'wx'),stderr=fs.openSync(path.join(run,'stderr'),'wx');
      let native;
      try{const now=Date.now()/1000;native=await require('./native-supervise.cjs').supervise(run,['flock','-E','200','-n','/tmp/wine-emu-slot-'+slot+'.lock',identity.realpath,...identity.flags,script],{cwd:ROOT,env:{...process.env,...identity.environment},deadline:now+240,cleanup_deadline:now+255,stdio:['ignore',stdout,stderr],disk:{path:'/home',minFreeBytes:1560000000}});}
      finally{fs.closeSync(stdout);fs.closeSync(stderr);}
      return {...native,run};
    },{signal});}
    catch(e){write(path.join(out,label+'.admission.json'),{status:'failed',error:e.message,...e.admission});throw e;}
    write(path.join(out,label+'.admission.json'),{status:'admitted',slot:admission.slot,attempts:admission.attempts,admissionMilliseconds:admission.admissionMilliseconds});
    const native=admission.value,run=native.run;
      check(require('./native-supervise.cjs').exitStatus(native)===0 && native.leaked===false,'local replay failed; scope closed: '+run);
      const lines=fs.readFileSync(path.join(run,'stdout'),'utf8').split('\n').filter(l=>l.startsWith('WARP-RESULT '));
      check(lines.length===1,'one native replay result required');
      const r=JSON.parse(lines[0].slice(12));B.validateReplay(r,g.expected);
      check(eq(B.nativeIdentity(identity.realpath,identity.flags,identity.environment),identity),'preflight engine drift');
      write(path.join(out,label+'.json'),r);receipts.push({app:g.app,engine,identity,moduleSha256:g.moduleSha256,ok:true});
  }
  for(const f of batch.files)check(hash(fs.readFileSync(f.local))===f.sha256,'preflight input drift');
  write(path.join(out,'result.json'),{status:'strict-replay-pass',timing:false,receipts});return receipts;
}
// After each successful remote stage, seal remote output bytes. Download must
// match this remote digest BEFORE bench-box may stop/archive the owned box.
// A failed/UNKNOWN exec never triggers another command against that scope.
class VerifiedBoat extends B.Boat {
  constructor(out){super(fs.readFileSync(path.join(require('node:os').homedir(),'.config/wine-ops/boat-key'),'utf8').trim());this.out=out;this.pins={};this.transfers=[];}
  async exec(lease,command,timeoutMs){
    disk();const output=await super.exec(lease,command,timeoutMs);
    const script="const fs=require('fs'),c=require('crypto'),p='/home/user/bench/results/';const out={};if(fs.existsSync(p))for(const n of fs.readdirSync(p)){const f=p+n;if(fs.statSync(f).isFile()){const b=fs.readFileSync(f);out[n]={bytes:b.length,sha256:c.createHash('sha256').update(b).digest('hex')}}}return out;";
    const pins=await super.execJSON(lease,script,60000);
    check(pins && typeof pins==='object' && !Array.isArray(pins) && Object.entries(pins).every(([name,p])=>name===path.basename(name) && p && Number.isSafeInteger(p.bytes) && p.bytes>=0 && /^[a-f0-9]{64}$/.test(p.sha256)),'invalid remote digest inventory');
    this.pins=pins;
    this.digestTransport ||= [];
    this.digestTransport.push(this.lastJSONTransport);if(this.digestTransport.length>100)this.digestTransport.shift();
    write(path.join(this.out,'digest-transport.json'),this.digestTransport);
    write(path.join(this.out,'remote-pins.json'),this.pins);return output;
  }
  async download(lease,remote){
    disk();const bytes=await super.download(lease,remote),name=path.basename(remote),pin=this.pins[name];
    check(pin && bytes.length===pin.bytes && hash(bytes)===pin.sha256,'remote result digest mismatch: '+name);
    this.transfers.push({name,...pin,verifiedAt:new Date().toISOString()});
    write(path.join(this.out,'retrieval-verification.json'),this.transfers);return bytes;
  }
}
function engineIdentity(e){return {version:e.version,sha256:e.sha256,format:e.format,flags:e.flags,environment:e.environment};}
function hostIdentity(e){
  const keys=['Model name:','CPU family:','Model:','Stepping:','Thread(s) per core:','Core(s) per socket:','Socket(s):'];
  return {architecture:e.architecture,cores:e.cores,cpu:keys.map(k=>[k,e.lscpu.lscpu.find(r=>r.field===k)?.data??null])};
}
function rowIdentity(batch,g,engine,env){return {capture:captureIdentity(g),engine:engineIdentity(env.engines[engine]),host:hostIdentity(env),runnerSha256:batch.runnerSha256,replayTools:batch.files.filter(f=>f.remote.startsWith('/home/user/bench/tools/')).map(f=>({remote:f.remote,sha256:f.sha256})),counterSourceSha256:batch.counterSourceSha256,counterSha256:env.counterSha256,cpuMetric:'user+system',cpuScope:'whole-process; startup/compile/restore/tier-up/verification included'};}
// Re-admit raw receipts and hashed logs; never trust a report's saved medians.
// Reading a previous directory is read-only, including its original records.
function audit(out,manifest=read(MANIFEST)){
  const batch=admit(read(path.join(out,'plan.json')),manifest),result=read(path.join(out,'result.json'));
  const invocation=read(path.join(path.dirname(out),'invocation.json'));
  check(invocation.manifestSha256===hash(fs.readFileSync(MANIFEST)),'incomparable: canonical manifest identity changed');
  const env=read(path.join(out,'remote/environment.json')),lease=read(path.join(out,'lease.json'));
  const samplesRequired=batch.games.length*2*batch.repeats,filesRequired=1+4*samplesRequired;
  check(result.status==='complete' && result.benchmarkVerified && result.completedSamples===samplesRequired,'incomplete quiet batch');
  check(result.boxId===lease.id && lease.stopReceipt?.boxId===lease.id && ['archived','stopped'].includes(lease.stopReceipt.verifiedState),'verified owned stop required');
  check(eq(env,result.environment) && env.counterSourceSha256===batch.counterSourceSha256,'environment identity mismatch');
  check(Number.isSafeInteger(env.cores)&&env.cores>0&&hostIdentity(env).cpu.every(([,v])=>v!==null),'CPU metadata missing');
  const pins=read(path.join(path.dirname(out),'remote-pins.json')),transfers=read(path.join(path.dirname(out),'retrieval-verification.json'));
  const requiredNames=['environment.json'];
  for(const g of batch.games)for(let rep=0;rep<batch.repeats;rep++)for(const engine of ['v8','sm'])for(const suffix of ['stdout','stderr','custody.json','termination.json'])requiredNames.push(g.app+'.'+engine+'.'+rep+'.'+suffix);
  check(new Set(lease.results).size===filesRequired && eq([...lease.results].sort(),requiredNames.sort()),'all planned remote results required');
  for(const name of lease.results){
    const bytes=fs.readFileSync(path.join(out,'remote',name)),p=pins[name];
    check(p && p.bytes===bytes.length && p.sha256===hash(bytes),'retained remote digest mismatch');
    check(transfers.some(t=>t.name===name && t.sha256===p.sha256 && t.bytes===p.bytes && Date.parse(t.verifiedAt)<=Date.parse(lease.stopReceipt.verifiedAt)),'remote result not verified before stop');
  }
  const suite=batch.games.map(g=>({...P.loadRecipe(g.directory),testedBuild:g.testedBuild})),samples=[];
  for(let rep=0;rep<5;rep++){
    const records=P.readRecords(path.join(out,'records','rep-'+rep),suite);
    for(const g of batch.games)for(const engine of ['v8','sm']){
      const p=path.join(out,'remote',g.app+'.'+engine+'.'+rep+'.');
      const s=B.acceptSample(fs.readFileSync(p+'stdout','utf8'),fs.readFileSync(p+'stderr','utf8'),read(p+'termination.json'),g.expected,read(p+'custody.json'),env.engines[engine],env.counterSha256,{cpuMetric:'user+system'});
      const record=records.find(r=>r.app===g.app&&r.engine.name===(engine==='v8'?'d8':'spidermonkey'));
      P.validateRecord(record,suite.find(l=>l.recipe.app===g.app),record.engine.name,{cpuMetric:'user+system'});
      check(eq(record.cpu,s.cpu)&&eq(record.correctness,s.replay)&&record.runnerSha256===batch.runnerSha256&&record.engine.executableSha256===env.engines[engine].sha256&&record.engine.version===env.engines[engine].version,'record/raw identity mismatch');
      samples.push({app:g.app,engine,repetition:rep,...s});
    }
  }
  return {boxId:lease.id,boxState:lease.stopReceipt.verifiedState,rows:B.progressRows(batch,samples).map(r=>{
    const g=batch.games.find(g=>g.app===r.app);
    return {app:r.app,engine:r.engine,identity:{...rowIdentity(batch,g,r.engine,env),gateSha256:invocation.gateSha256,manifestSha256:invocation.manifestSha256},captureCommit:g.commit,testedBuild:g.testedBuild||{commit:g.commit,moduleSha256:g.moduleSha256,source:'retained capture recipe'},
      logicalGameFrames:r.presentationDenominator?.logicalGameFrames??null,presentationLabel:r.app==='sol'?'audited GDI changed-display publications':'recorded presentation events',
      presentedCount:r.work.presentedFrames,actualGuestMilliseconds:r.work.guestMilliseconds,samples:r.observations.map(s=>({repetition:s.repetition,userMicroseconds:s.cpu.userMicroseconds,systemMicroseconds:s.cpu.systemMicroseconds})),
      medianCpuMicroseconds:P.selectedCpuMicroseconds(r.observations.find(s=>s.repetition===r.medianRepetition).cpu,'user+system'),medianRepetition:r.medianRepetition,medianCpuMilliseconds:r.medianCpuMilliseconds,userCpuMilliseconds:r.userCpuMilliseconds,systemCpuMilliseconds:r.systemCpuMilliseconds,cpuMsPerGuestSecond:r.cpuMsPerGuestSecond,cpuMsPerPresentation:r.cpuMsPerPresentedFrame};
  })};
}
function compare(current,baseline,{fromCommit=null,toCommit=null,engines}={}){
  const rows=current.rows.map(c=>{
    const b=baseline?.rows.find(r=>r.app===c.app&&r.engine===c.engine);
    let status,reason=null,changePercent=null;
    if(engines && !eq(c.identity.engine,engines[c.engine])){status='incomparable';reason='engine differs from pinned canonical engine';}
    else if(!baseline){status='baseline';reason='first six-game baseline; no historical regression or optimization claim';}
    else if(!b||!eq(c.identity,b.identity)){status='incomparable';reason='capture/module/engine/work/host/counter/runner identity mismatch';}
    else{
      check(Number.isFinite(b.medianCpuMilliseconds)&&b.medianCpuMilliseconds>0&&Number.isFinite(c.medianCpuMilliseconds)&&c.medianCpuMilliseconds>0,'invalid comparable CPU median');
      changePercent=(c.medianCpuMilliseconds/b.medianCpuMilliseconds-1)*100;
      // Integer receipt arithmetic avoids rounding 3% into a regression.
      check([c.medianCpuMicroseconds,b.medianCpuMicroseconds].every(n=>Number.isSafeInteger(n)&&n>0),'integer median receipts required');
      status=BigInt(c.medianCpuMicroseconds)*100n>BigInt(b.medianCpuMicroseconds)*103n?'regression':'pass';
    }
    return {...c,status,reason,changePercent,comparisonKind:!b?'baseline':b.testedBuild?.moduleSha256===c.testedBuild?.moduleSha256?'same-build-retiming':'build-change',commitRange:{from:b?.testedBuild?.commit??fromCommit,to:c.testedBuild?.commit??toCommit},baselineTestedBuild:b?.testedBuild??null,baselineCpuMilliseconds:b?.medianCpuMilliseconds??null};
  });
  const ranges=rows.map(r=>r.commitRange),range=ranges.every(r=>eq(r,ranges[0]))?ranges[0]:{from:null,to:null};
  return {schemaVersion:1,status:rows.some(r=>r.status==='incomparable')?'incomparable':rows.some(r=>r.status==='regression')?'regression':baseline?'pass':'baseline',thresholdPercent:3,comparison:'strict >3%; whole-process USER+SYS median; no optimization claim',commitRange:range,rows};
}
async function main(){
  const args=process.argv.slice(2),candidateArg=args.find(a=>a.startsWith('--candidate='));
  const [cmd,arg,previous]=args.filter(a=>!a.startsWith('--candidate=')),manifest=read(MANIFEST);
  if(cmd==='_replay'){console.log(JSON.stringify(localReplay(read(arg),Number(previous))));return;}
  check(['candidate','preflight','plan','run','compare'].includes(cmd),'usage: canonical-cpu-gate.cjs candidate NEW_DIR | plan [--candidate=DIR] | preflight NEW_DIR [--candidate=DIR] | run NEW_OUTPUT [PREVIOUS_OUTPUT] [--candidate=DIR] | compare OUTPUT PREVIOUS_OUTPUT');
  if(cmd==='candidate'){check(arg,'candidate output required');console.log(JSON.stringify(prepareCandidate(path.resolve(arg)),null,2));return;}
  const candidate=candidateArg?read(path.join(path.resolve(candidateArg.slice(12)),'candidate-build.json')):null;
  if(cmd==='plan'){console.log(JSON.stringify(await plan(manifest,candidate),null,2));return;}
  check(arg,'output required');const out=path.resolve(arg);
  if(cmd==='preflight'){console.log(JSON.stringify(await preflight(await plan(manifest,candidate),out)));return;}
  if(cmd==='run'){
    disk();const batch=await plan(manifest,candidate); // ALL six queued before ONE allocation.
    const baseline=previous?audit(path.join(path.resolve(previous),'quiet'),manifest):null;
    fs.mkdirSync(out,{recursive:false});
    await preflight(batch,path.join(out,'preflight')); // Strict actual replay BEFORE any allocation.
    const commit=execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim();
    write(path.join(out,'invocation.json'),{command:process.argv.slice(2),commit,manifestSha256:hash(fs.readFileSync(MANIFEST)),gateSha256:hash(fs.readFileSync(__filename)),startedAt:new Date().toISOString()});
    const result=await B.run(batch,path.join(out,'quiet'),{boat:new VerifiedBoat(out)});
    const current=audit(path.join(out,'quiet'),manifest),prior=previous?read(path.join(path.resolve(previous),'invocation.json')):null;
    const report=compare(current,baseline,{fromCommit:prior?.commit??null,toCommit:commit,engines:manifest.engines});
    write(path.join(out,'gate-report.json'),report);
    write(path.join(out,'result.json'),{status:'complete',gateStatus:report.status,boxId:result.boxId,boxState:result.boxState,expiry:result.expiry,createdAt:result.createdAt,stopReceipt:result.stopReceipt,environment:result.environment,completedSamples:batch.games.length*2*batch.repeats,report:'gate-report.json',commit});
    console.log(JSON.stringify({status:report.status,boxId:result.boxId,boxState:result.boxState}));
    process.exitCode=report.status==='incomparable'?2:report.status==='regression'?1:0;
  }else{
    check(previous,'previous output required');
    const prior=path.resolve(previous),current=audit(path.join(out,'quiet'),manifest),baseline=audit(path.join(prior,'quiet'),manifest);
    const report=compare(current,baseline,{fromCommit:read(path.join(prior,'invocation.json')).commit,toCommit:read(path.join(out,'invocation.json')).commit,engines:manifest.engines});
    console.log(JSON.stringify(report,null,2));process.exitCode=report.status==='incomparable'?2:report.status==='regression'?1:0;
  }
}
module.exports={admit,plan,audit,compare,gameIdentity,captureIdentity,engineIdentity,hostIdentity,VerifiedBoat,verifyCandidate,prepareCandidate,localReplay,preflight,replaySlot};
if(require.main===module)main().catch(e=>{const incomparable=e.message.startsWith('incomparable:');console.error(JSON.stringify({status:incomparable?'incomparable':'failed',error:e.message}));process.exitCode=incomparable?2:1;});
