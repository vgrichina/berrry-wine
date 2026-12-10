#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Guest Win98 memory/display compatibility through authored public x86 calls.
// Same literal oracle as test-gdi-text-extent-shared: OEM_FIXED_FONT, Hi=16x12.
// MS Sans Serif 13px adds an independent variable-advance DC (Wi. A=26x13).
// These are bundled bitmap-font contracts, with no Wine reference or measured
// candidate output used to calculate the expected SIZE.
async function main() {
  const moduleBytes = process.argv[2] ? fs.readFileSync(process.argv[2]) : require('./compile-src').compileSrcWasm();
  console.log('module sha256', crypto.createHash('sha256').update(moduleBytes).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'bitmap', prebuiltModule: new WebAssembly.Module(moduleBytes),
    // In-process system-heap authority, as the sibling shared tests use. The
    // default CLI route is one named-event Worker round trip per guest word,
    // which made this test 150-300+ s on CI (timeout at 300).
    beforeInstantiate: ctx => { ctx.sharedHeapOperation = require('../lib/shared-heap').systemOperation; } });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(require('../lib/process-boot').checkLoadPeEntry(e.load_pe(pe.length)));
  e.set_api_log(0);
  const owned = [], sharedOwned = [], dcs = [], oldFonts = [], fonts = [], entries = new Map(), codeCache = new Map();
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); owned.push(p); return p; };
  const r32 = p => e.guest_read32(p) >>> 0;
  function put(p, b) {
    let i = 0;
    for (; i + 4 <= b.length; i += 4) e.guest_write32(p + i, b.readUInt32LE(i));
    for (; i < b.length; i++) e.guest_write8(p + i, b[i]);
  }
  function read(p, n) {
    const b = Buffer.alloc(n); let i = 0;
    for (; i + 4 <= n; i += 4) b.writeUInt32LE(r32(p + i), i);
    for (; i < n; i++) b[i] = e.guest_read8(p + i);
    return b;
  }
  const cstring = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
  const stackBase = alloc(256), stack = stackBase + 128;
  const sink = e.guest_to_wasm(0) >>> 0;
  let dll = 0, kernel = 0, heap = 0, queries = 0, calls = 0;
  function invoke(entry, args) {
    const key = entry + ':' + args.map(v => v >>> 0).join(',');
    let code = codeCache.get(key);
    if (!code) {
      const bytes = [], imm = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); bytes.push(...b); };
      for (const arg of args.slice().reverse()) { bytes.push(0x68); imm(arg); }
      bytes.push(0xb8); imm(entry); bytes.push(0xff, 0xd0, 0xc3);
      code = alloc(bytes.length); put(code, Buffer.from(bytes)); codeCache.set(key, code);
    }
    const expected = Buffer.from(Array.from({ length: 256 }, (_, i) => (0x19 + i * 31) & 255));
    expected.writeUInt32LE(0, 128);
    args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 128 - args.length * 4 + i * 4));
    expected.writeUInt32LE(code + args.length * 5 + 7, 128 - args.length * 4 - 4);
    put(stackBase, expected);
    const saved = { ebx: 0x31245678, esi: 0x42356789, edi: 0x5346789a, ebp: 0x645789ab };
    for (const [reg, value] of Object.entries(saved)) e['set_' + reg](value);
    const extent = [...entries].some(([name, value]) => /^GetTextExtentPoint/.test(name) && value === entry);
    const balance = e.heap_stat(0) - e.heap_stat(1);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 128 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(), 5, 'only expected DLL unload yield');
        assert(!require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer }).terminal);
      }
    }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'public stdcall cleanup');
    assert.deepEqual(read(stackBase, 256), expected, 'whole stack, arguments and guards');
    for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'all client spans released');
    assert.equal(e.guest_span_overflow_count(), 0);
    if (extent && queries >= 64) assert.equal(e.heap_stat(0) - e.heap_stat(1), balance, 'warmed client private allocation/free balance');
    calls++; return e.get_eax() >>> 0;
  }
  function api(name, ...args) {
    if (!entries.has(name)) {
      const entry = invoke(r32(iat('GetProcAddress')), [/^(Heap|SetLastError|GetLastError)/.test(name) ? kernel : dll, cstring(name)]);
      assert(entry, name); entries.set(name, entry);
    }
    return invoke(entries.get(name), args);
  }
  function shared(n) {
    const p = api('HeapAlloc', heap, 8, n); assert(p); sharedOwned.push(p);
    assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED authority');
    assert.equal(api('HeapSize', heap, 0, p), n);
    assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
  }
  try {
    dll = invoke(r32(iat('LoadLibraryA')), [cstring('gdi32.dll')]); assert(dll);
    kernel = invoke(r32(iat('GetModuleHandleA')), [cstring('kernel32.dll')]); assert(kernel);
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const specs = [
      { stock: 10, chars: 'Hi', height: 12, advance: () => 8 },
      { stock: 17, chars: 'Wi. A', height: 13, advance: c => ({ W: 11, i: 2, '.': 3, ' ': 3, A: 7 })[c] },
    ];
    for (const spec of specs) {
      dcs.push(api('CreateCompatibleDC', 0)); assert(dcs.at(-1));
      fonts.push(api('GetStockObject', spec.stock)); assert(fonts.at(-1));
      oldFonts.push(api('SelectObject', dcs.at(-1), fonts.at(-1))); assert(oldFonts.at(-1));
    }
    const input = { linear: alloc(131), shared: shared(131) };
    const output = { linear: alloc(131), shared: shared(131) };
    const decoys = [alloc(131), shared(131)];
    const watched = [...Object.values(input), ...Object.values(output), ...decoys].map(p => ({ p, n: 131 }));
    const wideFirst = process.argv.includes('--wide-first');
    const names = (wideFirst ? ['W', 'A'] : ['A', 'W']).flatMap(s => ['GetTextExtentPoint32' + s, 'GetTextExtentPoint' + s]);
    const linearOnly = process.argv.includes('--linear-only');
    function query(name, inputKind, outputKind, alignment, options = {}) {
      const { specIndex = 0, count = 2, extra = 0, nullText = false, nullSize = false, invalidDC = false, large = null } = options;
      const spec = specs[specIndex], wide = name.endsWith('W'), valid = count >= 0 && count <= 65536;
      watched.forEach(({ p, n }, j) => put(p, Buffer.from(Array.from({ length: n }, (_, i) => (0x43 + i * 17 + j * 29) & 255))));
      const text = nullText ? 0 : (large ? large.p : input[inputKind]) + 32 + alignment;
      const size = nullSize ? 0 : output[outputKind] + 32 + alignment;
      const length = valid ? Math.max(count, 5) : 5;
      const payload = Buffer.from(Array.from({ length }, (_, i) => spec.chars[i % spec.chars.length]).join(''), wide ? 'utf16le' : 'latin1');
      if (text) put(text, payload); // Deliberately nonterminated at count.
      const before = watched.map(({ p, n }) => read(p, n)), expected = before.map(b => Buffer.from(b));
      const largeBefore = large && read(large.p, large.n);
      const sentinel = Buffer.alloc(16, 0x6a); sentinel.fill(0, 4, 8); sentinel.writeUInt32LE(0x99999999, 0);
      new Uint8Array(memory.buffer, sink, 16).set(sentinel);
      const expectedSink = Buffer.from(sentinel);
      if (nullText || nullSize) expectedSink.writeUInt32LE(0, 0);
      const ok = valid && !invalidDC;
      let width = 0;
      if (ok) {
        for (let i = 0; i < count; i++) width += (nullText ? 8 : spec.advance(spec.chars[i % spec.chars.length])) + extra;
        const literal = Buffer.alloc(8); literal.writeInt32LE(width, 0); literal.writeInt32LE(spec.height, 4);
        if (nullSize) literal.copy(expectedSink);
        else literal.copy(expected[watched.findIndex(o => size >= o.p && size + 8 <= o.p + o.n)], size - output[outputKind]);
      }
      api('SetTextCharacterExtra', dcs[specIndex], extra);
      api('SetLastError', 0x13572468);
      console.log(JSON.stringify({ stage: 'before', queries, name, inputKind, outputKind, alignment, count, specIndex, nullText, nullSize, invalidDC }));
      assert.equal(api(name, invalidDC ? 0 : dcs[specIndex], text, count, size), ok ? 1 : 0, 'BOOL');
      assert.equal(api('GetLastError'), 0x13572468, 'LastError preserved');
      watched.forEach(({ p, n }, j) => assert.deepEqual(read(p, n), expected[j], 'whole input/SIZE/guards/independent allocation ' + j));
      if (large) assert.deepEqual(read(large.p, large.n), largeBefore, 'whole large counted input/guards immutable');
      assert.deepEqual(Buffer.from(new Uint8Array(memory.buffer, sink, 16)), expectedSink, 'existing NULL g2w DWORD clear and success/failure writes');
      for (let i = 0; i < dcs.length; i++) assert.equal(api('GetCurrentObject', dcs[i], 6), fonts[i], 'independent selected font');
      queries++;
      console.log(JSON.stringify({ passed: true, queries, width, height: spec.height }));
    }
    // Both names, encodings, font contracts and alignments pass before the
    // first actual shared SIZE is accessed (same Hi=16x12 maintained oracle).
    for (const name of names) for (let specIndex = 0; specIndex < 2; specIndex++) for (let a = 0; a < 4; a++)
      for (const count of [2, 5]) query(name, 'linear', 'linear', a, { specIndex, count });
    if (!linearOnly) for (const name of names) for (let specIndex = 0; specIndex < 2; specIndex++) for (let a = 0; a < 4; a++)
      query(name, 'linear', 'shared', a, { specIndex });
    const combinations = linearOnly ? [['linear', 'linear']] : [['shared', 'linear'], ['shared', 'shared']];
    for (const [ik, ok] of combinations) for (const name of names) {
      for (let a = 0; a < 4; a++) for (let specIndex = 0; specIndex < 2; specIndex++) query(name, ik, ok, a, { specIndex });
      for (const extra of [-1, 2]) query(name, ik, ok, 3, { specIndex: 1, count: 5, extra });
      for (const count of [0, -1, 65537, -2147483648, 2147483647]) query(name, ik, ok, 1, { count });
      for (const count of [0, 2, -1]) query(name, ik, ok, 2, { count, nullText: true });
      for (const count of [0, 2, -1]) query(name, ik, ok, 2, { count, nullSize: true });
      query(name, ik, ok, 3, { invalidDC: true });
      query(name, ik, ok, 3, { invalidDC: true, nullSize: true });
      query(name, ik, ok, 3, { count: 2, nullText: true, nullSize: true });
      for (const count of [8193, 65536]) {
        const n = count * (name.endsWith('W') ? 2 : 1) + 71;
        const p = ik === 'shared' ? shared(n) : alloc(n); put(p, Buffer.alloc(n, 0xa7));
        query(name, ik, ok, 1, { count, large: { p, n } });
      }
    }
    for (const p of sharedOwned) assert.equal(api('HeapValidate', heap, 0, p), 1);
    console.log(JSON.stringify({ passed: true, queries, calls, linearOnly, allFourNames: true, allAlignments: true, fullGuards: true, literalOracle: 'Hi=16x12; Wi. A=26x13' }));
  } finally {
    const failures = [], close = fn => { try { fn(); } catch (error) { failures.push(error); } };
    for (let i = 0; i < dcs.length; i++) {
      if (oldFonts[i]) close(() => assert.equal(api('SelectObject', dcs[i], oldFonts[i]), fonts[i]));
      close(() => assert.equal(api('DeleteDC', dcs[i]), 1));
    }
    for (const p of sharedOwned.reverse()) close(() => assert.equal(api('HeapFree', heap, 0, p), 1));
    if (heap) close(() => assert.equal(api('HeapDestroy', heap), 1));
    if (dll) close(() => assert.equal(invoke(r32(iat('FreeLibrary')), [dll]), 1));
    for (const p of owned.reverse()) close(() => e.guest_free(p));
    close(() => assert.equal(e.guest_span_cursor_bytes(), 0));
    close(() => assert.equal(e.guest_span_overflow_count(), 0));
    if (failures.length) throw new AggregateError(failures, 'resource cleanup');
    console.log(JSON.stringify({ resourcesClosed: true, queries, calls }));
  }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
