'use strict';
const {MiniPe}=require('./mini-pe');

// Independent PE: only public guest calls change thread state or handles.
function fixture(control='') {
  const p=new MiniPe({imports:{'KERNEL32.dll':['CreateThread','GetCurrentThread',
    'GetCurrentThreadId','SuspendThread','ResumeThread','DuplicateHandle',
    'WaitForSingleObject','GetExitCodeThread','CloseHandle','OutputDebugStringA',
    'ExitThread','ExitProcess']}});
  const names=['thread','alias','temporary','tid','held','heldTid','code','bad',
    'mainPrevious','first','second','progress','beforeTid','afterTid','frame'];
  const state=p.data('state',names.length*4),s=Object.fromEntries(names.map((n,i)=>[n,state+4*i]));
  const mem=at=>({at}),call=(name,args=[])=>{for(const a of [...args].reverse())a?.at?p.pushMem(a.at):p.push(a);p.callImport(name);};
  const store=(at,value)=>{p.movEax(value);p.storeEax(at);};let serial=0;
  const equal=value=>{const ok='ok'+serial++;p.cmpEax(value);p.jz(ok);store(s.bad,1);p.label(ok);};
  const word=(at,value)=>{p.loadEax(at);equal(value);};
  const note=text=>call('OutputDebugStringA',[p.data('note'+text,'5792:'+text)]);
  const create=(label,handle,tid)=>{p.push(tid);p.push(4);p.push(0);p.pushLabel(label);p.push(0);p.push(0);p.callImport('CreateThread');p.storeEax(handle);};
  const wait=at=>{call('WaitForSingleObject',[mem(at),1000]);equal(0);};
  p.label('entry');call('GetCurrentThreadId');equal(1);
  call('GetCurrentThread');p.pushEax();p.callImport('ResumeThread');p.storeEax(s.mainPrevious);equal(0);
  create('target',s.thread,s.tid);word(s.tid,2);
  create('held',s.held,s.heldTid);word(s.heldTid,3);
  call('SuspendThread',[mem(s.held)]);equal(1);
  call('ResumeThread',[mem(s.thread)]);equal(1);wait(s.thread);
  word(s.first,0);word(s.second,0);word(s.progress,2);word(s.beforeTid,2);word(s.afterTid,2);
  for(const name of ['thread','alias']){wait(s[name]);call('GetExitCodeThread',[mem(s[name]),s.code]);equal(1);word(s.code,12);}
  call('GetExitCodeThread',[mem(s.temporary),s.code]);equal(control==='closedalias'?1:0);
  // This independent public count stays two throughout both self-resumes.
  call('ResumeThread',[mem(s.held)]);equal(2);call('ResumeThread',[mem(s.held)]);equal(1);
  wait(s.held);call('GetExitCodeThread',[mem(s.held),s.code]);equal(1);word(s.code,13);
  call('GetCurrentThreadId');equal(1);
  for(const name of ['alias','thread','held']){call('CloseHandle',[mem(s[name])]);equal(1);}
  p.loadEax(s.bad);p.testEax();p.jnz('failed');note('PASS');call('ExitProcess',[37]);
  p.label('failed');note('FAIL');call('ExitProcess',[254]);
  p.label('target');call('GetCurrentThreadId');p.storeEax(s.beforeTid);equal(2);
  // Both invocations use precisely the same wrapper/call instruction and
  // distinct caller stack sentinels. Check ESP as well as sentinel contents.
  p._b(0x89,0xe0);p.storeEax(s.frame);
  for(const [index,sentinel] of [[0,0x5792cafe],[1,0x5792beef]]) {
    if(index===1){
      call('GetCurrentThread');p.storeEax(s.temporary);
      call('DuplicateHandle',[-1,mem(s.temporary),-1,s.alias,0,0,2]);equal(1);
      call('GetExitCodeThread',[mem(s.alias),s.code]);equal(1);word(s.code,259);
      call('DuplicateHandle',[-1,mem(s.temporary),-1,s.temporary,0,0,2]);equal(1);
      call('CloseHandle',[mem(s.temporary)]);equal(1);
    }
    p.push(control==='sentinel'&&index===1?sentinel+1:sentinel);p.call('selfResume');
    p.storeEax(index?s.second:s.first);equal(control==='previous'&&index===1?1:0);
    p._b(0x58);equal(sentinel);
    p._b(0x89,0xe0,0x3b,0x05);p._d(s.frame);
    const ok='frame'+index;p.jz(ok);store(s.bad,1);p.label(ok);
    call('GetCurrentThreadId');p.storeEax(s.afterTid);equal(control==='tid'&&index===1?1:2);
    p.incMem(s.progress);if(control==='progress'&&index===1)p.incMem(s.progress);
  }
  call('ExitThread',[12]);
  p.label('selfResume');call('GetCurrentThread');p.pushEax();p.callImport('ResumeThread');p.ret();
  p.label('held');call('GetCurrentThreadId');equal(3);call('ExitThread',[13]);
  const codeAt=(p.dataCursor+15)&~15,bytes=p.build('entry');
  return {bytes,control,fields:s,entries:Object.fromEntries(['target','held'].map(n=>[n,0x401000+codeAt+p.labels.get(n)]))};
}
module.exports={fixture};

