#!/usr/bin/env node
'use strict';
// Public x86 guest API semantics through authored PE imports and DLL startup.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');
const { pe, BASE } = require('./test-dll-lifecycle-real-pe');
const { loadDlls } = require('../lib/dll-loader');
const raw = r => r - 0x1000 + 0x200;
const le = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
function fixture(dll = false) {
  const b = pe([], dll), o = 0x80 + 24;
  b.fill(0, raw(0x1800), raw(0x1e00));
  b.writeUInt32LE(0x1900, raw(0x1800)); b.writeUInt32LE(0x1880, raw(0x180c)); b.writeUInt32LE(0x1900, raw(0x1810));
  b.write('KERNEL32.dll\0', raw(0x1880));
  b.writeUInt32LE(0x1a00, raw(0x1900)); b.write('InitializeSListHead\0', raw(0x1a02));
  b.writeUInt32LE(0x1a40, raw(0x1904)); b.write('GetModuleHandleA\0', raw(0x1a42));
  b.writeUInt32LE(0x1a80, raw(0x1908)); b.write('GetProcAddress\0', raw(0x1a82));
  b.writeUInt32LE(40, o + 108);
  if (dll) {
    // hinst-relative header and IAT, with nonzero initial contents and canaries.
    b.fill(0xa5, raw(0x1700), raw(0x1720));
    const code = [0x53, 0x8b, 0x5c, 0x24, 8, 0x8d, 0x83, ...le(0x1708), 0x50,
      0xff, 0x93, ...le(0x1900), 0xb8, ...le(1), 0x5b, 0xc2, 12, 0];
    Buffer.from(code).copy(b, raw(0x1000));
  }
  return b;
}
(async () => {
  const bytes = process.argv.includes('--source') ? require('./compile-src').compileSrcWasm()
    : fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm');
  console.log('Module SHA-256: ' + require('node:crypto').createHash('sha256').update(bytes).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({ prebuiltModule: new WebAssembly.Module(bytes), fonts: 'none' });
  const image = fixture(); new Uint8Array(memory.buffer).set(image, e.get_staging());
  assert.equal(e.load_pe(image.length) >>> 0, BASE + 0x2000);
  function read(p, n) { return Array.from({ length: n }, (_, j) => e.guest_read8(p + j)); }
  function check(p, before) {
    assert.deepEqual(read(p, 32), before.map((v, i) => i >= 8 && i < 16 ? 0 : v), 'only eight header bytes reset');
  }
  function initialize() {
    const [loaded] = loadDlls(e, memory.buffer, image, [{ name: 'slist-init.dll', bytes: fixture(true) }], null);
    check(loaded.loadAddr + 0x1700, Array(32).fill(0xa5));
  }
  if (process.argv.includes('--initializer-first')) initialize();
  const guards = { eax: 0x11223344, ecx: 0x22334455, edx: 0x33445566, ebx: 0x13572468, ebp: 0x24681357, esi: 0x31415926, edi: 0x27182818 };
  const stack = e.guest_alloc(0x10000) + 0xff00;
  const allocated = (e.guest_alloc(80) + 7) & ~7;
  let calls = 0;
  // Image-backed and heap-backed storage, both modulo-16 alignments permitted on x86.
  for (const p of [BASE + 0x1700, allocated, allocated + 40]) {
    assert.equal((p + 8) % 8, 0);
    if (p === allocated) {
      // Import resolution also has a process-wide API path. Exercise the
      // native KERNEL32 export image explicitly, then call that real pointer.
      const code = [0x68, ...le(BASE + 0x1880), 0xff, 0x15, ...le(BASE + 0x1904),
        0x68, ...le(BASE + 0x1a02), 0x50, 0xff, 0x15, ...le(BASE + 0x1908),
        0xa3, ...le(BASE + 0x1744), 0xc3];
      code.forEach((v, i) => e.guest_write8(BASE + 0x2000 + i, v));
      e.set_esp(stack); e.set_eip(BASE + 0x2000); e.clear_yield();
      for (let n = 0; n < 100 && (e.get_eip() >>> 0) > 2; n++) e.run(1000);
      assert((e.get_eip() >>> 0) <= 2, 'native export lookup returns');
      assert.equal(e.get_esp() >>> 0, stack + 4, 'lookup stdcall cleanup');
      assert.notEqual(e.guest_read32(BASE + 0x1744) >>> 0, 0, 'KERNEL32 GetProcAddress finds InitializeSListHead');
    }
    for (const seed of [0xa5, 0x3c, 0]) {
      const before = Array.from({ length: 32 }, (_, i) => seed ? (seed + i * 7) & 255 : 0);
      before.forEach((v, i) => e.guest_write8(p + i, v));
      const code = [0x68, ...le(p + 8), 0xff, 0x15, ...le(BASE + (p === allocated ? 0x1744 : 0x1900)),
        0x89, 0x25, ...le(BASE + 0x1740), 0xc3];
      code.forEach((v, i) => e.guest_write8(BASE + 0x2000 + i, v));
      for (const [r, v] of Object.entries(guards)) e['set_' + r](v);
      e.guest_write32(stack - 128, 0xa1b2c3d4); e.guest_write32(stack, 0); e.guest_write32(stack + 4, 0x5a6b7c8d);
      e.set_esp(stack); e.set_eip(BASE + 0x2000); e.clear_yield();
      for (let n = 0; n < 100 && (e.get_eip() >>> 0) > 2; n++) e.run(1000);
      assert((e.get_eip() >>> 0) <= 2, 'resolved API returns');
      assert.equal(e.guest_read32(BASE + 0x1740) >>> 0, stack, 'stdcall removes one argument');
      assert.equal(e.get_esp() >>> 0, stack + 4);
      for (const [r, v] of Object.entries(guards)) assert.equal(e['get_' + r]() >>> 0, v, r + ' preserved (void has no fabricated result)');
      assert.equal(e.guest_read32(stack - 128) >>> 0, 0xa1b2c3d4); assert.equal(e.guest_read32(stack + 4) >>> 0, 0x5a6b7c8d);
      check(p, before); calls++;
    }
  }
  if (!process.argv.includes('--initializer-first')) initialize();
  console.log(`PASS InitializeSListHead: ${calls} import/native GetProcAddress calls, exact eight-byte reset, byte canaries, reinitialization, x86 alignment, stdcall ESP, register guards, real DLL initializer`);
})().catch(error => { console.error(error); process.exitCode = 1; });
