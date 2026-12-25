'use strict';

// Original-free IEEE binary64 classification through actual x86 CRT IAT calls.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');
const imports = [['MSVCRT.dll', ['_isnan']], ['CRTDLL.dll', ['_isnan']]];
const iat = (dll, name) => 0x401300 + dll * 0x40 + imports[dll][1].indexOf(name) * 4;
function fixture() {
  const b = Buffer.alloc(0x3200), p = 0x80, o = p + 24, s = o + 0xe0;
  const w16 = (n, v) => b.writeUInt16LE(v, n), w32 = (n, v) => b.writeUInt32LE(v, n);
  const raw = rva => rva - 0xe00;
  w16(0, 0x5a4d); w32(0x3c, p); w32(p, 0x4550); w16(p + 4, 0x14c);
  w16(p + 6, 1); w16(p + 20, 0xe0); w16(p + 22, 0x10f);
  w16(o, 0x10b); w32(o + 16, 0x1000); w32(o + 28, 0x400000);
  w32(o + 32, 0x1000); w32(o + 36, 0x200); w32(o + 56, 0x4000);
  w32(o + 60, 0x200); w32(o + 92, 16); w32(o + 104, 0x1100); w32(o + 108, 80);
  b.write('.text', s); w32(s + 8, 0x3000); w32(s + 12, 0x1000);
  w32(s + 16, 0x3000); w32(s + 20, 0x200); w32(s + 36, 0xe0000060);
  let nameRva = 0x1600;
  imports.forEach(([dll, names], i) => {
    const lookup = 0x1200 + i * 0x40, target = iat(i, names[0]) - 0x400000;
    w32(raw(0x1100 + i * 20), lookup); w32(raw(0x110c + i * 20), 0x1500 + i * 0x20);
    w32(raw(0x1110 + i * 20), target); b.write(dll + '\0', raw(0x1500 + i * 0x20));
    names.forEach((name, j) => {
      w32(raw(lookup + j * 4), nameRva); w32(raw(target + j * 4), nameRva);
      b.write(name + '\0', raw(nameRva + 2)); nameRva += 0x30;
    });
  });
  b[0x200] = 0xc3;
  return b;
}

(async () => {
  const file = process.env.CRT_ISNAN_TEST_WASM || require('node:path').join(__dirname, '../build/wine-assembly.wasm');
  const prebuiltModule = await WebAssembly.compile(fs.readFileSync(file));
  const h = await bootRenderHarness({ prebuiltModule, fonts: 'none' }), e = h.exports;
  try {
    const pe = fixture(); new Uint8Array(h.memory.buffer).set(pe, e.get_staging());
    assert.equal(e.load_pe(pe.length) >>> 0, 0x401000);
    const word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return [...b]; };
    const put = (p, bytes) => bytes.forEach((v, i) => e.guest_write8(p + i, v));
    const arena = e.guest_alloc(0x6000) >>> 0; assert(arena);
    const record = arena + 0x200, wrapper = arena + 0x400, stack = arena + 0x5000;
    let checks = 0;
    function check(dll, bits, expected, coreWrapper = false) {
      const lo = Number(bits & 0xffffffffn), hi = Number(bits >> 32n);
      const label = `${dll} ${bits.toString(16)} ${coreWrapper ? 'Core wrapper' : 'direct'}`;
      const code = [];
      for (const [op, val] of [[0xbb, 0x12345678], [0xbe, 0x23456789], [0xbf, 0x3456789a], [0xbd, 0x456789ab]])
        code.push(op, ...word(val));
      code.push(0x68, ...word(hi), 0x68, ...word(lo),
        0x89, 0x25, ...word(record), 0xff, 0x15, ...word(iat(dll, '_isnan')),
        0x89, 0x25, ...word(record + 4));
      for (const [modrm, offset] of [[0x1d, 8], [0x35, 12], [0x3d, 16], [0x2d, 20]])
        code.push(0x89, modrm, ...word(record + offset));
      // The observed Core caller normalizes exactly 1 to true after cleanup.
      code.push(0x83, 0xc4, 8);
      if (coreWrapper) code.push(0x48, 0xf7, 0xd8, 0x1b, 0xc0, 0x40);
      code.push(0xc3); put(wrapper, code);
      put(stack - 16, Buffer.alloc(32, 0xa5)); e.guest_write32(stack, 0);
      e.set_esp(stack); e.set_eip(wrapper);
      for (let i = 0; i < 100 && e.get_eip(); i++) e.run(10000);
      assert.equal(e.get_eip(), 0, label + ' returns');
      assert.equal(e.get_eax(), expected, label + ' integer result');
      assert.equal(e.get_esp(), stack + 4, label + ' caller stack balance');
      assert.equal(e.guest_read32(record) >>> 0, stack - 8, label + ' before CALL');
      assert.equal(e.guest_read32(record + 4) >>> 0, stack - 8, label + ' cdecl leaves both words');
      assert.deepEqual([8, 12, 16, 20].map(n => e.guest_read32(record + n) >>> 0),
        [0x12345678, 0x23456789, 0x3456789a, 0x456789ab], label + ' nonvolatiles');
      assert.equal(e.guest_read32(stack - 8) >>> 0, lo, label + ' low payload unchanged');
      assert.equal(e.guest_read32(stack - 4) >>> 0, hi, label + ' high payload unchanged');
      assert.equal(e.guest_read32(stack - 16) >>> 0, 0xa5a5a5a5, label + ' stack lower guard');
      assert.equal(e.guest_read32(stack + 4) >>> 0, 0xa5a5a5a5, label + ' stack upper guard');
      checks++;
    }
    // Raw literals avoid JS Number NaN canonicalization, especially sNaNs.
    const cases = [0n, 1n, 0x000fffffffffffffn, 0x0010000000000000n,
      0x3ff0000000000000n, 0x400921fb54442d18n, 0x7fefffffffffffffn,
      0x7ff0000000000000n, // actual observed argument: positive infinity
      0x7ff0000000000001n, 0x7ff0000100000000n, 0x7ff7ffffffffffffn,
      0x7ff8000000000000n, 0x7ff8000000000001n, 0x7fffffffffffffffn];
    // Every fraction bit independently distinguishes NaN from infinity.
    for (let i = 0n; i < 52n; i++) cases.push(0x7ff0000000000000n | (1n << i));
    for (const dll of [0, 1]) for (const sign of [0n, 0x8000000000000000n]) {
      for (const bits of cases) {
        const nan = bits > 0x7ff0000000000000n ? 1 : 0;
        check(dll, bits | sign, nan); check(dll, bits | sign, nan, true);
      }
      // Every finite exponent, with a nonzero fraction, must remain false.
      for (let exponent = 0n; exponent < 0x7ffn; exponent++)
        check(dll, sign | (exponent << 52n) | 0x8000000000001n, 0);
    }
    console.log(`PASS _isnan: ${checks} actual MSVCRT/CRTDLL IAT calls; IEEE raw payloads, Core normalization, cdecl and nonvolatiles`);
  } finally { h.renderer?.destroy?.(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

