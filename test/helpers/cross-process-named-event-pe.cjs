'use strict';
// Authored synchronization compatibility, public guest calls only.
const {MiniPe}=require('./mini-pe');
module.exports=({mode='parent',api='A',threads=0,autoThreads=false,cancel=false}={})=>{
 const p=new MiniPe({imports:{'KERNEL32.dll':['CreateEventA','CreateEventW','OpenEventA','OpenEventW','CreateProcessA','SetEvent','ResetEvent','WaitForSingleObject','WaitForMultipleObjects','CloseHandle','GetLastError','GetCurrentProcess','DuplicateHandle','CreateMutexA','CreateSemaphoreA','CreateThread','GetCurrentThreadId','InterlockedIncrement','Sleep','ExitProcess','ExitThread']}});
 const failures=[], m=addr=>({addr}), data=(s,n=4)=>p.data(s,n);
 const call=(n,args=[])=>{for(const a of [...args].reverse()) typeof a==='object'?p.pushMem(a.addr):p.push(a);p.callImport(n);};
 const check=(v,s)=>{p.cmpEax(v);const f='f'+failures.length;failures.push([f,s]);p.jnz(f);};
 const ok=s=>{p.testEax();const f='f'+failures.length;failures.push([f,s]);p.jz(f);};
 const name=s=>data('n'+p.blobs.length,api==='W'?Buffer.from(s+'\0','utf16le'):s);
 const note=s=>{call('CreateEventA',[0,1,1,data('marker'+p.blobs.length,'5284:'+s)]);p.pushEax();p.callImport('CloseHandle');};
 const create=(dst,s,manual=1,initial=0)=>{call('CreateEvent'+api,[0,manual,initial,name(s)]);ok('create:'+s);p.storeEax(dst);};
 const open=(dst,s)=>{call('OpenEvent'+api,[0x1f0003,0,name(s)]);ok('open:'+s);p.storeEax(dst);};
 const wait=(h,v=0,t=0)=>{call('WaitForSingleObject',[m(h),t]);check(v,'wait:'+h+':'+v);};
 const set=h=>{call('SetEvent',[m(h)]);check(1,'set');};
 const reset=h=>{call('ResetEvent',[m(h)]);check(1,'reset');};
 const close=h=>{call('CloseHandle',[m(h)]);check(1,'close');};
 const collision=data('collision'),collisionEvent=data('collisionEvent');
 const e=data('event'),ready=data('ready'),go=data('go'),ack=data('ack'),auto=data('auto'),second=data('second'),dup=data('duplicate'),si=data('si',68),pi=data('pi',16),self=data('self');
 const privateEvent=data('privateEvent');
 const start=data('start'),bootDone=data('bootDone'),threadReady=data('threadReady'),childReady=data('childReady'),bootCount=data('bootCount'),readyCount=data('readyCount');
 const th=data('threads',60),tidout=data('tidout'),gate=data('gate'),wins=data('wins'),childWin=data('childWin'),raceDone=data('raceDone');
 p.label('entry');
 if(mode==='isolation-seed'||mode==='isolation-probe') {
  if(mode==='isolation-seed'){create(e,'5284-isolated-root',1,1);note('isolation:seed-ready');}
  else {call('OpenEvent'+api,[0x1f0003,0,name('5284-isolated-root')]);check(0,'unrelated-root-open');call('GetLastError');check(2,'unrelated-root-missing');create(e,'5284-isolated-root',1,0);wait(e,258);close(e);note('done');}
  p.label('isolation-idle');call('Sleep',[10]);p.jmp('isolation-idle');
  for(const [f,s]of failures){p.label(f);note('FAIL:'+s);call('ExitProcess',[254]);}
  return p.build('entry');
 }
 create(e,'5284-manual');create(ready,'5284-ready');create(go,'5284-go');create(ack,'5284-ack');create(auto,'5284-auto',0);create(gate,'5284-thread-gate',autoThreads?0:1);create(childWin,'5284-child-win');create(raceDone,'5284-race-done');
 create(start,'5284-start');create(bootDone,'5284-boot-done');create(threadReady,'5284-thread-ready');create(childReady,'5284-child-ready');
 create(privateEvent,'',1,mode==='child'?1:0);
 if(mode==='parent') {call('CreateMutexA',[0,0,data('mutexName','5284-parent-mutex')]);ok('parent-mutex');p.storeEax(collision);create(collisionEvent,'5284-parent-event');}
 if(mode==='child') {
  wait(privateEvent);close(privateEvent);set(e);note('child:set-success');
  set(ready);wait(start,0,0xffffffff);note('before-wait:child');set(childReady);
  call('WaitForSingleObject',[m(gate),15000]);p.cmpEax(0);p.jnz('child-lost');set(childWin);p.jmp('child-race-done');
  p.label('child-lost');check(258,'child-race-timeout');p.label('child-race-done');
  create(second,'5284-manual',0,0);call('GetLastError');check(183,'child-existing');wait(second);close(second);
  call('CreateEvent'+api,[0,1,0,name('5284-parent-mutex')]);check(0,'cross-type-create');call('GetLastError');check(6,'cross-type-create-error');
  call('OpenEvent'+api,[0x1f0003,0,name('5284-parent-mutex')]);check(0,'cross-type-open');call('GetLastError');check(6,'cross-type-open-error');
  call('CreateSemaphoreA',[0,1,2,data('semaphoreCollision','5284-parent-event')]);check(0,'event-semaphore-collision');call('GetLastError');check(6,'event-semaphore-error');
  call('CreateMutexA',[0,0,data('eventCollision','5284-parent-event')]);check(0,'event-mutex-collision');call('GetLastError');check(6,'event-mutex-error');
  set(raceDone);
  wait(go,0,10000);wait(e,258);reset(go);set(ack);
  wait(go,0,10000);wait(auto);wait(auto,258);reset(go);reset(ack);set(ack);
  // Child retains manual event until exit. Parent close cannot invalidate it.
  wait(go,0,10000);set(e);close(ready);close(go);close(ack);close(auto);note('child:exit');call('ExitThread',[37]);
 } else {
  call('CreateProcessA',[0,data('cmd','C:\\CHILD.EXE'),0,0,0,0,0,0,si,pi]);check(1,'spawn');
  // Independent baseline reproduction: child public set precedes parent poll.
  call('Sleep',[5000]);note('parent:poll');wait(e);wait(ready,0,10000);wait(privateEvent,258);close(privateEvent);
  create(dup,'5284-auto',1,1);call('GetLastError');check(183,'auto-existing');wait(dup,258);close(dup);
  p.loadEax(e);p.storeEax(th);p.loadEax(ready);p.storeEax(th+4);
  call('WaitForMultipleObjects',[2,th,1,0]);check(0,'event-wait-all');
  reset(ready);call('WaitForMultipleObjects',[2,th,1,0]);check(258,'event-wait-all-not-ready');
  call('WaitForMultipleObjects',[2,th,0,0]);check(0,'event-wait-any');
  set(auto);p.loadEax(auto);p.storeEax(th);call('WaitForMultipleObjects',[2,th,1,0]);check(258,'event-wait-all-preserves-auto');wait(auto);wait(auto,258);
  set(auto);set(ready);call('WaitForMultipleObjects',[2,th,1,0]);check(0,'event-wait-all-consumes-auto');wait(auto,258);
  if(threads) {
    call('GetCurrentThreadId');check(1,'parent-TID');note('TID:1');
    for(let i=0;i<15;i++) {p.push(tidout);p.push(0);p.push(0);p.pushLabel('thread');p.push(0);p.push(0);p.callImport('CreateThread');ok('CreateThread');p.storeEax(th+i*4);}
    // Worker startup consumes no race-wait budget. Both stages are public
    // events; the parent's finite readiness/join waits bound this phase.
    wait(bootDone,0,10000);set(start);wait(threadReady,0,10000);wait(childReady,0,10000);
    note('parent:release-threads');set(gate);call('WaitForMultipleObjects',[15,th,1,10000]);check(0,'15 real thread waits');
    for(let i=0;i<15;i++)close(th+i*4);
  } else { set(start);wait(childReady,0,10000);
    if(cancel){p.label('cancel-idle');call('Sleep',[30000]);p.jmp('cancel-idle');}
    else set(gate);
  }
  wait(raceDone,0,10000);
  if(threads) {
    call('WaitForSingleObject',[m(childWin),0]);p.cmpEax(0);p.jnz('child-was-not-winner');p.loadEax(wins);check(autoThreads?0:15,'combined-winners-child');p.jmp('combined-winners-done');
    p.label('child-was-not-winner');check(258,'child-win-poll');p.loadEax(wins);check(autoThreads?1:999,'combined-winners-workers');p.label('combined-winners-done');
  }
  close(gate);close(childWin);close(raceDone);
  call('OpenEvent'+(api==='A'?'W':'A'),[0x1f0003,0,data('oppositeName',api==='A'?Buffer.from('5284-manual\0','utf16le'):'5284-manual')]);ok('opposite-encoding-open');p.storeEax(second);wait(second);close(second);
  open(second,'5284-manual');create(dup,'5284-manual',0,0);call('GetLastError');check(183,'already-exists');wait(second);wait(dup);close(dup);
  call('GetCurrentProcess');p.storeEax(self);close(collision);close(collisionEvent);
  call('DuplicateHandle',[m(self),m(second),m(self),dup,0,0,2]);check(1,'DuplicateHandle');
  close(second);wait(dup);close(dup);
  call('DuplicateHandle',[m(self),m(dup),m(self),second,0,0,2]);check(0,'duplicate-closed');call('GetLastError');check(6,'duplicate-closed-error');
  open(second,'5284-manual');call('DuplicateHandle',[m(self),m(second),m(self),dup,0,0,3]);check(1,'duplicate-close-source');
  call('CloseHandle',[m(second)]);check(0,'duplicate-source-closed');wait(dup);close(dup);
  open(second,'5284-manual');reset(e);wait(second,258);set(go);wait(ack,0,10000);reset(ack);reset(go);
  set(auto);set(auto);set(go);wait(ack,0,10000);wait(auto,258);reset(go);
  // Drop both parent references; child remains a valid owner.
  close(e);close(second);set(go);wait(pi,0,10000);call('Sleep',[250]);call('OpenEvent'+api,[0x1f0003,0,name('5284-manual')]);check(0,'child-process-reference-released');
  // Child Stop releases its unclosed reference; last close removes the name.
  call('OpenEvent'+api,[0x1f0003,0,name('5284-manual')]);check(0,'last-close-missing');call('GetLastError');check(2,'missing-error');
  create(e,'5284-manual',0,0);wait(e,258);wait(e,258,25);set(e);wait(e);wait(e,258);close(e);
  call('SetEvent',[m(e)]);check(0,'closed-set');call('GetLastError');check(6,'closed-set-error');
  call('ResetEvent',[m(e)]);check(0,'closed-reset');call('GetLastError');check(6,'closed-reset-error');
  wait(e,0xffffffff);call('GetLastError');check(6,'closed-wait-error');
  call('CloseHandle',[m(e)]);check(0,'closed-close');call('GetLastError');check(6,'closed-close-error');
  create(e,'',1,1);create(second,'',1,0);wait(e);wait(second,258);close(e);close(second);
  close(start);close(bootDone);close(threadReady);close(childReady);
  close(ready);close(go);close(ack);close(auto);close(pi);close(pi+4);note('done');p.label('idle');call('Sleep',[10]);p.jmp('idle');
 }
 if(threads) {
  p.label('thread');
  call('OpenEvent'+api,[0x1f0003,0,name('5284-thread-gate')]);ok('thread-open');p._b(0x89,0xc6);
  call('OpenEvent'+api,[0x1f0003,0,name('5284-start')]);ok('thread-start-open');p._b(0x89,0xc7);
  call('InterlockedIncrement',[bootCount]);p.cmpEax(15);p.jnz('not-last-boot');set(bootDone);p.label('not-last-boot');
  p.push(0xffffffff);p._b(0x57);p.callImport('WaitForSingleObject');check(0,'thread-start');
  p._b(0x57);p.callImport('CloseHandle');check(1,'thread-start-close');
  for(let id=2;id<=16;id++) {call('GetCurrentThreadId');p.cmpEax(id);p.jnz('beforeTid'+id);note('before-wait:'+id);p.label('beforeTid'+id);}
  call('InterlockedIncrement',[readyCount]);p.cmpEax(15);p.jnz('not-last-ready');set(threadReady);p.label('not-last-ready');
  p.push(autoThreads?6000:15000);p._b(0x56);p.callImport('WaitForSingleObject');
  p.cmpEax(0);p.jnz('not-winner');call('InterlockedIncrement',[wins]);p.jmp('wait-done');
  p.label('not-winner');check(258,'thread-timeout');p.label('wait-done');
  p._b(0x56);p.callImport('CloseHandle');check(1,'thread-close');
  for(let id=2;id<=16;id++) {call('GetCurrentThreadId');p.cmpEax(id);p.jnz('nextTid'+id);note('TID:'+id);call('ExitThread',[0]);p.label('nextTid'+id);}
  note('FAIL:bad-TID');call('ExitThread',[254]);
 }
 for(const [f,s]of failures){p.label(f);note('FAIL:'+s);call('ExitProcess',[254]);}
 return p.build('entry');
};
