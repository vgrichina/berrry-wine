'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {create, sourceLoader, parsePatch, applyPatch, privateWorkers, prepareSystemData, sourceFilesystem, sha} = require('./ta-runtime-entry.cjs');
const record = (file, text, format = 'cjs') => ({file, format,
  base64: Buffer.from(text).toString('base64'), sha256: sha(text)});

async function unit() {
  const root = path.resolve('/virtual-ta');
  const a = root + '/a.cjs', b = root + '/b.cjs', c = root + '/c.mjs';
  const records = [record(a, "exports.run=()=>import('./chosen'); exports.bad=()=>import('./b.cjs');\n"),
    record(b, 'module.exports={value:41};\n'), record(c, "import value from './original'; export const answer=value.value+1;\n", 'esm')];
  const edges = [{from: a, specifier: './chosen', to: c, sha256: records[2].sha256},
    {from: c, specifier: './original', to: b, sha256: records[1].sha256}];
  const loader = sourceLoader(records, edges);
  require.cache[b] = {exports: {value: 999}};
  try { assert.equal((await loader.load(a).run()).answer, 42); }
  finally { delete require.cache[b]; }
  await assert.rejects(loader.load(a).bad(), /unpinned dynamic/);
  assert.throws(() => sourceLoader(records, [{...edges[0], sha256: '0'.repeat(64)}]), /dynamic import pin/);
  assert.throws(() => sourceLoader([...records, records[0]], edges), /authentication/);
  assert.throws(() => sourceLoader([{...records[0], base64: Buffer.from('drift').toString('base64')}], []), /authentication/);
  const missing = sourceLoader([record(a, "require('./not-prepared.cjs');\n")], []);
  assert.throws(() => missing.load(a), /missing private source/);
  assert.throws(() => sourceLoader([record(a, "require('not-pinned-package');\n")], []).load(a), /unprepared package/);
  const bytes = Buffer.from('one\n\nlast');
  const patch = 'diff --git a/x b/x\n--- /dev/null\n+++ b/x\n@@ -0,0 +1,3 @@\n+one\n+\n+last\n\\ No newline at end of file\n';
  assert.deepEqual(applyPatch(Buffer.alloc(0), parsePatch(patch).get('x')), bytes);
  assert.throws(() => applyPatch(Buffer.from('wrong\n'), parsePatch('diff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -1 +1 @@\n-old\n+new\n').get('x')), /patch context/);
  const main = root + '/main.cjs';
  assert(sourceLoader([record(main, 'module.exports=require.main===module&&module.require===require;\n')], [], {}, main).load(main));
  const packageUser = record(a, "module.exports=[require('chosen').value,require.resolve('chosen')];");
  const bindings = [{from:a,specifier:'chosen',to:b,sha256:records[1].sha256}];
  const packageLoader = sourceLoader([packageUser, records[1]], [], {}, undefined, bindings);
  bindings[0].to = '/drift';
  assert.deepEqual(packageLoader.load(a), [41,b]);
  assert.throws(() => sourceLoader([packageUser,records[1]], [], {}, undefined,
    [{from:a,specifier:'chosen',to:b,sha256:'0'.repeat(64)}]), /package import pin/);
  assert.throws(() => sourceLoader([packageUser,records[1]], [], {}, undefined,
    [{from:a,specifier:'node:fs',to:b,sha256:records[1].sha256}]), /package import pin/);
  const systemRecords = [record(root+'/lib/process-boot.js',
    "exports.SYSTEM_DATA_FILES=[{url:'test/stdole2.tlb',localOnly:true},{url:'test/stdole32.tlb',localOnly:true},{url:'test/required.dat'}];"),
    record(root+'/lib/font-substitutions.js',
      "exports.BUNDLED_BITMAP_FONTS=['system.fon'];exports.fontMounts=()=>[{file:'face.ttf'}];exports.optionalFontMounts=(c,o)=>o.isAvailable('optional.ttf')?[{file:'optional.ttf'}]:[];")];
  const data = new Map(['test/stdole2.tlb','test/required.dat','fonts/system.fon','fonts/face.ttf','fonts/substitutions.json']
    .map(f=>[root+'/'+f,Buffer.from(f.endsWith('.json')?'{}':f)]));
  const opts = {root, records:systemRecords, exists:f=>data.has(f), readFile:f=>{if(!data.has(f))throw Error('missing');return data.get(f);}};
  const prepared = prepareSystemData(opts);
  assert.equal(prepared.pins.length,5);
  assert.deepEqual(prepared.absent,[root+'/test/stdole32.tlb']);
  assert.equal(prepared.pins[0].sha256,sha(data.get(root+'/test/stdole2.tlb')));
  assert(prepared.provenance.startsWith('fresh launch'));
  data.delete(root+'/test/required.dat');data.delete(root+'/fonts/system.fon');
  assert.throws(()=>prepareSystemData(opts),e=>e.failures.length===2 && e.failures.every(x=>/required.dat|system.fon/.test(x.file)));
  assert.throws(()=>prepareSystemData({...opts,records:[]}),/missing private entry/);
  // Binary bytes, BOM, CRLF and no trailing newline are hashed unchanged.
  const exact = Buffer.from([0xef,0xbb,0xbf,0x78,0x0d,0x0a,0xff]);
  const original = {...record(a,exact),bytes:exact.length};
  let delegated = 0;
  const bridge = sourceFilesystem([original], {readFileSync(file) {
    delegated++; if (file === root+'/data') return Buffer.from('data');
    throw Error('DATA_READ_REFUSED');
  }});
  original.base64 = Buffer.from('changed').toString('base64');
  const first = bridge.fs.readFileSync(a);assert.deepEqual(first,exact);first.fill(0);
  assert.deepEqual(bridge.fs.readFileSync(a),exact);
  assert.equal(bridge.fs.readFileSync(a,'latin1'),exact.toString('latin1'));
  assert.equal(bridge.fs.readFileSync(a,{encoding:'base64'}),exact.toString('base64'));
  assert.equal(bridge.fs.existsSync(a),true);assert.equal(delegated,0);
  assert.equal(bridge.fs.readFileSync(root+'/data').toString(),'data');
  assert.throws(()=>bridge.fs.readFileSync(root+'/missing'),/DATA_READ_REFUSED/);
  assert.throws(()=>sourceFilesystem([]).fs.readFileSync(a),/unprepared source filesystem/);
  for(const changed of [{sha256:'0'.repeat(64)},{bytes:exact.length+1},{base64:Buffer.from('bad').toString('base64')}])
    assert.throws(()=>sourceFilesystem([{...record(a,exact),bytes:exact.length,...changed}]),/source authentication/);
  assert.throws(()=>sourceFilesystem([record(a,exact),record(a,exact)]),/source authentication/);
  assert.throws(()=>sourceFilesystem([record(root+'/x/../a.cjs',exact)]),/source authentication/);
  const audit=bridge.accesses;audit[0].file='drift';assert.equal(bridge.accesses[0].file,a);
  bridge.close();assert.throws(()=>bridge.fs.readFileSync(a),/closed/);
  // A complete authored startup reaches its allocation fence only after all
  // source hash reads, with no disk or module-cache source fallback.
  const bootFile=root+'/boot.cjs', observer=root+'/observer.cjs', com=root+'/com.cjs';
  const boot = record(bootFile,"const fs=require('fs');module.exports=()=>{require('./observer.cjs')(fs.readFileSync(__filename));require('./com.cjs')();throw Error('ALLOCATION_FENCE');};");
  const ob = record(observer,"module.exports=b=>{if(!b.length)throw Error('runner absent');require('fs').readFileSync(__filename);};");
  const co = record(com,"module.exports=()=>require('fs').readFileSync(require.resolve('./observer.cjs'));");
  const all=[boot,ob,co], startupFS=sourceFilesystem(all);
  const startupLoader=sourceLoader(all,[],{'fs':startupFS.fs});
  assert.throws(()=>startupLoader.load(bootFile)(),/ALLOCATION_FENCE/);
  assert.deepEqual(startupFS.accesses.map(x=>x.file),[bootFile,observer,observer]);
  const incomplete=sourceFilesystem([boot,co]);
  assert.throws(()=>sourceLoader(all,[],{'fs':incomplete.fs}).load(bootFile)(),/unprepared source filesystem/);
  startupLoader.close();startupFS.close();incomplete.close();
  return {checks: 35, synthetic: true};
}

