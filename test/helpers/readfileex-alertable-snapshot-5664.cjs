'use strict';

// Authored PE32; every file operation and completion runs through guest imports.
const { MiniPe } = require('./mini-pe');

// Optional passive import observer for this authored fixture, including actual
// guest Workers. It forwards the original call and never invokes guest code.
if (process.env.APC5664_TRANSCRIPT === '1') {
  const seen = new WeakSet();
  const observe = imports => {
    const host=imports?.host;
    if (!host || seen.has(host) || !host.memory || typeof host.log!=='function') return;
    seen.add(host); const log=host.log;
    host.log=function(ptr,len) {
      const result=log.apply(this,arguments);
      if (len>0 && len<=64 && ptr>=0 && ptr+len<=host.memory.buffer.byteLength) {
        const text=Buffer.from(host.memory.buffer,ptr,len).toString('latin1');
        if (/^5664:[a-zA-Z-]+$/.test(text)) console.log('[5664-public] '+text);
      }
      return result;
    };
  };
  const Instance=WebAssembly.Instance,instantiate=WebAssembly.instantiate;
  WebAssembly.Instance=class extends Instance {
    constructor(module,imports) { observe(imports); super(module,imports); }
  };
  WebAssembly.instantiate=function(module,imports) { observe(imports); return instantiate.call(this,module,imports); };
}

