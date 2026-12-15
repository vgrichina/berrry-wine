'use strict';
const {MiniPe}=require('./mini-pe');

// Authored guest program. Every count transition and continuation check uses
// the public Win32 ABI; the host observer below only supplies readiness events.
function fixture(control='') {
  const p=new MiniPe({imports:{'KERNEL32.dll':['CreateThread','GetCurrentThread',
    'GetCurrentThreadId','SuspendThread','ResumeThread','DuplicateHandle',
    'CreateEventA','SetEvent','WaitForSingleObject','GetExitCodeThread',
    'CloseHandle','OutputDebugStringA','ExitThread','ExitProcess']}});
  const names=['thread','alias','tid','code','phase','once','step','bad','ready','held','beforeTid','afterTid','previous'];
  const state=p.data('state',names.length*4),s=Object.fromEntries(names.map((n,i)=>[n,state+4*i]));
  const mem=at=>({at}),call=(name,args=[])=>{for(const a of [...args].reverse())a?.at?p.pushMem(a.at):p.push(a);p.callImport(name);};
  const store=(at,value)=>{p.movEax(value);p.storeEax(at);};
  let serial=0;
  // Record failures and finish normal owned cleanup even in negative controls.
  const eq=value=>{const ok='ok'+serial++;p.cmpEax(value);p.jz(ok);store(s.bad,1);p.label(ok);};
  const word=(at,value)=>{p.loadEax(at);eq(value);};
  const wait=(at,ms=1000,expected=0)=>{call('WaitForSingleObject',[mem(at),ms]);eq(expected);};
  const note=text=>call('OutputDebugStringA',[p.data('note'+text,'5760:'+text)]);
  p.label('entry');call('GetCurrentThreadId');eq(1);
  for(const name of ['ready','held']){call('CreateEventA',[0,1,0,0]);p.storeEax(s[name]);}
  store(s.step,1);
  p.push(s.tid);p.push(0);p.push(0);p.pushLabel('target');p.push(0);p.push(0);p.callImport('CreateThread');p.storeEax(s.thread);
  word(s.tid,2);wait(s.ready);word(s.phase,1);word(s.once,0);word(s.beforeTid,2);
  call('DuplicateHandle',[-1,mem(s.thread),-1,s.alias,0,0,2]);eq(1);
  call('SuspendThread',[mem(s.alias)]);eq(control==='wrongprevious'?0:1);
  call('ResumeThread',[mem(s.thread)]);eq(2);
  store(s.step,2);wait(s.held);word(s.phase,1);word(s.once,0);store(s.step,3);
  if(control==='omitted') {
    // The omission fails a finite guest wait, then the ordinary final resume
    // releases this same target for normal completion and typed-handle cleanup.
    wait(s.thread,25);call('ResumeThread',[mem(s.alias)]);eq(1);
  } else {call('ResumeThread',[mem(s.alias)]);eq(1);}
  wait(s.thread);call('GetExitCodeThread',[mem(s.thread),s.code]);eq(1);word(s.code,12);
  word(s.phase,2);word(s.once,1);word(s.previous,0);word(s.afterTid,2);
  call('GetCurrentThreadId');eq(1);store(s.step,4);
  for(const name of ['alias','thread','ready','held']){call('CloseHandle',[mem(s[name])]);eq(1);}
  word(s.bad,0);p.loadEax(s.bad);p.testEax();p.jnz('failed');note('PASS');call('ExitProcess',[37]);
  p.label('failed');note('FAIL');call('ExitProcess',[254]);
  p.label('target');call('GetCurrentThreadId');p.storeEax(s.beforeTid);eq(2);
  p.push(control==='corruptsentinel'?0x5760caff:0x5760cafe);
  store(s.phase,control==='earlyaftercall'?2:1);
  call('GetCurrentThread');p.pushEax();p.callImport('SuspendThread');
  p.storeEax(s.previous);eq(0);p._b(0x58);eq(0x5760cafe);
  call('GetCurrentThreadId');p.storeEax(s.afterTid);eq(control==='wrongtargettid'?1:2);
  word(s.phase,1);word(s.once,0);p.incMem(s.once);
  if(control==='duplicatephase')p.incMem(s.once);
  store(s.phase,2);note('after');call('ExitThread',[12]);
  const codeAt=(p.dataCursor+15)&~15,bytes=p.build('entry');
  return {bytes,control,fields:s,entries:{target:0x401000+codeAt+p.labels.get('target')}};
}
module.exports={fixture};

