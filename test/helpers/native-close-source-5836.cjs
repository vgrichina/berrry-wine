'use strict';
const {MiniPe}=require('./mini-pe');
const controls=['sourceaccepted','wronginherit','wrongcompletion','sameidentity','earlyretirement','stdcall','output'];
// Every handle is created/queried/closed through the public guest Win32 API.
// A is unprotected; this fixture says nothing about a failed CLOSE_SOURCE call.
function fixture(control='') {
  if(control && !controls.includes(control))throw Error('unknown 5836 control: '+control);
  const p=new MiniPe({imports:{'KERNEL32.dll':['CreateThread','GetCurrentThread','GetCurrentThreadId','DuplicateHandle','CreateEventA','SetEvent','WaitForSingleObject','GetExitCodeThread','GetHandleInformation','SetHandleInformation','CloseHandle','OutputDebugStringA','ExitThread','ExitProcess']}});
  const names=['thread','aliasA','aliasB','aliasC','tid','ready','release','code','bad','frame','left','output','right','progress'];
  const base=p.data('state',names.length*4),s=Object.fromEntries(names.map((n,i)=>[n,base+4*i]));
  const mem=at=>({at}),call=(name,args=[])=>{for(const a of [...args].reverse())a?.at?p.pushMem(a.at):p.push(a);p.callImport(name);};
  const store=(at,value)=>{p.movEax(value);p.storeEax(at);};let serial=0,expectedFailureId=null;const assertions=[];
  const negative=name=>{if(control===name&&expectedFailureId===null)expectedFailureId=serial;};
  const note=text=>call('OutputDebugStringA',[p.data('note'+text,'5836:'+text)]);
  const check=(emit,description)=>{const id=serial++,ok='ok'+id;assertions.push({id,description});emit(ok);
    p.loadEax(s.bad);p.testEax();p.jnz(ok);store(s.bad,id+1);note('assert'+id);p.label(ok);};
  const equal=(value,description)=>check(ok=>{p.cmpEax(value);p.jz(ok);},description||'EAX equals '+(value>>>0));
  const word=(at,value,description)=>{p.loadEax(at);equal(value,description);};
  const identity=(a,b,same=false)=>{p.loadEax(a);check(ok=>{p._b(0x3b,0x05);p._d(b);same?p.jz(ok):p.jnz(ok);},same?'negative: B and C share a numeric handle':'distinct public handles');};
  const wait=at=>{call('WaitForSingleObject',[mem(at),1000]);equal(0,'event/thread wait signaled');};
  const query=(at,value)=>{store(s.code,0x58361234);call('GetExitCodeThread',[mem(at),s.code]);if(at===s.aliasB&&value===259)negative('earlyretirement');equal(1,'live reference query succeeds');if(value===13)negative('wrongcompletion');word(s.code,value,'shared thread completion DWORD');};
  const flags=(at,value)=>{store(s.code,0x58361234);call('GetHandleInformation',[mem(at),s.code]);equal(1,'reference flags query succeeds');if(at===s.aliasB&&value===0)negative('wronginherit');word(s.code,value,'per-reference flags');};
  const close=at=>{call('CloseHandle',[mem(at)]);equal(1,'owned reference close succeeds');};
  const duplicate=(source,out,inherit=0,options=2)=>{
    p.push(0x5836cafe);p._b(0x89,0xe0);p.storeEax(s.frame);
    call('DuplicateHandle',[-1,source,-1,out,0,inherit,options]);equal(1,'DuplicateHandle succeeds');
    p._b(0x89,0xe0);check(ok=>{p._b(0x3b,0x05);p._d(s.frame);p.jz(ok);},'stdcall restores ESP');
    p._b(0x58);if(options===3)negative('stdcall');equal(options===3&&control==='stdcall'?0x5836beef:0x5836cafe,'stdcall stack sentinel');
  };
  p.label('entry');call('GetCurrentThreadId');equal(1,'main TID before transfer');
  for(const name of ['ready','release']){call('CreateEventA',[0,1,0,0]);p.storeEax(s[name]);}
  p.push(s.tid);p.push(0);p.push(0);p.pushLabel('target');p.push(0);p.push(0);p.callImport('CreateThread');p.storeEax(s.thread);
  wait(s.ready);word(s.tid,2,'CreateThread public TID');word(s.progress,1,'target published successful transfer');
  identity(s.aliasA,s.aliasB);identity(s.aliasA,s.aliasC);negative('sameidentity');identity(s.aliasB,s.aliasC,control==='sameidentity');
  identity(s.aliasB,s.thread);identity(s.aliasC,s.thread);
  store(s.code,0x58361234);call('GetHandleInformation',[mem(s.aliasA),s.code]);negative('sourceaccepted');equal(control==='sourceaccepted'?1:0,'transferred source is invalid');word(s.code,0x58361234,'invalid source leaves output unchanged');
  call('CloseHandle',[mem(s.aliasA)]);equal(0,'source already closed by successful transfer');
  store(s.code,0x58361234);call('GetExitCodeThread',[mem(s.aliasA),s.code]);equal(0,'transferred source cannot query target');word(s.code,0x58361234,'invalid source completion output untouched');
  flags(s.aliasB,control==='wronginherit'?0:1);flags(s.aliasC,0);flags(s.thread,0);
  if(control==='earlyretirement')close(s.aliasB);
  for(const name of ['thread','aliasB','aliasC'])query(s[name],259);
  for(const name of ['aliasB','aliasC']){call('WaitForSingleObject',[mem(s[name]),0]);equal(control==='earlyretirement'&&name==='aliasB'?0xffffffff:258,'target still active');}
  call('GetCurrentThreadId');equal(1,'main TID unaffected');call('GetCurrentThread');equal(0xfffffffe,'main pseudo handle unaffected');
  call('SetEvent',[mem(s.release)]);equal(1);wait(s.thread);wait(s.aliasC);
  for(const name of ['thread','aliasB','aliasC'])query(s[name],control==='wrongcompletion'&&name==='aliasB'?13:12);
  if(control!=='earlyretirement')close(s.aliasB);
  store(s.code,0x58361234);call('GetExitCodeThread',[mem(s.aliasB),s.code]);equal(0,'independent B close');word(s.code,0x58361234);
  query(s.aliasC,12);query(s.thread,12);flags(s.aliasC,0);close(s.aliasC);query(s.thread,12);close(s.thread);
  for(const name of ['ready','release'])close(s[name]);
  call('GetCurrentThreadId');equal(1,'main TID after cleanup');call('GetCurrentThread');equal(0xfffffffe);
  p.loadEax(s.bad);p.testEax();p.jnz('failed');note('PASS');call('ExitProcess',[37]);
  p.label('failed');note('FAIL');call('ExitProcess',[254]);
  p.label('target');call('GetCurrentThreadId');equal(2,'actual native target TID');
  call('GetCurrentThread');p.storeEax(s.code);duplicate(mem(s.code),s.aliasA);
  duplicate(mem(s.aliasA),s.aliasC);call('SetHandleInformation',[mem(s.aliasA),3,0]);equal(1);flags(s.aliasA,0);
  store(s.left,0x5836abcd);store(s.output,0x58360000);store(s.right,0x5836dcba);
  duplicate(mem(s.aliasA),s.output,1,3);p.loadEax(s.output);p.storeEax(s.aliasB);
  word(s.left,0x5836abcd,'left output sentinel');negative('output');word(s.right,control==='output'?0x5836dead:0x5836dcba,'right output sentinel');
  identity(s.output,s.aliasA);identity(s.output,s.aliasC);flags(s.aliasB,1);flags(s.aliasC,0);
  query(s.aliasB,259);query(s.aliasC,259);call('GetCurrentThreadId');equal(2,'native caller remains TID 2');
  store(s.progress,1);call('SetEvent',[mem(s.ready)]);equal(1);wait(s.release);call('GetCurrentThreadId');equal(2);call('ExitThread',[12]);
  const codeAt=(p.dataCursor+15)&~15,bytes=p.build('entry');
  return {bytes,control,expectedFailureId,fields:s,assertions,entries:{target:0x401000+codeAt+p.labels.get('target')}};
}
module.exports={fixture,controls};

