#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Guest Win98 memory/display API compatibility only, no real-system access.
// Public authored x86 calls; Fixedsys literal glyph rows from the established text oracle.
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-textoutw
const TOTAL = 163, GUARD = 32;
async function main() {
  const wasm = process.argv[2] ? fs.readFileSync(process.argv[2]) : require('./compile-src').compileSrcWasm();
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'bitmap', prebuiltModule: new WebAssembly.Module(wasm) });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(require('../lib/process-boot').checkLoadPeEntry(e.load_pe(pe.length)));
  e.set_api_log(0);
  const allocations = [], handles = [], bitmaps = [], selected = [], fonts = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const put = (p, value) => { const b = Buffer.from(value); let i = 0; for (; i + 4 <= b.length; i += 4) w(p + i, b.readUInt32LE(i)); for (; i < b.length; i++) e.guest_write8(p + i, b[i]); };
  const read = (p, n = TOTAL) => { const b = Buffer.alloc(n); let i = 0; for (; i + 4 <= n; i += 4) b.writeUInt32LE(r(p + i), i); for (; i < n; i++) b[i] = e.guest_read8(p + i); return b; };
  const sinkAddress = e.guest_to_wasm(0) >>> 0;
  const sinkBytes = () => Buffer.from(new Uint8Array(memory.buffer, sinkAddress, 16));
  const string = s => { const b = Buffer.from(s + '\0'), p = alloc(b.length); put(p, b); return p; };
  const stack = alloc(4096) + 2048, entries = {};
  let calls = 0, queries = 0;
  const callCodes = new Map();
  function call(entry, args) {
    const body = [], dword = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
    const key = entry + ':' + args.map(v => v >>> 0).join(',');
    let code = callCodes.get(key);
    if (!code) { code = alloc(body.length); put(code, body); callCodes.set(key, code); }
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
        assert(outcome && !outcome.terminal);
      }
    }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall cleanup');
    assert.equal(r(lowGuard), 0x1234abcd); assert.equal(r(stack + 4), 0xabcd1234);
    assert.deepEqual(args.map((_, i) => r(argBase + i * 4)), args.map(v => v >>> 0), 'arguments immutable');
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'span released on every return');
    assert.equal(e.guest_span_overflow_count(), 0);
    calls++; return e.get_eax() >>> 0;
  }
  const dll = call(r(iat('LoadLibraryA')), [string('gdi32.dll')]); assert(dll);
  const kernel = call(r(iat('GetModuleHandleA')), [string('kernel32.dll')]); assert(kernel);
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [/^(Heap|GetLastError|SetLastError)/.test(name) ? kernel : dll, string(name)]);
      assert(entries[name], name);
    }
    return call(entries[name], args);
  }
  let heap = 0, shared = 0, spare = 0;
  try {
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync('fonts/Fixedsys.fon')).digest('hex'),
      '2b5cf71bfbadbc460f79fb5b2d8bf1650a7e148359fcb6064392b4a28fadd3c4', 'known bitmap fixture identity');
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    shared = api('HeapAlloc', heap, 8, TOTAL); spare = api('HeapAlloc', heap, 8, TOTAL); assert(shared && spare);
    assert(shared >= 0x80000000 && shared < 0x81000000, 'actual allocated HEAP_SHARED UTF16');
    for (const p of [shared, spare]) { assert.equal(api('HeapSize', heap, 0, p), TOTAL); assert.equal(api('HeapValidate', heap, 0, p), 1); }
    const linear = alloc(TOTAL), independent = alloc(TOTAL), bmi = alloc(40), out = alloc(4);
    put(bmi, Buffer.from('2800000040000000e8ffffff01002000000000000000000000000000000000000000000000000000', 'hex'));
    const bits = [];
    for (let i = 0; i < 2; i++) {
      const dc = api('CreateCompatibleDC', 0); assert(dc); handles.push(dc);
      const bitmap = api('CreateDIBSection', dc, bmi, 0, out, 0, 0); assert(bitmap); bitmaps.push(bitmap);
      bits.push(r(out)); selected.push(api('SelectObject', dc, bitmap));
      fonts.push(api('SelectObject', dc, api('GetStockObject', 16)));
      assert.equal(api('SetBkMode', dc, 1), 2); api('SetTextColor', dc, 0);
    }
    const buffers = [linear, shared, spare, independent];
    const rows = {
      65: [0,0,0,24,24,60,102,102,102,126,102,102,0,0,0],
      66: [0,0,0,126,99,99,99,126,99,99,99,126,0,0,0],
      67: [0,0,0,28,54,99,96,96,96,99,54,28,0,0,0],
    };
    function literal(chars, count) {
      const b = Buffer.alloc(64 * 24 * 4); for (let i = 0; i < 64 * 24; i++) b.writeUInt32LE(0xffffff, i * 4);
      for (let i = 0; i < Math.min(count, 8); i++) {
        const glyph = rows[chars[i % chars.length]];
        for (let y = 0; y < 15; y++) for (let x = 0; x < 8; x++)
          if (4 + i * 8 + x < 64 && (glyph[y] & (128 >> x))) b.writeUInt32LE(0, ((y + 4) * 64 + 4 + i * 8 + x) * 4);
      }
      return b;
    }
    function draw(label, base, alignment, chars, count, want = 1, nullInput = false, extra = null, target = handles[0]) {
      for (let j = 0; j < buffers.length; j++) put(buffers[j], Buffer.alloc(TOTAL, 0xa5 + j));
      const n = Math.max(3, count > 0 && count <= 65536 ? count : 3);
      const payload = Buffer.alloc(n * 2); for (let i = 0; i < n; i++) payload.writeUInt16LE(chars[i % chars.length], i * 2);
      // Deliberately nonterminated counted literal, at each byte alignment.
      const p = nullInput ? 0 : base + GUARD + alignment; if (p) put(p, payload);
      const before = buffers.map(b => read(b));
      const extraBefore = extra && read(extra.base, extra.size);
      const expected = literal(chars, want && count > 0 ? count : 0);
      const dc = target, pixel = e.guest_to_wasm(bits[0]) >>> 0;
      const other = read(bits[1], 64 * 24 * 4);
      const pre = Buffer.from(new Uint8Array(memory.buffer, pixel - 16, 16));
      const post = Buffer.from(new Uint8Array(memory.buffer, pixel + expected.length, 16));
      new Uint8Array(memory.buffer, pixel, expected.length).set(literal(chars, 0));
      api('SetLastError', 0x12345678);
      assert.equal(api('TextOutW', dc, 4, 4, p, count), want, label + ' BOOL');
      assert.equal(api('GetLastError'), 0x12345678, label + ' LastError');
      assert.deepEqual(Buffer.from(new Uint8Array(memory.buffer, pixel, expected.length)), expected, label + ' literal DIB');
      for (let y = 0; y < 24; y++) for (let x = 0; x < 64; x++)
        assert.equal(api('GetPixel', handles[0], x, y), expected.readUInt32LE((y * 64 + x) * 4), label + ' public readback');
      assert.deepEqual(Buffer.from(new Uint8Array(memory.buffer, pixel - 16, 16)), pre);
      assert.deepEqual(Buffer.from(new Uint8Array(memory.buffer, pixel + expected.length, 16)), post);
      buffers.forEach((b, i) => assert.deepEqual(read(b), before[i], label + ' entire input/allocation/guards ' + i));
      if (extra) assert.deepEqual(read(extra.base, extra.size), extraBefore, label + ' full large allocation/guards');
      assert.deepEqual(read(bits[1], 64 * 24 * 4), other, label + ' independent DC');
      queries++; console.log(JSON.stringify({ label, alignment, count, queries, dibSHA256: crypto.createHash('sha256').update(expected).digest('hex') }));
    }
    const targets = [['linear', linear]];
    if (!process.env.TEXTOUTW_LINEAR_ONLY) targets.push(['shared', shared]);
    for (const [kind, base] of targets) for (let a = 0; a < 4; a++)
      for (const chars of [[65,66,67], [67,65,66]]) for (const count of [1,3,8]) draw(kind, base, a, chars, count);
    // Both sides of the span arena and the existing inclusive count limit.
    for (const [kind] of targets) for (const count of [8193,65536]) {
      const size = count * 2 + 67, base = kind === 'shared' ? api('HeapAlloc', heap, 8, size) : alloc(size); assert(base);
      try {
        draw(kind + '/large', base, 1, [65,66,67], count, 1, false, { base, size });
        if (process.env.TEXTOUTW_ALLOCATION_FAILURE && kind === 'shared' && count === 65536) {
          const held = [];
          try {
            // Exhaust actual private-heap capacity after warming this exact
            // public call. No allocator hooks or failure injection.
            for (const n of [1048576,131072]) {
              let failed = false;
              for (let i = 0; i < 1024; i++) { const p = e.guest_alloc(n) >>> 0; if (!p) { failed = true; break; } held.push(p); }
              assert(failed, 'bounded real heap exhaustion');
            }
            draw('shared/allocation failure', base, 1, [65,66,67], count, 0, false, { base, size });
          } finally { for (const p of held.reverse()) e.guest_free(p); }
          draw('shared/recovered allocation', base, 1, [65,66,67], count, 1, false, { base, size });
        }
      }
      finally { if (kind === 'shared') assert.equal(api('HeapFree', heap, 0, base), 1); }
    }
    // Local compatibility controls, not claims about undocumented native behavior.
    for (const count of [0,-1,65537]) draw('linear/count', linear, 0, [65,66,67], count, count === 0 ? 1 : 0);
    draw('NULL/count0', 0, 0, [65], 0, 1, true);
    // NULL with positive count retains the existing sentinel translation.
    const sink = sinkBytes();
    try { draw('NULL/negative', 0, 0, [65], -1, 0, true); }
    finally { new Uint8Array(memory.buffer, sinkAddress, sink.length).set(sink); }
    for (const h of [0,0x12345678]) for (const [kind, base] of targets)
      draw(kind + '/invalid DC', base, 3, [65,66,67], 3, 0, false, null, h);
    // Preserve the historical NULL-to-sentinel behavior by comparing its
    // positive-count result to an explicit linear U+0000, not guessed glyphs.
    const zero = alloc(2); put(zero, Buffer.alloc(2));
    const pair = [];
    for (const p of [zero,0]) {
      const pixel = e.guest_to_wasm(bits[0]) >>> 0;
      new Uint8Array(memory.buffer, pixel, 6144).set(literal([65],0));
      api('SetLastError', 0x12345678);
      pair.push({ result: api('TextOutW', handles[0], 4, 4, p, 1), lastError: api('GetLastError'), dib: read(bits[0],6144) });
    }
    assert.deepEqual(pair[0], pair[1], 'NULL positive count retains linear sentinel compatibility'); queries++;
    console.log(JSON.stringify({ passed: true, queries, calls, shared: !process.env.TEXTOUTW_LINEAR_ONLY, allAlignments: true }));
  } finally {
    for (let i = 0; i < handles.length; i++) {
      if (fonts[i]) api('SelectObject', handles[i], fonts[i]);
      if (selected[i] !== undefined) api('SelectObject', handles[i], selected[i]);
      if (bitmaps[i]) assert.equal(api('DeleteObject', bitmaps[i]), 1);
      assert.equal(api('DeleteDC', handles[i]), 1);
    }
    for (const p of [shared, spare]) if (p) { assert.equal(api('HeapValidate', heap, 0, p), 1); assert.equal(api('HeapFree', heap, 0, p), 1); }
    if (heap) assert.equal(api('HeapDestroy', heap), 1);
    assert.equal(call(r(iat('FreeLibrary')), [dll]), 1);
    assert.equal(e.guest_span_cursor_bytes(), 0); assert.equal(e.guest_span_overflow_count(), 0);
    for (const p of allocations.reverse()) e.guest_free(p);
    console.log(JSON.stringify({ resourcesClosed: true, calls, queries }));
  }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
