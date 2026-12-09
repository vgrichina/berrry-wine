#!/usr/bin/env node
'use strict';
// Windows 98 game rendering/API compatibility; all x86 runs inside the guest.
// One authored outline font, one size, two output transports. Contract sources:
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-outlinetextmetrica
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-outlinetextmetricw
// https://learn.microsoft.com/en-us/typography/opentype/spec/name
// Numeric assertions intentionally exclude scaled dimensions/rounding policy.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

function authoredFont() {
  const b = fs.readFileSync(path.join(__dirname, 'fixtures/ttc-ebdt/complex.ttf'));
  assert.equal(sha(b), '719404b7ccf42626db10cd2fb7939f0536a8ddb279619e564f776c70ae7409e7');
  assert.equal(b.readUInt32BE(0), 0x10000);
  let checksum = 0;
  for (let i = 0; i < b.length; i += 4) checksum = (checksum + b.readUInt32BE(i)) >>> 0;
  assert.equal(checksum, 0xb1b0afba, 'standalone sfnt checksum');
  const tables = new Map();
  for (let i = 0; i < b.readUInt16BE(4); i++) {
    const r = 12 + i * 16, start = b.readUInt32BE(r + 8), size = b.readUInt32BE(r + 12);
    assert(start + size <= b.length);
    tables.set(b.toString('ascii', r, r + 4), b.subarray(start, start + size));
  }
  assert(tables.has('glyf') && tables.has('loca'));
  assert(!tables.has('EBDT') && !tables.has('EBLC'), 'outline-only fixture');
  assert.equal(tables.get('head').readUInt32BE(12), 0x5f0f3cf5, 'sfnt head magic');
  assert.equal(tables.get('hhea').readInt16BE(18), 1, 'source vertical caret rise');
  assert.equal(tables.get('hhea').readInt16BE(20), 0, 'source vertical caret run');
  assert.equal(tables.get('post').readInt32BE(4), 0, 'authored roman angle');
  assert.equal(tables.get('OS/2').readUInt16BE(62) & 1, 0, 'not italic');
  assert.deepEqual(tables.get('OS/2').subarray(32, 42), Buffer.alloc(10), 'authored PANOSE');
  const n = tables.get('name'), start = n.readUInt16BE(4), names = new Map();
  for (let i = 0; i < n.readUInt16BE(2); i++) {
    const r = 6 + i * 12;
    if (n.readUInt16BE(r) !== 3 || n.readUInt16BE(r + 4) !== 0x409) continue;
    const off = start + n.readUInt16BE(r + 10), len = n.readUInt16BE(r + 8);
    assert(off + len <= n.length && len % 2 === 0);
    names.set(n.readUInt16BE(r + 6), Buffer.from(n.subarray(off, off + len)).swap16().toString('utf16le'));
  }
  assert.equal(names.get(1), 'Fixture Complex');
  assert.equal(names.get(2), 'Regular');
  assert.equal(names.get(4), 'Fixture Complex');
  return b;
}

