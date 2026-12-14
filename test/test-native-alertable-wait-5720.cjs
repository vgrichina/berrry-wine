'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const crypto=require('node:crypto'),{spawn}=require('node:child_process');
const {fixture}=require('./helpers/native-alertable-wait-5720.cjs');
const root=path.resolve(__dirname,'..'),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
async function stage(dir,label,serial,control='',expectedGuestExit=control?254:37) {
  const out=path.join(dir,label),workers=path.join(out,'workers');fs.mkdirSync(workers,{recursive:true});
  const spec=fixture(control),exe=path.join(out,'fixture.exe');fs.writeFileSync(exe,spec.bytes);
  fs.writeFileSync(path.join(out,'fixture.json'),JSON.stringify({...spec,bytes:undefined},null,2));
  const available=Number(fs.readFileSync('/proc/meminfo','utf8').match(/^MemAvailable:\s+(\d+)/m)[1])*1024,disk=fs.statfsSync('/home');
  assert(available>=2500*1024*1024&&disk.bavail*disk.bsize>1560000000,'resource floor');
  const wasm=path.resolve(process.env.ALERT5720_WASM||'build/wine-assembly.wasm');
  const files=['test/run.js','lib/thread-manager.js','lib/guest-thread-host.js','lib/guest-worker.js','lib/worker-imports.js',
    'lib/host-imports.js','lib/guest-rpc.js','lib/dll-loader.js','lib/snapshot/run-wiring.js','lib/snapshot/shared-heap-part.js',
    'tools/native-supervise.cjs','src/09a7d-handlers-shell-file.wat','test/helpers/mini-pe.js',
    'test/helpers/cli-worker-observer.cjs','test/helpers/native-alertable-wait-5720.cjs','test/test-native-alertable-wait-5720.cjs'];
  const pins=()=>Object.fromEntries(files.map(f=>[f,sha(fs.readFileSync(path.join(root,f)))])),before=pins();
  const args=['test/run.js','--exe='+exe,'--wasm='+wasm,'--no-build','--threads',...(serial?['--threads-serial']:[]),
    '--dump=0x'+spec.fields.thread.toString(16)+':'+Object.keys(spec.fields).length*4,...(process.env.ALERT5720_TRACE?['--trace-api=WaitForSingleObject,WaitForSingleObjectEx,GetExitCodeThread,CloseHandle']:['--quiet-api']),'--quiet-blocks','--no-renderer','--no-audio','--batch-size=1000','--max-seconds=20',
    '--max-batches=2000','--clock=batch','--tick-ms-per-batch=1','--stuck-after=0','--entropy-seed=5720'];
  fs.writeFileSync(path.join(out,'consumption.json'),JSON.stringify({node:process.version,nodePath:process.execPath,args,
    module:sha(fs.readFileSync(wasm)),fixture:sha(spec.bytes),sources:before},null,2));
  let terminal,stdout='',stderr='',admitted=false;const attempts=[];
  for(const [a,b] of [[1,2],[1,3],[2,3]]) {
    const now=Date.now()/1000;
    const child=spawn('flock',['-n','-E','75',`/tmp/wine-emu-slot-${a}.lock`,'flock','-n','-E','75',`/tmp/wine-emu-slot-${b}.lock`,
      process.execPath,'tools/native-supervise.cjs',path.join(out,'native'),String(now+35),String(now+45),
      '--grace=2','--disk-path=/home','--disk-min-free=1560000000','--',process.execPath,...args],{
      cwd:root,env:{...process.env,PATH:path.dirname(process.execPath)+':'+process.env.PATH,CLI_WORKER_RECEIPTS:workers,ALERT5720_OBSERVE:'1',ALERT5720_SPEC:path.join(out,'fixture.json'),
      NODE_OPTIONS:'--require='+path.join(__dirname,'helpers/cli-worker-observer.cjs')+' --require='+path.join(__dirname,'helpers/native-alertable-wait-5720.cjs')},stdio:['ignore','pipe','pipe']});
    child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);
    terminal=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',(code,signal)=>resolve({pid:child.pid,code,signal,stdoutEOF:child.stdout.readableEnded,stderrEOF:child.stderr.readableEnded}));});
    attempts.push({slots:[a,b],...terminal});if(terminal.code!==75){admitted=true;break;}
  }
  fs.writeFileSync(path.join(out,'stdout.log'),stdout);fs.writeFileSync(path.join(out,'stderr.log'),stderr);
  fs.writeFileSync(path.join(out,'terminal.json'),JSON.stringify({terminal,admitted,attempts},null,2));
  assert(admitted,'WAIT 75: no runtime admitted');assert(terminal.stdoutEOF&&terminal.stderrEOF,'pipe EOF');
  const receipt=JSON.parse(fs.readFileSync(path.join(out,'native/receipt.json')));assert.equal(receipt.leaked,false);
  const rows=fs.readdirSync(workers).flatMap(f=>fs.readFileSync(path.join(workers,f),'utf8').trim().split('\n').filter(Boolean).map(JSON.parse));
  fs.writeFileSync(path.join(out,'events.json'),JSON.stringify(rows,null,2));
  const joins=rows.filter(r=>r.type==='parent-exit').flatMap(r=>r.rows);assert(joins.length);
  for(const w of joins){assert.notEqual(w.exit,null,w.label);assert(w.joins.length,w.label);}
  fs.writeFileSync(path.join(out,'source-after.json'),JSON.stringify(pins(),null,2));assert.deepEqual(pins(),before,'consumed sources stable');
  assert.equal(terminal.code,0,stdout+stderr);assert.doesNotMatch(stdout+stderr,/CRASH|\[max-seconds\]/);
  assert.match(stdout,new RegExp('\\[Exit\\] code='+expectedGuestExit));assert.match(stdout,new RegExp('5720:'+(expectedGuestExit===37?'PASS':'FAIL')));
  if(expectedGuestExit===37){
    const init=rows.filter(r=>r.type==='guest-init');assert.equal(init.length,1,'actual target guest Worker');
    assert.equal(init[0].startAddr,spec.entries.target);
    const barriers=rows.filter(r=>r.type==='parked-barrier');assert.deepEqual(barriers.map(r=>r.barrier),['ready','guardReady','blocked']);
    for(const r of barriers){assert.equal(r.tid,2);assert.equal(r.worker,init[0].worker);assert.equal(r.hasInstance,false);}
    const alerts=rows.filter(r=>r.type==='alert');assert.equal(alerts.length,2);
    assert.equal(alerts[0].wait.waitHandle,barriers[0].wait.waitHandle);assert.equal(alerts[0].wait.waitStackBytes,16);
    assert.equal(alerts[1].wait.waitStackBytes,12);
    assert.deepEqual(rows.filter(r=>r.type==='wake-wait').map(r=>r.value),[1,0],
      'owning native instance interrupts only the alertable wait');
    assert.equal(rows.filter(r=>r.type==='public'&&r.text==='5720:callback').length,2);
  }
  return {label,control,terminal,joins,alerts:rows.filter(r=>r.type==='alert')};
}
async function run(dir){assert(Number(process.versions.node.split('.')[0])>=24,'Node24');fs.mkdirSync(dir,{recursive:true});
  const results=[];for(const serial of [true,false])results.push(await stage(dir,serial?'serial':'parallel',serial));
  for(const c of ['omitted','duplicate','wrongtid','wrongreturn','prematuresignal','consumption','continuation'])results.push(await stage(dir,'control-'+c,false,c));
  fs.writeFileSync(path.join(dir,'runtime.json'),JSON.stringify(results,null,2));return results;}
module.exports={stage,run};
if(require.main===module){
  const supplied=process.env.ALERT5720_EVIDENCE,dir=path.resolve(supplied||fs.mkdtempSync(path.join(os.tmpdir(),'wine-apc5720-')));
  run(dir).then(()=>console.log('PASS native alertable event-wait interruption')).catch(e=>{console.error(e);process.exitCode=1;})
    .finally(()=>{if(!supplied)fs.rmSync(dir,{recursive:true,force:true});});
}
