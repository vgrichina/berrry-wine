#!/usr/bin/env node
'use strict';

// Durable quietrunner inbox. This process NEVER executes an emulator or engine,
// and NEVER allocates a box. Native execution belongs to bench-box.js.
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {isDeepStrictEqual: equal} = require('node:util');
const perf = require('./perf-suite.js');
const bench = require('./bench-box.js');
const gate = require('./perf-gate.cjs');
const sha = perf.sha256;
const check = (v, m) => { if (!v) throw Error(m); };
const read = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const digest = p => sha(fs.readFileSync(p));
const ROOT = path.resolve(__dirname, '..');
const SOURCE = ['src', 'lib', 'host.js', 'test/run.js', 'tools'];
function write(file, value) {
  fs.mkdirSync(path.dirname(file), {recursive:true});
  const tmp = file + '.tmp-' + process.pid;
  const fd = fs.openSync(tmp, 'w', 0o600);
  try { fs.writeFileSync(fd, JSON.stringify(value, null, 2) + '\n'); fs.fsyncSync(fd); }
  finally { fs.closeSync(fd); }
  fs.renameSync(tmp, file);
}
function optional(file, fallback) {
  try { return read(file); } catch (e) { if (e.code === 'ENOENT') return fallback; throw e; }
}
const git = (root, args) => execFileSync('git', args, {cwd:root, maxBuffer:32<<20, timeout:15000});
const home = root => path.join(root, 'scratch/perf-gate');
function jobFile(root, id) {
  check(/^[a-f0-9]{64}$/.test(id), 'invalid job id');
  return path.join(home(root), 'jobs', id + '.json');
}

// Hash actual runtime bytes, the full dirty patch, and untracked runtime files.
// Never infer a loaded module's source identity from the current Git label.
function identity(root = ROOT, suiteRoot = 'scratch/perf-suite') {
  check(git(root, ['branch', '--show-current']).toString().trim() === 'main', 'main checkout required');
  const commit = git(root, ['rev-parse', 'HEAD']).toString().trim();
  const files = git(root, ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...SOURCE])
    .toString().split('\0').filter(Boolean).sort();
  const sources = files.map(file => [file, fs.existsSync(path.join(root,file)) ? digest(path.join(root,file)) : null]);
  const patch = git(root, ['diff', '--binary', 'HEAD', '--', ...SOURCE]);
  const untracked = git(root, ['ls-files', '-z', '--others', '--exclude-standard', '--', ...SOURCE]).toString().split('\0').filter(Boolean);
  const sourcePatchSha256 = patch.length || untracked.length ? sha(Buffer.concat([patch, Buffer.from(JSON.stringify(sources.filter(([f]) => untracked.includes(f))))])) : null;
  const module = path.join(root, 'build/wine-assembly.wasm');
  const inventory = [];
  const base = path.resolve(root, suiteRoot);
  if (fs.existsSync(base)) for (const dir of fs.readdirSync(base, {withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))) {
    if (!dir.isDirectory()) continue;
    const file = path.join(base,dir.name,'recipe.json');
    let recipe = null, error = null, recipeSha256=null;
    try {
      if(!fs.existsSync(file) && fs.existsSync(path.join(base,dir.name,'qualified-replay.json'))) {
        const loaded=perf.loadRecipe(path.join(base,dir.name)); recipe=loaded.recipe;recipeSha256=loaded.recipeSha256;
      } else { recipe = read(file);recipeSha256=digest(file); }
    } catch (e) { error = e.code || 'invalid-json'; }
    inventory.push({app:dir.name, directory:path.join(base,dir.name), recipeSha256,
      kind:recipe?.kind ?? null, commit:recipe?.commit ?? null, sourcePatchSha256:recipe?.sourcePatch?.sha256 ?? null,
      moduleSha256:recipe?.wasm?.sha256 ?? null, work:recipe?.work ?? null, error});
  }
  return {commit, sourcePatchSha256, sourceTreeSha256:sha(JSON.stringify(sources)),
    moduleSha256:fs.existsSync(module)?digest(module):null, suiteRoot:base, inventory};
}
function pending(job, reason) {
  return {schemaVersion:1, kind:'quiet-performance-readiness', jobId:job.id, identity:job.identity,
    checkedAt:new Date().toISOString(), status:'pending-qualification', reason,
    entries:job.identity.inventory.map(r=>({app:r.app, gate:{status:'unknown', summary:reason, source:jobFile(job.root,job.id)},
      performance:{status:'pending-qualification', metric:'cpuMsPerPresentedFrame', physicalFps:null, engines:[]}}))};
}
function publish(root, job, report) {
  const file = path.join(home(root), 'readiness.json');
  write(file, report);
  return {file, sha256:digest(file), jobId:job.id};
}
async function locked(root, fn) {
  fs.mkdirSync(home(root), {recursive:true});
  return bench.withLock(fn, path.join(home(root), 'queue.lock'));
}

