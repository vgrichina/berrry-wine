'use strict';
const {MiniPe}=require('./mini-pe');
// Private authored PE; each public barrier has a single writer. No heap API.
function fixture(control='') {
  const p=new MiniPe({imports:{'KERNEL32.dll':['CreateThread','QueueUserAPC','SleepEx',
    'WaitForSingleObject','WaitForSingleObjectEx','CreateEventA','SetEvent','GetCurrentThreadId',
    'GetExitCodeThread','CloseHandle','DuplicateHandle','GetLastError','OutputDebugStringA','ExitThread','ExitProcess']}});
  const names=['thread','alias','old','tid','code','count','oldWrite','step','ready','go','park','done','oldReady','oldGo','joined1','joined2','keeper','keepDone','newReady','newGo'];
  const state=p.data('state',names.length*4),s=Object.fromEntries(names.map((n,i)=>[n,state+4*i]));
  const mem=at=>({at}),call=(name,args=[])=>{for(const a of [...args].reverse())a?.at?p.pushMem(a.at):p.push(a);p.callImport(name);};
  const eq=n=>{p.cmpEax(n);p.jnz('fail');},word=(a,n)=>{p.loadEax(a);eq(n);};
  const store=(a,n)=>{p.movEax(n);p.storeEax(a);};
  const note=t=>call('OutputDebugStringA',[p.data('note'+t,'5708:'+t)]);
  const wait=(a,ms=1000,alert=false)=>{call(alert?'WaitForSingleObjectEx':'WaitForSingleObject',alert?[mem(a),ms,1]:[mem(a),ms]);eq(0);};
  const set=a=>{call('SetEvent',[mem(a)]);eq(1);};
  const create=label=>{p.push(s.tid);p.push(0);p.push(0);p.pushLabel(label);p.push(0);p.push(0);p.callImport('CreateThread');p.testEax();p.jz('fail');p.storeEax(s.thread);word(s.tid,2);};
  const queue=(h,data,label='callback',ok=1)=>{p.push(data);p.pushMem(h);p.pushLabel(label);p.callImport('QueueUserAPC');eq(ok);if(ok===1){call('GetLastError');eq(0);}};
  const joined=code=>{wait(s.thread);call('GetExitCodeThread',[mem(s.thread),s.code]);eq(1);word(s.code,code);};
  p.label('entry');call('GetCurrentThreadId');eq(1);
  for(const key of ['ready','go','park','done','oldReady','oldGo','joined1','joined2','keepDone','newReady','newGo']){call('CreateEventA',[0,1,0,0]);p.testEax();p.jz('fail');p.storeEax(s[key]);}
  store(s.step,1);create('target');wait(s.ready);
  p.push(s.tid);p.push(0);p.push(0);p.pushLabel('keeper');p.push(0);p.push(0);p.callImport('CreateThread');p.testEax();p.jz('fail');p.storeEax(s.keeper);word(s.tid,3);
  call('DuplicateHandle',[-1,mem(s.thread),-1,s.alias,0,0,2]);eq(1);
  queue(s.thread,control==='fifo'?0x22:0x11);if(control!=='omitted')queue(s.alias,control==='wrongdata'?0x23:0x22);
  if(control==='duplicate')queue(s.thread,0x22);
  call('SleepEx',[0,1]);eq(0);word(s.count,0);set(s.go);wait(s.park);
  store(s.step,2);queue(s.thread,0x33);wait(s.done,1000,true);store(s.step,21);joined(12);store(s.step,22);wait(s.joined1);store(s.step,23);
  word(s.count,3);call('CloseHandle',[mem(s.alias)]);eq(1);call('CloseHandle',[mem(s.thread)]);eq(1);
  store(s.step,3);create('retiring');wait(s.oldReady);queue(s.thread,0x99,'oldcallback');
  p.loadEax(s.thread);p.storeEax(s.old);set(s.oldGo);joined(13);wait(s.joined2);
  call('CloseHandle',[mem(s.thread)]);eq(1);
  store(s.step,4);create('replacement');wait(s.newReady);queue(s.old,0x99,'oldcallback',control==='stalehandle'?1:0);call('GetLastError');eq(6);
  if(control==='retired')queue(s.thread,0x99,'oldcallback');queue(s.thread,0x44,'newcallback');set(s.newGo);joined(14);word(s.count,4);word(s.oldWrite,0);
  set(s.keepDone);wait(s.keeper);note('PASS');call('ExitProcess',[37]);
  p.label('keeper');wait(s.keepDone,10000);call('ExitThread',[15]);
  p.label('target');call('GetCurrentThreadId');eq(2);set(s.ready);call('SleepEx',[25,0]);eq(0);word(s.count,0);wait(s.go);word(s.count,0);
  call('SleepEx',[0,1]);eq(0xc0);word(s.count,2);call('SleepEx',[0,1]);eq(0);word(s.count,2);
  set(s.park);call('SleepEx',[100000,1]);eq(0xc0);word(s.count,3);set(s.done);call('ExitThread',[12]);
  p.label('retiring');set(s.oldReady);wait(s.oldGo);word(s.oldWrite,0);call('ExitThread',[13]);
  p.label('replacement');word(s.oldWrite,0);set(s.newReady);wait(s.newGo);
  // New queue can arrive before this wait; stale retired queue must stay absent.
  call('SleepEx',[100000,1]);eq(0xc0);word(s.count,4);word(s.oldWrite,0);call('SleepEx',[0,1]);eq(0);call('ExitThread',[14]);
  p.label('callback');call('GetCurrentThreadId');eq(control==='wrongthread'?1:2);
  p._b(0x8b,0x44,0x24,4);p.cmpEax(0x11);p.jz('first');p.cmpEax(0x22);p.jz('second');eq(0x33);word(s.count,2);p.jmp('record');
  p.label('first');word(s.count,0);p.jmp('record');p.label('second');word(s.count,1);
  p.label('record');p.incMem(s.count);note('callback');p.ret(4);
  p.label('newcallback');call('GetCurrentThreadId');eq(2);p._b(0x8b,0x44,0x24,4);eq(0x44);word(s.count,3);p.incMem(s.count);note('newcallback');p.ret(4);
  p.label('oldcallback');store(s.oldWrite,0xbad05708);p.jmp('fail');
  p.label('fail');note('FAIL');call('ExitProcess',[254]);
  const codeAt=(p.dataCursor+15)&~15,bytes=p.build('entry');
  return {bytes,fields:s,entries:Object.fromEntries(['target','keeper','retiring','replacement'].map(n=>[n,0x401000+codeAt+p.labels.get(n)]))};
}
module.exports={fixture};

