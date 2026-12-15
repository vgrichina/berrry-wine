'use strict';
const {MiniPe}=require('./mini-pe');

// Original authored Win98 guest: only public calls change suspend state.
function fixture(){
 const p=new MiniPe({imports:{'KERNEL32.dll':['CreateThread','GetCurrentThread','GetCurrentThreadId','SuspendThread','ResumeThread','DuplicateHandle','CreateEventA','SetEvent','WaitForSingleObject','GetExitCodeThread','GetHandleInformation','CloseHandle','Sleep','OutputDebugStringA','ExitThread','ExitProcess']}});
 const names=['thread','alias','tid','ready','held','phase','once','step','previous','beforeTid','afterTid','sentinel','esp','code','flags','progress'];
 const state=p.data('state',names.length*4),s=Object.fromEntries(names.map((n,i)=>[n,state+4*i]));
 const m=at=>({at}),call=(n,a=[])=>{for(const v of [...a].reverse())v?.at?p.pushMem(v.at):p.push(v);p.callImport(n);};
 const eq=n=>{p.cmpEax(n);p.jnz('fail');},word=(a,n)=>{p.loadEax(a);eq(n);};
 const store=(a,n)=>{p.movEax(n);p.storeEax(a);};
 const wait=a=>{call('WaitForSingleObject',[m(a),1000]);eq(0);};
 const note=t=>call('OutputDebugStringA',[p.data('note'+p.blobs.length,'5820:'+t)]);
 const sleep=n=>{for(let i=0;i<n;i++){call('Sleep',[1]);p.incMem(s.progress);}};
 p.label('entry');call('GetCurrentThreadId');eq(1);
 for(const k of ['ready','held']){call('CreateEventA',[0,1,0,0]);p.storeEax(s[k]);}
 store(s.step,1);p.push(s.tid);p.push(0);p.push(0);p.pushLabel('target');p.push(0);p.push(0);p.callImport('CreateThread');p.storeEax(s.thread);
 word(s.tid,2);wait(s.ready);word(s.beforeTid,2);word(s.phase,0);word(s.once,0);
 call('DuplicateHandle',[-1,m(s.thread),-1,s.alias,0,0,2]);eq(1);
 p.loadEax(s.alias);p._b(0x3b,0x05);p._d(s.thread);p.jz('fail');
 call('SuspendThread',[m(s.alias)]);eq(1);store(s.step,2);note('counttwo');sleep(60);
 word(s.phase,0);word(s.once,0);
 call('GetHandleInformation',[m(s.alias),s.flags]);eq(1);word(s.flags,0);
 call('GetExitCodeThread',[m(s.alias),s.code]);eq(1);word(s.code,259);
 call('ResumeThread',[m(s.alias)]);eq(2);store(s.step,3);note('countone');
 sleep(4);wait(s.held);word(s.phase,0);word(s.once,0);
 call('ResumeThread',[m(s.thread)]);eq(1);store(s.step,4);note('countzero');wait(s.thread);
 call('GetExitCodeThread',[m(s.alias),s.code]);eq(1);word(s.code,12);word(s.phase,1);word(s.once,1);word(s.previous,0);word(s.afterTid,2);
 call('CloseHandle',[m(s.alias)]);eq(1);call('GetExitCodeThread',[m(s.thread),s.code]);eq(1);word(s.code,12);
 for(const k of ['thread','ready','held']){call('CloseHandle',[m(s[k])]);eq(1);}
 store(s.step,5);note('closed');sleep(60);note('PASS');call('ExitProcess',[37]);
 p.label('target');call('GetCurrentThreadId');p.storeEax(s.beforeTid);eq(2);
 p.push(0x5820cafe);p._b(0x89,0xe0);p.storeEax(s.sentinel);p.storeEax(s.esp);
 call('GetCurrentThread');p.pushEax();p.callImport('SuspendThread');p.label('continuation');
 p.storeEax(s.previous);eq(0);p._b(0x89,0xe0,0x3b,0x05);p._d(s.esp);p.jnz('fail');
 p._b(0x58);eq(0x5820cafe);call('GetCurrentThreadId');p.storeEax(s.afterTid);eq(2);
 word(s.phase,0);word(s.once,0);p.incMem(s.once);p.incMem(s.phase);note('after');call('ExitThread',[12]);
 p.label('fail');note('FAIL');call('ExitProcess',[254]);
 const codeAt=(p.dataCursor+15)&~15,entry=n=>0x401000+codeAt+p.labels.get(n);
 return{bytes:p.build('entry'),state,fields:s,entries:{target:entry('target'),continuation:entry('continuation'),fail:entry('fail')}};
}
module.exports={fixture};

