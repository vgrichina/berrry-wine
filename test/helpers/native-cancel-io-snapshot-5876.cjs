'use strict';
const {MiniPe}=require('./mini-pe');
// Private authored Windows98 async-file compatibility guest. No game carrier.
function fixture() {
  const size=1024*1024, pattern=0x76543210;
  const p=new MiniPe({imports:{'KERNEL32.dll':['CreateFileA','WriteFile','ReadFile','CancelIo',
    'Sleep','GetHandleInformation','GetOverlappedResult','GetLastError','GetTickCount','VirtualAlloc','VirtualFree','CreateThread',
    'CreateEventA','SetEvent','WaitForSingleObject','GetCurrentThreadId','GetExitCodeThread',
    'CloseHandle','OutputDebugStringA','ExitThread','ExitProcess']}});
  const names=['file','thread','tid','code','ready','go','done','padA','ea','padB','eb','finish','ba','bb','bytes','xfer','loops','failure','actorFailure','tickMain','tickActor','tickCancel','closed','freed','phase','onceA','onceB','flags'];
  const base=p.data('state',names.length*4),s=Object.fromEntries(names.map((n,i)=>[n,base+4*i]));
  const ov=Object.fromEntries(['a','b'].map(n=>[n,p.data('ov'+n,20)]));
  const rotate=n=>((pattern<<(n*8))|(pattern>>>(32-n*8)))>>>0;
  const block=Buffer.alloc(16384);for(let i=0;i<block.length;i+=4)block.writeUInt32LE(rotate((i/4)%4),i);
  const source=p.data('source',block),file=p.data('path','c:\\native-cancel-5876.bin');
  const m=at=>({at});let check=0,who='main';const assertions=[];
  const raw=(name,args=[])=>{for(const a of [...args].reverse())a?.at?p.pushMem(a.at):p.push(a);p.callImport(name);};
  // Every public call carries a stack sentinel; EAX survives its verification.
  const call=(name,args=[])=>{p.push(0x5876cafe);raw(name,args);p._b(0x8b,0x14,0x24,0x81,0xfa);p._d(0x5876cafe);p.jnz(who+'StackFail');p._b(0x83,0xc4,4);};
  const store=(at,n)=>{p.movEax(n);p.storeEax(at);};
  const eq=(n,label)=>{const id=++check;assertions.push({id,label:label||'check-'+id,actor:who,expected:n>>>0});
    p.cmpEax(n);p.jz('ok'+id);store(s[who==='main'?'failure':'actorFailure'],id);p.jmp(who+'Fail');p.label('ok'+id);};
  const word=(a,n,label)=>{p.loadEax(a);eq(n,label);};
  const note=t=>call('OutputDebugStringA',[p.data('note'+p.blobs.length,'5876:'+t)]);
  const wait=(key,ms=100000,result=0)=>{call('WaitForSingleObject',[m(s[key]),ms]);eq(result,'wait '+key);};
  const set=key=>{call('SetEvent',[m(s[key])]);eq(1,'set '+key);};
  const result=(key,ok,error,count,waitFlag=0)=>{store(s.xfer,0xdeadbeef);call('GetOverlappedResult',[m(s.file),ov[key],s.xfer,waitFlag]);eq(ok,'result '+key);
    if(!ok){call('GetLastError');eq(error,'error '+key);}if(count!==null)word(s.xfer,count,'count '+key);};
  const pending=key=>{result(key,0,996,null);word(ov[key],0x103,'pending '+key);wait('e'+key,0,0x102);};
  const read=key=>{p.loadEax(s['b'+key]);p._b(0xc7,0x80);p._d(size-16);p._d(0x5876feed);store(ov[key]+8,key==='a'?0:key==='b'?4:8);p.loadEax(s['e'+key]);p.storeEax(ov[key]+16);
    store(s.bytes,0xdeadbeef);call('ReadFile',[m(s.file),m(s['b'+key]),size-16,s.bytes,ov[key]]);eq(0,'ReadFile '+key);
    call('GetLastError');eq(997,'pending return '+key);word(s.bytes,0,'issue count '+key);pending(key);};
  const cancelled=key=>{result(key,0,995,0);word(ov[key],0xc0000120,'cancel status '+key);word(ov[key]+4,0,'cancel InternalHigh '+key);wait('e'+key,0);};
  const payload=key=>{p._b(0x8b,0x35);p._d(s['b'+key]);p._b(0xba);p._d(rotate(key==='a'?0:key==='b'?1:2));p.movEcx((size-16)/4);p.label('payload'+key);p._b(0xad,0x31,0xd0);eq(0,'exact payload '+key);p._b(0xc1,0xc2,8);p.decEcx();p.jnz('payload'+key);p._b(0xad);eq(0x5876feed,'buffer end guard '+key);};
  p.label('entry');call('GetCurrentThreadId');eq(1,'public main TID1');
  for(const key of ['ready','go','done','padA','ea','padB','eb','finish']){call('CreateEventA',[0,1,/^e[abc]$/.test(key)?1:0,0]);p.testEax();p.jz('mainStackFail');p.storeEax(s[key]);}
  for(const key of ['ba','bb']){call('VirtualAlloc',[0,size,0x3000,4]);p.testEax();p.jz('mainStackFail');p.storeEax(s[key]);}
  call('CreateFileA',[file,0xc0000000,3,0,2,0x40000000,0]);p.cmpEax(-1);p.jz('mainStackFail');p.storeEax(s.file);
  store(s.loops,64);p.label('write');call('WriteFile',[m(s.file),source,16384,s.bytes,0]);eq(1,'private WriteFile');word(s.bytes,16384);p._b(0xff,0x0d);p._d(s.loops);p.jnz('write');
  // 1MiB-16 bytes has a 64ms finite modeled delay. The 1ms batch
  // clock caps intra-batch call steps; public pending checks fence cancellation.
  // Start and park the real public TID2 before main issues A.
  p.push(0x5876cafe);p.push(s.tid);p.push(0);p.push(0);p.pushLabel('actor');p.push(0);p.push(0);p.callImport('CreateThread');
  p.storeEax(s.thread);p._b(0x58);eq(0x5876cafe,'CreateThread stdcall');word(s.tid,2,'CreateThread public TID2');wait('ready');
  call('GetTickCount');p.storeEax(s.tickMain);read('a');set('go');wait('done');word(s.actorFailure,0,'actor cancellation assertions');cancelled('b');pending('a');store(s.phase,1);note('checkpoint');for(let i=0;i<8;i++)call('Sleep',[1]);
  cancelled('b');pending('a');word(s.onceA,0,'A not completed twice');word(s.onceB,1,'B canceled exactly once');note('continued');
  result('a',1,0,size-16,1);p.incMem(s.onceA);note('Acomplete');set('finish');wait('thread');call('GetExitCodeThread',[m(s.thread),s.code]);eq(1);word(s.code,12,'native exit code');
  word(s.actorFailure,0,'actor public assertions');
  cancelled('b');
  // TID2 is joined; repeated public queries preserve A and canceled B.
  result('a',1,0,size-16,0);word(ov.a,0,'A normal status');word(ov.a+4,size-16,'A exact count');wait('ea',0);payload('a');payload('b');
  call('CancelIo',[m(s.file)]);eq(1,'valid no-outstanding CancelIo');
  for(const key of ['a','b']){word(ov[key]+8,key==='a'?0:key==='b'?4:8,'offset preserved '+key);word(ov[key]+12,0,'offset high preserved '+key);p.loadEax(s['e'+key]);p._b(0x33,0x05);p._d(ov[key]+16);eq(0,'event preserved '+key);}
  result('a',1,0,size-16);word(ov.a,0,'completed A unchanged');cancelled('b');
  word(s.onceA,1,'A once');word(s.onceB,1,'B once');call('GetHandleInformation',[m(s.file),s.flags]);eq(1,'typed retained file');word(s.flags,0,'file flags');store(s.phase,3);note('settled');for(let i=0;i<4;i++)call('Sleep',[1]);
  p.jmp('cleanup');p.label('mainStackFail');store(s.failure,0x5876);p.label('mainFail');set('go');set('finish');wait('thread');p.label('cleanup');
  for(const key of ['thread','file','ready','go','done','finish','padA','ea','padB','eb']){call('CloseHandle',[m(s[key])]);p.cmpEax(1);p.jnz('cleanupFail');p.incMem(s.closed);}
  for(const key of ['ba','bb']){call('VirtualFree',[m(s[key]),0,0x8000]);p.cmpEax(1);p.jnz('cleanupFail');p.incMem(s.freed);}
  p.loadEax(s.failure);p.testEax();p.jnz('failed');note('PASS');raw('ExitProcess',[37]);
  p.label('cleanupFail');store(s.failure,0x5877);p.label('failed');note('FAIL');raw('ExitProcess',[254]);
  who='actor';p.label('actor');call('GetCurrentThreadId');eq(2,'actual native public TID2');set('ready');wait('go');p.loadEax(s.failure);p.testEax();p.jnz('actorDone');
  call('GetTickCount');p.storeEax(s.tickActor);pending('a');read('b');pending('a');pending('b');note('bothPending');call('GetTickCount');p.storeEax(s.tickCancel);call('CancelIo',[m(s.file)]);eq(1,'TID2 CancelIo');
  cancelled('b');pending('a');p.incMem(s.onceB);note('isolated');set('done');wait('finish');p.loadEax(s.failure);p.testEax();p.jnz('actorDone');word(s.onceA,1,'peer completed once');cancelled('b');p.jmp('actorDone');
  p.label('actorStackFail');store(s.actorFailure,0x5878);p.label('actorFail');set('ready');set('done');p.label('actorDone');raw('ExitThread',[12]);
  const codeAt=(p.dataCursor+15)&~15,bytes=p.build('entry');
  return {bytes,state:base,fields:s,overlapped:ov,size:size-16,pattern,assertions,entries:{actor:0x401000+codeAt+p.labels.get('actor')}};
}
module.exports={fixture};