// Authored finite child: original guest clock is consumed through the real
// pinned dynamic loader; protocol replies are fixture values, never game proof.
const fixture = `'use strict';
const watchdog=setTimeout(()=>process.exit(91),5000);
(async()=>{
 const {createGuestClockSource}=await import('../lib/guest-clock.js');
 const clock=createGuestClockSource({batchClock:{getTicks:()=>123,batchTicks:()=>120}});
 if(clock.ticks()!==123||clock.publish()!==120)throw Error('original clock failed');
 const mode=process.argv[2];let batch=25896,index=0;
 if(mode==='startup-error'){
  process.stderr.write('x'.repeat(6000)+'\\n');
  throw Error('AUTHORED_STARTUP_FAILURE before first reply');
 }
 if(mode==='signal'){clearTimeout(watchdog);process.stderr.write('AUTHORED_STARTUP_SIGNAL\\n');process.kill(process.pid,'SIGTERM');return}
 if(mode==='missing')require('../lib/unprepared-ta-source.cjs');
 const rl=require('node:readline').createInterface({input:process.stdin});
 rl.on('line',line=>{
  const q=JSON.parse(line),i=index++;process.stderr.write('received:'+i+'\\n');
  if(mode==='wait'||mode==='deadline')return;
  if(mode==='cancel'&&i>0)return;
  if(mode==='exit'){clearTimeout(watchdog);process.exit(7);return}
  if(q.action==='step')batch+=q.n;
  const value=q.cmd?{queued:true,batch}:q.action==='step'?{ran:q.n,steps:q.n,frozen:true,batch}:q.action==='png'?{batch,frozen:true,path:q.path,bytes:123}:{quitting:true};
  if(mode==='batch'&&i===4)value.batch++;
  process.stdout.write('[ctl] '+JSON.stringify({id:q.id,ok:true,value})+'\\n');
  if(q.action==='quit'){clearTimeout(watchdog);setTimeout(()=>{rl.close();process.stdin.destroy()},30)}
 });
})().catch(e=>{clearTimeout(watchdog);console.error(e.stack);process.exitCode=1});
`;