function fixture({ worker = false, wait = 'SleepEx', targetTid = 2, reuse = false } = {}) {
  if (!Number.isInteger(targetTid) || targetTid<2 || targetTid>16) throw Error('bounded guest TID range');
  if(reuse && (!worker || targetTid!==2))throw Error('reuse fixture is bounded to guest TID 2');
  const p = new MiniPe({ imports: { 'KERNEL32.dll': [
    'CreateFileA', 'WriteFile', 'SetFilePointer', 'ReadFile', 'ReadFileEx',
    'CloseHandle', 'GetCurrentThreadId', 'GetModuleHandleA', 'Sleep', 'SleepEx',
    'WaitForSingleObjectEx', 'WaitForMultipleObjectsEx', 'CreateEventA', 'SetEvent',
    'CreateThread', 'WaitForSingleObject', 'GetExitCodeThread', 'ExitThread',
    'OutputDebugStringA', 'ExitProcess',
  ] } });
  const state = p.data('state', 128), dest = p.data('destination', 16);
  const ov = p.data('overlapped', 20), source = p.data('source', [10, 11, 12, 13, 14, 15, 16, 17]);
  const path = p.data('path', 'c:\\apc5664.bin');
  const retired = reuse ? p.data('retired', 48) : 0;
  const s = { handle: state, written: state+4, prefix: state+8, callbacks: state+12,
    returned: state+16, suffix: state+20, issuer: state+24, callbackTid: state+28,
    error: state+32, count: state+36, ov: state+40, module: state+44,
    stack: state+48, stage: state+52, thread: state+56, tid: state+60,
    event: state+64, code: state+68, cursor: state+72, sequential: state+76,
    callbackReturn: state+80 };
  const mem = at => ({ at });
  const call = (name, args = []) => {
    for (const v of [...args].reverse()) typeof v === 'object' ? p.pushMem(v.at) : p.push(v);
    p.callImport(name);
  };
  const eq = value => { p.cmpEax(value); p.jnz('fail'); };
  const word = (at, value) => { p.loadEax(at); eq(value); };
  const store = (at, value) => { p.movEax(value); p.storeEax(at); };
  const note = value => call('OutputDebugStringA', [p.data('note'+p.blobs.length, '5664:'+value)]);
  const sleeps = n => { for (let i=0; i<n; i++) call('Sleep', [1]); };
  const alert = () => {
    if (wait === 'SleepEx') call(wait, [0, 1]);
    else if (wait === 'WaitForSingleObjectEx') call(wait, [mem(s.event), 0, 1]);
    else call(wait, [1, s.event, 0, 0, 1]);
  };
  p.label('entry'); call('GetCurrentThreadId'); eq(1);
  call('CreateEventA', [0, 1, 0, 0]); p.testEax(); p.jz('fail'); p.storeEax(s.event);
  if (worker) {
    if(reuse) {
      p.push(s.tid);p.push(0);p.push(0);p.pushLabel('retired');p.push(0);p.push(0);p.callImport('CreateThread');
      p.testEax();p.jz('fail');p.storeEax(s.thread);
      call('WaitForSingleObject',[mem(s.thread),10000]);eq(0);
      call('GetExitCodeThread',[mem(s.thread),s.code]);eq(1);word(s.code,99);
      call('CloseHandle',[mem(s.thread)]);eq(1);
      sleeps(12);
    }
    // Occupy lower guest IDs with suspended authored threads. Only the issuer
    // runs; its actual public GetCurrentThreadId is checked, never assigned.
    for(let tid=2;tid<targetTid;tid++) {
      p.push(s.tid); p.push(4); p.push(0); p.pushLabel('unused'); p.push(0); p.push(0);
      p.callImport('CreateThread'); p.testEax();p.jz('fail');word(s.tid,tid);
    }
    p.push(s.tid); p.push(0); p.push(0); p.pushLabel('issue'); p.push(0); p.push(0);
    p.callImport('CreateThread'); p.testEax(); p.jz('fail'); p.storeEax(s.thread);
    call('WaitForSingleObject', [mem(s.thread), 10000]); eq(0);
    call('GetExitCodeThread', [mem(s.thread), s.code]); eq(1); word(s.code, 0x5664abcd);
    call('CloseHandle', [mem(s.thread)]); eq(1);
    p.jmp('finish');
  }
  p.label('issue'); call('GetCurrentThreadId'); eq(worker ? targetTid : 1); p.storeEax(s.issuer);
  call('CreateFileA', [path, 0xc0000000, 3, 0, 2, 0x80, 0]);
  p.cmpEax(0xffffffff); p.jz('fail'); p.testEax(); p.jz('fail'); p.storeEax(s.handle);
  call('WriteFile', [mem(s.handle), source, 8, s.written, 0]); eq(1); word(s.written, 8);
  call('SetFilePointer', [mem(s.handle), 6, 0, 0]); eq(6);
  store(ov+8, 1); store(ov+16, 0xdecafbad);
  p.pushLabel('callback'); p.push(ov); p.push(3); p.push(dest); p.pushMem(s.handle);
  p.callImport('ReadFileEx'); eq(1);
  word(dest, 0x000d0c0b); word(ov, 0); word(ov+4, 3); word(ov+16, 0xdecafbad);
  word(s.callbacks, 0); p.incMem(s.prefix); store(s.stage, 1); note('prefix');
  sleeps(12); word(s.callbacks, 0); // Pending APC survives nonalertable sleeps.
  alert(); eq(0xc0); p.incMem(s.returned); word(s.callbacks, 1); word(s.callbackReturn, 1);
  word(s.error, 0); word(s.count, 3); word(s.ov, ov); word(s.module, 0x400000);
  word(s.callbackTid, worker ? targetTid : 1); word(s.prefix, 1); word(s.returned, 1);
  word(dest, 0x000d0c0b); word(ov, 0); word(ov+4, 3); word(ov+8, 1); word(ov+12, 0); word(ov+16, 0xdecafbad);
  alert(); eq(wait === 'SleepEx' ? 0 : 0x102); word(s.callbacks, 1);
  call('SetFilePointer', [mem(s.handle), 0, 0, 1]); eq(6); p.storeEax(s.cursor);
  call('ReadFile', [mem(s.handle), s.sequential, 2, s.written, 0]); eq(1);
  word(s.sequential, 0x1110); word(s.written, 2);
  call('CloseHandle', [mem(s.handle)]); eq(1);
  p.incMem(s.suffix); store(s.stage, 3); note('suffix');
  sleeps(60); // A final state checkpoint is reached before the actual guest exit.
  if (worker) call('ExitThread', [0x5664abcd]);
  p.label('finish'); word(s.callbacks, 1); word(s.prefix, 1); word(s.suffix, 1);
  call('CloseHandle', [mem(s.event)]); eq(1); note('PASS'); call('ExitProcess', [37]);

  p.label('callback');
  p._b(0x89, 0xe0); p.storeEax(s.stack); // Actual callback-entry ESP.
  p._b(0x8b, 0x04, 0x24); p.storeEax(s.callbackReturn+4);
  for (const [disp, at] of [[4,s.error],[8,s.count],[12,s.ov]]) {
    p._b(0x8b, 0x44, 0x24, disp); p.storeEax(at);
  }
  word(s.error, 0); word(s.count, 3); word(s.ov, ov); word(s.callbacks, 0);
  call('GetCurrentThreadId'); eq(worker ? targetTid : 1); p.storeEax(s.callbackTid);
  call('GetModuleHandleA', [0]); eq(0x400000); p.storeEax(s.module);
  p.incMem(s.callbacks); store(s.stage, 2); note('callback'); sleeps(12);
  word(s.callbacks, 1); word(s.returned, 0); word(s.prefix, 1);
  word(dest, 0x000d0c0b); word(ov+4, 3); word(ov+16, 0xdecafbad);
  p._b(0x89,0xe0,0x3b,0x05); p._d(s.stack); p.jnz('fail');
  p.incMem(s.callbackReturn); note('callback-return');
  p.movEax(0x12345678); p.ret(12); // Completion is void; SleepEx supplies its result.
  if(reuse) {
    p.label('retired');call('GetCurrentThreadId');eq(2);
    call('CreateFileA',[p.data('retired-path','c:\\apc5664-retired.bin'),0xc0000000,3,0,2,0x80,0]);
    p.cmpEax(0xffffffff);p.jz('fail');p.storeEax(retired);
    call('WriteFile',[mem(retired),source,8,retired+4,0]);eq(1);
    p.pushLabel('fail');p.push(retired+16);p.push(1);p.push(retired+8);p.pushMem(retired);p.callImport('ReadFileEx');eq(1);
    call('CloseHandle',[mem(retired)]);eq(1);call('ExitThread',[99]);
  }
  p.label('unused');p.jmp('fail'); // A suspended placeholder must never execute.
  p.label('fail'); note('FAIL'); call('ExitProcess', [254]);
  const bytes = p.build('entry');
  return { bytes, state, stateSize: 128, dest, ov, source, fields: s, worker, wait, targetTid:worker?targetTid:1, reuse };
}

module.exports = { fixture };
