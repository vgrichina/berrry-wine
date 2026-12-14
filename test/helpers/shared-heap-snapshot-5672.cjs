'use strict';
// Independently authored guest using public Win32 imports only.
const { MiniPe } = require('./mini-pe');
module.exports = (waiter, checkpoint = false) => {
  const p = new MiniPe({ imports: { 'KERNEL32.dll': ['HeapCreate','HeapAlloc','HeapFree',
    'HeapSize','HeapValidate','InitializeCriticalSection','MakeCriticalSectionGlobal',
    'EnterCriticalSection','LeaveCriticalSection','DeleteCriticalSection','CreateThread',
    'GetCurrentThreadId','WaitForSingleObject','GetExitCodeThread','CloseHandle','Sleep',
    'OutputDebugStringA','ExitProcess','ExitThread'] } });
  const s = p.data('state', 64), heap=s, block=s+4, hole=s+8, tail=s+12, thread=s+16,
    prefix=s+20, suffix=s+24, entered=s+28, done=s+32, code=s+36;
  const mem = at => ({at});
  const call = (name,args=[]) => { for(const v of [...args].reverse())
    typeof v==='object' ? p.pushMem(v.at) : p.push(v); p.callImport(name); };
  const note = text => call('OutputDebugStringA',[p.data('note'+p.blobs.length,'5644:'+text)]);
  const check = value => { p.cmpEax(value); p.jnz('fail'); };
  const word = (at,value) => { p.loadEax(at); check(value); };
  const alloc = (n,at) => { call('HeapAlloc',[mem(heap),8,n]);p.testEax();p.jz('fail');p.storeEax(at); };
  const read = offset => { p.loadEax(block);p._b(0x8b,0x40,offset); };
  const write = (offset,value) => { p.loadEax(block);p._b(0xc7,0x40,offset);p._d(value); };
  p.label('entry');call('GetCurrentThreadId');check(1);
  call('HeapCreate',[0x04000000,4096,0]);p.testEax();p.jz('fail');p.storeEax(heap);
  alloc(64,block);alloc(24,hole);alloc(32,tail);
  call('HeapFree',[mem(heap),0,mem(hole)]);check(1);
  call('InitializeCriticalSection',[mem(block)]);call('MakeCriticalSectionGlobal',[mem(block)]);
  write(24,0x5644abcd);write(28,0xabcdef12);
  call('EnterCriticalSection',[mem(block)]);call('EnterCriticalSection',[mem(block)]);
  read(8);check(2);read(12);check(1);
  if(waiter) {
    p.push(0);p.push(0);p.push(0);p.pushLabel('worker');p.push(0);p.push(0);
    p.callImport('CreateThread');p.testEax();p.jz('fail');p.storeEax(thread);
  }
  p.incMem(prefix);note('prefix');
  // Distinct loop boundaries: the CLI can fast-forward one long Sleep.
  for(let i=0;i<12;i++)call('Sleep',[1]);
  p.label('resume');
  // First restored public heap query fails cleanly before dereferencing absent bytes.
  call('HeapSize',[mem(heap),0,mem(block)]);check(64);
  call('HeapSize',[mem(heap),0,mem(tail)]);check(32);
  call('HeapValidate',[mem(heap),0,mem(block)]);check(1);
  read(24);check(0x5644abcd);read(28);check(0xabcdef12);
  read(8);check(2);read(12);check(1);read(4);check(waiter?2:1);
  word(prefix,1);word(suffix,0);word(entered,0);
  call('LeaveCriticalSection',[mem(block)]);read(8);check(1);read(12);check(1);
  call('LeaveCriticalSection',[mem(block)]);
  if(waiter) {
    call('WaitForSingleObject',[mem(thread),1000]);check(0);
    call('GetExitCodeThread',[mem(thread),code]);check(1);word(code,0xfedcba98);
    word(entered,1);call('CloseHandle',[mem(thread)]);check(1);
  }
  read(4);check(0xffffffff);read(8);check(0);read(12);check(0);
  call('DeleteCriticalSection',[mem(block)]);
  alloc(24,s+40);p._b(0x3b,0x05);p._d(hole);p.jnz('fail'); // exact free-list reuse
  for(const at of [s+40,tail,block]) {call('HeapFree',[mem(heap),0,mem(at)]);check(1);}
  alloc(64,s+44);p._b(0x3b,0x05);p._d(block);p.jnz('fail');
  call('HeapFree',[mem(heap),0,mem(s+44)]);check(1);
  p.incMem(suffix);p.incMem(done);note('PASS');
  if(checkpoint) { call('Sleep',[1]); call('Sleep',[1]); }
  call('ExitProcess',[37]);
  p.label('worker');call('GetCurrentThreadId');check(2);
  call('EnterCriticalSection',[mem(block)]);p.incMem(entered);
  call('EnterCriticalSection',[mem(block)]);read(8);check(2);read(12);check(2);
  call('LeaveCriticalSection',[mem(block)]);call('LeaveCriticalSection',[mem(block)]);
  call('ExitThread',[0xfedcba98]);
  p.label('fail');note('FAIL');call('ExitProcess',[254]);
  const bytes=p.build('entry');return {bytes,state:s,waiter};
};
