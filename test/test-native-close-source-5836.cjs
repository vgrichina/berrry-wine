'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const crypto=require('node:crypto'),{spawn}=require('node:child_process');
const {fixture,controls}=require('./helpers/native-close-source-5836.cjs');
const root=path.resolve(__dirname,'..'),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
async function stage(dir,label,serial,control='',expectedGuestExit=control?254:37) {
  const out=path.join(dir,label),workers=path.join(out,'workers');fs.mkdirSync(workers,{recursive:true});
  const spec=fixture(control),exe=path.join(out,'fixture.exe');fs.writeFileSync(exe,spec.bytes);
  fs.writeFileSync(path.join(out,'fixture.json'),JSON.stringify({...spec,bytes:undefined},null,2));
  const available=Number(fs.readFileSync('/proc/meminfo','utf8').match(/^MemAvailable:\s+(\d+)/m)[1])*1024,disk=fs.statfsSync('/home');
  assert(available>=2500*1024*1024&&disk.bavail*disk.bsize>1560000000,'resource floor');
  const wasm=path.resolve(process.env.CLOSE5836_WASM||'build/wine-assembly.wasm');
  const files=['test/run.js','lib/thread-manager.js','lib/guest-thread-host.js','lib/guest-worker.js','lib/worker-imports.js',
    'lib/host-imports.js','lib/filesystem.js','lib/guest-rpc.js','lib/dll-loader.js','lib/snapshot/run-wiring.js','lib/snapshot/shared-heap-part.js',
    'tools/native-supervise.cjs','src/09a0b-handlers-base-late.wat','src/09a7d-handlers-shell-file.wat','lib/process-boot.js','test/helpers/mini-pe.js',
    'test/helpers/cli-worker-observer.cjs','test/helpers/native-close-source-5836.cjs','test/test-native-close-source-5836.cjs'];
  const pins=()=>Object.fromEntries(files.map(f=>[f,sha(fs.readFileSync(path.join(root,f)))])),before=pins();
  const args=['test/run.js','--exe='+exe,'--wasm='+wasm,'--no-build','--threads',...(serial?['--threads-serial']:[]),
    '--dump=0x'+spec.fields.thread.toString(16)+':'+Object.keys(spec.fields).length*4,...(process.env.CLOSE5836_TRACE?['--trace-api=WaitForSingleObject,WaitForSingleObjectEx,GetExitCodeThread,CloseHandle']:['--quiet-api']),'--quiet-blocks','--no-renderer','--no-audio','--batch-size=1000','--max-seconds=20',
    '--max-batches=4000','--clock=batch','--tick-ms-per-batch=1','--stuck-after=0','--entropy-seed=5836'];
  fs.writeFileSync(path.join(out,'consumption.json'),JSON.stringify({node:process.version,nodePath:process.execPath,args,
    module:sha(fs.readFileSync(wasm)),fixture:sha(spec.bytes),sources:before},null,2));
  let terminal,stdout='',stderr='',admitted=false;const attempts=[];
  for(const [a,b] of [[1,2],[1,3],[2,3]]) {
    const now=Date.now()/1000;
    const child=spawn('flock',['-n','-E','75',`/tmp/wine-emu-slot-${a}.lock`,'flock','-n','-E','75',`/tmp/wine-emu-slot-${b}.lock`,
      process.execPath,'tools/native-supervise.cjs',path.join(out,'native'),String(now+35),String(now+45),
      '--grace=2','--disk-path=/home','--disk-min-free=1560000000','--',process.execPath,...args],{
      cwd:root,env:{...process.env,PATH:path.dirname(process.execPath)+':'+process.env.PATH,CLI_WORKER_RECEIPTS:workers,CLOSE5836_OBSERVE:'1',CLOSE5836_SPEC:path.join(out,'fixture.json'),
      NODE_OPTIONS:'--require='+path.join(__dirname,'helpers/cli-worker-observer.cjs')+' --require='+path.join(__dirname,'helpers/native-close-source-5836.cjs')},stdio:['ignore','pipe','pipe']});
    let start=null;try{const stat=fs.readFileSync('/proc/'+child.pid+'/stat','utf8');start=stat.slice(stat.lastIndexOf(')')+2).split(' ')[19];}catch{}
    child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);
    terminal=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',(code,signal)=>resolve({pid:child.pid,code,signal,stdoutEOF:child.stdout.readableEnded,stderrEOF:child.stderr.readableEnded}));});
    terminal.start=start;
    attempts.push({slots:[a,b],...terminal});if(terminal.code!==75){admitted=true;break;}
  }
  fs.writeFileSync(path.join(out,'stdout.log'),stdout);fs.writeFileSync(path.join(out,'stderr.log'),stderr);
  fs.writeFileSync(path.join(out,'terminal.json'),JSON.stringify({terminal,admitted,attempts},null,2));
  if(!admitted){const error=new Error('WAIT 75: no runtime admitted');error.exitCode=75;throw error;}
  assert(terminal.stdoutEOF&&terminal.stderrEOF,'pipe EOF');
  const receipt=JSON.parse(fs.readFileSync(path.join(out,'native/receipt.json')));assert.equal(receipt.leaked,false);
  assert(terminal.start,'outer PID/start observed');
  const statFile='/proc/'+terminal.pid+'/stat';
  if(fs.existsSync(statFile)){const stat=fs.readFileSync(statFile,'utf8');assert.notEqual(stat.slice(stat.lastIndexOf(')')+2).split(' ')[19],terminal.start,'outer identity retired');}
  const rows=fs.readdirSync(workers).flatMap(f=>fs.readFileSync(path.join(workers,f),'utf8').trim().split('\n').filter(Boolean).map(JSON.parse));
  fs.writeFileSync(path.join(out,'events.json'),JSON.stringify(rows,null,2));
  const joins=rows.filter(r=>r.type==='parent-exit').flatMap(r=>r.rows);assert(joins.length);
  for(const w of joins){assert.notEqual(w.exit,null,w.label);assert(w.joins.length,w.label);}
  const consumed=rows.filter(r=>r.type==='source-before-evaluation');assert(consumed.length);
  for(const r of consumed)assert.equal(sha(fs.readFileSync(r.file)),r.sha256,'consumed source stable: '+r.file);
  fs.writeFileSync(path.join(out,'source-after.json'),JSON.stringify(pins(),null,2));assert.deepEqual(pins(),before,'consumed sources stable');
  assert.equal(terminal.code,0,stdout+stderr);assert.doesNotMatch(stdout+stderr,/CRASH|\[max-seconds\]/);
  assert.match(stdout,new RegExp('\\[Exit\\] code='+expectedGuestExit));assert.match(stdout,new RegExp('5836:'+(expectedGuestExit===37?'PASS':'FAIL')));
  const failures=[...stdout.matchAll(/5836:assert(\d+)/g)].map(m=>Number(m[1]));
  assert.deepEqual(failures,control?[spec.expectedFailureId]:[],'only the intended first public assertion fails');
  if(expectedGuestExit===37){
    const init=rows.filter(r=>r.type==='guest-init');
    assert.equal(init[0].startAddr,spec.entries.target);
    assert.equal(init.length,1,'one actual secondary native instance');
    assert.deepEqual(init.map(r=>r.startAddr),Object.values(spec.entries));
    assert.equal(new Set(init.map(r=>r.worker)).size,1);
    const copies=rows.filter(r=>r.type==='duplicateKernelReference'&&r.value>0);
    assert.equal(copies.length,2,'independent A-to-C and successful A-to-B transfer reach the manager');
    // Manager tid is the zero-based guest index (1); public Win32 TID 2 is
    // checked by the PE itself. Every successful reference names that index.
    assert(copies.every(r=>r.tid===1),'real copies name the original native thread');
    assert.equal(copies.filter(r=>r.args[2]===3&&r.args[1]===1).length,1,'one inheritable CLOSE_SOURCE transfer');
    assert(rows.filter(r=>r.type==='queryExitCodeThread'&&r.value.status===1).every(r=>r.tid===1));
    assert(rows.some(r=>r.type==='queryExitCodeThread'&&r.value.status===1&&r.value.code===12),'alias retains completion');
    assert.equal(copies.filter(r=>r.args[2]===3&&!r.sourceStillValid).length,1,'transfer invalidates A');
    // Physical retirement is observed separately through actual Worker exits
    // and terminate joins; public completion queries precede owned cleanup.
  }
  return {label,control,terminal,joins,calls:rows.filter(r=>['duplicateKernelReference','queryExitCodeThread'].includes(r.type))};
}
async function run(dir){assert(Number(process.versions.node.split('.')[0])>=24,'Node24');fs.mkdirSync(dir,{recursive:true});
  const results=[];for(const serial of [true,false])results.push(await stage(dir,serial?'serial':'parallel',serial));
  for(const c of controls)results.push(await stage(dir,'control-'+c,false,c));
  fs.writeFileSync(path.join(dir,'runtime.json'),JSON.stringify(results,null,2));return results;}
