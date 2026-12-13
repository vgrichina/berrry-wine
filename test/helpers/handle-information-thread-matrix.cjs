'use strict';
const {MiniPe}=require('./mini-pe');
module.exports=()=>{
 const p=new MiniPe({imports:{'KERNEL32.dll':['GetModuleHandleA','GetProcAddress','GetCurrentThreadId','GetExitCodeThread','CreateThread','ResumeThread','WaitForSingleObject','CloseHandle','HeapCreate','HeapAlloc','HeapDestroy','CreateEventA','ExitProcess']}}),bad=[];
 const m=n=>({mem:n}),d=(name,v=4)=>p.data(name,v),get=d('get'),set=d('set'),heap=d('heap'),sa=d('sa',Buffer.from([12,0,0,0,0,0,0,0,1,0,0,0])),out=d('out');
 const call=(name,args=[])=>{for(const a of [...args].reverse())typeof a==='object'?p.pushMem(a.mem):p.push(a);if(name==='GetHandleInformation'||name==='SetHandleInformation'){p._b(0xff,0x15);p._d(name==='GetHandleInformation'?get:set);}else p.callImport(name);};
 const eq=(v,label)=>{p.cmpEax(v);const b='bad'+bad.length;bad.push([b,label]);p.jnz(b);};
 const nz=label=>{p.testEax();const b='bad'+bad.length;bad.push([b,label]);p.jz(b);};
 const note=s=>call('CreateEventA',[0,1,1,d('note'+p.blobs.length,'5376:threadmatrix:'+s)]);
 const refs=Array.from({length:15},(_,i)=>({h:d('h'+i),tid:d('tid'+i),ptr:d('ptr'+i)}));
 const setFlags=(h,mask,v)=>{call('SetHandleInformation',[m(h),mask,v]);eq(1,'set');};
 const flags=(r,v,shared)=>{
  const ptr=shared?m(r.ptr):out;
  if(shared){p.loadEax(r.ptr);p._b(0x89,0xc2);for(let at=-4;at<8;at++)p._b(0xc6,0x42,at,0xa5);}
  call('GetHandleInformation',[m(r.h),ptr]);eq(1,'get');
  if(!shared){p.loadEax(out);eq(v,'flags');return;}
  p.loadEax(r.ptr);p._b(0x89,0xc2);for(let at=-4;at<8;at++){p._b(0x0f,0xb6,0x42,at);eq(at===0?v:at>0&&at<4?0:0xa5,'shared bytes '+at);}
 };
 p.label('entry');call('GetCurrentThreadId');eq(1,'ROOT TID1');
 for(const [name,slot]of [['GetHandleInformation',get],['SetHandleInformation',set]]){call('GetModuleHandleA',[d('dll'+name,'KERNEL32.dll')]);nz('module');p.push(d('fn'+name,name));p.pushEax();p.callImport('GetProcAddress');nz('export');p.storeEax(slot);}
 call('HeapCreate',[0x04000000,4096,0]);nz('heap');p.storeEax(heap);
 refs.forEach((r,i)=>{call('HeapAlloc',[m(heap),8,32]);nz('shared allocation');p._b(0x05);p._d(9);p.storeEax(r.ptr);p.push(r.tid);p.push(4);p.push(0);p.pushLabel('thread'+i);p.push(0);p.push(sa);p.callImport('CreateThread');nz('create');p.storeEax(r.h);p.loadEax(r.tid);eq(i+2,'issued TID');flags(r,1,false);setFlags(r.h,2,2);flags(r,3,false);});
 for(const r of refs){call('ResumeThread',[m(r.h)]);eq(1,'resume');}
 refs.forEach((r,i)=>{call('WaitForSingleObject',[m(r.h),15000]);eq(0,'single join');call('GetExitCodeThread',[m(r.h),out]);eq(1,'exit query');p.loadEax(out);eq(37+i,'completed DWORD');flags(r,3,false);call('CloseHandle',[m(r.h)]);eq(0,'protected completed close');setFlags(r.h,2,0);flags(r,1,false);call('CloseHandle',[m(r.h)]);eq(1,'clear close');call('GetHandleInformation',[m(r.h),out]);eq(0,'closed');});
 call('HeapDestroy',[m(heap)]);eq(1,'destroy heap');note('done');call('ExitProcess',[0]);
 refs.forEach((r,i)=>{p.label('thread'+i);call('GetCurrentThreadId');eq(i+2,'actual Worker TID');flags(r,3,true);setFlags(r.h,1,0);flags(r,2,true);setFlags(r.h,1,1);flags(r,3,true);note('tid'+(i+2));p.movEax(37+i);p.ret(4);});
 for(const [label,s]of bad){p.label(label);note('FAIL:'+s);call('ExitProcess',[254]);}
 return p.build('entry');
};
