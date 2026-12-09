#!/usr/bin/env node
'use strict';
// Windows 98 emulator game compatibility: one authored rectangle RGNDATA output.
// Authored compiled x86 calls public exports; no test-only handler wrappers.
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
  let dll = 0, heap = 0, region = 0, calls = 0, queries = 0, sizeQueries = 0;
  let api, call;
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
      assert.equal(e.get_eip(), 0, 'finite x86 return');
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
    const linear = alloc(96), shared = sharedAlloc(96), unrelated = sharedAlloc(73);
    assert(linear < 0x80000000, 'linear control'); assert.notEqual(shared, unrelated);
    const unrelatedBytes = Buffer.from(Array.from({ length: 73 }, (_, i) => (0xe3 + i * 7) & 255));
    put(unrelated, unrelatedBytes);
    region = api('CreateRectRgn', -17, 29, 103, 211); assert(region);
    assert.equal(api('GetObjectType', region), 8, 'OBJ_REGION alive');
    // Independently authored Win32 layout: DWORD 32, RDH_RECTANGLES=1,
    // one RECT, 16 rectangle bytes, then rcBound and the identical single RECT.
    const literal = Buffer.from('20000000010000000100000010000000efffffff1d00000067000000d3000000efffffff1d00000067000000d3000000', 'hex');
    assert.equal(literal.length, 48);
    for (const [label,p] of [['linear',linear],['shared',shared]])
      put(p, Buffer.from(Array.from({length:96},(_,i)=>(i*19+(label==='linear'?0x35:0x97))&255)));
    const beforeQuery = [bytes(linear,96),bytes(shared,96)];
    // The documented query is lpRgnData == NULL. Do not infer the separate
    // non-NULL/zero-capacity case from the implementation's query shortcut.
    for (const capacity of [0, 48, 64]) {
      assert.equal(api('GetRegionData', region, capacity, 0), 48, 'NULL size query');
      assert.deepEqual(bytes(linear,96),beforeQuery[0]);
      assert.deepEqual(bytes(shared,96),beforeQuery[1]);
      assert.deepEqual(bytes(unrelated,73),unrelatedBytes);
      sizeQueries++;
    }
    const required = 48; // Authored header (32) + one RECT (16), never observed output.
    for (const [label,p,other] of [['linear',linear,shared],['shared',shared,linear]]) {
      for (const capacity of [required, 64]) {
        // Re-poison every output: a second successful call must serialize anew.
        put(p, Buffer.from(Array.from({length:96},(_,i)=>(i*23+capacity+(label==='linear'?0x31:0x91))&255)));
        const expected=bytes(p,96), inactive=bytes(other,96);
        literal.copy(expected,24);
        const returned=api('GetRegionData',region,capacity,p+24);
        assert.equal(returned,48,label+' result byte count');
        assert.deepEqual(bytes(p,96),expected,label+' full allocation: literal header/RECT and 48 guard bytes');
        assert.deepEqual(bytes(other,96),inactive,'inactive allocation');
        assert.deepEqual(bytes(unrelated,73),unrelatedBytes,'entire unrelated allocation');
        assert.equal(api('GetObjectType',region),8,'query preserves live region');
        assert.equal(api('PtInRegion',region,-17,29),1,'authored top-left retained');
        assert.equal(api('PtInRegion',region,103,211),0,'authored excluded bottom-right retained');
        queries++;
        console.log(JSON.stringify({label,capacity,returned,literalHex:literal.toString('hex'),all96Bytes:true}));
      }
    }
    assert.deepEqual(bytes(linear+24,48),bytes(shared+24,48),'independent literal and linear/shared agreement');
    const afterOutput = [bytes(linear,96),bytes(shared,96)];
    assert.equal(api('GetRegionData',region,0,0),48,'NULL query after output');
    assert.deepEqual(bytes(linear,96),afterOutput[0]);
    assert.deepEqual(bytes(shared,96),afterOutput[1]);
    assert.deepEqual(bytes(unrelated,73),unrelatedBytes);
    sizeQueries++;
    for (const p of sharedAllocations) assert.equal(api('HeapValidate', heap, 0, p), 1);
    assert.equal(queries, 4);
    assert.equal(sizeQueries, 4);
  } finally {
    try {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
      if (region) clean(() => {
        assert.equal(api('DeleteObject', region), 1);
        assert.equal(api('GetObjectType', region), 0, 'region retired');
      });
      for (const p of sharedAllocations.reverse()) clean(() => assert.equal(api('HeapFree', heap, 0, p), 1));
      if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
      if (dll) clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')), [dll]), 1));
      for (const p of allocations.reverse()) clean(() => e.guest_free(p));
      assert.deepEqual(errors, [], 'all cleanup operations succeeded');
      assert.equal(e.guest_span_cursor_bytes(), 0, 'final spans closed');
      console.log('cleanup PASS region/shared allocations/heap/DLL/guest allocations');
    } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
  }
  console.log(JSON.stringify({ passed: true, calls, queries, sizeQueries, fullGuards: true,
    stdcall: true, nonvolatiles: true, resourcesClosed: true,
    moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
