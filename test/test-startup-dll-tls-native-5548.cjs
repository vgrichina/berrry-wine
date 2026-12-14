'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawn}=require('node:child_process'), fixture=require('./helpers/startup-dll-tls-5548.cjs');
const base=process.env.EVIDENCE_DIR||fs.mkdtempSync(path.join(os.tmpdir(),'dll-tls-5548-'));
(async()=>{
  assert.equal(process.versions.node.split('.')[0],'24');
  for(const serial of [true,false]) for(const [modules,exeTls] of [[1,false],[2,true]]) {
    const name=`${serial?'serial':'parallel'}-${modules}-${exeTls}`; if(process.env.TLS_CASE&&process.env.TLS_CASE!==name)continue;
    const dir=path.join(base,name);fs.mkdirSync(dir,{recursive:true});
    const spec=fixture({modules,exeTls}),exe=path.join(dir,'TLS5548.EXE');fs.writeFileSync(exe,spec.bytes);
    for(const d of spec.dlls)fs.writeFileSync(path.join(dir,d.name),d.bytes);
    const observers=path.join(dir,'workers');fs.mkdirSync(observers);
    const args=['test/run.js','--exe='+exe,'--dlls='+spec.dlls.map(d=>path.join(dir,d.name)).join(','),'--no-build','--wasm='+path.resolve(process.env.QUERY_WASM||'build/wine-assembly.wasm'),'--threads',...(serial?['--threads-serial']:[]),'--quiet-api','--quiet-blocks','--no-renderer','--no-audio','--trace-api=OutputDebugStringA','--max-seconds=30','--max-batches=1000000','--stuck-after=0'];
    let diagnosticEnv={},diagnosticPreload=[];
    if(process.env.TLS_DEADLINE_STATE_5652==='1'){
      assert.equal(name,'parallel-2-true','diagnostic is limited to the declared controlled case');
      const diagnostic=require('./helpers/tls-deadline-state-5652.cjs'),config=path.resolve(dir,'deadline-config.json');
      const reads=path.resolve(dir,'consumed');fs.mkdirSync(reads);
      fs.writeFileSync(config,JSON.stringify({...diagnostic.configFor('startup-dll-tls-5548',fs.readFileSync(path.resolve(process.env.QUERY_WASM||'build/wine-assembly.wasm')),path.resolve(dir,'deadline-state.json')),
        consumedFiles:[exe,...spec.dlls.map(d=>path.join(dir,d.name)),path.resolve(process.env.QUERY_WASM||'build/wine-assembly.wasm')]}));
      args.push('--authored-tls-deadline-state='+config);
      diagnosticEnv={TLS5652_READ_CONFIG:config,TLS5652_READ_RECEIPTS:reads};
      diagnosticPreload=['--require',path.resolve('test/helpers/tls-deadline-state-5652.cjs')];
    }
    const now=Date.now()/1000,p=spawn(process.execPath,['tools/native-supervise.cjs',path.join(dir,'native'),String(now+40),String(now+50),'--grace=2','--',process.execPath,...diagnosticPreload,'--require',path.resolve('test/helpers/startup-dll-tls-worker-observer-5548.cjs'),...args],{env:{...process.env,...diagnosticEnv,DLL_TLS_WORKER_RECEIPTS:observers},stdio:['ignore','pipe','pipe']});
    let stdout='',stderr='';p.stdout.on('data',b=>stdout+=b);p.stderr.on('data',b=>stderr+=b);
    const terminal=await new Promise((resolve,reject)=>{p.once('error',reject);p.once('close',(code,signal)=>resolve({code,signal,stdoutEOF:p.stdout.readableEnded,stderrEOF:p.stderr.readableEnded}));});
    fs.writeFileSync(path.join(dir,'stdout.log'),stdout);fs.writeFileSync(path.join(dir,'stderr.log'),stderr);fs.writeFileSync(path.join(dir,'terminal.json'),JSON.stringify({terminal,args},null,2));
    const receipt=JSON.parse(fs.readFileSync(path.join(dir,'native/receipt.json')));assert.equal(receipt.leaked,false);assert.equal(terminal.code,0,stdout+stderr);assert(terminal.stdoutEOF&&terminal.stderrEOF);
    for(const pid of receipt.tracked)assert.throws(()=>process.kill(pid,0),/ESRCH/);
    assert.doesNotMatch(stdout+stderr,/5548:FAIL:|CRASH|\[max-seconds\]/);assert.match(stdout,/5548:PASS/);assert.match(stdout,/\[Exit\] code=37/);
    const events=fs.readdirSync(observers).flatMap(f=>fs.readFileSync(path.join(observers,f),'utf8').trim().split('\n').filter(Boolean).map(s=>JSON.parse(s)));
    const created=events.filter(e=>e.type==='created');assert(created.length>=16,'actual guest Workers including later creation');
    for(const c of created){assert(events.some(e=>e.pid===c.pid&&e.id===c.id&&e.type==='exit'),'actual labelled exit');assert(events.some(e=>e.pid===c.pid&&e.id===c.id&&e.type==='joined'),'actual terminate Promise join');}
    console.log('PASS',name,'labelled guest Worker joins',created.length);
  }
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{if(!process.env.EVIDENCE_DIR)fs.rmSync(base,{recursive:true,force:true});});