if(process.env.SELF5792_OBSERVE) {
  const fs=require('node:fs'),path=require('node:path'),wt=require('node:worker_threads'),Module=require('node:module'),crypto=require('node:crypto');
  const emit=row=>fs.appendFileSync(path.join(process.env.CLI_WORKER_RECEIPTS,'self5792-'+process.pid+'-'+wt.threadId+'.jsonl'),
    JSON.stringify({at:process.hrtime.bigint().toString(),pid:process.pid,...row})+'\n');
  const pinned=new Set();
  for(const ext of ['.js','.json','.node']) {
    const compile=Module._extensions[ext];if(!compile)continue;
    Module._extensions[ext]=function(module,file) {
      if(!pinned.has(file)){const bytes=fs.readFileSync(file);pinned.add(file);emit({type:'source-before-evaluation',file,bytes:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});}
      return compile.apply(this,arguments);
    };
  }
  const load=Module._load,seen=new WeakSet();
  Module._load=function(...args) {
    const result=load.apply(this,args);
    for(const [proto,name] of [[result?.WorkerLink?.prototype,'link'],[result?.ThreadManager?.prototype,'manager']]) {
      if(!proto||seen.has(proto))continue;seen.add(proto);
      if(name==='link') {
        const ask=proto._ask;proto._ask=async function(msg,...args) {
          const answer=await ask.call(this,msg,...args);
          if(msg.t==='initGuestThread')emit({type:'guest-init',startAddr:msg.startAddr,worker:this.worker.threadId,endpoint:this.endpointIdentity,slot:this.slot});
          return answer;
        };
      } else {
        const resume=proto.resumeThread;
        proto.resumeThread=function(handle) {
          const snapshot=()=>({next:this._nextHandle,aliases:this._threadHandleAliases.size,
            running:this._runningThreadHandle||0,mainCount:this._mainThreadState.suspendCount,
            threads:[...this.threads.values(),...this._pendingThreads].map(t=>({tid:t.tid+1,count:t.suspendCount,worker:t.link?.worker.threadId||null,hasInstance:!!t.instance}))});
          const before=snapshot(),value=resume.apply(this,arguments),after=snapshot();
          emit({type:'resume',handle:handle>>>0,value:value>>>0,before,after});return value;
        };
      }
    }
    return result;
  };
  const observed=new WeakSet(),observe=imports=>{
    const h=imports?.host;if(!h?.log||!h.memory||observed.has(h))return;observed.add(h);
    const log=h.log;h.log=function(ptr,len) {
      const value=log.apply(this,arguments);
      if(len>0&&len<64){const text=Buffer.from(h.memory.buffer,ptr,len).toString('latin1');
        if(/^5792:[A-Za-z]+$/.test(text)){console.log('[5792-public] '+text);emit({type:'public',text});}}
      return value;
    };
  };
  const Instance=WebAssembly.Instance,instantiate=WebAssembly.instantiate;
  WebAssembly.Instance=class extends Instance{constructor(module,imports){observe(imports);super(module,imports);}};
  WebAssembly.instantiate=function(module,imports){observe(imports);return instantiate.call(this,module,imports);};
}
