'use strict';
// Independently authored public Win32 guest synchronization contract.
const {MiniPe}=require('./mini-pe');
module.exports=({mode='parent',api='A',cancel=false,threads=15}={})=>{
 const p=new MiniPe({imports:{'KERNEL32.dll':['CreateEventA','CreateSemaphoreA','ReleaseMutex','CreateMutexA','CreateMutexW','OpenMutexA','OpenMutexW','CreateProcessA','SetEvent','ResetEvent','WaitForSingleObject','WaitForMultipleObjects','CloseHandle','GetLastError','GetCurrentProcess','DuplicateHandle','CreateThread','GetCurrentThreadId','InterlockedIncrement','Sleep','ExitProcess','ExitThread']}});
 const failures=[],m=addr=>({addr}),data=(s,n=4)=>p.data(s,n);
 const call=(n,args=[])=>{for(const a of [...args].reverse())typeof a==='object'?p.pushMem(a.addr):p.push(a);p.callImport(n);};
 const check=(v,s)=>{p.cmpEax(v);const f='f'+failures.length;failures.push([f,s]);p.jnz(f);};
 const ok=s=>{p.testEax();const f='f'+failures.length;failures.push([f,s]);p.jz(f);};
 const name=(s,a=api)=>data('n'+p.blobs.length,a==='W'?Buffer.from(s+'\0','utf16le'):s);
 const note=s=>{call('CreateEventA',[0,1,1,data('marker'+p.blobs.length,'5304:'+s)]);p.pushEax();p.callImport('CloseHandle');};
 const mutex=(h,s,owner=0)=>{call('CreateMutex'+api,[0,owner,s?name(s):0]);ok('create:'+s);p.storeEax(h);};
 const open=(h,s,a=api)=>{call('OpenMutex'+a,[0x100001,0,name(s,a)]);ok('open:'+s);p.storeEax(h);};
 const event=(h,s)=>{call('CreateEventA',[0,1,0,data('event'+p.blobs.length,s)]);ok('event:'+s);p.storeEax(h);};
 const wait=(h,v=0,t=0,s='wait')=>{call('WaitForSingleObject',[m(h),t]);check(v,s);};
 const set=h=>{call('SetEvent',[m(h)]);check(1,'set');};
 const reset=h=>{call('ResetEvent',[m(h)]);check(1,'reset');};
 const release=h=>{call('ReleaseMutex',[m(h)]);check(1,'release');};
 const close=h=>{call('CloseHandle',[m(h)]);check(1,'close');};
 const collision=data('collision');
 const M=data('M'),H=data('H'),D=data('D'),R=data('R'),G=data('G'),ACK=data('ACK'),start=data('start'),boot=data('boot'),count=data('count'),wins=data('wins'),ab=data('ab'),privateM=data('private'),th=data('threads',60),tidout=data('tidout'),si=data('si',68),pi=data('pi',16),self=data('self');
 p.label('entry');
 if(mode.startsWith('isolation')) {
  if(mode==='isolation-seed'){mutex(M,'5304-isolated',1);note('isolation:seed-ready');}
  else {call('OpenMutex'+api,[0x100001,0,name('5304-isolated')]);check(0,'root-open');call('GetLastError');check(2,'root-missing');mutex(M,'5304-isolated');wait(M);release(M);close(M);note('done');}
  p.label('iso-idle');call('Sleep',[10]);p.jmp('iso-idle');
 }else{
 event(R,'5304-ready');event(G,'5304-go');event(ACK,'5304-ack');event(start,'5304-start');event(boot,'5304-boot');
 mutex(privateM,'',1);mutex(H,'');wait(H);release(H);close(H);wait(privateM);
 // Keep the parent's unnamed mutex owned while the child acquires its own.
 if(mode==='child'){release(privateM);release(privateM);close(privateM);}
 call('GetCurrentThreadId');check(1,'main-TID');note(mode+':TID:1');
 if(mode==='parent'){
  mutex(M,'5304-owned',1);wait(M);note('parent:owned-recursion2');
  mutex(ab,'5304-thread-abandon');
  event(collision,'5304-collision');
  call('CreateProcessA',[0,data('cmd','C:\\CHILD.EXE'),0,0,0,0,0,0,si,pi]);check(1,'spawn');
  wait(R,0,10000,'child-ready');reset(R);release(privateM);release(privateM);close(privateM);
  call('GetCurrentProcess');p.storeEax(self);
  open(H,'5304-owned',api==='A'?'W':'A');
  call('DuplicateHandle',[m(self),m(H),m(self),D,0,0,3]);check(1,'duplicate-close-source');
  call('CloseHandle',[m(H)]);check(0,'source-closed');
  call('DuplicateHandle',[m(self),m(H),m(self),H,0,0,2]);check(0,'duplicate-closed');call('GetLastError');check(6,'duplicate-closed-error');
  call('DuplicateHandle',[m(self),m(D),m(self),H,0,0,2]);check(1,'duplicate-same-access');close(H);
  p.loadEax(D);p.storeEax(th);p.loadEax(R);p.storeEax(th+4);
  call('WaitForMultipleObjects',[2,th,1,0]);check(258,'failed-wait-all-preserves-recursion');
  call('WaitForMultipleObjects',[2,th,0,0]);check(0,'mutex-wait-any-recursion');release(D);
  set(R);call('WaitForMultipleObjects',[2,th,1,0]);check(0,'mutex-event-wait-all');release(D);reset(R);
  close(M); // D owns an independent reference, retaining thread ownership.
  release(D);set(G);wait(ACK,0,10000);reset(ACK);reset(G);
  set(G);wait(R,0,10000,'child-before-blocked-wait');reset(R);call('Sleep',[100]);
  if(cancel){note('cancel:parent-held');p.label('cancel-idle');call('Sleep',[30000]);p.jmp('cancel-idle');}
  release(D);wait(ACK,0,10000);reset(ACK);reset(G);
  wait(D,258,25,'child-owned-finite');call('ReleaseMutex',[m(D)]);check(0,'parent-not-owner');call('GetLastError');check(288,'parent-not-owner-error');
  set(G);wait(ACK,0,10000);reset(ACK);reset(G);
  // Child has released final recursion; all actual parent threads may contend.
  for(let i=0;i<threads;i++){p.push(tidout);p.push(0);p.push(0);p.pushLabel('thread');p.push(0);p.push(0);p.callImport('CreateThread');ok('thread-create');p.storeEax(th+i*4);}
  if(threads){wait(boot,0,10000);set(start);call('WaitForMultipleObjects',[threads,th,1,15000]);check(0,'join-threads');p.loadEax(wins);check(threads,'thread-wins');for(let i=0;i<threads;i++)close(th+i*4);}
  // Actual TID2 normally exits owning the separate mutex, retained by parent.
  wait(ab,128,10000,'thread-abandonment');release(ab);close(ab);
  // Child retains its own reference after parent closes D; later owns at exit.
  close(D);set(G);wait(ACK,0,10000);reset(ACK);reset(G);open(M,'5304-owned');
  set(G);wait(pi,0,10000);wait(M,128,10000,'process-abandonment');release(M);close(M);
  call('Sleep',[250]);call('OpenMutex'+api,[0x100001,0,name('5304-owned')]);check(0,'last-reference-missing');call('GetLastError');check(2,'last-reference-error');
  mutex(M,'5304-owned',1);call('GetLastError');check(0,'recreated-new');release(M);close(M);
  wait(M,0xffffffff,0,'closed-wait');call('GetLastError');check(6,'closed-wait-error');
  call('ReleaseMutex',[m(M)]);check(0,'closed-release');call('GetLastError');check(6,'closed-release-error');
  call('OpenMutex'+api,[0x100001,0,name('5304-child-only')]);check(0,'child-exit-references');
  close(collision);close(R);close(G);close(ACK);close(start);close(boot);close(pi);close(pi+4);note('done');p.label('idle');call('Sleep',[10]);p.jmp('idle');
 }else{
  // Public gate establishes parent ownership before independently probing it.
  mutex(M,'5304-owned');note('child:probe-owned');wait(M,258,0,'same-TID-cross-process-blocked');
  mutex(H,'5304-owned',1);call('GetLastError');check(183,'existing-owner-ignored');
  open(D,'5304-owned',api==='A'?'W':'A');close(H);
  call('ReleaseMutex',[m(D)]);check(0,'same-TID-not-owner');call('GetLastError');check(288,'same-TID-not-owner-error');
  wait(D,258,25,'child-finite-timeout');
  call('CreateMutex'+api,[0,0,name('5304-collision')]);check(0,'event-collision-create');call('GetLastError');check(6,'event-collision-error');
  call('OpenMutex'+api,[0x100001,0,name('5304-collision')]);check(0,'event-collision-open');call('GetLastError');check(6,'event-collision-open-error');
  call('CreateSemaphoreA',[0,1,2,data('semaphoreCollision','5304-owned')]);check(0,'mutex-semaphore-collision');call('GetLastError');check(6,'mutex-semaphore-error');
  call('CreateEventA',[0,1,0,data('reverseCollision','5304-owned')]);check(0,'mutex-collision-create');call('GetLastError');check(6,'mutex-collision-error');
  set(R);wait(G,0,10000);reset(G);wait(D,258,0,'one-release-still-owned');note('child:one-release-blocked');set(ACK);
  wait(G,0,10000);reset(G);
  note('before-wait:child');set(R);wait(D,0,cancel?15000:10000,'child-blocked-acquire');wait(M);release(M); // retain one recursion
  note('child:acquired');set(ACK);wait(G,0,10000);reset(G);release(D);note('child:final-release');set(ACK);
  wait(G,0,15000);reset(G);wait(M);close(D);mutex(H,'5304-child-only',1);note('child:owns-at-exit');set(ACK);
  wait(G,0,10000);close(M);note('child:normal-exit');call('ExitProcess',[37]);
 }
 p.label('thread');
 call('GetCurrentThreadId');
 for(let id=2;id<=16;id++){p.cmpEax(id);p.jz('tid'+id);}note('FAIL:thread-TID');call('ExitThread',[254]);
 for(let id=2;id<=16;id++){p.label('tid'+id);note('TID:'+id);p.jmp('thread-body');}
 p.label('thread-body');call('InterlockedIncrement',[count]);p.cmpEax(threads);p.jnz('not-last');set(boot);p.label('not-last');wait(start,0,10000);
 // Shared process handles are valid on the actual calling thread.
 call('OpenMutex'+api,[0x100001,0,name('5304-owned')]);ok('thread-open');p._b(0x89,0xc6); // ESI retains this thread's independent handle.
 p.push(10000);p._b(0x56);p.callImport('WaitForSingleObject');check(0,'thread-acquire');
 p.push(0);p._b(0x56);p.callImport('WaitForSingleObject');check(0,'thread-recursion');
 p._b(0x56);p.callImport('ReleaseMutex');check(1,'thread-release1');p._b(0x56);p.callImport('ReleaseMutex');check(1,'thread-release2');
 p._b(0x56);p.callImport('CloseHandle');check(1,'thread-close');call('InterlockedIncrement',[wins]);call('GetCurrentThreadId');p.cmpEax(2);p.jz('abandon');call('ExitThread',[0]);
 p.label('abandon');wait(ab);note('thread:normal-exit-owning');call('ExitThread',[0]);
 }
 for(const [f,s]of failures){p.label(f);note('FAIL:'+s);call('ExitProcess',[254]);}
 return p.build('entry');
};
