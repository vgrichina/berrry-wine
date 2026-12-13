'use strict';
// Authored guest Win32 synchronization only. Markers are public event names.
const { MiniPe } = require('./mini-pe');
module.exports = ({ mode = 'parent', api = 'A', cancel = false, threads = 15 } = {}) => {
  const p = new MiniPe({ imports: { 'KERNEL32.dll': ['CreateEventA', 'CreateMutexA', 'OpenMutexA', 'ReleaseMutex', 'CreateSemaphoreA', 'CreateSemaphoreW', 'OpenSemaphoreA', 'OpenSemaphoreW', 'ReleaseSemaphore', 'CreateProcessA', 'SetEvent', 'ResetEvent', 'WaitForSingleObject', 'WaitForMultipleObjects', 'CloseHandle', 'GetLastError', 'GetCurrentProcess', 'DuplicateHandle', 'CreateThread', 'GetCurrentThreadId', 'InterlockedIncrement', 'VirtualAlloc', 'Sleep', 'ExitProcess', 'ExitThread'] } });
  const failures = [], m = addr => ({ addr }), data = (s, n = 4) => p.data(s, n);
  const call = (n, args = []) => { for (const a of [...args].reverse()) typeof a === 'object' ? p.pushMem(a.addr) : p.push(a); p.callImport(n); };
  const check = (v, s) => { p.cmpEax(v); const f = 'f' + failures.length; failures.push([f, s]); p.jnz(f); };
  const ok = s => { p.testEax(); const f = 'f' + failures.length; failures.push([f, s]); p.jz(f); };
  const name = (s, a = api) => data('n' + p.blobs.length, a === 'W' ? Buffer.from(s + '\0', 'utf16le') : s);
  const note = s => { call('CreateEventA', [0, 1, 1, data('marker' + p.blobs.length, '5332:' + s)]); p.pushEax(); p.callImport('CloseHandle'); };
  const sem = (h, s, initial = 0, max = 32) => { call('CreateSemaphore' + api, [0, initial, max, s ? name(s) : 0]); ok('create:' + s); p.storeEax(h); };
  const open = (h, s, a = api) => { call('OpenSemaphore' + a, [0x100002, 0, name(s, a)]); ok('open:' + s); p.storeEax(h); };
  const event = (h, s) => { call('CreateEventA', [0, 1, 0, data('event' + p.blobs.length, s)]); ok('event:' + s); p.storeEax(h); };
  const wait = (h, v = 0, t = 0, s = 'wait') => { call('WaitForSingleObject', [m(h), t]); check(v, s); };
  const set = h => { call('SetEvent', [m(h)]); check(1, 'set'); };
  const reset = h => { call('ResetEvent', [m(h)]); check(1, 'reset'); };
  const close = h => { call('CloseHandle', [m(h)]); check(1, 'close'); };
  const S = data('S'), H = data('H'), D = data('D'), R = data('R'), G = data('G'), ACK = data('ACK'), prev = data('prev'), privateS = data('private'), boot = data('boot'), start = data('start'), count = data('count'), wins = data('wins'), th = data('threads', 60), tidout = data('tidout'), si = data('si', 68), pi = data('pi', 16), self = data('self'), pair = data('pair', 12), mutex = data('mutex'), mapped = data('mapped');
  const release = (h, n, previous, result = 1) => { call('ReleaseSemaphore', [m(h), n, prev]); check(result, 'release:' + n); if (result) { p.loadEax(prev); check(previous, 'previous:' + previous); } };
  p.label('entry');
  if (mode.startsWith('isolation')) {
    if (mode === 'isolation-seed') { sem(S, '5332-isolated', 2); note('isolation:seed-ready'); }
    else { call('OpenSemaphore' + api, [0x100002, 0, name('5332-isolated')]); check(0, 'unrelated-root-open'); call('GetLastError'); check(2, 'unrelated-root-missing'); sem(S, '5332-isolated', 1); wait(S); wait(S, 258); close(S); note('done'); }
  } else {
    event(R, '5332-ready'); event(G, '5332-go'); event(ACK, '5332-ack'); event(boot, '5332-boot'); event(start, '5332-start');
    sem(privateS, '', 1); wait(privateS); wait(privateS, 258);
    if (mode === 'child') close(privateS);
    call('GetCurrentThreadId'); check(1, 'main-TID'); note(mode + ':TID:1');
    if (mode === 'parent') {
      sem(S, '5332-count'); note('parent:count-zero');
      call('CreateProcessA', [0, data('cmd', 'C:\\CHILD.EXE'), 0, 0, 0, 0, 0, 0, si, pi]); check(1, 'spawn');
      wait(R, 0, 10000, 'child-ready'); reset(R); close(privateS);
      release(S, 2, 0); note('parent:released-two'); set(G);
      wait(ACK, 0, 10000, 'child-consumed'); reset(ACK);
      wait(S, 258, 0, 'child-consumed-parent-count'); release(S, 1, 0); wait(S); wait(S, 258);
      // Independent handles, including both SAME_ACCESS duplicate forms.
      open(H, '5332-count', api === 'A' ? 'W' : 'A');
      call('GetCurrentProcess'); p.storeEax(self);
      call('DuplicateHandle', [m(self), m(H), m(self), D, 0, 0, 3]); check(1, 'duplicate-close-source');
      call('CloseHandle', [m(H)]); check(0, 'source-closed');
      call('DuplicateHandle', [m(self), m(D), m(self), H, 0, 0, 2]); check(1, 'duplicate'); close(H);
      call('DuplicateHandle', [m(self), m(H), m(self), H, 0, 0, 2]); check(0, 'duplicate-closed');
      close(S); release(D, 2, 0);
      release(D, 0, 0, 0); release(D, -1, 0, 0); release(D, 31, 0, 0); release(D, 0x7fffffff, 0, 0);
      release(D, 1, 2); wait(D); wait(D); wait(D); wait(D, 258); wait(D, 258, 25, 'finite-empty');
      // Public previous-count output into an ordinary allocated caller page.
      call('VirtualAlloc', [0, 4096, 0x3000, 4]); ok('caller-page'); p.storeEax(mapped);
      call('ReleaseSemaphore', [m(D), 1, m(mapped)]); check(1, 'caller-page-release');
      p.loadEax(mapped); p._b(0x8b, 0x00); check(0, 'caller-page-previous'); wait(D);
      call('CreateMutexA', [0, 0, data('mutexName', '5332-mixed-mutex')]); ok('mixed-mutex'); p.storeEax(mutex);
      p.loadEax(D); p.storeEax(pair); p.loadEax(R); p.storeEax(pair + 4); p.loadEax(mutex); p.storeEax(pair + 8);
      release(D, 1, 0); call('WaitForMultipleObjects', [3, pair, 1, 0]); check(258, 'failed-all-preserves-count');
      wait(D); wait(D, 258); set(R);
      call('WaitForMultipleObjects', [3, pair, 1, 0]); check(258, 'empty-all-preserves-event-mutex');
      release(D, 2, 0); call('WaitForMultipleObjects', [3, pair, 1, 0]); check(0, 'mixed-all');
      call('ReleaseMutex', [m(mutex)]); check(1, 'mixed-mutex-release');
      call('WaitForMultipleObjects', [2, pair, 0, 0]); check(0, 'any-consumes-one');
      call('WaitForMultipleObjects', [2, pair, 0, 0]); check(1, 'any-next-event'); reset(R); close(mutex);
      // Child parks on the same semaphore. Observers never release it.
      set(G); wait(R, 0, 10000, 'child-before-blocked-wait'); reset(R); call('Sleep', [100]);
      if (cancel) { note('cancel:parent-empty'); p.label('cancel-idle'); call('Sleep', [30000]); p.jmp('cancel-idle'); }
      release(D, 1, 0); wait(ACK, 0, 10000, 'blocked-child-consumed'); reset(ACK); wait(D, 258);
      for (let i = 0; i < threads; i++) { p.push(tidout); p.push(0); p.push(0); p.pushLabel('thread'); p.push(0); p.push(0); p.callImport('CreateThread'); ok('thread-create'); p.storeEax(th + i * 4); }
      if (threads) { wait(boot, 0, 10000); set(start); call('WaitForMultipleObjects', [threads, th, 1, 15000]); check(0, 'join-threads'); p.loadEax(wins); check(threads, 'thread-wins'); for (let i = 0; i < threads; i++) close(th + i * 4); }
      // Thread release is unowned; exited threads do not abandon semaphore units.
      for (let i = 0; i < threads; i++) wait(D); wait(D, 258);
      close(D); set(G); wait(ACK, 0, 10000, 'child-retains'); reset(ACK); open(S, '5332-count');
      release(S, 1, 0); set(G); wait(pi, 0, 10000); wait(S); wait(S, 258); close(S);
      call('Sleep', [250]); call('OpenSemaphore' + api, [0x100002, 0, name('5332-count')]); check(0, 'last-reference-missing'); call('GetLastError'); check(2, 'last-reference-error');
      call('OpenSemaphore' + api, [0x100002, 0, name('5332-child-only')]); check(0, 'retirement-closes-child-only');
      sem(S, '5332-count', 1, 2); call('GetLastError'); check(0, 'recreated'); wait(S); wait(S, 258); close(S);
      wait(S, 0xffffffff, 0, 'closed-wait'); call('ReleaseSemaphore', [m(S), 1, prev]); check(0, 'closed-release');
      for (const h of [R, G, ACK, boot, start, pi, pi + 4]) close(h);
      note('done');
    } else {
      sem(S, '5332-count'); open(D, '5332-count', 'A'); note('child:created-and-opened'); set(R);
      wait(G, 0, 10000); reset(G); note('child:probe-parent-release');
      wait(D, 0, 250, 'parent-release-visible'); wait(S); wait(D, 258); note('child:consumed-two'); set(ACK);
      sem(H, '5332-count', -7, -3); call('GetLastError'); check(183, 'existing-counts-ignored'); close(H);
      for (const [initial, max] of [[-1, 4], [5, 4], [0, 0], [0, -1]]) { call('CreateSemaphore' + api, [0, initial, max, name('5332-invalid')]); check(0, 'new-invalid-counts'); call('GetLastError'); check(87, 'new-invalid-error'); }
      call('CreateEventA', [0, 1, 0, data('collisionSem', '5332-count')]); check(0, 'semaphore-event-collision'); call('GetLastError'); check(6, 'collision-error');
      call('CreateMutexA', [0, 0, data('collisionMutex', '5332-count')]); check(0, 'semaphore-mutex-collision');
      event(H, '5332-event'); call('CreateSemaphore' + api, [0, 1, 2, name('5332-event')]); check(0, 'event-semaphore-collision'); call('OpenSemaphore' + api, [0x100002, 0, name('5332-event')]); check(0, 'event-open-collision'); close(H);
      call('CreateMutexA', [0, 0, data('otherMutex', '5332-mutex')]); ok('mutex'); p.storeEax(H); call('CreateSemaphore' + api, [0, 1, 2, name('5332-mutex')]); check(0, 'mutex-semaphore-collision'); close(H);
      wait(G, 0, 10000); reset(G); note('before-wait:child'); set(R); wait(D, 0, cancel ? 15000 : 10000, 'child-blocked-acquire'); note('child:blocked-consumed'); set(ACK);
      wait(G, 0, 15000); reset(G); close(D); sem(H, '5332-child-only', 1); note('child:retains-reference'); set(ACK);
      wait(G, 0, 10000); close(S); note('child:normal-exit'); call('ExitProcess', [37]);
    }
    p.label('idle'); call('Sleep', [10]); p.jmp('idle');
    p.label('thread'); call('GetCurrentThreadId');
    for (let id = 2; id <= 16; id++) { p.cmpEax(id); p.jz('tid' + id); } note('FAIL:thread-TID'); call('ExitThread', [254]);
    for (let id = 2; id <= 16; id++) { p.label('tid' + id); note('TID:' + id); p.jmp('thread-body'); }
    p.label('thread-body'); call('InterlockedIncrement', [count]); p.cmpEax(threads); p.jnz('not-last'); set(boot); p.label('not-last'); wait(start, 0, 10000);
    // Any actual guest thread may release without acquiring first.
    call('ReleaseSemaphore', [m(D), 1, 0]); check(1, 'thread-unowned-release'); call('InterlockedIncrement', [wins]); call('ExitThread', [0]);
  }
  p.label('iso-idle'); call('Sleep', [10]); p.jmp('iso-idle');
  for (const [f, s] of failures) { p.label(f); note('FAIL:' + s); call('ExitProcess', [254]); }
  return p.build('entry');
};