if(process.env.SELF5760_OBSERVE) {
  const fs=require('node:fs'),path=require('node:path'),wt=require('node:worker_threads'),Module=require('node:module');
  const spec=JSON.parse(fs.readFileSync(process.env.SELF5760_SPEC));
  const emit=row=>fs.appendFileSync(path.join(process.env.CLI_WORKER_RECEIPTS,'self5760-'+process.pid+'-'+wt.threadId+'.jsonl'),
    JSON.stringify({at:process.hrtime.bigint().toString(),pid:process.pid,...row})+'\n');
  // Pin each subsequently consumed CommonJS source before its evaluation,
  // independently in the broker and every actual Worker. This helper and its
  // mini-PE dependency are pinned by the parent before process admission.
  const crypto=require('node:crypto'),pinned=new Set();
  for(const extension of ['.js','.json','.node']) {
    const compile=Module._extensions[extension];if(!compile)continue;
    Module._extensions[extension]=function(module,file) {
      if(!pinned.has(file)) {
        const bytes=fs.readFileSync(file);pinned.add(file);
        emit({type:'source-before-evaluation',file,bytes:bytes.length,
          sha256:crypto.createHash('sha256').update(bytes).digest('hex')});
      }
      return compile.apply(this,arguments);
    };
  }
  const load=Module._load,seen=new WeakSet();
  Module._load=function(...args) {
    const result=load.apply(this,args);
    for(const [proto,name] of [[result?.WorkerLink?.prototype,'link'],[result?.ThreadManager?.prototype,'manager']]) {
      if(!proto||seen.has(proto))continue;seen.add(proto);
      if(name==='link') {
        const ask=proto._ask;
        proto._ask=async function(msg,...args) {
          const answer=await ask.call(this,msg,...args);
          if(msg.t==='initGuestThread')emit({type:'guest-init',startAddr:msg.startAddr,worker:this.worker.threadId,endpoint:this.endpointIdentity,slot:this.slot});
          return answer;
        };
      } else {
        const slices=proto.runWorkerSlices,mainYield=proto.checkMainYield,suspend=proto.suspendThread,resume=proto.resumeThread;
        const accepted=new WeakSet(),marks=new WeakMap();let turn=0;
        proto.suspendThread=function(handle) {
          const canonical=(handle>>>0)===0xfffffffe?this._runningThreadHandle:handle;
          const t=this._resolveThreadHandle(canonical),value=suspend.apply(this,arguments);
          if(t?.link&&(value>>>0)===0x80000000)accepted.add(t);
          emit({type:'suspend',handle:handle>>>0,tid:t?.tid+1,value:value>>>0,count:t?.suspendCount,worker:t?.link?.worker.threadId});
          return value;
        };
        proto.resumeThread=function(handle) {
          const t=this._resolveThreadHandle(handle),value=resume.apply(this,arguments);
          emit({type:'resume',handle:handle>>>0,tid:t?.tid+1,value:value>>>0,count:t?.suspendCount,worker:t?.link?.worker.threadId});
          return value;
        };
        const observePark=function(boundary) {
          const e=this.mainInstance.exports;turn++;
          for(const t of this.threads.values()) {
            if(t.tid!==1||!t.link||t.instance||t.state!=='active'||t.inFlight||t.slicePromise||t.freeRunPending||
              t.suspendCount!==1||t.lastYield!==11||!accepted.has(t))continue;
            const prior=marks.get(t),step=e.guest_read32(spec.fields.step);
            const barrier=!prior?'ready':step===2&&!prior.held?'held':null;
            if(!barrier)continue;
            const row={type:'parked-barrier',barrier,boundary,turn,step,tid:t.tid+1,worker:t.link.worker.threadId,
              hasInstance:!!t.instance,inFlight:!!t.inFlight,slicePromise:!!t.slicePromise,freeRunPending:!!t.freeRunPending,
              count:t.suspendCount,eip:t.lastEip,yield:t.lastYield,phase:e.guest_read32(spec.fields.phase),
              once:e.guest_read32(spec.fields.once),slices:t.workerSlices};
            emit(row);marks.set(t,barrier==='ready'?row:{...prior,held:true});
            // Only a separate, owned readiness event is signalled. No target
            // exports, PC/yield edits, count writes or callback injection.
            this.setEvent(e.guest_read32(spec.fields[barrier]));
          }
        };
        proto.runWorkerSlices=async function(...args) {
          const value=await slices.apply(this,args);observePark.call(this,'worker-scheduler');return value;
        };
        // When every secondary is suspended the CLI correctly skips worker
        // dispatch altogether. Its next main-wait scheduler boundary still
        // observes the held record, before an unsignalable finite wait expires.
        proto.checkMainYield=function(...args) {
          observePark.call(this,'main-wait-scheduler');return mainYield.apply(this,args);
        };
      }
    }
    return result;
  };
  const observed=new WeakSet();
  const observe=imports=>{
    const h=imports?.host;if(!h?.log||!h.memory||observed.has(h))return;observed.add(h);
    const log=h.log;h.log=function(ptr,len) {
      const value=log.apply(this,arguments);
      if(len>0&&len<64){const text=Buffer.from(h.memory.buffer,ptr,len).toString('latin1');
        if(/^5760:[A-Za-z]+$/.test(text)){console.log('[5760-public] '+text);emit({type:'public',text});}}
      return value;
    };
  };
  const Instance=WebAssembly.Instance,instantiate=WebAssembly.instantiate;
  WebAssembly.Instance=class extends Instance{constructor(module,imports){observe(imports);super(module,imports);}};
  WebAssembly.instantiate=function(module,imports){observe(imports);return instantiate.call(this,module,imports);};
}
