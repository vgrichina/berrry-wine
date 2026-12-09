#!/usr/bin/env node
'use strict';
// Windows 98 game rendering/API compatibility; any input is emulated guest input.
// Independent contract: non-TrueType FONTSIGNATURE is six zero DWORDs (24 bytes).
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-gettextcharsetinfo
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-fontsignature
// fonts/README.md: OEM_FIXED_FONT is bundled raster Terminal, OEM_CHARSET (255).
// One selected stock font and one paired public compiled-x86 output query.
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
    fonts: 'bitmap', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const allocations = [], sharedAllocations = [], entries = {};
  let dll = 0, heap = 0, dc = 0, font = 0, oldFont = 0, calls = 0, queries = 0, api, call;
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
    const kernel = call(e.guest_read32(iat('GetModuleHandleA')), [str('kernel32.dll')]); assert(kernel);
    dll = call(e.guest_read32(iat('LoadLibraryA')), [str('gdi32.dll')]); assert(dll);
    api = (name, ...args) => {
      if (!entries[name]) {
        entries[name] = call(e.guest_read32(iat('GetProcAddress')),
          [/^Heap/.test(name) ? kernel : dll, str(name)]);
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
    assert(linear < 0x80000000, 'process-linear control'); assert.notEqual(shared, unrelated);
    put(linear, Buffer.alloc(64, 0x91)); put(shared, Buffer.alloc(64, 0xb7));
    const decoy = Buffer.from(Array.from({ length: 73 }, (_, i) => (0xe3 + i * 7) & 255));
    put(unrelated, decoy);
    dc = api('CreateCompatibleDC', 0); assert(dc);
    font = api('GetStockObject', 10); assert(font); // OEM_FIXED_FONT; stock is borrowed.
    oldFont = api('SelectObject', dc, font); assert(oldFont);
    assert.equal(api('GetCurrentObject', dc, 6), font, 'selected font');
    assert.equal(api('GetTextCharset', dc), 255, 'literal OEM_CHARSET control');
    // Literal expected bytes come from the documented raster-font rule, never
    // from queried output, handler constants, or TranslateCharsetInfo.
    const signature = Buffer.from('000000000000000000000000000000000000000000000000', 'hex');
    assert.equal(signature.length, 24);
    const outputs = [];
    for (const [label, p, inactive] of [['linear', linear, shared], ['shared', shared, linear]]) {
      const expected = Buffer.from(Array.from({ length: 64 }, (_, i) => (0x53 + i * 17 + queries * 29) & 255));
      put(p, expected); const inactiveBefore = bytes(inactive, 64);
      signature.copy(expected, 20);
      const returned = api('GetTextCharsetInfo', dc, p + 20, 0); queries++;
      assert.equal(returned, 255, label + ' literal OEM_CHARSET');
      assert.deepEqual(bytes(p, 64), expected, label + ' entire allocation, signature and 40 guard bytes');
      assert.deepEqual(bytes(inactive, 64), inactiveBefore, 'entire inactive output unchanged');
      assert.deepEqual(bytes(unrelated, 73), decoy, 'entire unrelated allocation unchanged');
      assert.equal(api('GetCurrentObject', dc, 6), font, 'query preserves selected font');
      assert.equal(api('GetTextCharset', dc), 255, 'query preserves selected charset');
      outputs.push(bytes(p + 20, 24));
      console.log(JSON.stringify({ label, returned, signature: outputs.at(-1).toString('hex'), all64Bytes: true }));
    }
    assert.deepEqual(outputs[0], outputs[1], 'shared equals independently checked linear signature');
    for (const p of sharedAllocations) assert.equal(api('HeapValidate', heap, 0, p), 1);
    assert.equal(queries, 2);
  } finally {
    try {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
      if (dc && oldFont) clean(() => assert.equal(api('SelectObject', dc, oldFont), font, 'restore original font'));
      if (dc) clean(() => assert.equal(api('DeleteDC', dc), 1));
      // Stock fonts are borrowed; restoring selection ends this fixture's use.
      for (const p of sharedAllocations.reverse()) clean(() => assert.equal(api('HeapFree', heap, 0, p), 1));
      if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
      if (dll) clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')), [dll]), 1));
      for (const p of allocations.reverse()) clean(() => e.guest_free(p));
      assert.deepEqual(errors, [], 'all cleanup operations succeeded');
      assert.equal(e.guest_span_cursor_bytes(), 0, 'final spans closed');
      console.log('cleanup PASS font selection/DC/shared allocations/heap/DLL/guest allocations');
    } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
  }
  console.log(JSON.stringify({ passed: true, calls, queries, fullGuards: true,
    stdcall: true, nonvolatiles: true, resourcesClosed: true,
    moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