if(process.env.CLOSE5836_OBSERVE) {
  const fs=require('node:fs'),path=require('node:path'),wt=require('node:worker_threads'),Module=require('node:module'),crypto=require('node:crypto');
  const emit=row=>fs.appendFileSync(path.join(process.env.CLI_WORKER_RECEIPTS,'close5836-'+process.pid+'-'+wt.threadId+'.jsonl'),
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
        for(const name of ['duplicateKernelReference','queryExitCodeThread']) {
          const original=proto[name];proto[name]=function(...args) {
            const before=this._resolveThreadHandle(args[0]);
            const value=original.apply(this,args),t=this._resolveThreadHandle(args[0]);
            emit({type:name,args,value,tid:before?.tid,state:before?.state,sourceStillValid:!!t,retired:before?.link?._retirementComplete||false});return value;
          };
        }
      }
    }
    return result;
  };
  const observed=new WeakSet(),observe=imports=>{
    const h=imports?.host;if(!h?.log||!h.memory||observed.has(h))return;observed.add(h);
    const log=h.log;h.log=function(ptr,len) {
      const value=log.apply(this,arguments);
      if(len>0&&len<64){const text=Buffer.from(h.memory.buffer,ptr,len).toString('latin1');
        if(/^5836:[A-Za-z0-9]+$/.test(text)){console.log('[5836-public] '+text);emit({type:'public',text});}}
      return value;
    };
  };
  const Instance=WebAssembly.Instance,instantiate=WebAssembly.instantiate;
  WebAssembly.Instance=class extends Instance{constructor(module,imports){observe(imports);super(module,imports);}};
  WebAssembly.instantiate=function(module,imports){observe(imports);return instantiate.call(this,module,imports);};
}