async function tick({root = ROOT, config = {}, now = Date.now()} = {}) {
  if (config.enabled === false) return {status:'disabled'};
  return locked(root, async () => {
    const statePath = path.join(home(root), 'state.json');
    const state = optional(statePath, {schemaVersion:1});
    const current = identity(root, config.suiteRoot);
    const day = new Date(now).toISOString().slice(0,10);
    if (state.day === day && equal(state.identity,current)) return {status:'unchanged', jobId:state.latest};
    const baselineCommit = state.lastMeasuredCommit || config.baselineCommit || git(root,['rev-parse','HEAD^']).toString().trim();
    const id = sha(JSON.stringify({current, day, baselineCommit}));
    if (state.latest === id) return {status:'unchanged', jobId:id};
    const existing = optional(jobFile(root,id), null);
    const reason = 'Exact current/baseline captures and same-fixed-work native A/B qualification required; cross-build snapshot/WARP transformation with semantic proof is not implemented. Historical or dirty captures cannot pass.';
    const job = existing || {schemaVersion:1, kind:'quiet-performance-job', id, root, createdAt:new Date(now).toISOString(), day,
      trigger:state.commit !== current.commit ? 'main-change' : 'daily-cycle', baselineCommit, identity:current,
      destination:'quietrunner', execution:'bench-box.js only; no local timing', repeats:5,
      status:'pending-qualification', reason, attempts:[], observations:[]};
    write(jobFile(root,id),job);
    state.latest = id; state.commit = current.commit; state.day = day; state.identity = current;
    state.readiness = publish(root,job,pending(job,reason));
    write(statePath,state);
    return {status:job.status, jobId:id, apps:current.inventory.length, trigger:job.trigger};
  });
}

