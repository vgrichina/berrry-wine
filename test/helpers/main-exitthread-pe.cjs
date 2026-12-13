'use strict';
// Independently authored public Win32 lifecycle fixtures; no original media.
const { MiniPe } = require('./mini-pe');
module.exports = function fixture({ code = 37, siblings = 0, mode = 'exit', lastCode = 41 } = {}) {
  const p = new MiniPe({ imports: {
    'KERNEL32.dll': ['Sleep', 'ExitThread', 'ExitProcess', 'TerminateProcess', 'CreateThread',
      'GetCurrentThreadId', 'GetCurrentProcess', 'DuplicateHandle', 'WaitForSingleObject',
      'WaitForMultipleObjects', 'GetExitCodeThread', 'GetExitCodeProcess', 'CreateEventA', 'SetEvent',
      'CreateProcessA', 'CloseHandle'],
  } });
  const main = p.data('main', 4), self = p.data('self', 4), out = p.data('out', 4);
  const handles = p.data('handles', 60), ready = p.data('ready', 60), tid = p.data('tid', 4);
  const failures = [];
  const call = (name, args = []) => { for (const arg of [...args].reverse()) typeof arg === 'object' ? p.pushMem(arg.mem) : p.push(arg); p.callImport(name); };
  const check = (expected, label) => { p.cmpEax(expected); const f = 'failure' + failures.length; failures.push({ f, label }); p.jnz(f); };
  // Named-event names are public API literals. A create/close pair publishes
  // a nonblocking marker without tracing a frame or inspecting guest storage.
  const note = text => { call('CreateEventA', [0, 1, 1, p.data('literal' + p.blobs.length, '5232:' + text)]); p.pushEax(); p.callImport('CloseHandle'); };
  const query = (name, handle, expected, dest, label) => {
    call(name, [handle, dest]); check(1, label + ':BOOL'); p.loadEax(dest); check(expected, label + ':DWORD');
  };
  const wait = (h, timeout, expected, label) => { call('WaitForSingleObject', [h, timeout]); check(expected, label); };
  const exit = (name, value) => call(name, [value]);
  p.label('entry');
  call('GetCurrentThreadId'); check(1, 'main TID'); note('TID:1');
  call('GetCurrentProcess'); p.storeEax(self);
  call('DuplicateHandle', [{ mem: self }, 0xfffffffe, { mem: self }, main, 0, 0, 2]); check(1, 'duplicate main');
  call('DuplicateHandle', [{ mem: self }, { mem: self }, { mem: self }, self, 0, 0, 2]); check(1, 'duplicate process');
  wait({ mem: main }, 0, 258, 'live main wait');
  query('GetExitCodeThread', { mem: main }, 259, out, 'live main code');
  query('GetExitCodeProcess', { mem: self }, 259, out, 'live process code');
  note('before:thread259:process259:wait258');
  if (mode === 'parent') {
    const si = p.data('si', 68), pi = p.data('pi', 16), cmd = p.data('cmd', 'C:\\CHILD.EXE');
    call('CreateProcessA', [0, cmd, 0, 0, 0, 0, 0, 0, si, pi]); check(1, 'CreateProcess');
    // The child deliberately waits before ExitThread, so both pending objects
    // can be queried through the handles CreateProcess actually published.
    wait({ mem: pi }, 0, 258, 'pending child process');
    wait({ mem: pi + 4 }, 0, 258, 'pending child thread');
    query('GetExitCodeThread', { mem: pi + 4 }, 259, out, 'pending child thread code');
    query('GetExitCodeProcess', { mem: pi }, 259, out, 'pending child process code');
    note('parent:before');
    wait({ mem: pi + 4 }, 10000, 0, 'join child main');
    query('GetExitCodeThread', { mem: pi + 4 }, code, out, 'child main code');
    note('parent:main-joined');
    wait({ mem: pi }, 10000, 0, 'join child process');
    query('GetExitCodeProcess', { mem: pi }, siblings ? lastCode : code, out, 'child process code');
    note('parent:process-joined');
    call('CloseHandle', [{ mem: pi }]); check(1, 'close process');
    query('GetExitCodeThread', { mem: pi + 4 }, code, out, 'child thread survives process handle close');
    call('CloseHandle', [{ mem: pi + 4 }]); check(1, 'close child thread');
    note('parent:done'); p.jmp('idle');
  } else {
    for (let i = 0; i < siblings; i++) {
      call('CreateEventA', [0, 1, 0, 0]); p.storeEax(ready + i * 4);
      p.push(tid); p.push(0); p.push(0); p.pushLabel('thread' + i); p.push(0); p.push(0); p.callImport('CreateThread'); p.storeEax(handles + i * 4);
      p.loadEax(tid); check(i + 2, 'CreateThread TID ' + (i + 2));
    }
    if (siblings) {
      call('WaitForMultipleObjects', [siblings, ready, 1, 10000]); check(0, 'all initialized');
      note('all-initialized:' + (siblings + 1));
    }
    if (mode.startsWith('secondary')) {
      wait({ mem: handles }, 10000, 0, 'secondary join');
      query('GetExitCodeThread', { mem: handles }, mode === 'secondary-return' ? 41 : 37, out, 'secondary code');
      note('secondary:done'); p.jmp('idle');
    }
    call('Sleep', [mode === 'child' ? 200 : 20]);
    if (mode === 'process') exit('ExitProcess', code);
    else if (mode === 'terminate') call('TerminateProcess', [0xffffffff, code]);
    else exit('ExitThread', code);
    note('ERROR:main resumed'); exit('ExitProcess', 254);
    for (let i = 0; i < siblings; i++) {
      const local = p.data('local' + i, 4);
      p.label('thread' + i);
      call('GetCurrentThreadId'); check(i + 2, 'actual TID ' + (i + 2)); note('TID:' + (i + 2));
      call('SetEvent', [{ mem: ready + i * 4 }]); check(1, 'ready ' + i);
      if (mode.startsWith('secondary')) {
        if (mode === 'secondary-return') { p.movEax(41); p.ret(4); }
        else exit('ExitThread', 37);
        continue;
      }
      wait({ mem: main }, 10000, 0, 'join main ' + i);
      query('GetExitCodeThread', { mem: main }, code, local, 'main exit code from ' + i);
      query('GetExitCodeProcess', { mem: self }, 259, local, 'process still live ' + i);
      note('continued:' + (i + 2));
      if (mode === 'spawn') {
        // A surviving sibling can still create and join a new real Worker.
        // Its bootstrap needs the completed main Worker's service endpoint.
        p.push(tid); p.push(0); p.push(0); p.pushLabel('lateThread'); p.push(0); p.push(0); p.callImport('CreateThread'); p.storeEax(handles + 4);
        p.loadEax(tid); check(3, 'late CreateThread TID');
        wait({ mem: handles + 4 }, 10000, 0, 'late thread join');
        query('GetExitCodeThread', { mem: handles + 4 }, 43, local, 'late thread code');
        note('late:joined');
      }
      if (mode === 'pending') { call('Sleep', [100000]); p.jmp('idle'); }
      if (i === siblings - 1) {
        // Public joins establish the final owner; sibling reply arrival order
        // is deliberately unconstrained. Earlier owners mix both exit forms.
        for (let j = 0; j < i; j++) {
          wait({ mem: handles + j * 4 }, 10000, 0, 'join sibling ' + j);
          query('GetExitCodeThread', { mem: handles + j * 4 }, j % 2 ? 41 : 37, local, 'sibling DWORD ' + j);
        }
        call('Sleep', [100]); note('last:joined');
        if (mode === 'return') { p.movEax(lastCode); p.ret(4); }
        else exit('ExitThread', lastCode);
      } else if (i % 2) { p.movEax(41); p.ret(4); }
      else exit('ExitThread', 37);
      note('ERROR:sibling resumed'); exit('ExitProcess', 254);
    }
  }
  if (mode === 'spawn') {
    p.label('lateThread');
    call('GetCurrentThreadId'); check(3, 'late actual TID'); note('TID:3');
    exit('ExitThread', 43);
  }
  p.label('idle'); call('Sleep', [10]); p.jmp('idle');
  for (const { f, label } of failures) { p.label(f); note('FAIL:' + label); exit('ExitProcess', 254); }
  return p.build('entry');
};
