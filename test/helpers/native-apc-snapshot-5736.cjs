'use strict';
const {MiniPe}=require('./mini-pe');
// Independent Win98 emulator guest APC/wait compatibility PE.
function fixture(){
 const p=new MiniPe({imports:{'KERNEL32.dll':['CreateThread','QueueUserAPC','DuplicateHandle','CreateEventA','SetEvent','WaitForSingleObject','WaitForSingleObjectEx','GetCurrentThreadId','GetExitCodeThread','CloseHandle','Sleep','OutputDebugStringA','ExitThread','ExitProcess']}});
 const names=['ready','event','probe','done','finish','thread','alias','tid','phase','count','data','callbackTID','sentinel','esp','code'];
 const controlNode=p.data('controlNode',24),state=p.data('state',names.length*4),fields=Object.fromEntries(names.map((k,i)=>[k,state+4*i]));const s=fields,m=at=>({at});
 const call=(n,a=[])=>{for(const v of [...a].reverse())v?.at?p.pushMem(v.at):p.push(v);p.callImport(n);};
 const eq=n=>{p.cmpEax(n);p.jnz('fail');},word=(a,n)=>{p.loadEax(a);eq(n);},set=a=>{call('SetEvent',[m(a)]);eq(1);};
 const wait=(a,ms=100000,alert=false,r=0)=>{call(alert?'WaitForSingleObjectEx':'WaitForSingleObject',alert?[m(a),ms,1]:[m(a),ms]);eq(r);};
 const note=t=>call('OutputDebugStringA',[p.data('note'+p.blobs.length,'5736:'+t)]);
 const sentinel=()=>{p.loadEax(s.sentinel);p._b(0x8b,0x00);eq(0x5736cafe);};
 p.label('entry');call('GetCurrentThreadId');eq(1);
 for(const k of ['ready','event','probe','done','finish']){call('CreateEventA',[0,1,0,0]);p.testEax();p.jz('fail');p.storeEax(s[k]);}
 p.push(s.tid);p.push(0);p.push(0);p.pushLabel('target');p.push(0);p.push(0);p.callImport('CreateThread');p.storeEax(s.thread);p.testEax();p.jz('fail');word(s.tid,2);
 call('DuplicateHandle',[-1,m(s.thread),-1,s.alias,0,0,2]);eq(1);wait(s.ready);word(s.count,0);
 p.push(0x5736abcd);p.pushMem(s.alias);p.pushLabel('callback');p.callImport('QueueUserAPC');eq(1);note('queued');
 for(let i=0;i<60;i++)call('Sleep',[1]);
 word(s.count,0);word(s.phase,0);wait(s.event,0,false,0x102);note('release');set(s.event);wait(s.done);
 word(s.count,1);word(s.phase,1);word(s.callbackTID,2);word(s.data,0x5736abcd);sentinel();wait(s.probe,0,false,0x102);set(s.probe);set(s.finish);
 wait(s.thread);call('GetExitCodeThread',[m(s.thread),s.code]);eq(1);word(s.code,0x57360002);word(s.count,1);word(s.phase,2);
 for(const k of ['ready','event','probe','done','finish','alias','thread']){call('CloseHandle',[m(s[k])]);eq(1);}
 for(let i=0;i<60;i++)call('Sleep',[1]);
 note('PASS');call('ExitProcess',[37]);
 p.label('target');call('GetCurrentThreadId');eq(2);p.push(0x5736cafe);p._b(0x89,0xe0);p.storeEax(s.sentinel);
 wait(s.event);sentinel();word(s.count,0);wait(s.event,0);note('nonalertable-return');
 wait(s.probe,0,true,0xc0);sentinel();word(s.count,1);wait(s.probe,0,false,0x102);p.incMem(s.phase);set(s.done);
 wait(s.finish);wait(s.probe,0,true);word(s.count,1);sentinel();p._b(0x58);eq(0x5736cafe);p.incMem(s.phase);call('ExitThread',[0x57360002]);
 p.label('callback');p._b(0x89,0xe0);p.storeEax(s.esp);call('GetCurrentThreadId');p.storeEax(s.callbackTID);eq(2);
 p._b(0x8b,0x44,0x24,4);p.storeEax(s.data);eq(0x5736abcd);word(s.count,0);sentinel();p.incMem(s.count);note('callback');
 p._b(0x89,0xe0,0x3b,0x05);p._d(s.esp);p.jnz('fail');p.ret(4);
 p.label('fail');note('FAIL');call('ExitProcess',[254]);const codeAt=(p.dataCursor+15)&~15;
 return {bytes:p.build('entry'),state,fields,controlNode,failEntry:0x401000+codeAt+p.labels.get('fail'),entry:0x401000+codeAt+p.labels.get('target')};
}
module.exports={fixture};
if(process.env.APC5736_OBSERVE){
 const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),wt=require('node:worker_threads');
 const spec=JSON.parse(fs.readFileSync(process.env.APC5736_SPEC)),dir=process.env.APC5736_OUT;
 const emit=r=>fs.appendFileSync(path.join(process.env.CLI_WORKER_RECEIPTS,`apc5736-${process.pid}-${wt.threadId}.jsonl`),JSON.stringify({pid:process.pid,at:process.hrtime.bigint().toString(),...r})+'\n');
 // The --exe carrier is authored too; no installed Windows binary is consumed.
 const read=fs.readFileSync;fs.readFileSync=function(file,...args){if(typeof file==='string'&&path.resolve(file)===path.resolve(__dirname,'../binaries/notepad.exe')){const p=new MiniPe({imports:{'KERNEL32.dll':['ExitProcess']}});p.label('entry');p.push(0);p.callImport('ExitProcess');return p.build('entry');}return read.call(this,file,...args);};
 const load=Module._load,seen=new WeakSet();Module._load=function(...args){const result=load.apply(this,args);
 const link=result?.WorkerLink?.prototype;
 if(link&&!seen.has(link)){seen.add(link);const on=link._onMessage;link._onMessage=function(msg){if(msg.t==='rpc'&&msg.waitEntry)emit({type:'wait-entry',worker:this.worker.threadId,entry:msg.waitEntry});return on.apply(this,arguments);};const ask=link._ask;link._ask=async function(msg,...args){const answer=await ask.call(this,msg,...args);emit({type:'link-command',command:msg.t,name:msg.name,worker:this.worker.threadId,mail:new Uint32Array(this.memory.buffer)[(require('../../lib/guest-rpc').RPC_BASE+this.slot*256)/4+11]});if(['initGuestThread','snapshotAdopt'].includes(msg.t)){const r=await ask.call(this,{t:'readExports',names:['get_current_thread_id','writer_cpu_id','writer_cpu_row','writer_session_base']});emit({type:'registration',operation:msg.t,endpoint:this.endpointIdentity,worker:this.worker.threadId,values:r.values});}return answer;};}
 const proto=result?.ThreadManager?.prototype;
 if(proto&&!seen.has(proto)){seen.add(proto);const slices=proto.runWorkerSlices,alert=proto.alertThread;let ready=false;
 proto.alertThread=function(tid){const v=alert.apply(this,arguments),t=this._resolveCurrentThread(tid);emit({type:'notification',tid,pending:t?.userApcAlertPending,wait:t?.parkedWait,worker:t?.link?.worker.threadId});return v;};
 proto.runWorkerSlices=async function(...args){const v=await slices.apply(this,args),t=[...this.threads.values()].find(t=>t.tid===1),e=this.mainInstance.exports;
 if(!ready&&t?.link&&!t.instance&&!t.inFlight&&t.parkedWait?.waitHandle===(e.guest_read32(spec.fields.event)>>>0)&&t.parkedWait.waitStackBytes===12){ready=true;emit({type:'native-parked',worker:t.link.worker.threadId,wait:t.parkedWait,count:e.guest_read32(spec.fields.count)>>>0});this.setEvent(e.guest_read32(spec.fields.ready)>>>0);}return v;};
 }
 const api=result?.createSnapshotSession;
 if(api&&!seen.has(result)){seen.add(result);result.createSnapshotSession=function(options){const snap=api(options),bind=snap.bindMemory,prepare=snap.prepareBytes,restore=snap.restoreAtStart,top=snap.atLoopTop,setWorkers=snap.setWorkers;let memory,globals,backend; snap.setWorkers=(b,...args)=>{backend=b;return setWorkers(b,...args);};
 snap.bindMemory=m=>{memory=m;return bind(m);};snap.prepareBytes=b=>{globals=require('../../lib/snapshot/wasm-state').mutableGlobals(b);const prepared=prepare(b),crypto=require('node:crypto'),zlib=require('node:zlib'),hash=x=>crypto.createHash('sha256').update(x).digest('hex'),moduleSHA=hash(prepared),archive=path.join(path.dirname(dir),'prepared-'+moduleSHA+'.wasm.gz');if(!fs.existsSync(archive))fs.writeFileSync(archive,zlib.gzipSync(prepared));if(hash(zlib.gunzipSync(fs.readFileSync(archive)))!==moduleSHA)throw Error('prepared module archive SHA');fs.writeFileSync(path.join(dir,'prepared-module.json'),JSON.stringify({input:hash(b),prepared:moduleSHA,archive,helper:hash(fs.readFileSync(__filename)),wasmState:hash(fs.readFileSync(require.resolve('../../lib/snapshot/wasm-state')))}));return prepared;};
 snap.restoreAtStart=async function(...args){const b=await restore(...args);if(snap.loading){fs.writeFileSync(path.join(dir,'restored-workers.json'),JSON.stringify(await backend.snapshotSave()));const w=require('../../lib/snapshot/wasm-state');fs.writeFileSync(path.join(dir,'restored-memory.bin'),w.saveMemory(memory).data);fs.writeFileSync(path.join(dir,'restored-globals.json'),JSON.stringify(w.saveGlobals(snap.natives.map(n=>n.exports),globals)));fs.writeFileSync(path.join(dir,'restored-threads.host'),require('../../lib/snapshot/format').encodeHost(snap.registry.get('threads').save().json,snap.registry.get('threads').save().blobs));}return b;};
 snap.atLoopTop=async function(batch){const v=await top(batch);for(const s of snap.saves)if(s.done&&s.savedAt===batch)emit({type:'saved',batch,path:s.path});return v;};return snap;};}
 return result;};
 const seenHost=new WeakSet(),observe=imports=>{const h=imports?.host;if(!h?.log||!h.memory||seenHost.has(h))return;seenHost.add(h);const log=h.log;h.log=function(ptr,len){const v=log.apply(this,arguments);if(len>0&&len<64){const t=Buffer.from(h.memory.buffer,ptr,len).toString('latin1');if(/^5736:[a-zA-Z-]+$/.test(t)){console.log('[5736-public] '+t);emit({type:'public',text:t});}}return v;};};
 const I=WebAssembly.Instance,inst=WebAssembly.instantiate;WebAssembly.Instance=class extends I{constructor(m,i){observe(i);super(m,i);}};WebAssembly.instantiate=function(m,i){observe(i);return inst.call(this,m,i);};
}
