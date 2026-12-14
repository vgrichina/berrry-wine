'use strict';
// Authored current-process CreateThread PE. Guest checks, never host TLS simulation.
const {MiniPe, IMAGE_BASE} = require('./mini-pe');
module.exports = function fixture({callbacks = true} = {}) {
  const p = new MiniPe({imports:{'KERNEL32.dll':['CreateThread','ResumeThread','WaitForSingleObject','GetExitCodeThread','CloseHandle','GetCurrentThreadId','Sleep','ExitThread','ExitProcess','OutputDebugStringA']}});
  const source = p.data('source', Buffer.from('785634121327394b5d6f8193a5b7c9dbed21436587','hex'));
  const raw=13, zero=7, template=source+4;
  const guards=p.data('guards',Buffer.from('78563412abababab21436587','hex')), index=guards+4;
  const dir=p.data('tls',24), array=p.data('array',8);
  // Rows indexed by actual public TID: block, attach count, entered, detached.
  const rows=p.data('rows',17*16), handles=p.data('handles',15*4), tids=p.data('tids',15*4), code=p.data('code',4);
  const failure=p.data('failure',4);
  const fail=[];
  const note=s=>{p.push(p.data('note'+p.blobs.length,'5496:'+s));p.callImport('OutputDebugStringA');};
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
    p.push(1);p.callImport('Sleep');p._b(0x5e,0x5b);abi(2);p.ret(12);
    p.label('detach');tid();tls();field(8,1,'detach-after-entry');field(12,0,'detach-once');
    p.push(1);p.callImport('Sleep');p._b(0xff,0x43,12);p._b(0x5e,0x5b);abi(3);p.movEax(0x76543210);p.ret(12);
  }
  p.label('thread');p._b(0x53,0x56);tid();tls();bytes();
  if(callbacks)field(4,1,'initializer-before-entry');
  p._b(0x89,0x33,0xff,0x43,8,0xc6,0x06,0x91);
  p.push(1);p.callImport('Sleep');bytes(true);
  p._b(0x5e,0x5b,0x8b,0x44,0x24,4); // actual DWORD parameter survives yields
  p._b(0xa9);p._d(1);p.jz('normalReturn');p.pushEax();p.callImport('ExitThread');
  p.label('normalReturn');p.ret(4);
  p.label('entry');tls();bytes();p._b(0xc6,0x06,0xe1); // primary write must never seed a child
  p._b(0x89,0xf0);p.storeEax(rows+16);
  for(let n=0;n<15;n++){
    p.push(tids+n*4);p.push(4);p.push(0x87650000+n);p.pushLabel('thread');p.push(0);p.push(0);p.callImport('CreateThread');nz('create');p.storeEax(handles+n*4);
  }
  // All fifteen live slots occupied before admission: actual TIDs 2..16.
  for(let n=0;n<15;n++){p.loadEax(tids+n*4);check(n+2,'actual-tid');p.pushMem(handles+n*4);p.callImport('ResumeThread');check(1,'resume');}
  for(let n=0;n<15;n++){
    p.push(0xffffffff);p.pushMem(handles+n*4);p.callImport('WaitForSingleObject');check(0,'join');
    p.loadEax(failure);p.testEax();p.jnz('reportChild');
    p.loadEax(rows+(n+2)*16+12);check(callbacks?1:0,'completion-after-detach');
    p.push(code);p.pushMem(handles+n*4);p.callImport('GetExitCodeThread');check(1,'get-code');p.loadEax(code);check(0x87650000+n,'DWORD-code');
    p.pushMem(handles+n*4);p.callImport('CloseHandle');check(1,'close');
  }
  tls();p._b(0x0f,0xb6,0x06);check(0xe1,'primary-isolated');
  // Distinct live blocks, including primary; check the same stored identities
  // after join, without dereferencing any retired child-owned allocation.
  for(let a=1;a<=16;a++)for(let b=1;b<a;b++){
    p.loadEax(rows+a*16);p._b(0x3b,0x05);p._d(rows+b*16);const f='fail'+fail.length;fail.push([f,'block-alias']);p.jz(f);
  }
  note('PASS');p.push(37);p.callImport('ExitProcess');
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
  return {bytes:bytesOut,dir,index,rows,handles,tids,raw,zero,template};
};
