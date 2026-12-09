#!/usr/bin/env node
'use strict';
// Windows 98 guest game rendering/API compatibility; no real user input.
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-describepixelformat
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-pixelformatdescriptor
// Full and short descriptors, including allocation tails. Values are project policy,
// not a claim that Microsoft specifies this device's format/channel depths.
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
  let dc = 0, dll = 0, heap = 0, calls = 0, queries = 0, api, call;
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
    const linear = alloc(112), shared = sharedAlloc(112), unrelated = sharedAlloc(73);
    assert(linear < 0x80000000, 'process-linear control'); assert.notEqual(shared, unrelated);
    const decoy = Buffer.from(Array.from({ length: 73 }, (_, i) => (0xe3 + i * 7) & 255));
    put(unrelated, decoy);
    dc = api('CreateCompatibleDC', 0); assert(dc, 'authored DC');
    assert.equal(api('GetPixelFormat', dc), 0, 'query does not require selecting a format');
    const beforeCount = [bytes(linear, 112), bytes(shared, 112), bytes(unrelated, 73)];
    assert.equal(api('DescribePixelFormat', dc, 1, 40, 0), 1, 'one advertised format');
    assert.deepEqual([bytes(linear, 112), bytes(shared, 112), bytes(unrelated, 73)], beforeCount);
    queries++;
    // Documented field meanings checked separately from exact device values.
    // Literal profile predates this fixture: test-describe-pixel-format-mapping.cjs.
    // In particular its cColorBits=32 is inherited policy, not independently
    // qualified Windows behavior (Microsoft excludes alpha from cColorBits).
    const profile = Buffer.from('28000100250000000020081008080800081880202020201808000000000000000000000000000000', 'hex');
    assert.equal(profile.length, 40);
    function documentedFields(b) {
      assert.equal(b.readUInt16LE(0), 40, 'nSize is bytes copied');
      assert.equal(b.readUInt16LE(2), 1, 'documented descriptor version');
      assert.equal(b[8], 0, 'PFD_TYPE_RGBA');
      const flags = b.readUInt32LE(4);
      assert.equal(flags & 0x25, 0x25, 'advertised doublebuffer/window/OpenGL flags');
      assert.equal(flags & 0x10, 0, 'doublebuffer cannot advertise SUPPORT_GDI');
      assert(b[9] > 0, 'color bitplanes present');
      const masks = [];
      for (const offset of [10, 12, 14, 16]) {
        const bits = b[offset], shift = b[offset + 1];
        assert(bits > 0 && bits <= 8 && shift + bits <= 32, 'advertised component span');
        masks.push((((2 ** bits) - 1) * (2 ** shift)) >>> 0);
      }
      for (let i=0;i<4;i++) for(let j=0;j<i;j++) assert.equal((masks[i] & masks[j]) >>> 0, 0, 'disjoint RGBA bitplanes');
      assert.equal(b[18], b[19] + b[20] + b[21] + b[22], 'accumulator total matches four components');
      assert.equal(b[25], 0, 'no advertised auxiliary buffers');
      assert.equal(b[26], 0, 'PFD_MAIN_PLANE');
      assert.equal(b[27], 0, 'no overlay or underlay planes');
      for (const offset of [28,32,36]) assert.equal(b.readUInt32LE(offset), 0, 'unused layer/visible/damage mask');
    }
    const outputs = [];
    for (const [label, p, inactive] of [['linear', linear, shared], ['shared', shared, linear]]) {
      const expected = Buffer.from(Array.from({ length: 112 }, (_, i) => (0x53 + i * 17 + queries * 29) & 255));
      put(p, expected); const inactiveBefore = bytes(inactive, 112);
      profile.copy(expected, 32);
      assert.equal(api('DescribePixelFormat', dc, 1, 40, p + 32), 1, label + ' maximum format index');
      assert.deepEqual(bytes(p, 112), expected, label + ' entire allocation and 72 guard bytes');
      assert.deepEqual(bytes(inactive, 112), inactiveBefore, 'entire inactive output unchanged');
      assert.deepEqual(bytes(unrelated, 73), decoy, 'entire unrelated allocation unchanged');
      const output = bytes(p + 32, 40); documentedFields(output); outputs.push(output); queries++;
      console.log(JSON.stringify({ label, format: 1, nBytes: 40, output: output.toString('hex'), fullAllocation: 112 }));
    }
    assert.deepEqual(outputs[0], outputs[1], 'shared equals linear full descriptor');
    assert.equal(api('GetPixelFormat', dc), 0, 'description preserves unselected DC');
    for (const p of sharedAllocations) assert.equal(api('HeapValidate', heap, 0, p), 1);
    // Independent literal field groups preserve the supported short-buffer
    // policy; partial fields are zero, not a claimed native Windows oracle.
    const groups = [[0,2],[2,4],[4,8],[8,10],[10,18],[18,19],
      [19,20],[20,21],[21,22],[22,23],[23,25]];
    const sizes = [0,1,2,3,4,5,7,8,9,10,11,17,18,19,20,21,22,23,24,25,39,40,41,0xffffffff];
    for (const [label, p, inactive] of [['linear', linear, shared], ['shared', shared, linear]]) {
      for (const nBytes of sizes) for (const tail of [false, true]) {
        const n = Math.min(nBytes, 40), offset = tail ? 112 - n : 32;
        const expected = Buffer.from(Array.from({ length: 112 }, (_, i) => (0x37 + i * 19 + queries * 13) & 255));
        put(p, expected);
        const inactiveBefore = bytes(inactive, 112);
        const short = Buffer.alloc(n);
        for (const [start, end] of groups) if (n >= end) profile.copy(short, start, start, end);
        short.copy(expected, offset);
        assert.equal(api('DescribePixelFormat', dc, 1, nBytes, p + offset), 1,
          `${label} size ${nBytes} tail ${tail}`);
        assert.deepEqual(bytes(p, 112), expected, 'complete output allocation including all guards');
        assert.deepEqual(bytes(inactive, 112), inactiveBefore, 'complete inactive output');
        assert.deepEqual(bytes(unrelated, 73), decoy, 'complete unrelated allocation');
        queries++;
      }
    }
    assert.equal(queries, 3 + sizes.length * 4);
  } finally {
    try {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
      if (dc) clean(() => { assert.equal(api('DeleteDC', dc), 1); assert.equal(api('DeleteDC', dc), 0, 'second DeleteDC rejects retired DC'); });
      for (const p of sharedAllocations.reverse()) clean(() => assert.equal(api('HeapFree', heap, 0, p), 1));
      if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
      if (dll) clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')), [dll]), 1));
      for (const p of allocations.reverse()) clean(() => e.guest_free(p));
      assert.deepEqual(errors, [], 'all cleanup operations succeeded');
      assert.equal(e.guest_span_cursor_bytes(), 0, 'final spans closed');
      console.log('cleanup PASS DC/shared allocations/heap/DLL/guest allocations');
    } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
  }
  console.log(JSON.stringify({ passed: true, calls, queries, fullGuards: true,
    stdcall: true, nonvolatiles: true, resourcesClosed: true,
    moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
