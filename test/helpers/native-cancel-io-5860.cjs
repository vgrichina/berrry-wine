'use strict';
const {MiniPe}=require('./mini-pe');
// Private authored Windows98 async-file compatibility guest. No game carrier.
function fixture(control='') {
  const size=1024*1024, pattern=0x76543210;
  const p=new MiniPe({imports:{'KERNEL32.dll':['CreateFileA','WriteFile','ReadFile','CancelIo',
    'GetOverlappedResult','GetLastError','GetTickCount','VirtualAlloc','VirtualFree','CreateThread',
    'CreateEventA','SetEvent','WaitForSingleObject','GetCurrentThreadId','GetExitCodeThread',
    'CloseHandle','OutputDebugStringA','ExitThread','ExitProcess']}});
  const names=['file','thread','tid','code','ready','go','done','padA','ea','padB','eb','padC','ec','ba','bb','bc','bytes','xfer','loops','failure','actorFailure','tickMain','tickActor','tickCancel','closed','freed'];
  const base=p.data('state',names.length*4),s=Object.fromEntries(names.map((n,i)=>[n,base+4*i]));
  const ov=Object.fromEntries(['a','b','c'].map(n=>[n,p.data('ov'+n,20)]));
  const rotate=n=>((pattern<<(n*8))|(pattern>>>(32-n*8)))>>>0;
  const block=Buffer.alloc(16384);for(let i=0;i<block.length;i+=4)block.writeUInt32LE(rotate((i/4)%4),i);
  const source=p.data('source',block),file=p.data('path','c:\\native-cancel-5860.bin');
  const m=at=>({at});let check=0,who='main';const assertions=[];
  const raw=(name,args=[])=>{for(const a of [...args].reverse())a?.at?p.pushMem(a.at):p.push(a);p.callImport(name);};
  // Every public call carries a stack sentinel; EAX survives its verification.
  const call=(name,args=[])=>{p.push(0x5860cafe);raw(name,args);p._b(0x8b,0x14,0x24,0x81,0xfa);p._d(0x5860cafe);p.jnz(who+'StackFail');p._b(0x83,0xc4,4);};
  const store=(at,n)=>{p.movEax(n);p.storeEax(at);};
  const eq=(n,label)=>{const id=++check;assertions.push({id,label:label||'check-'+id,actor:who,expected:n>>>0});
    p.cmpEax(n);p.jz('ok'+id);store(s[who==='main'?'failure':'actorFailure'],id);p.jmp(who+'Fail');p.label('ok'+id);};
  const word=(a,n,label)=>{p.loadEax(a);eq(n,label);};
  const note=t=>call('OutputDebugStringA',[p.data('note'+p.blobs.length,'5860:'+t)]);
  const wait=(key,ms=100000,result=0)=>{call('WaitForSingleObject',[m(s[key]),ms]);eq(result,'wait '+key);};
  const set=key=>{call('SetEvent',[m(s[key])]);eq(1,'set '+key);};
  const result=(key,ok,error,count,waitFlag=0)=>{store(s.xfer,0xdeadbeef);call('GetOverlappedResult',[m(s.file),ov[key],s.xfer,waitFlag]);eq(ok,'result '+key);
    if(!ok){call('GetLastError');eq(error,'error '+key);}if(count!==null)word(s.xfer,count,'count '+key);};
  const pending=key=>{result(key,0,996,null);word(ov[key],0x103,'pending '+key);wait('e'+key,0,0x102);};
  const read=key=>{p.loadEax(s['b'+key]);p._b(0xc7,0x80);p._d(size-16);p._d(0x5860feed);store(ov[key]+8,key==='a'?0:key==='b'?4:8);p.loadEax(s['e'+key]);p.storeEax(ov[key]+16);
    store(s.bytes,0xdeadbeef);call('ReadFile',[m(s.file),m(s['b'+key]),size-16,s.bytes,ov[key]]);eq(0,'ReadFile '+key);
    call('GetLastError');eq(997,'pending return '+key);word(s.bytes,0,'issue count '+key);pending(key);};
  const cancelled=key=>{result(key,0,995,0);word(ov[key],0xc0000120,'cancel status '+key);word(ov[key]+4,0,'cancel InternalHigh '+key);wait('e'+key,0);};
  const payload=key=>{p._b(0x8b,0x35);p._d(s['b'+key]);p._b(0xba);p._d(rotate(key==='a'?0:key==='b'?1:2));p.movEcx((size-16)/4);p.label('payload'+key);p._b(0xad,0x31,0xd0);eq(0,'exact payload '+key);p._b(0xc1,0xc2,8);p.decEcx();p.jnz('payload'+key);p._b(0xad);eq(0x5860feed,'buffer end guard '+key);};
  p.label('entry');call('GetCurrentThreadId');eq(1,'public main TID1');
  for(const key of ['ready','go','done','padA','ea','padB','eb','padC','ec']){call('CreateEventA',[0,1,/^e[abc]$/.test(key)?1:0,0]);p.testEax();p.jz('mainStackFail');p.storeEax(s[key]);}
  for(const key of ['ba','bb','bc']){call('VirtualAlloc',[0,size,0x3000,4]);p.testEax();p.jz('mainStackFail');p.storeEax(s[key]);}
  call('CreateFileA',[file,0xc0000000,3,0,2,0x40000000,0]);p.cmpEax(-1);p.jz('mainStackFail');p.storeEax(s.file);
  store(s.loops,64);p.label('write');call('WriteFile',[m(s.file),source,16384,s.bytes,0]);eq(1,'private WriteFile');word(s.bytes,16384);p._b(0xff,0x0d);p._d(s.loops);p.jnz('write');
  // 1MiB-16 bytes has a 64ms finite modeled delay. The 1ms batch
  // clock caps intra-batch call steps; public pending checks fence cancellation.
  // Start and park the real public TID2 before main issues A.
  p.push(0x5860cafe);p.push(s.tid);p.push(0);p.push(0);p.pushLabel('actor');p.push(0);p.push(0);p.callImport('CreateThread');
  p.storeEax(s.thread);p._b(0x58);eq(0x5860cafe,'CreateThread stdcall');word(s.tid,2,'CreateThread public TID2');wait('ready');
  call('GetTickCount');p.storeEax(s.tickMain);read('a');set('go');wait('done');wait('thread');call('GetExitCodeThread',[m(s.thread),s.code]);eq(1);word(s.code,12,'native exit code');
  word(s.actorFailure,0,'actor public assertions');
  cancelled('b');
  // TID2 is gone: main can sleep/retry until A's ordinary finite completion.
  result('a',1,0,size-16,1);word(ov.a,0,'A normal status');word(ov.a+4,size-16,'A exact count');wait('ea',0);payload('a');payload('b');
  read('c');call('CancelIo',[m(s.file)]);eq(1,'main CancelIo');cancelled('c');payload('c');
  call('CancelIo',[m(s.file)]);eq(1,'valid no-outstanding CancelIo');
  for(const key of ['a','b','c']){word(ov[key]+8,key==='a'?0:key==='b'?4:8,'offset preserved '+key);word(ov[key]+12,0,'offset high preserved '+key);p.loadEax(s['e'+key]);p._b(0x33,0x05);p._d(ov[key]+16);eq(0,'event preserved '+key);}
  result('a',1,0,size-16);word(ov.a,0,'completed A unchanged');cancelled('b');cancelled('c');
  // Meaningful negative expectations run after actor join and reach normal cleanup.
  if(control==='wrong-issuer')word(ov.a,0xc0000120,'control wrong issuer canceled');
  if(control==='peer-lost')word(ov.a+4,0,'control uncanceled peer lost');
  if(control==='success')result('b',1,0,0);
  if(control==='bytes')word(ov.b+4,1,'control wrong cancellation bytes');
  if(control==='payload') {p.loadEax(s.ba);p._b(0x8b,0x00);eq(pattern+1,'control wrong payload');}
  if(control==='duplicate'){call('WaitForSingleObject',[m(s.eb),0]);eq(0);word(ov.b,0,'control duplicate success publication');}
  p.jmp('cleanup');p.label('mainStackFail');store(s.failure,0x5860);p.label('mainFail');p.label('cleanup');
  for(const key of ['thread','file','ready','go','done','padA','ea','padB','eb','padC','ec']){call('CloseHandle',[m(s[key])]);p.cmpEax(1);p.jnz('cleanupFail');p.incMem(s.closed);}
  for(const key of ['ba','bb','bc']){call('VirtualFree',[m(s[key]),0,0x8000]);p.cmpEax(1);p.jnz('cleanupFail');p.incMem(s.freed);}
  p.loadEax(s.failure);p.testEax();p.jnz('failed');note('PASS');raw('ExitProcess',[37]);
  p.label('cleanupFail');store(s.failure,0x5861);p.label('failed');note('FAIL');raw('ExitProcess',[254]);
  who='actor';p.label('actor');call('GetCurrentThreadId');eq(2,'actual native public TID2');set('ready');wait('go');
  call('GetTickCount');p.storeEax(s.tickActor);pending('a');read('b');pending('a');pending('b');note('bothPending');call('GetTickCount');p.storeEax(s.tickCancel);call('CancelIo',[m(s.file)]);eq(1,'TID2 CancelIo');
  cancelled('b');pending('a');note('isolated');p.jmp('actorDone');
  p.label('actorStackFail');store(s.actorFailure,0x5862);p.label('actorFail');p.label('actorDone');set('done');raw('ExitThread',[12]);
  const codeAt=(p.dataCursor+15)&~15,bytes=p.build('entry');
  return {bytes,fields:s,overlapped:ov,size:size-16,pattern,assertions,entries:{actor:0x401000+codeAt+p.labels.get('actor')}};
}
module.exports={fixture};

