'use strict';
const {MiniPe}=require('./mini-pe');
// Independent Windows 98 guest APC/wait fixture; all timing is barrier ordered.
function fixture(control='') {
  const p=new MiniPe({imports:{'KERNEL32.dll':['CreateThread','QueueUserAPC','WaitForSingleObject',
    'WaitForSingleObjectEx','CreateEventA','SetEvent','GetCurrentThreadId','GetExitCodeThread',
    'CloseHandle','DuplicateHandle','OutputDebugStringA','ExitThread','ExitProcess','SleepEx']}});
  const names=['ready','checked2','checked3','roleReady','deferred','roleChecked'];
  for(const i of [2,3])for(const k of ['thread','alias','tid','code','count','phase','event','done','guard','roleDone','probe','finish','sentinel','callbackTID','callbackData'])names.push(k+i);
  const base=p.data('state',names.length*4),s=Object.fromEntries(names.map((n,i)=>[n,base+4*i]));
  const mem=at=>({at}),call=(name,args=[])=>{for(const a of [...args].reverse())a?.at?p.pushMem(a.at):p.push(a);p.callImport(name);};
  const eq=n=>{p.cmpEax(n);p.jnz('fail');},word=(a,n)=>{p.loadEax(a);eq(n);};
  const store=(a,n)=>{p.movEax(n);p.storeEax(a);};
  const note=t=>call('OutputDebugStringA',[p.data('note'+t,'5732:'+t)]);
  const wait=(a,ms=200,alert=false,result=0)=>{call(alert?'WaitForSingleObjectEx':'WaitForSingleObject',alert?[mem(a),ms,1]:[mem(a),ms]);eq(result);};
  const set=a=>{call('SetEvent',[mem(a)]);eq(1);};
  const sentinel=i=>{p.loadEax(s['sentinel'+i]);p._b(0x8b,0x00);eq(0x5730cafe+i);};
  const queue=(i,round)=>{p.push(control==='wrongdata'&&i===2&&round===1?0xbad:0x573000+i*16+round);
    if(control==='stolenmain'&&i===2&&round===1)p.push(-2);else p.pushMem(s['alias'+(control==='wronghandle'&&i===2&&round===1?3:i)]);
    p.pushLabel('callback'+i);p.callImport('QueueUserAPC');eq(1);};
  p.label('entry');call('GetCurrentThreadId');eq(1);
  const events=['ready','checked2','checked3','roleReady','deferred','roleChecked'];
  for(const i of [2,3])for(const k of ['event','done','guard','roleDone','probe','finish'])events.push(k+i);
  for(const k of events){call('CreateEventA',[0,1,0,0]);p.testEax();p.jz('fail');p.storeEax(s[k]);}
  for(const i of [2,3]){
    p.push(s['tid'+i]);p.push(0);p.push(0);p.pushLabel('target'+i);p.push(0);p.push(0);p.callImport('CreateThread');
    p.testEax();p.jz('fail');p.storeEax(s['thread'+i]);word(s['tid'+i],i);
    call('DuplicateHandle',[-1,mem(s['thread'+i]),-1,s['alias'+i],0,0,2]);eq(1);
  }
  wait(s.ready);word(s.count2,0);word(s.count3,0);
  if(control!=='omitted')queue(2,1);
  if(control==='duplicate')queue(2,1);
  if(control==='stolenmain'){call('SleepEx',[0,1]);eq(0);}
  wait(s.done2);wait(s.checked2);word(s.phase2,1);word(s.phase3,0);word(s.count2,1);word(s.count3,0);
  wait(s.event2,0,false,0x102);wait(s.event3,0,false,0x102);sentinel(2);sentinel(3);
  queue(3,1);wait(s.done3);wait(s.checked3);word(s.count2,1);word(s.count3,1);word(s.phase2,1);word(s.phase3,1);
  for(const i of [2,3]){wait(s['event'+i],0,false,0x102);sentinel(i);set(s['event'+i]);}
  wait(s.roleReady);word(s.phase2,2);word(s.phase3,2);
  queue(2,2);wait(s.deferred);word(s.count2,1);word(s.count3,1);word(s.phase2,2);
  queue(3,2);wait(s.roleDone3);wait(s.roleChecked);word(s.count2,1);word(s.phase2,2);word(s.count3,2);
  wait(s.guard2,0,false,0x102);wait(s.guard3,0,false,0x102);sentinel(2);sentinel(3);
  set(s.guard3);set(s.guard2);wait(s.roleDone2);word(s.count2,2);word(s.phase2,3);
  for(const i of [2,3])set(s['finish'+i]);
  for(const i of [2,3]){wait(s['thread'+i]);call('GetExitCodeThread',[mem(s['thread'+i]),s['code'+i]]);eq(1);
    word(s['code'+i],10+i);word(s['count'+i],2);word(s['phase'+i],3);wait(s['event'+i],0);wait(s['guard'+i],0);}
  for(const k of [...events,'alias2','alias3','thread2','thread3']){call('CloseHandle',[mem(s[k])]);eq(1);}
  note('PASS');call('ExitProcess',[37]);
  for(const i of [2,3]){
    p.label('target'+i);call('GetCurrentThreadId');eq(i);
    p.push(0x5730cafe+i);p._b(0x89,0xe0);p.storeEax(s['sentinel'+i]);
    wait(s['event'+i],100000,true,0xc0);sentinel(i);word(s['count'+i],1);wait(s['event'+i],0,false,0x102);
    store(s['phase'+i],1);set(s['done'+i]);wait(s['event'+i],100000,true);sentinel(i);word(s['count'+i],1);wait(s['event'+i],0);
    store(s['phase'+i],2);
    if(i===2){
      wait(s.guard2,100000);sentinel(2);word(s.count2,1);wait(s.guard2,0);
      wait(s.probe2,100000,true,0xc0);sentinel(2);word(s.count2,2);wait(s.probe2,0,false,0x102);
      store(s.phase2,3);set(s.roleDone2);
    }else{
      wait(s.guard3,100000,true,0xc0);sentinel(3);word(s.count3,2);wait(s.guard3,0,false,0x102);set(s.roleDone3);
      wait(s.guard3,100000,true);sentinel(3);word(s.count3,2);wait(s.guard3,0);store(s.phase3,3);
    }
    wait(s['finish'+i],100000);sentinel(i);p._b(0x58);eq(0x5730cafe+i);word(s['count'+i],2);call('ExitThread',[10+i]);
    p.label('callback'+i);call('GetCurrentThreadId');p.storeEax(s['callbackTID'+i]);eq(control==='wrongtid'&&i===2?3:i);
    p._b(0x8b,0x44,0x24,4);p.storeEax(s['callbackData'+i]);p.cmpEax(0x573000+i*16+1);p.jnz('second'+i);word(s['count'+i],0);p.jmp('record'+i);
    p.label('second'+i);eq(0x573000+i*16+2);word(s['count'+i],1);
    p.label('record'+i);
    if(i===2&&control==='otherevent')set(s.event3);
    if(i===2&&control==='othersentinel'){p.loadEax(s.sentinel3);p._b(0xc7,0x00);p._d(0xbad);}
    sentinel(i);p.incMem(s['count'+i]);note('callback'+i);p.ret(4);
  }
  p.label('fail');note('FAIL');call('ExitProcess',[254]);
  const codeAt=(p.dataCursor+15)&~15,bytes=p.build('entry');
  return {bytes,fields:s,entries:Object.fromEntries([2,3].map(i=>['target'+i,0x401000+codeAt+p.labels.get('target'+i)]))};
}
module.exports={fixture};

