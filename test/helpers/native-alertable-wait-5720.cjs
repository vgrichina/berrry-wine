'use strict';
const {MiniPe}=require('./mini-pe');
// Authored guest APC/event waits only. No original executable or host input.
function fixture(control='') {
  const p=new MiniPe({imports:{'KERNEL32.dll':['CreateThread','QueueUserAPC','WaitForSingleObject',
    'WaitForSingleObjectEx','CreateEventA','SetEvent','GetCurrentThreadId','GetExitCodeThread',
    'CloseHandle','DuplicateHandle','ResetEvent','OutputDebugStringA','ExitThread','ExitProcess']}});
  const names=['thread','alias','tid','code','count','phase','event','ready','done','guard','guardReady','blocked','probe','sentinel'];
  const state=p.data('state',names.length*4),s=Object.fromEntries(names.map((n,i)=>[n,state+4*i]));
  const mem=at=>({at}),call=(name,args=[])=>{for(const a of [...args].reverse())a?.at?p.pushMem(a.at):p.push(a);p.callImport(name);};
  const eq=n=>{p.cmpEax(n);p.jnz('fail');},word=(a,n)=>{p.loadEax(a);eq(n);};
  const store=(a,n)=>{p.movEax(n);p.storeEax(a);};
  const note=t=>call('OutputDebugStringA',[p.data('note'+t,'5720:'+t)]);
  const wait=(a,ms=200,alert=false,result=0)=>{call(alert?'WaitForSingleObjectEx':'WaitForSingleObject',
    alert?[mem(a),ms,1]:[mem(a),ms]);eq(result);};
  const set=a=>{call('SetEvent',[mem(a)]);eq(1);};
  const queue=data=>{p.push(data);p.pushMem(s.alias);p.pushLabel('callback');p.callImport('QueueUserAPC');eq(1);};
  p.label('entry');call('GetCurrentThreadId');eq(1);
  for(const key of ['event','ready','done','guard','guardReady','blocked','probe']) {
    call('CreateEventA',[0,1,0,0]);p.testEax();p.jz('fail');p.storeEax(s[key]);
  }
  p.push(s.tid);p.push(0);p.push(0);p.pushLabel('target');p.push(0);p.push(0);p.callImport('CreateThread');
  p.testEax();p.jz('fail');p.storeEax(s.thread);word(s.tid,2);
  call('DuplicateHandle',[-1,mem(s.thread),-1,s.alias,0,0,2]);eq(1);
  wait(s.ready);word(s.count,0);word(s.phase,0);
  if(control!=='omitted')queue(0x572011);
  if(control==='duplicate')queue(0x572011);
  wait(s.done);word(s.count,1);word(s.phase,1);
  // The target has already proved TIMEOUT on the owned event before done.
  set(s.event);wait(s.guardReady);word(s.count,1);word(s.phase,2);
  queue(0x572022);wait(s.blocked);word(s.count,1);word(s.phase,2);
  set(s.guard);wait(s.thread);call('GetExitCodeThread',[mem(s.thread),s.code]);eq(1);word(s.code,12);
  word(s.count,2);word(s.phase,3);
  // Manual reset state persists through both successful target waits.
  wait(s.event,0);wait(s.guard,0);
  for(const key of ['alias','thread','event','ready','done','guard','guardReady','blocked','probe']) {
    call('CloseHandle',[mem(s[key])]);eq(1);
  }
  note('PASS');call('ExitProcess',[37]);
  p.label('target');call('GetCurrentThreadId');eq(2);
  // Sentinel below the public wait frame checks argument/callback stack cleanup.
  p.push(0x5720cafe);p._b(0x89,0xe0);p.storeEax(s.sentinel);
  wait(s.event,100000,true,control==='wrongreturn'?0:0xc0);
  p._b(0x58);eq(0x5720cafe);
  word(s.count,1);wait(s.event,0,false,0x102);store(s.phase,1);set(s.done);
  wait(s.event,100000,true);word(s.count,1);
  if(control==='consumption'){call('ResetEvent',[mem(s.event)]);eq(1);}
  wait(s.event,0);store(s.phase,2);
  wait(s.guard,100000);word(s.count,1);wait(s.guard,0);
  wait(s.probe,100000,true,0xc0);word(s.count,2);wait(s.probe,0,false,0x102);
  store(s.phase,3);call('ExitThread',[12]);
  p.label('callback');call('GetCurrentThreadId');eq(control==='wrongtid'?1:2);
  p._b(0x8b,0x44,0x24,4);p.cmpEax(0x572011);p.jnz('second');word(s.count,0);
  if(control==='prematuresignal')set(s.event);
  if(control==='continuation'){p.loadEax(s.sentinel);p._b(0xc7,0x00);p._d(0x5720caff);}
  p.jmp('record');p.label('second');eq(0x572022);word(s.count,1);
  p.label('record');p.incMem(s.count);note('callback');p.ret(4);
  p.label('fail');note('FAIL');call('ExitProcess',[254]);
  const codeAt=(p.dataCursor+15)&~15,bytes=p.build('entry');
  return {bytes,fields:s,entries:{target:0x401000+codeAt+p.labels.get('target')}};
}
module.exports={fixture};

