'use strict';
// Authored guest only. Bounded waits retain a real producer across the save.
const { MiniPe } = require('./mini-pe');
module.exports = () => {
  const p = new MiniPe({ imports: { 'KERNEL32.dll': ['CreateEventA', 'SetEvent',
    'WaitForSingleObject', 'CreateThread', 'GetExitCodeThread', 'GetCurrentThreadId',
    'CloseHandle', 'Sleep', 'OutputDebugStringA', 'ExitThread', 'ExitProcess'],
  'USER32.dll': ['PostThreadMessageA', 'PeekMessageA'] } });
  const state = p.data('state', 64), event = state, thread = state+4, code = state+8;
  const mainTid=state+12, workerTid=state+16, prefix=state+20, suffix=state+24;
  const consumed=state+28, finished=state+32, msg=p.data('msg', 28);
  const mem = at => ({ at });
  const call = (api, args=[]) => { for (const arg of [...args].reverse())
    typeof arg === 'object' ? p.pushMem(arg.at) : p.push(arg); p.callImport(api); };
  const check = value => { p.cmpEax(value); p.jnz('fail'); };
  const word = (at, value) => { p.loadEax(at); check(value); };
  const note = value => call('OutputDebugStringA', [p.data('note'+p.blobs.length, '5560:'+value)]);
  p.label('entry');
  call('GetCurrentThreadId'); check(1); p.storeEax(mainTid);
  // Peek creates main's queue before the producer posts to it.
  call('PeekMessageA', [msg, 0, 0, 0, 0]); check(0);
  call('CreateEventA', [0, 0, 0, p.data('name', '5560:bounded-suffix')]);
  p.testEax(); p.jz('fail'); p.storeEax(event);
  p.push(0); p.push(0); p.push(0); p.pushLabel('worker'); p.push(0); p.push(0);
  p.callImport('CreateThread'); p.testEax(); p.jz('fail'); p.storeEax(thread);
  note('main-prefix');
  p.label('main-wait');
  call('WaitForSingleObject', [mem(event), 1000]); p.label('main-resume'); check(0);
  word(prefix, 1); word(suffix, 1); word(workerTid, 2);
  call('PeekMessageA', [msg, 0, 0, 0, 1]); check(1);
  word(msg+4, 0x8056); word(msg+8, 0x5560); word(msg+12, 37);
  p.incMem(consumed);
  call('PeekMessageA', [msg, 0, 0, 0, 1]); check(0);
  call('WaitForSingleObject', [mem(event), 0]); check(258); // auto reset consumed once
  call('WaitForSingleObject', [mem(thread), 1000]); check(0);
  call('GetExitCodeThread', [mem(thread), code]); check(1); word(code, 0xfedcba98);
  note('after-thread');
  // Keep the exited thread handle and event lease alive at the second save.
  for (let i=0;i<30;i++) call('Sleep', [1]);
  word(prefix, 1); word(suffix, 1); word(consumed, 1);
  call('GetExitCodeThread', [mem(thread), code]); check(1); word(code, 0xfedcba98);
  call('CloseHandle', [mem(thread)]); check(1); call('CloseHandle', [mem(event)]); check(1);
  p.incMem(finished); note('PASS'); call('ExitProcess', [37]);
  p.label('worker');
  call('GetCurrentThreadId'); check(2); p.storeEax(workerTid); p.incMem(prefix);
  p._b(0xbb); p._d(0x5560abcd); // authored callee-preserved EBX across Sleep/snapshot
  call('Sleep', [12]);
  p.label('worker-resume'); p._b(0x89,0xd8); check(0x5560abcd);
  p.incMem(suffix);
  call('PostThreadMessageA', [mem(mainTid), 0x8056, 0x5560, 37]); check(1);
  call('SetEvent', [mem(event)]); check(1); call('ExitThread', [0xfedcba98]);
  p.label('fail'); note('FAIL'); call('ExitProcess', [254]);
  const bytes=p.build('entry'), entry=0x400000+bytes.readUInt32LE(0x40+24+16);
  const address=name=>entry+p.labels.get(name)-p.labels.get('entry');
  return { bytes, state, length: 64, workerResume:address('worker-resume'),
    mainWait:address('main-wait'),mainResume:address('main-resume') };
};
