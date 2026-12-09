#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');
const crypto = require('node:crypto');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Public x86 GetBitmapBits into independently allocated linear and HEAP_SHARED outputs.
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
  const string = (s, wide = false) => {
    const b = Buffer.from(s + '\0', wide ? 'utf16le' : 'latin1'), p = alloc(b.length);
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
    assert.equal(e.get_eip(), 0); assert.equal(e.get_esp() >>> 0, stack + 4);
    assert.equal(r(lowGuard), 0x1234abcd); assert.equal(r(stack + 4), 0xabcd1234);
    assert.deepEqual(args.map((_, i) => r(argBase + i * 4)), args.map(v => v >>> 0));
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value);
    calls++; return e.get_eax() >>> 0;
  }
  const dll = call(r(iat('LoadLibraryA')), [string('gdi32.dll')]); assert(dll);
  const kernel = call(r(iat('GetModuleHandleA')), [string('kernel32.dll')]); assert(kernel);
  function api(name, ...args) {
    if (!entries[name]) {
      const module = /^(Heap)/.test(name) ? kernel : dll;
      entries[name] = call(r(iat('GetProcAddress')), [module, string(name)]); assert(entries[name], name);
    }
    const value = call(entries[name], args);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'every public return releases spans');
    return value;
  }
  const heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
  const shared = api('HeapAlloc', heap, 8, 56); assert(shared);
  assert(shared >= 0x80000000 && shared < 0x81000000, 'allocated shared authority address');
  assert.equal(api('HeapSize', heap, 0, shared), 56);
  assert.equal(api('HeapValidate', heap, 0, shared), 1);
  const linear = alloc(56), initial = alloc(24);
  assert(linear < 0x80000000, 'independent process-linear control');
  const literal = Buffer.from('332211006655440099887700ccbbaa0013579b002468ac00', 'hex');
  literal.forEach((v, i) => e.guest_write8(initial + i, v));
  const dc = api('CreateCompatibleDC', 0); assert(dc);
  const bitmap = api('CreateBitmap', 3, 2, 1, 32, initial); assert(bitmap);
  const old = api('SelectObject', dc, bitmap); assert(old);
  // Deselect before readback, then explicitly delete both GDI resources below.
  assert.equal(api('SelectObject', dc, old), bitmap);
  const bytes = p => Buffer.from(Array.from({length:56}, (_,i) => e.guest_read8(p+i)));
  for (const [label, p] of [['linear control', linear], ['allocated shared destination', shared]]) {
    for (const count of [0, 1, 23, 24, 40]) {
      for (let i=0;i<56;i++) e.guest_write8(p+i, (i*17+0x53)&255);
      const expected = bytes(p), used = Math.min(count, 24);
      literal.copy(expected, 16, 0, used);
      console.log(label, 'requested', count);
      assert.equal(api('GetBitmapBits', bitmap, count, p+16), used, 'exact LONG byte count');
      assert.deepEqual(bytes(p), expected, 'literal bytes and all prefix/suffix/unwritten guards');
      assert.deepEqual(Buffer.from(Array.from({length:24}, (_,i)=>e.guest_read8(initial+i))), literal, 'source immutable');
    }
    console.log(label, 'PASS');
  }
  assert.equal(api('DeleteObject', bitmap), 1);
  assert.equal(api('DeleteDC', dc), 1);
  assert.equal(api('HeapFree', heap, 0, shared), 1);
  assert.equal(api('HeapDestroy', heap), 1);
  assert.equal(call(r(iat('FreeLibrary')), [dll]), 1);
  for (const p of allocations.reverse()) e.guest_free(p);
  console.log(JSON.stringify({passed:true,calls,readbacks:10,width:3,height:2,supportedBytes:24,
    shared,linear,literalHex:literal.toString('hex'),guards:true,stdcall:true,nonvolatileRegisters:true,resourcesClosed:true}));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
