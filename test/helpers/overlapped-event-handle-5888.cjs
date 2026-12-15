'use strict';
const {MiniPe}=require('./mini-pe');
// Public authored guest: Windows98 emulator async file/event compatibility.
function fixture(control='') {
  const p=new MiniPe({imports:{'KERNEL32.dll':['CreateEventA','OpenEventA','DuplicateHandle','CloseHandle','SetEvent','ResetEvent','WaitForSingleObject','GetHandleInformation','SetHandleInformation',
    'CreateFileA','WriteFile','ReadFile','CancelIo','GetOverlappedResult','GetLastError','VirtualAlloc','VirtualFree','CreateThread','GetCurrentThreadId','GetExitCodeThread','OutputDebugStringA','ExitThread','ExitProcess']}});
  const names=['peer','target','file','buffer','opened','duplicate','replacement','reused','thread','tid','code','bytes','xfer','failure','actor','closed','freed','exactWait','peerWait','mainDone','actorDone'];
  const base=p.data('state',names.length*4),s=Object.fromEntries(names.map((n,i)=>[n,base+4*i]));
  const ov=p.data('overlapped',20),source=p.data('source',Buffer.alloc(16384,0x68)),file=p.data('file','c:\\event5888.bin'),name=p.data('name','Event5888');
  const size=1048560,m=at=>({at}),assertions=[];let id=0;
  const raw=(n,args=[])=>{for(const a of [...args].reverse())a?.at?p.pushMem(a.at):p.push(a);p.callImport(n);};
  const call=(n,args=[])=>{p.push(0x5888cafe);raw(n,args);p._b(0x8b,0x14,0x24,0x81,0xfa);p._d(0x5888cafe);p.jnz('stackFail');p._b(0x83,0xc4,4);};
  const store=(at,v)=>{p.movEax(v);p.storeEax(at);};
  const eq=(v,label)=>{const n=++id;assertions.push({id:n,label,expected:v>>>0});p.cmpEax(v);p.jz('ok'+n);store(s.failure,n);p.jmp('suiteFail');p.label('ok'+n);};
  const word=(at,v,label)=>{p.loadEax(at);eq(v,label);};
  const valid=key=>{p.testEax();p.jnz('valid'+key);store(s.failure,0x5888);p.jmp('suiteFail');p.label('valid'+key);p.storeEax(s[key]);};
  const wait=(key,want,label)=>{call('WaitForSingleObject',[m(s[key]),0]);eq(want,label);};
  const note=text=>raw('OutputDebugStringA',[p.data('note'+p.blobs.length,'5888:'+text)]);
  // The two events are consecutive public creations, never padding.
  p.label('entry');call('CreateEventA',[0,1,0,0]);p.storeEax(s.peer);call('CreateEventA',[0,1,0,0]);p.storeEax(s.target);
  call('VirtualAlloc',[0,1048576,0x3000,4]);p.storeEax(s.buffer);
  call('CreateFileA',[file,0xc0000000,3,0,2,0x40000000,0]);p.storeEax(s.file);
  for(let i=0;i<64;i++)call('WriteFile',[m(s.file),source,16384,s.bytes,0]);
  p.call('suite');word(s.failure,0,'main suite');store(s.mainDone,1);
  p.push(0x5888cafe);p.push(s.tid);p.push(0);p.push(0);p.pushLabel('actor');p.push(0);p.push(0);p.callImport('CreateThread');p.storeEax(s.thread);p._b(0x58);eq(0x5888cafe,'CreateThread stdcall');word(s.tid,2,'public native TID2');
  call('WaitForSingleObject',[m(s.thread),100000]);eq(0,'join actor');call('GetExitCodeThread',[m(s.thread),s.code]);eq(1,'query actor');word(s.code,12,'actor exit');word(s.failure,0,'actor suite');word(s.actorDone,1,'actor completed');p.jmp('cleanup');
  p.label('actor');store(s.actor,1);call('GetCurrentThreadId');eq(2,'actual native TID2');p.call('suite');store(s.actorDone,1);raw('ExitThread',[12]);
  p.label('suite');
  // Reuse the exact returned handle, then real distinct OpenEvent/duplicate refs.
  for(const [key,flag] of [['target',0],['target',1],['opened',0],['duplicate',0],['reused',0],['replacement',0]]) {
    if(key==='opened') {call('CreateEventA',[0,1,0,name]);valid('replacement');call('OpenEventA',[0x1f0003,0,name]);valid('opened');
      p.loadEax(s.opened);p._b(0x33,0x05);p._d(s.replacement);p.testEax();p.jnz('distinctOpen');store(s.failure,0x5889);p.jmp('suiteFail');p.label('distinctOpen');}
    if(key==='duplicate') {call('DuplicateHandle',[-1,m(s.opened),-1,s.duplicate,0,1,2]);eq(1,'DuplicateHandle');
      p.loadEax(s.duplicate);p._b(0x33,0x05);p._d(s.opened);p.testEax();p.jnz('distinctDup');store(s.failure,0x588a);p.jmp('suiteFail');p.label('distinctDup');
      call('SetHandleInformation',[m(s.opened),2,2]);eq(1,'protect alias');call('CloseHandle',[m(s.opened)]);eq(0,'protected close denied');call('SetHandleInformation',[m(s.opened),2,0]);eq(1,'unprotect alias');}
    for(const cancel of [true,false]) {
      call('ResetEvent',[m(s.peer)]);eq(1,'reset peer '+key+flag+cancel);call('ResetEvent',[m(s[key])]);eq(1,'reset exact '+key+flag+cancel);
      p.loadEax(s[key]);if(flag)p._b(0x83,0xc8,1);p.storeEax(ov+16);
      call('ReadFile',[m(s.file),m(s.buffer),size,s.bytes,ov]);eq(0,'pending ReadFile '+key+flag+cancel);call('GetLastError');eq(997,'pending error '+key+flag+cancel);
      call('GetOverlappedResult',[m(s.file),ov,s.xfer,0]);eq(0,'pending result '+key+flag+cancel);call('GetLastError');eq(996,'incomplete '+key+flag+cancel);
      if(cancel){call('CancelIo',[m(s.file)]);eq(1,'CancelIo '+key+flag);call('GetOverlappedResult',[m(s.file),ov,s.xfer,0]);eq(0,'cancel result '+key+flag);call('GetLastError');eq(995,'aborted '+key+flag);}
      else {call('GetOverlappedResult',[m(s.file),ov,s.xfer,1]);eq(1,'finished result '+key+flag);word(s.xfer,size,'finished bytes '+key+flag);}
      // Record BOTH public observations before asserting either one.
      call('WaitForSingleObject',[m(s[key]),0]);p.storeEax(s.exactWait);call('WaitForSingleObject',[m(s.peer),0]);p.storeEax(s.peerWait);
      word(s.exactWait,control==='lost-signal'?0x102:0,'exact event '+key+flag+cancel);
      word(s.peerWait,control==='wrong-neighbor'?0:0x102,'untouched peer '+key+flag+cancel);
      p.loadEax(s.buffer);p._b(0x8b,0x00);eq(0x68686868,'public payload '+key+flag+cancel);
      if(key==='opened'||key==='duplicate'){wait('replacement',0,'named object shared '+key+cancel);}
    }
    if(key==='duplicate'){call('CloseHandle',[m(s.opened)]);eq(1,'close opened');call('CloseHandle',[m(s.opened)]);eq(0,'double close opened');
      call('SetEvent',[m(s.opened)]);p.pushEax();store(s.opened,0);p._b(0x58);eq(control==='reused-closed-alias'?1:0,'closed alias cannot signal');
      call('CreateEventA',[0,1,0,0]);p.storeEax(s.reused); // Actual replacement in the released slot, never padding.
      wait('reused',0x102,'replacement starts clear');}
    if(key==='duplicate'){call('CloseHandle',[m(s.duplicate)]);eq(1,'close duplicate');store(s.duplicate,0);}
    if(key==='replacement'){call('CloseHandle',[m(s.replacement)]);eq(1,'close named last ref');store(s.replacement,0);call('CloseHandle',[m(s.reused)]);eq(1,'close slot replacement');store(s.reused,0);}
  }
  p.ret();
  p.label('stackFail');store(s.failure,0x588b);p.label('suiteFail');p.loadEax(s.actor);p.testEax();p.jnz('actorFailureExit');p.jmp('cleanup');p.label('actorFailureExit');raw('ExitThread',[254]);
  p.label('cleanup');for(const key of ['peer','target','opened','duplicate','replacement','reused','thread','file']){p.loadEax(s[key]);p.testEax();p.jz('skip'+key);raw('CloseHandle',[m(s[key])]);p.cmpEax(1);p.jnz('cleanupFail');p.incMem(s.closed);p.label('skip'+key);}
  raw('VirtualFree',[m(s.buffer),0,0x8000]);p.storeEax(s.freed);p.cmpEax(1);p.jnz('cleanupFail');p.loadEax(s.failure);p.testEax();p.jnz('failed');note('PASS');raw('ExitProcess',[37]);p.label('cleanupFail');p.loadEax(s.failure);p.testEax();p.jnz('failed');store(s.failure,0x588c);p.label('failed');note('FAIL');raw('ExitProcess',[254]);
  const codeAt=(p.dataCursor+15)&~15,bytes=p.build('entry');return {bytes,fields:s,assertions,overlapped:ov,size,entries:{actor:0x401000+codeAt+p.labels.get('actor')}};
}
module.exports={fixture};
