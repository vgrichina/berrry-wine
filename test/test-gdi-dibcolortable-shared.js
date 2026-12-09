#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Emulator guest indexed-palette compatibility through public compiled x86 calls.
// A real HEAP_SHARED allocation exercises authority-backed RGBQUAD output.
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
  let heap = 0, shared = 0, dc = 0, bitmap = 0, old = 0;
  let failure;
  const capacity = 44, palette = Buffer.from(
    '332211002342e10067a14500efb42900b731820019d5c600ad793e00d4e2f000', 'hex');
  const literal = Buffer.from('67a14500efb42900b7318200', 'hex');
  const bytes = (p, n) => Buffer.from(Array.from({length:n}, (_,i) => e.guest_read8(p+i)));
  const write = (p, b) => b.forEach((v,i) => e.guest_write8(p+i,v));
  try {
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    shared = api('HeapAlloc', heap, 8, capacity); assert(shared);
    assert(shared >= 0x80000000 && shared < 0x81000000, 'allocated HEAP_SHARED address');
    assert.equal(api('HeapSize', heap, 0, shared), capacity);
    assert.equal(api('HeapValidate', heap, 0, shared), 1);
    const linear = alloc(capacity), bmi = alloc(72), bitsOut = alloc(20);
    assert(linear < 0x80000000, 'independent linear control');
    const info = Buffer.alloc(72);
    info.writeUInt32LE(40,0); info.writeInt32LE(3,4); info.writeInt32LE(-2,8);
    info.writeUInt16LE(1,12); info.writeUInt16LE(8,14);
    info.writeUInt32LE(8,20); info.writeUInt32LE(8,32); palette.copy(info,40);
    write(bmi, info);
    const bitsGuard = Buffer.alloc(20,0xa7); write(bitsOut,bitsGuard);
    dc = api('CreateCompatibleDC',0); assert(dc);
    bitmap = api('CreateDIBSection',dc,bmi,0,bitsOut+8,0,0); assert(bitmap);
    const bits = r(bitsOut+8); assert(bits, 'DIB pixel pointer');
    const expectedBits = Buffer.from(bitsGuard); expectedBits.writeUInt32LE(bits,8);
    assert.deepEqual(bytes(bitsOut,20), expectedBits, 'only ppvBits DWORD written');
    assert.deepEqual(bytes(bmi,72),info,'BITMAPINFO input preserved');
    old = api('SelectObject',dc,bitmap); assert(old && old !== 0xffffffff);
    assert.equal(api('GetCurrentObject',dc,7),bitmap,'one selected DIB');
    for (const [label,p] of [['linear control',linear],['allocated shared destination',shared]]) {
      const initial = Buffer.from(Array.from({length:capacity},(_,i)=>(i*17+0x53)&255));
      write(p,initial); const expected = Buffer.from(initial); literal.copy(expected,16);
      assert.equal(api('GetDIBColorTable',dc,2,3,p+16),3,'UINT entry count '+label);
      assert.deepEqual(bytes(p,capacity),expected,label+' literal BGR0 entries and all 32 guard bytes');
      assert.deepEqual(bytes(bmi,72),info,'authored palette input immutable');
      console.log(label,'PASS',literal.toString('hex'));
    }
  } catch (error) { failure = error; }
  finally {
    const errors = [];
    const clean = fn => { try { fn(); } catch(error) { errors.push(error); } };
    if (old) clean(() => { assert.equal(api('SelectObject',dc,old),bitmap); old=0; });
    if (bitmap) clean(() => { assert.equal(api('DeleteObject',bitmap),1); bitmap=0; });
    if (dc) clean(() => { assert.equal(api('DeleteDC',dc),1); dc=0; });
    if (shared) clean(() => { assert.equal(api('HeapFree',heap,0,shared),1); shared=0; });
    if (heap) clean(() => { assert.equal(api('HeapDestroy',heap),1); heap=0; });
    clean(() => assert.equal(call(r(iat('FreeLibrary')),[dll]),1));
    clean(() => assert.equal(e.guest_span_cursor_bytes(),0));
    for (const p of allocations.reverse()) clean(() => e.guest_free(p));
    console.log(JSON.stringify({cleanupPassed:errors.length===0,calls,guestAllocationsFreed:allocations.length}));
    if (errors.length) failure = new AggregateError([...(failure?[failure]:[]),...errors],'fixture/cleanup failure');
  }
  if (failure) throw failure;
  console.log(JSON.stringify({passed:true,calls,readbacks:2,startIndex:2,entries:3,
    width:3,height:2,bpp:8,literalHex:literal.toString('hex'),guards:true,
    stdcall:true,nonvolatileRegisters:true,guestSpansReleased:true,resourcesClosed:true}));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });

