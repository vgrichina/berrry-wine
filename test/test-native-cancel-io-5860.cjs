'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const crypto=require('node:crypto'),{spawn}=require('node:child_process');
const {fixture}=require('./helpers/native-cancel-io-5860.cjs');
const root=path.resolve(__dirname,'..'),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
async function stage(dir,label,serial,control='',expectedGuestExit=control?254:37) {
  assert(Number(process.versions.node.split('.')[0])>=24,'Node24');
  const out=path.join(dir,label),workers=path.join(out,'workers');fs.mkdirSync(workers,{recursive:true});
  const spec=fixture(control),exe=path.join(out,'fixture.exe');fs.writeFileSync(exe,spec.bytes);
  fs.writeFileSync(path.join(out,'fixture.json'),JSON.stringify({...spec,bytes:undefined},null,2));
  const available=Number(fs.readFileSync('/proc/meminfo','utf8').match(/^MemAvailable:\s+(\d+)/m)[1])*1024,disk=fs.statfsSync('/home');
  assert(available>=2500*1024*1024&&disk.bavail*disk.bsize>1560000000,'resource floor');
  const wasm=path.resolve(process.env.CANCEL5860_WASM||'build/wine-assembly.wasm');
  const files=['test/run.js','lib/thread-manager.js','lib/guest-thread-host.js','lib/guest-worker.js','lib/worker-imports.js',
    'lib/host-imports.js','lib/filesystem.js','lib/process-boot.js','lib/region-map.generated.js','src/09a0-handlers-base.wat','lib/guest-rpc.js','lib/dll-loader.js','lib/snapshot/run-wiring.js','lib/snapshot/shared-heap-part.js',
    'tools/native-supervise.cjs','src/09a7d-handlers-shell-file.wat','test/helpers/mini-pe.js',
    'test/helpers/cli-worker-observer.cjs','test/helpers/native-cancel-io-5860.cjs','test/test-native-cancel-io-5860.cjs'];
  const pins=()=>Object.fromEntries(files.map(f=>[f,sha(fs.readFileSync(path.join(root,f)))])),before=pins();
  const args=['test/run.js','--exe='+exe,'--wasm='+wasm,'--no-build','--threads',...(serial?['--threads-serial']:[]),
    '--dump=0x'+spec.fields.file.toString(16)+':'+Object.keys(spec.fields).length*4,...(process.env.CANCEL5860_TRACE?['--trace-api=ReadFile,GetOverlappedResult,CancelIo,GetLastError,GetTickCount,WaitForSingleObject,GetExitCodeThread,CloseHandle']:['--quiet-api']),'--quiet-blocks','--no-renderer','--no-audio','--batch-size=1000','--max-seconds=20',
    '--max-batches=20000','--clock=batch','--tick-ms-per-batch=1','--stuck-after=0','--entropy-seed=5860'];
  fs.writeFileSync(path.join(out,'consumption.json'),JSON.stringify({node:process.version,nodePath:process.execPath,args,
    module:sha(fs.readFileSync(wasm)),fixture:sha(spec.bytes),sources:before},null,2));
  let terminal,stdout='',stderr='',admitted=false;const attempts=[];
  for(const [a,b] of [[1,2],[1,3],[2,3]]) {
    const now=Date.now()/1000;
    const child=spawn('flock',['-n','-E','75',`/tmp/wine-emu-slot-${a}.lock`,'flock','-n','-E','75',`/tmp/wine-emu-slot-${b}.lock`,
      process.execPath,'tools/native-supervise.cjs',path.join(out,'native'),String(now+35),String(now+45),
      '--grace=2','--disk-path=/home','--disk-min-free=1560000000','--',process.execPath,...args],{
      cwd:root,env:{...process.env,PATH:path.dirname(process.execPath)+':'+process.env.PATH,CLI_WORKER_RECEIPTS:workers,CANCEL5860_OBSERVE:'1',CANCEL5860_SPEC:path.join(out,'fixture.json'),
      NODE_OPTIONS:'--require='+path.join(__dirname,'helpers/cli-worker-observer.cjs')+' --require='+path.join(__dirname,'helpers/native-cancel-io-5860.cjs')},stdio:['ignore','pipe','pipe']});
    child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);
    terminal=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',(code,signal)=>resolve({pid:child.pid,code,signal,stdoutEOF:child.stdout.readableEnded,stderrEOF:child.stderr.readableEnded}));});
    attempts.push({slots:[a,b],...terminal});if(terminal.code!==75){admitted=true;break;}
  }
  fs.writeFileSync(path.join(out,'stdout.log'),stdout);fs.writeFileSync(path.join(out,'stderr.log'),stderr);
  fs.writeFileSync(path.join(out,'terminal.json'),JSON.stringify({terminal,admitted,attempts},null,2));
  assert(admitted,'WAIT 75: no runtime admitted');assert(terminal.stdoutEOF&&terminal.stderrEOF,'pipe EOF');
  const receipt=JSON.parse(fs.readFileSync(path.join(out,'native/receipt.json')));assert.equal(receipt.leaked,false);assert.equal(receipt.exit,0);assert.equal(receipt.signal,null);
  const identity=receipt.targetScope;
  try {const stat=fs.readFileSync('/proc/'+identity.rootPid+'/stat','utf8');
    const token=stat.slice(stat.lastIndexOf(')')+2).split(/\s+/)[19];assert.notEqual(token,identity.rootStartToken,'native PID/start retired');
  }catch(e){if(e.code!=='ENOENT')throw e;}
  const rows=fs.readdirSync(workers).flatMap(f=>fs.readFileSync(path.join(workers,f),'utf8').trim().split('\n').filter(Boolean).map(JSON.parse));
  fs.writeFileSync(path.join(out,'events.json'),JSON.stringify(rows,null,2));
  const joins=rows.filter(r=>r.type==='parent-exit').flatMap(r=>r.rows);assert(joins.length);
  for(const w of joins){assert.notEqual(w.exit,null,w.label);assert(w.joins.length,w.label);}
  fs.writeFileSync(path.join(out,'source-after.json'),JSON.stringify(pins(),null,2));assert.deepEqual(pins(),before,'consumed sources stable');
  assert.equal(terminal.code,0,stdout+stderr);assert.doesNotMatch(stdout+stderr,/CRASH|\[max-seconds\]/);
  assert.match(stdout,new RegExp('\\[Exit\\] code='+expectedGuestExit));assert.match(stdout,new RegExp('5860:'+(expectedGuestExit===37?'PASS':'FAIL')));
  const init=rows.filter(r=>r.type==='guest-init');assert.equal(init.length,1,'one actual native actor');
  assert.equal(init[0].startAddr,spec.entries.actor);
  for(const text of ['5860:bothPending','5860:isolated'])
    assert.equal(rows.find(r=>r.type==='public'&&r.text===text)?.observer,init[0].worker,'public predicate ran inside actual actor Worker');
  assert.equal(joins.filter(w=>w.label==='guest-worker').length,1);
  assert.equal(rows.filter(r=>r.type==='public'&&r.text==='5860:bothPending').length,1);
  assert.equal(rows.filter(r=>r.type==='public'&&r.text==='5860:isolated').length,1);
  const dump=stdout.slice(stdout.indexOf('Hexdump 0x'));
  const bytes=Buffer.from([...dump.matchAll(/^  0x[0-9a-f]+  ((?:[0-9a-f]{2} ?)+)/gm)]
    .flatMap(m=>m[1].trim().split(/\s+/).map(h=>parseInt(h,16))));
  assert.equal(bytes.length,Object.keys(spec.fields).length*4,'complete bounded public state dump');
  const fields=Object.fromEntries(Object.keys(spec.fields).map((k,i)=>[k,bytes.readUInt32LE(i*4)]));
  assert.equal(fields.actorFailure,0,'actor public first assertion');
  assert.equal(fields.closed,11,'typed public CloseHandle cleanup: thread, file, nine events');
  assert.equal(fields.freed,3,'all three private guest buffers freed');
  const expected=control?spec.assertions.find(a=>a.label===({'wrong-issuer':'control wrong issuer canceled','peer-lost':'control uncanceled peer lost',
    success:'result b',bytes:'control wrong cancellation bytes',payload:'control wrong payload',duplicate:'control duplicate success publication'})[control]&&a.actor==='main'&&(control!=='success'||a.expected===1)).id:0;
  assert.equal(fields.failure,expected,'expected public first failing assertion');
  fs.writeFileSync(path.join(out,'public-state.json'),JSON.stringify({fields,firstFailure:spec.assertions.find(a=>a.id===fields.failure)||null},null,2));
  return {label,control,terminal,joins,fields,firstFailure:expected};
}
async function run(dir){assert(Number(process.versions.node.split('.')[0])>=24,'Node24');fs.mkdirSync(dir,{recursive:true});
  const results=[];for(const serial of [true,false])results.push(await stage(dir,serial?'serial':'parallel',serial));
  for(const c of ['wrong-issuer','peer-lost','success','bytes','payload','duplicate'])results.push(await stage(dir,'control-'+c,false,c));
  fs.writeFileSync(path.join(dir,'runtime.json'),JSON.stringify(results,null,2));return results;}
module.exports={stage,run};
if(require.main===module){
  const supplied=process.env.CANCEL5860_EVIDENCE,dir=path.resolve(supplied||fs.mkdtempSync(path.join(os.tmpdir(),'wine-apc5860-')));
  run(dir).then(()=>console.log('PASS native CancelIo issuing-thread isolation')).catch(e=>{console.error(e);process.exitCode=1;})
    .finally(()=>{if(!supplied)fs.rmSync(dir,{recursive:true,force:true});});
}
