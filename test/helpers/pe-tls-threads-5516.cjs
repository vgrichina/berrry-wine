'use strict';
// Authored current-process CreateThread PE. Guest checks, never host TLS simulation.
const {MiniPe, IMAGE_BASE} = require('./mini-pe');
module.exports = function fixture({callbacks = true, count = 15, rounds = 1} = {}) {
  const p = new MiniPe({imports:{'KERNEL32.dll':['CreateThread','ResumeThread','WaitForSingleObject','GetExitCodeThread','CloseHandle','GetCurrentThreadId','Sleep','ExitThread','ExitProcess','OutputDebugStringA','CreateEventA','SetEvent','DuplicateHandle']}});
  const source = p.data('source', Buffer.from('785634121327394b5d6f8193a5b7c9dbed21436587','hex'));
  const raw=13, zero=7, template=source+4;
  const guards=p.data('guards',Buffer.from('78563412abababab21436587','hex')), index=guards+4;
  const dir=p.data('tls',24), array=p.data('array',8);
  // Rows indexed by actual public TID: block, attach count, entered, detached.
  const rows=p.data('rows',17*16), handles=p.data('handles',15*4), tids=p.data('tids',15*4), code=p.data('code',4);
  const failure=p.data('failure',4), ready=p.data('ready',4), barrier=p.data('barrier',4), alias=p.data('alias',4);
  const marker=p.data('marker',4), oldAliases=p.data('oldAliases',rounds*4);
  const pass=p.data('pass',4);
  const admission=p.data('admission',4);
  const reusedTids=p.data('reusedTids',rounds*4);
  const wait=addr=>{p.push(0xffffffff);p.pushMem(addr);p.callImport('WaitForSingleObject');check(0,'event-wait');};
  const signal=addr=>{p.pushMem(addr);p.callImport('SetEvent');check(1,'event-signal');};
  const fail=[];
  const note=s=>{p.push(p.data('note'+p.blobs.length,'5516:'+s));p.callImport('OutputDebugStringA');};
  const check=(v,label)=>{p.cmpEax(v); const f='fail'+fail.length;fail.push([f,label]);p.jnz(f);};
  const nz=label=>{p.testEax();const f='fail'+fail.length;fail.push([f,label]);p.jz(f);};
  const tid=()=>{p.callImport('GetCurrentThreadId');p._b(0x89,0xc3,0xc1,0xe3,0x04,0x81,0xc3);p._d(rows);}; // ebx=row
  const field=(off,v,label)=>{p._b(0x8b,0x43,off);check(v,label);};
  const tls=()=>{p.loadEax(index);p._b(0x89,0xc1,0x64,0xa1);p._d(0x2c);p._b(0x8b,0x34,0x88,0x89,0xf0);nz('missing-child-block');}; // esi=block
  const bytes=(changed=false)=>{
    for(let i=0;i<raw+zero;i++){p._b(0x0f,0xb6,0x86);p._d(i);check(changed&&i===0?0x91:i<raw?Buffer.from('1327394b5d6f8193a5b7c9dbed','hex')[i]:0,'template-zero-'+i);}
  };
  const abi=reason=>{for(const [off,v] of [[4,IMAGE_BASE],[8,reason],[12,0]]){p._b(0x8b,0x44,0x24,off);check(v,'callback-arg-'+off);}};
  if(callbacks){
    p.dataLabel('array',0,'callback'); p.label('callback');
    p._b(0x53,0x56); // preserve ebx/esi; args now at 12/16/20
    p._b(0x8b,0x44,0x24,16);p.cmpEax(1);p.jz('processAttach');p.cmpEax(2);p.jz('attach');p.cmpEax(3);p.jz('detach');p.jmp('badReason');
    p.label('processAttach');p._b(0x5e,0x5b);abi(1);p.ret(12);
    p.label('attach');tid();tls();bytes();p._b(0x89,0x33);field(4,0,'attach-once');p._b(0xff,0x43,4);
    signal(ready);p.push(80);p.callImport('Sleep');p._b(0xff,0x43,4);p._b(0x5e,0x5b);abi(2);p.ret(12);
    p.label('detach');tid();tls();field(8,1,'detach-after-entry');field(12,0,'detach-once');
    p._b(0xc7,0x43,12);p._d(1);p.push(80);p.callImport('Sleep');p._b(0xff,0x43,12);p._b(0x5e,0x5b);abi(3);p.movEax(0x76543210);p.ret(12);
  }
  p.label('thread');p._b(0x53,0x56);tid();tls();bytes();
  if(callbacks)field(4,2,'initializer-before-entry');
  if(callbacks)wait(barrier);
  p._b(0x89,0x33,0xff,0x43,8,0xc6,0x06,0x91);
  p.push(80);p.callImport('Sleep');bytes(true);
  p._b(0x5e,0x5b,0x8b,0x44,0x24,4); // actual DWORD parameter survives yields
  p._b(0xa9);p._d(1);p.jz('normalReturn');p.pushEax();p.callImport('ExitThread');
  p.label('normalReturn');p.ret(4);
  p.label('entry');
  for(const addr of [ready,barrier,admission]){p.push(0);p.push(0);p.push(1);p.push(0);p.callImport('CreateEventA');nz('event-create');p.storeEax(addr);}
  tls();bytes();p._b(0xc6,0x06,0xe1); // primary write must never seed a child
  p._b(0x89,0xf0);p.storeEax(rows+16);
  for(let n=0;n<count;n++){
    p.push(tids+n*4);p.push(4);p.push(0x87650000+n);p.pushLabel('thread');p.push(0);p.push(0);p.callImport('CreateThread');nz('create');p.storeEax(handles+n*4);
  }
  signal(admission);p.push(80);p.callImport('Sleep');
  // All fifteen live slots occupied before admission: actual TIDs 2..16.
  for(let n=0;n<count;n++){p.loadEax(tids+n*4);check(n+2,'actual-tid');p.pushMem(handles+n*4);p.callImport('ResumeThread');check(1,'resume');}
  if(callbacks){wait(ready);signal(barrier);}
  for(let n=0;n<count;n++){
    p.push(0xffffffff);p.pushMem(handles+n*4);p.callImport('WaitForSingleObject');check(0,'join');
    p.loadEax(failure);p.testEax();p.jnz('reportChild');
    p.loadEax(rows+(n+2)*16+12);check(callbacks?2:0,'completion-after-detach');
    p.push(code);p.pushMem(handles+n*4);p.callImport('GetExitCodeThread');check(1,'get-code');p.loadEax(code);check(0x87650000+n,'DWORD-code');
    p.pushMem(handles+n*4);p.callImport('CloseHandle');check(1,'close');
  }
  tls();p._b(0x0f,0xb6,0x06);check(0xe1,'primary-isolated');
  // Distinct live blocks, including primary; check the same stored identities
  // after join, without dereferencing any retired child-owned allocation.
  for(let a=1;a<=count+1;a++)for(let b=1;b<a;b++){
    p.loadEax(rows+a*16);p._b(0x3b,0x05);p._d(rows+b*16);const f='fail'+fail.length;fail.push([f,'block-alias']);p.jz(f);
  }
  for(let r=1;r<rounds;r++){
    // Reset row for the next incarnation; template must come from the recipe.
    for(let tid=2;tid<=16;tid++)for(let off=0;off<16;off+=4){p.movEax(0);p.storeEax(rows+tid*16+off);}
    p.push(tids);p.push(4);p.push(0x98760000+r);p.pushLabel('thread');p.push(0);p.push(0);p.callImport('CreateThread');nz('reuse-create');p.storeEax(handles);
    p.loadEax(tids);p.storeEax(reusedTids+r*4);
    p.push(2);p.push(0);p.push(0);p.push(alias);p.push(0xffffffff);p.pushMem(handles);p.push(0xffffffff);p.callImport('DuplicateHandle');check(1,'alias-create');
    p.loadEax(alias);p.storeEax(oldAliases+r*4);
    p.pushMem(handles);p.callImport('ResumeThread');check(1,'reuse-resume');
    p.push(0xffffffff);p.pushMem(alias);p.callImport('WaitForSingleObject');check(0,'alias-join');
    p.loadEax(failure);p.testEax();p.jnz('reportChild');
    p.loadEax(tids);p._b(0xc1,0xe0,0x04,0x05);p._d(rows);p._b(0x89,0xc3);field(12,callbacks?2:0,'reuse-detach');
    p.push(code);p.pushMem(alias);p.callImport('GetExitCodeThread');check(1,'alias-code');p.loadEax(code);check(0x98760000+r,'alias-DWORD');
    p.pushMem(handles);p.callImport('CloseHandle');check(1,'reuse-close');
    // Leave the alias open through next creation: it must retain old identity.
    p.movEax(r);p.storeEax(marker);
    for(let old=1;old<r;old++){
      p.push(code);p.pushMem(oldAliases+old*4);p.callImport('GetExitCodeThread');check(1,'stale-alias-query');
      p.loadEax(code);check(0x98760000+old,'stale-alias-incarnation');
    }
  }
  for(let r=1;r<rounds;r++){p.pushMem(oldAliases+r*4);p.callImport('CloseHandle');check(1,'alias-close');}
  for(const [addr,v] of [[source,0x12345678],[source+4+raw,0x87654321],[guards,0x12345678],[guards+8,0x87654321]]){p.loadEax(addr);check(v,'source-index-guard');}
  p.movEax(0x55160001);p.storeEax(pass);note('PASS');p.push(37);p.callImport('ExitProcess');
  p.label('badReason');note('FAIL:reason');p.push(254);p.callImport('ExitProcess');
  p.label('reportChild');
  for(let i=0;i<fail.length;i++){p.cmpEax(i+1);p.jz('report'+i);}
  p.jmp('badReason');
  for(const [i,[f,label]] of fail.entries()){
    p.label(f);p.movEax(i+1);p.storeEax(failure);p.callImport('GetCurrentThreadId');p.cmpEax(1);p.jz('report'+i);
    p.push(254);p.callImport('ExitThread');
    p.label('report'+i);note('FAIL:'+label);p.push(254);p.callImport('ExitProcess');
  }
  const bytesOut=p.build('entry'),offset=a=>0x200+a-0x401000;
  for(const [off,v] of [[0,template],[4,template+raw],[8,index],[12,callbacks?array:0],[16,zero]])bytesOut.writeUInt32LE(v,offset(dir)+off);
  bytesOut.writeUInt32LE(dir-IMAGE_BASE,0x58+96+9*8);bytesOut.writeUInt32LE(24,0x58+100+9*8);
  return {bytes:bytesOut,dir,index,rows,handles,tids,raw,zero,template,failure,ready,barrier,alias,marker,pass,admission,reusedTids,count,rounds,failureLabels:fail.map(([,name])=>name)};
};