// Observe real transport and private sleep queries. The only active test seam
// is a retirement event: after the public thread wait, join the production
// dropThread promise and signal the guest's ordinary event. This prevents a
// fast synthetic batch clock from outrunning native termination. It neither
// delays nor alters queue publication, target wakeup or callback execution.
if (process.env.APC5708_OBSERVE) {
  const fs=require('node:fs'),path=require('node:path'),wt=require('node:worker_threads'),Module=require('node:module');
  const emit=row=>fs.appendFileSync(path.join(process.env.CLI_WORKER_RECEIPTS,
    'apc5708-'+process.pid+'-'+wt.threadId+'.jsonl'),
    JSON.stringify({at:process.hrtime.bigint().toString(),pid:process.pid,...row})+'\n');
  const spec=JSON.parse(fs.readFileSync(process.env.APC5708_SPEC));
  const load=Module._load,seen=new WeakSet(),retirements=new Map();
  Module._load=function(...args) {
    const result=load.apply(this,args);
    for (const [proto,name] of [[result?.WorkerLink?.prototype,'link'],
      [result?.ThreadManager?.prototype,'manager'],[result?.GuestThreadHost?.prototype,'backend']]) {
      if (!proto||seen.has(proto)) continue;
      seen.add(proto);
      if (name==='link') {
        const ask=proto._ask;
        proto._ask=async function(msg,...args) {
          const answer=await ask.call(this,msg,...args);
          if (msg.t==='callExport'&&msg.name==='apc_alertable_sleeping')
            emit({type:'private-sleep-query',worker:this.worker.threadId,value:answer.value});
          if (msg.t==='initGuestThread') {
            this.apc5708Ordinal=msg.startAddr===spec.entries.target?1:msg.startAddr===spec.entries.retiring?2:0;
            emit({type:'guest-init',startAddr:msg.startAddr,worker:this.worker.threadId,
              endpoint:this.endpointIdentity,slot:this.slot});
          }
          return answer;
        };
      } else if (name==='backend') {
        const drop=proto.dropThread,done=new WeakSet();
        proto.dropThread=function(link) {
          const worker=link.worker?.threadId;
          const retirement=drop.call(this,link).then(value=>{
            if (link._retirementComplete&&!done.has(link)) {
              done.add(link);
              const field=spec.fields['joined'+link.apc5708Ordinal];
              if (field) {
                const tm=this.threadManager;
                tm.setEvent(tm.mainInstance.exports.guest_read32(field));
                emit({type:'retirement-barrier',worker,ordinal:link.apc5708Ordinal});
              }
            }
            return value;
          });
          if (link.apc5708Ordinal) retirements.set(link.apc5708Ordinal,retirement);
          return retirement;
        };
      } else {
        const target=proto.threadApcTarget,slices=proto.runWorkerSlices,alert=proto.alertThread;
        proto.threadApcTarget=function(h,tid) {
          const value=target.apply(this,arguments);
          emit({type:'public-handle-target',handle:h>>>0,caller:tid,target:value});
          return value;
        };
        proto.runWorkerSlices=async function(...args) {
          const e=this.mainInstance.exports;
          if (e.get_yield_reason()===1) {
            const h=e.get_wait_handle()>>>0;
            for (const n of [1,2])
              if (h===(e.guest_read32(spec.fields['joined'+n])>>>0)&&retirements.has(n))
                await retirements.get(n);
          }
          return slices.apply(this,args);
        };
        proto.alertThread=function(tid) {
          const t=this._resolveCurrentThread(tid);
          emit({type:'alert',tid,sleepUntil:t?.sleepUntil,localSleepUntil:t?.localSleepUntil,
            hasInstance:!!t?.instance,worker:t?.link?.worker?.threadId});
          return alert.apply(this,arguments);
        };
      }
    }
    return result;
  };
  const observed=new WeakSet();
  const observe=imports=>{
    const h=imports?.host;
    if (!h?.log||!h.memory||observed.has(h)) return;
    observed.add(h);
    const log=h.log;
    h.log=function(ptr,len) {
      const value=log.apply(this,arguments);
      if (len>0&&len<64) {
        const text=Buffer.from(h.memory.buffer,ptr,len).toString('latin1');
        if (/^5708:[A-Za-z]+$/.test(text)) {
          console.log('[5708-public] '+text);
          emit({type:'public',text});
        }
      }
      return value;
    };
  };
  const Instance=WebAssembly.Instance,instantiate=WebAssembly.instantiate;
  WebAssembly.Instance=class extends Instance {
    constructor(module,imports) {observe(imports);super(module,imports);}
  };
  WebAssembly.instantiate=function(module,imports) {
    observe(imports);return instantiate.call(this,module,imports);
  };
}
