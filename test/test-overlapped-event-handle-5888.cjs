'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const crypto=require('node:crypto'),{spawn}=require('node:child_process');
const {fixture}=require('./helpers/overlapped-event-handle-5888.cjs');
const root=path.resolve(__dirname,'..'),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
async function stage(dir,label,serial,control='',expectedGuestExit=control?254:37, expectedFailure=null) {
  assert(Number(process.versions.node.split('.')[0])>=24,'Node24');
  const out=path.join(dir,label),workers=path.join(out,'workers');fs.mkdirSync(workers,{recursive:true});
  const spec=fixture(control),exe=path.join(out,'fixture.exe');fs.writeFileSync(exe,spec.bytes);
  fs.writeFileSync(path.join(out,'fixture.json'),JSON.stringify({...spec,bytes:undefined},null,2));
  const available=Number(fs.readFileSync('/proc/meminfo','utf8').match(/^MemAvailable:\s+(\d+)/m)[1])*1024,disk=fs.statfsSync('/home');
  assert(available>=2500*1024*1024&&disk.bavail*disk.bsize>1560000000,'resource floor');
  const wasm=path.resolve(process.env.EVENT5888_WASM||'build/wine-assembly.wasm');
  const files=['test/run.js','lib/thread-manager.js','lib/guest-thread-host.js','lib/guest-worker.js','lib/worker-imports.js',
    'lib/host-imports.js','lib/filesystem.js','lib/process-boot.js','lib/region-map.generated.js','src/09a0-handlers-base.wat','lib/guest-rpc.js','lib/dll-loader.js','lib/snapshot/run-wiring.js','lib/snapshot/shared-heap-part.js',
    'tools/native-supervise.cjs','src/09a7d-handlers-shell-file.wat','test/helpers/mini-pe.js',
    'test/helpers/cli-worker-observer.cjs','test/helpers/overlapped-event-handle-5888.cjs','test/test-overlapped-event-handle-5888.cjs'];
  const pins=()=>Object.fromEntries(files.map(f=>[f,sha(fs.readFileSync(path.join(root,f)))])),before=pins();
  const args=['test/run.js','--exe='+exe,'--wasm='+wasm,'--no-build','--threads',...(serial?['--threads-serial']:[]),
    '--dump=0x'+spec.fields.peer.toString(16)+':'+Object.keys(spec.fields).length*4,...(process.env.EVENT5888_TRACE?['--trace-api=ReadFile,GetOverlappedResult,CancelIo,GetLastError,GetTickCount,WaitForSingleObject,GetExitCodeThread,CloseHandle']:['--quiet-api']),'--quiet-blocks','--no-renderer','--no-audio','--batch-size=1000','--max-seconds=20',
    '--max-batches=20000','--clock=batch','--tick-ms-per-batch=1','--stuck-after=0','--entropy-seed=5888'];
  fs.writeFileSync(path.join(out,'consumption.json'),JSON.stringify({node:process.version,nodePath:process.execPath,args,
    module:sha(fs.readFileSync(wasm)),fixture:sha(spec.bytes),sources:before},null,2));
  let terminal,stdout='',stderr='',admitted=false;const attempts=[];
  for(const [a,b] of [[1,2],[1,3],[2,3]]) {
    const now=Date.now()/1000;
    const child=spawn('flock',['-n','-E','75',`/tmp/wine-emu-slot-${a}.lock`,'flock','-n','-E','75',`/tmp/wine-emu-slot-${b}.lock`,
      process.execPath,'tools/native-supervise.cjs',path.join(out,'native'),String(now+35),String(now+45),
      '--grace=2','--disk-path=/home','--disk-min-free=1560000000','--',process.execPath,...args],{
      cwd:root,env:{...process.env,PATH:path.dirname(process.execPath)+':'+process.env.PATH,CLI_WORKER_RECEIPTS:workers,
      NODE_OPTIONS:[process.env.NODE_OPTIONS,'--require='+path.join(__dirname,'helpers/cli-worker-observer.cjs')].filter(Boolean).join(' ')},stdio:['ignore','pipe','pipe']});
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
  assert.match(stdout,new RegExp('\\[Exit\\] code='+expectedGuestExit));
  const dump=stdout.slice(stdout.indexOf('Hexdump 0x'));
  const bytes=Buffer.from([...dump.matchAll(/^  0x[0-9a-f]+  ((?:[0-9a-f]{2} ?)+)/gm)]
    .flatMap(m=>m[1].trim().split(/\s+/).map(h=>parseInt(h,16))));
  assert.equal(bytes.length,Object.keys(spec.fields).length*4,'complete bounded public state dump');
  const fields=Object.fromEntries(Object.keys(spec.fields).map((k,i)=>[k,bytes.readUInt32LE(i*4)]));
  const expected=expectedFailure ?? (control?spec.assertions.find(a=>a.label===({'lost-signal':'exact event target0true','wrong-neighbor':'untouched peer target0true','reused-closed-alias':'closed alias cannot signal'})[control]).id:0);
  fs.writeFileSync(path.join(out,'public-state.json'),JSON.stringify({fields,firstFailure:spec.assertions.find(a=>a.id===fields.failure)||null},null,2));
  assert.equal(fields.failure,expected,'expected public first failing assertion');
  assert.equal(fields.freed,1,'private buffer freed');
  if(!expected){assert.equal(fields.mainDone,1);assert.equal(fields.actorDone,1);assert.equal(fields.closed,4);assert.equal(joins.filter(w=>w.label==='guest-worker').length,1);}
  return {label,control,terminal,joins,fields,firstFailure:expected};
}
async function run(dir){fs.mkdirSync(dir,{recursive:true});const results=[];
  for(const serial of [true,false])results.push(await stage(dir,serial?'serial':'parallel',serial));
  for(const c of ['wrong-neighbor','lost-signal','reused-closed-alias'])results.push(await stage(dir,'control-'+c,true,c));
  fs.writeFileSync(path.join(dir,'runtime.json'),JSON.stringify(results,null,2));return results;}
module.exports={stage,run};
if(require.main===module){const supplied=process.env.EVENT5888_EVIDENCE,dir=path.resolve(supplied||fs.mkdtempSync(path.join(os.tmpdir(),'wine-event5888-')));
  (process.argv.includes('--focused')?focused():run(dir)).then(()=>console.log('PASS public OVERLAPPED event references')).catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{if(!supplied)fs.rmSync(dir,{recursive:true,force:true});});}

