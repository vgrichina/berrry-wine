#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Emulator guest font layout compatibility: public compiled-x86 LOGFONT output.
// One ordinary authored font, never selected into any DC. Full Win32 layouts:
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-logfonta
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-logfontw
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
  const capacity = 124; // 16-byte guards around the largest (92-byte) output.
  const shared = api('HeapAlloc', heap, 8, capacity); assert(shared);
  assert(shared >= 0x80000000 && shared < 0x81000000, 'allocated HEAP_SHARED authority address');
  assert.equal(api('HeapSize', heap, 0, shared), capacity);
  assert.equal(api('HeapValidate', heap, 0, shared), 1);
  const linear = alloc(capacity);
  assert(linear < 0x80000000, 'independent process-linear control');
  const font = api('CreateFontA', -19, 0, 0, 0, 700, 0, 0, 0, 0, 0, 0, 0, 0, string('Arial'));
  assert(font); assert.equal(api('GetObjectType', font), 6, 'OBJ_FONT');
  // Five LONGs, eight BYTEs, then 32 CHARs/WCHARs: 60/92 bytes.
  // Independent authored oracle: height=-19, weight=700, face=Arial;
  // all other requested fields and the entire unused face tail are zero.
  const literals = {};
  for (const [name, size, encoding] of [['GetObjectA', 60, 'latin1'], ['GetObjectW', 92, 'utf16le']]) {
    const literal = Buffer.alloc(size);
    literal.writeInt32LE(-19, 0); literal.writeInt32LE(700, 16);
    Buffer.from('Arial\0', encoding).copy(literal, 28);
    literals[name] = literal;
  }
  const bytes = p => Buffer.from(Array.from({length:capacity}, (_,i) => e.guest_read8(p+i)));
  for (const name of ['GetObjectA', 'GetObjectW']) {
    for (const [label, p] of [['linear control', linear], ['allocated shared destination', shared]]) {
      const literal = literals[name];
      for (let i=0;i<capacity;i++) e.guest_write8(p+i,(i*17+0x53)&255);
      const expected = bytes(p); literal.copy(expected,16);
      assert.equal(api(name, font, literal.length, p+16), literal.length, name+' '+label+' exact byte return');
      assert.deepEqual(bytes(p), expected, name+' '+label+' literal LOGFONT and all guard bytes');
      console.log(name, label, 'PASS');
    }
  }
  assert.equal(api('DeleteObject', font), 1, 'unselected created font deleted');
  assert.equal(api('GetObjectType', font), 0, 'font retired');
  assert.equal(api('HeapFree', heap, 0, shared), 1);
  assert.equal(api('HeapDestroy', heap), 1);
  assert.equal(call(r(iat('FreeLibrary')), [dll]), 1);
  for (const p of allocations.reverse()) e.guest_free(p);
  console.log(JSON.stringify({passed:true,calls,readbacks:4,shared,linear,
    literalHex:Object.fromEntries(Object.entries(literals).map(([name,b])=>[name,b.toString('hex')])),guards:true,stdcall:true,
    nonvolatileRegisters:true,resourcesClosed:true}));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
