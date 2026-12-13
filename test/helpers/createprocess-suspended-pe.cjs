'use strict';
// Independently authored public process/primary-thread contract. No shared event handshake.
const {MiniPe}=require('./mini-pe');
module.exports=({mode='parent',code=37,wide=false,flags=4,nested=true,terminate=false,sibling=false,early=false,hold=false,dll=false,direct=false,resuspend=false}={})=>{
 const p=new MiniPe({imports:{...(dll&&mode==='child'?{'authored5280.dll':['ContractExport']}:{}),'KERNEL32.dll':['GetCurrentProcess','GetCurrentThreadId','CreateProcessA','CreateProcessW','GetExitCodeProcess','GetExitCodeThread','DuplicateHandle','CreateThread','SuspendThread','ResumeThread','TerminateProcess','CreateEventA','CloseHandle','WaitForSingleObject','Sleep','ExitThread','ExitProcess']}});
 const fail=[],mem=ptr=>({mem:ptr});
 const call=(name,args=[])=>{for(const a of [...args].reverse())typeof a==='object'?p.pushMem(a.mem):p.push(a);p.callImport(name);};
 const check=(v,label)=>{p.cmpEax(v);const f='f'+fail.length;fail.push({f,label});p.jnz(f);};
 const nz=label=>{p.testEax();const f='f'+fail.length;fail.push({f,label});p.jz(f);};
 const note=text=>{call('CreateEventA',[0,1,1,p.data('n'+p.blobs.length,'5280:'+text)]);p.pushEax();p.callImport('CloseHandle');};
 const alias=p.data('alias',4),out=p.data('out',4),pi=p.data('pi',16),si=p.data('si',68),dup=p.data('dup',4),self=p.data('self',4),thread=p.data('thread',4),tid=p.data('tid',4);
 const query=(api,h,v)=>{call(api,[h,out]);check(1,api+':BOOL');p.loadEax(out);check(v,api+':DWORD');};
 const wait=(h,v,ms=0)=>{call('WaitForSingleObject',[h,ms]);check(v,'wait:'+v);};
 const close=h=>{call('CloseHandle',[h]);check(1,'close');};
 const live=()=>{query('GetExitCodeProcess',mem(pi),259);query('GetExitCodeThread',mem(dup),259);wait(mem(pi),258);wait(mem(dup),258);};
 p.label('entry');call('GetCurrentThreadId');check(1,'main TID');
 if(mode==='child'){
  note('child:entry');
  if(sibling){p.push(tid);p.push(4);p.push(0);p.pushLabel('sibling');p.push(0);p.push(0);p.callImport('CreateThread');nz('sibling');p.storeEax(thread);p.loadEax(tid);check(2,'sibling TID');call('ResumeThread',[mem(thread)]);check(1,'secondary initial resume');call('ExitThread',[37]);p.label('sibling');call('GetCurrentThreadId');check(2,'actual sibling TID');call('Sleep',[300]);call('ExitThread',[code]);}
  else {if(resuspend)call('Sleep',[3000]);call('ExitThread',[code]);}
 }else{
  call('GetCurrentProcess');p.storeEax(self);
  call(wide?'CreateProcessW':'CreateProcessA',[0,p.data('cmd',wide?Buffer.from('C:\\CHILD.EXE\0','utf16le'):'C:\\CHILD.EXE'),0,0,0,flags,0,0,si,pi]);check(1,'CreateProcess');
  for(const off of [0,4,8,12]){p.loadEax(pi+off);nz('PROCESS_INFORMATION:'+off);}
  if(direct){p.loadEax(pi+4);p.storeEax(dup);}else {
  call('DuplicateHandle',[mem(self),mem(pi+4),mem(self),dup,0,0,2]);check(1,'duplicate primary');
  p.loadEax(dup);p._b(0x3b,0x05);p._d(pi+4);const df='f'+fail.length;fail.push({f:df,label:'distinct primary alias'});p.jz(df);
  close(mem(pi+4));call('SuspendThread',[mem(pi+4)]);check(0xffffffff,'closed primary suspend');call('ResumeThread',[mem(pi+4)]);check(0xffffffff,'closed primary resume');
  call('DuplicateHandle',[mem(self),mem(pi+4),mem(self),alias,0,0,2]);check(0,'closed primary duplicate');
  call('DuplicateHandle',[mem(self),mem(dup),mem(self),alias,0,0,3]);check(1,'duplicate alias CLOSE_SOURCE');
  call('GetExitCodeThread',[mem(dup),out]);check(0,'source alias closed');p.loadEax(alias);p.storeEax(dup);
  }
  if(hold){note('parent:suspended-hold');p.jmp('idle');}
  if(flags){
   if(!early)call('Sleep',[1500]);live();note('parent:before-resume');
   if(terminate){call('TerminateProcess',[mem(pi),code]);check(1,'terminate suspended');}
   else {
    if(nested){call('SuspendThread',[mem(dup)]);check(1,'nested suspend previous');call('ResumeThread',[mem(dup)]);check(2,'nested resume previous');call('Sleep',[100]);live();}
    call('ResumeThread',[mem(dup)]);check(1,'initial resume previous');call('ResumeThread',[mem(dup)]);check(0,'repeated resume');
   }
  }
  if(resuspend){call('Sleep',[500]);call('SuspendThread',[mem(dup)]);check(0,'resuspend running primary');call('Sleep',[3500]);live();call('ResumeThread',[mem(dup)]);check(1,'resume running primary');}
  if(sibling&&!terminate){wait(mem(dup),0,10000);query('GetExitCodeThread',mem(dup),37);query('GetExitCodeProcess',mem(pi),259);wait(mem(pi),258);}
  wait(mem(pi),0,10000);query('GetExitCodeProcess',mem(pi),code);wait(mem(dup),0,10000);query('GetExitCodeThread',mem(dup),sibling&&!terminate?37:code);
  close(mem(pi));query('GetExitCodeThread',mem(dup),sibling&&!terminate?37:code);close(mem(dup));query('GetExitCodeProcess',mem(self),259);note('done');
 }
 p.label('idle');call('Sleep',[10]);p.jmp('idle');
 for(const{f,label}of fail){p.label(f);note('FAIL:'+label);call('ExitProcess',[254]);}
 return p.build('entry');
};
// A real imported DLL with a literal process-attach marker. Base relocations
// cover every authored absolute code operand; no guessed raw-entry return.
module.exports.dll=()=>{
 const p=new MiniPe({imports:{'KERNEL32.dll':['CreateEventA','CloseHandle']}}),rel=[];
 const push=p.push.bind(p),imp=p.callImport.bind(p);
 p.push=x=>{if(x>=0x400000)rel.push(p.code.length+1);push(x);};
 p.callImport=n=>{rel.push(p.code.length+2);imp(n);};
 const exp=p.data('exports',64),name=p.data('dllname','authored5280.dll'),func=p.data('exportname','ContractExport'),reloc=p.data('reloc',32);
 const marker=p.data('marker','5280:child:DllMain');
 p.label('attach');p._b(0x8b,0x44,0x24,0x08);p.cmpEax(1);p.jnz('return');
 p.push(marker);p.push(1);p.push(1);p.push(0);p.callImport('CreateEventA');p.pushEax();p.callImport('CloseHandle');
 p.label('return');p.movEax(1);p.ret(12);
 p.label('export');p.movEax(1);p.ret();
 const bytes=p.build('attach'),opt=0x58,off=a=>0x200+a-0x401000,codeAt=(p.dataCursor+15)&~15;
 bytes.writeUInt16LE(0x210f,0x56);
 const write=(a,o,v)=>bytes.writeUInt32LE(v>>>0,off(a)+o);
 write(exp,12,name-0x400000);write(exp,16,1);write(exp,20,1);write(exp,24,1);write(exp,28,exp-0x400000+40);write(exp,32,exp-0x400000+44);write(exp,36,exp-0x400000+48);
 write(exp,40,0x1000+codeAt+p.labels.get('export'));write(exp,44,func-0x400000);
 bytes.writeUInt32LE(exp-0x400000,opt+96);bytes.writeUInt32LE(64,opt+100);
 write(reloc,0,0x1000);const size=(8+rel.length*2+3)&~3;write(reloc,4,size);
 rel.forEach((at,i)=>bytes.writeUInt16LE(0x3000|(codeAt+at),off(reloc)+8+i*2));
 bytes.writeUInt32LE(reloc-0x400000,opt+96+5*8);bytes.writeUInt32LE(size,opt+100+5*8);
 return bytes;
};
