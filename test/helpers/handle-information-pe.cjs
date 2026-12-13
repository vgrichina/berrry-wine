'use strict';
// Authored guest handles only. Every assertion calls a public kernel API.
const {MiniPe}=require('./mini-pe');
module.exports=({kind='event',extended=false,snapshot=false,child=false,native=false}={})=>{
 const p=new MiniPe({imports:{'KERNEL32.dll':['GetModuleHandleA','GetProcAddress','GetCurrentProcessId','GetCurrentThreadId','OpenProcess','CreateFileA','CreatePipe','CreateEventA','OpenEventA','CreateMutexA','OpenMutexA','CreateSemaphoreA','OpenSemaphoreA','CreateThread','DuplicateHandle','CloseHandle','SetEvent','ReleaseMutex','ReleaseSemaphore','WaitForSingleObject','WriteFile','ReadFile','GetFileSize','GetExitCodeProcess','GetExitCodeThread','GetLastError','Sleep','ExitProcess',...(extended?['HeapCreate','HeapAlloc','HeapFree','HeapDestroy','ResumeThread','ExitThread','CreateProcessA']:[])],...(extended?{'GDI32.dll':['GetStockObject']}:{} )}});
 const m=n=>({mem:n}),d=(s,n=4)=>p.data(s,n),bad=[];
 const call=(name,args=[])=>{for(const a of [...args].reverse())typeof a==='object'?p.pushMem(a.mem):p.push(a);if(name==='GetHandleInformation'||name==='SetHandleInformation'){p._b(0xff,0x15);p._d(fn[name]);}else p.callImport(name);};
 const check=(v,s)=>{p.cmpEax(v);const label='bad'+bad.length;bad.push({label,s});p.jnz(label);};
 const nz=s=>{p.testEax();const label='bad'+bad.length;bad.push({label,s});p.jz(label);};
 const note=s=>{call('CreateEventA',[0,1,1,d('marker'+p.blobs.length,'5376:'+kind+':'+s)]);};
 const fn={GetHandleInformation:d('get'),SetHandleInformation:d('set')},h=d('h'),alias=d('alias'),other=d('other'),out=d('guarded',Buffer.from([0x11,0x22,0x33,0x44,0xaa,0xbb,0xcc,0xdd,0x55,0x66,0x77,0x88])),sa=d('sa',Buffer.from([12,0,0,0,0,0,0,0,1,0,0,0])),count=d('count'),byte=d('byte',Buffer.from([65,0,0,0])),tid=d('tid');
 const flags=(r,v)=>{call('GetHandleInformation',[r,out+4]);check(1,'get BOOL');p.loadEax(out+4);check(v,'flags='+v);p.loadEax(out);check(0x44332211,'lower guard');p.loadEax(out+8);check(0x88776655,'upper guard');};
 const set=(r,mask,v)=>{call('SetHandleInformation',[r,mask,v]);check(1,'set');};
 const close=r=>{call('CloseHandle',[r]);check(1,'close');};
 const closed=r=>{call('GetHandleInformation',[r,out+4]);check(0,'closed get');call('GetLastError');check(6,'closed error');call('SetHandleInformation',[r,3,0]);check(0,'closed set');if(extended){call('DuplicateHandle',[0xffffffff,r,0xffffffff,alias,0,0,2]);check(0,'closed duplicate');}};
 const dup=(r,to,inherit)=>{call('DuplicateHandle',[0xffffffff,r,0xffffffff,to,0,inherit,2]);check(1,'duplicate');p.loadEax(to);p._b(0x3b,0x05);p._d(r.mem);const label='bad'+bad.length;bad.push({label,s:'independent duplicate'});p.jz(label);};
 p.label('entry');call('GetCurrentThreadId');check(1,'main TID1');
 for(const name of Object.keys(fn)){call('GetModuleHandleA',[d('dll'+name,'KERNEL32.dll')]);nz('module');p.push(d('name'+name,name));p.pushEax();p.callImport('GetProcAddress');nz('export '+name);p.storeEax(fn[name]);}
 note('exports');
 const name=d('object','5376-'+kind+'-object');
 const pi=d('pi',16),si=d('si',Buffer.from([68,...Array(67).fill(0)])),gate=d('gate'),gateName=d('gate-name','5376-release-child');
 if(child){call('GetCurrentThreadId');check(1,'child process TID1');call('OpenEventA',[0x100002,0,gateName]);nz('child open gate');p.storeEax(gate);call('WaitForSingleObject',[m(gate),5000]);check(0,'child released');close(m(gate));note('child-done');call('ExitProcess',[37]);}
 if(['childprocess','primary'].includes(kind)){
  call('CreateEventA',[0,1,0,gateName]);nz('parent gate');p.storeEax(gate);
  call('CreateProcessA',[d('child-path','C:\\CHILD5376.EXE'),0,kind==='childprocess'?sa:0,kind==='primary'?sa:0,0,0,0,0,si,pi]);check(1,'create process');
  p.loadEax(pi+(kind==='primary'?4:0));p.storeEax(h);p.loadEax(pi+(kind==='primary'?0:4));p.storeEax(other);if(!native)flags(m(other),0);p.loadEax(h);
 }
 
 if(kind==='event')call('CreateEventA',[sa,1,1,name]);
 if(kind==='mutex')call('CreateMutexA',[sa,0,name]);
 if(kind==='semaphore')call('CreateSemaphoreA',[sa,2,4,name]);
 if(kind==='file')call('CreateFileA',[d('path','C:\\FLAGS5376.DAT'),0xc0000000,3,sa,2,0x80,0]);
 if(kind==='pipe'){call('CreatePipe',[h,other,sa,0]);check(1,'create pipe');p.loadEax(h);}
 if(kind==='process'){call('GetCurrentProcessId');p.pushEax();p.push(1);p.push(0x100400);p.callImport('OpenProcess');}
 if(kind==='thread'){p.push(tid);p.push(4);p.push(0);p.pushLabel('thread');p.push(0);p.push(sa);p.callImport('CreateThread');}
 nz('create');p.storeEax(h);flags(m(h),1);
 if(extended){
  // Public HEAP_SHARED allocations: aligned, unaligned and a DWORD split
  // across independently live adjacent eight-byte authority blocks.
  const heap=d('heap'),left=d('left'),ptr=d('ptr');call('HeapCreate',[0x04000000,4096,0]);nz('shared heap');p.storeEax(heap);
  call('HeapAlloc',[m(heap),8,8]);nz('left allocation');p.storeEax(left);call('HeapAlloc',[m(heap),8,8]);p._b(0x2b,0x05);p._d(left);check(8,'adjacent allocations');
  for(const off of [4,5,6,7]){p.loadEax(left);p._b(0x05);p._d(off);p.storeEax(ptr);p._b(0x89,0xc2);
   for(let at=-4;at<8;at++)p._b(0xc6,0x42,at,0xa5);
   call('GetHandleInformation',[m(h),m(ptr)]);check(1,'shared get');p.loadEax(ptr);p._b(0x89,0xc2);
   for(let at=-4;at<8;at++){p._b(0x0f,0xb6,0x42,at);check(at===0?1:at>0&&at<4?0:0xa5,'shared byte '+at);}
  }
  call('HeapDestroy',[m(heap)]);check(1,'destroy shared heap');
  call('GetStockObject',[7]);nz('stock pen');p.push(out+4);p.pushEax();p._b(0xff,0x15);p._d(fn.GetHandleInformation);check(0,'wrong type get');
 }
 
 set(m(h),2,2);flags(m(h),3);
 if(snapshot&&snapshot!=='aliases'){note('checkpoint');call('Sleep',[100]);flags(m(h),3);}
 if(extended&&['event','mutex','semaphore'].includes(kind)){
  const open={event:'OpenEventA',mutex:'OpenMutexA',semaphore:'OpenSemaphoreA'}[kind];call(open,[0x1f0003,1,name]);nz('named open');p.storeEax(other);flags(m(other),1);set(m(other),2,2);flags(m(h),3);set(m(other),1,0);flags(m(other),2);flags(m(h),3);call('CloseHandle',[m(other)]);check(0,'protected named close');set(m(other),2,0);close(m(other));closed(m(other));
 }
 set(m(h),0,0);flags(m(h),3);set(m(h),1,0);flags(m(h),2);set(m(h),1,3);flags(m(h),3);
 dup(m(h),alias,0);flags(m(alias),0);flags(m(h),3);set(m(alias),1,1);flags(m(alias),1);flags(m(h),3);
 if(snapshot==='aliases'){note('alias-checkpoint');call('Sleep',[100]);flags(m(alias),1);flags(m(h),3);}
 close(m(alias));closed(m(alias));flags(m(h),3);
 call('CloseHandle',[m(h)]);check(0,'protected close');flags(m(h),3);
 // Literal behavior after failed close, with only single-object waits.
 if(kind==='event'){call('SetEvent',[m(h)]);check(1,'protected set event');call('WaitForSingleObject',[m(h),0]);check(0,'protected event usable');}
 if(kind==='mutex'){call('WaitForSingleObject',[m(h),0]);check(0,'protected mutex usable');call('ReleaseMutex',[m(h)]);check(1,'release');}
 if(kind==='semaphore'){call('WaitForSingleObject',[m(h),0]);check(0,'protected semaphore usable');call('ReleaseSemaphore',[m(h),1,0]);check(1,'release');}
 if(kind==='file'){call('WriteFile',[m(h),byte,1,count,0]);check(1,'protected write');call('GetFileSize',[m(h),0]);check(1,'protected file usable');}
 if(kind==='pipe'){call('WriteFile',[m(other),byte,1,count,0]);check(1,'pipe write');call('ReadFile',[m(h),out+4,1,count,0]);check(1,'protected pipe usable');close(m(other));}
 if(kind==='process'||kind==='childprocess'){call('GetExitCodeProcess',[m(h),out+4]);check(1,'protected process query');p.loadEax(out+4);check(259,'live process');}
 if(kind==='primary'){call('GetExitCodeThread',[m(h),out+4]);check(1,'protected primary query');p.loadEax(out+4);check(259,'live primary');}
 if(kind==='thread'){call('GetExitCodeThread',[m(h),out+4]);check(1,'protected thread query');p.loadEax(out+4);check(259,'live thread');p.loadEax(tid);check(2,'actual child TID2');}
 if(['childprocess','primary'].includes(kind)){
  call('SetEvent',[m(gate)]);check(1,'release child');call('WaitForSingleObject',[m(h),5000]);check(0,'child completed');
  call(kind==='primary'?'GetExitCodeThread':'GetExitCodeProcess',[m(h),out+4]);check(1,'completed child query');p.loadEax(out+4);check(37,'completed child code');if(!native)close(m(other));close(m(gate));
 }
 if(extended&&kind==='thread'){
  call('ResumeThread',[m(h)]);check(1,'resume');call('WaitForSingleObject',[m(h),5000]);check(0,'thread completed');call('GetExitCodeThread',[m(h),out+4]);check(1,'completed thread query');p.loadEax(out+4);check(37,'completed thread code');
 }
 set(m(h),2,0);flags(m(h),1);
 if(extended){dup(m(h),alias,1);flags(m(alias),1);close(m(h));closed(m(h));flags(m(alias),1);
  set(m(alias),2,2);call('CloseHandle',[m(alias)]);check(0,'protected surviving alias');flags(m(alias),3);set(m(alias),2,0);close(m(alias));closed(m(alias));
  if(kind==='thread'){
   p.push(tid);p.push(0);p.push(0);p.pushLabel('thread-reused');p.push(0);p.push(0);p.callImport('CreateThread');nz('reused thread');p.storeEax(other);flags(m(other),0);closed(m(h));call('WaitForSingleObject',[m(other),5000]);check(0,'reused thread complete');call('GetExitCodeThread',[m(other),out+4]);check(1,'reused thread query');p.loadEax(out+4);check(53,'reused thread code');close(m(other));closed(m(other));
  }
  if(['event','mutex','semaphore'].includes(kind)){
   if(kind==='event')call('CreateEventA',[0,1,1,name]);if(kind==='mutex')call('CreateMutexA',[0,0,name]);if(kind==='semaphore')call('CreateSemaphoreA',[0,1,2,name]);nz('slot reuse');p.storeEax(other);flags(m(other),0);closed(m(h));close(m(other));
  }
 }else{close(m(h));closed(m(h));}
 
 call('GetHandleInformation',[0x76543210,out+4]);check(0,'invalid get');call('SetHandleInformation',[0x76543210,3,3]);check(0,'invalid set');
 note('done');call('ExitProcess',[0]);p.label('thread');
 if(extended&&kind==='thread'){
  call('GetCurrentThreadId');check(2,'Worker actual TID2');flags(m(h),3);note('child-TID2');
  call('CreateEventA',[sa,1,1,0]);nz('child created event');p.storeEax(other);flags(m(other),1);set(m(other),2,2);call('CloseHandle',[m(other)]);check(0,'child protected close');set(m(other),2,0);close(m(other));closed(m(other));call('ExitThread',[37]);
 }
 p.movEax(0);p.ret(4);p.label('thread-reused');p.movEax(53);p.ret(4);
 for(const {label,s} of bad){p.label(label);note('FAIL:'+s);call('ExitProcess',[254]);}
 return p.build('entry');
};