// Metadata only: full artifact hash validation is already performed by loadRecipe.
// Do not decompress every guest memory chunk merely to read the module identity.
function snapshotMeta(file) {
  const fd = fs.openSync(file,'r');
  const bytes = (n,pos) => { const b=Buffer.alloc(n); check(fs.readSync(fd,b,0,n,pos)===n,'truncated snapshot'); return b; };
  try {
    const h=bytes(8,0); check(h.toString('ascii',0,4)==='WSNP' && h.readUInt32LE(4)===1,'unsupported snapshot');
    let pos=8;
    while (pos < fs.fstatSync(fd).size) {
      const h=bytes(8,pos), tag=h.toString('ascii',0,4); check(tag!=='WEND','snapshot META missing');
      const idLength=h.readUInt32LE(4); pos+=8+idLength;
      const lens=bytes(52,pos); pos+=52;
      const stored=lens.readUInt32LE(12)+lens.readUInt32LE(16)*2**32;
      check(Number.isSafeInteger(stored) && stored>=0,'invalid snapshot chunk');
      if(tag==='META') {
        check(lens[0]===0 && stored<1048576,'unsupported snapshot META codec/size');
        const data=bytes(stored,pos); check(sha(data)===lens.subarray(20,52).toString('hex'),'snapshot META hash mismatch');
        return JSON.parse(data);
      }
      pos+=stored;
    }
    throw Error('snapshot META missing');
  } finally { fs.closeSync(fd); }
}
function exactApps(suite, apps) {
  check(equal(suite.map(x=>x.recipe.app).sort(),[...apps].sort()),'complete fixed suite required; missing/extra app');
}
function loadQualifiedPair(root, job, submission) {
  check(equal(identity(root, job.identity.suiteRoot),job.identity),'stale source/module/recipe identity');
  check(job.identity.moduleSha256 && job.identity.sourcePatchSha256===null,'current sourcePatch/missing module cannot qualify');
  check(submission && !submission.synthetic,'synthetic evidence cannot qualify');
  const built=optional(path.join(home(root),'build-attestation.json'),null);
  check(built?.status==='passed' && built.commit===job.identity.commit && built.sourceTreeSha256===job.identity.sourceTreeSha256 &&
    built.sourcePatchSha256===null && built.moduleSha256===job.identity.moduleSha256 &&
    built.producerSha256===digest(__filename),'current module build provenance missing/stale; run perf-gate-job.cjs build before qualification');
  const apps=job.identity.inventory.map(x=>x.app);
  check(apps.length>0,'empty fixed suite');
  const sides={};
  for (const side of ['baseline','candidate']) {
    const directory=submission[side+'Suite']; check(typeof directory==='string','suite directory required');
    const suite=perf.loadSuite(path.resolve(root,directory)); exactApps(suite,apps);
    for (const l of suite) {
      check(l.recipe.commit===(side==='baseline'?job.baselineCommit:job.identity.commit),'exact source commit range required');
      check(l.recipe.sourcePatch===null,'sourcePatch measurements cannot qualify');
      const meta=snapshotMeta(l.artifacts.snapshot);
      if(l.qualification) {
        // loadRecipe independently validates the separate immutable proof and
        // both supervised full-state observations. No snapshot hash rewriting.
        check(l.qualification.side===side,'qualification side mismatch');
        const hostPaths=git(root,['ls-files','-z','--cached','--others','--exclude-standard','--','host.js','test/run.js','lib'])
          .toString().split('\0').filter(f=>f && fs.existsSync(path.join(root,f)));
        check(equal([...new Set(hostPaths)].sort(),l.qualification.hostSources.map(a=>a.path).sort()),'current host source set differs from qualified frozen host');
        for(const a of l.qualification.hostSources) check(digest(path.join(root,a.path))===a.sha256,'current host/schema differs from qualified frozen host: '+a.path);
      } else check(meta.moduleSha===l.recipe.wasm.sha256,'snapshot/module mismatch; arbitrary wasm replacement refused');
      if(side==='candidate') check(l.recipeSha256===job.identity.inventory.find(x=>x.app===l.recipe.app).recipeSha256,'candidate recipe drift');
    }
    sides[side]={suite};
  }
  // Both paths retain the identical snapshot, replay and full expected hashes.
  // Distinct code bodies additionally require the complete separate proof.
  const twin=sha(require('../lib/snapshot/wasm-state.js').prepareModuleBytes(fs.readFileSync(path.join(root,'build/wine-assembly.wasm'))));
  for (const before of sides.baseline.suite) {
    const after=sides.candidate.suite.find(l=>l.recipe.app===before.recipe.app);
    for(const key of ['input','snapshot','replay']) check(before.recipe[key].sha256===after.recipe[key].sha256,
      `${before.recipe.app}: pending cross-build qualification: ${key} drift (no supported semantic transformation)`);
    if(before.recipe.wasm.sha256!==after.recipe.wasm.sha256) {
      check(before.qualification && after.qualification &&
        equal(before.qualification.artifact,after.qualification.artifact) &&
        before.qualification.originalRecipeSha256===after.qualification.originalRecipeSha256,
        'distinct code requires the same complete crossbuild qualification');
    }
    check(after.recipe.wasm.sha256===job.identity.moduleSha256 || after.recipe.wasm.sha256===twin,'candidate module is not the exact current build or supported snapshot twin');
    check(equal(before.recipe.work,after.recipe.work) && equal(before.recipe.batch,after.recipe.batch),'fixed work/window drift');
  }
  return sides;
}

