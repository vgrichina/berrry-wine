'use strict';
// Independently authored public Win32 queries. No private binary inputs.
const { MiniPe } = require('./mini-pe');
module.exports = function fixture({ mode = 'matrix', code = 37, siblings = 15 } = {}) {
  const p = new MiniPe({ imports: { 'KERNEL32.dll': ['GetCurrentProcess', 'GetCurrentProcessId',
    'GetCurrentThread', 'GetCurrentThreadId', 'GetExitCodeProcess', 'GetExitCodeThread',
    'DuplicateHandle', 'OpenProcess', 'CloseHandle', 'CreateThread', 'CreateProcessA',
    'CreateEventA', 'SetEvent', 'WaitForSingleObject', 'WaitForMultipleObjects',
    'Sleep', 'ExitThread', 'ExitProcess', 'SetLastError', 'GetLastError',
    'HeapCreate', 'HeapAlloc', 'HeapFree', 'HeapDestroy'] } });
  const self = p.data('self', 4), main = p.data('main', 4), handles = p.data('handles', 60);
  const gates = p.data('gates', 60), go = p.data('go', 4), tid = p.data('tid', 4);
  const aliases = p.data('aliases', 60);
  const heap = p.data('heap', 4), sbuf = p.data('sbuf', 4), snext = p.data('snext', 4), sdest = p.data('sdest', 4);
  const out = p.data('guarded', Buffer.alloc(12, 0xa5)) + 4, opened = p.data('opened', 4);
  const failures = [];
  const call = (name, args = []) => { for (const a of [...args].reverse()) typeof a === 'object' ? p.pushMem(a.mem) : p.push(a); p.callImport(name); };
  const check = (v, label) => { p.cmpEax(v); const f = 'fail' + failures.length; failures.push({ f, label }); p.jnz(f); };
  const note = text => { call('CreateEventA', [0, 1, 1, p.data('note' + p.blobs.length, '5252:' + text)]); p.pushEax(); p.callImport('CloseHandle'); };
  const mem = ptr => ({ mem: ptr });
  const guards = dest => { for (const ptr of [dest - 4, dest + 4]) { p.loadEax(ptr); check(0xa5a5a5a5, 'canary'); } };
  const query = (name, handle, value, dest = out) => {
    call(name, [handle, dest]); check(1, name + ':BOOL'); p.loadEax(dest); check(value, name + ':DWORD'); guards(dest);
  };
  const rejected = (name, handle, error) => {
    p.movEax(0x87654321); p.storeEax(out); call(name, [handle, out]); check(0, name + ':invalid BOOL');
    call('GetLastError'); check(error, name + ':error'); p.loadEax(out); check(0x87654321, name + ':untouched'); guards(out);
  };
  const duplicate = (handle, dest, access = 0, options = 2) => { call('DuplicateHandle', [mem(self), handle, mem(self), dest, access, 0, options]); check(1, 'DuplicateHandle'); };
  const wait = (h, ms, value) => { call('WaitForSingleObject', [h, ms]); check(value, 'wait'); };
  const selfQueries = dest => {
    query('GetExitCodeProcess', mem(self), 259, dest); query('GetExitCodeProcess', 0xffffffff, 259, dest);
    call('GetCurrentThread'); p.storeEax(dest); query('GetExitCodeThread', mem(dest), 259, dest);
    query('GetExitCodeThread', 0xfffffffe, 259, dest);
  };
  const sharedQuery = (name, handle, value) => {
    for (const cut of [1, 2, 3]) {
      for (let offset = 0; offset < 128; offset += 4) {
        p.loadEax(sbuf); p._b(0xc7, 0x40, offset); p._d(0xa5a5a5a5);
      }
      p.loadEax(sbuf); p._b(0x05); p._d(64 - cut); p.storeEax(sdest);
      call(name, [handle, mem(sdest)]); check(1, name + ':shared BOOL');
      const expected = Buffer.alloc(128, 0xa5); expected.writeUInt32LE(value >>> 0, 64 - cut);
      for (let offset = 0; offset < 128; offset += 4) {
        p.loadEax(sbuf); p._b(0x8b, 0x40, offset); check(expected.readUInt32LE(offset), name + ':shared DWORD/guards');
      }
    }
  };
  p.label('entry'); call('GetCurrentThreadId'); check(1, 'main TID'); note('TID:1');
  call('GetCurrentProcess'); p.storeEax(self);
  if (mode === 'process-pseudo') { query('GetExitCodeProcess', 0xffffffff, 259); p.jmp('done'); }
  if (mode === 'thread-pseudo') { query('GetExitCodeThread', 0xfffffffe, 259); p.jmp('done'); }
  if (mode === 'process-invalid') { rejected('GetExitCodeProcess', 0x12345678, 6); p.jmp('done'); }
  if (mode === 'thread-invalid') { rejected('GetExitCodeThread', 0x12345678, 6); p.jmp('done'); }
  if (mode === 'reuse') {
    for (let i = 0; i < 3; i++) {
      p.push(tid); p.push(0); p.push(0); p.pushLabel('reuse' + i); p.push(0); p.push(0); p.callImport('CreateThread'); p.storeEax(handles + i * 4);
      wait(mem(handles + i * 4), 10000, 0); query('GetExitCodeThread', mem(handles + i * 4), 0xfedcba98);
      call('Sleep', [100]);
    }
    query('GetExitCodeThread', mem(handles), 0xfedcba98);
    call('CloseHandle', [mem(handles)]); check(1, 'close reused-slot old handle'); rejected('GetExitCodeThread', mem(handles), 6);
    p.jmp('done');
    for (let i = 0; i < 3; i++) { p.label('reuse' + i); call('ExitThread', [0xfedcba98]); }
  }
  selfQueries(out);
  duplicate(0xfffffffe, main); query('GetExitCodeThread', mem(main), 259);
  duplicate(0xfffffffe, opened); call('CloseHandle', [mem(opened)]); check(1, 'close thread alias');
  rejected('GetExitCodeThread', mem(opened), 6);
  duplicate(mem(self), opened); query('GetExitCodeProcess', mem(opened), 259);
  call('CloseHandle', [mem(opened)]); check(1, 'close process alias'); rejected('GetExitCodeProcess', mem(opened), 6);
  duplicate(mem(self), opened, 0x100000, 0); rejected('GetExitCodeProcess', mem(opened), 5);
  call('CloseHandle', [mem(opened)]); check(1, 'close restricted alias');
  call('GetCurrentProcessId'); p.storeEax(tid); call('OpenProcess', [0x400, 0, mem(tid)]); p.storeEax(opened);
  query('GetExitCodeProcess', mem(opened), 259);
  rejected('GetExitCodeProcess', 0, 6); rejected('GetExitCodeProcess', 0x12345678, 6);
  rejected('GetExitCodeThread', 0, 6); rejected('GetExitCodeThread', 0x12345678, 6);
  call('HeapCreate', [0x04000000, 4096, 0]); p.storeEax(heap);
  call('HeapAlloc', [mem(heap), 8, 64]); p.storeEax(sbuf);
  call('HeapAlloc', [mem(heap), 8, 64]); p.storeEax(snext);
  p.loadEax(sbuf); p._b(0x05); p._d(64); p._b(0x3b, 0x05); p._d(snext);
  const adjacency = 'fail' + failures.length; failures.push({ f: adjacency, label: 'adjacent public shared allocations' }); p.jnz(adjacency);
  sharedQuery('GetExitCodeProcess', mem(self), 259);
  if (mode === 'parent') {
    const si = p.data('si', 68), pi = p.data('pi', 16), cmd = p.data('cmd', 'C:\\CHILD.EXE');
    const parentReal = p.data('parentReal', 4); duplicate(mem(self), parentReal);
    call('CreateProcessA', [0, cmd, 0, 0, 0, 0, 0, 0, si, pi]); check(1, 'CreateProcess');
    wait(mem(pi), 0, 258); wait(mem(pi + 4), 0, 258);
    query('GetExitCodeProcess', mem(pi), 259); query('GetExitCodeThread', mem(pi + 4), 259);
    wait(mem(pi + 4), 10000, 0); query('GetExitCodeThread', mem(pi + 4), code);
    wait(mem(pi), 10000, 0); query('GetExitCodeProcess', mem(pi), code);
    selfQueries(out); query('GetExitCodeProcess', mem(parentReal), 259); wait(mem(parentReal), 0, 258);
    sharedQuery('GetExitCodeProcess', mem(pi), code); sharedQuery('GetExitCodeThread', mem(pi + 4), code);
    call('CloseHandle', [mem(pi)]); check(1, 'close child process'); rejected('GetExitCodeProcess', mem(pi), 6);
    query('GetExitCodeThread', mem(pi + 4), code); call('CloseHandle', [mem(pi + 4)]); check(1, 'close child primary');
    rejected('GetExitCodeThread', mem(pi + 4), 6); p.jmp('done');
  }
  if (mode === 'child') { note('child:self'); call('Sleep', [200]); call('ExitThread', [code]); }
  else {
    call('CreateEventA', [0, 1, 0, 0]); p.storeEax(go);
    for (let i = 0; i < siblings; i++) {
      call('CreateEventA', [0, 1, 0, 0]); p.storeEax(gates + i * 4);
      p.push(tid); p.push(0); p.push(0); p.pushLabel('thread' + i); p.push(0); p.push(0); p.callImport('CreateThread'); p.storeEax(handles + i * 4);
      p.loadEax(tid); check(i + 2, 'issued TID'); query('GetExitCodeThread', mem(handles + i * 4), 259);
      if (i === 0) {
        call('CloseHandle', [mem(handles)]); check(1, 'close booting thread handle');
        rejected('GetExitCodeThread', mem(handles), 6);
      }
    }
    call('WaitForMultipleObjects', [siblings, gates, 1, 10000]); check(0, 'all initialized');
    call('SetEvent', [mem(go)]); check(1, 'go');
    // Main exits only after all query controls; siblings query their OWN -2
    // while main has a distinct completed DWORD. Global-main substitution fails.
    call('ExitThread', [37]);
    for (let i = 0; i < siblings; i++) {
      const local = p.data('local' + i, Buffer.alloc(12, 0xa5)) + 4;
      p.label('thread' + i); call('GetCurrentThreadId'); check(i + 2, 'actual TID'); note('TID:' + (i + 2));
      duplicate(0xfffffffe, aliases + i * 4);
      call('SetEvent', [mem(gates + i * 4)]); check(1, 'ready'); wait(mem(go), 10000, 0);
      wait(mem(main), 10000, 0); query('GetExitCodeThread', mem(main), 37, local);
      selfQueries(local); note('own-current:' + (i + 2));
      if (i === siblings - 1) {
        for (let j = 0; j < i; j++) {
          wait(mem((j ? handles : aliases) + j * 4), 10000, 0);
          if (j) {
            query('GetExitCodeThread', mem(handles + j * 4), [0, 37, 259, 0xfedcba98][j % 4], local);
            call('CloseHandle', [mem(handles + j * 4)]); check(1, 'close secondary');
          }
          // Use the private local guarded destination for concurrent callers.
          p.movEax(0x87654321); p.storeEax(local); call('GetExitCodeThread', [mem(handles + j * 4), local]); check(0, 'closed thread');
          p.loadEax(local); check(0x87654321, 'closed thread unchanged');
          query('GetExitCodeThread', mem(aliases + j * 4), [0, 37, 259, 0xfedcba98][j % 4], local);
          if (j < 4) sharedQuery('GetExitCodeThread', mem(aliases + j * 4), [0, 37, 259, 0xfedcba98][j]);
          call('CloseHandle', [mem(aliases + j * 4)]); check(1, 'close independent alias');
          call('GetExitCodeThread', [mem(aliases + j * 4), local]); check(0, 'closed alias');
        }
        note('done'); call('ExitThread', [code]);
      } else call('ExitThread', [[0, 37, 259, 0xfedcba98][i % 4]]);
    }
  }
  p.label('done'); note('done'); p.label('idle'); call('Sleep', [10]); p.jmp('idle');
  for (const { f, label } of failures) { p.label(f); note('FAIL:' + label); call('ExitProcess', [254]); }
  return p.build('entry');
};