// Observation releases ordinary guest readiness events only after an actual
// native parked-wait record exists. It never completes the target wait, calls
// an APC export, changes a yield, or writes event/APC private state.
if(process.env.ALERT5720_OBSERVE) {
  const fs=require('node:fs'),path=require('node:path'),wt=require('node:worker_threads'),Module=require('node:module');
  const spec=JSON.parse(fs.readFileSync(process.env.ALERT5720_SPEC));
  const emit=row=>fs.appendFileSync(path.join(process.env.CLI_WORKER_RECEIPTS,'alert5720-'+process.pid+'-'+wt.threadId+'.jsonl'),
    JSON.stringify({at:process.hrtime.bigint().toString(),pid:process.pid,...row})+'\n');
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
          if(msg.t==='callExport'&&msg.name==='apc_wake_wait')emit({type:'wake-wait',worker:this.worker.threadId,value:answer.value});
          return answer;
        };
      } else {
        const slices=proto.runWorkerSlices,alert=proto.alertThread;
        const sent=new WeakMap(),alerted=new WeakSet();
        proto.runWorkerSlices=async function(...args) {
          const result=await slices.apply(this,args),e=this.mainInstance.exports;
          for(const t of this.threads.values()) {
            if(t.tid!==1||!t.link||t.instance||t.state!=='active'||!t.parkedWait||t.inFlight)continue;
            let marks=sent.get(t);if(!marks){marks=new Set();sent.set(t,marks);}
            const r=t.parkedWait;
            for(const [object,barrier,bytes] of [['event','ready',16],['guard','guardReady',12],['guard','blocked',12]]) {
              if(marks.has(barrier)||r.waitHandle!==(e.guest_read32(spec.fields[object])>>>0)||r.waitStackBytes!==bytes)continue;
              if(barrier==='blocked'&&!alerted.has(t))continue;
              if(barrier==='blocked'&&!marks.has('guardReady'))continue;
              marks.add(barrier);emit({type:'parked-barrier',barrier,tid:t.tid+1,worker:t.link.worker.threadId,
                wait:r,pending:t.userApcAlertPending||false,hasInstance:!!t.instance});
              this.setEvent(e.guest_read32(spec.fields[barrier]));
            }
          }
          return result;
        };
        proto.alertThread=function(tid) {
          const t=this._resolveCurrentThread(tid);emit({type:'alert',tid,worker:t?.link?.worker.threadId,wait:t?.parkedWait,hasInstance:!!t?.instance});
          if(t?.parkedWait?.waitStackBytes===12)alerted.add(t);
          return alert.apply(this,arguments);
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
        if(/^5720:[A-Za-z]+$/.test(text)){console.log('[5720-public] '+text);emit({type:'public',text});}}
      return value;
    };
  };
  const Instance=WebAssembly.Instance,instantiate=WebAssembly.instantiate;
  WebAssembly.Instance=class extends Instance{constructor(module,imports){observe(imports);super(module,imports);}};
  WebAssembly.instantiate=function(module,imports){observe(imports);return instantiate.call(this,module,imports);};
}
