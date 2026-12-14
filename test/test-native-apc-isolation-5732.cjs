'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const crypto=require('node:crypto'),{spawn}=require('node:child_process');
const {fixture}=require('./helpers/native-apc-isolation-5732.cjs');
const root=path.resolve(__dirname,'..'),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
async function stage(dir,label,serial,control='',expectedGuestExit=control?254:37) {
  const out=path.join(dir,label),workers=path.join(out,'workers');fs.mkdirSync(workers,{recursive:true});
  const spec=fixture(control),exe=path.join(out,'fixture.exe');fs.writeFileSync(exe,spec.bytes);
  fs.writeFileSync(path.join(out,'fixture.json'),JSON.stringify({...spec,bytes:undefined},null,2));
  const available=Number(fs.readFileSync('/proc/meminfo','utf8').match(/^MemAvailable:\s+(\d+)/m)[1])*1024,disk=fs.statfsSync('/home');
  assert(available>=2500*1024*1024&&disk.bavail*disk.bsize>1560000000,'resource floor');
  const wasm=path.resolve(process.env.ISO5732_WASM||'build/wine-assembly.wasm');
  const files=['test/run.js','lib/thread-manager.js','lib/guest-thread-host.js','lib/guest-worker.js','lib/worker-imports.js',
    'lib/host-imports.js','lib/guest-rpc.js','lib/dll-loader.js','lib/process-boot.js','lib/snapshot/run-wiring.js','lib/snapshot/shared-heap-part.js',
    'tools/native-supervise.cjs','src/09a7d-handlers-shell-file.wat','test/helpers/mini-pe.js',
    'test/helpers/cli-worker-observer.cjs','test/helpers/native-apc-isolation-5732.cjs','test/test-native-apc-isolation-5732.cjs'];
  const pins=()=>Object.fromEntries(files.map(f=>[f,sha(fs.readFileSync(path.join(root,f)))])),before=pins();
  const args=['test/run.js','--exe='+exe,'--wasm='+wasm,'--no-build','--threads',...(serial?['--threads-serial']:[]),
    '--dump=0x'+spec.fields.ready.toString(16)+':'+Object.keys(spec.fields).length*4,...(process.env.ISO5732_TRACE?['--trace-api=WaitForSingleObject,WaitForSingleObjectEx,GetExitCodeThread,CloseHandle']:['--quiet-api']),'--quiet-blocks','--no-renderer','--no-audio','--batch-size=1000','--max-seconds=20',
    '--max-batches=2000','--clock=batch','--tick-ms-per-batch=1','--stuck-after=0','--entropy-seed=5732'];
  const moduleSHA=sha(fs.readFileSync(wasm));
  fs.writeFileSync(path.join(out,'consumption.json'),JSON.stringify({node:process.version,nodePath:process.execPath,args,
    module:moduleSHA,fixture:sha(spec.bytes),sources:before,resources:{availableBytes:available,freeBytes:disk.bavail*disk.bsize,
      weightedSlots:3,peakGuestContexts:3,conservativeContextBudgetMiB:1536,scope:'one main plus two native CPUWorkers; process service Workers are not guest instances'}},null,2));
  let terminal,stdout='',stderr='',admitted=false;const attempts=[];
  for(const [a,b,c] of [[1,2,3]]) {
    const now=Date.now()/1000;
    const child=spawn('flock',['-n','-E','75',`/tmp/wine-emu-slot-${a}.lock`,'flock','-n','-E','75',`/tmp/wine-emu-slot-${b}.lock`,
      'flock','-n','-E','75',`/tmp/wine-emu-slot-${c}.lock`,process.execPath,'tools/native-supervise.cjs',path.join(out,'native'),String(now+35),String(now+45),
      '--grace=2','--disk-path=/home','--disk-min-free=1560000000','--',process.execPath,...args],{
      cwd:root,env:{...process.env,PATH:path.dirname(process.execPath)+':'+process.env.PATH,CLI_WORKER_RECEIPTS:workers,ISO5732_OBSERVE:'1',ISO5732_SPEC:path.join(out,'fixture.json'),
      NODE_OPTIONS:'--require='+path.join(__dirname,'helpers/cli-worker-observer.cjs')+' --require='+path.join(__dirname,'helpers/native-apc-isolation-5732.cjs')},stdio:['ignore','pipe','pipe']});
    child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);
    terminal=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',(code,signal)=>resolve({pid:child.pid,code,signal,stdoutEOF:child.stdout.readableEnded,stderrEOF:child.stderr.readableEnded}));});
    attempts.push({slots:[a,b,c],...terminal});if(terminal.code!==75){admitted=true;break;}
  }
  fs.writeFileSync(path.join(out,'stdout.log'),stdout);fs.writeFileSync(path.join(out,'stderr.log'),stderr);
  fs.writeFileSync(path.join(out,'terminal.json'),JSON.stringify({terminal,admitted,attempts},null,2));
  if(!admitted)throw Object.assign(new Error('WAIT 75: no runtime admitted'),{code:75});
  assert(terminal.stdoutEOF&&terminal.stderrEOF,'pipe EOF');
  const receipt=JSON.parse(fs.readFileSync(path.join(out,'native/receipt.json')));assert.equal(receipt.leaked,false);
  const rows=fs.readdirSync(workers).flatMap(f=>fs.readFileSync(path.join(workers,f),'utf8').trim().split('\n').filter(Boolean).map(JSON.parse));
  fs.writeFileSync(path.join(out,'events.json'),JSON.stringify(rows,null,2));
  const joins=rows.filter(r=>r.type==='parent-exit').flatMap(r=>r.rows);assert(joins.length);
  for(const w of joins){assert.notEqual(w.exit,null,w.label);assert(w.joins.length,w.label);}
  assert.equal(joins.filter(w=>w.label==='guest-worker').length,2,'no extra guest CPUWorker');
  const identities=new Map(rows.filter(r=>r.type==='observer-start').map(r=>[r.pid,r.start]));
  identities.set(receipt.targetScope.rootPid,receipt.targetScope.rootStartToken);
  const pidAudit=[...identities].map(([pid,start])=>{let current=null;try{current=fs.readFileSync('/proc/'+pid+'/stat','utf8').split(') ')[1].split(' ')[19];}catch(e){if(e.code!=='ENOENT')throw e;}
    return {pid,start,current,absentOrReused:current!==start};});
  fs.writeFileSync(path.join(out,'pid-audit.json'),JSON.stringify(pidAudit,null,2));assert(pidAudit.every(r=>r.absentOrReused),'closed process identities');
  fs.writeFileSync(path.join(out,'source-after.json'),JSON.stringify(pins(),null,2));assert.deepEqual(pins(),before,'consumed sources stable');
  assert.equal(sha(fs.readFileSync(wasm)),moduleSHA,'consumed module stable');
  assert.equal(terminal.code,0,stdout+stderr);assert.doesNotMatch(stdout+stderr,/CRASH|\[max-seconds\]/);
  assert.match(stdout,new RegExp('\\[Exit\\] code='+expectedGuestExit));assert.match(stdout,new RegExp('5732:'+(expectedGuestExit===37?'PASS':'FAIL')));
  if(expectedGuestExit===37){
    const init=rows.filter(r=>r.type==='guest-init');assert.equal(init.length,2,'two actual target guest Workers');
    assert.deepEqual(init.map(r=>r.startAddr).sort(),Object.values(spec.entries).sort());
    assert.equal(new Set(init.map(r=>r.worker)).size,2);
    const barriers=rows.filter(r=>r.type==='parked-barrier');
    assert.deepEqual(barriers.map(r=>r.barrier),['ready','checked2','checked3','roleReady','deferred','roleChecked']);
    for(const r of barriers){assert(r.turn>r.firstTurn);assert.deepEqual(r.targets.map(t=>t.tid),[2,3]);
      assert.equal(new Set(r.targets.map(t=>t.worker)).size,2);
      for(const t of r.targets){assert.equal(t.hasInstance,false);assert(init.some(i=>i.worker===t.worker));}}
    for(const i of init){const created=rows.find(r=>r.type==='worker-created'&&r.id===i.worker),exit=rows.find(r=>r.type==='worker-exit'&&r.id===i.worker);
      assert(created&&exit);assert(BigInt(created.at)<BigInt(barriers[0].at));assert(BigInt(exit.at)>BigInt(barriers.at(-1).at),'both native Workers remain live through isolation phases');}
    const alerts=rows.filter(r=>r.type==='alert');assert.deepEqual(alerts.map(r=>r.tid),[2,3,2,3]);
    const workers=[2,3].map(i=>init.find(r=>r.startAddr===spec.entries['target'+i]).worker);
    assert.deepEqual(alerts.map(r=>r.worker),[workers[0],workers[1],workers[0],workers[1]]);
    assert.deepEqual(rows.filter(r=>r.type==='wake-wait').map(r=>[r.worker,r.value]),[[workers[0],1],[workers[1],1],[workers[0],0],[workers[1],1]]);
    for(const tid of [2,3])assert.equal(rows.filter(r=>r.type==='public'&&r.text==='5732:callback'+tid).length,2);
    for(const r of barriers.slice(0,3))for(const t of r.targets)assert.equal(t.wait.waitStackBytes,16);
    assert.equal(barriers[4].targets[0].wait.waitStackBytes,12);
    assert.equal(barriers[4].public.count2,1);assert.equal(barriers[5].public.count2,1);
    assert.equal(barriers[5].public.count3,2);
    for(const r of barriers){assert.equal(r.memory.shared,true);assert.equal(r.memory.bytes,512*1024*1024);}
    assert.deepEqual(barriers[1].targets[1].wait,barriers[0].targets[1].wait,'unselected TID3 wait unchanged');
    assert.deepEqual(barriers[5].targets[0].wait,barriers[3].targets[0].wait,'nonalertable TID2 wait unchanged through other completion');
    for(const i of [2,3]){assert.equal(barriers[2].public['callbackTID'+i],i);assert.equal(barriers[2].public['callbackData'+i],0x573000+i*16+1);}
    assert.equal(barriers[5].public.callbackData2,0x573021);assert.equal(barriers[5].public.callbackData3,0x573032);
  }
  return {label,control,terminal,joins,alerts:rows.filter(r=>r.type==='alert')};
}
async function run(dir){assert(Number(process.versions.node.split('.')[0])>=24,'Node24');fs.mkdirSync(dir,{recursive:true});
  const results=[];for(const serial of [true,false])results.push(await stage(dir,serial?'serial':'parallel',serial));
  for(const c of ['wronghandle','wrongtid','wrongdata','omitted','duplicate','otherevent','othersentinel','stolenmain'])results.push(await stage(dir,'control-'+c,false,c));
  fs.writeFileSync(path.join(dir,'runtime.json'),JSON.stringify(results,null,2));return results;}
module.exports={stage,run};
if(require.main===module){
  const supplied=process.env.ISO5732_EVIDENCE,dir=path.resolve(supplied||fs.mkdtempSync(path.join(os.tmpdir(),'wine-apc-isolation5732-')));
  run(dir).then(()=>console.log('PASS two-native-Worker APC delivery/isolation')).catch(e=>{console.error(e);process.exitCode=e.code===75?75:1;})
    .finally(()=>{if(!supplied)fs.rmSync(dir,{recursive:true,force:true});});
}
