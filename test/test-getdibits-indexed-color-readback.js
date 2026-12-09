'use strict';

// Public GDI imports only, reached through GetProcAddress thunks from a
// deterministic PE (tools/kernel32-native-fixture.js) -- no raster-path oracle
// and no host toolchain. The guest report block mirrors the C fixture this
// test used to compile with clang + llvm-dlltool + ld -mi386pe, which neither
// CI nor most hosts have:
//   struct Report { U dc,bitmap,bits,old,deselected,lines,deleted,dcDeleted;
//     B sourceInfo[104],outputInfo[72],output[56],pointer[36],sourceAfter[8]; };
// filled with 0xa5 guards, BITMAPINFO headers at +16 of each guarded buffer.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

const PALETTE = [0x00395771, 0x00112233, 0x00e14223, 0x0045a167,
  0x0029b4ef, 0x008231b7, 0x00c6d519, 0x003e79ad];
const INDICES = [1, 3, 5, 0xd7, 2, 4, 6, 0xe9];

async function main() {
  const pe = makeFixture();
  const wasm = process.env.GETDIBITS_INDEXED_MODULE
    ? fs.readFileSync(process.env.GETDIBITS_INDEXED_MODULE)
    : require('./compile-src').compileSrcWasm();
  const { exports: e, memory } = await bootRenderHarness({
    prebuiltModule: new WebAssembly.Module(wasm), width: 3, height: 2,
  });
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const wr = (p, v) => e.guest_write32(p, v >>> 0);
  const str = s => { const p = e.guest_alloc(s.length + 1) >>> 0; [...s, '\0'].forEach((c, i) => e.guest_write8(p + i, c.charCodeAt(0))); return p; };
  const stack = (e.guest_alloc(4096) >>> 0) + 2048;
  function call(entry, args) {
    wr(stack, 0); args.forEach((v, i) => wr(stack + 4 + i * 4, v));
    wr(stack + 4 + args.length * 4, 0xabcd1234);
    e.set_esp(stack); e.clear_yield(); e.set_eip(entry);
    for (let j = 0; j < 256 && e.get_eip(); j++) e.run(256);
    assert.equal(e.get_eip(), 0, 'bounded public call returned');
    assert.equal(e.get_esp() >>> 0, stack + 4 + args.length * 4, 'stdcall stack balanced');
    assert.equal(e.guest_read32(stack + 4 + args.length * 4) >>> 0, 0xabcd1234, 'upper stack guard');
    return e.get_eax() >>> 0;
  }
  const gdi = call(e.guest_read32(iat('GetModuleHandleA')) >>> 0, [str('gdi32.dll')]);
  assert(gdi, 'gdi32 is resident');
  const fn = {};
  for (const name of ['CreateCompatibleDC', 'CreateDIBSection', 'SelectObject', 'GetDIBits', 'DeleteObject', 'DeleteDC']) {
    fn[name] = call(e.guest_read32(iat('GetProcAddress')) >>> 0, [gdi, str(name)]);
    assert(fn[name], name);
  }
  const api = (name, ...args) => call(fn[name], args);

  const r = e.guest_alloc(308) >>> 0;
  for (let j = 0; j < 308; j++) e.guest_write8(r + j, 0xa5);
  const sourceInfo = r + 32, outputInfo = r + 136, outputBuf = r + 208, pointer = r + 264;
  const s = sourceInfo + 16, o = outputInfo + 16;
  for (let j = 0; j < 40; j++) { e.guest_write8(s + j, 0); e.guest_write8(o + j, 0); }
  wr(s, 40); wr(o, 40); wr(s + 4, 3); wr(o + 4, 3); wr(s + 8, -2); wr(o + 8, 2);
  e.guest_write16(s + 12, 1); e.guest_write16(o + 12, 1);
  e.guest_write16(s + 14, 8); e.guest_write16(o + 14, 24); wr(s + 32, 8);
  PALETTE.forEach((c, j) => wr(sourceInfo + 56 + j * 4, c));

  const dc = api('CreateCompatibleDC', 0); wr(r, dc);
  const bitmap = api('CreateDIBSection', dc, s, 0, pointer + 16, 0, 0); wr(r + 4, bitmap);
  const bits = e.guest_read32(pointer + 16) >>> 0; wr(r + 8, bits);
  assert(dc && bitmap && bits, 'public setup succeeded');
  const old = api('SelectObject', dc, bitmap); wr(r + 12, old);
  INDICES.forEach((v, j) => e.guest_write8(bits + j, v));
  wr(r + 16, api('SelectObject', dc, old));
  wr(r + 20, api('GetDIBits', dc, bitmap, 0, 2, outputBuf + 16, o, 0));
  for (let j = 0; j < 8; j++) e.guest_write8(r + 300 + j, e.guest_read8(bits + j));
  wr(r + 24, api('DeleteObject', bitmap)); wr(r + 28, api('DeleteDC', dc));

  const report = read(r, 308);
  const values = Array.from({ length: 8 }, (_, j) => report.readUInt32LE(j * 4));
  const [, , , oldSel, deselected, lines, deleted, dcDeleted] = values;
  assert(oldSel, 'memory DC had a default bitmap');
  assert.equal(deselected, bitmap, 'source deselected before GetDIBits');
  assert.equal(lines, 2, 'two returned scanlines');
  assert.equal(deleted, 1); assert.equal(dcDeleted, 1);
  function header(height, bpp) {
    const b = Buffer.alloc(40); b.writeUInt32LE(40); b.writeInt32LE(3, 4);
    b.writeInt32LE(height, 8); b.writeUInt16LE(1, 12); b.writeUInt16LE(bpp, 14);
    return b;
  }
  const expectedSource = Buffer.alloc(104, 0xa5), sh = header(-2, 8);
  sh.writeUInt32LE(8, 32); sh.copy(expectedSource, 16);
  Buffer.from('71573900332211002342e10067a14500efb42900b731820019d5c600ad793e00', 'hex')
    .copy(expectedSource, 56);
  assert.deepEqual(report.subarray(32, 136), expectedSource, 'caller header/palette and guards invariant');
  const expectedOutputInfo = Buffer.alloc(72, 0xa5), oh = header(2, 24);
  oh.writeUInt32LE(24, 20); oh.copy(expectedOutputInfo, 16);
  assert.deepEqual(report.subarray(136, 208), expectedOutputInfo, '24bpp BI_RGB header/image size and guards');
  const output = report.subarray(208, 264);
  assert.deepEqual(output.subarray(0, 16), Buffer.alloc(16, 0xa5), 'output leading guard');
  assert.deepEqual(output.subarray(40), Buffer.alloc(16, 0xa5), 'output trailing guard');
  assert.deepEqual(output.subarray(16, 25), Buffer.from('2342e1efb42919d5c6', 'hex'), 'literal bottom BGR row');
  assert.deepEqual(output.subarray(28, 37), Buffer.from('33221167a145b73182', 'hex'), 'literal top BGR row');
  // DWORD row padding [25,28) and [37,40) is unspecified, with no oracle.
  const expectedPointer = Buffer.alloc(36, 0xa5); expectedPointer.writeUInt32LE(bits, 16);
  assert.deepEqual(report.subarray(264, 300), expectedPointer, 'bits pointer output guards');
  assert.deepEqual(report.subarray(300, 308), Buffer.from('010305d7020406e9', 'hex'), 'source indices/padding invariant');
  const sha = b => crypto.createHash('sha256').update(b).digest('hex');
  const result = { passed: true, cases: 1, readbacks: 1, pixels: 6, lines,
    sourceBpp: 8, outputBpp: 24, outputStride: 12, paddingOracle: null,
    visibleRowsHex: [output.subarray(16, 25).toString('hex'), output.subarray(28, 37).toString('hex')],
    sourceAndPaletteInvariant: true, allocationGuards: true,
    moduleSHA256: sha(wasm), peSHA256: sha(pe), reportHex: report.toString('hex') };
  console.log(JSON.stringify(result)); return result;
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { main };
