'use strict';
// Authored guest processes only. All identities and handles come from public
// emulated APIs; the observer never supplies a completion or modifies state.
const { MiniPe } = require('./mini-pe');
module.exports = ({ child = false, pipe = false, native = false, mode = 'target', code = 37, invalidOnly = false } = {}) => {
  const p = new MiniPe({ imports: { 'KERNEL32.dll': ['TerminateProcess', 'GetCurrentProcess', 'GetCurrentProcessId',
    'GetCurrentThread', 'GetCurrentThreadId', 'OpenProcess', 'CreateProcessA', 'CreatePipe', 'GetStdHandle', 'ReadFile', 'WriteFile',
    'DuplicateHandle', 'CloseHandle', 'GetExitCodeProcess', 'GetExitCodeThread', 'WaitForSingleObject', 'WaitForMultipleObjects',
    'CreateEventA', 'SetEvent', 'Sleep', 'GetLastError', 'OutputDebugStringA', 'ExitProcess'] } });
  const fail = [], m = mem => ({ mem }), data = (n, v = 4) => p.data(n, v);
  const call = (n, args = []) => { for (const a of [...args].reverse()) typeof a === 'object' ? p.pushMem(a.mem) : p.push(a); p.callImport(n); };
  const check = (v, label) => { p.cmpEax(v); const f = 'fail' + fail.length; fail.push({ f, label }); p.jnz(f); };
  const nz = label => { p.testEax(); const f = 'fail' + fail.length; fail.push({ f, label }); p.jz(f); };
  const note = s => {
    const text = data('note' + p.blobs.length, '5324:' + s);
    call('OutputDebugStringA', [text]); call('CreateEventA', [0, 1, 1, text]);
  };
  const error = n => { call('GetLastError'); check(n, 'error:' + n); };
  const close = h => { call('CloseHandle', [h]); check(1, 'close'); };
  const wait = (h, result, ms = 0) => { call('WaitForSingleObject', [h, ms]); check(result, 'wait:' + result); };
  const out = data('out'), pid = data('pid'), a = data('a'), b = data('b'), dup = data('dup'), q = data('q');
  const pi = data('pi', 16), si = data('si', 68), ready = data('ready'), rd = data('read'), wr = data('write'), bytes = data('bytes'), handles = data('handles', 8);
  const query = (h, value) => { call('GetExitCodeProcess', [h, out]); check(1, 'query'); p.loadEax(out); check(value, 'DWORD:' + value); };
  const open = (id, dest, access = 0x100401) => { call('OpenProcess', [access, 0, id]); nz('open'); p.storeEax(dest); };
  const term = (h, result, err) => { call('TerminateProcess', [h, code]); check(result, 'terminate BOOL'); if (err) error(err); };
  const distinct = (x, y) => { p.loadEax(x); p._b(0x3b, 0x05); p._d(y); const f = 'fail' + fail.length; fail.push({ f, label: 'independent references' }); p.jz(f); };
  const duplicate = (from, dest, access = 0, options = 2) => { call('DuplicateHandle', [0xffffffff, from, 0xffffffff, dest, access, 0, options]); check(1, 'duplicate'); };
  const io = (api, h) => { call(api, [h, out, 4, bytes, 0]); check(1, api); p.loadEax(bytes); check(4, api + ' bytes'); };
  p.label('entry'); call('GetCurrentThreadId'); check(1, 'main TID1');
  call('GetCurrentProcessId'); p.storeEax(pid);
  if (child) {
    if (mode === 'target') {
      if (pipe) { call('GetStdHandle', [0xfffffff5]); p.storeEax(wr); p.movEax(0x53245324); p.storeEax(out); io('WriteFile', m(wr)); }
      else {
        call('CreateEventA', [0, 1, 0, data('readyName', '5324-ready')]); nz('child ready'); p.storeEax(ready);
        call('SetEvent', [m(ready)]); check(1, 'child ready signal');
      }
      note('child:ready'); p.label('hold'); call('Sleep', [10]); p.jmp('hold');
    } else {
      let h = 0xffffffff;
      if (mode !== 'pseudo') { open(m(pid), a, 1); h = m(a); }
      if (mode === 'duplicate') { duplicate(h, dup); close(h); h = m(dup); }
      call('TerminateProcess', [h, code]); note('FAIL:self returned'); call('ExitProcess', [254]);
    }
  } else {
    // Independent baseline: NULL must fail and the next public import must run.
    term(0, 0, 6); note('caller:after-null');
    if (!invalidOnly) {
      for (const h of [0x12345678, 0xfffffffe, 0x00e40000, 0x00e6fffe, 0x00e50001]) term(h, 0, 6);
      call('GetCurrentThread'); p.storeEax(q); term(m(q), 0, 6);
      call('CreateEventA', [0, 1, 0, 0]); nz('wrong type event'); p.storeEax(q); term(m(q), 0, 6); close(m(q)); term(m(q), 0, 6);
      open(m(pid), a, 0x100400); term(m(a), 0, 5); close(m(a)); term(m(a), 0, 6);
      note('caller:invalid-and-self-rights');
      if (pipe) {
        const sa = Buffer.alloc(12); sa.writeUInt32LE(12); sa.writeUInt32LE(1, 8);
        call('CreatePipe', [rd, wr, data('sa', sa), 0]); check(1, 'pipe');
        p.movEax(0x100); p.storeEax(si + 44); p.loadEax(wr); p.storeEax(si + 60); p.storeEax(si + 64);
      } else { call('CreateEventA', [0, 1, 0, data('readyName', '5324-ready')]); nz('ready event'); p.storeEax(ready); }
      p.movEax(68); p.storeEax(si);
      call('CreateProcessA', [0, data('cmd', 'C:\\CHILD.EXE'), 0, 0, pipe ? 1 : 0, 0, 0, 0, si, pi]); check(1, 'CreateProcess');
      if (mode === 'target') {
        if (pipe) { close(m(wr)); io('ReadFile', m(rd)); p.loadEax(out); check(0x53245324, 'child readiness token'); close(m(rd)); }
        else wait(m(ready), 0, 10000);
        query(m(pi), 259); wait(m(pi), 258); term(m(pi + 4), 0, 6);
        open(m(pi + 8), q, 0x100400); term(m(q), 0, 5); query(m(q), 259); wait(m(q), 258); close(m(q));
        open(m(pi + 8), q, 0x100000); term(m(q), 0, 5); wait(m(q), 258); close(m(q));
        open(m(pi + 8), q, 1); call('GetExitCodeProcess', [m(q), out]); check(0, 'terminate-only query denied'); error(5);
        wait(m(q), 0xffffffff); error(5); close(m(q));
        open(m(pi + 8), a); open(m(pi + 8), b); distinct(a, b);
        duplicate(m(a), dup); distinct(a, dup); close(m(a)); term(m(a), 0, 6);
        duplicate(m(dup), q, 0x400, 0); term(m(q), 0, 5); close(m(q));
        // Alternate E4 and E6 target paths, including original-reference close.
        if (code === 37) { term(m(pi), 1); close(m(pi)); }
        else { close(m(pi)); term(m(pi), 0, 6); term(m(dup), 1); }
        note('caller:after-child-terminate'); wait(m(b), 0, 15000);
        query(m(b), code); query(m(dup), code); wait(m(dup), 0);
        p.loadEax(b); p.storeEax(handles); p.loadEax(dup); p.storeEax(handles + 4);
        call('WaitForMultipleObjects', [2, handles, 1, 0]); check(0, 'completed multiple wait');
        term(m(b), 0, 5); query(m(b), code);
        close(m(dup)); term(m(dup), 0, 6); query(m(b), code);
        open(m(pi + 8), a); query(m(a), code); wait(m(a), 0); close(m(b)); query(m(a), code); close(m(a));
      } else { wait(m(pi), 0, 15000); query(m(pi), code); close(m(pi)); }
      if (!native) {
        wait(m(pi + 4), 0); call('GetExitCodeThread', [m(pi + 4), out]); check(1, 'primary thread query');
        p.loadEax(out); check(code, 'primary thread DWORD');
      }
      close(m(pi + 4)); if (!pipe) close(m(ready));
      query(0xffffffff, 259);
    }
    note('done'); call('ExitProcess', [0]);
  }
  for (const { f, label } of fail) { p.label(f); note('FAIL:' + label); call('ExitProcess', [254]); }
  return p.build('entry');
};
