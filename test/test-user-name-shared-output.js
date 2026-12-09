#!/usr/bin/env node
'use strict';

// Emulator account-name compatibility for games. The authored PE reads only
// the emulator's fixed configured name "user"; no host account data is used.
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
  const allocations = [], sharedAllocations = [], entries = {}, rows = [];
  let heap = 0, advapi = 0, kernel = 0, calls = 0;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const str = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
  try {
    const pe = makeFixture(); new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)), 'fresh authored PE process'); e.set_api_log(0);
    const stackBase = alloc(4096), stack = stackBase + 2048;
    function call(entry, args) {
      const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
      for (const v of args.slice().reverse()) { body.push(0x68); word(v); }
      body.push(0xba); word(entry); body.push(0xff, 0xd2, 0xc3);
      const pc = alloc(body.length); put(pc, body);
      const expected = Buffer.alloc(4096, 0x6d); put(stackBase, expected);
      expected.writeUInt32LE(0, 2048);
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
      assert.equal(e.get_eip(), 0, 'finite public x86 return');
      assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall removes exactly all arguments');
      assert.deepEqual(bytes(stackBase, 4096), expected, 'entire caller stack guards');
      for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
      assert.equal(e.guest_span_cursor_bytes(), 0); assert.equal(e.guest_span_overflow_count(), 0);
      calls++; return e.get_eax() >>> 0;
    }
    function api(name, ...args) {
      if (!entries[name]) {
        entries[name] = call(e.guest_read32(iat('GetProcAddress')) >>> 0,
          [name.startsWith('GetUserName') ? advapi : kernel, str(name)]);
        assert(entries[name], name + ' public export');
      }
      return call(entries[name], args);
    }
    try {
      kernel = call(e.guest_read32(iat('GetModuleHandleA')) >>> 0, [str('kernel32.dll')]); assert(kernel);
      advapi = call(e.guest_read32(iat('LoadLibraryA')) >>> 0, [str('advapi32.dll')]); assert(advapi);
      heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
      const shared = n => {
        const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
        assert(p >= 0x80000000 && p < 0x81000000, 'actual HEAP_SHARED allocation');
        assert.equal(api('HeapSize', heap, 0, p), n);
        assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
      };
      // Separate live allocations for the name and the size DWORD, with 16-byte
      // guards on each side. The output pointers are never aliases.
      const nameBlocks = [alloc(96), shared(96)], sizeBlocks = [alloc(36), shared(36)];
      const decoys = [alloc(80), shared(80)];
      assert(nameBlocks[0] < 0x80000000 && sizeBlocks[0] < 0x80000000, 'linear controls');
      const blocks = [...nameBlocks.map(p => [p, 96]), ...sizeBlocks.map(p => [p, 36]), ...decoys.map(p => [p, 80])];
      assert.equal(new Set(blocks.map(([p]) => p)).size, blocks.length, 'unrelated distinct allocations');
      // Literal independently authored bytes, not read from the production helper.
      const literals = { A: Buffer.from([117, 115, 101, 114, 0]),
        W: Buffer.from([117, 0, 115, 0, 101, 0, 114, 0, 0, 0]) };
      for (const suffix of ['A', 'W']) for (let ni = 0; ni < 2; ni++) for (let si = 0; si < 2; si++) {
        for (const [capacity, nullName, nullSize] of [
          [0, false, false], [4, false, false], [5, false, false], [12, false, false],
          [5, true, false], [5, false, true], [0, true, true],
        ]) {
          const label = `${suffix}/name-${ni ? 'shared' : 'linear'}/size-${si ? 'shared' : 'linear'}/${capacity}/${nullName}/${nullSize}`;
          const expected = blocks.map(([p, n], i) => { const b = Buffer.alloc(n, 0xa1 + i); put(p, b); return b; });
          expected[2 + si].writeUInt32LE(capacity, 16); put(sizeBlocks[si], expected[2 + si]);
          const ok = !nullName && !nullSize && capacity >= 5;
          if (ok) literals[suffix].copy(expected[ni], 16);
          if (!nullSize) Buffer.from([5, 0, 0, 0]).copy(expected[2 + si], 16);
          api('SetLastError', 0x87654321);
          assert.equal(api('GetUserName' + suffix, nullName ? 0 : nameBlocks[ni] + 16,
            nullSize ? 0 : sizeBlocks[si] + 16), Number(ok), label + ' BOOL');
          // Failure codes are the API contract; zero on success pins existing
          // emulator behavior, not an assertion about unspecified Windows LastError.
          const error = api('GetLastError');
          assert.equal(error, nullSize ? 87 : ok ? 0 : 122, label + ' LastError');
          blocks.forEach(([p, n], i) => assert.deepEqual(bytes(p, n), expected[i],
            label + ' complete allocation ' + i + ', guards and unrelated bytes'));
          rows.push({ label, ok, error, count: nullSize ? null : 5 });
        }
      }
      assert.equal(rows.length, 56);
      for (const p of sharedAllocations) assert.equal(api('HeapValidate', heap, 0, p), 1);
    } finally {
      try {
        for (const p of sharedAllocations.reverse()) assert.equal(api('HeapFree', heap, 0, p), 1);
        if (heap) { assert.equal(api('HeapDestroy', heap), 1); heap = 0; }
      } finally {
        try { if (advapi) { assert.equal(call(e.guest_read32(iat('FreeLibrary')) >>> 0, [advapi]), 1); advapi = 0; } }
        finally { for (const p of allocations.reverse()) e.guest_free(p); }
      }
      console.log('cleanup PASS all shared/name/size/decoy allocations, heap, DLL reference and guest allocations');
    }
    console.log(JSON.stringify({ passed: true, calls, queries: rows.length, configuredName: 'user',
      literalA: '7573657200', literalW: '75007300650072000000', countIncludingNUL: 5,
      fullGuards: true, unrelatedAllocations: true, stdcall: true, nonvolatiles: true,
      resourcesClosed: true, moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex'), rows }));
  } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
