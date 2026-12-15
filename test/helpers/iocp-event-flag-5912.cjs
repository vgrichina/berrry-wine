'use strict';
const {MiniPe}=require('./mini-pe');
// Authored guest Win32 async-file/event compatibility, no original game.
function fixture(control='', taggedFirst=false) {
  const p=new MiniPe({imports:{'KERNEL32.dll':['CreateEventA','ResetEvent','WaitForSingleObject','CloseHandle',
    'CreateFileA','WriteFile','ReadFile','SetFilePointer','CreateIoCompletionPort','GetQueuedCompletionStatus',
    'GetOverlappedResult','GetLastError','VirtualAlloc','VirtualFree','CreateThread','GetCurrentThreadId',
    'GetExitCodeThread','ExitThread','ExitProcess']}});
  const names=['peer','target','file','buffer','port','thread','tid','code','bytes','xfer','failure','actor','closed','freed','exactWait','peerWait','mainDone','actorDone','packet','packetBytes','packetKey','packetOvl','packetError'];
  const base=p.data('state',names.length*4),s=Object.fromEntries(names.map((n,i)=>[n,base+4*i]));
  const guarded=p.data('guardedOvl',28),ov=guarded+4,out=p.data('guardedOutputs',20),
    content=Buffer.from('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'),source=p.data('source',content),file=p.data('file','c:\\iocp5912.bin');
  const key=0x5912abcd,guard=0x5912cafe,m=at=>({at}),assertions=[];let id=0;
  const raw=(n,args=[])=>{for(const a of [...args].reverse())a?.at?p.pushMem(a.at):p.push(a);p.callImport(n);};
  const store=(at,v)=>{p.movEax(v);p.storeEax(at);};
  const eq=(v,label)=>{const n=++id;assertions.push({id:n,label,expected:v>>>0});p.cmpEax(v);p.jz('ok'+n);store(s.failure,n);p.jmp('suiteFail');p.label('ok'+n);};
  const word=(at,v,label)=>{p.loadEax(at);eq(v,label);};
  const same=(at,label)=>{p._b(0x33,0x05);p._d(at);eq(0,label);};
  const call=(n,args=[])=>{p.push(guard);raw(n,args);p._b(0x8b,0x14,0x24,0x81,0xfa);p._d(guard);p.jnz('stackFail');p._b(0x83,0xc4,4);};
  const valid=key=>{p.testEax();p.jz('handleFail');p.cmpEax(-1);p.jz('handleFail');p.storeEax(s[key]);};
  p.label('entry');
  // Consecutive exact public identities; no padding or numeric handle premise.
  call('CreateEventA',[0,1,0,0]);valid('peer');call('CreateEventA',[0,1,0,0]);valid('target');
  p.loadEax(s.target);p._b(0x33,0x05);p._d(s.peer);p.testEax();p.jz('handleFail');
  call('VirtualAlloc',[0,4096,0x3000,4]);valid('buffer');
  call('CreateFileA',[file,0xc0000000,3,0,2,0x40000000,0]);valid('file');
  call('WriteFile',[m(s.file),source,content.length,s.bytes,0]);eq(1,'setup WriteFile');word(s.bytes,content.length,'setup bytes');
  call('SetFilePointer',[m(s.file),3,0,0]);eq(3,'setup file position');
  call('CreateIoCompletionPort',[-1,0,0,0]);valid('port');
  call('CreateIoCompletionPort',[m(s.file),m(s.port),key,0]);same(s.port,'public file association');
  p.call('suite');word(s.failure,0,'main suite');store(s.mainDone,1);
  p.push(guard);p.push(s.tid);p.push(0);p.push(0);p.pushLabel('actor');p.push(0);p.push(0);p.callImport('CreateThread');valid('thread');p._b(0x58);eq(guard,'CreateThread stdcall');word(s.tid,2,'public native TID2');
  call('WaitForSingleObject',[m(s.thread),1000]);eq(0,'finite actor join');call('GetExitCodeThread',[m(s.thread),s.code]);eq(1,'actor query');word(s.code,12,'actor exit');word(s.actorDone,1,'actor completed');p.jmp('cleanup');
  p.label('actor');store(s.actor,1);call('GetCurrentThreadId');eq(2,'actual native TID2');p.call('suite');store(s.actorDone,1);raw('ExitThread',[12]);
  p.label('suite');
  const cases=[{name:'untagged',offset:10,n:8,event:1},{name:'tagged',offset:18,n:8,event:3},
    {name:'null',offset:2,n:8,event:0},{name:'short-tagged',offset:32,n:8,event:3}];
  if(taggedFirst)[cases[0],cases[1]]=[cases[1],cases[0]];
  for(const c of cases){
    const count=Math.min(c.n,content.length-c.offset),tagged=!!(c.event&2),label=c.name;
    call('ResetEvent',[m(s.peer)]);eq(1,label+' reset peer');call('ResetEvent',[m(s.target)]);eq(1,label+' reset target');
    for(let i=0;i<20;i+=4)store(ov+i,0);store(guarded,guard);store(ov+20,guard);store(ov+8,c.offset);
    if(c.event){p.loadEax(s.target);if(tagged)p._b(0x83,0xc8,1);p.storeEax(ov+16);}
    store(s.bytes,0xdeadbeef);call('ReadFile',[m(s.file),m(s.buffer),c.n,s.bytes,ov]);eq(0,label+' ReadFile');call('GetLastError');eq(997,label+' pending');
    word(s.bytes,count,label+' ReadFile bytes');word(ov,0,label+' Internal');word(ov+4,count,label+' InternalHigh');
    word(ov+8,c.offset,label+' offset unchanged');word(ov+12,0,label+' high offset unchanged');
    if(c.event){p.loadEax(s.target);if(tagged)p._b(0x83,0xc8,1);same(ov+16,label+' event identity unchanged');}else word(ov+16,0,label+' explicit NULL');
    p.loadEax(s.buffer);p._b(0x8b,0x00);eq(content.readUInt32LE(c.offset),label+' exact payload first');
    if(count===8){p.loadEax(s.buffer);p._b(0x8b,0x40,4);eq(content.readUInt32LE(c.offset+4),label+' exact payload last');}
    call('SetFilePointer',[m(s.file),0,0,1]);eq(3,label+' positioned read preserves file position');
    store(out,guard);store(out+16,guard);for(let i=4;i<16;i+=4)store(out+i,0xdeadbeef);
    call('GetQueuedCompletionStatus',[m(s.port),out+4,out+8,out+12,0]);p.storeEax(s.packet);call('GetLastError');p.storeEax(s.packetError);
    for(const [field,offset] of [['packetBytes',4],['packetKey',8],['packetOvl',12]]){p.loadEax(out+offset);p.storeEax(s[field]);}
    // Both event observations are recorded even if the first assertion fails.
    call('WaitForSingleObject',[m(s.target),0]);p.storeEax(s.exactWait);call('WaitForSingleObject',[m(s.peer),0]);p.storeEax(s.peerWait);
    word(s.packet,tagged?0:1,label+' packet policy');
    if(tagged){word(s.packetError,258,label+' empty timeout');word(out+12,0,label+' empty NULL overlapped');}
    else {word(out+4,count,label+' packet bytes');word(out+8,control==='wrong-packet'?key+1:key,label+' packet key');word(out+12,ov,label+' packet overlapped');}
    word(s.exactWait,c.event?(control==='lost-event'?258:0):258,label+' exact event');
    word(s.peerWait,control==='wrong-neighbor'?0:258,label+' untouched neighbor');
    call('GetOverlappedResult',[m(s.file),ov,s.xfer,0]);eq(1,label+' completed GetOverlappedResult');word(s.xfer,count,label+' result bytes');
    // Zero timeout checks exactly one ordinary packet and no tagged packet.
    call('GetQueuedCompletionStatus',[m(s.port),out+4,out+8,out+12,0]);eq(control==='double-packet'?1:0,label+' subsequent empty');call('GetLastError');eq(258,label+' subsequent timeout');word(out+12,0,label+' subsequent NULL');
    word(out,guard,label+' output lower guard');word(out+16,guard,label+' output upper guard');word(guarded,guard,label+' OVL lower guard');word(ov+20,guard,label+' OVL upper guard');
  }
  p.ret();
  p.label('handleFail');store(s.failure,0x5911);p.jmp('suiteFail');p.label('stackFail');store(s.failure,0x5912);
  p.label('suiteFail');p.loadEax(s.actor);p.testEax();p.jnz('actorFailureExit');p.jmp('cleanup');p.label('actorFailureExit');raw('ExitThread',[254]);
  p.label('cleanup');for(const key of ['peer','target','thread','file','port']){p.loadEax(s[key]);p.testEax();p.jz('skip'+key);raw('CloseHandle',[m(s[key])]);p.cmpEax(1);p.jnz('cleanupFail');p.incMem(s.closed);p.label('skip'+key);}
  raw('VirtualFree',[m(s.buffer),0,0x8000]);p.storeEax(s.freed);p.cmpEax(1);p.jnz('cleanupFail');p.loadEax(s.failure);p.testEax();p.jnz('failed');raw('ExitProcess',[37]);
  p.label('cleanupFail');p.loadEax(s.failure);p.testEax();p.jnz('failed');store(s.failure,0x5913);p.label('failed');raw('ExitProcess',[254]);
  return {bytes:p.build('entry'),fields:s,assertions,overlapped:ov,taggedFirst,control};
}
module.exports={fixture};