if(process.env.ISO5732_OBSERVE){
  const fs=require('node:fs'),path=require('node:path'),wt=require('node:worker_threads'),Module=require('node:module');
  const spec=JSON.parse(fs.readFileSync(process.env.ISO5732_SPEC));
  const emit=row=>fs.appendFileSync(path.join(process.env.CLI_WORKER_RECEIPTS,'iso5732-'+process.pid+'-'+wt.threadId+'.jsonl'),
    JSON.stringify({at:process.hrtime.bigint().toString(),pid:process.pid,...row})+'\n');
  if(wt.isMainThread)process.once('exit',()=>emit({type:'process-memory',highWaterKiB:Number(fs.readFileSync('/proc/self/status','utf8').match(/^VmHWM:\s+(\d+)/m)?.[1])}));
  const load=Module._load,seen=new WeakSet();
  Module._load=function(...args){
    const result=load.apply(this,args);
    for(const [proto,name] of [[result?.WorkerLink?.prototype,'link'],[result?.ThreadManager?.prototype,'manager']]){
      if(!proto||seen.has(proto))continue;seen.add(proto);
      if(name==='link'){
        const ask=proto._ask;proto._ask=async function(msg,...args){const answer=await ask.call(this,msg,...args);
          if(msg.t==='initGuestThread')emit({type:'guest-init',startAddr:msg.startAddr,worker:this.worker.threadId,endpoint:this.endpointIdentity,slot:this.slot});
          if(msg.t==='callExport'&&msg.name==='apc_wake_wait')emit({type:'wake-wait',worker:this.worker.threadId,value:answer.value});return answer;};
      }else{
        const slices=proto.runWorkerSlices,alert=proto.alertThread,marks=new WeakMap(),deferred=new WeakSet();let turn=0;
        proto.alertThread=function(tid){const t=this._resolveCurrentThread(tid);emit({type:'alert',tid,worker:t?.link?.worker.threadId,wait:t?.parkedWait});
          if(t?.tid===1&&t.parkedWait?.waitStackBytes===12)deferred.add(t);return alert.apply(this,arguments);};
        proto.runWorkerSlices=async function(...args){
          const value=await slices.apply(this,args);turn++;const e=this.mainInstance.exports,read=k=>e.guest_read32(spec.fields[k])>>>0;
          let state=marks.get(this);if(!state){state={sent:new Set(),eligible:{}};marks.set(this,state);}
          const ts=[...this.threads.values()],t2=ts.find(t=>t.tid===1),t3=ts.find(t=>t.tid===2);
          const parked=(t,k,bytes)=>t?.state==='active'&&t.link&&!t.instance&&!t.inFlight&&t.parkedWait?.waitHandle===read(k)&&t.parkedWait.waitStackBytes===bytes;
          const publicState=()=>Object.fromEntries(['phase2','phase3','count2','count3','event2','event3','guard2','guard3','sentinel2','sentinel3','callbackTID2','callbackTID3','callbackData2','callbackData3'].map(k=>[k,read(k)]));
          const checks={
            ready:parked(t2,'event2',16)&&parked(t3,'event3',16)&&read('phase2')===0&&read('phase3')===0,
            checked2:parked(t2,'event2',16)&&parked(t3,'event3',16)&&read('phase2')===1&&read('phase3')===0,
            checked3:parked(t2,'event2',16)&&parked(t3,'event3',16)&&read('phase2')===1&&read('phase3')===1,
            roleReady:parked(t2,'guard2',12)&&parked(t3,'guard3',16)&&read('phase2')===2&&read('phase3')===2,
            deferred:parked(t2,'guard2',12)&&parked(t3,'guard3',16)&&read('count2')===1&&deferred.has(t2),
            roleChecked:parked(t2,'guard2',12)&&parked(t3,'guard3',16)&&read('count2')===1&&read('count3')===2,
          };
          for(const [barrier,ok] of Object.entries(checks)){
            if(state.sent.has(barrier))continue;
            if(!ok){delete state.eligible[barrier];continue;}
            // Require a second completed scheduler turn with the same predicate.
            if(!state.eligible[barrier]){state.eligible[barrier]=turn;continue;}
            if(turn<=state.eligible[barrier])continue;
            state.sent.add(barrier);emit({type:'parked-barrier',barrier,turn,firstTurn:state.eligible[barrier],public:publicState(),
              memory:{shared:this.memory.buffer instanceof SharedArrayBuffer,bytes:this.memory.buffer.byteLength,rss:process.memoryUsage().rss,
                highWaterKiB:Number(fs.readFileSync('/proc/self/status','utf8').match(/^VmHWM:\s+(\d+)/m)?.[1])},
              targets:[t2,t3].map(t=>({tid:t.tid+1,worker:t.link.worker.threadId,hasInstance:!!t.instance,wait:{...t.parkedWait},pending:!!t.userApcAlertPending}))});
            this.setEvent(read(barrier));
          }
          return value;
        };
      }
    }
    return result;
  };
  const observed=new WeakSet(),observe=imports=>{const h=imports?.host;if(!h?.log||!h.memory||observed.has(h))return;observed.add(h);
    const log=h.log;h.log=function(ptr,len){const value=log.apply(this,arguments);if(len>0&&len<64){const text=Buffer.from(h.memory.buffer,ptr,len).toString('latin1');
      if(/^5732:[A-Za-z0-9]+$/.test(text)){console.log('[5732-public] '+text);emit({type:'public',text});}}return value;};};
  const Instance=WebAssembly.Instance,instantiate=WebAssembly.instantiate;
  WebAssembly.Instance=class extends Instance{constructor(module,imports){observe(imports);super(module,imports);}};
  WebAssembly.instantiate=function(module,imports){observe(imports);return instantiate.call(this,module,imports);};
}
