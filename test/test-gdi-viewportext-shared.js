#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Emulator GDI rendering compatibility: public compiled-x86 SIZE output.
// MM_ANISOTROPIC retains the explicitly authored nonzero signed extents.
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const allocations = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const string = s => {
    const b = Buffer.from(s + '\0', 'latin1'), p = alloc(b.length);
    b.forEach((v, i) => e.guest_write8(p + i, v)); return p;
  };
  const stack = alloc(4096) + 2048, entries = {};
  let calls = 0;
  function call(entry, args) {
    const body = [], dword = v => {
      const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b);
    };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
    const code = alloc(body.length);
    body.forEach((v, i) => e.guest_write8(code + i, v));
    const argBase = stack - args.length * 4, lowGuard = argBase - 8;
    w(lowGuard, 0x1234abcd); w(stack, 0); w(stack + 4, 0xabcd1234);
    const saved = { ebx: 0x12345678, esi: 0x23456789, edi: 0x3456789a, ebp: 0x456789ab };
    for (const [reg, value] of Object.entries(saved)) e[`set_${reg}`](value);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 64 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(), 5, 'only expected DLL unload yield');
        const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
        assert(outcome && !outcome.terminal, 'public DLL unload completed');
      }
    }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall stack cleanup');
    assert.equal(r(lowGuard), 0x1234abcd); assert.equal(r(stack + 4), 0xabcd1234);
    assert.deepEqual(args.map((_, i) => r(argBase + i * 4)), args.map(v => v >>> 0));
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'every public return releases spans');
    calls++; return e.get_eax() >>> 0;
  }
  let dll=0, kernel=0, heap=0, shared=0, dc=0;
  function api(name, ...args) {
    if (!entries[name]) {
      const module = /^Heap/.test(name) ? kernel : dll;
      entries[name] = call(r(iat('GetProcAddress')), [module, string(name)]);
      if (!entries[name]) console.log(JSON.stringify({missingPublicExport:name,address:entries[name]}));
      assert(entries[name], name);
    }
    return call(entries[name], args);
  }
  try {
    dll = call(r(iat('LoadLibraryA')), [string('gdi32.dll')]); assert(dll);
    kernel = call(r(iat('GetModuleHandleA')), [string('kernel32.dll')]); assert(kernel);
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    shared = api('HeapAlloc', heap, 8, 40); assert(shared);
    assert(shared >= 0x80000000 && shared < 0x81000000, 'allocated HEAP_SHARED authority address');
    assert.equal(api('HeapSize', heap, 0, shared), 40);
    assert.equal(api('HeapValidate', heap, 0, shared), 1);
    const linear = alloc(40); assert(linear < 0x80000000);
    dc = api('CreateCompatibleDC', 0); assert(dc);
    assert.equal(api('SetMapMode', dc, 8), 1, 'MM_TEXT -> MM_ANISOTROPIC');
    assert.equal(api('SetWindowExtEx', dc, 37, -91, 0), 1, 'nontrivial window extents');
    assert.equal(api('SetViewportExtEx', dc, -12345, 67890, 0), 1, 'signed viewport extents');
    assert.equal(api('GetMapMode', dc), 8, 'configured MM_ANISOTROPIC');
    // Independent little-endian LONG literals: cx=-12345, cy=67890.
    // These are neither inferred from a getter nor copied from implementation state.
    const literal = Buffer.from('c7cfffff32090100', 'hex');
    const bytes = p => Buffer.from(Array.from({length:40},(_,i)=>e.guest_read8(p+i)));
    const unrelated = alloc(40);
    for(let i=0;i<40;i++) e.guest_write8(unrelated+i,(0x71+i*29)&255);
    const untouched = bytes(unrelated), results=[];
    for(const [label,p,other] of [['linear',linear,shared],['allocated HEAP_SHARED',shared,linear]]) {
      for(let i=0;i<40;i++) e.guest_write8(p+i,(0x53+i*17)&255);
      const expected=bytes(p), otherBefore=bytes(other); literal.copy(expected,16);
      assert.equal(api('GetViewportExtEx', dc, p+16),1, label+' BOOL');
      const actual=bytes(p);
      assert.deepEqual(actual,expected,label+' SIZE and all 32 guard bytes');
      assert.deepEqual(bytes(other),otherBefore,'other output allocation unchanged');
      assert.deepEqual(bytes(unrelated),untouched,'unrelated allocation unchanged');
      results.push(actual.subarray(16,24));
      console.log(JSON.stringify({label,cx:actual.readInt32LE(16),cy:actual.readInt32LE(20),
        literalHex:literal.toString('hex'),fullGuards:true}));
    }
    assert.deepEqual(results[0],results[1],'linear/shared agreement');
    assert.equal(api('HeapValidate',heap,0,shared),1,'shared allocation remains valid');
    assert.equal(api('GetMapMode',dc),8,'query preserves configured map mode');
    assert.equal(e.guest_span_overflow_count(),0,'no span overflow');
    console.log(JSON.stringify({passed:true,calls,readbacks:2,cx:-12345,cy:67890,
      literalHex:'c7cfffff32090100',guards:true,stdcall:true,nonvolatileRegisters:true}));

  } finally {
    // Best-effort closure also on assertion failures; a failed closure fails the test.
    const failures=[];
    const close=fn=>{try {fn();} catch(error) {failures.push(error);}};
    if(dc) close(()=>assert.equal(api('DeleteDC',dc),1));
    if(shared) close(()=>assert.equal(api('HeapFree',heap,0,shared),1));
    if(heap) close(()=>assert.equal(api('HeapDestroy',heap),1));
    if(dll) close(()=>assert.equal(call(r(iat('FreeLibrary')),[dll]),1));
    for(const p of allocations.reverse()) close(()=>e.guest_free(p));
    assert.equal(e.guest_span_cursor_bytes(),0,'final guest span closure');
    if(failures.length) throw new AggregateError(failures,'resource cleanup failed');
    console.log(JSON.stringify({cleanupPassed:true,calls,dcClosed:true,sharedHeapClosed:true,dllClosed:true,guestAllocationsFreed:allocations.length,guestSpans:e.guest_span_cursor_bytes()}));
  }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