// Passive observations only: no scheduler/event/OVL writes or completion calls.
if(process.env.CANCEL5860_OBSERVE) {
  const fs=require('node:fs'),path=require('node:path'),wt=require('node:worker_threads'),Module=require('node:module');
  const emit=row=>fs.appendFileSync(path.join(process.env.CLI_WORKER_RECEIPTS,'cancel5860-'+process.pid+'-'+wt.threadId+'.jsonl'),JSON.stringify({at:process.hrtime.bigint().toString(),pid:process.pid,observer:wt.threadId,...row})+'\n');
  const load=Module._load,seen=new WeakSet();Module._load=function(...args){const result=load.apply(this,args),proto=result?.WorkerLink?.prototype;
    if(proto&&!seen.has(proto)){seen.add(proto);const ask=proto._ask;proto._ask=async function(msg,...args){const answer=await ask.call(this,msg,...args);
      if(msg.t==='initGuestThread')emit({type:'guest-init',startAddr:msg.startAddr,worker:this.worker.threadId,slot:this.slot});return answer;};}return result;};
  const observed=new WeakSet();const observe=imports=>{const h=imports?.host;if(!h?.log||!h.memory||observed.has(h))return;observed.add(h);const log=h.log;
    h.log=function(ptr,len){const value=log.apply(this,arguments);if(len>0&&len<64){const text=Buffer.from(h.memory.buffer,ptr,len).toString('latin1');if(/^5860:[A-Za-z]+$/.test(text)){console.log('[5860-public] '+text);emit({type:'public',text});}}return value;};};
  const Instance=WebAssembly.Instance,instantiate=WebAssembly.instantiate;WebAssembly.Instance=class extends Instance{constructor(module,imports){observe(imports);super(module,imports);}};
  WebAssembly.instantiate=function(module,imports){observe(imports);return instantiate.call(this,module,imports);};
}
