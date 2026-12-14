'use strict';
// Caller reserves emulator slots. Every stage has finite native custody.
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const os=require('node:os'), crypto=require('node:crypto'), {spawn}=require('node:child_process');
const fixture=require('./helpers/cli-live-snapshot-5560.cjs');
const format=require('../lib/snapshot/format'), codec=require('../lib/snapshot/codec');
const {ThreadManager}=require('../lib/thread-manager');
const {PAGE}=require('../lib/snapshot/wasm-state');
const wasmState=require('../lib/snapshot/wasm-state');
const RegionMap=require('../lib/region-map.generated');
const root=path.resolve(__dirname,'..');
const dir=process.env.EVIDENCE_DIR||fs.mkdtempSync(path.join(os.tmpdir(),'cli-snapshot5560-'));
const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const selected=process.env.SNAPSHOT_MODE||'serial';
assert(['serial','parallel'].includes(selected));
const spec=fixture(), exe=path.join(dir,'BOUNDED.EXE');
function host(chunks,id) {
  const c=chunks.find(c=>c.tag==='HOST'&&c.id===id); assert(c,id);
  const data=format.decodeHost(c.data.subarray(c.data.indexOf(0)+1));
  return codec.decode(data.json,data.blobs,{classes:{ThreadManager}});
}
function memoryOffset(data, address) {
  const n=data.readUInt32LE(0), bitmap=data.subarray(8,8+Math.ceil(n/8));
  const pg=Math.floor(address/PAGE); assert(bitmap[pg>>3]&(1<<(pg&7)));
  let count=0; for(let i=0;i<pg;i++) if(bitmap[i>>3]&(1<<(i&7))) count++;
  return 8+bitmap.length+count*PAGE+(address%PAGE);
}
function snapshotState(file,live) {
  const chunks=format.readSnapshot(file), meta=JSON.parse(chunks.find(c=>c.tag==='META').data);
  const tm=host(chunks,'threads'), named=host(chunks,'named-events');
  assert.equal(tm.threads.size,1); const t=[...tm.threads.values()][0];
  assert.equal(t.tid,1); assert.equal(t.state,live?'active':'exited');
  assert.equal(tm._slotToHandle.get(1),[...tm.threads.keys()][0]);
  assert.equal(meta.workers?.workers.length||0,live?1:0);
  assert.equal(meta.moduleSha,hash(process.env.QUERY_WASM||'build/wine-assembly.wasm'));
  assert.equal(named.events.length,1); assert.equal(named.events[0][4],1,'one saved authority ref');
  assert.equal(named.waits.length,live?1:0);
  if(live) { assert.equal(named.waits[0][0],1); assert.equal(named.waits[0][2],1000); }
  else assert.equal(t.exitCode>>>0,0xfedcba98);
  const data=chunks.find(c=>c.tag==='MEMM').data;
  const words=Array.from({length:16},(_,i)=>data.readUInt32LE(memoryOffset(data,RegionMap.g2w(spec.state+i*4,0x400000))));
  assert.equal(words[3],1); assert.equal(words[4],2); assert.equal(words[5],1);
  assert.equal(words[6],live?0:1); assert.equal(words[7],live?0:1); assert.equal(words[8],0);
  fs.writeFileSync(file+'.inspection.json',JSON.stringify({meta,thread:{tid:t.tid,slot:1,state:t.state,
    sleepUntil:t.sleepUntil,exitCode:t.exitCode},named,words},null,2));
  return chunks;
}
function inspectContext(chunks) {
  const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  const ctx={getMemory:()=>memory.buffer,onExit(){}};
  const imports=require('../lib/host-imports').createHostImports(ctx);imports.host.memory=memory;
  const bytes=fs.readFileSync(process.env.QUERY_WASM||'build/wine-assembly.wasm');
  const e=new WebAssembly.Instance(new WebAssembly.Module(wasmState.prepareModuleBytes(bytes)),imports).exports;
  ctx.exports=e;
  const record=JSON.parse(chunks.find(c=>c.tag==='WRKR').data);
  for(const [key,v] of Object.entries(record.globals)) e[key].value=v&&typeof v==='object'
    ? v.b!==undefined?BigInt(v.b):v.z?-0:NaN : v;
  wasmState.restoreMemory(memory,chunks.find(c=>c.tag==='MEMM').data);
  const meta=JSON.parse(chunks.find(c=>c.tag==='META').data), desc=meta.workers.workers[0];
  assert.equal(e.get_current_thread_id(),2);assert.equal(desc.tid,1);assert.equal(desc.slot,1);
  const context={eip:e.get_eip()>>>0,esp:e.get_esp()>>>0,tid:e.get_current_thread_id(),
    stackTop:desc.link.stackTop,startEip:desc.link.startEip};
  assert.equal(context.esp,desc.link.startEsp,'Sleep completed its stdcall stack');
  assert.equal(context.eip,spec.workerResume,'saved after prefix and Sleep');
  assert.equal(e.get_ebx()>>>0,0x5560abcd,'actual saved callee-preserved register');
  // Discover the actual EIP global through its public setter, never a copied index.
  e.set_eip(context.eip+1);
  const changed=Object.keys(record.globals).filter(k=>typeof record.globals[k]==='number'&&e[k].value!==record.globals[k]);
  assert.equal(changed.length,1);
  const main=JSON.parse(chunks.find(c=>c.tag==='GLOB').data);
  wasmState.restoreGlobals([e],wasmState.mutableGlobals(bytes),main);
  assert.equal(e.get_current_thread_id(),1);assert.equal(e.get_yield_reason(),1);
  assert.equal(e.get_wait_timeout()>>>0,1000);assert.equal(e.get_eip()>>>0,spec.mainWait);
  assert.equal(e.guest_read32(e.get_esp())>>>0,spec.mainResume,'parked API return address');
  const mainContext={tid:e.get_current_thread_id(),eip:e.get_eip()>>>0,esp:e.get_esp()>>>0,
    waitHandle:e.get_wait_handle(),timeout:e.get_wait_timeout()};
  fs.writeFileSync(path.join(dir,'live-context.json'),JSON.stringify({...context,eipGlobal:changed[0],main:mainContext},null,2));
  return {context,eipGlobal:changed[0]};
}
async function stage(label,extra,cancel=false) {
  const d=path.join(dir,label);fs.mkdirSync(d,{recursive:true}); const workers=path.join(d,'workers');fs.mkdirSync(workers);
  const available=Number(fs.readFileSync('/proc/meminfo','utf8').match(/^MemAvailable:\s+(\d+)/m)[1])*1024;
  const stat=fs.statfsSync('/home'), disk=stat.bavail*stat.bsize;
  fs.writeFileSync(path.join(d,'admission.json'),JSON.stringify({at:new Date().toISOString(),available,disk},null,2));
  assert(available>=2500*1024*1024&&disk>=1560000000,'runtime resource admission');
  const args=['test/run.js','--exe='+exe,'--no-build','--wasm='+path.resolve(process.env.QUERY_WASM||'build/wine-assembly.wasm'),
    '--threads',...(selected==='serial'?['--threads-serial']:[]),
    '--quiet-api','--quiet-blocks','--no-renderer','--no-audio','--batch-size=1000','--max-seconds=20',
    '--max-batches=1000','--clock=batch','--tick-ms-per-batch=1','--stuck-after=0',
    '--trace-api=OutputDebugStringA','--dump=0x'+spec.state.toString(16)+':64',...extra];
  const now=Date.now()/1000;
  const p=spawn(process.execPath,['tools/native-supervise.cjs',path.join(d,'native'),String(now+30),String(now+40),
    '--grace=2','--disk-path=/home','--disk-min-free=1560000000','--',process.execPath,...args],{
    cwd:root,env:{...process.env,CLI_WORKER_RECEIPTS:workers,NODE_OPTIONS:'--require='+path.join(__dirname,'helpers/cli-worker-observer.cjs')},stdio:['ignore','pipe','pipe']});
  let stdout='',stderr='',cancellation=null;p.stdout.on('data',b=>{
    stdout+=b;
    if(cancel&&!cancellation&&stdout.includes('[snapshot] loaded')) {
      const rows=fs.readdirSync(workers).flatMap(f=>fs.readFileSync(path.join(workers,f),'utf8').trim().split('\n').map(JSON.parse));
      const owner=rows.find(r=>r.type==='worker-created'&&r.label==='guest-worker');assert(owner);
      assert.equal(fs.readFileSync(`/proc/${owner.pid}/stat`,'utf8').split(') ')[1].split(' ')[19],owner.start);
      cancellation={pid:owner.pid,start:owner.start,sent:process.kill(owner.pid,'SIGTERM')};
    }
  });p.stderr.on('data',b=>stderr+=b);
  const terminal=await new Promise((resolve,reject)=>{p.once('error',reject);p.once('close',(code,signal)=>resolve({code,signal,
    stdoutEOF:p.stdout.readableEnded,stderrEOF:p.stderr.readableEnded}));});
  fs.writeFileSync(path.join(d,'stdout.log'),stdout);fs.writeFileSync(path.join(d,'stderr.log'),stderr);
  fs.writeFileSync(path.join(d,'terminal.json'),JSON.stringify({args,terminal,cancellation},null,2));
  assert.equal(terminal.code,0,stdout+stderr);assert(terminal.stdoutEOF&&terminal.stderrEOF);
  const receipt=JSON.parse(fs.readFileSync(path.join(d,'native/receipt.json')));assert.equal(receipt.leaked,false);
  for(const pid of receipt.tracked) assert.throws(()=>process.kill(pid,0),/ESRCH/);
  const observations=fs.readdirSync(workers).flatMap(f=>fs.readFileSync(path.join(workers,f),'utf8').trim().split('\n').map(JSON.parse));
  const rows=observations.filter(r=>r.type==='parent-exit').flatMap(r=>r.rows);
  assert(rows.some(r=>r.label==='named-event-authority'));assert.deepEqual(rows.filter(r=>r.exit===null||!r.joins.length),[]);
  assert.doesNotMatch(stdout+stderr,/CRASH|\[max-seconds\]/);
  const dump=stdout.split('\n').filter(l=>/^\s*0x[0-9a-f]{8}  /.test(l));
  fs.writeFileSync(path.join(d,'joins.json'),JSON.stringify(rows,null,2));
  return {stdout,stderr,dump};
}
function semantic(result) {
  assert.match(result.stdout,/\[Exit\] code=37\b/);assert.match(result.stdout,/5560:PASS/);
  assert.doesNotMatch(result.stdout,/5560:FAIL/);assert(result.dump.length,'observable memory dump');
}
(async()=>{
  assert.equal(process.versions.node.split('.')[0],'24');fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(exe,spec.bytes);
  fs.writeFileSync(path.join(dir,'pins.json'),JSON.stringify({node:process.version,mode:selected,
    files:Object.fromEntries([exe,process.env.QUERY_WASM||'build/wine-assembly.wasm','lib/region-map.generated.js',
      'test/run.js','lib/thread-manager.js',__filename,'test/helpers/cli-live-snapshot-5560.cjs'].map(f=>[f,hash(f)]))},null,2));
  const live=path.join(dir,'live.wasnap'), exited=path.join(dir,'exited.wasnap');
  const original=await stage('original',['--snapshot-save=2:'+live+',20:'+exited]);semantic(original);
  snapshotState(live,true);snapshotState(exited,false);
  const {context,eipGlobal}=inspectContext(format.readSnapshot(live));
  for(const [name,file] of [['live',live],['exited',exited]]) {
    const restored=await stage('restore-'+name,['--snapshot-load='+file]);semantic(restored);
    assert.deepEqual(restored.dump,original.dump,'all observable words match original');
    assert.doesNotMatch(restored.stdout,/5560:main-prefix/,'prefix must not replay');
    assert.equal((restored.stdout.match(/5560:PASS/g)||[]).length,1);
  }
  // A checksum-valid snapshot with an actual lost prefix must fail guest assertions.
  const lost=format.readSnapshot(live), data=lost.find(c=>c.tag==='MEMM').data;
  data.writeUInt32LE(0,memoryOffset(data,RegionMap.g2w(spec.state+20,0x400000)));
  const broken=path.join(dir,'lost-prefix.wasnap');format.writeSnapshot(broken,lost);
  const loss=await stage('control-state-loss',['--snapshot-load='+broken]);
  assert.match(loss.stdout,/\[Exit\] code=254/);assert.throws(()=>semantic(loss));
  const wrong=format.readSnapshot(live), wc=wrong.find(c=>c.tag==='WRKR');
  const ws=JSON.parse(wc.data);ws.globals[eipGlobal]=context.startEip;wc.data=Buffer.from(JSON.stringify(ws));
  const wrongContext=path.join(dir,'replayed-prefix.wasnap');format.writeSnapshot(wrongContext,wrong);
  const replayed=await stage('control-context',['--snapshot-load='+wrongContext]);
  assert.match(replayed.stdout,/\[Exit\] code=254/);assert.throws(()=>semantic(replayed));
  const stopped=await stage('control-early-stop',['--snapshot-load='+live,'--input=3:stop']);
  assert.match(stopped.stdout,/\[input\] stop at batch 3/);assert.throws(()=>semantic(stopped));
  assert.doesNotMatch(stopped.stdout,/\[Exit\]/,'Stop cannot fabricate guest completion');
  const cancelled=await stage('cancel-live',['--snapshot-load='+live],true);
  assert.match(cancelled.stdout,/\[signal\] SIGTERM requested orderly shutdown/);assert.throws(()=>semantic(cancelled));
  assert.doesNotMatch(cancelled.stdout,/\[Exit\]/,'cancellation cannot fabricate guest completion');
  console.log('PASS bounded CLI live/exited snapshot, original/fresh guest and memory, state-loss/context/Stop/cancel controls',selected);
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{if(!process.env.EVIDENCE_DIR)fs.rmSync(dir,{recursive:true,force:true});});