module.exports={stage,run};
async function checkedLoad(wasm){
  const {bootRenderHarness}=require('./render-helper'),{checkLoadPeEntry}=require('../lib/process-boot');
  const module=await WebAssembly.compile(fs.readFileSync(wasm));
  const {exports:e,memory}=await bootRenderHarness({fonts:'none',prebuiltModule:module});
  for(const control of ['',...controls]){
    const image=fixture(control).bytes;new Uint8Array(memory.buffer).set(image,e.get_staging());
    const entry=checkLoadPeEntry(e.load_pe(image.length));assert(entry);console.log('PASS checked load',control||'positive',entry);
  }
}
module.exports.checkedLoad=checkedLoad;
if(require.main===module&&process.argv.includes('--load-only')){
  checkedLoad(process.env.CLOSE5836_WASM||'build/wine-assembly.wasm').catch(e=>{console.error(e);process.exitCode=1;});
} else if(require.main===module){
  const supplied=process.env.CLOSE5836_EVIDENCE,dir=path.resolve(supplied||fs.mkdtempSync(path.join(os.tmpdir(),'wine-close5836-')));
  run(dir).then(()=>console.log('PASS actual native successful CLOSE_SOURCE thread alias transfer')).catch(e=>{console.error(e);process.exitCode=e.exitCode||1;})
    .finally(()=>{if(!supplied)fs.rmSync(dir,{recursive:true,force:true});});
}
