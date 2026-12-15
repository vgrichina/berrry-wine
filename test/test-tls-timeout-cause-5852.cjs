'use strict';
// Authored Windows 98 guest compatibility investigation. Passive observation
// never executes guest code or polls a wait. The explicit scheduling control
// delays retirement delivery, separately from actual Worker exit/termination.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const crypto=require('node:crypto'),{spawn}=require('node:child_process');
const root=path.resolve(__dirname,'..'),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function reverseRepair(source) {
  const changes=[[
    '    // A public wait completes before asynchronous Worker retirement. Reuse\n    // may therefore choose any free TID, not necessarily public TID 2.\n    for (let i = 0; i < (round ? 15 : activeCount); i++) p.storeEax(rows + (i + 2) * 16 + 12);',
    '    for (let i = 0; i < activeCount; i++) p.storeEax(rows + (i + 2) * 16 + 12);'
  ],[
    "    for (let i = 0; i < activeCount; i++) {\n      for (const v of [tids + i * 4, 0, 0]) p.push(v);\n      p.pushLabel('thread'); p.push(0); p.push(0); p.callImport('CreateThread'); nonzero('CreateThread'); p.storeEax(handles + i * 4);\n      p.loadEax(tids+i*4);\n      if (!round) check(i+2,'actual TID 2..16');\n      else { p._b(0x83,0xe8,2,0x83,0xf8,14,0x0f,0x96,0xc0,0x0f,0xb6,0xc0); check(1,'reused public TID 2..16'); }\n    }",
    "    for (let i = 0; i < activeCount; i++) { for (const v of [tids + i * 4, 0, 0]) p.push(v); p.pushLabel('thread'); p.push(0); p.push(0); p.callImport('CreateThread'); nonzero('CreateThread'); p.storeEax(handles + i * 4); if (!round || count === 1) { p.loadEax(tids+i*4); check(i+2,round ? 'public TID reuse 2' : 'actual TID 2..16'); } }"
  ],[
    "      p.label(ready);\n      if (!round) p.loadEax(rows + (i + 2) * 16 + 12);\n      else { p.loadEax(tids + i * 4); p._b(0xc1,0xe0,4,0x8b,0x80); p._d(rows + 12); }\n      p.cmpEax(1); p.jz(next); p.push(1); p.callImport('Sleep'); p.jmp(ready); p.label(next);",
    "      p.label(ready); p.loadEax(rows + (i + 2) * 16 + 12); p.cmpEax(1); p.jz(next); p.push(1); p.callImport('Sleep'); p.jmp(ready); p.label(next);"
  ]];
  for(const [from,to]of changes){assert.equal(source.split(from).length,2,'exact own-hunk reversion anchor');source=source.replace(from,to);}
  assert.equal(sha(source),'2933670cf09a7d32807e99dabd2036224b263301f470ad141e89b8f8cff58fa3','entire pre5852 producer restored; inherited5624 unchanged');
  return source;
}
function observe() {
  const wt=require('node:worker_threads'),Module=require('node:module');
  const emit=r=>fs.appendFileSync(path.join(process.env.TLS5852_OBSERVE,`state-${process.pid}-${wt.threadId}.jsonl`),JSON.stringify({pid:process.pid,thread:wt.threadId,at:process.hrtime.bigint().toString(),...r})+'\n');
  const sources=new Set(),extension=Module._extensions['.js'];
  Module._extensions['.js']=function(m,file) {
    if(!sources.has(file)){assert(sources.size<512);sources.add(file);const bytes=fs.readFileSync(file);emit({type:'source-before-evaluation',file,length:bytes.length,sha256:sha(bytes)});}
    return extension.apply(this,arguments);
  };
  const load=Module._load,seen=new WeakSet();let reverted=null;
  let releaseFirst=null,firstTimer=null,held=false,created=0;
  if(process.env.TLS5852_SCHEDULE==='1') {
    const Original=wt.Worker;
    wt.Worker=class extends Original {
      postMessage(msg,...args){if(msg?.t==='initGuestThread')this.guestSchedulerTid=msg.tid;return super.postMessage(msg,...args);}
      terminate(){const promise=super.terminate();
        if(this.guestSchedulerTid!==1||held)return promise;
        held=true;emit({type:'hold-retirement-delivery',schedulerTid:1});
        const gate=new Promise(resolve=>{releaseFirst=resolve;firstTimer=setTimeout(()=>{emit({type:'schedule-limit'});resolve();},15000);});
        return promise.then(async code=>{emit({type:'actual-first-terminate-resolved',code});await gate;emit({type:'release-retirement-delivery',code});return code;});
      }
    };
  }
  Module._load=function(...args) {
    if(process.env.TLS5852_REVERT==='1'&&/startup-dll-tls-5548\.cjs$/.test(String(args[0]))) {
      if(!reverted){const file=Module._resolveFilename(args[0],args[1]),source=reverseRepair(fs.readFileSync(file,'utf8')),m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));emit({type:'own-hunk-reversion',file,length:Buffer.byteLength(source),sha256:sha(source)});m._compile(source,file);reverted=m.exports;}
      return reverted;
    }
    const result=load.apply(this,args),p=result?.ThreadManager?.prototype;
    if(p&&!seen.has(p)) {
      seen.add(p);const create=p.createThread,run=p._runWorkerThread;
      p.createThread=function(...args) {
        const handle=create.apply(this,args),t=this._pendingThreads.find(t=>t.handle===handle);
        const publicTid=args[4]?new DataView(this.memory.buffer).getUint32(args[4],true):null;
        emit({type:'create-public',handle,schedulerTid:t?.tid,publicTid,creationFlags:args[3]>>>0});
        if(++created===16&&process.env.TLS5852_SCHEDULE==='1') {
          emit({type:'controlled-reuse',publicTid,firstRetirementDeliveryHeld:!!releaseFirst});
          assert.equal(publicTid,3,'completed TID3 slot available while TID2 retirement delivery held');
          assert(releaseFirst);clearTimeout(firstTimer);releaseFirst();releaseFirst=null;
        }
        return handle;
      };
      const samples=new Map();
      p._runWorkerThread=async function(handle,t,...args) {
        const result=await run.call(this,handle,t,...args),n=samples.get(t)||0;
        if(n<2){samples.set(t,n+1);emit({type:'completed-slice',schedulerTid:t.tid,state:t.state,lastEip:t.lastEip,lastYield:t.lastYield,sleepCount:t.sleepCount,slot:t.link?.slot,inFlight:t.inFlight,currentPC:null,limitation:'cached completed reply, not live Worker globals'});}
        // Let actual exit/termination of all other first-round Workers settle
        // before delivering their final slice. Public guest state is unchanged.
        if(process.env.TLS5852_SCHEDULE==='1'&&created===15&&t.tid!==1&&t.state==='exited') {
          await t.link.stop();emit({type:'other-retirement-delivered',schedulerTid:t.tid});
        }
        return result;
      };
    }
    return result;
  };
}
if(process.env.TLS5852_OBSERVE)observe();
async function stage(dir,label,command,{seconds=40,cleanup=50,env={},selfAdmitted=false}={}) {
  assert.equal(process.versions.node.split('.')[0],'24');
  const d=path.resolve(dir,label);fs.mkdirSync(d,{recursive:true});
  const available=Number(fs.readFileSync('/proc/meminfo','utf8').match(/^MemAvailable:\s+(\d+)/m)[1])*1024,s=fs.statfsSync('/home');
  assert(available>=2500*1024*1024&&s.bavail*s.bsize>1560000000,'resource floor');
  // Only for a supervisor of this file, whose inner stage owns the real slots.
  const slots=selfAdmitted?{slots:[],fds:[],release(){}}:require('../tools/emu-slot-runner.cjs').trySlots(2);
  if(!slots){fs.writeFileSync(path.join(d,'admission.json'),JSON.stringify({status:'WAIT',code:75,available,free:s.bavail*s.bsize}));const e=Error('WAIT75 no runtime spawned');e.exitCode=75;throw e;}
  const now=Date.now()/1000,args=['tools/native-supervise.cjs',path.join(d,'native'),String(now+seconds),String(now+cleanup),'--grace=2','--disk-path=/home','--disk-min-free=1560000000','--',...command];
  const p=spawn(process.execPath,args,{cwd:root,env:{...process.env,PATH:path.dirname(process.execPath)+':'+process.env.PATH,...env},stdio:['ignore','pipe','pipe',...slots.fds]});
  const token=pid=>{try{const b=fs.readFileSync(`/proc/${pid}/stat`,'utf8');return b.slice(b.lastIndexOf(')')+2).split(' ')[19];}catch{return null;}};
  const start=token(p.pid),signals=new Map(['SIGINT','SIGTERM','SIGHUP'].map(sig=>[sig,()=>p.kill(sig)]));
  for(const [sig,fn]of signals)process.on(sig,fn);
  let stdout='',stderr='';p.stdout.on('data',b=>stdout+=b);p.stderr.on('data',b=>stderr+=b);
  let terminal;
  try {terminal=await new Promise((resolve,reject)=>{p.once('error',reject);p.once('close',(code,signal)=>resolve({pid:p.pid,start,code,signal,stdoutEOF:p.stdout.readableEnded,stderrEOF:p.stderr.readableEnded}));});}
  finally{for(const[sig,fn]of signals)process.removeListener(sig,fn);slots.release();}
  fs.writeFileSync(path.join(d,'stdout.log'),stdout);fs.writeFileSync(path.join(d,'stderr.log'),stderr);
  fs.writeFileSync(path.join(d,'terminal.json'),JSON.stringify({terminal,args,slots:slots.slots},null,2));
  assert(terminal.stdoutEOF&&terminal.stderrEOF);assert(start&&token(p.pid)!==start,'actual outer identity retired');
  const receipt=JSON.parse(fs.readFileSync(path.join(d,'native/receipt.json')));assert.equal(receipt.leaked,false);
  const custody={outer:terminal,root:receipt.targetScope,tracked:receipt.tracked.map(pid=>({pid,currentStart:token(pid)})),sampledCensus:true};
  for(const r of custody.tracked)assert.equal(r.currentStart,null,'recorded PID absent');
  fs.writeFileSync(path.join(d,'custody.json'),JSON.stringify(custody,null,2));
  return {d,terminal,stdout,stderr,receipt};
}
async function baseline(dir) {
  const f=require('./helpers/startup-dll-tls-5548.cjs')({modules:2,exeTls:true}),d=path.resolve(dir,'baseline-inputs');fs.mkdirSync(d,{recursive:true});
  const wasm=path.resolve(process.env.QUERY_WASM||'build/wine-assembly.wasm'),bytes=fs.readFileSync(wasm);
  assert.equal(sha(f.bytes),'714baff308b87382f8cd3cedf0f9a7e1ea86e2ad0c6bf2aecd0b12b3df919712','historical fixed readiness fixture');
  assert.equal(sha(bytes),'b5077505a8ba44d6f4aa78db39c7360b4552d5ba56ea172f0d2447dd724bf729','historical final5640 module');
  const pinned=path.join(d,'module.wasm');fs.writeFileSync(pinned,bytes,{flag:'wx'});
  const pins=Object.fromEntries(['test/run.js','lib/thread-manager.js','lib/dll-loader.js','lib/guest-worker.js','lib/guest-thread-host.js','lib/guest-rpc.js','lib/host-imports.js','test/helpers/startup-dll-tls-5548.cjs','test/helpers/tls-deadline-state-5652.cjs','test/helpers/startup-dll-tls-worker-observer-5548.cjs',path.relative(root,__filename)].map(file=>[file,sha(fs.readFileSync(path.join(root,file)))]));
  fs.writeFileSync(path.join(d,'pins.json'),JSON.stringify({node:process.version,nodePath:process.execPath,module:sha(bytes),exe:sha(f.bytes),dlls:f.dlls.map(x=>({name:x.name,length:x.bytes.length,sha256:sha(x.bytes)})),sources:pins},null,2));
  const observed=path.join(d,'observed');fs.mkdirSync(observed);
  const r=await stage(dir,'baseline',[process.execPath,'test/test-startup-dll-tls-native-5548.cjs'],{seconds:55,cleanup:65,env:{QUERY_WASM:pinned,EVIDENCE_DIR:path.join(d,'evidence'),TLS_CASE:'parallel-2-true',TLS_DEADLINE_STATE_5652:'1',TLS5852_OBSERVE:observed,NODE_OPTIONS:'--require='+__filename}});
  const caseDir=path.join(d,'evidence/parallel-2-true'),workers=path.join(caseDir,'workers');
  const events=fs.readdirSync(workers).flatMap(f=>fs.readFileSync(path.join(workers,f),'utf8').trim().split('\n').filter(Boolean).map(JSON.parse));
  const created=events.filter(e=>e.type==='created');assert(created.length);
  for(const c of created)for(const type of ['exit','joined'])assert(events.some(e=>e.pid===c.pid&&e.id===c.id&&e.type===type),type);
  const capture=path.join(caseDir,'deadline-state.json'),summary={baselineOutcome:r.terminal.code===0?'PASS':'FAIL',cause:'not inferred from pass/failure',actualGuestWorkers:created.length,exitAndTerminateJoins:true,deadlineState:fs.existsSync(capture)?capture:null};
  fs.writeFileSync(path.resolve(dir,'baseline-summary.json'),JSON.stringify(summary,null,2));console.log(summary);
}
async function controlled(dir,label='controlled') {
  const observed=path.resolve(dir,label+'-observed');fs.mkdirSync(observed,{recursive:true});
  const module=path.resolve(process.env.QUERY_WASM||'build/wine-assembly.wasm');
  const r=await stage(dir,label,[process.execPath,'test/test-startup-dll-tls-native-5548.cjs'],{seconds:55,cleanup:65,env:{QUERY_WASM:module,EVIDENCE_DIR:path.resolve(dir,label+'-inputs'),TLS_CASE:'parallel-2-true',TLS_DEADLINE_STATE_5652:'1',TLS5852_OBSERVE:observed,TLS5852_SCHEDULE:'1',CLI_WORKER_RECEIPTS:observed,NODE_OPTIONS:'--require='+__filename+' --require='+path.resolve(__dirname,'helpers/cli-worker-observer.cjs')}});
  const rows=fs.readdirSync(observed).filter(f=>f.startsWith('state-')).flatMap(f=>fs.readFileSync(path.join(observed,f),'utf8').trim().split('\n').filter(Boolean).map(JSON.parse));
  assert(!rows.some(r=>r.type==='schedule-limit'),'controlled release before finite scheduling limit');
  assert(rows.some(r=>r.type==='controlled-reuse'&&r.publicTid===3&&r.firstRetirementDeliveryHeld));
  const caseDir=path.resolve(dir,label+'-inputs/parallel-2-true'),events=fs.readdirSync(path.join(caseDir,'workers')).flatMap(f=>fs.readFileSync(path.join(caseDir,'workers',f),'utf8').trim().split('\n').filter(Boolean).map(JSON.parse));
  const created=events.filter(e=>e.type==='created');assert.equal(created.length,16);
  for(const c of created)for(const type of ['exit','joined'])assert(events.some(e=>e.pid===c.pid&&e.id===c.id&&e.type===type));
  const capture=path.join(caseDir,'deadline-state.json');
  let outcome;
  if(fs.existsSync(capture)) {
    const s=JSON.parse(fs.readFileSync(capture));assert.equal(s.authored.globals.failure,0);assert.equal(s.authored.globals.gate,0);assert.equal(s.authored.globals.started,0);
    assert.equal(s.authored.perTid.find(t=>t.publicTid===2).ready,0);assert.equal(s.authored.perTid.find(t=>t.publicTid===3).ready,1);
    assert(s.threads.some(t=>t.authoredPublicTid===3&&t.state==='active'&&t.sleepCount>1));
    assert.notEqual(r.terminal.code,0);outcome='RED: public TID3 ready; main waits on TID2 row';
  } else {assert.equal(r.terminal.code,0,r.stdout+r.stderr);assert.match(r.stdout,/PASS parallel-2-true/);outcome='GREEN: actual public TID3 reused';}
  const expectRed=process.env.TLS5852_EXPECT==='red'||process.env.TLS5852_REVERT==='1';
  assert.equal(outcome.startsWith('RED:'),expectRed,'expected causal result');
  const inventory=fs.readdirSync(observed).filter(f=>!f.startsWith('state-')).flatMap(f=>fs.readFileSync(path.join(observed,f),'utf8').trim().split('\n').filter(Boolean).map(JSON.parse));
  const owned=inventory.filter(r=>r.type==='parent-exit').flatMap(r=>r.rows);assert(owned.length>=16);
  for(const w of owned){assert.notEqual(w.exit,null,w.label+' actual Worker exit');assert(w.joins.length,w.label+' terminate Promise join');}
  const summary={outcome,workers:created.length,allObservedWorkers:owned.length,exitAndTerminateJoins:true,module,moduleSHA256:sha(fs.readFileSync(module)),fixtureSHA256:sha(fs.readFileSync(path.join(caseDir,'TLS5548.EXE')))};
  fs.writeFileSync(path.resolve(dir,label+'-summary.json'),JSON.stringify(summary,null,2));console.log(summary);
}
if(require.main===module) {
  const dir=process.env.EVIDENCE_DIR||fs.mkdtempSync(path.join(require('node:os').tmpdir(),'tls-cause5852-'));
  (process.argv.includes('--baseline')?baseline(dir):controlled(dir,process.env.TLS5852_LABEL||'controlled'))
    .catch(e=>{console.error(e);process.exitCode=e.exitCode||1;})
    .finally(()=>{if(!process.env.EVIDENCE_DIR)fs.rmSync(dir,{recursive:true,force:true});});
}
module.exports={stage,sha,reverseRepair};
