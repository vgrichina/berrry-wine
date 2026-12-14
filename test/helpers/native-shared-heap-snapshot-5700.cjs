'use strict';
const { MiniPe } = require('./mini-pe');

// Authored Win98 emulator guest. No operating-system binary or host input.
module.exports = function fixture(dormant = false) {
  const p = new MiniPe({ imports: { 'KERNEL32.dll': [
    'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapValidate', 'HeapFree',
    'InitializeCriticalSection', 'MakeCriticalSectionGlobal', 'EnterCriticalSection',
    'LeaveCriticalSection', 'DeleteCriticalSection', 'GetCurrentThreadId',
    'CreateThread', 'WaitForSingleObject', 'GetExitCodeThread', 'CloseHandle',
    'Sleep', 'OutputDebugStringA', 'ExitThread', 'ExitProcess',
  ] } });
  const base = p.data('state', 64);
  const f = Object.fromEntries(['heap', 'block', 'hole', 'thread', 'tid', 'ready',
    'entered', 'finished', 'exit', 'reused', 'mainTid', 'workerTid', 'stage'].map((n, i) => [n, base + 4*i]));
  const mem = at => ({ at });
  const call = (name, args = []) => {
    for (const a of [...args].reverse()) typeof a === 'object' ? p.pushMem(a.at) : p.push(a);
    p.callImport(name);
  };
  const equal = n => { p.cmpEax(n); p.jnz('failure'); };
  const word = (at, n) => { p.loadEax(at); equal(n); };
  const note = text => call('OutputDebugStringA', [p.data('note-' + text, '5700:' + text)]);
  const read = offset => { p.loadEax(f.block); p._b(0x8b, 0x40, offset); };
  const write = (offset, value) => { p.loadEax(f.block); p._b(0xc7, 0x40, offset); p._d(value); };
  const alloc = (n, at) => { call('HeapAlloc', [mem(f.heap), 8, n]); p.testEax(); p.jz('failure'); p.storeEax(at); };
  p.label('entry'); call('GetCurrentThreadId'); equal(1); p.storeEax(f.mainTid);
  call('HeapCreate', [0x04000000, 4096, 0]); p.testEax(); p.jz('failure'); p.storeEax(f.heap);
  alloc(64, f.block); alloc(24, f.hole);
  call('HeapFree', [mem(f.heap), 0, mem(f.hole)]); equal(1);
  call('InitializeCriticalSection', [mem(f.block)]);
  call('MakeCriticalSectionGlobal', [mem(f.block)]);
  write(32, 0x57001234); write(36, 0x89abcdef);
  call('EnterCriticalSection', [mem(f.block)]); call('EnterCriticalSection', [mem(f.block)]);
  read(8); equal(2); read(12); equal(1);
  p.push(f.tid); p.push(0); p.push(0); p.pushLabel('waiter'); p.push(0); p.push(0);
  p.callImport('CreateThread'); p.testEax(); p.jz('failure'); p.storeEax(f.thread); word(f.tid, 2);
  note('owner-recursive');
  // Distinct batch boundaries allow an owned native Worker to park on the CS.
  for (let i = 0; i < 24; i++) call('Sleep', [1]);
  word(f.ready, 1); word(f.entered, 0); word(f.workerTid, 2);
  call('HeapSize', [mem(f.heap), 0, mem(f.block)]); equal(64);
  call('HeapValidate', [mem(f.heap), 0, mem(f.block)]); equal(1);
  read(32); equal(0x57001234); read(36); equal(0x89abcdef);
  read(8); equal(2); read(12); equal(1); read(4); equal(2);
  call('LeaveCriticalSection', [mem(f.block)]);
  read(8); equal(1); read(12); equal(1); word(f.entered, 0);
  call('LeaveCriticalSection', [mem(f.block)]);
  call('WaitForSingleObject', [mem(f.thread), 10000]); equal(0);
  call('GetExitCodeThread', [mem(f.thread), f.exit]); equal(1); word(f.exit, 0x57000002);
  word(f.entered, 1); word(f.finished, 1);
  call('CloseHandle', [mem(f.thread)]); equal(1);
  read(4); equal(0xffffffff); read(8); equal(0); read(12); equal(0);
  call('DeleteCriticalSection', [mem(f.block)]);
  alloc(24, f.reused); p._b(0x3b, 0x05); p._d(f.hole); p.jnz('failure');
  call('HeapFree', [mem(f.heap), 0, mem(f.reused)]); equal(1);
  call('HeapFree', [mem(f.heap), 0, mem(f.block)]); equal(1);
  p.incMem(f.stage); note('PASS'); call('ExitProcess', [37]);
  p.label('waiter'); call('GetCurrentThreadId'); equal(2); p.storeEax(f.workerTid);
  if (dormant) for (let i = 0; i < 24; i++) call('Sleep', [1]);
  p.incMem(f.ready); note('waiter-before-enter');
  call('EnterCriticalSection', [mem(f.block)]); p.incMem(f.entered);
  read(12); equal(2); read(8); equal(1);
  call('EnterCriticalSection', [mem(f.block)]); read(8); equal(2);
  write(40, 0x5700cafe);
  call('LeaveCriticalSection', [mem(f.block)]); call('LeaveCriticalSection', [mem(f.block)]);
  p.incMem(f.finished); note('waiter-finished'); call('ExitThread', [0x57000002]);
  p.label('failure'); note('FAIL'); call('ExitProcess', [254]);
  return { bytes: p.build('entry'), fields: f, state: base };
};

