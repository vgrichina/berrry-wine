'use strict';
// All fixtures are authored in an isolated disk-backed temp directory. They
// test lifecycle and parser contracts, never claim original-game measurements.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const crypto=require('node:crypto');
const vm=require('node:vm');
const {spawn,execFileSync}=require('node:child_process');
const b=require('../tools/bench-box.js');
const syntheticOnly=process.argv.includes('--synthetic-only');
// An accidental uninjected request must fail before network I/O.
globalThis.fetch=async()=>{throw Error('test network access forbidden');};
const root=fs.mkdtempSync(path.join(os.tmpdir(),'wine-bench-test-'));
const save=(p,v)=>fs.writeFileSync(p,JSON.stringify(v));
const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
async function stopRecoveryControls(){
  // Original lifecycle bodies with disk-backed authored inputs. Only the lock
  // is a mutex stand-in; no subprocess, credential loader or transport runs.
  const filename=path.resolve(__dirname,'../tools/bench-box.js'),source=fs.readFileSync(filename,'utf8');
  const start=source.indexOf('async function withLock('),end=source.indexOf('\nclass Boat',start);
  assert(start>0&&end>start);
  let locked=false,failResult=false,writes=0,requireLocked=false;
  const fakeFs={...fs,writeFileSync(p,...args){
    if(requireLocked){assert(locked,'recovery writes must hold lock');writes++;}
    if(failResult&&p.includes('result.json.tmp-'))throw Error('authored interruption after saved stop');
    return fs.writeFileSync(p,...args);
  }};
  const mod={exports:{}};
  const scope={module:mod,exports:mod.exports,__dirname:path.dirname(filename),__filename:filename,Buffer,Date,console,AbortSignal,
    process:{pid:process.pid,argv:[]},setTimeout:()=>assert.fail('unexpected wait'),fetch:()=>assert.fail('network forbidden'),
    __lock:async fn=>{assert(!locked);locked=true;try{return await fn();}finally{locked=false;}},
    require:name=>name==='node:fs'?fakeFs:name==='node:child_process'?{spawn:()=>assert.fail('child forbidden')}:name==='./perf-suite.js'?require('../tools/perf-suite.js'):require(name)};
  vm.runInNewContext(source.slice(0,start)+'async function withLock(fn) { return __lock(fn); }'+source.slice(end),scope,{filename});
  const tool=mod.exports,read=p=>JSON.parse(fs.readFileSync(p));
  const base={id:'bx_fixture',name:'wine-bench-fixture-202612030000',startedAt:Date.now()-1000,deadline:Date.now()+tool.CAP-1000,parentPid:1,results:[],deletedAt:null,allocationAttempted:true,deletionDenied:{code:'api_key_action_forbidden'}};
  const row={app:'AUTHORED',observations:[{synthetic:true}],complete:true};
  let controls=0;
  for(const state of ['archived','stopped'])for(const previous of [true,false]){
    const out=path.join(root,'saved-'+state+'-'+previous);fs.mkdirSync(out);
    const file=path.join(out,'lease.json'),registry=path.join(out,'registry.json'),result=path.join(out,'result.json');
    const unknown={name:'wine-bench-unresolved-202612030000',id:null,allocationAttempted:true};
    save(file,base);save(registry,[base,unknown]);
    const progress={rows:[row],completedSamples:1,cpuMetric:'user',cpuScope:'AUTHORED'};
    save(path.join(out,'progress.json'),progress);
    if(previous)save(result,{benchmarkVerified:true,status:'cleanup-required',error:'old stop failure',rows:[row],completedSamples:1,custom:'preserve'});
    let calls=0,current='running';
    const boat={verify:async()=>{calls++;return {state:current};},call:async(method,route)=>{calls++;assert.equal(method,'POST');assert(route.endsWith('/stop'));current=state;return {operation:{id:'authored-stop'}};}};
    // Interrupt the real cleanupExisting at the first final result write.
    // The absent-result case seeds the same durable boundary via cleanup.
    if(previous){failResult=true;await assert.rejects(tool.cleanupExisting(out,{boat,registry}),/authored interruption/);failResult=false;}
    else{const lease={...base};await tool.cleanup(boat,lease,out);save(file,lease);}
    assert.equal(read(file).stopReceipt.verifiedState,state);
    const beforeCalls=calls;requireLocked=true;
    await tool.watchdog(out,{boat,registry,alive:()=>true});requireLocked=false;
    assert.equal(calls,beforeCalls,'saved stop causes no box requests');
    const recovered=read(result);assert.equal(recovered.status,previous?'complete':'interrupted');
    assert.equal(recovered.benchmarkVerified,previous);assert.deepEqual(recovered.rows,[row]);assert.equal(recovered.completedSamples,1);
    assert.equal(recovered.boxState,state);assert.deepEqual(recovered.deletionDenied,base.deletionDenied);
    if(previous){assert.equal(recovered.error,null);assert.equal(recovered.custom,'preserve');}
    assert.deepEqual(read(path.join(out,'progress.json')),progress);assert.deepEqual(read(registry)[1],unknown);
    controls++;
  }
  for(const [id,receipt] of [[null,{boxId:null,verifiedState:'archived'}],[undefined,{verifiedState:'stopped'}],['',{boxId:'',verifiedState:'stopped'}],['   ',{boxId:'   ',verifiedState:'archived'}],['bx_fixture',{}],['bx_fixture',{boxId:'bx_wrong',verifiedState:'archived'}],['bx_fixture',{boxId:'bx_fixture',verifiedState:'running'}],['bx_fixture',{boxId:'bx_fixture',verifiedState:'deleted'}]]){
    const lease={...base,id,stopReceipt:receipt,deadline:Date.now()-1},out=path.join(root,'malformed-'+controls);fs.mkdirSync(out);
    assert.throws(()=>tool.capacity([{name:'wine-bench-other',state:'running'}],[lease]),/limit/);
    const registry=path.join(out,'registry.json');save(registry,[lease]);save(path.join(out,'lease.json'),lease);
    save(path.join(out,'result.json'),{status:'cleanup-required',rows:[row]});let calls=0;
    await tool.watchdog(out,{registry,alive:()=>false,boat:{list:async()=>{calls++;return [];},verify:async()=>{calls++;throw Error('authored unverifiable identity');}}});
    assert(calls>0,'malformed receipt must not skip cleanup');
    assert.equal(read(path.join(out,'result.json')).status,'cleanup-required');assert.deepEqual(read(path.join(out,'result.json')).rows,[row]);
    assert(fs.existsSync(path.join(out,'watchdog-unresolved.json')));assert.deepEqual(read(registry),[JSON.parse(JSON.stringify(lease))]);controls++;
  }
  for(const state of ['archived','stopped']){tool.capacity([{name:'wine-bench-other',state:'running'}],[{...base,stopReceipt:{boxId:base.id,verifiedState:state}}]);controls++;}
  assert(writes>0);console.log('bench-box: '+controls+' offline saved-stop recovery/malformed receipt controls PASS; zero network/children; lock writes checked');
}
const expected={firstMark:10,lastMark:60,runCalls:50,hash:[123,456],counts:{xcalls:70,icalls:20,mem:5,memBytes:16,insts:1}};
const replay=()=>({ok:true,hashMode:'full',hash:{ok:true,recorded:[123,456],replayed:[123,456]},firstMark:10,lastMark:60,runCalls:50,marks:51,flushed:false,settings:[],looseMismatches:{},counts:{...expected.counts},pureMs:25,windowMs:30});
const termination={status:0,signal:null,error:false,timedOut:false,overflow:false};
const identity={realpath:'/native/test-engine',sha256:'e'.repeat(64),format:'ELF',version:'TEST ONLY',flags:[],environment:{}};
const counterSha256='f'.repeat(64);
const custody=(engine=identity)=>({schemaVersion:1,source:'independent-proc-task-children-poll',target:'engine-process',counterPid:40,enginePid:41,startToken:'12345',observations:3,descendants:[],leaked:false,custodyError:null,identityUnchanged:true,identity:engine,counterSha256});
const environment=()=>({lscpu:{lscpu:[{field:'Model name:',data:'TEST CPU'}]},cores:2,architecture:'x64',host:'TEST ONLY',engines:{v8:identity,sm:identity},counterSha256,counterSourceSha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,'../tools/wat-microbench/cpurun.c'))).digest('hex')});
const accept=(stdout='WARP-RESULT '+JSON.stringify(replay()),stderr='CPURUN 1000001 20002 0\n',term=termination,receipt=custody())=>b.acceptSample(stdout,stderr,term,expected,receipt,identity,counterSha256);
function fixture(app){
  const dir=path.join(root,app);fs.mkdirSync(dir);
  for(const name of ['game.wasnap','module.wasm','window.warp','input.json','capture.log'])fs.writeFileSync(path.join(dir,name),'authored test fixture '+name);
  const artifact=name=>({path:name,sha256:hash(path.join(dir,name))});
  const r={schemaVersion:1,kind:'game-measurement',app,commit:'a'.repeat(40),sourcePatch:null,batch:{requested:10,actual:10,slide:0},input:artifact('input.json'),snapshot:artifact('game.wasnap'),wasm:artifact('module.wasm'),replay:artifact('window.warp'),work:{startBatch:10,endBatch:60,replayCalls:50,guestMilliseconds:10000,presentedFrames:100,guestClock:'virtual',presentSource:'presentation-events'}};
  const e={schemaVersion:1,kind:'game-capture',synthetic:false,route:'gameplay',verification:'reviewed',snapshotRestored:true,replayVerified:true,hermetic:true,captureCommand:'AUTHORED TEST ONLY',reviewedBy:'unit fixture only',app,commit:r.commit,sourcePatchSha256:null,work:r.work,logs:[artifact('capture.log')],replayWindow:expected,replaySegments:[]};
  for(const k of ['input','snapshot','wasm','replay'])e[k+'Sha256']=r[k].sha256;
  save(path.join(dir,'capture.json'),e);r.evidence=artifact('capture.json');save(path.join(dir,'recipe.json'),r);return dir;
}
function fakeBoat(events=[],failCommand=false,badEnvironment=false,denyDelete=false,counters=()=>[1000001,20002]){
  let box,deleted=false,started;
  const remote=new Map();
  const transport=async(url,opt)=>{
    const u=new URL(url),route=u.pathname.replace('/api/v1','');const body=opt.body&&JSON.parse(opt.body);events.push({route,method:opt.method,body});
    const response=(j,status=200)=>new Response(status===204?null:JSON.stringify(j),{status,headers:{'content-type':'application/json'}});
    if(route==='/sandboxes' && opt.method==='GET')return response({sandboxes:box&&!deleted?[box]:[],pageInfo:{hasMore:false}});
    if(route==='/sandboxes' && opt.method==='POST'){
      assert(body.ttlSeconds<=10800);box={id:'bx_test123',name:body.name,createdAt:new Date().toISOString(),state:'running',ttlSeconds:body.ttlSeconds};return response({sandbox:box});
    }
    if(route==='/sandboxes/bx_test123' && opt.method==='GET')return deleted?response({},404):response({sandbox:box});
    if(route==='/sandboxes/bx_test123' && opt.method==='DELETE'){if(denyDelete)return response({code:'api_key_action_forbidden'},403);assert.equal(opt.headers['X-Ascii-Confirm-Delete'],'bx_test123');deleted=true;return response({success:true,type:'deleted'});}
    if(route==='/sandboxes/bx_test123/stop' && opt.method==='POST'){box.state='archived';box.stoppedAt=new Date().toISOString();return response({operation:{id:'unit-stop'}});}
    if(route.endsWith('/commands') && opt.method==='POST'){
      assert(!deleted);started={success:true,type:'command.started',command:body.command,startedAt:new Date().toISOString(),processId:42};
      if(body.command.includes("const source="))remote.set('environment.json',badEnvironment?'{':JSON.stringify(environment()));
      const m=/results\/([a-z0-9_]+\.(?:v8|sm)\.\d+)/.exec(body.command);
      if(m){for(const [suffix,content] of Object.entries({stdout:'WARP-RESULT '+JSON.stringify(replay()),stderr:'CPURUN '+counters(Number(m[1].split('.').pop())).join(' ')+' 0\n','custody.json':JSON.stringify(custody()),'termination.json':JSON.stringify(termination)}))remote.set(m[1]+'.'+suffix,content);}
      return response(started);
    }
    if(route.endsWith('/commands/42'))return response({...started,known:true,status:'exited',exitCode:(typeof failCommand==='function'?failCommand(started.command):failCommand)?1:0,stdoutTruncated:false,stderrTruncated:false,stdout:'',signal:null});
    if(route.endsWith('/files/download-url')){const name=path.basename(body.path);return remote.has(name)?response({url:'https://unit.invalid/'+name}):response({},404);}
    if(u.hostname==='unit.invalid')return new Response(remote.get(path.basename(u.pathname)));
    throw Error('unexpected fake API operation');
  };
  const boat=new b.Boat('TEST_SECRET_NEVER_LOG',transport);boat.upload=async()=>events.push({upload:true});return boat;
}
(async()=>{
  await stopRecoveryControls();
  if(process.argv.includes('--stop-recovery-only'))return;
  // Invalid durations must fail before even the lease-verification GET. Error
  // text is fixed: never echo the command, credentials or caller-supplied value.
  const command='printf '+"'TEST_COMMAND_SECRET https://signed.invalid/private'";
  const commandLease={id:'bx_test123',name:'wine-bench-unit-202612020900',startedAt:Date.now()-1000,deadline:Date.now()+b.CAP-2000};
  let invalidRequests=0;
  const invalidBoat=new b.Boat('TEST_KEY_SECRET',async()=>{invalidRequests++;throw Error('unexpected network request');});
  for(const timeoutMs of [600001,1200000,NaN,-1,0,Infinity,-Infinity,Number.MAX_VALUE,'600000',null,{toString(){throw Error('must not coerce');}}]){
    await assert.rejects(invalidBoat.exec(commandLease,command,timeoutMs),e=>{
      assert.match(e.message,/command timeoutMs must be a finite positive number converting to 1\.\.600 timeoutSeconds/);
      assert(!/TEST_COMMAND_SECRET|TEST_KEY_SECRET|signed\.invalid/.test(e.message));
      return true;
    });
    assert.equal(invalidRequests,0,'invalid duration sends zero requests, including verification');
  }
  for(const timeoutMs of [0.1,1,999,1000,599999,600000]){
    const calls=[];
    const started={success:true,type:'command.started',command,startedAt:new Date().toISOString(),processId:42};
    const boat=new b.Boat('TEST',async(url,opt)=>{
      calls.push({url,method:opt.method,body:opt.body&&JSON.parse(opt.body)});
      const body=calls.length===1?{sandbox:{id:commandLease.id,name:commandLease.name,createdAt:new Date(commandLease.startedAt).toISOString()}}:
        opt.method==='POST'?started:{...started,known:true,status:'exited',exitCode:0,stdoutTruncated:false,stderrTruncated:false,stdout:'exact command output',signal:null};
      return new Response(JSON.stringify(body));
    });
    // Keep this test about admission rather than a sub-millisecond poll deadline.
    // The POST callback observes the unchanged identity and completes immediately.
    if(timeoutMs<1000){
      boat.call=async(method,route,body)=>{
        calls.push({method,route,body});
        if(method==='POST')throw Error('admitted bounded request');
        return {sandbox:{id:commandLease.id,name:commandLease.name,createdAt:new Date(commandLease.startedAt).toISOString()}};
      };
      await assert.rejects(boat.exec(commandLease,command,timeoutMs),/admitted bounded request/);
    }else assert.equal(await boat.exec(commandLease,command,timeoutMs),'exact command output');
    assert.equal(calls[0].method,'GET');
    assert.deepEqual(calls[1].body,{command,detached:true,timeoutSeconds:Math.ceil(timeoutMs/1000)});
    assert.equal(calls.filter(c=>c.method==='POST').length,1);
  }
  await assert.rejects(invalidBoat.exec({...commandLease,deadline:Date.now()+600000},command,600000),/insufficient box lifetime/);
  assert.equal(invalidRequests,0,'supported duration still obeys the lifetime guard');
  // Reproduce the old parser path with an exited-success observation whose
  // output collector is empty. Execute the real framed producer locally, then
  // expose overlapping snapshots through the injected API (never live Boat).
  const inventory=Object.fromEntries(Array.from({length:81},(_,i)=>['trial-'+i+'.stdout',{bytes:i,sha256:'a'.repeat(64)}]));
  const script='return '+JSON.stringify(inventory)+';';
  const makeTransport=mode=>{
    let started,full='',polls=0,posts=0;
    const boat=new b.Boat('TEST_KEY_SECRET',async(url,opt)=>{
      const route=new URL(url).pathname;
      if(route.endsWith('/'+commandLease.id))return new Response(JSON.stringify({sandbox:{id:commandLease.id,name:commandLease.name,createdAt:new Date(commandLease.startedAt).toISOString()}}));
      if(opt.method==='POST'){
        posts++;const body=JSON.parse(opt.body);started={success:true,type:'command.started',command:body.command,startedAt:new Date().toISOString(),processId:42};
        full=execFileSync('bash',['-c',body.command],{encoding:'utf8',timeout:5000,maxBuffer:1048576});
        return new Response(JSON.stringify(started));
      }
      polls++;
      let stdout=polls===1?'':polls===2?full.slice(0,200):full;
      if(mode==='empty')stdout='';
      if(mode==='partial')stdout=full.slice(0,-1);
      if(mode==='corrupt')stdout=full.replace('trial-0','trial-X');
      if(mode==='extra')stdout=full+'extra';
      const r={...started,known:true,status:'exited',exitCode:0,stdoutTruncated:false,stderrTruncated:false,stdout,signal:null};
      if(mode==='truncated')r.stdoutTruncated=true;
      if(mode==='unknown')r.known=false;
      if(mode==='failed')r.exitCode=1;
      return new Response(JSON.stringify(r));
    });
    return {boat,counts:()=>({posts,polls})};
  };
  const legacy=makeTransport('empty');
  assert.throws(()=>JSON.parse(''),/Unexpected end of JSON input/);
  assert.equal(await legacy.boat.exec(commandLease,'node -e '+"'console.log(123)'",5000),'');
  const complete=makeTransport('delayed');
  assert.deepEqual(await complete.boat.execJSON(commandLease,script,5000),inventory);
  assert.deepEqual(complete.counts(),{posts:1,polls:3});
  assert.deepEqual(complete.boat.lastJSONTransport.observations.slice(0,2).map(o=>o.stdoutBytes),[0,200]);
  assert.equal(complete.boat.lastJSONTransport.bytes,Buffer.byteLength(JSON.stringify(inventory)));
  assert.equal(complete.boat.lastJSONTransport.sha256,crypto.createHash('sha256').update(JSON.stringify(inventory)).digest('hex'));
  for(const mode of ['empty','partial','corrupt','extra','truncated','unknown','failed']){
    const f=makeTransport(mode);
    await assert.rejects(f.boat.execJSON(commandLease,script,5000),e=>{
      assert(!/TEST_KEY_SECRET|trial-|node -e/.test(e.message));
      if(mode!=='unknown')assert(e.transportDiagnostics.observations.length<=10);
      return true;
    });
    assert.equal(f.counts().posts,1,'producer never reruns');
    assert.equal(f.counts().polls,['empty','partial'].includes(mode)?10:1,'terminal failure closes endpoint');
  }
  console.log('bench-box: actual framed producer, old empty JSON path, delayed/partial collection and seven terminal controls PASS');
  const recipes=Array.from({length:5},(_,i)=>fixture('game_'+i));
  const manifest={task:'unit',repeats:5,recipes};
  const batch=await b.plan(manifest);assert.equal(batch.cpuMetric,'user+system');
  for(const cpuMetric of ['USER','combined','',null,0,{}])await assert.rejects(b.plan({...manifest,cpuMetric}),/cpuMetric/);
  assert.equal((await b.plan({...manifest,cpuMetric:'user'})).cpuMetric,'user');
  assert.equal((await b.plan({...manifest,cpuMetric:'user+system'})).cpuMetric,'user+system');
  const manifestPath=path.join(root,'manifest.json');save(manifestPath,{...manifest,cpuMetric:'user'});
  assert.equal(JSON.parse(execFileSync(process.execPath,[path.join(__dirname,'../tools/bench-box.js'),'plan',manifestPath],{encoding:'utf8'})).cpuMetric,'user');assert.equal(batch.games.length,5);assert.equal(batch.files.length,18);
  assert(batch.files.every(f=>/\.(wasm|wasnap|warp|js)$/.test(f.remote)));
  assert.equal((await b.plan({...manifest,recipes:recipes.slice(0,4)})).games.length,4);
  assert.equal((await b.plan({...manifest,recipes:recipes.slice(0,3)})).games.length,3);
  assert.equal((await b.plan({...manifest,recipes:recipes.slice(0,2)})).games.length,2);
  await assert.rejects(b.plan({...manifest,recipes:recipes.slice(0,1)}),/single-game batch requires full compressed qualification/);
  await assert.rejects(b.plan({...manifest,repeats:4}),/odd/);
  await assert.rejects(b.plan({...manifest,recipes:[...recipes.slice(0,4),recipes[0]]}),/duplicate/);
  const segmented=recipes[4],capturePath=path.join(segmented,'capture.json'),recipePath=path.join(segmented,'recipe.json');
  const originalCapture=fs.readFileSync(capturePath),originalRecipe=fs.readFileSync(recipePath);
  fs.writeFileSync(path.join(segmented,'window.warp.s1'),'authored segment');
  const sc=JSON.parse(originalCapture);sc.replaySegments=[{path:'window.warp.s1',sha256:hash(path.join(segmented,'window.warp.s1'))}];save(capturePath,sc);
  const sr=JSON.parse(originalRecipe);sr.evidence.sha256=hash(capturePath);save(recipePath,sr);
  assert.equal((await b.plan(manifest)).files.length,19);
  fs.appendFileSync(path.join(segmented,'window.warp.s1'),'tamper');await assert.rejects(b.plan(manifest),/segment identity/);
  fs.unlinkSync(path.join(segmented,'window.warp.s1'));fs.writeFileSync(capturePath,originalCapture);fs.writeFileSync(recipePath,originalRecipe);
  fs.writeFileSync(path.join(recipes[0],'window.warp.s1'),'unpinned');await assert.rejects(b.plan(manifest),/unpinned/);fs.unlinkSync(path.join(recipes[0],'window.warp.s1'));
  const originalWarp=fs.readFileSync(path.join(recipes[0],'window.warp'));
  fs.appendFileSync(path.join(recipes[0],'window.warp'),'changed');await assert.rejects(b.plan(manifest),/SHA-256/);fs.writeFileSync(path.join(recipes[0],'window.warp'),originalWarp);
  const lease={id:'bx_test123',name:'wine-bench-unit-202612020900',startedAt:Date.now()-1000,deadline:Date.now()+b.CAP-2000,results:[],parentPid:process.pid};
  const box={id:lease.id,name:lease.name,createdAt:new Date().toISOString()};
  assert.equal(b.owned(box,lease),box);
  for(const bad of [{...box,id:'bx_69aem736'},{...box,name:'foreign'},{...box,name:'wine-bench-other-202612020900'},{...box,createdAt:'2020-01-01'}])assert.throws(()=>b.owned(bad,lease),/foreign|identity/);
  b.capacity([{name:'unrelated',state:'running'}],[]);
  b.capacity([{name:'wine-bench-one',state:'archived'},{name:'wine-bench-two',state:'running'}],[]);
  assert.throws(()=>b.capacity([{name:'wine-bench-one',state:'running'},{name:'wine-bench-two',state:'running'}],[]),/limit/);
  assert.throws(()=>b.capacity([],[{name:'a'},{name:'b'}]),/limit/);
  b.capacity([{name:'wine-bench-one',state:'running'}],[{name:'wine-bench-one'}]);
  const sample=accept();assert.equal(sample.cpuMilliseconds,1020.003);assert.equal(sample.cpu.userMicroseconds,1000001);assert.equal(sample.cpu.systemMicroseconds,20002);
  for(const change of [r=>r.hash.replayed[0]++,r=>r.runCalls++,r=>r.counts.icalls++,r=>r.marks++,r=>r.flushed=true,r=>r.settings.push({}),r=>r.looseMismatches.x=1,r=>r.hashMode='guest',r=>r.firstMark++]){const r=replay();change(r);assert.throws(()=>b.validateReplay(r,expected));}
  for(const stderr of ['1.00 0.02 0\n','CPURUN 1 2 1','CPURUN 1 2 0\nCPURUN 1 2 0','CPURUN 9007199254740992 1 0','CPURUN 0 0 0'])assert.throws(()=>accept(undefined,stderr),/CPU/);
  assert.throws(()=>accept(undefined,undefined,{...termination,status:1}),/termination/);
  for(const change of [r=>r.descendants.push(99),r=>r.observations=0,r=>r.leaked=true,r=>r.custodyError='gap',r=>r.identityUnchanged=false,r=>r.identity={...identity,sha256:'d'.repeat(64)},r=>r.counterSha256='c'.repeat(64),r=>r.source='guest-json']){const c=custody();change(c);assert.throws(()=>accept(undefined,undefined,undefined,c),/receipt/);}
  assert.equal(b.median([10,1,6,2,7]),6);
  // Generated remote orchestration actually parses and makes a shell script
  // containing the standalone WARP libraries. No engine/timing runs locally.
  for(const engine of ['v8','sm']){
    const cmd=b.remoteReplay({app:'unit_game'},engine,'unit_game.'+engine+'.0');const src=cmd.slice(9,-1).replace(/'\\''/g,"'");new vm.Script(src);
    assert(src.includes("hash:'full'"));assert(!src.includes('/usr/bin/time'));assert(!src.includes('/.jsvu/bin/'));
  }
  new vm.Script(b.environmentCommand(batch).slice(9,-1).replace(/'\\''/g,"'"));
  // Real wait4/custody integration with a tiny authored JS program, never a
  // game, emulator, WARP or gameplay benchmark. CPU values are parser controls.
  if(!syntheticOnly){
  const counter=path.join(root,'cpurun');execFileSync('cc',['-O2','-o',counter,path.join(__dirname,'../tools/wat-microbench/cpurun.c')]);
  const native=b.nativeIdentity(process.execPath),nativeCounterHash=hash(counter);
  const script=path.join(root,'authored.js');
  fs.writeFileSync(script,"console.log("+JSON.stringify('WARP-RESULT '+JSON.stringify(replay()))+");setTimeout(()=>{},100);");
  const output=path.join(root,'native-control');
  await b.nativeReplay({output,identity:native,counter,counterSha256:nativeCounterHash,script});
  const control=b.acceptSample(fs.readFileSync(output+'.stdout','utf8'),fs.readFileSync(output+'.stderr','utf8'),JSON.parse(fs.readFileSync(output+'.termination.json')),expected,JSON.parse(fs.readFileSync(output+'.custody.json')),native,nativeCounterHash);
  assert(control.cpu.userMicroseconds+control.cpu.systemMicroseconds>0);
  const badScript=path.join(root,'descendant.js');fs.writeFileSync(badScript,"require('child_process').spawn('/bin/sleep',['1']);setTimeout(()=>{},500);");
  await assert.rejects(b.nativeReplay({output:path.join(root,'descendant'),identity:native,counter,counterSha256:nativeCounterHash,script:badScript}),/scope failed/);
  assert(JSON.parse(fs.readFileSync(path.join(root,'descendant.custody.json'))).descendants.length>0);
  await assert.rejects(b.nativeReplay({output:path.join(root,'timeout'),identity:native,counter,counterSha256:nativeCounterHash,script,timeoutMs:1}),/scope failed/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(root,'timeout.termination.json'))).timedOut,true);
  await assert.rejects(b.nativeReplay({output:path.join(root,'changed'),identity:{...native,sha256:'0'.repeat(64)},counter,counterSha256:nativeCounterHash,script}),/identity changed/);
  const wrapper=path.join(root,'wrapper');fs.writeFileSync(wrapper,'#!/bin/sh\nexec true\n');assert.throws(()=>b.nativeIdentity(wrapper),/ELF/);
  }
  // Pagination is checked on every page, including hidden active boxes.
  let page=0;const paged=new b.Boat('TEST',async(url)=>{page++;assert(page===1||url.includes('cursor=next'));return new Response(JSON.stringify({sandboxes:[{id:'bx_'+page,name:'wine-bench-'+page}],pageInfo:{hasMore:page===1,nextCursor:'next'}}));});
  assert.equal((await paged.list()).length,2);
  // No API mutation occurs for a foreign lease or a substituted server name.
  let mutations=0;const foreign=new b.Boat('TEST',async()=>{mutations++;throw Error('must never send');});
  await assert.rejects(foreign.exec({...lease,id:'bx_69aem736'},'true'),/foreign/);assert.equal(mutations,0);
  const mismatch=new b.Boat('TEST',async()=>new Response(JSON.stringify({sandbox:{...box,name:'foreign'}})));
  await assert.rejects(mismatch.exec(lease,'true'),/foreign/);
  const secret=new b.Boat('DO_NOT_DISCLOSE',async()=>{throw Error('DO_NOT_DISCLOSE https://signed.invalid/secret');});
  await assert.rejects(secret.list(),e=>!e.message.includes('DO_NOT_DISCLOSE')&&!e.message.includes('signed.invalid'));
  // Real flock contention serializes two reservations, not just a mocked lock.
  let concurrent=0,max=0;
  await Promise.all([1,2].map(()=>b.withLock(async()=>{concurrent++;max=Math.max(max,concurrent);await new Promise(r=>setTimeout(r,25));concurrent--;},path.join(root,'lock'))));assert.equal(max,1);
  // Full mocked lifecycle (50 distinct engine runs), result retrieval before
  // stop, exact microsecond medians, suite records and failed-command cleanup.
  for(const fail of [false,true]){
    const events=[],boat=fakeBoat(events,fail),out=path.join(root,'run-'+fail);
    const options={boat,lock:path.join(root,'lock'),registry:path.join(root,'registry-'+fail),startWatchdog:()=>{}};
    if(fail)await assert.rejects(b.run(batch,out,options),/failed/);else await b.run(batch,out,options);
    const result=JSON.parse(fs.readFileSync(path.join(out,'result.json')));assert.equal(result.boxState,'archived');assert.equal(result.deletionReceipt,null);assert(result.stopReceipt);assert.equal(result.rows.length,fail?0:10);
    const del=events.findIndex(e=>e.route?.endsWith('/stop'));assert(del>0);assert(!events.some(e=>e.method==='DELETE'));
    if(!fail){assert(events.slice(0,del).some(e=>e.route?.endsWith('/files/download-url')));assert.equal(result.rows[0].medianCpuMilliseconds,1020.003);assert.equal(result.records.length,5);
      assert.equal(result.rows[0].medianLegacyPureMilliseconds,25);assert.equal(result.rows[0].legacyPureGuestSpeedRatio,400);assert.equal(result.rows[0].legacyPurePresentationFpsCeiling,4000);assert.equal(result.rows[0].work.presentedFrames,100,'marks51 and runCalls50 are never substituted for presentations100');
      assert.equal(result.rows[0].medianPureMs,25);assert.equal(result.rows[0].replaySpeed,400);assert.equal(result.rows[0].presents,100);assert.equal(result.rows[0].fpsCeiling,4000);assert.notEqual(result.rows[0].cpuPresentationFpsCeiling,result.rows[0].fpsCeiling,'legacy pure diagnostic never replaces native whole-process CPU');
      const perf=require('../tools/perf-suite.js'),suite=batch.games.map(g=>perf.loadRecipe(g.directory));
      for(const directory of result.records){const records=perf.readRecords(path.join(out,directory),suite);assert.equal(perf.aggregate(suite,records).rows.length,10);assert.equal(records[0].cpu.userMicroseconds,1000001);assert.equal(records[0].work.guestMilliseconds,10000);assert.equal(records[0].work.presentedFrames,100);}
    }
    if(fail)assert.equal(events.filter(e=>e.route?.endsWith('/commands')&&e.method==='POST').length,1,'failed command never retried');
  }
  // Exercise plan -> injected run -> retained raw receipts -> progress/final rows.
  // USER ordering 1,2,3,4,5 differs from combined 2,4,5,1,3.
  const pairs=[[1000,9000],[2000,1000],[3000,17000],[4000,1000],[5000,1000]];
  const smallManifest={...manifest,recipes:recipes.slice(0,3)};
  const reports={};
  for(const mode of ['user','user+system','legacy','user-sys-change','combined-sys-change']){
    const metric=mode.startsWith('user-')?'user':mode==='combined-sys-change'?'user+system':mode;
    const planned=await b.plan({...smallManifest,...(metric==='legacy'?{}:{cpuMetric:metric})});
    if(mode==='legacy')delete planned.cpuMetric; // old compatible plan
    const out=path.join(root,'metric-'+mode),change=mode.endsWith('sys-change');
    const counters=i=>[pairs[i][0],pairs[i][1]+(change?100000:0)];
    reports[mode]=await b.run(planned,out,{boat:fakeBoat([],false,false,false,counters),lock:path.join(root,'metric-lock'),registry:path.join(root,'registry-'+mode),startWatchdog:()=>{}});
    const report=reports[mode],selected=metric==='legacy'?'user+system':metric;
    assert.equal(report.cpuMetric,selected);assert(report.cpuScope.includes('wait4 '+selected+';'));
    const progress=JSON.parse(fs.readFileSync(path.join(out,'progress.json')));
    assert.equal(progress.cpuMetric,selected);assert.deepEqual(progress.rows,report.rows);
    assert.equal(report.boxState,'archived');assert.equal(report.status,'complete');
    for(const row of report.rows){
      assert.equal(row.cpuMetric,selected);assert.equal(row.medianRepetition,selected==='user'?2:4);
      assert.equal(row.userCpuMilliseconds,selected==='user'?3:5);
      assert.equal(row.systemCpuMilliseconds,(selected==='user'?17:1)+(change?100:0));
      const ms=selected==='user'?3:6+(change?100:0);
      assert.equal(row.medianCpuMilliseconds,ms);
      assert.equal(row.cpuMsPerPresentedFrame,ms/100);assert.equal(row.cpuMsPerGuestSecond,ms/10);
      assert.equal(row.cpuGuestSpeedRatio,10000/ms);assert.equal(row.cpuPresentationFpsCeiling,100000/ms);
      assert.equal(row.medianLegacyPureMilliseconds,25);assert.equal(row.fpsCeiling,4000);
      assert(row.diagnosticScope.includes('not suite CPU or achieved FPS'));
      assert.equal(row.observations[0].userCpuMilliseconds,1);assert.equal(row.observations[0].systemCpuMilliseconds,9+(change?100:0));
    }
    console.log(JSON.stringify({control:mode,cpuMetric:report.cpuMetric,medianRepetition:report.rows[0].medianRepetition,cpuMilliseconds:report.rows[0].medianCpuMilliseconds,userCpuMilliseconds:report.rows[0].userCpuMilliseconds,systemCpuMilliseconds:report.rows[0].systemCpuMilliseconds,cpuMsPerPresentedFrame:report.rows[0].cpuMsPerPresentedFrame,cpuMsPerGuestSecond:report.rows[0].cpuMsPerGuestSecond,boxState:report.boxState}));
    const record=JSON.parse(fs.readFileSync(path.join(out,'records/rep-2/game_0.d8.json')));
    assert.equal(record.cpu.userMicroseconds,3000);assert.equal(record.cpu.systemMicroseconds,17000+(change?100000:0));
  }
  assert.deepEqual(reports.legacy.rows,reports['user+system'].rows);
  assert.equal(reports.user.rows[0].medianCpuMilliseconds,reports['user-sys-change'].rows[0].medianCpuMilliseconds);
  assert.notEqual(reports['user+system'].rows[0].medianCpuMilliseconds,reports['combined-sys-change'].rows[0].medianCpuMilliseconds);
  const oldObservation={...reports.legacy.rows[0].observations[0]};delete oldObservation.cpuMetric;delete oldObservation.userCpuMilliseconds;delete oldObservation.systemCpuMilliseconds;
  assert.equal(b.progressRows(batch,[oldObservation])[0].observations[0].cpuMilliseconds,10);
  assert.throws(()=>b.acceptSample('', '',termination,expected,custody(),identity,counterSha256,{cpuMetric:'bad'}),/cpuMetric/);
  const userBatch=await b.plan({...smallManifest,cpuMetric:'user'});
  const one=reports.user.rows[0].observations[0];
  assert.throws(()=>b.progressRows(userBatch,[{...one,cpuMetric:'user+system'}]),/metric mismatch/);
  assert.throws(()=>b.progressRows(userBatch,[{...one,cpuMilliseconds:10}]),/arithmetic mismatch/);
  assert.throws(()=>b.progressRows({...userBatch,cpuMetric:'bad'},[]),/cpuMetric/);
  for(const cpu of [{userMicroseconds:0,systemMicroseconds:1},{userMicroseconds:-1,systemMicroseconds:1},{userMicroseconds:'1',systemMicroseconds:1},{userMicroseconds:NaN,systemMicroseconds:1},{userMicroseconds:1,systemMicroseconds:-1},{userMicroseconds:1,systemMicroseconds:0.5}])
    assert.throws(()=>b.progressRows(userBatch,[{...one,cpu}]),/CPU/);
  for(const stderr of ['CPURUN 0 1 0','CPURUN nope 1 0','CPURUN 1.5 1 0','CPURUN -1 1 0'])
    assert.throws(()=>b.acceptSample('WARP-RESULT '+JSON.stringify(replay()),stderr,termination,expected,custody(),identity,counterSha256,{cpuMetric:'user'}),/CPU/);
  assert.equal(accept(undefined,'CPURUN 0 1 0').cpuMilliseconds,0.001);
  // Even an off-median zero USER rejects; prior samples stay durably labeled.
  const zeroOut=path.join(root,'zero-user');
  await assert.rejects(b.run(userBatch,zeroOut,{boat:fakeBoat([],false,false,false,i=>i===1?[0,1000]:pairs[i]),lock:path.join(root,'zero-lock'),registry:path.join(root,'zero-registry'),startWatchdog:()=>{}}),/selected CPU/);
  const zero=JSON.parse(fs.readFileSync(path.join(zeroOut,'result.json')));
  assert.equal(zero.status,'failed');assert.equal(zero.boxState,'archived');assert.equal(zero.completedSamples,2);
  assert.equal(zero.cpuMetric,'user');assert.equal(zero.rows[0].medianCpuMilliseconds,null);
  assert.equal(zero.rows[0].observations[0].cpuMetric,'user');
  console.log('bench-box: synthetic metric planning/retention/median ordering/SYS-only/denominators/invalid USER/backward controls PASS');
  // Completed native records and actual-denominator rows survive both a later
  // replay failure and a cleanup failure. No partial group gets a full median.
  const partialOut=path.join(root,'partial-native');
  await assert.rejects(b.run(batch,partialOut,{boat:fakeBoat([],cmd=>cmd.includes('results/game_0.sm.1')),lock:path.join(root,'partial-lock'),registry:path.join(root,'partial-registry'),startWatchdog:()=>{}}),/failed/);
  const partial=JSON.parse(fs.readFileSync(path.join(partialOut,'result.json'))),partialProgress=JSON.parse(fs.readFileSync(path.join(partialOut,'progress.json')));
  assert.equal(partial.completedSamples,3);assert.equal(partial.rows.length,2);assert.equal(partialProgress.completedSamples,3);assert.equal(partial.rows[0].medianCpuMilliseconds,null);assert.equal(partial.rows[0].observations[0].cpu.userMicroseconds,1000001);assert.equal(partial.benchmarkVerified,false);
  assert(fs.existsSync(path.join(partialOut,'records/rep-0/game_0.d8.json')));assert(fs.existsSync(path.join(partialOut,'records/rep-1/game_0.d8.json')));
  const cleanupOut=path.join(root,'cleanup-failure'),cleanupBoat=fakeBoat();const originalCall=cleanupBoat.call.bind(cleanupBoat);
  cleanupBoat.call=async(method,route,...args)=>{if(method==='POST'&&route.endsWith('/stop')){const checkpoint=JSON.parse(fs.readFileSync(path.join(cleanupOut,'progress.json')));assert.equal(checkpoint.completedSamples,50,'rows durable BEFORE cleanup starts');assert.equal(checkpoint.rows.length,10);throw Error('authored cleanup failure');}return originalCall(method,route,...args);};
  await assert.rejects(b.run(batch,cleanupOut,{boat:cleanupBoat,lock:path.join(root,'cleanup-lock'),registry:path.join(root,'cleanup-registry'),startWatchdog:()=>{}}),/authored cleanup failure/);
  const cleanupResult=JSON.parse(fs.readFileSync(path.join(cleanupOut,'result.json')));assert.equal(cleanupResult.status,'cleanup-required');assert.equal(cleanupResult.rows.length,10);assert.equal(cleanupResult.rows[0].medianLegacyPureMilliseconds,25);assert.equal(cleanupResult.completedSamples,50);
  // Capacity refusal occurs before POST and reports no allocated resource.
  const blockedOut=path.join(root,'capacity-refusal');let attempted=0;
  await assert.rejects(b.run(batch,blockedOut,{boat:{list:async()=>[{name:'wine-bench-a'},{name:'wine-bench-b'}],call:async()=>{attempted++;assert.fail('capacity mutation');}},lock:path.join(root,'capacity-lock'),registry:path.join(root,'capacity-registry'),startWatchdog:()=>{}}),/limit/);
  assert.equal(attempted,0);assert.equal(JSON.parse(fs.readFileSync(path.join(blockedOut,'result.json'))).boxId,null);
  assert.throws(()=>b.owned(box,{...lease,deadline:lease.startedAt+b.CAP+1}),/three-hour/);
  // Ordinary cleanup preserves a box if unique evidence cannot be fetched;
  // deadline cleanup still enforces the finite lifetime and records the loss.
  const fetchOut=path.join(root,'fetch-failure');fs.mkdirSync(fetchOut);let didDelete=false;
  const fetchBoat={verify:async()=>didDelete?({state:'archived'}):({state:'running'}),download:async()=>{throw Error('fetch unavailable');},call:async()=>{didDelete=true;return {success:true};}};
  await assert.rejects(b.cleanup(fetchBoat,{...lease,results:['unique.json']},fetchOut),/unique result/);assert.equal(didDelete,false);
  const forced=await b.cleanup(fetchBoat,{...lease,deadline:Date.now()+1000,results:['unique.json']},fetchOut);assert(didDelete);assert.equal(forced.missingResults.length,1);
  const unknownOut=path.join(root,'unknown-allocation');
  await assert.rejects(b.run(batch,unknownOut,{boat:{list:async()=>[],call:async()=>{throw Error('allocation UNKNOWN');}},lock:path.join(root,'unknown-lock'),registry:path.join(root,'unknown-registry'),startWatchdog:()=>{}}),/UNKNOWN/);
  const unknownResult=JSON.parse(fs.readFileSync(path.join(unknownOut,'result.json')));assert.equal(unknownResult.boxState,'unknown-allocation');assert.equal(unknownResult.boxId,null);assert(unknownResult.hardDeadline);
  const corruptOut=path.join(root,'corrupt-environment');
  await assert.rejects(b.run(batch,corruptOut,{boat:fakeBoat([],false,true),lock:path.join(root,'corrupt-lock'),registry:path.join(root,'corrupt-registry'),startWatchdog:()=>{}}));
  const corruptResult=JSON.parse(fs.readFileSync(path.join(corruptOut,'result.json')));assert.equal(corruptResult.status,'failed');assert.equal(corruptResult.environment,null);assert.equal(corruptResult.boxState,'archived');
  // A historical delete denial is preserved; normal cleanup never issues DELETE.
  const deniedOut=path.join(root,'denied-delete'),deniedEvents=[],deniedBoat=fakeBoat(deniedEvents,false,false,true);
  await b.run(batch,deniedOut,{boat:deniedBoat,lock:path.join(root,'denied-lock'),registry:path.join(root,'denied-registry'),startWatchdog:()=>{}});
  const archived=JSON.parse(fs.readFileSync(path.join(deniedOut,'result.json')));assert.equal(archived.status,'complete');assert.equal(archived.boxState,'archived');assert.equal(archived.deletionReceipt,null);assert(archived.stopReceipt);
  const deniedLease=JSON.parse(fs.readFileSync(path.join(deniedOut,'lease.json')));deniedLease.deletionDenied={code:'api_key_action_forbidden'};save(path.join(deniedOut,'lease.json'),deniedLease);
  await b.cleanupExisting(deniedOut,{boat:deniedBoat,lock:path.join(root,'denied-lock'),registry:path.join(root,'denied-registry')});
  await b.watchdog(deniedOut,{boat:deniedBoat,lock:path.join(root,'denied-lock'),registry:path.join(root,'denied-registry')});
  assert.equal(deniedEvents.filter(e=>e.method==='DELETE').length,0);
  assert.equal(deniedEvents.filter(e=>e.route?.endsWith('/stop')).length,1);
  assert.equal(JSON.parse(fs.readFileSync(path.join(deniedOut,'lease.json'))).stopReceipt.operationId,'unit-stop');
  assert.equal(JSON.parse(fs.readFileSync(path.join(deniedOut,'lease.json'))).deletionDenied.code,'api_key_action_forbidden');
  b.capacity([],[deniedLease]);
  const stopDeniedOut=path.join(root,'stop-denied');fs.mkdirSync(stopDeniedOut);let stopCalls=0;
  const stopDeniedLease={...lease,results:[]};
  const stopDeniedBoat={verify:async()=>({state:'running'}),call:async(method,route)=>{assert.equal(method,'POST');assert(route.endsWith('/stop'));stopCalls++;const error=Error('stop forbidden');error.code='api_key_action_forbidden';throw error;}};
  await assert.rejects(b.cleanup(stopDeniedBoat,stopDeniedLease,stopDeniedOut),/stop forbidden/);
  await assert.rejects(b.cleanup(stopDeniedBoat,stopDeniedLease,stopDeniedOut),/stop permission denied/);
  assert.equal(stopCalls,1,'denied STOP is not retried');
  // Independent watchdog process survives a killed owner and invokes fetch
  // before STOP. Injection is programmatic only, no CLI safety bypass.
  const wd=path.join(root,'watchdog');fs.mkdirSync(wd);const owner=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore'});
  save(path.join(wd,'lease.json'),{...lease,parentPid:owner.pid,results:['unique.json']});
  const durableRow={app:'TEST ONLY',work:{guestMilliseconds:10000,presentedFrames:2},observations:[{cpuMilliseconds:1.234,legacyPureMilliseconds:0.25}]};
  save(path.join(wd,'progress.json'),{cpuMetric:'user',cpuScope:'whole native engine process wait4 user',completedSamples:1,rows:[durableRow]});
  const tool=path.resolve(__dirname,'../tools/bench-box.js');
  const guardCode=`const fs=require('fs');const b=require(${JSON.stringify(tool)});let gone=false;const log=x=>fs.appendFileSync(${JSON.stringify(path.join(wd,'events'))},x+'\\n');b.watchdog(${JSON.stringify(wd)},{lock:${JSON.stringify(path.join(root,'wd-lock'))},registry:${JSON.stringify(path.join(root,'wd-registry'))},pollMs:10,boat:{verify:async()=>gone?({state:'archived'}):({state:'running'}),download:async()=>{log('fetch');return Buffer.from('unique evidence')},call:async()=>{log('stop');gone=true;return {success:true}}}}).catch(e=>{console.error(e);process.exitCode=1;});`;
  const guard=spawn(process.execPath,['-e',guardCode],{stdio:['ignore','ignore','pipe']});let err='';guard.stderr.on('data',c=>err+=c);
  owner.kill('SIGKILL');await new Promise(r=>owner.once('exit',r));const code=await new Promise(r=>guard.once('exit',r));assert.equal(code,0,err);
  assert.equal(fs.readFileSync(path.join(wd,'events'),'utf8'),'fetch\nstop\n');assert.equal(fs.readFileSync(path.join(wd,'remote','unique.json'),'utf8'),'unique evidence');
  const interrupted=JSON.parse(fs.readFileSync(path.join(wd,'result.json')));assert.equal(interrupted.cpuMetric,'user');assert.equal(interrupted.cpuScope,'whole native engine process wait4 user');assert.equal(interrupted.status,'interrupted');assert.equal(interrupted.benchmarkVerified,false);assert.equal(interrupted.completedSamples,1);assert.deepEqual(interrupted.rows,[durableRow]);assert.equal(interrupted.boxState,'archived');
  // Deadline triggers the same independent cleanup while owner is still live.
  const expired=path.join(root,'expired');fs.mkdirSync(expired);save(path.join(expired,'lease.json'),{...lease,deadline:Date.now()+1000,results:[]});let deleted=false;
  await b.watchdog(expired,{boat:{verify:async()=>deleted?({state:'archived'}):({state:'running'}),call:async()=>{deleted=true;return {}}},lock:path.join(root,'expiry-lock'),registry:path.join(root,'expiry-registry')});assert(deleted);
  console.log('bench-box: lifecycle, foreign identity, exact replay, global lock, independent parent-death/deadline cleanup PASS');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(root,{recursive:true,force:true}));
