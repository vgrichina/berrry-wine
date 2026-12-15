'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const crypto=require('node:crypto'),{spawn}=require('node:child_process');
const {fixture}=require('./helpers/native-self-suspend-5760.cjs');
const root=path.resolve(__dirname,'..'),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function contracts(){
  const {ThreadManager}=require('../lib/thread-manager');
  const memory=new WebAssembly.Memory({initial:1,maximum:1,shared:true});
  const tm=new ThreadManager({},memory,{exports:{get_sync_table:()=>0}},()=>({host:{}}),{});tm._log=()=>{};
  const handle=tm.createThread(0x401000,0,0,4),alias=tm.duplicateCurrentThread(2);
  assert(handle&&alias&&handle!==alias);assert.equal(tm.resumeThread(handle),1,'CREATE_SUSPENDED startup');
  assert.equal(tm.resumeThread(alias),0,'active resume does not underflow');
  for(let n=0;n<127;n++)assert.equal(tm.suspendThread(n%2?alias:handle),n,'shared nested count');
  assert.equal(tm.suspendThread(alias),0xffffffff,'maximum count refuses increment');
  for(let n=127;n>0;n--)assert.equal(tm.resumeThread(n%2?alias:handle),n,'maximum refusal preserved count');
  assert.equal(tm.resumeThread(handle),0);assert.equal(tm.suspendThread(0xdeadbeef),0xffffffff);
  assert.equal(tm.resumeThread(0xdeadbeef),0xffffffff);
  const main=tm.duplicateCurrentThread(1);assert.equal(tm.suspendThread(main),0);
  assert(tm.isMainThreadSuspended());assert.equal(tm.resumeThread(main),1);assert(!tm.isMainThreadSuspended());
  console.log('PASS manager suspend maximum/error/alias/startup/main count contracts');
}
async function stage(dir,label,serial,control='',expectedGuestExit=control?254:37) {
  const out=path.join(dir,label),workers=path.join(out,'workers');fs.mkdirSync(workers,{recursive:true});
  const spec=fixture(control),exe=path.join(out,'fixture.exe');fs.writeFileSync(exe,spec.bytes);
  fs.writeFileSync(path.join(out,'fixture.json'),JSON.stringify({...spec,bytes:undefined},null,2));
  const available=Number(fs.readFileSync('/proc/meminfo','utf8').match(/^MemAvailable:\s+(\d+)/m)[1])*1024,disk=fs.statfsSync('/home');
  assert(available>=2500*1024*1024&&disk.bavail*disk.bsize>1560000000,'resource floor');
  const wasm=path.resolve(process.env.SELF5760_WASM||'build/wine-assembly.wasm');
  const files=['test/run.js','lib/thread-manager.js','lib/guest-thread-host.js','lib/guest-worker.js','lib/worker-imports.js',
    'lib/host-imports.js','lib/guest-rpc.js','lib/dll-loader.js','lib/snapshot/run-wiring.js','lib/snapshot/shared-heap-part.js',
    'tools/native-supervise.cjs','src/09a0b-handlers-base-late.wat','src/09a7d-handlers-shell-file.wat','lib/process-boot.js','test/helpers/mini-pe.js',
    'test/helpers/cli-worker-observer.cjs','test/helpers/native-self-suspend-5760.cjs','test/test-native-self-suspend-5760.cjs'];
  const pins=()=>Object.fromEntries(files.map(f=>[f,sha(fs.readFileSync(path.join(root,f)))])),before=pins();
  const args=['test/run.js','--exe='+exe,'--wasm='+wasm,'--no-build','--threads',...(serial?['--threads-serial']:[]),
    '--dump=0x'+spec.fields.thread.toString(16)+':'+Object.keys(spec.fields).length*4,...(process.env.SELF5760_TRACE?['--trace-api=WaitForSingleObject,WaitForSingleObjectEx,GetExitCodeThread,CloseHandle']:['--quiet-api']),'--quiet-blocks','--no-renderer','--no-audio','--batch-size=1000','--max-seconds=20',
    '--max-batches=4000','--clock=batch','--tick-ms-per-batch=1','--stuck-after=0','--entropy-seed=5760'];
  fs.writeFileSync(path.join(out,'consumption.json'),JSON.stringify({node:process.version,nodePath:process.execPath,args,
    module:sha(fs.readFileSync(wasm)),fixture:sha(spec.bytes),sources:before},null,2));
  let terminal,stdout='',stderr='',admitted=false;const attempts=[];
  for(const [a,b] of [[1,2],[1,3],[2,3]]) {
    const now=Date.now()/1000;
    const child=spawn('flock',['-n','-E','75',`/tmp/wine-emu-slot-${a}.lock`,'flock','-n','-E','75',`/tmp/wine-emu-slot-${b}.lock`,
      process.execPath,'tools/native-supervise.cjs',path.join(out,'native'),String(now+35),String(now+45),
      '--grace=2','--disk-path=/home','--disk-min-free=1560000000','--',process.execPath,...args],{
      cwd:root,env:{...process.env,PATH:path.dirname(process.execPath)+':'+process.env.PATH,CLI_WORKER_RECEIPTS:workers,SELF5760_OBSERVE:'1',SELF5760_SPEC:path.join(out,'fixture.json'),
      NODE_OPTIONS:'--require='+path.join(__dirname,'helpers/cli-worker-observer.cjs')+' --require='+path.join(__dirname,'helpers/native-self-suspend-5760.cjs')},stdio:['ignore','pipe','pipe']});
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
  const consumed=rows.filter(r=>r.type==='source-before-evaluation');assert(consumed.length);
  for(const r of consumed)assert.equal(sha(fs.readFileSync(r.file)),r.sha256,'consumed source stable: '+r.file);
  fs.writeFileSync(path.join(out,'source-after.json'),JSON.stringify(pins(),null,2));assert.deepEqual(pins(),before,'consumed sources stable');
  assert.equal(terminal.code,0,stdout+stderr);assert.doesNotMatch(stdout+stderr,/CRASH|\[max-seconds\]/);
  assert.match(stdout,new RegExp('\\[Exit\\] code='+expectedGuestExit));assert.match(stdout,new RegExp('5760:'+(expectedGuestExit===37?'PASS':'FAIL')));
  if(expectedGuestExit===37){
    const init=rows.filter(r=>r.type==='guest-init');assert.equal(init.length,1,'actual target guest Worker');
    assert.equal(init[0].startAddr,spec.entries.target);
    const barriers=rows.filter(r=>r.type==='parked-barrier');assert.deepEqual(barriers.map(r=>r.barrier),['ready','held']);
    const [ready,held]=barriers;
    for(const r of barriers){assert.equal(r.tid,2);assert.equal(r.worker,init[0].worker);assert.equal(r.hasInstance,false);
      assert.equal(r.inFlight,false);assert.equal(r.slicePromise,false);assert.equal(r.freeRunPending,false);
      assert.equal(r.count,1);assert.equal(r.yield,11);assert.equal(r.phase,1);assert.equal(r.once,0);}
    assert(held.turn>ready.turn,'a subsequent scheduler turn proves count-one hold');
    assert.equal(held.eip,ready.eip,'same saved guest PC');assert.equal(held.slices,ready.slices,'no native slice while count one');
    assert.deepEqual(barriers.map(r=>r.step),[1,2],'main guest progresses while target is held');
    const suspends=rows.filter(r=>r.type==='suspend'),resumes=rows.filter(r=>r.type==='resume');
    assert.deepEqual(suspends.map(r=>r.value),[0x80000000,1]);assert.deepEqual(suspends.map(r=>r.count),[1,2]);
    assert.deepEqual(resumes.map(r=>r.value),[2,1]);assert.deepEqual(resumes.map(r=>r.count),[1,0]);
    assert(suspends.every(r=>r.tid===2&&r.worker===init[0].worker));
    assert(resumes.every(r=>r.tid===2&&r.worker===init[0].worker));
    assert.equal(suspends[1].handle,resumes[1].handle,'alias identity');
    assert.notEqual(suspends[1].handle,resumes[0].handle,'distinct typed aliases');
    assert.equal(rows.filter(r=>r.type==='public'&&r.text==='5760:after').length,1);
    const after=rows.find(r=>r.type==='public'&&r.text==='5760:after');
    assert(BigInt(after.at)>BigInt(resumes[1].at),'after-call executes only after final count-zero resume');

  }
  return {label,control,terminal,joins,barriers:rows.filter(r=>r.type==='parked-barrier')};
}
async function run(dir){assert(Number(process.versions.node.split('.')[0])>=24,'Node24');contracts();fs.mkdirSync(dir,{recursive:true});
  const results=[];for(const serial of [true,false])results.push(await stage(dir,serial?'serial':'parallel',serial));
  for(const c of ['omitted','wrongprevious','earlyaftercall','duplicatephase','wrongtargettid','corruptsentinel'])results.push(await stage(dir,'control-'+c,false,c));
  fs.writeFileSync(path.join(dir,'runtime.json'),JSON.stringify(results,null,2));return results;}
module.exports={stage,run,contracts};
async function checkedLoad(wasm){
  const {bootRenderHarness}=require('./render-helper'),{checkLoadPeEntry}=require('../lib/process-boot');
  const module=await WebAssembly.compile(fs.readFileSync(wasm));
  const {exports:e,memory}=await bootRenderHarness({fonts:'none',prebuiltModule:module});
  for(const control of ['', 'omitted','wrongprevious','earlyaftercall','duplicatephase','wrongtargettid','corruptsentinel']){
    const image=fixture(control).bytes;new Uint8Array(memory.buffer).set(image,e.get_staging());
    const entry=checkLoadPeEntry(e.load_pe(image.length));assert(entry);console.log('PASS checked load',control||'positive',entry);
  }
}
module.exports.checkedLoad=checkedLoad;
if(require.main===module&&process.argv.includes('--load-only')){
  checkedLoad(process.env.SELF5760_WASM||'build/wine-assembly.wasm').catch(e=>{console.error(e);process.exitCode=1;});
} else if(require.main===module){
  const supplied=process.env.SELF5760_EVIDENCE,dir=path.resolve(supplied||fs.mkdtempSync(path.join(os.tmpdir(),'wine-self5760-')));
  run(dir).then(()=>console.log('PASS actual native secondary self-suspend/public nested alias counts')).catch(e=>{console.error(e);process.exitCode=1;})
    .finally(()=>{if(!supplied)fs.rmSync(dir,{recursive:true,force:true});});
}