if(process.env.CANCEL5876_OBSERVE){
 const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),wt=require('node:worker_threads'),crypto=require('node:crypto'),zlib=require('node:zlib');
 const spec=JSON.parse(fs.readFileSync(process.env.CANCEL5876_SPEC)),out=process.env.CANCEL5876_OUT;
 const emit=r=>fs.appendFileSync(path.join(process.env.CLI_WORKER_RECEIPTS,`cancel5876-${process.pid}-${wt.threadId}.jsonl`),JSON.stringify({pid:process.pid,observer:wt.threadId,at:process.hrtime.bigint().toString(),...r})+'\n');
 const sha=b=>crypto.createHash('sha256').update(b).digest('hex'),save=(n,v)=>fs.writeFileSync(path.join(out,n),JSON.stringify(v,null,2));
 for(const ext of ['.js','.json','.node']){const compile=Module._extensions[ext];if(compile)Module._extensions[ext]=function(mod,file){emit({type:'source-before-evaluation',file,sha256:sha(fs.readFileSync(file))});return compile.apply(this,arguments);};}
 let manager;const load=Module._load,seen=new WeakSet();Module._load=function(...args){const result=load.apply(this,args);
 const link=result?.WorkerLink?.prototype;
 if(link&&!seen.has(link)){seen.add(link);const ask=link._ask;link._ask=async function(msg,...args){const r=await ask.call(this,msg,...args);const inspect=async names=>{const rpc=require('../../lib/guest-rpc'),before=rpc.readMail(this.memory,this.slot),v=await ask.call(this,{t:'readExports',names});emit({type:'read-only-probe',operation:msg.t,worker:this.worker.threadId,slot:this.slot,before,after:rpc.readMail(this.memory,this.slot)});return v;};
 if(['initGuestThread','snapshotAdopt'].includes(msg.t)){const v=await inspect(['get_current_thread_id','writer_cpu_id','writer_cpu_row','writer_session_base','get_eip','get_esp','get_yield_reason']);emit({type:'registration',operation:msg.t,worker:this.worker.threadId,endpoint:this.endpointIdentity,slot:this.slot,values:v.values});}
 if(msg.t==='snapshotSave'){const registers=!msg.probe&&!r.error&&!r.reason?await inspect(['get_current_thread_id','writer_cpu_id','writer_cpu_row','writer_session_base','get_eip','get_esp','get_yield_reason']):null;emit({type:'worker-snap',worker:this.worker.threadId,probe:!!msg.probe,reason:r.reason,error:r.error,registers:registers?.values,globals:r.snap?.globals,js:r.snap?.js});}return r;};}
 const proto=result?.ThreadManager?.prototype;
 if(proto&&!seen.has(proto)){seen.add(proto);const setEvent=proto.setEvent;proto.setEvent=function(handle){const v=setEvent.apply(this,arguments),e=this.mainInstance.exports;for(const key of ['a','b'])if((e.guest_read32(spec.fields['e'+key])>>>0)===(handle>>>0))emit({type:'completion-event',key,handle:handle>>>0,status:e.guest_read32(spec.overlapped[key])>>>0,count:e.guest_read32(spec.overlapped[key]+4)>>>0});return v;};for(const name of ['runWorkerSlices','checkMainYield']){const f=proto[name];proto[name]=function(...a){manager=this;return f.apply(this,a);};}}
 if(result?.createSnapshotSession&&!seen.has(result)){seen.add(result);const create=result.createSnapshotSession;result.createSnapshotSession=function(options){const s=create(options),bind=s.bindMemory,prepare=s.prepareBytes,set=s.setWorkers,restore=s.restoreAtStart,top=s.atLoopTop;let memory,globals,backend,pendingSaved=false,finalSaved=false;
 s.bindMemory=m=>{memory=m;return bind(m);};s.setWorkers=b=>{backend=b;return set(b);};
 s.prepareBytes=b=>{globals=require('../../lib/snapshot/wasm-state').mutableGlobals(b);const v=prepare(b),target=path.join(path.dirname(out),'prepared-'+sha(v)+'.wasm.gz');if(!fs.existsSync(target))fs.writeFileSync(target,zlib.gzipSync(v));if(sha(zlib.gunzipSync(fs.readFileSync(target)))!==sha(v))throw Error('module archive SHA');save('module.json',{input:sha(b),prepared:sha(v),archive:target});return v;};
 s.restoreAtStart=async function(...a){const v=await restore(...a);if(s.loading){const w=require('../../lib/snapshot/wasm-state');save('restored-workers.json',await backend.snapshotSave());fs.writeFileSync(path.join(out,'restored-memory.bin.gz'),zlib.gzipSync(w.saveMemory(memory).data));save('restored-globals.json',w.saveGlobals(s.natives.map(n=>n.exports),globals));const part=s.registry.get('threads').save();fs.writeFileSync(path.join(out,'restored-threads.host'),require('../../lib/snapshot/format').encodeHost(part.json,part.blobs));}return v;};
 s.atLoopTop=async function(batch){
 const word=a=>new DataView(memory.buffer).getUint32(require('../../lib/region-map.generated').REGIONS.GUEST_BASE.base+a-0x400000,true);
 const t=manager&&[...manager.threads.values()].find(t=>t.tid===1),phase=word(spec.fields.phase);
 if(!s.loading&&!pendingSaved&&phase===1&&t?.link&&!t.instance&&!t.inFlight&&!t.slicePromise&&!t.freeRunPending&&t.parkedWait?.waitHandle===word(spec.fields.finish)){
 if(word(spec.overlapped.a)!==0x103||word(spec.overlapped.b)!==0xc0000120)throw Error('capture public state lost');
 const r=s.requestSave(path.join(out,'pending.wasnap'));Object.assign(r,{batch,slide:false,maxSlide:0});pendingSaved=true;
 emit({type:'capture',batch,tid:t.tid,publicTid:2,worker:t.link.worker.threadId,wait:t.parkedWait,hasInstance:!!t.instance,inFlight:!!t.inFlight,phase});}
 if(phase===3&&!finalSaved){const r=s.requestSave(path.join(out,'final.wasnap'));Object.assign(r,{batch,slide:false,maxSlide:0});finalSaved=true;}
 const v=await top(batch);for(const r of s.saves)if(r.done&&r.savedAt===batch)emit({type:'saved',batch,path:r.path});return v;};return s;};}
 return result;};
 const observed=new WeakSet(),observe=imports=>{const h=imports?.host;if(!h?.log||!h.memory||observed.has(h))return;observed.add(h);const log=h.log;h.log=function(ptr,len){const v=log.apply(this,arguments);if(len>0&&len<64){const t=Buffer.from(h.memory.buffer,ptr,len).toString('latin1');if(/^5876:[A-Za-z]+$/.test(t)){console.log('[5876-public] '+t);emit({type:'public',text:t});}}return v;};};
 const I=WebAssembly.Instance,inst=WebAssembly.instantiate;WebAssembly.Instance=class extends I{constructor(m,i){observe(i);super(m,i);}};WebAssembly.instantiate=function(m,i){observe(i);return inst.call(this,m,i);};
}
