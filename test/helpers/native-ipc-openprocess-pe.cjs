'use strict';
// Independently authored public Win98 guest programs; never host PIDs.
const { MiniPe } = require('./mini-pe');
module.exports = ({ child = false, pipe = false, code = 37, baseline = false, wide = false, rootOnly = false, isolationHold = false } = {}) => {
  const p = new MiniPe({ imports: { 'KERNEL32.dll': ['GetCurrentProcessId', 'GetCurrentProcess', 'GetCurrentThreadId',
    'OpenProcess', 'CreateProcessA', 'CreateProcessW', 'CreatePipe', 'GetStdHandle', 'ReadFile', 'WriteFile',
    'DuplicateHandle', 'CloseHandle', 'GetExitCodeProcess', 'GetExitCodeThread', 'WaitForSingleObject', 'WaitForMultipleObjects',
    'GetLastError', 'OutputDebugStringA', 'ExitProcess'] } });
  const failures = [], m = mem => ({ mem });
  const data = (name, value = 4) => p.data(name, value);
  const call = (name, args = []) => { for (const a of [...args].reverse()) typeof a === 'object' ? p.pushMem(a.mem) : p.push(a); p.callImport(name); };
  const note = text => call('OutputDebugStringA', [data('note' + p.blobs.length, '5312:' + text)]);
  const check = (v, label) => { p.cmpEax(v); const f = 'fail' + failures.length; failures.push({ f, label }); p.jnz(f); };
  const nz = label => { p.testEax(); const f = 'fail' + failures.length; failures.push({ f, label }); p.jz(f); };
  const error = n => { call('GetLastError'); check(n, 'error:' + n); };
  const same = (a, b, label) => { p.loadEax(a); p._b(0x3b, 0x05); p._d(b); const f = 'fail' + failures.length; failures.push({ f, label }); p.jnz(f); };
  const distinct = (a, b) => { p.loadEax(a); p._b(0x3b, 0x05); p._d(b); const f = 'fail' + failures.length; failures.push({ f, label: 'independent handles' }); p.jz(f); };
  const out = data('out'), bytes = data('bytes'), pid = data('pid'), self = data('self'), a = data('a'), b = data('b'), dup = data('dup'), q = data('q'), handles = data('handles', 8);
  const pi = data('pi', 16), si = data('si', 68), read = data('read'), write = data('write'), goRead = data('goRead'), goWrite = data('goWrite');
  const close = h => { call('CloseHandle', [h]); check(1, 'close'); };
  const wait = (h, result, ms = 0) => { call('WaitForSingleObject', [h, ms]); check(result, 'wait:' + result); };
  const query = (h, value) => { call('GetExitCodeProcess', [h, out]); check(1, 'query BOOL'); p.loadEax(out); check(value, 'query DWORD:' + value); };
  const open = (id, dest, access = 0x100400, inherit = 0) => { call('OpenProcess', [access, inherit, id]); nz('OpenProcess'); p.storeEax(dest); };
  const reject = id => { call('OpenProcess', [0x100400, 0, id]); check(0, 'bad PID'); error(87); };
  const closed = h => { call('GetExitCodeProcess', [h, out]); check(0, 'closed query'); error(6); wait(h, 0xffffffff); error(6); call('CloseHandle', [h]); check(0, 'double close'); error(6); };
  const io = (api, h, addr) => { call(api, [h, addr, 4, bytes, 0]); check(1, api); p.loadEax(bytes); check(4, api + ' bytes'); };
  p.label('entry'); call('GetCurrentThreadId'); check(1, 'main TID1');
  call('GetCurrentProcessId'); p.storeEax(pid); call('GetCurrentProcess'); p.storeEax(self); check(0xffffffff, 'pseudo process');
  if (rootOnly) {
    open(m(pid), a); query(m(a), 259); wait(m(a), 258); close(m(a));
    reject(1004); reject(0x10000 + 1000); note('unrelated-root:private-discovery'); call('ExitProcess', [0]);
  } else if (child) {
    if (pipe) {
      call('GetStdHandle', [0xfffffff5]); p.storeEax(write);
      io('WriteFile', m(write), pid); note('child:ready');
      call('GetStdHandle', [0xfffffff6]); p.storeEax(read);
      io('ReadFile', m(read), out); p.loadEax(out); check(0x12345678, 'go token');
    }
    open(m(pid), a); query(m(a), 259); wait(m(a), 258); close(m(a));
    // The parent's PID is not in this child's own discovery table.
    reject(1000); note('child:done'); call('ExitProcess', [code]);
  } else {
    if (pipe) {
      const sa = Buffer.alloc(12); sa.writeUInt32LE(12); sa.writeUInt32LE(1, 8);
      const attr = data('sa', sa);
      call('CreatePipe', [read, write, attr, 0]); check(1, 'stdout pipe');
      call('CreatePipe', [goRead, goWrite, attr, 0]); check(1, 'stdin pipe');
      p.movEax(0x100); p.storeEax(si + 44);
      p.loadEax(goRead); p.storeEax(si + 56); p.loadEax(write); p.storeEax(si + 60); p.storeEax(si + 64);
    }
    p.movEax(68); p.storeEax(si);
    call(wide ? 'CreateProcessW' : 'CreateProcessA', [0, data('cmd', wide ? Buffer.from('C:\\CHILD.EXE\0', 'utf16le') : 'C:\\CHILD.EXE'), 0, 0, pipe ? 1 : 0, 0, 0, 0, si, pi]); check(1, 'CreateProcess');
    query(m(pi), 259); wait(m(pi), 258); note('parent:initial-query-wait');
    // Baseline deliberately reaches OpenProcess through the real native bridge.
    open(m(pi + 8), a); note('parent:opened-child');
    if (baseline) { call('ExitProcess', [0]); }
    else {
      open(m(pi + 8), b, 0x100400, 7); distinct(a, b);
      if (pipe) { close(m(write)); close(m(goRead)); io('ReadFile', m(read), out); same(out, pi + 8, 'full child PID agreement'); note('parent:PID-agreement'); }
      if (isolationHold) { note('parent:isolation-window'); wait(m(a), 258, 5000); }
      p.loadEax(pi + 8); p._b(0x05); p._d(0x10000); p.storeEax(out); reject(m(out)); reject(0); reject(0x76543210);
      reject(m(pi)); reject(m(pi + 4)); closed(0x00e6fffe);
      call('OpenProcess', [0x1fffff, 0, m(pi + 8)]); check(0, 'unsupported access'); error(50);
      open(m(pi + 8), q, 0x100641, 9); close(m(q));
      call('DuplicateHandle', [m(self), m(pi), m(self), q, 0x400, 0, 0]); check(1, 'duplicate original'); close(m(q));
      call('DuplicateHandle', [m(self), m(pi), m(self), q, 0, 1, 2]); check(1, 'duplicate original same access'); distinct(q, pi);
      if (pipe) { query(m(q), 259); wait(m(q), 258); } close(m(q));
      if (pipe) {
        query(m(a), 259); wait(m(a), 258);
        open(m(pi + 8), q, 0x400, 7); query(m(q), 259); wait(m(q), 0xffffffff); error(5); close(m(q));
        open(m(pi + 8), q, 0x100000); call('GetExitCodeProcess', [m(q), out]); check(0, 'synchronize query denied'); error(5); wait(m(q), 258); close(m(q));
      }
      open(m(pid), q, 0x100640); query(m(q), 259); wait(m(q), 258);
      call('DuplicateHandle', [m(q), m(a), m(self), dup, 0, 1, 2]); check(1, 'duplicate'); distinct(a, dup); close(m(q));
      p.loadEax(b); p.storeEax(handles); p.loadEax(dup); p.storeEax(handles + 4);
      if (pipe) { call('WaitForMultipleObjects', [2, handles, 1, 0]); check(258, 'live multiple wait'); }
      call('GetExitCodeThread', [m(a), out]); check(0, 'process is not thread'); error(6);
      call('GetExitCodeProcess', [m(pi + 4), out]); check(0, 'primary thread is not process'); error(6);
      close(m(a)); closed(m(a)); close(m(pi)); closed(m(pi));
      if (pipe) { query(m(b), 259); wait(m(b), 258); p.movEax(0x12345678); p.storeEax(out); io('WriteFile', m(goWrite), out); close(m(goWrite)); close(m(read)); }
      wait(m(b), 0, 15000); query(m(b), code); query(m(dup), code); wait(m(dup), 0);
      call('WaitForMultipleObjects', [2, handles, 1, 0]); check(0, 'completed multiple wait');
      open(m(pi + 8), a); query(m(a), code); wait(m(a), 0); close(m(a));
      open(m(pi + 8), q, 0x100000); wait(m(q), 0); close(m(q));
      open(m(pi + 8), q, 0x400); query(m(q), code); wait(m(q), 0xffffffff); error(5); close(m(q));
      call('DuplicateHandle', [m(self), m(dup), m(self), a, 0x400, 0, 1]); check(1, 'duplicate close source'); closed(m(dup)); query(m(a), code);
      close(m(b)); closed(m(b)); query(m(a), code); close(m(a)); closed(m(a)); reject(m(pi + 8));
      query(m(self), 259); open(m(pid), a); query(m(a), 259); close(m(a)); note('parent:done'); call('ExitProcess', [0]);
    }
  }
  for (const { f, label } of failures) { p.label(f); note('FAIL:' + label); call('ExitProcess', [254]); }
  return p.build('entry');
};
