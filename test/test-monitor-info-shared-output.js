#!/usr/bin/env node
'use strict';

// Emulator game display compatibility: public compiled-x86 MONITORINFO output
// into a live HEAP_SHARED allocation, independent of VirtualAlloc mapping tests.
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
    fonts: 'none', width: 800, height: 600, prebuiltModule: new WebAssembly.Module(wasm),
  });
  const allocations = [], entries = {};
  let heap = 0, shared = 0, user = 0, kernel = 0, calls = 0, queries = 0;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const str = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
  try {
    const pe = makeFixture();
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)), 'initialize authored x86 PE process'); e.set_api_log(0);
    const stackBase = alloc(4096), stack = stackBase + 2048, pc = alloc(128);
    function call(entry, args) {
      const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
      for (const v of args.slice().reverse()) { body.push(0x68); word(v); }
      // Real PUSH/CALL/RET instructions enter the public resolver/thunk path.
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
        e.run(64);
        if (e.get_yield_reason()) {
          assert.equal(e.get_yield_reason(), 5, 'only DLL unload may yield');
          const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
          assert(outcome && !outcome.terminal, 'public DLL unload completed');
        }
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
        entries[name] = call(e.guest_read32(iat('GetProcAddress')) >>> 0,
          [/^(GetMonitorInfoA|MonitorFromPoint)$/.test(name) ? user : kernel, str(name)]);
        assert(entries[name], name + ' public export');
      }
      return call(entries[name], args);
    }
    try {
      kernel = call(e.guest_read32(iat('GetModuleHandleA')) >>> 0, [str('kernel32.dll')]); assert(kernel);
      user = call(e.guest_read32(iat('LoadLibraryA')) >>> 0, [str('user32.dll')]); assert(user);
      heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
      shared = api('HeapAlloc', heap, 8, 72); assert(shared);
      assert(shared >= 0x80000000 && shared < 0x81000000, 'actual allocated HEAP_SHARED address');
      assert.equal(api('HeapSize', heap, 0, shared), 72);
      assert.equal(api('HeapValidate', heap, 0, shared), 1);
      const linear = alloc(72); assert(linear < 0x80000000);
      const monitor = api('MonitorFromPoint', 799, 599, 0);
      assert.equal(monitor, 0x10000, 'configured monitor selected through public API');
      assert.equal(api('MonitorFromPoint', 800, 599, 0), 0, 'exclusive configured right edge');
      // Independent complete MONITORINFO DWORD literals: cbSize, monitor RECT,
      // work RECT (28px taskbar), MONITORINFOF_PRIMARY. No result-derived oracle.
      const fields = [40, 0, 0, 800, 600, 0, 0, 800, 572, 1];
      const contract = Buffer.alloc(40);
      fields.forEach((v, i) => contract.writeUInt32LE(v, 4 * i));
      for (const [label, p, poison] of [
        ['linear', linear, 0xa7], ['shared', shared, 0x59],
        ['linear-repeat', linear, 0x36], ['shared-repeat', shared, 0xce],
      ]) {
        const expected = Buffer.alloc(72, poison); expected.writeUInt32LE(40, 16); put(p, expected);
        const other = p === linear ? shared : linear, otherBefore = bytes(other, 72);
        assert.equal(api('GetMonitorInfoA', monitor, p + 16), 1, label + ' BOOL success');
        contract.copy(expected, 16);
        assert.deepEqual(bytes(p, 72), expected, label + ' all40 MONITORINFO bytes and all32 guard bytes');
        assert.deepEqual(bytes(other, 72), otherBefore, 'other allocation unchanged');
        assert.equal(api('HeapValidate', heap, 0, shared), 1, 'live shared allocation remains valid');
        console.log(label + ' PASS ' + contract.toString('hex')); queries++;
      }
      assert.equal(queries, 4);
    } finally {
      try {
        if (shared) { assert.equal(api('HeapFree', heap, 0, shared), 1); shared = 0; }
        if (heap) { assert.equal(api('HeapDestroy', heap), 1); heap = 0; }
      } finally {
        try { if (user) { assert.equal(call(e.guest_read32(iat('FreeLibrary')) >>> 0, [user]), 1); user = 0; } }
        finally { for (const p of allocations.reverse()) e.guest_free(p); }
      }
      console.log('cleanup PASS shared allocation, heap, DLL reference and all guest allocations');
    }
    console.log(JSON.stringify({ passed: true, calls, queries, configuration: [800, 600],
      monitor: [0, 0, 800, 600], work: [0, 0, 800, 572], flags: 1,
      full40Bytes: true, fullGuards: true, stdcall: true, nonvolatiles: true, resourcesClosed: true,
      moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
  } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
