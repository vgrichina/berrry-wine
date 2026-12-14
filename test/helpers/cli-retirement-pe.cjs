'use strict';
// Independent authored Win98 guest: synchronization and completion only.
const { MiniPe } = require('./mini-pe');
module.exports = ({ exit = 'process', events = 'closed', hold = false } = {}) => {
  const p = new MiniPe({ imports: { 'KERNEL32.dll': ['CreateEventA', 'SetEvent',
    'WaitForSingleObject', 'CloseHandle', 'CreateThread', 'GetExitCodeThread',
    'OutputDebugStringA', 'ExitProcess', 'ExitThread'] } });
  const event = p.data('event', 4), thread = p.data('thread', 4), code = p.data('code', 4);
  const call = (api, args = []) => {
    for (const arg of [...args].reverse()) typeof arg === 'object' ? p.pushMem(arg.at) : p.push(arg);
    p.callImport(api);
  };
  const mem = at => ({ at });
  const check = value => { p.cmpEax(value); p.jnz('fail'); };
  const note = text => call('OutputDebugStringA', [p.data('note'+p.blobs.length, '5544:'+text)]);
  p.label('entry');
  if (events !== 'none') {
    call('CreateEventA', [0, 1, 0, p.data('name', '5544:owned-event')]);
    p.testEax(); p.jz('fail'); p.storeEax(event);
    call('SetEvent', [mem(event)]); check(1);
    call('WaitForSingleObject', [mem(event), 0]); check(0);
    if (events === 'closed') { call('CloseHandle', [mem(event)]); check(1); }
  }
  p.push(0); p.push(0); p.push(0); p.pushLabel('thread'); p.push(0); p.push(0);
  p.callImport('CreateThread'); p.testEax(); p.jz('fail'); p.storeEax(thread);
  if (hold) {
    call('CreateEventA', [0, 1, 0, 0]); p.storeEax(event); note('parked');
    call('WaitForSingleObject', [mem(event), 0xffffffff]); p.jmp('fail');
  }
  if (exit === 'sibling') { note('main-exit-live-sibling'); call('ExitThread', [37]); }
  else {
    call('WaitForSingleObject', [mem(thread), 10000]); check(0);
    call('GetExitCodeThread', [mem(thread), code]); check(1); p.loadEax(code); check(259);
    call('CloseHandle', [mem(thread)]); check(1); note('main-complete');
    call(exit === 'last' ? 'ExitThread' : 'ExitProcess', [37]);
  }
  p.label('thread'); note('sibling-complete'); call('ExitThread', [259]);
  p.label('fail'); note('FAIL'); call('ExitProcess', [254]);
  return p.build('entry');
};
