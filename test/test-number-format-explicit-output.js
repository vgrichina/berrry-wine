#!/usr/bin/env node
'use strict';
// Windows 98 game/API compatibility in the emulator; no real user input.
// Bounded explicit positive NUMBERFMTA controls; no host number formatting.
// https://learn.microsoft.com/en-us/windows/win32/api/winnls/ns-winnls-numberfmta
// https://learn.microsoft.com/en-us/windows/win32/api/winnls/nf-winnls-getnumberformata
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const { exports: e, memory, hostCtx } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const allocations = [], sharedAllocations = [], entries = {};
  let dll = 0, heap = 0, calls = 0, queries = 0, api, call, savedLastError;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const str = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
  try {
    const pe = makeFixture();
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)), 'authored PE process'); e.set_api_log(0);
    const stackBase = alloc(4096), stack = stackBase + 2048, pc = alloc(128);
    call = (entry, args) => {
      const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
      for (const v of args.slice().reverse()) { body.push(0x68); word(v); }
      body.push(0xba); word(entry); body.push(0xff, 0xd2, 0xc3);
      assert(body.length <= 128); put(pc, body);
      const expected = Buffer.alloc(4096, 0x6d);
      put(stackBase, expected); expected.writeUInt32LE(0, 2048);
      args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 2048 - args.length * 4 + i * 4));
      expected.writeUInt32LE(pc + body.length - 1, 2048 - args.length * 4 - 4);
      e.guest_write32(stack, 0);
      const saved = { ebx: 0x12345678, ebp: 0x456789ab, esi: 0x23456789, edi: 0x3456789a };
      for (const [reg, value] of Object.entries(saved)) e['set_' + reg](value);
      e.set_eax(0x81234567); e.set_esp(stack); e.clear_yield(); e.set_eip(pc);
      for (let n = 0; n < 64 && e.get_eip(); n++) {
        e.run(64);
        if (e.get_yield_reason()) {
          assert.equal(e.get_yield_reason(), 5, 'only DLL unload yield');
          const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
          assert(outcome && !outcome.terminal, 'DLL unload serviced');
        }
      }
      assert.equal(e.get_eip(), 0, 'finite compiled x86 return');
      assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall removes exactly all arguments');
      assert.deepEqual(bytes(stackBase, 4096), expected, 'complete call stack guards');
      for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
      assert.equal(e.guest_span_cursor_bytes(), 0, 'no retained spans');
      assert.equal(e.guest_span_overflow_count(), 0, 'no span overflow');
      calls++; return e.get_eax() >>> 0;
    };
    savedLastError = call(e.guest_read32(iat('GetLastError')), []);
    dll = call(e.guest_read32(iat('LoadLibraryA')), [str('kernel32.dll')]); assert(dll);
    api = (name, ...args) => {
      if (!entries[name]) {
        entries[name] = call(e.guest_read32(iat('GetProcAddress')), [dll, str(name)]);
        assert(entries[name], name + ' public export');
      }
      return call(entries[name], args);
    };
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const sharedAlloc = n => {
      const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
      assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED address');
      assert.equal(api('HeapSize', heap, 0, p), n);
      assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
    };
    const linear = alloc(64), shared = sharedAlloc(64), unrelated = sharedAlloc(73);
    assert(linear < 0x80000000, 'process-linear output');
    assert.equal(new Set([linear, shared, unrelated]).size, 3);
    const decoy = Buffer.from(Array.from({ length: 73 }, (_, i) => (0xe3 + i * 7) & 255));
    put(unrelated, decoy);
    const inputs = [];
    const input = (size, fill, contents) => {
      const expected = Buffer.alloc(size, fill); contents.copy(expected, 16);
      const p = alloc(size); put(p, expected); inputs.push({ p, expected }); return p + 16;
    };
    const cases = [
      { value: '1234.5', fields: [2,1,3], decimal: '.', thousands: ',', text: '1,234.50' },
      { value: '999.995', fields: [2,1,3], decimal: '.', thousands: ',', text: '1,000.00' },
      { value: '000.125', fields: [2,0,0], decimal: ',', thousands: '', text: ',13' },
      { value: '12345678.4', fields: [0,1,32], decimal: '.', thousands: '_', text: '1_23_45_678' },
      { value: '.5', fields: [3,1,0], decimal: '::', thousands: '', text: '0::500' },
    ];
    for (const [index, fixture] of cases.entries()) {
      const value = input(64, 0xa7, Buffer.from(fixture.value+'\0'));
      const decimal = input(48, 0xb9, Buffer.from(fixture.decimal+'\0'));
      const thousands = input(48, 0xc3, Buffer.from(fixture.thousands+'\0'));
      const fields = Buffer.alloc(24);
      [...fixture.fields, decimal, thousands, 1].forEach((v,i)=>fields.writeUInt32LE(v,i*4));
      const format = input(64, 0xd5, fields), literal=Buffer.from(fixture.text+'\0');
      for (const [label,p,inactive] of [['linear',linear,shared],['shared',shared,linear]]) {
        const checks = index===0 ? ['query','short','exact','oversize','null','negative-capacity'] : ['exact'];
        for (const kind of checks) {
          const before=Buffer.from(Array.from({length:64},(_,i)=>(0x53+i*17+queries*29)&255));
          put(p,before); const inactiveBefore=bytes(inactive,64),expected=Buffer.from(before);
          const success=['exact','oversize'].includes(kind);
          if(success)literal.copy(expected,24);
          const capacity=kind==='query'?0:kind==='short'?literal.length-1:kind==='negative-capacity'?0xffffffff:kind==='oversize'?literal.length+4:literal.length;
          api('SetLastError',0x1234);
          const result=api('GetNumberFormatA',0x0409,0,value,format,kind==='null'?0:p+24,capacity);
          assert.equal(result,success||kind==='query'?literal.length:0,label+' '+kind+' count');
          if(!success&&kind!=='query')assert.equal(api('GetLastError'),122,kind+' insufficient buffer');
          assert.deepEqual(bytes(p,64),expected,label+' '+kind+' full allocation/NUL/capacity guards');
          assert.deepEqual(bytes(inactive,64),inactiveBefore,'full inactive buffer');
          assert.deepEqual(bytes(unrelated,73),decoy,'full unrelated shared allocation');
          for(const {p:address,expected:original} of inputs)assert.deepEqual(bytes(address,original.length),original,'full guarded input');
          queries++;
          console.log(JSON.stringify({index,label,kind,result,text:fixture.text,success:true}));
        }
      }
    }
    // Unsupported explicit formats are still rejected without output writes.
    const negative=str('-1234.5'), fmt=inputs[3].p+16;
    const before=bytes(linear,64);
    assert.equal(api('GetNumberFormatA',0x409,0,negative,fmt,linear+24,13),0);
    assert.equal(api('GetLastError'),120);
    assert.deepEqual(bytes(linear,64),before);
    for(const p of sharedAllocations)assert.equal(api('HeapValidate',heap,0,p),1);
    assert.equal(queries,20);

  } finally {
    try {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
      for (const p of sharedAllocations.reverse()) clean(() => assert.equal(api('HeapFree', heap, 0, p), 1));
      if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
      if (dll) clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')), [dll]), 1));
      if (savedLastError !== undefined) clean(() => {
        call(e.guest_read32(iat('SetLastError')), [savedLastError]);
        assert.equal(call(e.guest_read32(iat('GetLastError')), []), savedLastError, 'restore caller last error');
      });
      for (const p of allocations.reverse()) clean(() => e.guest_free(p));
      assert.deepEqual(errors, [], 'all cleanup operations succeeded');
      assert.equal(e.guest_span_cursor_bytes(), 0, 'final spans closed');
      assert.equal(e.guest_span_overflow_count(), 0, 'final span overflow zero');
      console.log('cleanup PASS shared allocations/heap/DLL/guest allocations/last error');
      console.log(JSON.stringify({ cleanup: true, calls, queries,
        stdcall: true, nonvolatiles: true, fullStackBytes: 4096,
        spanCursor: 0, spanOverflow: 0,
        moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
    } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
  }
  console.log(JSON.stringify({ passed: true, calls, queries, fullGuards: true,
    stdcall: true, nonvolatiles: true, resourcesClosed: true,
    moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });

