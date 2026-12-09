'use strict';

// One ordinary allocated public-x86 RGB565 upload for emulator game rendering.
// Expected visible RGB values are literals, independent of production decoding.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  const wasm = process.env.STRETCHDIBITS_RGB565_MODULE
    ? fs.readFileSync(process.env.STRETCHDIBITS_RGB565_MODULE)
    : require('./compile-src').compileSrcWasm();
  const { exports: e, memory } = await bootRenderHarness({
    prebuiltModule: new WebAssembly.Module(wasm), width: 5, height: 4,
  });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length)));
  e.set_api_log(0);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); return p; };
  const w = (p, v) => e.guest_write32(p, v);
  const r = p => e.guest_read32(p) >>> 0;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const str = s => { const b = Buffer.from(s + '\0'), p = alloc(b.length); put(p, b); return p; };
  const stack = alloc(4096) + 2048, entries = {};
  let calls = 0;
  function call(entry, args) {
    w(stack - 4, 0x1234abcd); w(stack, 0);
    args.forEach((v, i) => w(stack + 4 + i * 4, v));
    w(stack + 4 + args.length * 4, 0xabcd1234);
    const frame = read(stack, 4 + args.length * 4);
    e.set_esp(stack); e.clear_yield(); e.set_eip(entry);
    for (let i = 0; i < 64 && e.get_eip(); i++) e.run(64);
    assert.equal(e.get_eip(), 0, 'bounded public thunk returned');
    assert.equal(e.get_esp() >>> 0, stack + 4 + args.length * 4, 'stdcall cleanup');
    assert.equal(r(stack - 4), 0x1234abcd);
    assert.equal(r(stack + 4 + args.length * 4), 0xabcd1234);
    assert.deepEqual(read(stack, frame.length), frame, 'complete argument frame preserved');
    calls++;
    return e.get_eax() >>> 0;
  }
  const dll = call(r(iat('LoadLibraryA')), [str('gdi32.dll')]); assert(dll);
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [dll, str(name)]);
      assert(entries[name], name);
    }
    return call(entries[name], args);
  }
  function guarded(bytes) {
    const base = alloc(bytes.length + 32), expected = Buffer.alloc(bytes.length + 32, 0xa5);
    bytes.copy(expected, 16); put(base, expected);
    return { base, pointer: base + 16, expected };
  }
  const destHeader = Buffer.alloc(40);
  destHeader.writeUInt32LE(40); destHeader.writeInt32LE(5, 4); destHeader.writeInt32LE(-4, 8);
  destHeader.writeUInt16LE(1, 12); destHeader.writeUInt16LE(32, 14);
  const destInfo = guarded(destHeader), out = guarded(Buffer.alloc(4));
  const sourceHeader = Buffer.alloc(52);
  sourceHeader.writeUInt32LE(40); sourceHeader.writeInt32LE(3, 4); sourceHeader.writeInt32LE(2, 8);
  sourceHeader.writeUInt16LE(1, 12); sourceHeader.writeUInt16LE(16, 14);
  sourceHeader.writeUInt32LE(3, 16); sourceHeader.writeUInt32LE(16, 20);
  sourceHeader.writeUInt32LE(0xf800, 40); sourceHeader.writeUInt32LE(0x07e0, 44);
  sourceHeader.writeUInt32LE(0x001f, 48);
  const info = guarded(sourceHeader);
  // Bottom-up 3x2: physical bottom is cyan/yellow/magenta, top red/blue/green.
  // Each 6-byte row has two distinctive poison padding bytes (DWORD stride 8).
  const source = guarded(Buffer.from('ff07e0ff1ff8a5b600f81f00e007c7d8', 'hex'));
  const dc = api('CreateCompatibleDC', 0); assert(dc);
  const bitmap = api('CreateDIBSection', dc, destInfo.pointer, 0, out.pointer, 0, 0);
  const bits = r(out.pointer); assert(bitmap && bits);
  const old = api('SelectObject', dc, bitmap); assert(old);
  const initial = Buffer.alloc(80);
  for (let i = 0; i < 20; i++) initial.writeUInt32LE((0x71395173 + i * 0x01000000) >>> 0, i * 4);
  put(bits, initial);
  const returned = api('StretchDIBits', dc, 1, 1, 3, 2, 0, 0, 3, 2,
    source.pointer, info.pointer, 0, 0x00cc0020);
  assert.equal(returned, 2, 'two uploaded scanlines');
  const actual = read(bits, 80);
  const expectedRGB = [
    0x395173, 0x395173, 0x395173, 0x395173, 0x395173,
    0x395173, 0xff0000, 0x0000ff, 0x00ff00, 0x395173,
    0x395173, 0x00ffff, 0xffff00, 0xff00ff, 0x395173,
    0x395173, 0x395173, 0x395173, 0x395173, 0x395173,
  ];
  for (let i = 0; i < 20; i++) {
    assert.equal(actual.readUInt32LE(i * 4) & 0xffffff, expectedRGB[i], 'literal RGB pixel ' + i);
    if (![6, 7, 8, 11, 12, 13].includes(i))
      assert.deepEqual(actual.subarray(i * 4, i * 4 + 4), initial.subarray(i * 4, i * 4 + 4),
        'all bytes of untouched perimeter pixel ' + i);
    // Uploaded high bytes are deliberately unspecified: no alpha oracle.
  }
  for (const [name, block] of [['source pixels/padding', source], ['source header/masks', info], ['destination header', destInfo]])
    assert.deepEqual(read(block.base, block.expected.length), block.expected, name + ' and allocation guards unchanged');
  out.expected.writeUInt32LE(bits, 16);
  assert.deepEqual(read(out.base, out.expected.length), out.expected, 'bits pointer output guards');
  assert.equal(api('SelectObject', dc, old), bitmap);
  assert.equal(api('DeleteObject', bitmap), 1); assert.equal(api('DeleteDC', dc), 1);
  const result = { passed: true, cases: 1, uploads: 1, calls, returned,
    moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex'),
    visibleRGB: expectedRGB, destinationHex: actual.toString('hex'), sourceHex: source.expected.subarray(16, 32).toString('hex'),
    uploadedPixels: 6, preservedPixels: 14, sourceStride: 8, uploadedAlphaOracle: null,
    sourceAndHeaderInvariant: true, allocationGuards: true };
  console.log(JSON.stringify(result)); return result;
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { main };