if(process.env.SUSP5820_OBSERVE){
 const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),wt=require('node:worker_threads'),crypto=require('node:crypto'),zlib=require('node:zlib');
 const spec=JSON.parse(fs.readFileSync(process.env.SUSP5820_SPEC)),out=process.env.SUSP5820_OUT;
 const emit=r=>fs.appendFileSync(path.join(process.env.CLI_WORKER_RECEIPTS,`susp5820-${process.pid}-${wt.threadId}.jsonl`),JSON.stringify({pid:process.pid,at:process.hrtime.bigint().toString(),...r})+'\n');
 const sha=b=>crypto.createHash('sha256').update(b).digest('hex'),save=(n,v)=>fs.writeFileSync(path.join(out,n),JSON.stringify(v,null,2));
 // The CLI's --exe carrier is authored as well; no original game is read.
 const read=fs.readFileSync;fs.readFileSync=function(file,...args){if(typeof file==='string'&&path.resolve(file)===path.resolve(__dirname,'../binaries/notepad.exe')){const p=new MiniPe({imports:{'KERNEL32.dll':['ExitProcess']}});p.label('entry');p.push(0);p.callImport('ExitProcess');return p.build('entry');}return read.call(this,file,...args);};
 for(const ext of ['.js','.json','.node']){const compile=Module._extensions[ext];if(compile)Module._extensions[ext]=function(mod,file){emit({type:'source-before-evaluation',file,sha256:sha(fs.readFileSync(file))});return compile.apply(this,arguments);};}
 const load=Module._load,seen=new WeakSet();Module._load=function(...args){const result=load.apply(this,args);
 const link=result?.WorkerLink?.prototype;
 if(link&&!seen.has(link)){seen.add(link);const ask=link._ask;link._ask=async function(msg,...args){const r=await ask.call(this,msg,...args);
 if(['initGuestThread','snapshotAdopt'].includes(msg.t)){const v=await ask.call(this,{t:'readExports',names:['get_current_thread_id','writer_cpu_id','writer_cpu_row','writer_session_base','get_eip','get_esp','get_yield_reason']});emit({type:'registration',operation:msg.t,worker:this.worker.threadId,endpoint:this.endpointIdentity,slot:this.slot,values:v.values});}
 if(msg.t==='snapshotSave'){const registers=!msg.probe&&!r.error&&!r.reason?await ask.call(this,{t:'readExports',names:['get_current_thread_id','writer_cpu_id','writer_cpu_row','writer_session_base','get_eip','get_esp','get_yield_reason']}):null;emit({type:'worker-snap',worker:this.worker.threadId,probe:!!msg.probe,reason:r.reason,error:r.error,registers:registers?.values,globals:r.snap?.globals,js:r.snap?.js});}return r;};}
 const proto=result?.ThreadManager?.prototype;
 if(proto&&!seen.has(proto)){seen.add(proto);let turn=0;const marks=new Set();
 const observe=function(boundary){turn++;const e=this.mainInstance.exports,t=[...this.threads.values()].find(t=>t.tid===1);
 if(!t?.link||t.instance||t.inFlight||t.slicePromise||t.freeRunPending||t.lastYield!==11)return;
 const step=e.guest_read32(spec.fields.step),phase=e.guest_read32(spec.fields.phase),progress=e.guest_read32(spec.fields.progress);
 const barrier=t.suspendCount===1&&step===1?'ready':t.suspendCount===1&&step===3&&progress>=64?'held':null;
 const key=barrier||'counttwo';if(marks.has(key)||(!barrier&&t.suspendCount!==2))return;marks.add(key);
 emit({type:'held-record',boundary,barrier,turn,step,phase,progress,count:t.suspendCount,eip:t.lastEip,yield:t.lastYield,once:e.guest_read32(spec.fields.once),slices:t.workerSlices,worker:t.link.worker.threadId,tid:t.tid+1,hasInstance:!!t.instance,inFlight:!!t.inFlight,slicePromise:!!t.slicePromise,freeRunPending:!!t.freeRunPending});
 if(barrier)this.setEvent(e.guest_read32(spec.fields[barrier]));};
 const slices=proto.runWorkerSlices,check=proto.checkMainYield,quiesce=proto.snapshotQuiesce;
 proto.runWorkerSlices=async function(...a){const v=await slices.apply(this,a);observe.call(this,'worker-scheduler');return v;};
 proto.checkMainYield=function(...a){observe.call(this,'main-wait-scheduler');return check.apply(this,a);};
 proto.snapshotQuiesce=function(...a){const v=quiesce.apply(this,a),e=this.mainInstance.exports;emit({type:'preflight',reason:v,records:[...this.threads.values()].map(t=>({tid:t.tid+1,count:t.suspendCount,state:t.state,eip:t.lastEip,yield:t.lastYield,inFlight:!!t.inFlight,hasInstance:!!t.instance,worker:t.link?.worker?.threadId})),phase:e.guest_read32(spec.fields.phase)});return v;};
 for(const name of ['suspendThread','resumeThread']){const f=proto[name];proto[name]=function(handle){const canonical=(handle>>>0)===0xfffffffe?this._runningThreadHandle:handle,t=this._resolveThreadHandle(canonical),v=f.apply(this,arguments);emit({type:name,handle:handle>>>0,tid:t?.tid+1,value:v>>>0,count:t?.suspendCount,worker:t?.link?.worker.threadId});return v;};}}
 if(result?.createSnapshotSession&&!seen.has(result)){seen.add(result);const create=result.createSnapshotSession;result.createSnapshotSession=function(options){const s=create(options),bind=s.bindMemory,prepare=s.prepareBytes,set=s.setWorkers,restore=s.restoreAtStart,top=s.atLoopTop;let memory,globals,backend;
 s.bindMemory=m=>{memory=m;return bind(m);};s.setWorkers=b=>{backend=b;return set(b);};
 s.prepareBytes=b=>{globals=require('../../lib/snapshot/wasm-state').mutableGlobals(b);const v=prepare(b),target=path.join(path.dirname(out),'prepared-'+sha(v)+'.wasm.gz');if(!fs.existsSync(target))fs.writeFileSync(target,zlib.gzipSync(v));if(sha(zlib.gunzipSync(fs.readFileSync(target)))!==sha(v))throw Error('module archive SHA');save('module.json',{input:sha(b),prepared:sha(v),archive:target});return v;};
 s.restoreAtStart=async function(...a){const v=await restore(...a);if(s.loading){const w=require('../../lib/snapshot/wasm-state');save('restored-workers.json',await backend.snapshotSave());fs.writeFileSync(path.join(out,'restored-memory.bin.gz'),zlib.gzipSync(w.saveMemory(memory).data));save('restored-globals.json',w.saveGlobals(s.natives.map(n=>n.exports),globals));const part=s.registry.get('threads').save();fs.writeFileSync(path.join(out,'restored-threads.host'),require('../../lib/snapshot/format').encodeHost(part.json,part.blobs));}return v;};
 s.atLoopTop=async function(batch){const v=await top(batch);for(const r of s.saves)if(r.done&&r.savedAt===batch)emit({type:'saved',batch,path:r.path});return v;};return s;};}
 return result;};
 const observed=new WeakSet(),observe=imports=>{const h=imports?.host;if(!h?.log||!h.memory||observed.has(h))return;observed.add(h);const log=h.log;h.log=function(ptr,len){const v=log.apply(this,arguments);if(len>0&&len<64){const t=Buffer.from(h.memory.buffer,ptr,len).toString('latin1');if(/^5820:[A-Za-z]+$/.test(t)){console.log('[5820-public] '+t);emit({type:'public',text:t});}}return v;};};
 const I=WebAssembly.Instance,inst=WebAssembly.instantiate;WebAssembly.Instance=class extends I{constructor(m,i){observe(i);super(m,i);}};WebAssembly.instantiate=function(m,i){observe(i);return inst.call(this,m,i);};
}
