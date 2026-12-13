'use strict';
// Authored guest-only public API contract; never an operating-system target.
const { MiniPe } = require('./mini-pe');
module.exports = ({ child = false, wide = false, code = 37, flags = 4, sibling = false, pipe = false, direct = false, checkpoint = '', dll = false, early = false, exitThread = false, terminate = false, hold = false, resuspend = false, closeProcess = false } = {}) => {
  const p = new MiniPe({ imports: { ...(dll && child ? {'authored5400.dll':['ContractExport']} : {}), 'KERNEL32.dll': ['CreateProcessA','CreateProcessW','GetCurrentProcess','GetCurrentThreadId',
    'TerminateProcess','GetExitCodeThread','GetExitCodeProcess','SuspendThread','ResumeThread','DuplicateHandle','CloseHandle',
    'GetHandleInformation','SetHandleInformation','WaitForSingleObject','CreateThread','Sleep','ExitThread','ExitProcess',
    'CreateEventA','OpenEventA','SetEvent','CreatePipe','GetStdHandle','ReadFile','WriteFile','OutputDebugStringA'] } });
  const failures = [], m = mem => ({ mem });
  const call = (api, args = []) => { for (const a of [...args].reverse()) typeof a === 'object' ? p.pushMem(a.mem) : p.push(a); p.callImport(api); };
  const data = (n, v = 4) => p.data(n, v);
  const note = s => call('OutputDebugStringA', [data('note'+p.blobs.length, '5400:'+s)]);
  const check = (v, label) => { p.cmpEax(v); const f = 'fail'+failures.length; failures.push({ f,label }); p.jnz(f); };
  const nz = label => { p.testEax(); const f='fail'+failures.length; failures.push({f,label}); p.jz(f); };
  const pi=data('pi',16), si=data('si',68), out=data('out'), alias=data('alias'), dup=data('dup'), self=data('self'), tid=data('tid'), thread=data('thread');
  const gate=data('gate'),ready=data('ready');
  const gateName=data('gateName','5400:gate'),readyName=data('readyName','5400:ready');
  const read=data('read'), write=data('write'), bytes=data('bytes');
  const wait = (h,v,ms=0) => {call('WaitForSingleObject',[h,ms]);check(v,'wait:'+v);};
  const query = (api,h,v) => {call(api,[h,out]);check(1,api+':BOOL');p.loadEax(out);check(v,api+':DWORD');};
  const checkpointHold = () => { const counter=data('hold'+p.blobs.length);p.movEax(500);p.storeEax(counter);const label='hold'+p.code.length;p.label(label);call('Sleep',[1]);p._b(0xff,0x0d);p._d(counter);p.jnz(label); };
  const close = h => {call('CloseHandle',[h]);check(1,'close');};
  p.label('entry');call('GetCurrentThreadId');check(1,'actual main TID');
  if(child) {
    note('child:entry');if(dll){call('ContractExport');check(1,'real DLL export');}
    if(pipe) { call('GetStdHandle',[0xfffffff5]); p.storeEax(write); const marker=data('stdout','5400:child:stdout\n'); call('WriteFile',[m(write),marker,18,bytes,0]);check(1,'stdout'); }
    if(sibling) {
      p.push(tid);p.push(4);p.push(0);p.pushLabel('sibling');p.push(0);p.push(0);p.callImport('CreateThread');nz('create sibling');p.storeEax(thread);
      p.loadEax(tid);check(2,'actual sibling TID');call('ResumeThread',[m(thread)]);check(1,'resume sibling');
      call('ExitThread',[37]);p.label('sibling');call('GetCurrentThreadId');check(2,'running sibling TID');
      if(checkpoint)checkpointHold();else call('Sleep',[10000]);note('child:sibling-end');call('ExitThread',[code]);
    } else {if(checkpoint==='live')checkpointHold();if(resuspend){call('OpenEventA',[0x1f0003,0,gateName]);nz('open gate');p.storeEax(gate);call('OpenEventA',[0x1f0003,0,readyName]);nz('open ready');p.storeEax(ready);call('SetEvent',[m(ready)]);check(1,'publish ready');wait(m(gate),0,0xffffffff);}note('child:body-end');call(exitThread?'ExitThread':'ExitProcess',[code]);}
  } else {
    if(resuspend){call('CreateEventA',[0,1,0,gateName]);nz('gate');p.storeEax(gate);call('CreateEventA',[0,1,0,readyName]);nz('ready');p.storeEax(ready);}
    call('GetCurrentProcess');p.storeEax(self);p.movEax(68);p.storeEax(si);
    if(pipe) {
      const sa=Buffer.alloc(12);sa.writeUInt32LE(12);sa.writeUInt32LE(1,8);
      call('CreatePipe',[read,write,data('sa',sa),0]);check(1,'pipe');
      p.movEax(0x100);p.storeEax(si+44);p.loadEax(write);p.storeEax(si+60);p.storeEax(si+64);
    }
    call(wide?'CreateProcessW':'CreateProcessA',[0,data('cmd',wide?Buffer.from('C:\\CHILD.EXE\0','utf16le'):'C:\\CHILD.EXE'),0,0,+pipe,flags,0,0,si,pi]);check(1,'create');
    note('parent:created');
    if(flags) {wait(m(pi),258,checkpoint || early ? 0 : 1200);query('GetExitCodeProcess',m(pi),259);note('parent:before-resume');}
    p.loadEax(pi+12);check(1,'published actual primary TID');
    if(closeProcess){const processCopy=data('processCopy');call('DuplicateHandle',[m(self),m(pi),m(self),processCopy,0,0,2]);check(1,'duplicate process');close(m(pi));p.loadEax(processCopy);p.storeEax(pi);}
    if(direct) {p.loadEax(pi+4);p.storeEax(alias);} else {
      call('DuplicateHandle',[m(self),m(pi+4),m(self),dup,0,1,2]);check(1,'duplicate primary');
      close(m(pi+4));call('ResumeThread',[m(pi+4)]);check(0xffffffff,'closed resume');
      call('DuplicateHandle',[m(self),m(dup),m(self),alias,0,0,3]);check(1,'duplicate close source');
      call('GetExitCodeThread',[m(dup),out]);check(0,'closed alias query');
    }
    call('SetHandleInformation',[m(alias),3,3]);check(1,'set primary flags');call('GetHandleInformation',[m(alias),out]);check(1,'get flags');p.loadEax(out);check(3,'flags');
    call('CloseHandle',[m(alias)]);check(0,'protected close');call('SetHandleInformation',[m(alias),2,0]);check(1,'clear protection');
    call('DuplicateHandle',[0x1234,m(alias),m(self),out,0,0,2]);check(0,'invalid source process');
    call('DuplicateHandle',[m(self),m(alias),0x1234,out,0,0,2]);check(0,'invalid target process');
    call('ResumeThread',[m(pi)]);check(0xffffffff,'process resume wrong type');
    call('SuspendThread',[m(pi)]);check(0xffffffff,'process suspend wrong type');
    if(hold){close(m(alias));note('parent:parked');p.label('parked');call('Sleep',[100]);p.jmp('parked');}
    if(terminate){call('TerminateProcess',[m(pi),code]);check(1,'terminate suspended');}
    if(flags && !terminate) {
      if(checkpoint==='pre') {note('checkpoint:pre');checkpointHold();}
      query('GetExitCodeThread',m(alias),259);wait(m(alias),258);
      call('SuspendThread',[m(alias)]);check(1,'nested suspend');call('ResumeThread',[m(alias)]);check(2,'nested resume');wait(m(alias),258,100);
      note('parent:resume');call('ResumeThread',[m(alias)]);check(1,'resume');if(!checkpoint){call('ResumeThread',[m(alias)]);check(0,'zero resume');}
    }
    if(resuspend){wait(m(ready),0,10000);call('SuspendThread',[m(alias)]);check(0,'resuspend live');call('SetEvent',[m(gate)]);check(1,'release suspended gate');wait(m(pi),258,150);query('GetExitCodeThread',m(alias),259);call('ResumeThread',[m(alias)]);check(1,'resume live');}
    if(checkpoint==='live') {note('checkpoint:live');checkpointHold();}
    call('GetExitCodeThread',[m(pi),out]);check(0,'process wrong type');call('GetExitCodeProcess',[m(alias),out]);check(0,'thread wrong type');
    if(sibling) {wait(m(alias),0,10000);query('GetExitCodeThread',m(alias),37);query('GetExitCodeProcess',m(pi),259);wait(m(pi),258);note('parent:primary-exited-sibling-live');if(checkpoint==='exited'){note('checkpoint:exited');checkpointHold();}}
    wait(m(pi),0,15000);query('GetExitCodeProcess',m(pi),code);wait(m(alias),0,10000);query('GetExitCodeThread',m(alias),sibling?37:code);
    if(pipe){const buffer=data('pipebuffer',32);call('ReadFile',[m(read),buffer,18,bytes,0]);check(1,'read stdout');p.loadEax(bytes);check(18,'stdout length');p.loadEax(buffer);check(0x30303435,'stdout marker');note('parent:pipe-read');}
    close(m(pi));query('GetExitCodeThread',m(alias),sibling?37:code);close(m(alias));note('parent:done');call('ExitProcess',[0]);
  }
  for(const {f,label} of failures){p.label(f);note('FAIL:'+label);call('ExitProcess',[254]);}
  return p.build('entry');
};
// Minimal independently authored relocatable DLL: an observable attach and a
// real export. No application binary or historical Windows oracle is used.
module.exports.dll = () => {
  const p=new MiniPe({imports:{'KERNEL32.dll':['OutputDebugStringA']}}),rel=[];
  const push=p.push.bind(p),imp=p.callImport.bind(p);
  p.push=x=>{if(x>=0x400000)rel.push(p.code.length+1);push(x);};
  p.callImport=n=>{rel.push(p.code.length+2);imp(n);};
  const exp=p.data('exports',64),name=p.data('dllname','authored5400.dll'),func=p.data('exportname','ContractExport'),reloc=p.data('reloc',32);
  const marker=p.data('marker','5400:child:DllMain'),detach=p.data('detach','5400:child:DllThreadDetach');
  p.label('attach');p._b(0x8b,0x44,0x24,0x08);p.cmpEax(1);p.jnz('detach');
  p.push(marker);p.callImport('OutputDebugStringA');p.jmp('return');
  p.label('detach');p.cmpEax(3);p.jnz('return');p.push(detach);p.callImport('OutputDebugStringA');
  p.label('return');p.movEax(1);p.ret(12);
  p.label('export');p.movEax(1);p.ret();
  const bytes=p.build('attach'),opt=0x58,off=a=>0x200+a-0x401000,codeAt=(p.dataCursor+15)&~15;
  bytes.writeUInt16LE(0x210f,0x56);const write=(a,o,v)=>bytes.writeUInt32LE(v>>>0,off(a)+o);
  write(exp,12,name-0x400000);write(exp,16,1);write(exp,20,1);write(exp,24,1);write(exp,28,exp-0x400000+40);write(exp,32,exp-0x400000+44);write(exp,36,exp-0x400000+48);
  write(exp,40,0x1000+codeAt+p.labels.get('export'));write(exp,44,func-0x400000);
  bytes.writeUInt32LE(exp-0x400000,opt+96);bytes.writeUInt32LE(64,opt+100);
  write(reloc,0,0x1000);const size=(8+rel.length*2+3)&~3;write(reloc,4,size);
  rel.forEach((at,i)=>bytes.writeUInt16LE(0x3000|(codeAt+at),off(reloc)+8+i*2));
  bytes.writeUInt32LE(reloc-0x400000,opt+96+5*8);bytes.writeUInt32LE(size,opt+100+5*8);return bytes;
};
