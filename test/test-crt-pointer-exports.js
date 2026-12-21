#!/usr/bin/env node
'use strict';

// Functional export/ABI interoperability only; opaque values, no algorithm
// assumptions. Authored PE imports and production DLL initialization.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');
const { pe, BASE } = require('./test-dll-lifecycle-real-pe');
const { loadDlls } = require('../lib/dll-loader');
const names = ['_encode_pointer', '_decode_pointer', 'EncodePointer', 'DecodePointer', '_encoded_null'];
const raw = r => r - 0x1000 + 0x200;
const le = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
function fixture(dll = false) {
  const b = pe([], dll), o = 0x80 + 24;
  b.fill(0, raw(0x1800), raw(0x1e00));
  for (const [index, name] of ['MSVCR80.dll', 'KERNEL32.dll'].entries()) {
    const d = raw(0x1800 + index * 20), t = 0x1900 + index * 0x40;
    b.writeUInt32LE(t, d); b.writeUInt32LE(0x1880 + index * 32, d + 12); b.writeUInt32LE(t, d + 16);
    b.write(name + '\0', raw(0x1880 + index * 32));
    for (const [j, i] of (index === 0 ? [0, 1, 4] : [2, 3]).entries()) {
      b.writeUInt32LE(0x1a00 + i * 48, raw(t + j * 4)); b.write(names[i] + '\0', raw(0x1a02 + i * 48));
    }
  }
  b.writeUInt32LE(60, o + 108);
  if (dll) {
    // DllMain uses hinst-relative IAT/data, so relocation is unnecessary.
    const code = [0x53, 0x8b, 0x5c, 0x24, 8, 0x68, ...le(0x12345678),
      0xff, 0x93, ...le(0x1900), 0x83, 0xc4, 4, 0x50,
      0xff, 0x93, ...le(0x1904), 0x83, 0xc4, 4,
      0x89, 0x83, ...le(0x1700),
      0xff, 0x93, ...le(0x1908), 0x50, 0xff, 0x93, ...le(0x1904), 0x83, 0xc4, 4,
      0x89, 0x83, ...le(0x1704), 0xb8, ...le(1), 0x5b, 0xc2, 12, 0];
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
  const guards = { ebx: 0x13572468, ebp: 0x24681357, esi: 0x31415926, edi: 0x27182818 };
  const stack = e.guest_alloc(0x10000) + 0xff00;
  let pc = BASE + 0x2000, calls = 0;
  function call(name, value) {
    const i = names.indexOf(name), zero = name === '_encoded_null', iat = BASE + (zero ? 0x1908 : i < 2 ? 0x1900 + i * 4 : 0x1940 + (i - 2) * 4);
    // Record ESP immediately after API return, before cdecl caller cleanup.
    const code = [...(zero ? [] : [0x68, ...le(value)]), 0xff, 0x15, ...le(iat),
      0x89, 0x25, ...le(BASE + 0x1710), ...(i < 2 ? [0x83, 0xc4, 4] : []), 0xc3];
    assert(pc + code.length < BASE + 0x3000);
    for (let j = 0; j < code.length; j++) e.guest_write8(pc + j, code[j]);
    for (const [r, v] of Object.entries(guards)) e['set_' + r](v);
    e.guest_write32(stack - 128, 0xa1b2c3d4); e.guest_write32(stack, 0); e.guest_write32(stack + 4, 0x5a6b7c8d);
    e.set_esp(stack); e.set_eip(pc); e.clear_yield();
    for (let n = 0; n < 100 && (e.get_eip() >>> 0) > 2; n++) e.run(1000);
    assert((e.get_eip() >>> 0) <= 2, name + ' returns');
    assert.equal(e.guest_read32(BASE + 0x1710) >>> 0, stack - (i < 2 ? 4 : 0), name + ' API stack responsibility');
    if (i < 2) assert.equal(e.guest_read32(stack - 4) >>> 0, value, name + ' preserves caller argument');
    assert.equal(e.get_esp() >>> 0, stack + 4, name + ' final stack');
    for (const [r, v] of Object.entries(guards)) assert.equal(e['get_' + r]() >>> 0, v, name + ' preserves ' + r);
    assert.equal(e.guest_read32(stack - 128) >>> 0, 0xa1b2c3d4); assert.equal(e.guest_read32(stack + 4) >>> 0, 0x5a6b7c8d);
    pc += 32; calls++; return e.get_eax() >>> 0;
  }
  function initialize() {
    const [loaded] = loadDlls(e, memory.buffer, image, [{ name: 'crt-pointer.dll', bytes: fixture(true) }], null);
    assert.equal(e.guest_read32(loaded.loadAddr + 0x1700) >>> 0, 0x12345678, 'real initializer resolved both CRT exports');
    assert.equal(e.guest_read32(loaded.loadAddr + 0x1704) >>> 0, 0, 'real initializer decodes encoded NULL');
  }
  if (process.argv.includes('--initializer-first')) initialize();
  for (const value of [0, 0xffffffff, 0x12345678, e.guest_alloc(16)]) {
    const crt = call('_encode_pointer', value), win = call('EncodePointer', value);
    assert.equal(crt, win, 'same opaque output across exports');
    assert.equal(call('_decode_pointer', crt), value, 'CRT round trip');
    assert.equal(call('DecodePointer', crt), value, 'CRT to Win32');
    assert.equal(call('_decode_pointer', win), value, 'Win32 to CRT');
    assert.equal(call('DecodePointer', win), value, 'Win32 neighbor round trip');
  }
  const encodedNull = call('_encoded_null');
  assert.equal(encodedNull, call('_encode_pointer', 0), 'encoded NULL equals the existing CRT null encoding');
  assert.equal(encodedNull, call('EncodePointer', 0), 'encoded NULL interoperates with the Win32 export');
  assert.equal(call('_encoded_null'), encodedNull, 'encoded NULL remains process-stable');
  assert.equal(call('_decode_pointer', encodedNull), 0, 'CRT decodes encoded NULL');
  assert.equal(call('DecodePointer', encodedNull), 0, 'Win32 decodes encoded NULL');
  if (!process.argv.includes('--initializer-first')) initialize();
  console.log(`PASS CRT pointer exports: ${calls} resolved PE calls, NULL/sentinel/allocated pointer, cross-API round trips, cdecl/stdcall ESP/register guards and real DLL initializer`);
})().catch(error => { console.error(error); process.exitCode = 1; });
