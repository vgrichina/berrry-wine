'use strict';
// Independently authored guest PE32 pair. The DLL has no entry point at all.
const {MiniPe, IMAGE_BASE:B}=require('./mini-pe');
const off=va=>va-B-0x1000+0x200;
module.exports=function fixture({count=15,callbacks=true,noTls=false}={}) {
  const q=new MiniPe({imports:{'KERNEL32.dll':['GetCurrentThreadId','Sleep']}});
  const source=q.data('source',Buffer.from('6162636431425364758697a871727374','hex'));
  const guards=q.data('guards',Buffer.from('78563412eeeeeeee21436587','hex')),index=guards+4;
  const dir=q.data('tls',24),array=q.data('array',8),rows=q.data('rows',17*32),failure=q.data('failure',4);
  const exp=q.data('exports',40),funcs=q.data('funcs',4),names=q.data('names',4),ords=q.data('ords',4);
  const name=q.data('name','ENTRY5640.dll'),symbol=q.data('symbol','Inspect5640'),reloc=q.data('reloc',1024);
  const words=[],emit=q._d.bind(q);q._d=v=>{if((v>>>0)>=B&&(v>>>0)<B+0x100000)words.push(q.code.length);emit(v);};
  const failures=[];
  const check=(v,why)=>{q.cmpEax(v);const l='fail'+failures.length;failures.push([l,why]);q.jnz(l);};
  const block=()=>{q.loadEax(index);q._b(0x89,0xc1,0x64,0xa1);q._d(0x2c);q._b(0x8b,0x04,0x88);};
  const row=()=>{q.callImport('GetCurrentThreadId');q._b(0x89,0xc2,0xc1,0xe2,5,0x81,0xc2);q._d(rows);};
  q.label('inspect');row();block();q.ret();
  q.label('callback');q._b(0x53,0x56,0x57);
  q._b(0x8b,0x44,0x24,16);check(B,'module');
  q._b(0x8b,0x44,0x24,24);check(0,'reserved');
  row();q._b(0x89,0xd3);block();q._b(0x89,0xc6,0x89,0x73,20);
  q._b(0x8b,0x7c,0x24,20,0x89,0xf8);q.cmpEax(3);q.jz('detach');
  q.cmpEax(1);q.jz('attach');check(2,'reason');
  q.label('attach');
  for(let i=0;i<12;i++){q._b(0x0f,0xb6,0x46,i);check(i<8?[0x31,0x42,0x53,0x64,0x75,0x86,0x97,0xa8][i]:0,'initial-byte-'+i);}
  q._b(0xff,0x03,0x8b,0x03);check(1,'once-prefix');q._b(0x89,0x7b,24);
  q.push(60);q.callImport('Sleep');
  q._b(0x89,0xf8,0x88,0x06,0xc6,0x46,8,0xb6,0xff,0x43,4);q.jmp('return');
  q.label('detach');q._b(0x8b,0x43,4);check(1,'attach-finished');q._b(0x8b,0x43,8);check(1,'threadproc-ran');
  q._b(0x0f,0xb6,0x06);check(0xc9,'private-thread-mutation');q._b(0x0f,0xb6,0x46,8);check(0xb6,'private-zero-mutation');
  q._b(0xff,0x43,12);q.push(30);q.callImport('Sleep');q._b(0xff,0x43,16);
  q.label('return');q.movEax(0);q._b(0x5f,0x5e,0x5b);q.ret(12);
  for(const [i,[l]] of failures.entries()){q.label(l);q.movEax(i+1);q.storeEax(failure);q.jmp('return');}
  if(callbacks)q.dataLabel('array',0,'callback');
  const codeAt=(q.dataCursor+15)&~15,bytes=q.build('inspect');
  bytes.writeUInt16LE(0x210f,0x44+18);bytes.writeUInt32LE(0,0x58+16);
  const directory=(n,va,size)=>{bytes.writeUInt32LE(va-B,0x58+96+n*8);bytes.writeUInt32LE(size,0x58+100+n*8);};
  if(!noTls)directory(9,dir,24);directory(0,exp,40);
  [source+4,source+12,index,array,4,0].forEach((v,i)=>bytes.writeUInt32LE(v,off(dir)+i*4));
  [[12,name-B],[16,1],[20,1],[24,1],[28,funcs-B],[32,names-B],[36,ords-B]].forEach(([o,v])=>bytes.writeUInt32LE(v,off(exp)+o));
  bytes.writeUInt32LE(symbol-B,off(names));bytes.writeUInt32LE(0x1000+codeAt+q.labels.get('inspect'),off(funcs));
  const locations=[dir,dir+4,dir+8,dir+12,...(callbacks?[array]:[])].map(v=>v-B);
  locations.push(...words.map(v=>0x1000+codeAt+v));
  const pages=new Map();for(const rva of locations){const page=rva&~4095;if(!pages.has(page))pages.set(page,[]);pages.get(page).push(0x3000|(rva&4095));}
  let at=off(reloc);for(const [page,entries]of pages){if(entries.length&1)entries.push(0);bytes.writeUInt32LE(page,at);bytes.writeUInt32LE(8+entries.length*2,at+4);entries.forEach((v,i)=>bytes.writeUInt16LE(v,at+8+i*2));at+=8+entries.length*2;}directory(5,reloc,at-off(reloc));
  const d={name:'ENTRY5640.dll',bytes,indexRva:index-B,sourceRva:source-B,rowsRva:rows-B,failureRva:failure-B,arrayRva:array-B,callbackRva:0x1000+codeAt+q.labels.get('callback'),inspectRva:0x1000+codeAt+q.labels.get('inspect'),raw:8,zero:4,ordinal:1,failures:failures.map(x=>x[1])};
  const p=new MiniPe({imports:{'KERNEL32.dll':['CreateThread','GetCurrentThreadId','WaitForSingleObject','GetExitCodeThread','CloseHandle','Sleep','ExitProcess','OutputDebugStringA'],'ENTRY5640.dll':['Inspect5640']}});
  const failed=p.data('failure',4),done=p.data('done',4),started=p.data('started',4),gate=p.data('gate',4),handles=p.data('handles',count*4),tids=p.data('tids',count*4),exit=p.data('exit',4),flags=p.data('flags',17*4);
  const errors=[],expect=(v,why)=>{p.cmpEax(v);const l='err'+errors.length;errors.push([l,why]);p.jnz(l);};
  const inspect=primary=>{p.callImport('Inspect5640');p._b(0xff,0x42,8,0x89,0xc6,0x0f,0xb6,0x06);expect(callbacks?(primary?1:2):0x31,'callback-before-entry');if(callbacks){p._b(0x0f,0xb6,0x46,8);expect(0xb6,'callback-zero-tail');}p._b(0xc6,0x06,primary?0xf9:0xc9);};
  p.label('thread');p._b(0x56);inspect(false);p.callImport('GetCurrentThreadId');p._b(0xc7,0x04,0x85);p._d(flags);p._d(1);
  p.label('wait');p.loadEax(gate);p.testEax();p.jnz('return');p.push(1);p.callImport('Sleep');p.jmp('wait');
  p.label('return');p._b(0x5e);p.movEax(0xf5640001);p.ret(4);
  p.label('entry');p.callImport('GetCurrentThreadId');expect(1,'primary-TID');inspect(true);
  for(let i=0;i<count;i++){for(const v of[tids+i*4,0,0])p.push(v);p.pushLabel('thread');p.push(0);p.push(0);p.callImport('CreateThread');p.storeEax(handles+i*4);p.loadEax(tids+i*4);expect(i+2,'TIDs2..16');}
  for(let i=0;i<count;i++){p.label('ready'+i);p.loadEax(flags+(i+2)*4);p.cmpEax(1);p.jz('next'+i);p.push(1);p.callImport('Sleep');p.jmp('ready'+i);p.label('next'+i);}
  p.movEax(count);p.storeEax(started);p.movEax(1);p.storeEax(gate);
  for(let i=0;i<count;i++){p.push(0xffffffff);p.pushMem(handles+i*4);p.callImport('WaitForSingleObject');expect(0,'public-wait');if(callbacks){p.callImport('Inspect5640');p._b(0x8b,0x82);p._d((i+1)*32+16);expect(1,'detach-before-completion');}p.push(exit);p.pushMem(handles+i*4);p.callImport('GetExitCodeThread');expect(1,'get-exit');p.loadEax(exit);expect(0xf5640001,'DWORD-return');p.pushMem(handles+i*4);p.callImport('CloseHandle');}
  p.movEax(0x56400001);p.storeEax(done);p.push(p.data('pass','5640:PASS'));p.callImport('OutputDebugStringA');p.push(37);p.callImport('ExitProcess');
  for(const [i,[l,why]]of errors.entries()){p.label(l);p.movEax(i+1);p.storeEax(failed);p.push(p.data(l,'5640:FAIL:'+why));p.callImport('OutputDebugStringA');p.push(254);p.callImport('ExitProcess');}
  return{bytes:p.build('entry'),dlls:[d],failure:failed,done,started,gate,count,failures:errors.map(x=>x[1])};
};
