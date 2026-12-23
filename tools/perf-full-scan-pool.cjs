'use strict';
// Fixed two-thread, complete-memory comparator. Derived from the recorder's
// exact dirty-chunks algorithm; no recorder partial-scan policy is imported.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {Worker}=require('node:worker_threads');
const BLOCK=65536,THREADS=2,TIMEOUT=2000;
const check=(v,m)=>{if(!v)throw Error('parallel full reader: '+m);};
function sources(){return Object.freeze([__filename,path.join(__dirname,'perf-full-scan-worker.cjs'),path.join(__dirname,'wasm-replay/dirty-chunks.js')].map(file=>{
 const bytes=fs.readFileSync(file);return Object.freeze({path:file,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});}));}
function validatePartitions(parts,banks){
 check(Number.isSafeInteger(banks)&&banks>=2&&Array.isArray(parts)&&parts.length===THREADS,'partition count');let end=0;
 for(const row of parts){check(Array.isArray(row)&&row.length===2&&Number.isInteger(row[0])&&Number.isInteger(row[1])&&row[0]===end&&row[1]>end&&row[1]<=banks,'partition coverage');end=row[1];}
 check(end===banks,'partition final bank');return parts;
}
function create(memory,options={}){
 check(Object.keys(options).length===0,'unknown option');
 check(memory instanceof WebAssembly.Memory&&memory.buffer instanceof SharedArrayBuffer,'actual shared memory required');
 const length=memory.buffer.byteLength,banks=length/BLOCK;
 check(Number.isSafeInteger(banks)&&banks>=2&&length<=1073741824,'memory layout');
 const partitions=validatePartitions([[0,Math.floor(banks/2)],[Math.floor(banks/2),banks]],banks);
 // Both input and comparison bytes are shared storage, never cloned buffers.
 const shadowBuf=new SharedArrayBuffer(length),shadow=Buffer.from(shadowBuf),ctlBuf=new SharedArrayBuffer((16+banks)*4),ctl=new Int32Array(ctlBuf);
 const workerSource=fs.readFileSync(path.join(__dirname,'perf-full-scan-worker.cjs'),'utf8');
 const dirtySource=fs.readFileSync(path.join(__dirname,'wasm-replay/dirty-chunks.js'),'utf8');
 const rows=[],workers=[],joins=[];let retired=false,started=false,failure=null,closing=null,generation=0;
 const stop=()=>{retired=true;Atomics.store(ctl,1,1);Atomics.add(ctl,0,1);Atomics.notify(ctl,0);};
 const fail=e=>{failure ||= e;stop();throw failure;};
 function waitFor(test,stage){const end=performance.now()+TIMEOUT;
  while(!test()){
   if(failure||Atomics.load(ctl,8)||Atomics.load(ctl,9))fail(failure||Error('parallel full reader: failed worker '+stage));
   if(performance.now()>=end)fail(Error('parallel full reader: '+stage+' timeout/incomplete generation'));
   const wake=Atomics.load(ctl,2);if(!test())Atomics.wait(ctl,2,wake,Math.min(20,Math.max(1,end-performance.now())));
  }
  if(Atomics.load(ctl,8)||Atomics.load(ctl,9))fail(Error('parallel full reader: failed worker '+stage));
 }
 function start(){check(!started&&!retired,'retired/already started');started=true;
  try{for(let index=0;index<THREADS;index++){
   const [lo,hi]=partitions[index];
   const w=new Worker(workerSource,{eval:true,workerData:{memBuf:memory.buffer,shadowBuf,ctlBuf,index,lo,hi,banks,dirtySource}});
   const row={index,threadId:w.threadId,lo,hi,joined:false,code:null,terminated:false,error:null};rows.push(row);workers.push(w);
   joins.push(new Promise(resolve=>{w.once('error',e=>{row.error=e.message;failure ||= e;stop();});w.once('exit',code=>{
    row.code=code;row.joined=true;if(!retired||code!==0)failure ||= Error('parallel full reader: unexpected worker exit '+code);resolve();});}));
  }
  waitFor(()=>Atomics.load(ctl,4)===1&&Atomics.load(ctl,5)===1,'readiness');
  check(rows.every((r,i)=>r.threadId>0&&r.threadId===Atomics.load(ctl,12+i))&&rows[0].threadId!==rows[1].threadId,'actual thread identity');
  }catch(e){fail(e);}
 }
 function scan(){try{check(started&&!retired&&!failure,'retired or failed');
  if(memory.buffer.byteLength!==length)fail(Error('parallel full reader: memory size changed'));
  if(generation>=2147483645)fail(Error('parallel full reader: generation exhausted'));
  for(let i=0;i<THREADS;i++)if(Atomics.load(ctl,6+i)!==generation)fail(Error('parallel full reader: prior generation incomplete'));
  ctl.fill(0,16);generation++;Atomics.store(ctl,0,generation);Atomics.notify(ctl,0);
  waitFor(()=>Atomics.load(ctl,6)===generation&&Atomics.load(ctl,7)===generation,'scan');
  const dirty=[];for(let i=0;i<THREADS;i++)check(Atomics.load(ctl,10+i)===partitions[i][1]-partitions[i][0],'completion count');
  for(let i=0;i<banks;i++){const f=Atomics.load(ctl,16+i);check(f===0||f===1,'completion flags');if(f)dirty.push(i);}
  return dirty;
  }catch(e){fail(e);}
 }
 function refresh(i,bytes){check(!retired&&Number.isInteger(i)&&i>=0&&i<banks&&bytes.length===BLOCK,'refresh bank');bytes.copy(shadow,i*BLOCK);}
 function lifecycle(){return {started,retired,generation,error:failure?.message||null,threads:rows.map(r=>({...r})),partitions:partitions.map(r=>r.slice())};}
 function close(){if(closing)return closing;stop();closing=(async()=>{
  let timer;const done=Promise.all(joins);const timed=await Promise.race([done.then(()=>false),new Promise(resolve=>{timer=setTimeout(()=>resolve(true),TIMEOUT);})]);clearTimeout(timer);
  if(timed){failure ||= Error('parallel full reader: actual exit join timeout');await Promise.all(workers.map((w,i)=>{if(rows[i].joined)return;rows[i].terminated=true;return w.terminate();}));await done;}
  check(rows.length===workers.length&&rows.every(r=>r.joined),'actual exit joins incomplete');return lifecycle();
 })();return closing;}
 return {start,scan,refresh,close,lifecycle,sources:sources()};
}
module.exports={sources,validatePartitions,create};