// Independently reconstruct every sample from its original native stdout,
// stderr, wait4 termination and /proc custody, rather than trusting summary CPU.
function nativeMedians(directory, suite, {cpuMetric: metric} = {}) {
  metric=perf.cpuMetric(metric);
  const batch=read(path.join(directory,'plan.json'));
  const result=read(path.join(directory,'result.json'));
  const lease=read(path.join(directory,'lease.json'));
  check(result.status==='complete' && result.benchmarkVerified===true && result.error===null,'native batch incomplete/unknown');
  check(bench.NAME.test(lease.name) && lease.id===result.boxId && lease.id!=='bx_69aem736','quiet wine-bench identity required');
  check(Number.isFinite(lease.startedAt) && lease.deadline>lease.startedAt && lease.deadline-lease.startedAt<=bench.CAP,'finite bench lease required');
  bench.owned({id:lease.id,name:lease.name,createdAt:lease.createdAt},lease);
  check(result.stopReceipt?.boxId===lease.id && ['archived','stopped'].includes(result.stopReceipt.verifiedState) &&
    equal(result.stopReceipt,lease.stopReceipt) && Number.isFinite(Date.parse(result.stopReceipt.verifiedAt)), 'verified archived/stopped cleanup required');
  check(Number.isInteger(batch.repeats) && batch.repeats>=5 && batch.repeats<=31 && batch.repeats%2===1,'odd native medians (5..31) required');
  check(batch.runnerSha256===digest(path.join(__dirname,'bench-box.js')),'native runner drift; historical producer requires explicit qualification');
  exactApps(batch.games.map(g=>({recipe:{app:g.app}})),suite.map(l=>l.recipe.app));
  const env=read(path.join(directory,'remote/environment.json'));
  check(equal(env,result.environment) && Number.isSafeInteger(env.cores) && env.cores>0 &&
    env.lscpu?.lscpu?.some(r=>r.field==='Model name:' && r.data?.trim()),'native CPU metadata missing');
  check(batch.counterSourceSha256===sha(fs.readFileSync(path.join(__dirname,'wat-microbench/cpurun.c'))) && env.counterSourceSha256===batch.counterSourceSha256,'native CPU counter source drift');
  check(Array.isArray(batch.files),'pinned native inputs missing');
  for(const name of ['wasm-sigs.js','log-format.js','replay-core.js']) {
    const pin=batch.files.find(f=>f.remote==='/home/user/bench/tools/wasm-replay/'+name);
    check(pin && /^[a-f0-9]{64}$/.test(pin.sha256),'native replay runner pin missing');
    // A diagnostic extension may have landed after this batch. Accept only the
    // identical pinned bytes recoverable from Git, never an assumed equivalent
    // version. This is historical runner provenance, not a current-build label.
    let matched=pin.sha256===digest(path.join(__dirname,'wasm-replay',name));
    if(!matched) {
      for(const revision of ['HEAD',...new Set(suite.map(l=>l.recipe.commit))]) {
        try { matched=sha(git(ROOT,['show',revision+':tools/wasm-replay/'+name]))===pin.sha256; } catch {}
        if(matched)break;
      }
    }
    check(matched,'native replay runner drift; exact pinned source unavailable');
  }
  const byKey=new Map(), sampleScopes=new Set();
  for(let rep=0;rep<batch.repeats;rep++) {
    const records=perf.readRecords(path.join(directory,'records','rep-'+rep),suite);
    perf.aggregate(suite,records,{cpuMetric:metric});
    for(const r of records) {
      const l=suite.find(l=>l.recipe.app===r.app), g=batch.games.find(g=>g.app===r.app);
      check(g.recipeSha256===l.recipeSha256 && g.moduleSha256===l.recipe.wasm.sha256 && equal(g.work,l.recipe.work),'planned recipe drift');
      check(equal(g.qualification,l.qualification?.artifact),'planned crossbuild qualification drift');
      check(equal(g.expected,read(l.artifacts.evidence).replayWindow),'planned replay drift');
      check(r.runnerSha256===batch.runnerSha256 && r.logs.length===1,'unqualified native producer/logs');
      const raw=read(path.join(directory,'records','rep-'+rep,r.logs[0].path));
      check(equal(raw.environment,env) && raw.runnerSha256===batch.runnerSha256,'sample environment/runner drift');
      const engine=r.engine.name==='d8'?'v8':'sm';
      const accepted=bench.acceptSample(raw.stdout,raw.stderr,raw.termination,g.expected,raw.custody,env.engines[engine],env.counterSha256);
      const scope=JSON.stringify([raw.custody.counterPid,raw.custody.enginePid,raw.custody.startToken]);
      check(!sampleScopes.has(scope),'duplicate native repetition scope'); sampleScopes.add(scope);
      check(equal(accepted.cpu,r.cpu) && equal(accepted.replay,r.correctness),'receipt CPU/correctness differs from independent native logs');
      check(r.engine.executableSha256===env.engines[engine].sha256 && r.engine.version===env.engines[engine].version && r.engine.host===env.host && r.engine.architecture===env.architecture,'engine identity drift');
      check(r.engine.tier==='default mixed tiering (compile/restore/tier-up included)','unqualified native tier');
      const key=r.app+'/'+r.engine.name;
      if(!byKey.has(key))byKey.set(key,[]);
      byKey.get(key).push(r);
    }
  }
  // Choose the actual middle observation; never synthesize user/system totals.
  const total=r=>perf.selectedCpuMicroseconds(r.cpu,metric);
  const records=[...byKey.values()].map(rs=>rs.sort((a,b)=>total(a)-total(b))[batch.repeats>>1]);
  perf.aggregate(suite,records,{cpuMetric:metric});
  return {suite,records,cpuMetric:metric,provenance:{cpuMetric:metric,boxId:result.boxId,stopReceipt:result.stopReceipt,repeats:batch.repeats,
    resultSha256:digest(path.join(directory,'result.json')),planSha256:digest(path.join(directory,'plan.json'))}};
}