async function main() {
  const fontBytes = authoredFont();
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const { exports: e, memory, hostCtx } = await bootRenderHarness({
    fonts: 'none', width: 16, height: 16, prebuiltModule: new WebAssembly.Module(wasm),
  });
  const allocations = [], sharedAllocations = [], entries = {};
  let dll = 0, kernel = 0, heap = 0, dc = 0, font = 0, oldFont = 0, selected = false;
  let calls = 0, queries = 0;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const text = s => { const b = Buffer.from(s + '\0', 'latin1'), p = alloc(b.length); put(p, b); return p; };
  try {
    assert(![...hostCtx.vfs.files.keys()].some(p => /\.(ttf|ttc|otf)$/i.test(p)), 'no system fonts');
    hostCtx.vfs.files.set('c:\\windows\\fonts\\complex.ttf', { data: new Uint8Array(fontBytes), attrs: 0x20 });
    const pe = makeFixture();
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)), 'authored PE loaded'); e.set_api_log(0);
    const stackBase = alloc(4096), stack = stackBase + 2048, pc = alloc(128);
    function call(entry, args) {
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
      assert.equal(e.get_eip(), 0, 'finite compiled-x86 return');
      assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall removes all arguments');
      assert.deepEqual(read(stackBase, 4096), expected, 'complete stack guards');
      for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
      assert.equal(e.guest_span_cursor_bytes(), 0, 'all spans released');
      assert.equal(e.guest_span_overflow_count(), 0, 'no span overflow');
      calls++; return e.get_eax() >>> 0;
    }
    const api = (name, ...args) => {
      if (!entries[name]) {
        entries[name] = call(e.guest_read32(iat('GetProcAddress')), [/^Heap/.test(name) ? kernel : dll, text(name)]);
        assert(entries[name], name + ' public export');
      }
      return call(entries[name], args);
    };
    try {
      kernel = call(e.guest_read32(iat('GetModuleHandleA')), [text('kernel32.dll')]); assert(kernel);
      dll = call(e.guest_read32(iat('LoadLibraryA')), [text('gdi32.dll')]); assert(dll);
      heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
      const sharedAlloc = n => {
        const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
        assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED output');
        assert.equal(api('HeapSize', heap, 0, p), n);
        assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
      };
      dc = api('CreateCompatibleDC', 0); assert(dc);
      font = api('CreateFontA', -24, 0, 0, 0, 400, 0, 0, 0, 0, 0, 0, 0, 0, text('Fixture Complex')); assert(font);
      oldFont = api('SelectObject', dc, font); assert(oldFont && oldFont !== 0xffffffff); selected = true;
      const sourceCopy = alloc(fontBytes.length);
      assert.equal(api('GetFontData', dc, 0, 0, sourceCopy, fontBytes.length), fontBytes.length);
      assert.deepEqual(read(sourceCopy, fontBytes.length), fontBytes, 'public selected-font source identity');
      // Size comes from the documented NULL query; no undocumented string
      // placement, duplication or allocation-length policy is hard-coded.
      const sizes = {};
      for (const suffix of ['A', 'W']) {
        sizes[suffix] = api('GetOutlineTextMetrics' + suffix, dc, 0, 0);
        assert(sizes[suffix] >= (suffix === 'A' ? 212 : 216) && sizes[suffix] <= 1024);
      }
      const capacity = Math.max(...Object.values(sizes)), total = capacity + 64;
      const linear = alloc(total), shared = sharedAlloc(total), decoy = sharedAlloc(73);
      assert(linear < 0x80000000 && linear !== shared && shared !== decoy);
      const decoyBytes = Buffer.from(Array.from({ length: 73 }, (_, i) => (0xe3 + i * 7) & 255));
      put(decoy, decoyBytes);
      for (const suffix of ['A', 'W']) {
        const wide = suffix === 'W', fixed = wide ? 216 : 212, shift = wide ? 4 : 0, size = sizes[suffix];
        let identity;
        for (const target of [linear, shared]) {
          for (const boundary of ['interior', 'short-tail', 'exact-tail']) {
            const inactive = target === linear ? shared : linear;
            const expected = Buffer.from(Array.from({ length: total }, (_, i) => 1 + ((i * 17 + queries * 29) % 255)));
            put(target, expected); const inactiveBefore = read(inactive, total);
            // Both tail cases end exactly at the allocated boundary. The short
            // case tests cbData rejection without relying on invalid heap bytes.
            const short = boundary === 'short-tail', cb = size - (short ? 1 : 0);
            const offset = boundary === 'interior' ? 32 : total - cb;
            console.log(JSON.stringify({ suffix, transport: target === linear ? 'linear' : 'HEAP_SHARED', size, boundary }));
            assert.equal(api('GetOutlineTextMetrics' + suffix, dc, cb, target + offset), short ? 0 : size);
            if (!short) {
              const out = read(target + offset, size);
              assert.equal(out.readUInt32LE(0), fixed, '32-bit fixed structure size');
              assert.deepEqual(out.subarray(61 + shift, 71 + shift), Buffer.alloc(10), 'authored PANOSE');
              assert.equal(out.readInt32LE(80 + shift), 1, 'documented vertical caret rise');
              assert.equal(out.readInt32LE(84 + shift), 0, 'documented vertical caret run');
              assert.equal(out.readInt32LE(88 + shift), 0, 'documented roman angle');
              // Validate every referent independently before whole-payload identity.
              for (const [i, name] of ['Fixture Complex', 'Fixture Complex', 'Regular', 'Fixture Complex'].entries()) {
                const offset = out.readUInt32LE(196 + shift + i * 4);
                const literal = Buffer.from(name + '\0', wide ? 'utf16le' : 'latin1');
                assert(offset >= fixed && offset + literal.length <= size, 'bounded name offset, not absolute pointer');
                if (wide) assert.equal(offset % 2, 0, 'UTF-16 alignment');
                assert.deepEqual(out.subarray(offset, offset + literal.length), literal, 'independent authored name and NUL');
              }
              if (identity) assert.deepEqual(out, identity, 'complete linear/shared transport identity');
              else identity = out;
              // Interior dimensions are compared between transports, not asserted
              // as independently established Windows numeric metrics.
              out.copy(expected, offset);
            }
            assert.deepEqual(read(target, total), expected, 'complete allocation and both guards');
            assert.deepEqual(read(inactive, total), inactiveBefore, 'inactive allocation unchanged');
            assert.deepEqual(read(decoy, 73), decoyBytes, 'unrelated shared allocation unchanged');
            assert.equal(api('GetCurrentObject', dc, 6), font, 'selected font preserved');
            queries++;
          }
        }
      }
      assert.equal(queries, 12);
    } finally {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
      if (selected) clean(() => assert.equal(api('SelectObject', dc, oldFont), font));
      if (font) clean(() => assert.equal(api('DeleteObject', font), 1));
      if (dc) clean(() => assert.equal(api('DeleteDC', dc), 1));
      for (const p of sharedAllocations.reverse()) clean(() => assert.equal(api('HeapFree', heap, 0, p), 1));
      if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
      if (dll) clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')), [dll]), 1));
      for (const p of allocations.reverse()) clean(() => e.guest_free(p));
      assert.deepEqual(errors, [], 'all cleanup operations succeeded');
      console.log('cleanup PASS font selection/font/DC/shared allocations/heap/DLL/guest allocations');
    }
    console.log(JSON.stringify({ passed: true, calls, queries, fullGuards: true, stdcall: true,
      nonvolatiles: true, validatedReferents: true, resourcesClosed: true, moduleSHA256: sha(wasm),
      independentMetrics: ['fixedSize', 'PANOSE', 'caretRise', 'caretRun', 'romanAngle'],
      limits: 'Other payload fields only compared between transports; no scaled metric, raster or Windows VM qualification.' }));
  } finally {
    hostCtx.vfs.files.delete('c:\\windows\\fonts\\complex.ttf');
    if (hostCtx.stopAudio) hostCtx.stopAudio();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
