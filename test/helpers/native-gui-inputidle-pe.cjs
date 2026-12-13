'use strict';
// Authored process/queue protocol. Readiness markers are public events; only
// actual empty GetMessage/WaitMessage/finite MsgWait can satisfy GUI idle.
const { MiniPe } = require('./mini-pe');
module.exports = ({ child = false, mode = 'console', wide = false, pipe = false, infinite = false, retire = false, checkpoint = null } = {}) => {
  const p = new MiniPe({ imports: {
    'KERNEL32.dll': ['GetCurrentProcessId', 'GetCurrentThreadId', 'OpenProcess', 'CreateProcessA', 'CreateProcessW',
      'DuplicateHandle', 'CloseHandle', 'GetExitCodeProcess', 'CreateEventA', 'SetEvent', 'WaitForSingleObject',
      'CreatePipe', 'GetStdHandle', 'ReadFile', 'WriteFile', 'GetLastError', 'GetTickCount', 'Sleep', 'CreateThread', 'ExitThread', 'OutputDebugStringA', 'ExitProcess'],
    'USER32.dll': ['WaitForInputIdle', 'PeekMessageA', 'GetMessageA', 'PostThreadMessageA', 'CreateWindowExA', 'DispatchMessageA', 'WaitMessage', 'MsgWaitForMultipleObjects'] } });
  const gui = mode === 'gui' || mode === 'window' || ['thread','waitmessage','msgwait','busy'].includes(mode);
  const m = mem => ({ mem }), data = (n,v=4) => p.data(n,v), fails=[];
  const call = (n,args=[]) => { for(const a of [...args].reverse()) typeof a === 'object' ? (a.label ? p.pushLabel(a.label) : p.pushMem(a.mem)) : p.push(a); p.callImport(n); };
  const check = (v,label) => { p.cmpEax(v); const f='fail'+fails.length; fails.push({f,label}); p.jnz(f); };
  const nz = label => { p.testEax(); const f='fail'+fails.length; fails.push({f,label}); p.jz(f); };
  const note = s => { const name=data('note'+p.blobs.length,'5364:'+s); call('OutputDebugStringA',[name]); call('CreateEventA',[0,1,1,name]); };
  const err = v => { call('GetLastError'); check(v,'last-error-'+v); };
  const close = h => { call('CloseHandle',[h]); check(1,'close'); };
  let gateIndex=0;
  const wait = h => {
    if(!child) {call('WaitForSingleObject',[h,10000]);check(0,'protocol-wait');return;}
    // Gate polling coordinates this authored child only. It never writes or
    // establishes queue idle; the actual USER wait below owns that transition.
    const loop='gate'+gateIndex++,done=loop+'done',start=data(loop+'start');
    call('GetTickCount');p.storeEax(start);p.label(loop);
    call('WaitForSingleObject',[h,0]);p.cmpEax(0);p.jz(done);check(258,'gate-poll');
    call('GetTickCount');p._b(0x2b,0x05);p._d(start);p.cmpEax(10000);
    const f='fail'+fails.length;fails.push({f,label:'gate-timeout'});p._b(0x0f,0x83);p._rel(f);
    call('Sleep',[1]);p.jmp(loop);p.label(done);
  };
  const idle = (h,ms,value,label) => { call('WaitForInputIdle',[h,ms]); check(value,label); };
  const pid=data('pid'), pi=data('pi',16), si=data('si',68), a=data('a'), b=data('b'), dup=data('dup'), out=data('out'), msg=data('msg',28), stack=data('stack');
  const th=data('thread'),tid=data('tid'),rd=data('read'),wr=data('write'),bytes=data('bytes');
  const io=(api,h)=>{call(api,[h,out,4,bytes,0]);check(1,api);p.loadEax(bytes);check(4,api+'-bytes');};
  const events={}; for(const name of ['ready','go','awake','exit','wake']) { events[name]=data(name); }
  const initEvents = () => { for(const [name,slot] of Object.entries(events)) { call('CreateEventA',[0,1,0,data(name+'name','5364-'+name)]); nz('event-'+name); p.storeEax(slot); } };
  const open = (id,dest,access=0x100400) => { call('OpenProcess',[access,0,id]); nz('OpenProcess'); p.storeEax(dest); };
  const duplicate = (from,to) => { call('DuplicateHandle',[0xffffffff,from,0xffffffff,to,0,0,2]); check(1,'duplicate'); };
  p.label('entry'); call('GetCurrentThreadId'); check(1,'actual-main-TID');
  call('GetCurrentProcessId'); p.storeEax(pid);
  if(child) {
    initEvents();
    if(mode==='thread') {
      call('CreateThread',[0,0,{label:'secondary'},0,0,tid]);nz('actual-secondary-thread');p.storeEax(th);
      p.loadEax(tid);check(2,'allocated-secondary-TID');wait(m(events.wake));
      call('PostThreadMessageA',[m(tid),0x8123,0,0]);check(1,'secondary-post');wait(m(th));call('ExitProcess',[0]);
      p.label('secondary');call('GetCurrentThreadId');check(2,'executing-secondary-TID');note('child:actual-TID2');
    }
    if(gui && mode!=='thread') { call('CreateThread',[0,0,{label:'waker'},0,0,tid]);nz('waker-thread');p.storeEax(th); }
    if(gui) { call('PeekMessageA',[msg,0,0,0,0]); check(0,'initial-empty-peek'); }
    if(mode==='window') { call('CreateWindowExA',[0,data('static','STATIC'),data('title','5364 hidden'),0,0,0,32,32,0,0,0,0]); nz('window-created'); }
    if(mode==='busy') {call('PostThreadMessageA',[1,0x8001,0,0]);check(1,'busy-post');call('PeekMessageA',[msg,0,0,0,0]);check(1,'busy-observed');}
    call('Sleep',[40]);
    if(pipe) {call('GetStdHandle',[0xfffffff5]);p.storeEax(wr);p.movEax(0x53645364);p.storeEax(out);io('WriteFile',m(wr));}
    call('SetEvent',[m(events.ready)]); check(1,'ready');
    wait(m(events.go));
    if(gui) {
      if(mode==='waitmessage') { call('WaitMessage');check(1,'actual-WaitMessage'); }
      if(mode==='msgwait') { call('MsgWaitForMultipleObjects',[0,0,0,10000,0x4ff]);check(0,'actual-finite-MsgWait'); }
      p.label('pump');call('GetMessageA',[msg,0,0,0]); check(1,'message-wake');
      p.loadEax(msg+4);p.cmpEax(0x8123);p.jz('woken');call('DispatchMessageA',[msg]);p.jmp('pump');p.label('woken');
    }
    call('SetEvent',[m(events.awake)]); check(1,'awake'); wait(m(events.exit)); call(mode==='thread'?'ExitThread':'ExitProcess',[0]);
    if(gui && mode!=='thread') { p.label('waker');call('GetCurrentThreadId');check(2,'waker-actual-TID2');wait(m(events.wake));call('PostThreadMessageA',[1,0x8123,0,0]);check(1,'local-main-post');call('ExitThread',[0]); }
  } else {
    idle(0xffffffff,0,0,'self-noqueue');
    for(const h of [0,0x12345678,0xfffffffe,0x00e40000,0x00e6fffe,0x00e50001]) { idle(h,0,0xffffffff,'invalid'); err(6); }
    open(m(pid),a); idle(m(a),0,0,'self-open-noqueue'); close(m(a)); idle(m(a),0,0xffffffff,'closed-self'); err(6);
    initEvents(); idle(m(events.ready),0,0xffffffff,'wrong-type-event'); err(6);
    if(mode==='self') {
      call('PeekMessageA',[msg,0,0,0,0]); check(0,'self-create-queue');
      // Save ESP around the public call: retry must consume exactly RET+8.
      p._b(0x89,0xe0); p.storeEax(stack);
      idle(0xffffffff,80,258,'self-queue-real-timeout'); p._b(0x89,0xe0); p._b(0x3b,0x05); p._d(stack);
      const f='fail'+fails.length; fails.push({f,label:'stdcall-esp'}); p.jnz(f);
      open(m(pid),a); duplicate(m(a),dup); close(m(a)); idle(m(dup),0,258,'self-duplicate-not-idle'); close(m(dup));
    } else {
      if(pipe) {const sa=Buffer.alloc(12);sa.writeUInt32LE(12);sa.writeUInt32LE(1,8);call('CreatePipe',[rd,wr,data('sa',sa),0]);check(1,'pipe');p.movEax(0x100);p.storeEax(si+44);p.loadEax(wr);p.storeEax(si+60);p.storeEax(si+64);}
      p.movEax(68); p.storeEax(si);
      const command=wide ? data('cmdW',Buffer.from('C:\\CHILD.EXE\0','utf16le')) : data('cmd','C:\\CHILD.EXE');
      call(wide?'CreateProcessW':'CreateProcessA',[0,command,0,0,pipe?1:0,0,0,0,si,pi]); check(1,'CreateProcess');
      if(pipe) {close(m(wr));io('ReadFile',m(rd));p.loadEax(out);check(0x53645364,'pipe-ready-token');close(m(rd));}
      wait(m(events.ready)); note('child-public-ready');
      if(checkpoint==='preidle') {note('snapshot:preidle');call('PeekMessageA',[msg,0,0,0,0]);check(0,'snapshot-parent-queue');idle(0xffffffff,2000,258,'snapshot-parent-busy-wait');}
      idle(m(pi),0,gui?258:0,'original-child-first-idle');
      open(m(pi+8),a); open(m(pi+8),b); duplicate(m(a),dup); close(m(a));
      open(m(pi+8),a,0x400);idle(m(a),0,0xffffffff,'reference-without-wait-right');err(5);close(m(a));
      idle(m(a),0,0xffffffff,'closed-child'); err(6); idle(m(pi+4),0,0xffffffff,'wrong-type-primary-thread'); err(6);
      idle(m(dup),0,gui?258:0,'duplicate-child-first-idle');
      call('GetTickCount'); p.storeEax(out);
      idle(m(b),80,gui?258:0,'finite-child-wait');
      if(gui) { call('GetTickCount'); p._b(0x2b,0x05); p._d(out); p.cmpEax(60); const f='fail'+fails.length; fails.push({f,label:'finite-timeout-elapsed'}); p._b(0x0f,0x82); p._rel(f); }
      call('SetEvent',[m(events.go)]); check(1,'release-go');
      idle(m(dup),infinite?0xffffffff:10000,0,'actual-input-idle');
      if(gui) { call('SetEvent',[m(events.wake)]);check(1,'guest-wake-gate'); }
      wait(m(events.awake));
      if(checkpoint==='live') {note('snapshot:live');call('PeekMessageA',[msg,0,0,0,0]);check(0,'snapshot-parent-queue');idle(0xffffffff,2000,258,'snapshot-parent-busy-wait');}
      idle(m(b),0,0,'once-idle-busy'); idle(m(pi),0,0,'original-already-idle');
      close(m(pi)); idle(m(pi),0,0xffffffff,'closed-original'); err(6);
      call('GetExitCodeProcess',[m(b),out]); check(1,'live-query'); p.loadEax(out); check(259,'live-code');
      call('SetEvent',[m(events.exit)]); check(1,'exit-release'); wait(m(b));
      if(checkpoint==='exited') {note('snapshot:exited');call('PeekMessageA',[msg,0,0,0,0]);check(0,'snapshot-parent-queue');idle(0xffffffff,2000,258,'snapshot-parent-busy-wait');}
      idle(m(dup),0,0,'retained-once-idle'); close(m(dup)); close(m(b)); close(m(pi+4));
      if(retire) {call('OpenProcess',[0x100400,0,m(pi+8)]);check(0,'retired-discovery');err(87);}
    }
    note('done'); call('ExitProcess',[0]);
  }
  for(const {f,label} of fails) { p.label(f); note('FAIL:'+label); call('ExitProcess',[254]); }
  const image=p.build('entry');
  if(mode==='console') image.writeUInt16LE(3,image.readUInt32LE(0x3c)+24+68);
  return image;
};
