'use strict';
// Authored guest initialization only: no OS hooks or application binaries.
const {MiniPe,IMAGE_BASE}=require('./mini-pe');
module.exports=function fixture({count=2,tid=1,pause=false}={}) {
  const p=new MiniPe({imports:{'KERNEL32.dll':['GetCurrentThreadId','Sleep','OutputDebugStringA','ExitProcess',...(pause?['OpenEventA','SetEvent','CloseHandle','WaitForSingleObject']:[])]}});
  const order=p.data('order',4),stack=p.data('stack',4),tls=p.data('tls',24),array=p.data('array',(count+2)*4);
  const failures=[];
  const check=(v,label)=>{p.cmpEax(v);const f='fail'+failures.length;failures.push([f,label]);p.jnz(f);};
  const note=s=>{p.push(p.data('note'+p.blobs.length,'5452:'+s));p.callImport('OutputDebugStringA');};
  for(let i=0;i<count;i++) {
    p.dataLabel('array',i*4,'cb'+i);p.label('cb'+i);
    for(const [off,value] of [[4,IMAGE_BASE],[8,1],[12,0]]){p._b(0x8b,0x44,0x24,off);check(value,'arg'+off);}
    p.loadEax(order);check(i,'order'+i);p.incMem(order);
    // Callback stack is exactly one stdcall frame below the EXE's stack.
    p._b(0x8d,0x44,0x24,16);if(i===0)p.storeEax(stack);else {p._b(0x3b,0x05);p._d(stack);const f='fail'+failures.length;failures.push([f,'callback-stack']);p.jnz(f);}
    p.callImport('GetCurrentThreadId');check(tid,'callback-tid');note('callback:'+i);
    // Exercise a scheduler yield inside an outstanding callback frame.
    p.push(1);p.callImport('Sleep');p.movEax(0x76543210);p.ret(12);
  }
  // Poison after the first terminator must never be reached.
  p.dataLabel('array',(count+1)*4,'poison');p.label('poison');note('FAIL:past-null');p.push(253);p.callImport('ExitProcess');
  p.label('entry');p.loadEax(order);check(count,'missing-attach');
  if(count){p._b(0x89,0xe0,0x3b,0x05);p._d(stack);const f='fail'+failures.length;failures.push([f,'entry-stack']);p.jnz(f);}
  p.callImport('GetCurrentThreadId');check(tid,'entry-tid');note('entry');
  if(pause){
    const handle=p.data('readyHandle',4);
    p.push(p.data('readyName','5452:tls-ready'));p.push(0);p.push(0x1f0003);p.callImport('OpenEventA');p.storeEax(handle);
    p.pushEax();p.callImport('SetEvent');check(1,'ready-event');p.pushMem(handle);p.callImport('CloseHandle');check(1,'ready-close');
    p.push(p.data('gateName','5452:tls-gate'));p.push(0);p.push(0x1f0003);p.callImport('OpenEventA');p.storeEax(handle);
    p.push(0xffffffff);p.pushMem(handle);p.callImport('WaitForSingleObject');check(0,'gate-release');p.pushMem(handle);p.callImport('CloseHandle');check(1,'gate-close');
  }
  p.push(37);p.callImport('ExitProcess');
  for(const [f,label] of failures){p.label(f);note('FAIL:'+label);p.push(254);p.callImport('ExitProcess');}
  const bytes=p.build('entry'),offset=a=>0x200+a-0x401000;
  bytes.writeUInt32LE(array,offset(tls)+12);
  bytes.writeUInt32LE(tls-IMAGE_BASE,0x58+96+9*8);bytes.writeUInt32LE(24,0x58+100+9*8);
  return {bytes,order,stack,tls,array,offset};
};
// Snapshot checkpoints are admitted through a public ready event emitted only
// after callback/entry assertions. No timing assumption establishes post-init.
module.exports.snapshotParent=function(checkpoint) {
  const p=new MiniPe({imports:{'KERNEL32.dll':['CreateEventA','CreateProcessA','GetExitCodeProcess','WaitForSingleObject','ResumeThread','CloseHandle','SetEvent','Sleep','OutputDebugStringA','ExitProcess']}});
  const pi=p.data('pi',16),si=p.data('si',68),event=p.data('event',4),gate=p.data('gate',4),out=p.data('out',4),fail=[];
  const call=(api,args)=>{for(const a of [...args].reverse())typeof a==='object'?p.pushMem(a.mem):p.push(a);p.callImport(api);};
  const check=(v,label)=>{p.cmpEax(v);const f='fail'+fail.length;fail.push([f,label]);p.jnz(f);};
  const note=s=>call('OutputDebugStringA',[p.data('note'+p.blobs.length,s)]);
  const hold=()=>{p.movEcx(500);const loop='hold'+p.code.length;p.label(loop);p._b(0x51);call('Sleep',[1]);p._b(0x59);p.decEcx();p.jnz(loop);};
  p.label('entry');call('CreateEventA',[0,1,0,p.data('gateName','5452:tls-gate')]);p.storeEax(gate);call('CreateEventA',[0,1,0,p.data('ready','5452:tls-ready')]);p.storeEax(event);
  p.movEax(68);p.storeEax(si);call('CreateProcessA',[0,p.data('cmd','C:\\CHILD.EXE'),0,0,0,4,0,0,si,pi]);check(1,'create');
  p.loadEax(pi+12);check(1,'actual-primary-TID');
  call('WaitForSingleObject',[{mem:event},0]);check(258,'no-ready-before-resume');
  if(checkpoint==='pre'){note('5400:checkpoint:pre');hold();}
  note('5400:parent:resume');call('ResumeThread',[{mem:pi+4}]);check(1,'resume');
  call('WaitForSingleObject',[{mem:event},10000]);check(0,'ready-after-entry');
  if(checkpoint==='post'){note('5400:checkpoint:live');hold();}
  call('SetEvent',[{mem:gate}]);check(1,'release-gate');
  call('WaitForSingleObject',[{mem:pi},15000]);check(0,'child-exit');call('GetExitCodeProcess',[{mem:pi},out]);check(1,'query');p.loadEax(out);check(37,'child-code');
  for(const mem of [pi+4,pi,event,gate]){call('CloseHandle',[{mem}]);check(1,'close');}
  note('5400:parent:done');call('ExitProcess',[0]);
  for(const [f,label] of fail){p.label(f);note('5452:FAIL:parent:'+label);call('ExitProcess',[254]);}
  return p.build('entry');
};
