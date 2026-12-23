'use strict';
// Authored PE / maintained CLI only. Direct RECORD bootstraps failed ORIGINAL
// metadata; it never authenticates an accepted ORIGINAL or requests measurement.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const cp=require('node:child_process'),assert=require('node:assert/strict'),zlib=require('node:zlib');
const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'perf-recorder-retirement-'));
const read=f=>JSON.parse(fs.readFileSync(f)),put=(f,v)=>fs.writeFileSync(f,JSON.stringify(v,null,2)+'\n');
async function cli(){
 const {makePe}=require('../tools/snapshot-harness-fixtures.js');
 const exe=path.join(dir,'authored.exe');
 const pe=makePe({'kernel32.dll':['GetTickCount','Sleep','ExitProcess'],
  'user32.dll':['GetDC','ReleaseDC'],'gdi32.dll':['SetPixel']},Buffer.from([
  0x6a,0,0xff,0x15,0x10,0x19,0x40,0x00,0x89,0xc3,
  0x6a,0,0xff,0x15,0x04,0x19,0x40,0x00,
  0x68,0xff,0,0,0,0x6a,1,0x6a,1,0x53,0xff,0x15,0x1c,0x19,0x40,0x00,
  0x6a,0,0xff,0x15,0x04,0x19,0x40,0x00,
  0x6a,0,0xff,0x15,0x08,0x19,0x40,0x00,0xeb,0xfe]),[]);
 pe.writeUInt32LE(80,0x80+24+108);fs.writeFileSync(exe,pe);
 const summaries=[];
 for(const early of [false,true]){
  const app='authored_retirement_'+(early?'early':'end'),directory=path.join(dir,app);
  const config={directory,startBatch:1,endBatch:early?4:2,timeoutMs:30000,app,
   commit:cp.execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),
   reviewedBy:'authored failure retirement only',authoredFixture:true,
   originalReaderBackend:'node-parallel-full',recordScanThreads:2,presentation:'gdi',windowPolicy:'active-100-presentations-v1'};
  const configFile=path.join(dir,app+'.json');put(configFile,config);
  for(const mode of ['original','record']){
   const env={...process.env};for(const k of ['WINE_PROCESS_DESKTOP','WINE_PROCESS_DESKTOP_CLAIM','WINE_PROCESS_DESKTOP_OBSERVE'])delete env[k];
   const logdir=path.join(dir,app+'-'+mode+'-logs');
   const audit=path.join(dir,app+'-'+mode+'-events.jsonl'),probe=path.join(dir,app+'-'+mode+'-probe.cjs');
   fs.writeFileSync(probe,`const fs=require('node:fs'),wt=require('node:worker_threads');
const emit=v=>fs.appendFileSync(${JSON.stringify(audit)},JSON.stringify(v)+'\\n');
const Worker=wt.Worker;wt.Worker=class extends Worker{constructor(entry,opts){super(entry,opts);const threadId=this.threadId;const kind=opts?.workerData?.chunk?'recorder':opts?.workerData?.index!==undefined?'reader':'other';this.once('exit',code=>emit({event:'exit',kind,threadId,code}));}};
const sync=fs.fsyncSync;fs.fsyncSync=function(fd){const result=sync(fd);let file;try{file=fs.readlinkSync('/proc/self/fd/'+fd);}catch{}if(file?.includes('/record/window.warp.gz'))emit({event:'fsync',file});return result;};
const G=require(${JSON.stringify(path.join(root,'tools/wasm-replay/gzip-transport.cjs'))}).GzipTransport,finish=G.prototype.finish;
G.prototype.finish=function(){const result=finish.call(this);emit({event:'gzip-finish',file:this.file});return result;};
`);

   const report=await require('../tools/bounded-control-driver.cjs').runControlled({
    command:process.execPath,args:['--require='+probe,path.join(root,'test/run.js'),'--exe='+exe,'--no-build',
     '--wasm='+path.resolve(process.env.PERF_TEST_WASM||path.join(root,'build/wine-assembly.wasm')),
     '--screen=8x8','--batch-size=1000','--clock=batch','--tick-ms-per-batch=20','--live-present',
     '--quiet-api','--quiet-blocks','--max-batches=6','--max-seconds=30','--perf-'+mode+'='+configFile],
    directory:logdir,timeoutMs:45000,ackTimeoutMs:30000,graceMs:2000,maxReplyBytes:2*1024*1024,
    maxLogBytes:2*1024*1024,naturalExit:true,spawnOptions:{cwd:root,env}},
    ({child})=>new Promise(resolve=>child.once('close',resolve)));
   // The maintained CLI keeps its earlier missing-snapshot exit status (3).
   assert.equal(report.close.code,early?3:1,JSON.stringify(report));assert.equal(report.close.signal,null);
   assert(report.pipes.every(p=>p.eof&&p.gzipFinished&&p.fsynced),'BOTH EOF/gzip finish/fsync before fixture completion');
   const logs=fs.readdirSync(logdir).filter(f=>f.endsWith('.gz')).map(f=>zlib.gunzipSync(fs.readFileSync(path.join(logdir,f))).toString()).join('\n');
   assert.match(logs,early?(mode==='record'?/window final batch 4 never reached/:/complete original window required/):/ACTIVE window requires >=100 authentic presentations/);
   const capture=path.join(directory,mode),life=read(path.join(capture,'reader-lifecycle.json'));
   assert.equal(life.error,null);assert.equal(life.threads.length,2);
   assert(life.threads.every(r=>r.joined&&r.threadId>0&&r.code===0&&!r.terminated&&!r.error));
   assert.equal(fs.existsSync(path.join(capture,'end.wasnap')),!early,'AFTER END vs earlier failure');
   assert(!fs.existsSync(path.join(capture,'closure.json')));
   assert(!fs.existsSync(path.join(capture,'evidence')),'failed window has no accepted observation');
   const events=fs.existsSync(audit)?fs.readFileSync(audit,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse):[];
   assert.equal(events.filter(r=>r.event==='exit'&&r.kind==='reader'&&r.code===0).length,2);
   let recorder=null,transport=null;
   if(mode==='record'){
    recorder=read(path.join(capture,'recorder.json'));
    assert.equal(recorder.finished,true);
    if(early)assert.match(recorder.error,/window final batch 4 never reached/);else assert(!recorder.error);
    assert.equal(recorder.finalMark,!early);assert.equal(recorder.snapInstances,1);
    assert.equal(recorder.scannerRows.length,2);
    assert(recorder.scannerRows.every(r=>r.joined&&r.threadId>0&&r.code===0));
    assert.equal(new Set([...life.threads,...recorder.scannerRows].map(r=>r.threadId)).size,4);
    assert.equal(events.filter(r=>r.event==='exit'&&r.kind==='recorder'&&r.code===0).length,2);
    assert.equal(events.filter(r=>r.event==='gzip-finish').length,1);
    assert(events.some(r=>r.event==='fsync'&&r.file.endsWith('.transport.json')));
    assert(events.some(r=>r.event==='fsync'&&r.file.endsWith('window.warp.gz')));
    transport=read(path.join(capture,'window.warp.gz.transport.json'));
    assert(transport.segments.length>0);
    for(const s of transport.segments){
     const file=path.join(capture,'window.warp.gz'+(s.index?'.s'+s.index:''));
     assert.equal(zlib.gunzipSync(fs.readFileSync(file)).length,s.bytes);
    }
   }else assert(!fs.existsSync(path.join(directory,'record')),'failed ORIGINAL cannot launch RECORD');
   for(const f of ['capture.json','recipe.json','request.json','measurement-plan.json','projection.json','d8-qualification.json.gz','sm-qualification.json.gz'])assert(!fs.existsSync(path.join(directory,f)),f);
   const summary={early,mode,actualChildJoin:report.close,pipes:report.pipes,reader:life,recorder,transport,
    events,endSnapshot:!early,acceptedOriginal:false,request:false,measurementPlan:false,qualification:false};
   summaries.push(summary);console.log(JSON.stringify(summary));
  }
 }
 return summaries;
}
// Exercise the real configure/attach/close logic with local producer faults.
// This complements, and does not replace, the actual four-thread CLI above.
async function faults(){
 const Module=require('node:module'),file=path.join(root,'tools/perf-production-runner.cjs');
 const source=fs.readFileSync(file,'utf8');const outcomes=[];
 for(const scenario of ['before-attach','reader-only','both-errors','report-error','missing-join','forced','nonzero','incomplete','success']){
  const d=path.join(dir,'fault-'+scenario);fs.mkdirSync(d);
  const app='fixture',directory=path.join(d,app),config={directory,startBatch:1,endBatch:2,timeoutMs:30000,app,
   commit:'a'.repeat(40),reviewedBy:'authored fault fixture',originalReaderBackend:'node-parallel-full',recordScanThreads:2};
  const cfg=path.join(d,'config.json');put(cfg,config);
  const primary=Error('reader close fault'),secondary=Error('recorder close fault'),reportError=Error('recorder report fault');
  const calls={reader:0,recorder:0,report:0},diagnostics=[];
  const readerReport={error:null,threads:[{joined:true,code:0},{joined:true,code:0}]};
  const recorderReport={finished:true,error:null,scannerRows:[{joined:true,code:0},{joined:true,code:0}]};
  if(scenario==='missing-join')recorderReport.scannerRows[1].joined=false;
  if(scenario==='forced')readerReport.threads[1].terminated=true;
  if(scenario==='nonzero')recorderReport.scannerRows[1].code=1;
  if(scenario==='incomplete')recorderReport.scannerRows.pop();
  const mod=new Module(file,module);mod.filename=file;mod.paths=Module._nodeModulePaths(path.dirname(file));const req=mod.require.bind(mod);
  mod.require=n=>n==='./perf-full-state-blocks.cjs'?{validateBackend:v=>v,bindNode:()=>({metadata:{actualThreads:2},close:async()=>{calls.reader++;if(scenario==='both-errors')throw primary;return readerReport;}})}:
   n==='./perf-original-observer.cjs'?{create(){if(scenario==='reader-only')throw primary;return {};}}:
   n==='../lib/snapshot/wasm-state.js'?{prepareModuleBytes:b=>b}:
   n==='node:child_process'?{...cp,execFileSync:(cmd,args)=>args[0]==='ls-tree'?Buffer.alloc(0):args[0]==='hash-object'?Buffer.from('b'.repeat(40)):cp.execFileSync(cmd,args)}:
   n==='./wasm-replay/record.js'?{create:()=>({close:async()=>{calls.recorder++;if(scenario==='both-errors'||scenario==='report-error')throw secondary;},report:()=>{calls.report++;if(scenario==='report-error')throw reportError;return recorderReport;}})}:req(n);
  mod._compile(source,file);
  const api=mod.exports.configure(['--perf-original='+cfg,'--no-build','--wasm=authored','--live-present','--clock=batch','--tick-ms-per-batch=20','--max-batches=4','--max-seconds=30']);
  // Use direct record configuration without creating ORIGINAL authority.
  const record=mod.exports.configure(['--perf-record='+cfg,'--no-build','--wasm=authored','--live-present','--clock=batch','--tick-ms-per-batch=20','--max-batches=4','--max-seconds=30']);
  if(scenario!=='before-attach'){
   const exe=path.join(d,'authored.exe');fs.writeFileSync(exe,'fixture');
   const memory={buffer:new SharedArrayBuffer(536870912)},sourceBytes=Buffer.from('fixture');
   put(path.join(directory,'input.json'),{executionArgs:['--no-build','--wasm=authored','--live-present','--clock=batch','--tick-ms-per-batch=20','--max-batches=4','--max-seconds=30'],effectiveInput:null,executable:{path:exe,sha256:require('node:crypto').createHash('sha256').update('fixture').digest('hex')},originalReader:{actualThreads:2},input:{value:null},regionMap:process.env.WINE_REGION_MAP||null});
   fs.writeFileSync(path.join(directory,'base.wasm'),sourceBytes);
   try{record.attach({sourceBytes,memory,exe,executableBytes:sourceBytes,inputSpec:null});}
   catch(e){assert.equal(scenario,'reader-only');assert.equal(e,primary);}
  }
  const old=console.error;console.error=(...args)=>diagnostics.push(args);
  let first;
  try{
   const a=record.close(),b=record.close();assert.equal(a,b,'same retirement promise');
   try{await a;}catch(e){first=e;}
   try{await record.close();}catch(e){assert.equal(e,first);}
  }finally{console.error=old;}
  if(scenario==='both-errors'){assert.equal(first,primary);assert(diagnostics.some(r=>r[1]===secondary));}
  else if(scenario==='report-error'){assert.equal(first,secondary);assert(diagnostics.some(r=>r[1]===reportError));}
  else if(['missing-join','forced','nonzero','incomplete'].includes(scenario))assert.match(first.message,/actual successful .* exit joins required/);
  else assert.equal(first,undefined);
  assert.equal(calls.reader,scenario==='before-attach'?0:1);
  assert.equal(calls.recorder,['before-attach','reader-only'].includes(scenario)?0:1);
  assert.equal(calls.report,calls.recorder);
  await api.close();outcomes.push({scenario,calls,failure:first?.message||null,secondaryDiagnostics:diagnostics.length});
 }
 console.log(JSON.stringify({faults:outcomes}));return outcomes;
}
(async()=>{const f=await faults();const c=await cli();if(process.env.PERF_RETIREMENT_EVIDENCE)put(process.env.PERF_RETIREMENT_EVIDENCE,{faults:f,cli:c});console.log('PASS maintained ORIGINAL/direct RECORD failure retirement, actual two+two exit joins and BOTH EOF/gzip/fsync; authored fixtures only');fs.rmSync(dir,{recursive:true});})().catch(e=>{console.error('retained failed authored fixtures:',dir);console.error(e);process.exitCode=1;});