async function authenticSuite(config) {
  const {root, records, guard, directory, node, inputs, plan, dispatcher} = config;
  const entry = path.join(root, 'test/ta-finite-runtime-fixture.cjs');
  const target = path.join(root, 'lib/guest-clock.js');
  const clock = records.find(r => r.file === target); assert(clock);
  const all = [...records, record(entry, fixture)];
  const edge = {from: entry, specifier: '../lib/guest-clock.js', to: target, sha256: clock.sha256};
  const options = {root, records: all, guard, node, inputs, dynamicImports: [edge], dispatcher,
    native: path.join(root, 'tools/native-supervise.cjs'), control: path.join(root, 'test/control-session.js')};
  const children = [], checks = [];
  const runtime = (name, mode = 'ok') => ({entry, args: [mode], plan: plan.commands,
    outputRoot: plan.outputRoot, runDirectory: path.join(directory, name), totalMs: 3500, ackMs: 1200});
  async function run(name, opts = options, r = runtime(name), expected) {
    let result, error;
    try { result = await create(opts).run(r); } catch (e) { error = e; result = e.result; }
    if (expected) assert.match(error?.message || '', expected, name);
    else assert.ifError(error);
    if (result?.observation) {
      const s = result.observation;
      assert(s.close && s.stdoutEOF && s.stderrEOF && s.absent && s.procAbsent !== false, name);
      assert.throws(() => process.kill(s.pid, 0), {code: 'ESRCH'});
      // Separate finite observer process, independent of adapter kill0/proc checks.
      const cp = require('node:child_process');
      const observer = cp.spawnSync(node.file, ['-e', 'try{process.kill(Number(process.argv[1]),0);process.exit(2)}catch(e){if(e.code!=="ESRCH")process.exit(3)}', String(s.pid)],
        {timeout: 2000, stdio: 'pipe', maxBuffer: 4096});
      assert.equal(observer.status, 0); s.independentObserver = {status: observer.status, signal: observer.signal};
      children.push({...s, name});
    }
    checks.push({name, error: error?.message || null, pid: result?.observation?.pid || null});
    return result;
  }
  const good = await run('full-plan');
  assert.equal(good.dispatched.receipts.length, 181);
  assert.equal(good.dispatched.batch, 33653);
  assert(good.observation.stderr.includes('received:180'));
  assert.equal(good.startupFailure,null);
  const startupError=await run('startup-error',options,runtime('startup-error','startup-error'),/AUTHORED_STARTUP_FAILURE/);
  assert.equal(startupError.startupFailure.phase,'before-first-control-reply');
  assert.equal(startupError.startupFailure.code,1);
  assert.equal(startupError.startupFailure.signal,null);
  assert.equal(startupError.dispatched.receipts.length,0);
  assert.match(startupError.observation.stderr,/AUTHORED_STARTUP_FAILURE/);
  assert.equal(startupError.startupFailure.stderrTail.length,4096);
  assert.equal(startupError.startupFailure.stderrTail,startupError.observation.stderr.slice(-4096));
  assert(!startupError.observation.stderr.includes('received:'));
  const mismatched = await run('batch-mismatch', options, runtime('batch-mismatch', 'batch'), /ACK batch mismatch/);
  assert.equal(mismatched.observation.stderr.split('\n').filter(l=>l.startsWith('received:')).length,5);
  const exited = await run('child-exit', options, runtime('child-exit', 'exit'), /child exit|stdout EOF|stderr EOF|control session closed|closed before/);
  assert.equal(exited.dispatched.completed, false);
  assert.equal(exited.startupFailure.code,7);
  const signalled=await run('startup-signal',options,runtime('startup-signal','signal'),/child exit|stdout EOF|stderr EOF|control session closed|closed before/);
  assert.equal(signalled.observation.close.signal,'SIGTERM');
  assert.equal(signalled.startupFailure,null);
  assert.equal(signalled.dispatched.receipts.length,0);
  assert.match(signalled.observation.stderr,/AUTHORED_STARTUP_SIGNAL/);
  const timed = await run('ack-timeout', options, runtime('ack-timeout', 'wait'), /ACK|deadline/);
  assert.equal(timed.startupFailure,null);
  assert.equal(timed.observation.close.code,null);
  assert.equal(timed.observation.close.signal,'SIGTERM');
  assert.equal(timed.observation.stderr.split('\n').filter(l=>l.startsWith('received:')).length,1);
  const deadline=await run('total-timeout',options,
    {...runtime('total-timeout','deadline'),totalMs:900,ackMs:3000},/deadline|ACK|stdout EOF|stderr EOF|child exit|control session closed/);
  assert.equal(deadline.startupFailure,null);
  assert.equal(deadline.dispatched.receipts.length,0);
  assert.equal(deadline.observation.close.signal,'SIGTERM');
  assert.equal(deadline.receipt.terminationCause.source,'runtime-deadline');
  assert.equal(deadline.observation.stderr.split('\n').filter(l=>l.startsWith('received:')).length,1);
  const abort = new AbortController();
  const cancelled = runtime('cancel-running', 'cancel'); cancelled.signal = abort.signal;
  let transferring = false, zeroes = 0, cancelTimer;
  const cancelGuard = n => { guard(n); if(n>262144)transferring=true;
    else if(transferring&&n===0&&++zeroes===3)cancelTimer=setTimeout(()=>abort.abort(),20); };
  const fallback = setTimeout(() => abort.abort(), 2500);
  try {
    const result = await run('cancel-running', {...options,guard:cancelGuard}, cancelled, /cancelled/);
    const sent = result.observation.stderr.split('\n').filter(l=>l.startsWith('received:')).length;
    assert(sent>=1&&sent<=2);
  } finally { clearTimeout(cancelTimer); clearTimeout(fallback); }
  let nativeSetup = false;
  const setupGuard = n => { guard(n); if (n > 262144) nativeSetup = true;
    else if (n === 0 && nativeSetup) throw Error('fixture setup failure'); };
  await run('setup-failure', {...options, guard: setupGuard}, runtime('setup-failure'), /fixture setup failure/);
  await run('dynamic-denied', {...options, dynamicImports: []}, runtime('dynamic-denied'), /child exit|stdout EOF|stderr EOF|closed before|control session closed/);
  await run('missing-child-import', options, runtime('missing-child-import','missing'), /child exit|stdout EOF|stderr EOF|closed before|control session closed/);
  const missingRecords = all.filter(r => r.file !== target);
  assert.throws(() => create({...options, records: missingRecords}), /dynamic import pin/);
  const changed = all.map(r => r.file === target ? {...r, base64: Buffer.from('drift').toString('base64')} : r);
  assert.throws(() => create({...options, records: changed}), /source authentication/);
  const before = new AbortController(); before.abort();
  await assert.rejects(create(options).run({...runtime('cancel-before'), signal: before.signal}), /cancelled before setup/);
  const once = create(options);
  await assert.rejects(once.run({...runtime('missing-entry'), entry: entry + '-missing'}), /missing child source/);
  await assert.rejects(once.run(runtime('reuse')), /already used/);
  const fs = require('node:fs'), input = path.join(directory, 'owned-drift-input');
  guard(5); fs.writeFileSync(input, 'first');
  try {
    const prepared = create({...options, inputs: [...inputs, {file:input,sha256:sha('first')}]});
    guard(5); fs.writeFileSync(input, 'drift');
    await assert.rejects(prepared.run(runtime('drift-before-child')), /input drift/);
  } finally { fs.unlinkSync(input); }
  return {checks, children, negativePreSpawnChecks: 6, originalClockSelectedImport: true,
    fullPlan: {commands: 181, initialBatch: 25896, finalBatch: 33653}, authoredFixture: true};
}
// Recovered original CLI, renderer and PNG package execute in the very same
// native-supervised fd3 route used by run(). No extracted CLI fragments.
async function dependencySuite(config) {
  const {root, records, packageImports, node, inputs, guard, directory, dispatcher} = config;
  const options = {root, records, packageImports, node, inputs, guard, dispatcher,
    native:path.join(root,'tools/native-supervise.cjs'), control:path.join(root,'test/control-session.js')};
  const children = [], checks = [];
  const runtime = name => ({entry:path.join(root,'test/run.js'), args:[], dependencyProbe:true,
    totalMs:4000, runDirectory:path.join(directory,name)});
  async function run(name, opts = options, expected, signal) {
    let result, error;
    try { result = await create(opts).run({...runtime(name),signal}); }
    catch(e) { error=e; result=e.result; }
    if(expected)assert.match(error?.message||'',expected,name);else assert.ifError(error);
    const s=result?.observation;
    assert(s?.close&&s.stdoutEOF&&s.stderrEOF&&s.absent&&s.procAbsent!==false,name);
    const observer=require('node:child_process').spawnSync(node.file,['-e',
      'const fs=require("node:fs"),p=Number(process.argv[1]);if(fs.existsSync("/proc/"+p))process.exit(4);try{process.kill(p,0);process.exit(2)}catch(e){if(e.code!=="ESRCH")process.exit(3)}',String(s.pid)],
      {timeout:2000,maxBuffer:4096,stdio:'pipe'});
    assert.equal(observer.status,0);s.independentObserver={status:observer.status,signal:observer.signal};
    children.push({name,...s});checks.push({name,error:error?.message||null,pid:s.pid});return result;
  }
  const good=await run('original-selected-rendering');
  assert.equal(good.dependency.entry,path.join(root,'test/run.js'));
  assert.equal(good.dependency.gameBoot,false);
  assert.deepEqual(good.dependency.pixels,[17,34,51,255,68,85,102,255]);
  const internal=path.join(root,'node_modules/pngjs/lib/packer-sync.js');
  assert(records.some(r=>r.file===internal));
  const missing=await run('missing-package-member',{...options,records:records.filter(r=>r.file!==internal)},/dependency probe failed/);
  assert.match(missing.observation.stderr,/missing private source/);
  const denied=await run('missing-package-edge',{...options,packageImports:[]},/dependency probe failed/);
  assert.match(denied.observation.stderr,/original rendering import failed/);
  // Fault injection at the actual pipe write, outside the private loader.
  // The target and original supervisor are real; no source is executed after
  // an altered transfer, even if an altered record carries a matching hash.
  async function transferFault(name, mutate) {
    const cp=require('node:child_process'),spawn=cp.spawn;
    let injected=false;
    cp.spawn=function(...args) {
      const child=spawn(...args);
      if(child.stdio[3]) {
        const end=child.stdio[3].end.bind(child.stdio[3]);
        child.stdio[3].end=function(bytes,...rest) {injected=true;return end(mutate(bytes),...rest);};
      }
      return child;
    };
    try {
      const result=await run(name,options,/dependency probe failed/);
      assert(injected);assert.match(result.observation.stderr,/runtime transfer digest/);
    }finally{cp.spawn=spawn;}
  }
  await transferFault('corrupt-transfer',bytes=>{const b=Buffer.from(bytes);b[0]^=1;return b;});
  await transferFault('source-and-pin-drift',bytes=>{
    const b=JSON.parse(bytes),r=b.records.find(r=>r.file===internal);
    r.base64=Buffer.from('module.exports={};').toString('base64');r.sha256=sha('module.exports={};');delete r.bytes;
    return Buffer.from(JSON.stringify(b));
  });
  const abort=new AbortController();let admitted=false,timer;
  const cancellationGuard=n=>{guard(n);if(n>262144)admitted=true;else if(admitted&&n===0&&!timer)timer=setTimeout(()=>abort.abort(),1);};
  try {await run('cancel-child',{...options,guard:cancellationGuard},/cancelled/,abort.signal);}
  finally {clearTimeout(timer);}
  let allocated=false;
  const setupGuard=n=>{guard(n);if(n>262144)allocated=true;else if(allocated&&n===0)throw Error('dependency setup failure');};
  await run('setup-failure',{...options,guard:setupGuard},/dependency setup failure/);
  const pkg=records.find(r=>r.file===internal);
  assert.throws(()=>create({...options,records:records.map(r=>r===pkg?{...r,base64:Buffer.from('corrupt').toString('base64')}:r)}),/source authentication/);
  assert.throws(()=>create({...options,packageImports:packageImports.map(e=>({...e,sha256:'0'.repeat(64)}))}),/package import pin/);
  const pre=new AbortController();pre.abort();
  await assert.rejects(create(options).run({...runtime('pre-cancel'),signal:pre.signal}),/cancelled before setup/);
  const fs=require('node:fs'),input=path.join(directory,'drift-input');
  guard(5);fs.writeFileSync(input,'first');
  try {
    const prepared=create({...options,inputs:[...inputs,{file:input,sha256:sha('first')}]});
    guard(5);fs.writeFileSync(input,'drift');
    await assert.rejects(prepared.run(runtime('input-drift')),/input drift/);
  }finally{fs.unlinkSync(input);}
  return {checks,children,dependency:good.dependency,preSpawnNegatives:4,fullRunnerBooted:false};
}
// Original argv is supplied as authenticated DATA by the caller. No tracked
// test knows an evidence path or executes a historical helper.
async function startupSuite(config) {
  const {root, records, packageImports, node, inputs, guard, directory, startupProbe} = config;
  const options = {root,records,packageImports,node,inputs,guard,native:path.join(root,'tools/native-supervise.cjs')};
  const runtime = name => ({entry:path.join(root,'test/run.js'),args:[],startupProbe,
    ...(config.workerProbe ? {workerProbe:{directory:path.join(directory,name+'-socket')}} : {}),
    totalMs:6000,runDirectory:path.join(directory,name)});
  const checks=[],children=[];
  async function run(name,opts=options,expected,signal) {
    let result,error;
    try {result=await create(opts).run({...runtime(name),signal});}catch(e){error=e;result=e.result;}
    if(expected)assert.match(error?.message||'',expected,name);else assert.ifError(error);
    const s=result?.observation;
    assert(s?.close&&s.stdoutEOF&&s.stderrEOF&&s.absent&&s.procAbsent!==false,name);
    const observer=require('node:child_process').spawnSync(node.file,['-e',
      'const fs=require("node:fs"),p=Number(process.argv[1]);if(fs.existsSync("/proc/"+p))process.exit(4);try{process.kill(p,0);process.exit(2)}catch(e){if(e.code!=="ESRCH")process.exit(3)}',String(s.pid)],
      {timeout:2000,maxBuffer:4096,stdio:'pipe'});
    assert.equal(observer.status,0);s.independentObserver={status:observer.status,signal:observer.signal};
    if(config.workerProbe)assert.equal(require('node:fs').existsSync(runtime(name).workerProbe.directory),false);
    assert.equal(result.dispatched,null);children.push({name,...s});checks.push({name,error:error?.message||null,pid:s.pid});return result;
  }
  const good=await run('original-registered-startup');
  const d=good.dependency;
  assert.equal(d.app,'total_annihilation_demo');
  assert.equal(d.snapshot.loadPath,startupProbe.snapshot.file);
  assert.equal(d.snapshot.meta.exe,path.join(root,d.manifest.exe));
  assert(d.snapshot.fingerprint.includes('--batch-size=20000'));
  assert(d.snapshot.fingerprint.includes('--tick-ms-per-batch=16'));
  assert.equal(d.manifest.files.length,1);
  assert.equal(d.manifest.files[0].vfsPath,'c:\\tademo.hpi');
  assert.equal(d.manifest.files[0].size,20474804);
  assert.equal(d.moduleReadFenced,true);assert.equal(d.historicalPreloadExecuted,false);
  assert.equal(d.snapshotRestored,false);assert.equal(d.guestAllocated,false);assert.equal(d.gameBoot,false);
  const originalArgs=JSON.parse(Buffer.from(startupProbe.arguments.base64,'base64')).slice(3);
  assert.deepEqual(d.args,originalArgs,'fresh desktop must preserve original execution arguments');
  const originalSession=sourceLoader(records,[],{},undefined,packageImports).load(path.join(root,'lib/snapshot/session.js'));
  assert.deepEqual(d.snapshot.fingerprint,originalSession.runFingerprint(originalArgs));
  assert(!d.snapshot.fingerprint.includes('--spawned-child'));
  assert(d.loaded.includes(path.join(root,'test/run.js')));
  for(const file of ['lib/apps.js','lib/snapshot/session.js','lib/snapshot/process-tree.js'])assert(d.loaded.includes(path.join(root,file)));
  assert.deepEqual(d.accesses.map(x=>x.op),['exists','exists','read']);
  assert(d.accesses.every(x=>x.file===startupProbe.module.file));
  if(config.workerProbe) {
    // The ordinary CLI constructs its client after the module-read fence.
    // The probe's fresh authority/client pair still executes original bytes.
    assert.equal(d.workerTransfer.cliClient,false);
    assert.equal(d.workerTransfer.cliPreparedClient,false);
    assert(d.workerTransfer.explicitFreshChildContext);
    assert.equal(d.workerTransfer.historicalEnvironment,'UNKNOWN');
    assert.deepEqual(d.workerTransfer.starts.map(s=>s.role),['desktop-authority','desktop-client']);
    assert(d.workerTransfer.starts.every(s=>s.bootstrap&&s.wait!=='timed-out'));
    assert.equal(new Set(d.workerTransfer.starts.map(s=>s.threadId)).size,2);
  }
  const missing=await run('missing-original-registry',
    {...options,records:records.filter(r=>r.file!==path.join(root,'lib/apps.js'))},/dependency probe failed/);
  assert.match(missing.observation.stderr,/missing private entry/);
  const session=await run('missing-snapshot-process-tree',
    {...options,records:records.filter(r=>r.file!==path.join(root,'lib/snapshot/process-tree.js'))},/dependency probe failed/);
  assert.match(session.observation.stderr,/missing private source/);
  const cp=require('node:child_process');
  async function transferFault(name,mutate) {
    const spawn=cp.spawn;let injected=false;
    cp.spawn=function(...args){const child=spawn(...args);if(child.stdio[3]){
      const end=child.stdio[3].end.bind(child.stdio[3]);child.stdio[3].end=(bytes,...rest)=>{injected=true;return end(mutate(bytes),...rest);};
    }return child;};
    try {const result=await run(name,options,/dependency probe failed/);assert(injected);assert.match(result.observation.stderr,/runtime transfer digest/);}
    finally {cp.spawn=spawn;}
  }
  await transferFault('corrupt-argv-transfer',bytes=>{const b=JSON.parse(bytes);b.startup.arguments.base64=Buffer.from('corrupt').toString('base64');return Buffer.from(JSON.stringify(b));});
  await transferFault('argv-and-pin-drift',bytes=>{const b=JSON.parse(bytes),a=b.startup.arguments;
    const text=Buffer.from(a.base64,'base64').toString().replace('total_annihilation_demo','sol');
    a.base64=Buffer.from(text).toString('base64');a.sha256=sha(text);a.bytes=Buffer.byteLength(text);return Buffer.from(JSON.stringify(b));});
  const abort=new AbortController();let admitted=false,timer;
  const cancelGuard=n=>{guard(n);if(n>262144)admitted=true;else if(admitted&&n===0&&!timer)timer=setTimeout(()=>abort.abort(),1);};
  try {await run('cancel-startup',{...options,guard:cancelGuard},/cancelled/,abort.signal);}
  finally {clearTimeout(timer);}
  let allocated=false;
  const setupGuard=n=>{guard(n);if(n>262144)allocated=true;else if(allocated&&n===0)throw Error('startup setup failure');};
  await run('startup-setup-failure',{...options,guard:setupGuard},/startup setup failure/);
  await assert.rejects(create(options).run({...runtime('corrupt-arguments'),startupProbe:{...startupProbe,
    arguments:{...startupProbe.arguments,base64:Buffer.from('corrupt').toString('base64')}}}),/startup arguments authentication/);
  await assert.rejects(create(options).run({...runtime('missing-input-pin'),startupProbe:{...startupProbe,
    snapshot:{...startupProbe.snapshot,sha256:'0'.repeat(64)}}}),/unpinned startup input/);
  const pre=new AbortController();pre.abort();
  await assert.rejects(create(options).run({...runtime('cancel-before'),signal:pre.signal}),/cancelled before setup/);
  const fs=require('node:fs'),input=path.join(directory,'drift-input');guard(5);fs.writeFileSync(input,'first');
  try {
    const prepared=create({...options,inputs:[...inputs,{file:input,sha256:sha('first')}]});
    guard(5);fs.writeFileSync(input,'drift');await assert.rejects(prepared.run(runtime('input-drift')),/input drift/);
    assert.throws(()=>create({...options,inputs:[...inputs,{file:input+'-missing',sha256:sha('first')}]}),/ENOENT/);
  }finally{fs.unlinkSync(input);}
  return {checks,children,dependency:d,preSpawnNegatives:5,originalEnvironmentKnown:false,
    manifestResolved:true,snapshotSessionConfigured:true,snapshotRestoreQualified:false,
    freshDesktopWorkerTransferQualified:!!config.workerProbe,historicalWorkerTransferQualified:false};
}
// Small authored entry exercises the actual Worker boundary without guest
// allocation. No test reads a retained run; caller provides admitted storage.
async function workerBootstrapSuite({directory,guard}) {
  const fs=require('node:fs'),{Worker}=require('node:worker_threads');
  const entry=path.join(directory,'lib/process-desktop.js');
  const source=`const {workerData:d,parentPort}=require('node:worker_threads');
    if(d.role==='desktop-authority')Atomics.store(new Int32Array(d.buffer),0,42);
    parentPort.on('message',m=>{m.view[0]++;parentPort.postMessage({map:m.map,view:m.view});});`;
  const checks=[];
  async function check(name,mutate,expected,text=source) {
    const channel=path.join(directory,name);guard(4096);
    const b={entry:path.join(directory,'test/run.js'),records:[record(entry,text)],edges:[],packageImports:[],workerProbe:{directory:channel}};
    class Transfer extends Worker {
      constructor(program,options){super(program,mutate?mutate(options):options);}
    }
    const runtime=privateWorkers(b,Transfer),Ctor=runtime.overrides['node:worker_threads'].Worker;
    try {
      const buffer=new SharedArrayBuffer(4),data={role:'desktop-authority',endpoint:{path:path.join(channel,'socket'),token:name},buffer};
      if(expected)assert.throws(()=>new Ctor(entry,{workerData:data}),expected);
      else {
        const worker=new Ctor(entry,{workerData:data});
        // A JSON copy or a non-shared ArrayBuffer cannot satisfy this check.
        assert.equal(Atomics.load(new Int32Array(buffer),0),42);
        const view=new Uint8Array(new SharedArrayBuffer(4));view[0]=6;
        const reply=new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>reject(Error('Worker message deadline')),1500);
          worker.once('message',m=>{clearTimeout(timer);resolve(m);});
          worker.once('error',e=>{clearTimeout(timer);reject(e);});
        });
        worker.postMessage({view,map:new Map([['answer',42]])});
        const value=await reply;
        assert.equal(view[0],7);assert.equal(value.view[0],7);assert.equal(value.map.get('answer'),42);
        assert.equal(runtime.starts[0].bootstrap,true);
        // The metadata digest stays stable when the shared contents change.
        const digest=runtime.starts[0].transferSha256;
        new Int32Array(buffer)[0]=91;
        const second=new Ctor(entry,{workerData:data});
        assert.equal(Atomics.load(new Int32Array(buffer),0),42);
        assert.equal(runtime.starts[1].transferSha256,digest);
        assert.notEqual(worker.threadId,second.threadId);
        assert.throws(()=>new Ctor(entry+'-missing',{workerData:data}),/unprepared nested Worker/);
        assert.throws(()=>new Ctor(entry,{workerData:{...data,endpoint:{...data.endpoint,path:directory+'/foreign'}}}),/unprepared nested Worker/);
      }
    } finally {await runtime.close();assert.equal(fs.existsSync(channel),false);}
    checks.push({name,expectedFailure:!!expected,starts:runtime.starts});
  }
  await check('shared-clone');
  await check('corrupt-worker-transfer',o=>({...o,workerData:{...o.workerData,payload:o.workerData.payload+' '}}),/bootstrap failed/);
  await check('source-and-pin-drift',o=>{
    const b=JSON.parse(o.workerData.payload),r=b.records[0];r.base64=Buffer.from('module.exports={};').toString('base64');r.sha256=sha('module.exports={};');
    return {...o,workerData:{...o.workerData,payload:JSON.stringify(b)}};
  },/bootstrap failed/);
  await check('json-lost-shared-buffer',o=>({...o,workerData:{...o.workerData,data:JSON.parse(JSON.stringify(o.workerData.data))}}),/bootstrap failed/);
  await check('replaced-shared-backing',o=>({...o,workerData:{...o.workerData,
    data:{...o.workerData.data,buffer:new SharedArrayBuffer(o.workerData.data.buffer.byteLength)}}}),/bootstrap failed/);
  await check('copied-array-buffer',o=>({...o,workerData:{...o.workerData,
    data:{...o.workerData.data,buffer:new ArrayBuffer(4)}}}),/bootstrap failed/);
  await check('buffer-size-drift',o=>({...o,workerData:{...o.workerData,
    data:{...o.workerData.data,buffer:new SharedArrayBuffer(8)}}}),/bootstrap failed/);
  await check('endpoint-drift',o=>({...o,workerData:{...o.workerData,data:{...o.workerData.data,endpoint:{path:'/unprepared',token:'drift'}}}}),/bootstrap failed/);
  await check('entry-throws',null,/bootstrap failed/,'throw Error("authored bootstrap failure")');
  await check('entry-stalls',null,/bootstrap failed/,'Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,5000)');
  const existing=path.join(directory,'existing-channel');guard(4096);fs.mkdirSync(existing);
  try {assert.throws(()=>privateWorkers({entry:path.join(directory,'test/run.js'),records:[record(entry,source)],workerProbe:{directory:existing}},Worker),/fresh Worker directory required/);}
  finally {fs.rmdirSync(existing);}
  return {checks,sharedBufferObserved:true,structuredCloneMapObserved:true,authoredFixture:true};
}
module.exports = {unit, authenticSuite, dependencySuite, startupSuite, workerBootstrapSuite, record};
if (require.main === module) unit().then(r => console.log(JSON.stringify(r))).catch(e => {console.error(e);process.exitCode=1;});