async function focused() {
  const {ThreadManager}=require('../lib/thread-manager'),{createSnapshotRegistry}=require('../lib/snapshot/registry');
  const make=()=>{const memory=new WebAssembly.Memory({initial:1,maximum:1,shared:true});const tm=new ThreadManager({},memory,{exports:{get_sync_table:()=>0}},()=>({host:{}}));tm._log=()=>{};return tm;};
  const full=make(),handles=Array.from({length:4096},()=>full.createEvent(true,false));
  assert.equal(new Set(handles).size,4096);assert(handles.every(h=>h&&!(h&3)));assert.equal(full.createEvent(true,false),0);
  assert.equal(full._allocateThreadHandle(),0xE1000,'full sync table does not consume thread namespace');
  for(const h of handles){assert.equal(full.setEvent(h),1);assert.equal(full.waitSingle(h,0),0);assert(full.closeSyncHandle(h));assert.equal(full.handleInformation(22,h,0),1);}
  const tm=make(),event=tm.createEvent(true,false,'Codec5888'),alias=tm.openEvent('Codec5888');assert.notEqual(event,alias);
  assert(tm.closeSyncHandle(event));const replacement=tm.createEvent(true,false);assert.notEqual(replacement,event);
  tm.handleInformation(21,alias,12|3);assert.equal(tm.setEvent(event),0);assert.equal(tm.waitSingle(replacement,0),258);
  const register=t=>{const reg=createSnapshotRegistry();t.registerSnapshot({register(){},state(id,obj,opts){if(id==='threads')reg.state(id,obj,opts);}});return reg;};
  const reg=register(tm),saved=reg.save(),words=Int32Array.from(tm.syncView),before=reg.digests();
  const next=make(),fresh=register(next);next.syncView.set(words);await fresh.restore(saved);assert.deepEqual(fresh.digests(),before);
  assert.equal(next.handleInformation(20,alias,0),3);assert.equal(next.setEvent(event),0);assert.equal(next.setEvent(alias),1);assert.equal(next.waitSingle(alias,0),0);assert.equal(next.waitSingle(replacement,0),258);
  const reopened=next.openEvent('Codec5888');assert(reopened&&reopened!==alias&&!(reopened&3));assert(next.closeSyncHandle(alias));assert(!next.closeSyncHandle(alias));assert.equal(next.setEvent(alias),0);assert.equal(next.waitSingle(reopened,0),0);
  const old=saved.map(c=>({...c,version:1})),stable=fresh.digests();assert.throws(()=>fresh.admit(old),/threads version 1 != 2/);assert.deepEqual(fresh.digests(),stable,'legacy schema rejected before restore');
  next._nextSyncHandle=0x0F000000;assert.throws(()=>next.openEvent('Codec5888'),/namespace exhausted/);assert.equal(next.setEvent(reopened),1,'exhaustion leaves live reference usable');
  console.log('PASS 4096 slots/thread collision, exact aliases/flags/retirement, snapshot generation/counter/maps, early legacy schema refusal, finite namespace');
}
module.exports.focused=focused;
