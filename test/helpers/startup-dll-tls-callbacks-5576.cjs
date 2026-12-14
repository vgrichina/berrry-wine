'use strict';
// Independently authored PE32 EXE + DLL. No external binary or native oracle.
const { MiniPe, IMAGE_BASE: B } = require('./mini-pe');
const off = va => va - B - 0x1000 + 0x200;
function library({ callbacks = true } = {}) {
  const p = new MiniPe({ imports: { 'KERNEL32.dll': ['GetCurrentThreadId', 'Sleep'] } });
  const source = p.data('source', Buffer.from('61626364202122232425262728292a2b2c71727374', 'hex'));
  const guards = p.data('guards', Buffer.from('78563412abababab21436587', 'hex')), index = guards + 4;
  const dir = p.data('directory', 24), array = p.data('callbacks', 8);
  const rows = p.data('rows', 17 * 32), failure = p.data('failure', 4);
  const exp = p.data('export', 40), names = p.data('names', 4), ords = p.data('ordinals', 4), funcs = p.data('functions', 4);
  const name = p.data('name', 'TLS5576.dll'), symbol = p.data('symbol', 'Block5576');
  const reloc = p.data('reloc', 512), relocWords = [];
  const emit = p._d.bind(p);
  p._d = v => { if ((v >>> 0) >= B && (v >>> 0) < B + 0x100000) relocWords.push(p.code.length); emit(v); };
  const failures = [];
  const check = (v, label, epilogue = 'return') => { p.cmpEax(v); const target = 'fail' + failures.length; failures.push([target,label,epilogue]); p.jnz(target); };
  const block = () => { p.loadEax(index); p._b(0x89,0xc1,0x64,0xa1); p._d(0x2c); p._b(0x8b,0x04,0x88); };
  p.label('block'); p.callImport('GetCurrentThreadId');p._b(0x89,0xc2,0xc1,0xe2,5,0x81,0xc2);p._d(rows);block();p.ret();
  p.label('callback'); p._b(0x53,0x56,0x57); // preserve EBX/ESI/EDI
  p._b(0x8b,0x44,0x24,16); // actual module, relocated independently below
  const moduleCheck = p.code.length + 1; p.cmpEax(B); const badModule='fail'+failures.length; failures.push([badModule,'module']);p.jnz(badModule);
  p._b(0x8b,0x44,0x24,24); check(0,'reserved');
  p.callImport('GetCurrentThreadId'); p._b(0x89,0xc3,0xc1,0xe3,5,0x81,0xc3);p._d(rows);
  block(); p.testEax(); const missing='fail'+failures.length;failures.push([missing,'missing-vector-block']);p.jz(missing);p._b(0x89,0xc6,0x89,0x73,20);
  p._b(0x8b,0x44,0x24,20,0x89,0xc7); // reason
  p.cmpEax(3);p.jz('detach');
  p.cmpEax(1);p.jz('attach');p.cmpEax(2);p.jnz('bad-reason');
  p.label('attach');
  for(let i=0;i<20;i++){p._b(0x0f,0xb6,0x46,i);check(i<13?0x20+i:0,'template-'+i);}
  p._b(0xff,0x03); // attach prefix
  p._b(0x83,0x3b,1);p.jnz('bad-count');
  p._b(0x89,0x7b,24);
  p.push(80);p.callImport('Sleep');
  p._b(0x89,0xf8,0x88,0x06,0xc6,0x46,13,0xa6,0xff,0x43,4); // mutation + suffix
  p.jmp('return');
  p.label('detach');
  p._b(0x8b,0x43,4);check(1,'attach-suffix');p._b(0x8b,0x43,8);check(1,'entry-before-detach');
  p._b(0x0f,0xb6,0x06);check(0xd7,'entry-mutation');p._b(0x0f,0xb6,0x46,13);check(0xa6,'zero-mutation');
  p._b(0xff,0x43,12);p.push(40);p.callImport('Sleep');p._b(0xff,0x43,16);
  p.label('return');p.movEax(0);p._b(0x5f,0x5e,0x5b);p.ret(12); // TLS callback is void, EAX=0 deliberately
  p.label('entry');p._b(0x53);p.callImport('GetCurrentThreadId');p._b(0x89,0xc3,0xc1,0xe3,5,0x81,0xc3);p._d(rows);
  if(callbacks){p._b(0x83,0x7c,0x24,12,3);p.jz('main-detach');p._b(0x8b,0x43,4);check(1,'TLS-before-DllMain-attach','main-return');p.jmp('main-return');p.label('main-detach');p._b(0x8b,0x43,16);check(1,'TLS-before-DllMain-detach','main-return');}
  p.label('main-return');p._b(0xff,0x43,28,0x5b);p.movEax(1);p.ret(12);
  for(const label of ['bad-reason','bad-count']){p.label(label);p.movEax(99);p.storeEax(failure);p.jmp('return');}
  for(const [label,why,epilogue] of failures){p.label(label);p.movEax(failures.findIndex(x=>x[0]===label)+1);p.storeEax(failure);p.jmp(epilogue||'return');}
  if(callbacks)p.dataLabel('callbacks',0,'callback');
  const bytes=p.build('entry'), codeAt=(p.dataCursor+15)&~15;
  // The module operand must relocate even though its original value is B.
  if(!relocWords.includes(moduleCheck))throw Error('missing module relocation');
  bytes.writeUInt16LE(0x210f,0x44+18);
  const directory=(n,va,size)=>{bytes.writeUInt32LE(va-B,0x58+96+n*8);bytes.writeUInt32LE(size,0x58+100+n*8);};
  directory(9,dir,24);directory(0,exp,40);
  [source+4,source+17,index,array,7,0].forEach((v,i)=>bytes.writeUInt32LE(v,off(dir)+i*4));
  [[12,name-B],[16,1],[20,1],[24,1],[28,funcs-B],[32,names-B],[36,ords-B]].forEach(([o,v])=>bytes.writeUInt32LE(v,off(exp)+o));
  bytes.writeUInt32LE(symbol-B,off(names));bytes.writeUInt32LE(0x1000+codeAt+p.labels.get('block'),off(funcs));
  const locations=[dir,dir+4,dir+8,dir+12,...(callbacks?[array]:[])].map(v=>v-B);
  locations.push(...relocWords.map(v=>0x1000+codeAt+v));
  const pages=new Map();for(const rva of locations){const page=rva&~4095;if(!pages.has(page))pages.set(page,[]);pages.get(page).push(0x3000|(rva&4095));}
  let at=off(reloc);for(const [page,entries]of pages){if(entries.length&1)entries.push(0);bytes.writeUInt32LE(page,at);bytes.writeUInt32LE(8+entries.length*2,at+4);entries.forEach((v,i)=>bytes.writeUInt16LE(v,at+8+i*2));at+=8+entries.length*2;}
  directory(5,reloc,at-off(reloc));
  return {name:'TLS5576.dll',bytes,indexRva:index-B,sourceRva:source-B,rowsRva:rows-B,failureRva:failure-B,arrayRva:array-B,callbackRva:0x1000+codeAt+p.labels.get('callback'),raw:13,zero:7,ordinal:1,failures:failures.map(x=>x[1])};
}
module.exports=function fixture({count=15,callbacks=true}={}){
  const d=library({callbacks}),p=new MiniPe({imports:{'KERNEL32.dll':['CreateThread','WaitForSingleObject','GetCurrentThreadId','GetExitCodeThread','CloseHandle','Sleep','ExitThread','ExitProcess','OutputDebugStringA'],'TLS5576.dll':['Block5576']}});
  const failure=p.data('failure',4),done=p.data('done',4),started=p.data('started',4),gate=p.data('gate',4),rows=p.data('rows',17*16),handles=p.data('handles',count*4),tids=p.data('tids',count*4),exit=p.data('exit',4);
  const failures=[];
  const check=(v,why)=>{p.cmpEax(v);const l='fail'+failures.length;failures.push([l,why]);p.jnz(l);};
  const inspect=(primary)=>{p.callImport('Block5576');p._b(0xff,0x42,8,0x89,0xc6,0x0f,0xb6,0x06);check(callbacks?(primary?1:2):0x20,'attach-before-entry/template');if(callbacks){p._b(0x0f,0xb6,0x46,13);check(0xa6,'attach-zero-tail');}p._b(0xc6,0x06,primary?0xf1:0xd7);};
  p.label('thread');p._b(0x53,0x56);p.callImport('GetCurrentThreadId');p._b(0x89,0xc3,0xc1,0xe3,4,0x81,0xc3);p._d(rows);p.callImport('Block5576');p._b(0x89,0x03);inspect(false);p._b(0xc7,0x43,4);p._d(1);
  p.label('wait');p.loadEax(gate);p.testEax();p.jnz('exit');p.push(1);p.callImport('Sleep');p.jmp('wait');
  p.label('exit');p._b(0x5e,0x5b);p.callImport('GetCurrentThreadId');p._b(0xa8,1);p.jz('return');p.push(0xfedcba98);p.callImport('ExitThread');p.label('return');p.movEax(0xfedcba98);p.ret(4);
  p.label('entry');p.callImport('GetCurrentThreadId');check(1,'primary-TID');inspect(true);
  for(let i=0;i<count;i++){for(const v of[tids+i*4,0,0])p.push(v);p.pushLabel('thread');p.push(0);p.push(0);p.callImport('CreateThread');p.storeEax(handles+i*4);p.loadEax(tids+i*4);check(i+2,'TIDs2..16');}
  for(let i=0;i<count;i++){p.label('started'+i);p.loadEax(rows+(i+2)*16+4);p.cmpEax(1);p.jz('next'+i);p.push(1);p.callImport('Sleep');p.jmp('started'+i);p.label('next'+i);}
  p.movEax(count);p.storeEax(started);
  p.label('release');p.movEax(1);p.storeEax(gate);
  for(let i=0;i<count;i++){p.push(0xffffffff);p.pushMem(handles+i*4);p.callImport('WaitForSingleObject');check(0,'join');if(callbacks){p.callImport('Block5576');p._b(0x8b,0x82);p._d((i+1)*32+16);check(1,'detach-before-public-completion');}p.push(exit);p.pushMem(handles+i*4);p.callImport('GetExitCodeThread');check(1,'get-exit');p.loadEax(exit);check(0xfedcba98,'DWORD');p.pushMem(handles+i*4);p.callImport('CloseHandle');}
  p.movEax(0x55760001);p.storeEax(done);p.push(p.data('pass','5576:PASS'));p.callImport('OutputDebugStringA');p.push(37);p.callImport('ExitProcess');
  for(const[l,why]of failures){p.label(l);p.movEax(failures.findIndex(x=>x[0]===l)+1);p.storeEax(failure);p.push(p.data(l,'5576:FAIL:'+why));p.callImport('OutputDebugStringA');p.push(254);p.callImport('ExitProcess');}
  return{bytes:p.build('entry'),dlls:[d],failure,done,started,gate,rows,count,failures:failures.map(x=>x[1])};
};
