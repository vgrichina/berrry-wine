'use strict';
// Bounded public normal lifecycle after actual native heap participant adoption.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawn}=require('node:child_process'),{createHash}=require('node:crypto'),zlib=require('node:zlib');
const {fixture}=require('./helpers/native-heap-reuse-5752.cjs');
const format=require('../lib/snapshot/format'),codec=require('../lib/snapshot/codec');
const root=path.resolve(__dirname,'..'),hash=b=>createHash('sha256').update(b).digest('hex');
const unpack=b=>{const p=format.decodeHost(b);return codec.decode(p.json,p.blobs);};
const host=c=>unpack(c.data.subarray(c.data.indexOf(0)+1));
const write=(f,v)=>fs.writeFileSync(f,JSON.stringify(v,null,2));
const files=['test/test-native-heap-reuse-5752.cjs','test/helpers/native-heap-reuse-5752.cjs',
  'test/helpers/native-shared-heap-snapshot-5700.cjs','test/helpers/mini-pe.js','test/helpers/cli-worker-observer.cjs',
  'lib/process-boot.js','lib/thread-manager.js','lib/guest-thread-host.js','lib/guest-worker.js',
  'lib/named-event-authority.js','lib/shared-heap.js','lib/guest-rpc.js','lib/worker-imports.js',
  'lib/snapshot/session.js','lib/snapshot/shared-heap-part.js','lib/snapshot/wasm-state.js',
  'lib/snapshot/codec.js','lib/snapshot/format.js','lib/host-imports.js','src/13-exports.wat','test/run.js'];
