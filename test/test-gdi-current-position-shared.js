#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Emulator guest drawing compatibility: public compiled-x86 POINT output.
// One memory DC, ordinary signed MoveToEx, then a viewport-only change.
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
  const dll = call(r(iat('LoadLibraryA')), [string('gdi32.dll')]); assert(dll);
  const kernel = call(r(iat('GetModuleHandleA')), [string('kernel32.dll')]); assert(kernel);
  function api(name, ...args) {
    if (!entries[name]) {
      const module = /^Heap/.test(name) ? kernel : dll;
      entries[name] = call(r(iat('GetProcAddress')), [module, string(name)]); assert(entries[name], name);
    }
    return call(entries[name], args);
  }
  const heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
  const shared = api('HeapAlloc', heap, 8, 48); assert(shared);
  assert(shared >= 0x80000000 && shared < 0x81000000, 'allocated HEAP_SHARED authority address');
  assert.equal(api('HeapSize', heap, 0, shared), 48);
  assert.equal(api('HeapValidate', heap, 0, shared), 1);
  const linear = alloc(48);
  assert(linear < 0x80000000, 'independent process-linear control');
  const dc = api('CreateCompatibleDC', 0); assert(dc);
  assert.equal(api('MoveToEx', dc, -17, 123, 0), 1);
  const literal = Buffer.from('efffffff7b000000', 'hex');
  const bytes = p => Buffer.from(Array.from({length:48}, (_,i) => e.guest_read8(p+i)));
  const observations = [], failures = [];
  for (const phase of ['ordinary MoveToEx', 'viewport changed']) {
    if (phase === 'viewport changed') assert.equal(api('SetViewportOrgEx', dc, 81, -49, 0), 1);
    for (const [label,p] of [['linear',linear],['shared',shared]]) {
      for(let i=0;i<48;i++) e.guest_write8(p+i,(i*17+0x53)&255);
      const other=label==='linear'?shared:linear, otherBefore=bytes(other);
      const expected=bytes(p); literal.copy(expected,16);
      const returned=api('GetCurrentPositionEx',dc,p+16);
      const actual=bytes(p), hex=actual.subarray(16,24).toString('hex');
      const exact=actual.equals(expected);
      observations.push({phase,label,returned,hex,exact});
      console.log(JSON.stringify(observations.at(-1)));
      if(returned!==1 || !exact) failures.push({phase,label,returned,hex,exact});
      assert.deepEqual(bytes(other),otherBefore,'independent output untouched');
    }
  }
  assert.equal(api('DeleteDC', dc), 1);
  assert.equal(api('HeapValidate', heap, 0, shared), 1);
  assert.equal(api('HeapFree', heap, 0, shared), 1);
  assert.equal(api('HeapDestroy', heap), 1);
  assert.equal(call(r(iat('FreeLibrary')), [dll]), 1);
  assert.equal(e.guest_span_cursor_bytes(),0);
  assert.equal(e.guest_span_overflow_count(),0);
  for (const p of allocations.reverse()) e.guest_free(p);
  console.log(JSON.stringify({passed:failures.length===0,calls,readbacks:4,shared,linear,
    literalHex:literal.toString('hex'),guards:true,stdcall:true,
    nonvolatileRegisters:true,resourcesClosed:true,observations,failures}));
  assert.deepEqual(failures,[]);
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
