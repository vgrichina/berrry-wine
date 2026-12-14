'use strict';
const {MiniPe}=require('./mini-pe');
// Public guest handles only. The event publishes aliases before target exit.
function fixture(control='') {
  const p=new MiniPe({imports:{'KERNEL32.dll':['CreateThread','GetCurrentThread','GetCurrentThreadId','DuplicateHandle','CreateEventA','SetEvent','WaitForSingleObject','GetExitCodeThread','GetHandleInformation','SetHandleInformation','CloseHandle','OutputDebugStringA','ExitThread','ExitProcess','Sleep']}});
  const names=['thread','aliasA','aliasB','aliasC','tid','ready','release','code','bad','frame','failedOutput','progress','orphan'];
  const base=p.data('state',names.length*4),s=Object.fromEntries(names.map((n,i)=>[n,base+4*i]));
  const mem=at=>({at}),call=(name,args=[])=>{for(const a of [...args].reverse())a?.at?p.pushMem(a.at):p.push(a);p.callImport(name);};
  const store=(at,value)=>{p.movEax(value);p.storeEax(at);};let serial=0;const assertions=[];
  const equal=value=>{const id=serial++,ok='ok'+id;assertions.push({id,expected:value>>>0});p.cmpEax(value);p.jz(ok);store(s.bad,id+1);note('assert'+id);p.label(ok);};
  const word=(at,value)=>{p.loadEax(at);equal(value);};
  const distinct=(a,b)=>{p.loadEax(a);p._b(0x3b,0x05);p._d(b);const ok='different'+serial++;p.jnz(ok);store(s.bad,1);p.label(ok);};
  const wait=(at,timeout=1000)=>{call('WaitForSingleObject',[mem(at),timeout]);equal(0);};
  const query=(at,value)=>{call('GetExitCodeThread',[mem(at),s.code]);equal(1);word(s.code,value);};
  const close=at=>{call('CloseHandle',[mem(at)]);equal(1);};
  const duplicate=(source,out)=>{p.push(0x5800cafe);p._b(0x89,0xe0);p.storeEax(s.frame);
    call('DuplicateHandle',[-1,source,-1,out,0,0,2]);equal(1);
    p._b(0x89,0xe0,0x3b,0x05);p._d(s.frame);const ok='frame'+serial++;p.jz(ok);store(s.bad,1);p.label(ok);
    p._b(0x58);equal(control==='stdcall'?0x5800beef:0x5800cafe);};
  const note=text=>call('OutputDebugStringA',[p.data('note'+text,'5800:'+text)]);
  p.label('entry');call('GetCurrentThreadId');equal(1);
  for(const name of ['ready','release']){call('CreateEventA',[0,1,0,0]);p.storeEax(s[name]);}
  p.push(s.tid);p.push(0);p.push(0);p.pushLabel('target');p.push(0);p.push(0);p.callImport('CreateThread');p.storeEax(s.thread);
  wait(s.ready);if(control==='maincopy')duplicate(mem(s.aliasA),s.aliasB);word(s.tid,2);word(s.progress,1);
  distinct(s.aliasA,s.aliasB);distinct(s.aliasA,s.thread);distinct(s.aliasB,s.thread);
  for(const name of ['thread','aliasA','aliasB'])query(s[name],259);
  call('WaitForSingleObject',[mem(s.aliasB),0]);equal(258);
  call('SetHandleInformation',[mem(s.aliasA),3,3]);equal(1);
  call('GetHandleInformation',[mem(s.aliasA),s.code]);equal(1);word(s.code,3);
  call('GetHandleInformation',[mem(s.aliasB),s.code]);equal(1);word(s.code,0);
  call('CloseHandle',[mem(s.aliasA)]);equal(0);
  call('SetHandleInformation',[mem(s.aliasA),2,0]);equal(1);
  close(s.aliasA);call('CloseHandle',[mem(s.aliasA)]);equal(control==='typedclose'?1:0);
  store(s.code,0x58001234);call('GetExitCodeThread',[mem(s.aliasA),s.code]);equal(0);word(s.code,0x58001234);
  if(control==='earlyclose')close(s.aliasB);
  query(s.aliasB,259);
  store(s.failedOutput,0x5800abcd);
  call('DuplicateHandle',[-1,mem(s.aliasA),-1,s.failedOutput,0,0,2]);equal(control==='closedsource'?1:0);word(s.failedOutput,0x5800abcd);
  call('SetEvent',[mem(s.release)]);equal(1);wait(s.thread);wait(s.aliasB);call('Sleep',[20]);
  query(s.thread,12);query(s.aliasB,control==='completion'?13:12);
  // Copy a first-generation real alias again in the main caller, after exit.
  duplicate(mem(s.aliasB),s.aliasC);distinct(s.aliasB,s.aliasC);query(s.aliasC,12);
  close(s.aliasB);call('GetExitCodeThread',[mem(s.aliasB),s.code]);equal(0);query(s.aliasC,12);
  close(s.aliasC);close(s.thread);if(control==='samehandle')close(s.orphan);
  for(const name of ['ready','release'])close(s[name]);
  call('GetCurrentThread');equal(0xfffffffe);call('GetCurrentThreadId');equal(1);
  p.loadEax(s.bad);p.testEax();p.jnz('failed');note('PASS');call('ExitProcess',[37]);
  p.label('failed');note('FAIL');call('ExitProcess',[254]);
  p.label('target');call('GetCurrentThreadId');equal(2);
  call('GetCurrentThread');p.storeEax(s.code);duplicate(mem(s.code),s.aliasA);
  if(control!=='maincopy')duplicate(mem(s.aliasA),s.aliasB);
  if(control==='samehandle'){p.loadEax(s.aliasB);p.storeEax(s.orphan);p.loadEax(s.aliasA);p.storeEax(s.aliasB);}
  if(control==='differenttarget'){close(s.aliasB);duplicate(mem(s.ready),s.aliasB);}
  query(s.aliasA,259);if(control!=='maincopy')query(s.aliasB,259);call('GetCurrentThread');equal(0xfffffffe);
  store(s.progress,1);call('SetEvent',[mem(s.ready)]);equal(1);wait(s.release);
  call('ExitThread',[12]);
  const codeAt=(p.dataCursor+15)&~15,bytes=p.build('entry');
  return {bytes,control,fields:s,assertions,entries:{target:0x401000+codeAt+p.labels.get('target')}};
}
module.exports={fixture};

if(process.env.ALIAS5800_OBSERVE) {
  const fs=require('node:fs'),path=require('node:path'),wt=require('node:worker_threads'),Module=require('node:module'),crypto=require('node:crypto');
  const emit=row=>fs.appendFileSync(path.join(process.env.CLI_WORKER_RECEIPTS,'alias5800-'+process.pid+'-'+wt.threadId+'.jsonl'),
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
            const value=original.apply(this,args),t=this._resolveThreadHandle(args[0]);
            emit({type:name,args,value,tid:t?.tid,state:t?.state,retired:t?.link?._retirementComplete||false});return value;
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
        if(/^5800:[A-Za-z0-9]+$/.test(text)){console.log('[5800-public] '+text);emit({type:'public',text});}}
      return value;
    };
  };
  const Instance=WebAssembly.Instance,instantiate=WebAssembly.instantiate;
  WebAssembly.Instance=class extends Instance{constructor(module,imports){observe(imports);super(module,imports);}};
  WebAssembly.instantiate=function(module,imports){observe(imports);return instantiate.call(this,module,imports);};
}