if (process.env.NATIVE_HEAP5700_OBSERVE) {
  require('./cli-worker-observer.cjs');
  const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
  const wt = require('node:worker_threads');
  const emit = row => fs.appendFileSync(path.join(process.env.CLI_WORKER_RECEIPTS,
    `heap5700-${process.pid}-${wt.threadId}.jsonl`), JSON.stringify({
      pid: process.pid, observer: wt.threadId, at: process.hrtime.bigint().toString(), ...row,
    }) + '\n');
  // The CLI stages this carrier even for --exe. Supply authored bytes, never
  // open an installed Windows executable. The carrier is not executed here.
  const read = fs.readFileSync;
  fs.readFileSync = function(file, ...args) {
    if (typeof file === 'string' && path.resolve(file) === path.resolve(__dirname, '../binaries/notepad.exe')) {
      emit({ type: 'authored-carrier-substitution' });
      const p = new MiniPe({ imports: { 'KERNEL32.dll': ['ExitProcess'] } });
      p.label('entry'); p.push(0); p.callImport('ExitProcess'); return p.build('entry');
    }
    return read.call(this, file, ...args);
  };
  const load = Module._load, patched = new WeakSet();
  Module._load = function(...args) {
    const exports = load.apply(this, args), proto = exports?.WorkerLink?.prototype;
    if (proto && !patched.has(proto)) {
      patched.add(proto); const ask = proto._ask;
      proto._ask = async function(msg, ...rest) {
        const answer = await ask.call(this, msg, ...rest);
        if (msg.t === 'initGuestThread') {
          const r = await ask.call(this, { t: 'readExports', names:
            ['get_current_thread_id', 'get_process_id', 'writer_cpu_id', 'writer_cpu_row', 'writer_session_base'] });
          const e = r.values, words = new Uint32Array(this.memory.buffer);
          emit({ type: 'actual-native-registration', slot: this.slot,
            endpoint: this.endpointIdentity, worker: this.worker.threadId, exports: e,
            row: Array.from(words.slice(e.writer_cpu_row >>> 2, (e.writer_cpu_row >>> 2) + 8)) });
        }
        return answer;
      };
    }
    return exports;
  };
  let closing = false;
  process.on('beforeExit', () => {
    if (closing) return; closing = true;
    const keep = setInterval(() => {}, 1000);
    require('../../lib/thread-manager').ThreadManager.retireNamedEventInfrastructure().then(() => {
      clearInterval(keep); emit({ type: 'authority-client-barrier-joined' });
    }, error => { clearInterval(keep); console.error(error); process.exitCode = 1; });
  });
}
