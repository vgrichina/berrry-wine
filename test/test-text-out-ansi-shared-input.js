#!/usr/bin/env node
'use strict';

// Guest Win98 memory/display compatibility, using authored public x86 calls.
// TextOutA consumes counted bytes, without requiring a terminator:
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-textouta
// Fixedsys identity and literal glyphs are the maintained text-output-span oracle.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
const SIZE = 65608, WIDTH = 64, HEIGHT = 24, BYTES = WIDTH * HEIGHT * 4;
const GLYPHS = {
  A: [0,0,0,24,24,60,102,102,102,126,102,102,0,0,0],
  B: [0,0,0,126,99,99,99,126,99,99,99,126,0,0,0],
  C: [0,0,0,28,54,99,96,96,96,99,54,28,0,0,0],
};
function literal(text, count) {
  const out = Buffer.alloc(BYTES);
  for (let i = 0; i < WIDTH * HEIGHT; i++) out.writeUInt32LE(0xffffff, i * 4);
  for (let i = 0; i < Math.min(count, 8); i++) {
    const rows = GLYPHS[text[i % text.length]];
    for (let y = 0; y < 15; y++) for (let x = 0; x < 8; x++) {
      const xx = 3 + i * 8 + x;
      if (xx < WIDTH && (rows[y] & (128 >> x))) out.writeUInt32LE(0, ((y + 4) * WIDTH + xx) * 4);
    }
  }
  return out;
}
async function main() {
  // A missing historical fixture is a prerequisite failure, never a runtime verdict.
  assert.equal(hash(fs.readFileSync('fonts/Fixedsys.fon')),
    '2b5cf71bfbadbc460f79fb5b2d8bf1650a7e148359fcb6064392b4a28fadd3c4', 'Fixedsys prerequisite');
  const wasm = process.argv[2] ? fs.readFileSync(process.argv[2]) : require('./compile-src').compileSrcWasm();
  console.log(JSON.stringify({ moduleSHA256: hash(wasm), font: 'Fixedsys literal A/B/C' }));
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'bitmap', prebuiltModule: new WebAssembly.Module(wasm) });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(require('../lib/process-boot').checkLoadPeEntry(e.load_pe(pe.length)));
  e.set_api_log(0);
  const owned = [], surfaces = [], stubs = new Map(), resolved = new Map();
  const allocate = n => { const p = e.guest_alloc(n) >>> 0; assert(p, 'direct allocation'); owned.push(p); return p; };
  const write = (p, b) => {
    if (!Buffer.isBuffer(b)) b = Buffer.from(b);
    let i = 0;
    for (; i + 4 <= b.length; i += 4) e.guest_write32(p + i, b.readUInt32LE(i));
    for (; i < b.length; i++) e.guest_write8(p + i, b[i]);
  };
  const read = (p, n) => {
    const b = Buffer.alloc(n); let i = 0;
    for (; i + 4 <= n; i += 4) b.writeUInt32LE(e.guest_read32(p + i) >>> 0, i);
    for (; i < n; i++) b[i] = e.guest_read8(p + i);
    return b;
  };
  const u32 = p => e.guest_read32(p) >>> 0;
  const string = s => { const b = Buffer.from(s + '\0'), p = allocate(b.length); write(p, b); return p; };
  const stackArea = allocate(1024), stack = stackArea + 512, argumentsAt = allocate(64);
  const stackPhysical = e.guest_to_wasm(stackArea) >>> 0;
  const stackBytes = new Uint8Array(memory.buffer, stackPhysical, 1024);
  let calls = 0, queries = 0, heap = 0, shared = 0, unrelated = 0, dll = 0;
  const extraShared = [];
  function invoke(entry, args, nested = false) {
    const key = entry + '/' + args.length;
    if (!stubs.has(key)) {
      const code = [], word = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); code.push(...b); };
      // push [argumentSlots+i*4], mov eax,publicEntry, call eax, ret.
      for (let i = args.length - 1; i >= 0; i--) { code.push(0xff, 0x35); word(argumentsAt + i * 4); }
      code.push(0xb8); word(entry); code.push(0xff, 0xd0, 0xc3);
      const p = allocate(code.length); write(p, code); stubs.set(key, p);
    }
    args.forEach((v, i) => e.guest_write32(argumentsAt + i * 4, v));
    stackBytes.fill(0x6d); e.guest_write32(stack, 0);
    const bottom = nested ? stack - 128 : stack - args.length * 4 - 8;
    e.guest_write32(bottom, 0x2468ace0);
    const saved = { ebx: 0x1234abcd, esi: 0x3456abcd, edi: 0x5678abcd, ebp: 0x7890abcd };
    for (const [reg, value] of Object.entries(saved)) e['set_' + reg](value);
    e.set_esp(stack); e.set_eip(stubs.get(key)); e.clear_yield();
    for (let batch = 0; batch < 128 && e.get_eip(); batch++) {
      e.run(4096);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(), 5, 'only expected FreeLibrary yield');
        const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
        assert(outcome && !outcome.terminal);
      }
    }
    assert.equal(e.get_eip(), 0, 'bounded x86 return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall cleanup');
    assert.equal(u32(bottom), 0x2468ace0, 'lower stack guard');
    assert.deepEqual(Buffer.from(stackBytes.subarray(516)), Buffer.alloc(508, 0x6d), 'upper stack guard');
    args.forEach((v, i) => {
      assert.equal(u32(argumentsAt + i * 4), v >>> 0, 'argument slot');
      assert.equal(u32(stack - args.length * 4 + i * 4), v >>> 0, 'pushed argument');
    });
    for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'no held span');
    assert.equal(e.guest_span_overflow_count(), 0, 'no span overflow');
    calls++;
    return e.get_eax() >>> 0;
  }
  const kernel = invoke(u32(iat('GetModuleHandleA')), [string('kernel32.dll')]); assert(kernel);
  dll = invoke(u32(iat('LoadLibraryA')), [string('gdi32.dll')]); assert(dll);
  function api(name, ...args) {
    if (!resolved.has(name)) {
      const module = /^(Heap|GetProcessHeap|SetLastError|GetLastError)/.test(name) ? kernel : dll;
      const entry = invoke(u32(iat('GetProcAddress')), [module, string(name)]); assert(entry, name);
      resolved.set(name, entry);
    }
    return invoke(resolved.get(name), args);
  }
  try {
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    shared = api('HeapAlloc', heap, 8, SIZE); unrelated = api('HeapAlloc', heap, 8, SIZE); assert(shared && unrelated);
    assert(shared >= 0x80000000 && shared < 0x81000000, 'actual allocated HEAP_SHARED ANSI input');
    for (const p of [shared, unrelated]) {
      assert.equal(api('HeapSize', heap, 0, p), SIZE);
      assert.equal(api('HeapValidate', heap, 0, p), 1);
    }
    const linear = allocate(SIZE), spare = allocate(SIZE), bmi = allocate(40), bitsOut = allocate(4);
    write(bmi, Buffer.alloc(40)); e.guest_write32(bmi, 40);
    e.guest_write32(bmi + 4, WIDTH); e.guest_write32(bmi + 8, -HEIGHT);
    e.guest_write16(bmi + 12, 1); e.guest_write16(bmi + 14, 32);
    for (let i = 0; i < 2; i++) {
      const dc = api('CreateCompatibleDC', 0); assert(dc);
      const s = { dc }; surfaces.push(s);
      s.bitmap = api('CreateDIBSection', dc, bmi, 0, bitsOut, 0, 0); assert(s.bitmap);
      s.bits = u32(bitsOut); s.oldBitmap = api('SelectObject', dc, s.bitmap);
      s.oldFont = api('SelectObject', dc, api('GetStockObject', 16));
      assert.equal(api('SetBkMode', dc, 1), 2); api('SetTextColor', dc, 0);
    }
    const buffers = [linear, shared, unrelated, spare];
    // Small cases own small allocations, so whole-allocation guard checking
    // stays cheap in CI. Long and exact-tail cases still check every large byte.
    const smallShared = api('HeapAlloc', heap, 8, 163), smallOther = api('HeapAlloc', heap, 8, 163);
    assert(smallShared && smallOther); extraShared.push(smallShared, smallOther);
    for (const p of extraShared) assert.equal(api('HeapSize', heap, 0, p), 163);
    const smallBuffers = [allocate(163), smallShared, smallOther, allocate(163)];
    // Collect the whole public readback in one guest loop. This avoids crossing
    // JS/Wasm for each pixel while still calling GetPixel for every coordinate.
    api('GetPixel', surfaces[0].dc, 0, 0);
    const pixelOutput = allocate(BYTES), pixelPrograms = new Map();
    for (const s of surfaces) {
      const code = [], word = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); code.push(...b); };
      code.push(0x53,0x56,0x57,0x55,0xbb); word(s.dc); // save nonvolatiles, ebx=dc
      code.push(0xbe); word(pixelOutput); code.push(0x31,0xff); // esi=out, edi=y
      const outer = code.length; code.push(0x31,0xed); // ebp=x
      const inner = code.length;
      code.push(0x57,0x55,0x53,0xb8); word(resolved.get('GetPixel')); code.push(0xff,0xd0);
      code.push(0x89,0x06,0x83,0xc6,0x04,0x45,0x83,0xfd,WIDTH,0x7c);
      code.push((inner - code.length - 1) & 255);
      code.push(0x47,0x83,0xff,HEIGHT,0x7c); code.push((outer - code.length - 1) & 255);
      code.push(0x5d,0x5f,0x5e,0x5b,0xc3);
      const p = allocate(code.length); write(p, code); pixelPrograms.set(s.dc, p);
    }
    function check(label, base, offset, text, count, want = 1, nullInput = false) {
      const n = count > 0 && count <= 65536 ? count : 3;
      const small = offset + n + 32 <= 163;
      const active = small ? smallBuffers : buffers, size = small ? 163 : SIZE, control = active[3];
      if (small) base = base === shared ? smallShared : base === linear ? active[0] : base;
      active.forEach((p, i) => write(p, Buffer.alloc(size, 0xa5 + i)));
      const payload = Buffer.alloc(n); for (let i = 0; i < n; i++) payload[i] = text.charCodeAt(i % text.length);
      const pointer = nullInput ? 0 : base + offset;
      write(control + offset, payload); if (pointer) write(pointer, payload);
      const saved = active.map(p => read(p, size));
      const expected = literal(text, want && count > 0 ? count : 0), images = [];
      for (let i = 0; i < 2; i++) {
        const s = surfaces[i], physical = e.guest_to_wasm(s.bits) >>> 0;
        const pre = Buffer.from(new Uint8Array(memory.buffer, physical - 16, 16));
        const post = Buffer.from(new Uint8Array(memory.buffer, physical + BYTES, 16));
        new Uint8Array(memory.buffer, physical, BYTES).set(literal('A', 0));
        api('SetLastError', 0x1badb002);
        const p = nullInput ? 0 : i === 0 ? control + offset : pointer;
        assert.equal(api('TextOutA', s.dc, 3, 4, p, count), want, label + ' BOOL ' + i);
        assert.equal(api('GetLastError'), 0x1badb002, label + ' LastError ' + i);
        const image = Buffer.from(new Uint8Array(memory.buffer, physical, BYTES)); images.push(image);
        assert.deepEqual(image, expected, label + ' literal Fixedsys DIB ' + i);
        write(pixelOutput, Buffer.alloc(BYTES, 0x7c));
        invoke(pixelPrograms.get(s.dc), [], true); calls += WIDTH * HEIGHT;
        assert.deepEqual(read(pixelOutput, BYTES), expected, label + ' whole public GetPixel readback');
        assert.deepEqual(Buffer.from(new Uint8Array(memory.buffer, physical - 16, 16)), pre, 'DIB prefix');
        assert.deepEqual(Buffer.from(new Uint8Array(memory.buffer, physical + BYTES, 16)), post, 'DIB suffix');
      }
      assert.deepEqual(images[0], images[1], 'shared/linear rendering identity');
      active.forEach((p, i) => assert.deepEqual(read(p, size), saved[i], label + ' whole input/guards/allocation ' + i));
      queries++;
      console.log(JSON.stringify({ label, offset, text, count, queries, dibSHA256: hash(images[1]) }));
    }
    const targets = [['linear', linear]];
    if (!process.env.TEXTOUTA_LINEAR_ONLY) targets.push(['shared', shared]);
    for (const [kind, base] of targets) {
      for (let a = 0; a < 4; a++) for (const text of ['ABC', 'CAB']) for (const count of [1,3,9])
        check(kind, base, 32 + a, text, count);
      for (const count of [8193,16385,65536]) check(kind + '/large', base, 33, 'ABC', count);
      check(kind + '/exact-tail', base, SIZE - 3, 'CAB', 3);
    }
    // Measured existing local compatibility, not undocumented Windows claims.
    for (const count of [0,-1,65537]) check('linear/count', linear, 32, 'ABC', count, count === 0 ? 1 : 0);
    const sink = e.guest_to_wasm(0) >>> 0, sinkBefore = Buffer.from(new Uint8Array(memory.buffer, sink, 16));
    try {
      for (const count of [0,-1,65537]) check('NULL/count', 0, 32, 'ABC', count, count === 0 ? 1 : 0, true);
      assert.deepEqual(Buffer.from(new Uint8Array(memory.buffer, sink + 4, 12)), sinkBefore.subarray(4), 'NULL sentinel tail');
      assert.equal(new DataView(memory.buffer).getUint32(sink, true), 0, 'NULL sentinel DWORD clear');
    } finally { new Uint8Array(memory.buffer, sink, 16).set(sinkBefore); }
    if (!process.env.TEXTOUTA_LINEAR_ONLY) {
      // Real allocator pressure, without replacing an import or mutating heap
      // authority. The copy allocation must fail cleanly and recover afterward.
      const held = [], before = buffers.map(p => read(p, SIZE));
      const s = surfaces[1], physical = e.guest_to_wasm(s.bits) >>> 0;
      new Uint8Array(memory.buffer, physical, BYTES).set(literal('A', 0));
      try {
        for (const size of [1048576,65536]) {
          let exhausted = false;
          for (let n = 0; n < 8192; n++) {
            const p = e.guest_alloc(size) >>> 0;
            if (!p) { exhausted = true; break; }
            held.push(p);
          }
          assert(exhausted, 'finite private heap exhaustion');
        }
        assert.equal(e.guest_alloc(65536), 0, 'copy-sized allocation actually fails');
        api('SetLastError', 0x1badb002);
        assert.equal(api('TextOutA', s.dc, 3, 4, shared + 32, 65536), 0, 'allocation failure BOOL');
        assert.equal(api('GetLastError'), 0x1badb002, 'allocation failure LastError');
        assert.deepEqual(Buffer.from(new Uint8Array(memory.buffer, physical, BYTES)), literal('A', 0), 'allocation failure draws nothing');
        buffers.forEach((p, i) => assert.deepEqual(read(p, SIZE), before[i], 'allocation failure immutable inputs ' + i));
        queries++; console.log(JSON.stringify({ allocationFailure: true, held: held.length, queries }));
      } finally { for (const p of held.reverse()) e.guest_free(p); }
      check('shared/recovered', shared, 35, 'CAB', 3);
    }
    console.log(JSON.stringify({ passed: true, queries, calls, shared: !process.env.TEXTOUTA_LINEAR_ONLY }));
  } finally {
    for (const s of surfaces) {
      if (s.oldFont) api('SelectObject', s.dc, s.oldFont);
      if (s.oldBitmap !== undefined) api('SelectObject', s.dc, s.oldBitmap);
      if (s.bitmap) assert.equal(api('DeleteObject', s.bitmap), 1);
      assert.equal(api('DeleteDC', s.dc), 1);
    }
    for (const p of [shared, unrelated, ...extraShared]) if (p) {
      assert.equal(api('HeapValidate', heap, 0, p), 1);
      assert.equal(api('HeapFree', heap, 0, p), 1);
    }
    if (heap) assert.equal(api('HeapDestroy', heap), 1);
    if (dll) assert.equal(invoke(u32(iat('FreeLibrary')), [dll]), 1);
    assert.equal(e.guest_span_cursor_bytes(), 0); assert.equal(e.guest_span_overflow_count(), 0);
    for (const p of owned.reverse()) e.guest_free(p);
    console.log(JSON.stringify({ resourcesClosed: true, queries, calls }));
  }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
