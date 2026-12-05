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
function write(p,v){const t=p+'.tmp-'+process.pid;fs.writeFileSync(t,JSON.stringify(v,null,2)+'\n');fs.renameSync(t,p);}
function disk(){const s=fs.statfsSync('/home');check(s.bavail*s.bsize>1560000000,'/home disk guard');}
const gameIdentity=g=>Object.fromEntries(['app','commit','recipeSha256','work','presentationDenominator','expected','moduleSha256','recordingSha256','segmentSha256'].map(k=>[k,g[k]]));
function admit(batch,manifest){
  check(manifest.schemaVersion===1 && manifest.repeats===5 && manifest.cpuMetric==='user+system' && manifest.requireAllGlobals===true,'invalid canonical policy');
  check(batch.repeats===5 && batch.cpuMetric==='user+system' && batch.games.length===3,'three games, five combined-CPU repetitions required');
  check(eq(batch.games.map(gameIdentity),manifest.captures.map(c=>c.identity)),'incomparable: canonical capture/module/work identity changed');
  check(batch.games.every(g=>g.expected.globalBoundaries?.boundaries.length===2),'both all-global endpoints required');
  const sol=batch.games.find(g=>g.app==='sol');
  check(sol?.work.guestMilliseconds===10000 && sol.work.presentedFrames===2 && sol.presentationDenominator.logicalGameFrames===null && sol.presentationDenominator.source==='gdi-only-changed-display-publications-v1','canonical Sol GDI publication identity required');
  return batch;
}
async function plan(manifest=read(MANIFEST)){
  const batch=await B.plan({...manifest,recipes:manifest.captures.map(c=>path.resolve(ROOT,c.directory))});
  return admit(batch,manifest);
}
// After each successful remote stage, seal remote output bytes. Download must
// match this remote digest BEFORE bench-box may stop/archive the owned box.
// A failed/UNKNOWN exec never triggers another command against that scope.
class VerifiedBoat extends B.Boat {
  constructor(out){super(fs.readFileSync(path.join(require('node:os').homedir(),'.config/wine-ops/boat-key'),'utf8').trim());this.out=out;this.pins={};this.transfers=[];}
  async exec(lease,command,timeoutMs){
    disk();const output=await super.exec(lease,command,timeoutMs);
    const script="const fs=require('fs'),c=require('crypto'),p='/home/user/bench/results/';const out={};if(fs.existsSync(p))for(const n of fs.readdirSync(p)){const f=p+n;if(fs.statSync(f).isFile()){const b=fs.readFileSync(f);out[n]={bytes:b.length,sha256:c.createHash('sha256').update(b).digest('hex')}}}console.log(JSON.stringify(out));";
    this.pins=JSON.parse(await super.exec(lease,'node -e '+"'"+script.replaceAll("'","'\\''")+"'",60000));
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
function rowIdentity(batch,g,engine,env){return {capture:gameIdentity(g),engine:engineIdentity(env.engines[engine]),host:hostIdentity(env),runnerSha256:batch.runnerSha256,counterSourceSha256:batch.counterSourceSha256,counterSha256:env.counterSha256,cpuMetric:'user+system',cpuScope:'whole-process; startup/compile/restore/tier-up/verification included'};}
// Re-admit raw receipts and hashed logs; never trust a report's saved medians.
// Reading a previous directory is read-only, including its original records.
function audit(out,manifest=read(MANIFEST)){
  const batch=admit(read(path.join(out,'plan.json')),manifest),result=read(path.join(out,'result.json'));
  const invocation=read(path.join(path.dirname(out),'invocation.json'));
  check(invocation.manifestSha256===hash(fs.readFileSync(MANIFEST)),'incomparable: canonical manifest identity changed');
  const env=read(path.join(out,'remote/environment.json')),lease=read(path.join(out,'lease.json'));
  check(result.status==='complete' && result.benchmarkVerified && result.completedSamples===30,'incomplete quiet batch');
  check(result.boxId===lease.id && lease.stopReceipt?.boxId===lease.id && ['archived','stopped'].includes(lease.stopReceipt.verifiedState),'verified owned stop required');
  check(eq(env,result.environment) && env.counterSourceSha256===batch.counterSourceSha256,'environment identity mismatch');
  check(Number.isSafeInteger(env.cores)&&env.cores>0&&hostIdentity(env).cpu.every(([,v])=>v!==null),'CPU metadata missing');
  const pins=read(path.join(path.dirname(out),'remote-pins.json')),transfers=read(path.join(path.dirname(out),'retrieval-verification.json'));
  check(new Set(lease.results).size===121 && lease.results.length===121,'all 121 remote results required');
  for(const name of lease.results){
    const bytes=fs.readFileSync(path.join(out,'remote',name)),p=pins[name];
    check(p && p.bytes===bytes.length && p.sha256===hash(bytes),'retained remote digest mismatch');
    check(transfers.some(t=>t.name===name && t.sha256===p.sha256 && t.bytes===p.bytes && Date.parse(t.verifiedAt)<=Date.parse(lease.stopReceipt.verifiedAt)),'remote result not verified before stop');
  }
  const suite=batch.games.map(g=>P.loadRecipe(g.directory)),samples=[];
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
    return {app:r.app,engine:r.engine,identity:{...rowIdentity(batch,g,r.engine,env),gateSha256:invocation.gateSha256,manifestSha256:invocation.manifestSha256},captureCommit:g.commit,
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
    else if(!baseline){status='baseline';reason='first three-game baseline; no historical regression or optimization claim';}
    else if(!b||!eq(c.identity,b.identity)){status='incomparable';reason='capture/module/engine/work/host/counter/runner identity mismatch';}
    else{
      check(Number.isFinite(b.medianCpuMilliseconds)&&b.medianCpuMilliseconds>0&&Number.isFinite(c.medianCpuMilliseconds)&&c.medianCpuMilliseconds>0,'invalid comparable CPU median');
      changePercent=(c.medianCpuMilliseconds/b.medianCpuMilliseconds-1)*100;
      // Integer receipt arithmetic avoids rounding 3% into a regression.
      check([c.medianCpuMicroseconds,b.medianCpuMicroseconds].every(n=>Number.isSafeInteger(n)&&n>0),'integer median receipts required');
      status=BigInt(c.medianCpuMicroseconds)*100n>BigInt(b.medianCpuMicroseconds)*103n?'regression':'pass';
    }
    return {...c,status,reason,changePercent,commitRange:{from:fromCommit,to:toCommit},baselineCpuMilliseconds:b?.medianCpuMilliseconds??null};
  });
  return {schemaVersion:1,status:rows.some(r=>r.status==='incomparable')?'incomparable':rows.some(r=>r.status==='regression')?'regression':baseline?'pass':'baseline',thresholdPercent:3,comparison:'strict >3%; whole-process USER+SYS median; no optimization claim',commitRange:{from:fromCommit,to:toCommit},rows};
}
async function main(){
  const [cmd,arg,previous]=process.argv.slice(2),manifest=read(MANIFEST);
  check(['plan','run','compare'].includes(cmd),'usage: canonical-cpu-gate.cjs plan | run NEW_OUTPUT [PREVIOUS_OUTPUT] | compare OUTPUT PREVIOUS_OUTPUT');
  if(cmd==='plan'){console.log(JSON.stringify(await plan(manifest),null,2));return;}
  check(arg,'output required');const out=path.resolve(arg);
  if(cmd==='run'){
    disk();const batch=await plan(manifest); // ALL three queued before ONE allocation.
    const baseline=previous?audit(path.join(path.resolve(previous),'quiet'),manifest):null;
    fs.mkdirSync(out,{recursive:false});
    const commit=execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim();
    write(path.join(out,'invocation.json'),{command:process.argv.slice(2),commit,manifestSha256:hash(fs.readFileSync(MANIFEST)),gateSha256:hash(fs.readFileSync(__filename)),startedAt:new Date().toISOString()});
    const result=await B.run(batch,path.join(out,'quiet'),{boat:new VerifiedBoat(out)});
    const current=audit(path.join(out,'quiet'),manifest),prior=previous?read(path.join(path.resolve(previous),'invocation.json')):null;
    const report=compare(current,baseline,{fromCommit:prior?.commit??null,toCommit:commit,engines:manifest.engines});
    write(path.join(out,'gate-report.json'),report);
    write(path.join(out,'result.json'),{status:'complete',gateStatus:report.status,boxId:result.boxId,boxState:result.boxState,expiry:result.expiry,createdAt:result.createdAt,stopReceipt:result.stopReceipt,environment:result.environment,completedSamples:30,report:'gate-report.json',commit});
    console.log(JSON.stringify({status:report.status,boxId:result.boxId,boxState:result.boxState}));
    process.exitCode=report.status==='incomparable'?2:report.status==='regression'?1:0;
  }else{
    check(previous,'previous output required');
    const prior=path.resolve(previous),current=audit(path.join(out,'quiet'),manifest),baseline=audit(path.join(prior,'quiet'),manifest);
    const report=compare(current,baseline,{fromCommit:read(path.join(prior,'invocation.json')).commit,toCommit:read(path.join(out,'invocation.json')).commit,engines:manifest.engines});
    console.log(JSON.stringify(report,null,2));process.exitCode=report.status==='incomparable'?2:report.status==='regression'?1:0;
  }
}
module.exports={admit,plan,audit,compare,gameIdentity,engineIdentity,hostIdentity,VerifiedBoat};
if(require.main===module)main().catch(e=>{const incomparable=e.message.startsWith('incomparable:');console.error(JSON.stringify({status:incomparable?'incomparable':'failed',error:e.message}));process.exitCode=incomparable?2:1;});