const pins=()=>Object.fromEntries(files.map(f=>[f,hash(fs.readFileSync(path.join(root,f)))]));
function compress(file) {
  if(!fs.existsSync(file))return;
  const raw=fs.readFileSync(file),target=file+'.gz';fs.writeFileSync(target,zlib.gzipSync(raw));
  assert.equal(hash(zlib.gunzipSync(fs.readFileSync(target))),hash(raw));fs.unlinkSync(file);
}
function rowsIn(dir) {
  return fs.readdirSync(dir).flatMap(f=>fs.readFileSync(path.join(dir,f),'utf8').trim().split('\n').filter(Boolean).map(JSON.parse));
}
async function stage(dir,exe,{load=null,parallel=false,expected=37,checkpoint=true}={}) {
  fs.mkdirSync(dir,{recursive:true});const workers=path.join(dir,'workers');fs.mkdirSync(workers);
  const module=path.join(root,'build/wine-assembly.wasm'),saved=path.join(dir,'pending.wasnap');
  const spec=fixture();assert.deepEqual(fs.readFileSync(exe),spec.bytes);
  assert.match(fs.readFileSync(path.join(root,'lib/process-boot.js'),'utf8'),/checkLoadPeEntry\(\(await owner\.call\('load_pe', staged\)\) >>> 0\)/);
  const consumed={node:process.version,sources:pins(),module:hash(fs.readFileSync(module)),exe:hash(spec.bytes)};
  write(path.join(dir,'consumption.json'),consumed);
  const available=Number(fs.readFileSync('/proc/meminfo','utf8').match(/^MemAvailable:\s+(\d+)/m)[1])*1024;
  const disk=fs.statfsSync('/home');assert(available>=2500*1024*1024&&disk.bavail*disk.bsize>1560000000,'resource floor');
  const args=['test/run.js','--exe='+exe,'--wasm='+module,'--no-build','--threads',...(parallel?[]:['--threads-serial']),
    '--quiet-api','--quiet-blocks','--no-renderer','--no-audio','--batch-size=1000','--thread-batch-size=1000',
    '--max-seconds=20','--max-batches=250','--clock=batch','--tick-ms-per-batch=1','--stuck-after=0','--entropy-seed=5752',
    '--trace-api=OutputDebugStringA,HeapSize,GetExitCodeThread,CreateThread,CloseHandle',
    '--dump=0x'+spec.state.toString(16)+':128',...(load?['--snapshot-load='+load]:[]),
    ...(checkpoint?['--snapshot-save='+(load?'':'8:'+saved+',')+'48:'+path.join(dir,'retired.wasnap')]:[])];
  const now=Date.now()/1000,deadline=now+35,cleanup=now+45;
  // All three weighted slots, acquired nonblocking as one admission attempt.
  const command=['-n','-E','75','/tmp/wine-emu-slot-1.lock','flock','-n','-E','75','/tmp/wine-emu-slot-2.lock',
    'flock','-n','-E','75','/tmp/wine-emu-slot-3.lock',process.execPath,'tools/native-supervise.cjs',path.join(dir,'native'),
    String(deadline),String(cleanup),'--grace=2','--disk-path=/home','--disk-min-free=1560000000','--',process.execPath,...args];
  const p=spawn('flock',command,{cwd:root,env:{...process.env,PATH:path.dirname(process.execPath)+':'+process.env.PATH,
    NATIVE_HEAP5700_OBSERVE:'1',HEAP5752_OBSERVE:'1',HEAP5752_EVIDENCE:dir,CLI_WORKER_RECEIPTS:workers,
    NODE_OPTIONS:'--require='+path.join(__dirname,'helpers/native-shared-heap-snapshot-5700.cjs')+
      ' --require='+path.join(__dirname,'helpers/native-heap-reuse-5752.cjs')},stdio:['ignore','pipe','pipe']});
  const start=fs.readFileSync('/proc/'+p.pid+'/stat','utf8').split(') ')[1].split(' ')[19];
  let stdout='',stderr='';p.stdout.on('data',b=>stdout+=b);p.stderr.on('data',b=>stderr+=b);
  const terminal=await new Promise((resolve,reject)=>{p.once('error',reject);p.once('close',(code,signal)=>resolve({code,signal,
    stdoutEOF:p.stdout.readableEnded,stderrEOF:p.stderr.readableEnded}));});
  fs.writeFileSync(path.join(dir,'stdout.log'),stdout);fs.writeFileSync(path.join(dir,'stderr.log'),stderr);
  write(path.join(dir,'terminal.json'),{pid:p.pid,start,args,deadline,cleanup,terminal});
  if(terminal.code===75)throw Object.assign(Error('WAIT admission75: no guest runtime'),{code:75});
  const receipt=JSON.parse(fs.readFileSync(path.join(dir,'native/receipt.json'))),rows=rowsIn(workers);
  const observed=rows.filter(r=>r.type==='worker-created').map(w=>({...w,
    exit:rows.find(r=>r.pid===w.pid&&r.observer===w.observer&&r.id===w.id&&r.type==='worker-exit'),
    joins:rows.filter(r=>r.pid===w.pid&&r.observer===w.observer&&r.id===w.id&&r.type==='terminate-joined')}));
  const identities=[{pid:p.pid,start},...rows.filter(r=>r.type==='observer-start').map(r=>({pid:r.pid,start:r.start})),
    {pid:receipt.receiver.pid,start:receipt.receiver.startToken},{pid:receipt.targetScope.rootPid,start:receipt.targetScope.rootStartToken}];
  const absent=identities.map(r=>{let current=null;try{current=fs.readFileSync('/proc/'+r.pid+'/stat','utf8').split(') ')[1].split(' ')[19];}catch(error){if(error.code!=='ENOENT')throw error;}
    assert.notEqual(current,r.start,'owned PID/start still alive after close');return {...r,current,absentOrReused:true};});
  write(path.join(dir,'closure.json'),{receipt,observed,identities:absent,limit:'Sampled process discovery, not a complete fork census.'});
  assert.equal(receipt.leaked,false);assert.equal(terminal.code,0,stdout+stderr);assert.equal(terminal.signal,null);
  assert(terminal.stdoutEOF&&terminal.stderrEOF);assert.doesNotMatch(stdout+stderr,/\[max-seconds\]|trapped at|CRASH/);
  assert.deepEqual(pins(),consumed.sources,'consumed sources stable');assert.equal(hash(fs.readFileSync(module)),consumed.module);
  for(const w of observed){assert(w.exit,w.label+' actual exit');assert(w.joins.length,w.label+' terminate Promise join');}
  assert.match(stdout,new RegExp('\\[Exit\\] code='+expected));
  assert.match(stdout,expected===37?/5752:PASS/:/5752:FAIL/);
  assert.doesNotMatch(stdout,expected===37?/5752:FAIL/:/5752:PASS/);
  if(load)assert.match(stdout,/\[snapshot\] loaded/);
  const value={stdout,stderr,rows,observed,saved,terminal};
  if(expected===37)write(path.join(dir,'lifecycle.json'),checkLifecycle(value));
  compress(path.join(dir,'restored-memory.bin'));for(const f of fs.readdirSync(dir))if(/^retirement-\d+\.host$/.test(f))compress(path.join(dir,f));
  console.log('PASS '+(parallel?'parallel':'serial')+' '+(load?'fresh':'original')+' guest'+expected+' '+dir);
  return value;
}
function checkLifecycle({rows,observed}) {
  const actors=rows.filter(r=>r.type==='heap-native'),births=[...new Set(actors.map(r=>r.birth.incarnation))];
  assert.equal(births.length,2,'two actual heap logical participants');
  const old=actors.find(r=>r.birth.incarnation===births[0]),next=actors.find(r=>r.birth.incarnation===births[1]);
  assert.equal(old.actor.tid,2);assert.notEqual(old.worker,next.worker);assert.notEqual(old.endpoint,next.endpoint);
  assert(actors.filter(r=>r.birth.incarnation===births[1]).some(r=>r.action===22),'replacement really entered CS');
  const retired=rows.filter(r=>r.type==='retirement-census');assert.equal(retired.length,2);
  for(const r of retired){assert(r.retirementComplete);for(const section of r.state.sections){assert.equal(section.owner,null);assert.equal(section.waiters.length,0);assert.equal(section.recursion,0);}}
  assert(retired[0].identity.threads.some(t=>t.incarnation===births[0]),'old actual census retained until slot release');
  assert(retired[1].identity.threads.some(t=>t.incarnation===births[1]));
  assert(!retired[1].identity.threads.some(t=>t.incarnation===births[0]),'old birth logically retired on ordinary slot reuse');
  const worker=observed.find(w=>w.id===old.worker&&w.label==='guest-worker');assert(worker);
  assert(BigInt(worker.exit.at)<=BigInt(worker.joins[0].at));assert(BigInt(worker.joins[0].at)<BigInt(next.at),'old physically joined before replacement heap use');
  const creates=rows.filter(r=>r.type==='public-create');assert([1,2].includes(creates.length));
  assert(BigInt(worker.joins[0].at)<BigInt(creates.at(-1).at),'actual old exit+join before public replacement CreateThread');
  const negative=rows.find(r=>r.type==='retired-actor-negative');assert(negative,'supported actual retired identity rejection');
  return {old,next,retired,negative,actualPublicTid:next.actor.tid,reused:old.actor.tid===next.actor.tid,
    oldExit:worker.exit.at,oldJoin:worker.joins[0].at};
}
function memoryDiff(a,b) {
  const PAGE=require('../lib/snapshot/wasm-state').PAGE;
  const pages=data=>{const n=data.readUInt32LE(0),map=new Map();let off=8+Math.ceil(n/8);
    for(let pg=0;pg<n;pg++)if(data[8+(pg>>3)]&(1<<(pg&7))){map.set(pg,data.subarray(off,off+PAGE));off+=PAGE;}
    assert.equal(off,data.length);return map;};
  const x=pages(a),y=pages(b),zero=Buffer.alloc(PAGE),ranges=[];let bytes=0;
  for(const pg of [...new Set([...x.keys(),...y.keys()])].sort((a,b)=>a-b)) {
    const l=x.get(pg)||zero,r=y.get(pg)||zero;
    for(let i=0;i<PAGE;) {if(l[i]===r[i]){i++;continue;}const start=i;while(i<PAGE&&l[i]!==r[i]){bytes++;i++;}
      ranges.push({address:pg*PAGE+start,before:l.subarray(start,i).toString('hex'),after:r.subarray(start,i).toString('hex')});}
  }return {sourceSHA256:hash(a),freshSHA256:hash(b),bytes,ranges,masks:[]};
}
function mutate(chunks,address,value) {
  const m=chunks.find(c=>c.tag==='MEMM').data;
  const physical=require('../lib/region-map.generated').REGIONS.GUEST_BASE.base+address-0x400000,pg=physical>>>12;
  assert(m[8+(pg>>3)]&(1<<(pg&7)));let off=8+Math.ceil(m.readUInt32LE()/8);
  for(let p=0;p<pg;p++)if(m[8+(p>>3)]&(1<<(p&7)))off+=4096;
  m.writeUInt32LE(value>>>0,off+(physical&4095));
}
async function run(dir,parallel=false) {
  fs.mkdirSync(dir,{recursive:true});const spec=fixture(),exe=path.join(dir,'guest.exe');fs.writeFileSync(exe,spec.bytes);
  const original=await stage(path.join(dir,'original'),exe,{parallel});
  const chunks=format.readSnapshot(original.saved),heap=host(chunks.find(c=>c.tag==='HOST'&&c.id==='shared-heap'));
  assert.equal(chunks.filter(c=>c.tag==='WRKR').length,1);assert.deepEqual(heap.holders.map(h=>h.tid),[1,2]);
  assert.equal(heap.state.sections[0].owner.tid,1);assert.equal(heap.state.sections[0].recursion,2);
  assert.deepEqual(heap.state.sections[0].waiters.map(w=>w.tid),[2]);
  // stage awaited actual process close, both EOF and every observed Worker join.
  const freshDir=path.join(dir,'fresh'),fresh=await stage(freshDir,exe,{parallel,load:original.saved});
  const lastJoin=original.rows.filter(r=>r.type==='terminate-joined').map(r=>BigInt(r.at)).reduce((a,b)=>a>b?a:b);
  const firstFresh=fresh.rows.filter(r=>r.type==='observer-start').map(r=>BigInt(r.at)).reduce((a,b)=>a<b?a:b);
  assert(lastJoin<firstFresh,'all original physical Worker joins precede fresh process');
  for(const name of ['original','fresh']) {
    const retired=format.readSnapshot(path.join(dir,name,'retired.wasnap'));
    assert.equal(retired.filter(c=>c.tag==='WRKR').length,0,'normal checkpoint joined old Worker before replacement');
  }
  const dump=text=>text.slice(text.indexOf('Hexdump ')).trim();assert.equal(dump(original.stdout),dump(fresh.stdout));
  const restored=unpack(fs.readFileSync(path.join(freshDir,'restored-heap.host')));
  const logical=require('../lib/snapshot/shared-heap-part').logicalState;
  assert.equal(codec.digest(logical(heap.state)),codec.digest(logical(restored.state)));
  const oldIdentity=heap.state.identities[0],freshIdentity=restored.state.identities[0];
  for(const key of ['process','session','incarnation'])assert.notEqual(oldIdentity[key],freshIdentity[key]);
  oldIdentity.threads.forEach((t,i)=>{assert.equal(t.tid,freshIdentity.threads[i].tid);assert.notEqual(t.incarnation,freshIdentity.threads[i].incarnation);});
  write(path.join(dir,'raw-memory-diff.json'),memoryDiff(chunks.find(c=>c.tag==='MEMM').data,
    zlib.gunzipSync(fs.readFileSync(path.join(freshDir,'restored-memory.bin.gz')))));
  const before=JSON.parse(chunks.find(c=>c.tag==='GLOB').data),after=JSON.parse(fs.readFileSync(path.join(freshDir,'restored-globals.json')));
  write(path.join(dir,'globals-diff.json'),{first:require('../lib/snapshot/session').firstDiff(before,after,'$'),before,after});assert.deepEqual(after,before);
  const oldWorker=JSON.parse(chunks.find(c=>c.tag==='WRKR').data),newWorker=JSON.parse(fs.readFileSync(path.join(freshDir,'restored-workers.json'))).workers[0].snap;
  write(path.join(dir,'worker-globals-diff.json'),{first:require('../lib/snapshot/session').firstDiff(oldWorker.globals,newWorker.globals,'$'),before:oldWorker.globals,after:newWorker.globals});
  assert.deepEqual(newWorker.globals,oldWorker.globals,'all actual adopted Worker globals');
  write(path.join(dir,'worker-js-diff.json'),{first:require('../lib/snapshot/session').firstDiff(oldWorker.js,newWorker.js,'$')});
  assert.deepEqual(newWorker.js,oldWorker.js,'all actual adopted Worker JS state');
  const physical=rows=>[...new Map(rows.filter(r=>r.type==='heap-native').map(r=>[r.worker,{pid:r.pid,worker:r.worker,endpoint:r.endpoint,slot:r.slot,actor:r.actor,birth:r.birth}])).values()];
  write(path.join(dir,'physical-endpoints.json'),{original:physical(original.rows),fresh:physical(fresh.rows),
    note:'Physical endpoint metadata retained separately; raw memory remains unmasked.'});
  for(const [name,key,value] of [['wrong-old-completion','expectedOld',3],['wrong-new-completion','expectedNew',4],
    ['wrong-checksum','expectedChecksum',5],['omitted-replacement','omitReplacement',1]]) {
    const changed=chunks.map(c=>({...c,data:Buffer.from(c.data),compress:!['META','DIGS'].includes(c.tag)}));
    mutate(changed,spec.fields[key],value);const file=path.join(dir,name+'.wasnap');format.writeSnapshot(file,changed);
    await stage(path.join(dir,name),exe,{parallel,load:file,expected:254,checkpoint:name!=='wrong-old-completion'});
  }
  write(path.join(dir,'equivalence.json'),{parallel,public:'37/exact128byteDWORDdump',logical:codec.digest(logical(heap.state)),
    oldWorkersJoinedBeforeFresh:true,lastOriginalJoin:String(lastJoin),firstFreshObserver:String(firstFresh),
    controls:['wrong-old-completion','wrong-new-completion','wrong-checksum','omitted-replacement']});
}
module.exports={stage,run,memoryDiff};
if(require.main===module) {
  assert(Number(process.versions.node.split('.')[0])>=24,'Node24 required');
  const dir=path.resolve(process.env.HEAP5752_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'heap-reuse5752-')));
  (async()=>{if(process.argv.includes('--parallel'))await run(dir,true);else if(process.argv.includes('--serial'))await run(dir,false);
    else for(const parallel of [false,true])await run(path.join(dir,parallel?'parallel':'serial'),parallel);})().catch(error=>{console.error(error);process.exitCode=error.code===75?75:1;});
}
