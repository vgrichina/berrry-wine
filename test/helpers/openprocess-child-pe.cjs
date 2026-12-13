'use strict';
// Authored guest processes only. Each verdict uses public API results.
const { MiniPe } = require('./mini-pe');
module.exports = ({mode='parent', code=37, phase='live', wide=false}={}) => {
 const p = new MiniPe({imports:{'KERNEL32.dll':['GetCurrentProcess','GetCurrentProcessId','GetCurrentThreadId','OpenProcess','CreateProcessA','CreateProcessW','GetExitCodeProcess','GetExitCodeThread','DuplicateHandle','CreateEventA','SetEvent','WaitForSingleObject','CloseHandle','GetLastError','Sleep','ResumeThread','ExitThread','ExitProcess',...(mode==='self'?['WaitForInputIdle','FlushInstructionCache']:[])]}});
 const fail=[], mem=ptr=>({mem:ptr});
 const call=(name,args=[])=>{for(const a of [...args].reverse()) typeof a==='object'?p.pushMem(a.mem):p.push(a);p.callImport(name);};
 const check=(v,label)=>{p.cmpEax(v);const f='f'+fail.length;fail.push({f,label});p.jnz(f);};
 const nz=label=>{p.testEax();const f='f'+fail.length;fail.push({f,label});p.jz(f);};
 const data=(name,size=4)=>p.data(name,size);
 const note=text=>{call('CreateEventA',[0,1,1,data('n'+p.blobs.length,'5292:'+text)]);p.pushEax();p.callImport('CloseHandle');};
 const self=data('self'),pid=data('pid'),a=data('a'),b=data('b'),dup=data('dup'),out=data('out'),restricted=data('restricted');
 const ready=data('ready'),go=data('go'),si=data('si',68),pi=data('pi',16);
 const wait=(h,v,ms=0)=>{call('WaitForSingleObject',[h,ms]);check(v,'wait:'+v);};
 const query=(api,h,v)=>{call(api,[h,out]);check(1,api+':BOOL');p.loadEax(out);check(v,api+':DWORD');};
 const close=h=>{call('CloseHandle',[h]);check(1,'close');};
 const open=(id,dest,access=0x100400,inherit=0)=>{call('OpenProcess',[access,inherit,id]);nz('OpenProcess:'+phase);p.storeEax(dest);};
 const error=v=>{call('GetLastError');check(v,'error:'+v);};
 const reject=(id,label)=>{call('OpenProcess',[0x100400,0,id]);check(0,label);error(87);};
 const closed=h=>{call('GetExitCodeProcess',[h,out]);check(0,'closed query');error(6);wait(h,0xffffffff);error(6);call('CloseHandle',[h]);check(0,'double close');error(6);};
 // The named event name is derived by guest x86 from the public DWORD PID.
 // Parent/child agreement therefore proves PROCESS_INFORMATION and the child's
 // GetCurrentProcessId select the same identity, without observer memory reads.
 const hex=data('hex','0123456789abcdef'),pidName=data('pidName','5292-pid-00000000'),pidEvent=data('pidEvent');
 const pidNameFrom=id=>{for(let i=0;i<8;i++){p.loadEax(id);p._b(0xc1,0xe8,(7-i)*4,0x25);p._d(15);p._b(0x0f,0xb6,0x80);p._d(hex);p._b(0xa2);p._d(pidName+9+i);}};
 const pidHandshake=()=>{wait(mem(ready),0,10000);pidNameFrom(pi+8);call('CreateEventA',[0,1,0,pidName]);nz('PID event');p.storeEax(pidEvent);wait(mem(pidEvent),0);close(mem(pidEvent));note('parent:public-PID-agreement');};
 const distinct=(x,y)=>{p.loadEax(x);p._b(0x3b,0x05);p._d(y);const f='f'+fail.length;fail.push({f,label:'distinct references'});p.jz(f);};
 const rights=(id,value,signaled)=>{
  open(id,restricted,0x400,7);query('GetExitCodeProcess',mem(restricted),value);wait(mem(restricted),0xffffffff);error(5);close(mem(restricted));
  open(id,restricted,0x100000);call('GetExitCodeProcess',[mem(restricted),out]);check(0,'synchronize cannot query');error(5);wait(mem(restricted),signaled?0:258);close(mem(restricted));
 };
 p.label('entry');call('GetCurrentThreadId');check(1,'main TID1');call('GetCurrentProcess');p.storeEax(self);call('GetCurrentProcessId');p.storeEax(pid);
 call('CreateEventA',[0,1,0,data('readyName','5292-ready')]);nz('ready event');p.storeEax(ready);
 call('CreateEventA',[0,1,0,data('goName','5292-go')]);nz('go event');p.storeEax(go);
 if(mode==='child') {
  // Child current-process lookup is independent of its parent's table.
  if(phase!=='root-live'){open(mem(pid),a);open(mem(pid),b);distinct(a,b);close(mem(a));query('GetExitCodeProcess',mem(b),259);if(phase!=='parent-stop')close(mem(b));}
  pidNameFrom(pid);call('CreateEventA',[0,1,1,pidName]);nz('child PID event');p.storeEax(pidEvent);
  call('SetEvent',[mem(ready)]);check(1,'ready');note('child:ready');
  wait(mem(go),0,10000);
  if(phase==='parent-stop'){note('child:await-parent-stop');call('Sleep',[1500]);query('GetExitCodeProcess',mem(b),259);wait(mem(b),258);close(mem(b));note('child:own-after-parent-stop');note('done');}
  call('ExitThread',[code]);
 } else {
  if(mode==='self'){open(mem(pid),a);open(mem(pid),b,0x100400,7);rights(mem(pid),259,false);call('WaitForInputIdle',[mem(a),0]);check(0,'self input idle');call('FlushInstructionCache',[mem(a),0,0]);check(1,'self cache flush');}
  else {
   const suspended=['suspended','stop-child','cancel-child'].includes(phase);
   call(wide?'CreateProcessW':'CreateProcessA',[0,data('cmd',wide?Buffer.from('C:\\CHILD.EXE\0','utf16le'):'C:\\CHILD.EXE'),0,0,0,suspended?4:0,0,0,si,pi]);check(1,'CreateProcess');
   if(phase==='root-live'){call('Sleep',[1500]);query('GetExitCodeProcess',mem(pi),259);wait(mem(pi),258);note('parent:live-query-and-unsignaled-wait');}
   if(phase==='live')pidHandshake();
   if(phase==='completed'){pidHandshake();call('SetEvent',[mem(go)]);check(1,'early go');wait(mem(pi),0,10000);}
   open(mem(pi+8),a);open(mem(pi+8),b,0x100400,7);
   p.loadEax(pi+8);p._b(0x05);p._d(0x10000);p.storeEax(out);reject(mem(out),'PID high bits');
   rights(mem(pi+8),phase==='completed'?code:259,phase==='completed');
   if(phase==='stop-child'||phase==='cancel-child'){note('parent:lifecycle-hold');}
   else if(suspended){query('GetExitCodeProcess',mem(a),259);wait(mem(a),258);query('GetExitCodeThread',mem(pi+4),259);wait(mem(pi+4),258);note('parent:before-resume');call('ResumeThread',[mem(pi+4)]);check(1,'suspended primary count');}
  }
  if(phase==='parent-stop'){pidHandshake();call('SetEvent',[mem(go)]);check(1,'parent stop go');note('parent:lifecycle-hold');p.label('parenthold');call('Sleep',[10]);p.jmp('parenthold');}
  distinct(a,b);reject(0,'zero PID');reject(0x76543210,'unknown PID');
  query('GetExitCodeProcess',0xffffffff,259);
  call('DuplicateHandle',[mem(self),mem(a),mem(self),dup,0,1,2]);check(1,'duplicate');distinct(a,dup);
  close(mem(a));closed(mem(a));
  if(mode==='self'){call('WaitForInputIdle',[mem(a),0]);check(0xffffffff,'closed self idle');error(6);call('FlushInstructionCache',[mem(a),0,0]);check(0,'closed self cache');error(6);}
  if(mode!=='self'){
   close(mem(pi));closed(mem(pi));
   if(!['completed','stop-child','cancel-child'].includes(phase)){pidHandshake();query('GetExitCodeProcess',mem(b),259);wait(mem(b),258);call('SetEvent',[mem(go)]);check(1,'release');}
   wait(mem(b),0,10000);query('GetExitCodeProcess',mem(b),code);wait(mem(pi+4),0,10000);query('GetExitCodeThread',mem(pi+4),code);close(mem(pi+4));
   query('GetExitCodeProcess',mem(dup),code);wait(mem(dup),0);
   open(mem(pi+8),a);query('GetExitCodeProcess',mem(a),code);wait(mem(a),0);close(mem(a));
  }else{query('GetExitCodeProcess',mem(b),259);query('GetExitCodeProcess',mem(dup),259);}
  // CLOSE_SOURCE removes exactly one reference, including its inheritance flag.
  call('DuplicateHandle',[mem(self),mem(dup),mem(self),a,0,0,3]);check(1,'duplicate close source');closed(mem(dup));query('GetExitCodeProcess',mem(a),mode==='self'?259:code);
  close(mem(b));closed(mem(b));query('GetExitCodeProcess',mem(a),mode==='self'?259:code);close(mem(a));closed(mem(a));
  query('GetExitCodeProcess',mem(self),259);note('done');p.label('idle');call('Sleep',[10]);p.jmp('idle');
 }
 for(const{f,label}of fail){p.label(f);note('FAIL:'+label);call('ExitProcess',[254]);}
 return p.build('entry');
};
