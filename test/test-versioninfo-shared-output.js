#!/usr/bin/env node
'use strict';

// Guest Windows version compatibility: actual x86 CALLs to public Kernel32
// exports, using the shipped module and an allocated HEAP_SHARED destination.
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
  const allocations = [], entries = {};
  let heap = 0, shared = 0, calls = 0, kernel;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const str = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
  try {
    const pe = makeFixture();
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)), 'initialize actual x86 PE process'); e.set_api_log(0);
    const stackBase = alloc(4096), stack = stackBase + 2048, pc = alloc(128);
    function call(entry, args) {
      const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
      for (const v of args.slice().reverse()) { body.push(0x68); word(v); }
      // EDX holds the target so EAX can carry an independent void-return seed.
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
      for (let n = 0; n < 32 && e.get_eip(); n++) {
        e.run(64); assert.equal(e.get_yield_reason(), 0, 'synchronous public call');
      }
      assert.equal(e.get_eip(), 0, 'finite x86 return');
      assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall removes exactly all arguments');
      assert.deepEqual(bytes(stackBase, 4096), expected, 'complete caller stack guards');
      for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
      assert.equal(e.guest_span_cursor_bytes(), 0); assert.equal(e.guest_span_overflow_count(), 0);
      calls++; return e.get_eax() >>> 0;
    }
    function api(name, ...args) {
      if (!entries[name]) {
        entries[name] = call(e.guest_read32(iat('GetProcAddress')) >>> 0, [kernel, str(name)]);
        assert(entries[name], name + ' public export');
      }
      return call(entries[name], args);
    }
    try {
      kernel = call(e.guest_read32(iat('GetModuleHandleA')) >>> 0, [str('kernel32.dll')]); assert(kernel);
      heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
      shared = api('HeapAlloc', heap, 8, 352); assert(shared);
      assert(shared >= 0x80000000 && shared < 0x81000000, 'actual allocated HEAP_SHARED address');
      assert.equal(api('HeapSize', heap, 0, shared), 352);
      assert.equal(api('HeapValidate', heap, 0, shared), 1);
      const linear = alloc(352); assert(linear < 0x80000000);
      // Literal configured policy, not host OS information or decoded output.
      // Win98's build 0x4000 is intentional existing emulator configuration.
      const profiles = [
        ['Win98', 0xc0000a04, [4, 10, 16384, 1]],
        ['Win95', 0x83b60004, [4, 0, 950, 1]],
        ['NT4', 0x05650004, [4, 0, 1381, 2]],
        ['Win2000', 0x08930005, [5, 0, 2195, 2]],
        ['XP', 0x0a280105, [5, 1, 2600, 2]],
      ];
      const queries = [], snapshots = new Map();
      for (const p of [linear, shared]) { const b = Buffer.alloc(352, 0x59); put(p, b); snapshots.set(p, b); }
      for (const [profile, raw, fields] of profiles) {
        e.set_winver(raw); // Launch configuration; all observations below are public x86 calls.
        assert.equal(api('GetVersion'), raw, profile + ' raw GetVersion agreement');
        for (const [name, size] of [['GetVersionExA', 148], ['GetVersionExW', 276]]) {
          for (const [domain, p, poison] of [['linear', linear, 0xa7], ['shared', shared, 0x36]]) {
            const label = profile + '/' + name + '/' + domain;
            const expected = Buffer.alloc(352, poison), offset = 32;
            expected.writeUInt32LE(size, offset); put(p, expected);
            // dwOSVersionInfoSize is input and remains intact. Four DWORDs
            // plus two NUL bytes are the existing configured output policy.
            fields.forEach((v, i) => expected.writeUInt32LE(v, offset + 4 + i * 4));
            expected[offset + 20] = 0; expected[offset + 21] = 0;
            api('SetLastError', 0x87654321);
            assert.equal(api(name, p + offset), 1, label + ' canonical TRUE BOOL');
            assert.equal(api('GetLastError'), 0x87654321, label + ' last error preserved');
            assert.deepEqual(bytes(p, 352), expected,
              label + ' complete structure including unused CSD tail and every allocation guard');
            const other = p === shared ? linear : shared;
            // The other allocation is checked after the call too: distinct
            // authority storage must not alias or acquire accidental writes.
            assert.deepEqual(bytes(other, 352), snapshots.get(other), label + ' other allocation');
            snapshots.set(p, Buffer.from(expected));
            queries.push(label);
            console.log(label + ' PASS size=' + size + ' fields=' + fields.join(','));
          }
        }
      }
    } finally {
      try {
        if (shared) { assert.equal(api('HeapFree', heap, 0, shared), 1); shared = 0; }
        if (heap) { assert.equal(api('HeapDestroy', heap), 1); heap = 0; }
      } finally {
        for (const p of allocations.reverse()) e.guest_free(p);
      }
      console.log('cleanup PASS shared allocation, heap and all guest allocations');
    }
    console.log(JSON.stringify({ passed: true, calls, queries: 20, structureBytes: [148, 276], fullGuards: true,
      boolReturn: true, stdcall: true, nonvolatiles: true, resourcesClosed: true,
      moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
  } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
