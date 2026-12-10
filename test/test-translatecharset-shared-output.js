#!/usr/bin/env node
'use strict';
// Guest Win98 memory/display API compatibility only; no real-system access.
// Public authored x86 calls and allocated HEAP_SHARED output, without private hooks.
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-translatecharsetinfo
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-charsetinfo
// CHARSETINFO has two UINTs followed by six signature DWORDs (32 bytes).
// ANSI_CHARSET=0 and Windows-1252 are literal known ANSI cases. The zero
// signature and unconditional success for other inputs are measured emulator
// compatibility controls, NOT claims of complete TCI flag/mapping support.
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
  let dll = 0, heap = 0, calls = 0, queries = 0, api, call;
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
          [/^(Heap|GetLastError|SetLastError)/.test(name) ? kernel : dll, str(name)]);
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
    const total = 128, linear = alloc(total), shared = sharedAlloc(total);
    const unrelated = sharedAlloc(73), source = sharedAlloc(16), linearSource = alloc(16);
    assert(linear < 0x80000000 && linearSource < 0x80000000, 'process-linear controls');
    const decoy = Buffer.from(Array.from({ length: 73 }, (_, i) => (0xe3 + i * 7) & 255));
    const input = Buffer.from('0100000000000000e4040000a5b6c7d8', 'hex');
    put(unrelated, decoy); put(source, input); put(linearSource, input);
    put(linear, Buffer.alloc(total, 0x91)); put(shared, Buffer.alloc(total, 0xb7));
    // Entire 32-byte oracle is authored literally, not copied from an output or
    // generated from handler constants. Signature zeros preserve baseline only.
    const expectedInfo = Buffer.from(
      '00000000e4040000000000000000000000000000000000000000000000000000', 'hex');
    assert.equal(expectedInfo.length, 32);
    const seed = 0x1234abcd;
    const cases = [
      ['ANSI charset value (not pointer)', 0, 1],
      ['ANSI codepage value (not pointer)', 1252, 2],
      ['compat other charset', 255, 1],
      ['compat other codepage', 932, 2],
      ['compat fontsignature linear pointer', linearSource, 3],
      ['compat fontsignature shared pointer', source, 3],
      ['compat zero flags', 0xdeadbeef, 0],
      ['compat unsupported flags', 0xdeadbeef, 0xffffffff],
      ['compat fontsignature NULL source', 0, 3],
    ];
    const targets = [['linear', linear, shared]];
    if (!process.env.CHARSET_LINEAR_ONLY) targets.push(['shared', shared, linear]);
    function query(label, src, flags, p, inactive, alignment) {
      const expected = Buffer.from(Array.from({ length: total },
        (_, i) => (0x53 + i * 17 + queries * 29) & 255));
      if (p) put(p, expected);
      const beforeLinear = bytes(linear, total), beforeShared = bytes(shared, total);
      const inactiveBefore = inactive && bytes(inactive, total);
      const nullBefore = Buffer.from(new Uint8Array(memory.buffer, 0xf0, 32));
      api('SetLastError', seed);
      console.log(JSON.stringify({ attempting: label, src, flags, alignment, queries }));
      const returned = api('TranslateCharsetInfo', src, p ? p + 40 + alignment : 0, flags);
      assert.equal(returned, 1, label + ' baseline BOOL');
      assert.equal(api('GetLastError'), seed, label + ' preserves LastError');
      if (p) {
        expectedInfo.copy(expected, 40 + alignment);
        assert.deepEqual(bytes(p, total), expected, label + ' all 128 output/guard bytes');
        assert.deepEqual(bytes(inactive, total), inactiveBefore, 'inactive allocation unchanged');
      } else {
        assert.deepEqual(bytes(linear, total), beforeLinear, 'NULL preserves linear allocation');
        assert.deepEqual(bytes(shared, total), beforeShared, 'NULL preserves shared allocation');
      }
      assert.deepEqual(Buffer.from(new Uint8Array(memory.buffer, 0xf0, 32)), nullBefore,
        'NULL sentinel unchanged');
      assert.deepEqual(bytes(unrelated, 73), decoy, 'entire unrelated allocation unchanged');
      assert.deepEqual(bytes(source, 16), input, 'entire shared source immutable');
      assert.deepEqual(bytes(linearSource, 16), input, 'entire linear source immutable');
      queries++;
    }
    for (const [label, p, inactive] of targets) {
      for (const [name, src, flags] of cases) {
        for (let alignment = 0; alignment < 4; alignment++)
          query(label + ' ' + name, src, flags, p, inactive, alignment);
      }
    }
    for (const [name, src, flags] of cases) query('NULL ' + name, src, flags, 0, 0, 0);
    for (const p of sharedAllocations) assert.equal(api('HeapValidate', heap, 0, p), 1);
    assert.equal(queries, process.env.CHARSET_LINEAR_ONLY ? 45 : 81);
  } finally {
    try {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
      for (const p of sharedAllocations.reverse()) clean(() => assert.equal(api('HeapFree', heap, 0, p), 1));
      if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
      if (dll) clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')), [dll]), 1));
      for (const p of allocations.reverse()) clean(() => e.guest_free(p));
      assert.deepEqual(errors, [], 'all cleanup operations succeeded');
      assert.equal(e.guest_span_cursor_bytes(), 0, 'final spans closed');
      console.log('cleanup PASS shared allocations/heap/DLL/guest allocations');
    } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
  }
  console.log(JSON.stringify({ passed: true, calls, queries, fullGuards: true,
    stdcall: true, nonvolatiles: true, resourcesClosed: true,
    moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });

