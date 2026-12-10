#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Guest Win98 memory/display compatibility, through authored public x86 calls.
// Literal advances belong to the pinned bundled FNT assets, not every Windows DC.
// Fixedsys 8x15; MS Sans Serif 13px: W=11, i=2, .=3, space=3, A=7.
// Counted inputs deliberately have no terminator at count; no Wine reference.
const TOTAL = 131, OFFSET = 32;
async function main() {
  const wasm = process.argv[2] ? fs.readFileSync(process.argv[2]) : require('./compile-src').compileSrcWasm();
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'bitmap', prebuiltModule: new WebAssembly.Module(wasm) });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(require('../lib/process-boot').checkLoadPeEntry(e.load_pe(pe.length)));
  e.set_api_log(0);
  const allocations = [], sharedAllocations = [], entries = {}, codes = new Map();
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  function put(p, b) { let i = 0; for (; i + 4 <= b.length; i += 4) w(p + i, b.readUInt32LE(i)); for (; i < b.length; i++) e.guest_write8(p + i, b[i]); }
  function read(p, n) { const b = Buffer.alloc(n); let i = 0; for (; i + 4 <= n; i += 4) b.writeUInt32LE(r(p + i), i); for (; i < n; i++) b[i] = e.guest_read8(p + i); return b; }
  const string = s => { const b = Buffer.from(s + '\0'), p = alloc(b.length); put(p, b); return p; };
  const stackBase = alloc(512), stack = stackBase + 256;
  const sink = e.guest_to_wasm(0) >>> 0;
  let calls = 0, queries = 0, dll = 0, kernel = 0, heap = 0;
  const dcs = [], oldFonts = [], fonts = [];
  function call(entry, args) {
    const key = entry + ':' + args.map(v => v >>> 0).join(',');
    let code = codes.get(key);
    if (!code) {
      const body = [], dword = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
      for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
      body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
      code = alloc(body.length); put(code, Buffer.from(body)); codes.set(key, code);
    }
    const expected = Buffer.from(Array.from({ length: 512 }, (_, i) => (0x37 + i * 19) & 255));
    expected.writeUInt32LE(0, 256);
    args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 256 - args.length * 4 + i * 4));
    expected.writeUInt32LE((code + args.length * 5 + 7) >>> 0, 256 - args.length * 4 - 4);
    put(stackBase, expected);
    const saved = { ebx: 0x12345678, esi: 0x23456789, edi: 0x3456789a, ebp: 0x456789ab };
    for (const [reg, value] of Object.entries(saved)) e[`set_${reg}`](value);
    const extent = entry === entries.GetTextExtentExPointA || entry === entries.GetTextExtentExPointW;
    const allocated = e.heap_stat(0), freed = e.heap_stat(1), balance = allocated - freed;
    const sentinel = Buffer.from(new Uint8Array(memory.buffer, sink, 16));
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 128 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(), 5, 'only DLL unload yield');
        const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
        assert(outcome && !outcome.terminal);
      }
    }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall removes seven arguments');
    assert.deepEqual(read(stackBase, 512), expected, 'whole stack/arguments/call footprint');
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'every public return releases spans');
    assert.equal(e.guest_span_overflow_count(), 0);
    if (extent) {
      assert.deepEqual(Buffer.from(new Uint8Array(memory.buffer, sink, 16)), sentinel, 'extent leaves NULL sentinel untouched');
      if (queries >= 48) assert.equal(e.heap_stat(0) - e.heap_stat(1), balance, 'warmed extent releases private input temporary');
      if (queries >= 48 && ((args[2] >>> 0) > 65536 || args[2] === 0 || !args[6])) {
        assert.equal(e.heap_stat(0), allocated, 'validate count/SIZE before allocating; zero count consumes no input');
        assert.equal(e.heap_stat(1), freed);
      }
    }
    calls++; return e.get_eax() >>> 0;
  }
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [/^(Heap|GetLastError|SetLastError)/.test(name) ? kernel : dll, string(name)]);
      assert(entries[name], name + ' public export');
    }
    return call(entries[name], args);
  }
  function shared(n) {
    const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
    assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED');
    assert.equal(api('HeapSize', heap, 0, p), n); assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
  }
  try {
    for (const [name, hash] of [['Fixedsys.fon', '2b5cf71bfbadbc460f79fb5b2d8bf1650a7e148359fcb6064392b4a28fadd3c4'], ['MSSansSerif.fon', 'e038cf667907c0a75a59e172191c718e1d30e7e006915b55afd3411b72335cc4']])
      assert.equal(crypto.createHash('sha256').update(fs.readFileSync(require('node:path').join(__dirname, '../fonts', name))).digest('hex'), hash);
    dll = call(r(iat('LoadLibraryA')), [string('gdi32.dll')]); assert(dll);
    kernel = call(r(iat('GetModuleHandleA')), [string('kernel32.dll')]); assert(kernel);
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const specs = [
      { stock: 16, height: 15, chars: 'ABC', width: () => 8 },
      { stock: 17, height: 13, chars: 'Wi. A', width: c => ({ W: 11, i: 2, '.': 3, ' ': 3, A: 7 })[c] },
    ];
    for (const spec of specs) {
      const dc = api('CreateCompatibleDC', 0); assert(dc); dcs.push(dc);
      const font = api('GetStockObject', spec.stock); assert(font); fonts.push(font);
      oldFonts.push(api('SelectObject', dc, font)); assert(oldFonts.at(-1));
    }
    const input = { linear: alloc(TOTAL), shared: shared(TOTAL) };
    const outs = Array.from({ length: 3 }, () => ({ linear: alloc(TOTAL), shared: shared(TOTAL) })); // SIZE, dx, fit
    const all = [input.linear, input.shared, ...outs.flatMap(o => [o.linear, o.shared]), shared(TOTAL), alloc(TOTAL)];
    const variants = process.argv.includes('--wide-first') ? ['W', 'A'] : ['A', 'W'];
    function query(label, suffix, kind, alignment, mask, specIndex = 0, count = 3, extra = 0, limit = 17, optional = 3, nullText = false, nullSize = false, dcOverride = null, large = null) {
      all.forEach((p, i) => put(p, Buffer.from(Array.from({ length: TOTAL }, (_, j) => (0x53 + j * 17 + i * 23) & 255))));
      const spec = specs[specIndex], wide = suffix === 'W', validCount = count >= 0 && count <= 65536;
      const n = Math.max(8, validCount ? count : 8), payload = Buffer.alloc(n * (wide ? 2 : 1));
      for (let i = 0; i < n; i++) payload[ i * (wide ? 2 : 1)] = spec.chars.charCodeAt(i % spec.chars.length);
      const sourceBase = large ? large.base : input[kind], text = nullText ? 0 : sourceBase + OFFSET + alignment;
      if (text) put(text, payload);
      const before = all.map(p => read(p, TOTAL)), largeBefore = large && read(large.base, large.size);
      const expected = before.map(b => Buffer.from(b));
      const destinations = outs.map((o, i) => o[mask & (1 << i) ? 'shared' : 'linear'] + OFFSET + alignment);
      const size = nullSize ? 0 : destinations[0], dx = optional & 1 ? (large ? large.dx : destinations[1]) : 0, fit = optional & 2 ? destinations[2] : 0;
      const dc = dcOverride === null ? dcs[specIndex] : dcOverride;
      const ok = validCount && !!size && (count === 0 || !nullText) && dc !== 0;
      let total = 0, fitted = 0;
      const prefixes = Array.from({ length: validCount ? count : 0 }, (_, i) => {
        total += spec.width(spec.chars[i % spec.chars.length]) + extra;
        if (total <= limit) fitted = i + 1; return total;
      });
      const store = (p, values) => {
        if (!p) return;
        const index = all.findIndex(b => p >= b && p + values.length * 4 <= b + TOTAL);
        if (index >= 0) values.forEach((v, i) => expected[index].writeInt32LE(v, p - all[index] + i * 4));
      };
      if (ok) { store(size, [total, spec.height]); store(fit, [fitted]); store(dx, prefixes); }
      api('SetTextCharacterExtra', dcs[specIndex], extra);
      api('SetLastError', 0x12345678);
      console.log(JSON.stringify({ label, suffix, kind, alignment, mask, count, stage: 'before', queries }));
      assert.equal(api('GetTextExtentExPoint' + suffix, dc, text, count, limit, fit, dx, size), ok ? 1 : 0, label + ' BOOL');
      assert.equal(api('GetLastError'), 0x12345678, label + ' LastError');
      all.forEach((p, i) => assert.deepEqual(read(p, TOTAL), expected[i], label + ' whole input/output/guard/independent allocation ' + i));
      if (large) {
        assert.deepEqual(read(large.base, large.size), largeBefore, label + ' full large input guards/immutability');
        const want = Buffer.from(large.dxBefore);
        if (ok && dx) prefixes.forEach((v, i) => want.writeInt32LE(v, OFFSET + 1 + i * 4));
        assert.deepEqual(read(large.dxBase, want.length), want, label + ' full large linear dx guards');
      }
      assert.equal(api('GetCurrentObject', dcs[specIndex], 6), fonts[specIndex]);
      queries++; console.log(JSON.stringify({ label, suffix, kind, passed: true, queries, size: [total, spec.height], fit: fitted }));
    }
    // Both encodings and both font contracts pass literally on linear memory
    // before the first real shared input is consumed.
    for (const suffix of variants) for (let s = 0; s < 2; s++) for (let a = 0; a < 4; a++)
      for (const count of [1, 3, 8]) query('linear literal control', suffix, 'linear', a, 0, s, count);
    const kinds = process.argv.includes('--linear-only') ? ['linear'] : ['shared'];
    for (const kind of kinds) for (const suffix of variants) for (let s = 0; s < 2; s++) for (let a = 0; a < 4; a++)
      for (const mask of [0, 1, 2, 4, 3, 5, 6, 7]) query('independent outputs', suffix, kind, a, mask, s);
    for (const kind of kinds) for (const suffix of variants) {
      for (const extra of [-1, 2]) for (const optional of [0, 1, 2, 3])
        query('spacing/optional outputs', suffix, kind, 3, 7, 1, 5, extra, 13, optional);
      for (const count of [0, -1, 65537, -2147483648, 2147483647])
        query('count validation', suffix, kind, 1, 7, 0, count);
      for (const count of [0, 1, -1]) query('NULL text', suffix, kind, 2, 7, 0, count, 0, 17, 3, true);
      query('NULL SIZE', suffix, kind, 2, 7, 0, 3, 0, 17, 3, false, true);
      query('invalid DC', suffix, kind, 2, 7, 0, 3, 0, 17, 3, false, false, 0);
      // Bounded counts on either side of the span arena and inclusive limit.
      // 4093 shared dx entries plus fit/SIZE exactly fill the existing 16KiB
      // output arena. Larger dx stays affine: its capacity is out of scope.
      for (const count of [4093, 8193, 65536]) {
        const size = count * (suffix === 'W' ? 2 : 1) + 67;
        const base = kind === 'shared' ? shared(size) : alloc(size);
        const dxBase = count === 4093 ? shared(count * 4 + 67) : alloc(count * 4 + 67);
        put(base, Buffer.alloc(size, 0x9b)); put(dxBase, Buffer.alloc(count * 4 + 67, 0xc3));
        query('large counted input', suffix, kind, 1, 5, 0, count, 0, 17, 3, false, false, null,
          { base, size, dxBase, dx: dxBase + OFFSET + 1, dxBefore: read(dxBase, count * 4 + 67) });
      }
    }
    for (const p of sharedAllocations) assert.equal(api('HeapValidate', heap, 0, p), 1);
    console.log(JSON.stringify({ passed: true, queries, calls, linearOnly: process.argv.includes('--linear-only'), literalFonts: 2, allAlignments: true, fullGuards: true, independentOutputs: true }));
  } finally {
    const failures = [], close = fn => { try { fn(); } catch (error) { failures.push(error); } };
    for (let i = 0; i < dcs.length; i++) {
      if (oldFonts[i]) close(() => assert.equal(api('SelectObject', dcs[i], oldFonts[i]), fonts[i]));
      close(() => assert.equal(api('DeleteDC', dcs[i]), 1));
    }
    for (const p of sharedAllocations.reverse()) close(() => assert.equal(api('HeapFree', heap, 0, p), 1));
    if (heap) close(() => assert.equal(api('HeapDestroy', heap), 1));
    if (dll) close(() => assert.equal(call(r(iat('FreeLibrary')), [dll]), 1));
    for (const p of allocations.reverse()) close(() => e.guest_free(p));
    close(() => assert.equal(e.guest_span_cursor_bytes(), 0));
    close(() => assert.equal(e.guest_span_overflow_count(), 0));
    if (failures.length) throw new AggregateError(failures, 'cleanup failed');
    console.log(JSON.stringify({ resourcesClosed: true, queries, calls }));
  }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