function appendAlerts(root, job, report) {
  // Board itself is the durable dedup ledger. One O_APPEND write per alert;
  // a crash between board append and job checkpoint cannot send it twice.
  check(report.proposalOnly===true,'existing comparator projection required');
  if(report.entries.some(e=>e.synthetic))return;
  if(!['passed','regression'].includes(report.status))return;
  const board=path.join(root,'messageboard.txt');
  let prior=fs.existsSync(board)?fs.readFileSync(board,'utf8'):'';
  for(const entry of report.entries)for(const row of entry.performance.engines.filter(r=>r.regression)) {
    const metric=perf.cpuMetric(row.cpuMetric);
    const key=sha(JSON.stringify([report.commitRange,row.app,row.engine,row.identities,...(metric==='user'?['user']:[])]));
    const token='[perf-alert:'+key+']';
    if(prior.includes(token))continue;
    const line=`${new Date().toISOString()} perf-gate PERF REGRESSION ${row.app}/${row.engine} ${report.commitRange.range}: native median ${metric} CPU/frame ${row.cpuMsPerPresentedFrame.baseline} -> ${row.cpuMsPerPresentedFrame.candidate} ms (${row.cpuMsPerPresentedFrame.deltaPercent.toFixed(6)}%; >3%) ${token}\n`;
    fs.appendFileSync(board,line); prior+=line;
  }
}
async function prepare({root=ROOT,id,submission}) {
  perf.cpuMetric(submission?.cpuMetric);
  return locked(root,async()=>{
    const file=jobFile(root,id), job=read(file);
    check(read(path.join(home(root),'state.json')).latest===id,'superseded job');
    try {
      const sides=loadQualifiedPair(root,job,submission);
      const manifests={};
      for(const side of ['baseline','candidate']) {
        const manifest={task:'perf-gate-'+side,repeats:job.repeats,recipes:sides[side].suite.map(l=>l.directory)};
        // Verify all original bytes/segments before handing work to quietrunner.
        const plan=await bench.plan(manifest);
        manifests[side]={manifest,plan};
      }
      check(equal(identity(root,job.identity.suiteRoot),job.identity),'source changed during preparation');
      job.qualified={submission,manifests,preparedAt:new Date().toISOString(),
        requirement:'Both sides on the same independently verified quiet native host/engine identities; comparator rejects host/tier/version drift.'};
      job.status='queued-native'; job.reason=null; write(file,job);
      return {status:job.status,jobId:id};
    } catch(e) { job.status='pending-qualification'; job.reason=e.message; write(file,job); return {status:job.status,jobId:id,reason:e.message}; }
  });
}
async function consume({root=ROOT,id,submission}) {
  const cpuMetric=perf.cpuMetric(submission?.cpuMetric);
  return locked(root,async()=>{
    const file=jobFile(root,id), job=read(file);
    const state=read(path.join(home(root),'state.json'));
    check(state.latest===id,'superseded job cannot update readiness');
    job.attempts.push({at:new Date().toISOString(),status:'validating'}); write(file,job);
    try {
      const sides=loadQualifiedPair(root,job,submission);
      for(const side of ['baseline','candidate']) {
        check(typeof submission[side+'Batch']==='string','retained native batch required');
        sides[side]=nativeMedians(path.resolve(root,submission[side+'Batch']),sides[side].suite,{cpuMetric});
        job.observations.push({side,...sides[side].provenance}); write(file,job);
      }
      const request={apps:job.identity.inventory.map(x=>x.app),baselineCommit:job.baselineCommit,currentCommit:job.identity.commit,
        currentSourcePatchSha256:null,activeEmulatorRuns:null,lastMeasuredCommit:state.lastMeasuredCommit||null};
      const report=gate.evaluateMeasurements(sides.baseline,sides.candidate,request);
      check(['passed','regression'].includes(report.status),'incomplete comparison cannot pass');
      check(equal(identity(root,job.identity.suiteRoot),job.identity),'source changed during consumption');
      const readiness={schemaVersion:1,kind:'quiet-performance-readiness',jobId:id,identity:job.identity,
        checkedAt:new Date().toISOString(),status:report.status,entries:report.entries,
        commitRange:report.commitRange,provenance:job.observations};
      for(const e of readiness.entries)e.gate.source=path.join(home(root),'jobs',id+'.comparison.json');
      write(path.join(home(root),'jobs',id+'.comparison.json'),report);
      appendAlerts(root,job,report);
      job.status=report.status; job.attempts.at(-1).status=report.status; write(file,job);
      state.readiness=publish(root,job,readiness); state.lastMeasuredCommit=job.identity.commit;
      write(path.join(home(root),'state.json'),state);
      return {status:job.status,jobId:id};
    } catch(e) {
      job.status='pending-qualification'; job.reason=e.message; job.attempts.at(-1).status='rejected'; job.attempts.at(-1).reason=e.message;
      write(file,job); state.readiness=publish(root,job,pending(job,e.message)); write(path.join(home(root),'state.json'),state);
      return {status:job.status,jobId:id,reason:e.message};
    }
  });
}
async function observe({root=ROOT,id,batch:directory,cpuMetric}) {
  cpuMetric=perf.cpuMetric(cpuMetric);
  return locked(root,async()=>{
    const file=jobFile(root,id), job=read(file);
    const batch=read(path.join(directory,'plan.json'));
    const suite=batch.games.map(g=>perf.loadRecipe(g.directory));
    const validated=nativeMedians(directory,suite,{cpuMetric});
    const rows=perf.aggregate(validated.suite,validated.records,{cpuMetric}).rows;
    const observation={kind:'historical-native-medians',...validated.provenance,rows,
      identities:suite.map(l=>({app:l.recipe.app,commit:l.recipe.commit,sourcePatchSha256:l.recipe.sourcePatch?.sha256??null,recipeSha256:l.recipeSha256,moduleSha256:l.recipe.wasm.sha256})),
      qualification:'Historical observed work only; never current-build comparison or a passing gate.'};
    if(!job.observations.some(o=>o.resultSha256===observation.resultSha256 && o.kind===observation.kind && perf.cpuMetric(o.cpuMetric)===cpuMetric))job.observations.push(observation);
    write(file,job);
    return {status:job.status,jobId:id,observation};
  });
}
function build({root=ROOT}={}) {
  // An existing build/*.wasm file alone cannot prove which sources produced it.
  // This is a compilation/check command, never an emulator or CPU benchmark.
  check(path.resolve(root)===ROOT,'build attestation is only supported in the maintained checkout');
  const before=identity(root), dir=home(root);fs.mkdirSync(dir,{recursive:true});
  const log=path.join(dir,'build.log'), fd=fs.openSync(log,'w',0o600);
  let error=null, buildExitCode=0;
  try { execFileSync('flock',['/tmp/wine-build.lock','bash','tools/build.sh'],{cwd:root,timeout:1200000,stdio:['ignore',fd,fd]}); }
  catch(e) { buildExitCode=e.status??null; error='locked build failed: '+(e.status??e.signal??e.code); }
  finally { fs.closeSync(fd); }
  const after=identity(root);
  if(!error && (before.commit!==after.commit || before.sourceTreeSha256!==after.sourceTreeSha256 || before.sourcePatchSha256!==after.sourcePatchSha256))error='source changed during build; provenance not qualified';
  const receipt={status:error?'rejected':'passed',error,buildExitCode,commit:after.commit,sourceTreeSha256:after.sourceTreeSha256,
    sourcePatchSha256:after.sourcePatchSha256,moduleSha256:after.moduleSha256,producerSha256:digest(__filename),
    logSha256:digest(log),finishedAt:new Date().toISOString()};
  write(path.join(dir,'build-attestation.json'),receipt);
  return receipt;
}
async function main(argv=process.argv.slice(2)) {
  const [command,...args]=argv, options={};
  for(const a of args) {
    if(a.startsWith('--cpu-metric=')) {
      check(command==='observe' && !Object.hasOwn(options,'cpuMetric'),'cpu metric option only for observe; consume/prepare use submission.cpuMetric');
      options.cpuMetric=perf.cpuMetric(a.slice('--cpu-metric='.length)); continue;
    }
    const m=/^--(root|id|submission|batch)=(.+)$/.exec(a); check(m && !Object.hasOwn(options,m[1]),'invalid/duplicate option'); options[m[1]]=m[2];
  }
  if(options.submission)options.submission=read(options.submission);
  const result=command==='tick'?await tick(options):command==='consume'?await consume(options):command==='prepare'?await prepare(options):command==='observe'?await observe(options):command==='build'?build(options):null;
  check(result,'use tick, build, observe --id=ID --batch=DIR, or prepare/consume --id=ID --submission=FILE'); console.log(JSON.stringify(result,null,2));
  return ['passed','unchanged','disabled'].includes(result.status)?0:result.status==='regression'?2:3;
}
module.exports={tick,prepare,consume,observe,build,identity,home,jobFile,nativeMedians,snapshotMeta,loadQualifiedPair,appendAlerts,main};
if(require.main===module)main().then(c=>{process.exitCode=c;}).catch(e=>{console.error('perf-gate-job: '+e.message);process.exitCode=1;});
