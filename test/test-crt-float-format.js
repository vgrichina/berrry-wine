'use strict';

// Original-free PE fixture: real x86 CALL/IAT front doors, no test WAT exports.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');

function fixture() {
  const b = Buffer.alloc(0x2200), pe = 0x80, opt = pe + 24, section = opt + 0xe0;
  const u16 = (p, v) => b.writeUInt16LE(v, p), u32 = (p, v) => b.writeUInt32LE(v, p);
  u16(0, 0x5a4d); u32(0x3c, pe); u32(pe, 0x4550); u16(pe + 4, 0x14c);
  u16(pe + 6, 1); u16(pe + 20, 0xe0); u16(pe + 22, 0x10f);
  u16(opt, 0x10b); u32(opt + 4, 0x2000); u32(opt + 16, 0x1000);
  u32(opt + 20, 0x1000); u32(opt + 28, 0x400000); u32(opt + 32, 0x1000);
  u32(opt + 36, 0x200); u32(opt + 56, 0x3000); u32(opt + 60, 0x200);
  u32(opt + 92, 16); u32(opt + 104, 0x1100); u32(opt + 108, 60);
  b.write('.text', section); u32(section + 8, 0x2000); u32(section + 12, 0x1000);
  u32(section + 16, 0x2000); u32(section + 20, 0x200); u32(section + 36, 0xe0000060);
  for (const [i, dll, names] of [[0, 'MSVCRT.dll', ['sprintf', 'vsprintf', '_vsnprintf']],
    [1, 'USER32.dll', ['wsprintfA', 'wvsprintfA']]]) {
    const lookup = 0x1180 + i * 0x20, iat = 0x11c0 + i * 0x20;
    u32(0x300 + i * 20, lookup); u32(0x30c + i * 20, 0x1240 + i * 0x20);
    u32(0x310 + i * 20, iat); b.write(dll + '\0', 0x440 + i * 0x20);
    names.forEach((name, j) => {
      const rva = 0x1300 + i * 0x100 + j * 0x30;
      u32(lookup - 0xe00 + j * 4, rva); u32(iat - 0xe00 + j * 4, rva);
      b.write(name + '\0', rva - 0xe00 + 2);
    });
  }
  b[0x200] = 0xc3;
  return b;
}

async function main() {
  const prebuiltModule = process.env.FORMAT_TEST_WASM
    ? await WebAssembly.compile(fs.readFileSync(process.env.FORMAT_TEST_WASM)) : null;
  const h = await bootRenderHarness({ prebuiltModule, fonts: 'none' }), e = h.exports;
  try {
    const pe = fixture(); new Uint8Array(h.memory.buffer).set(pe, e.get_staging());
    assert.equal(e.load_pe(pe.length) >>> 0, 0x401000);
    const put = (p, b) => { for (let i = 0; i < b.length; i++) e.guest_write8(p + i, b[i]); };
    const string = (p, s) => put(p, Buffer.from(s + '\0', 'latin1'));
    const words = values => values.flatMap(v => {
      if (typeof v !== 'object') return [v >>> 0];
      const b = Buffer.alloc(8); b.writeDoubleLE(v.double);
      return [b.readUInt32LE(0), b.readUInt32LE(4)];
    });
    const u32 = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return [...b]; };
    let checks = 0;
    function invoke(name, fmt, values, expected, count = 2048) {
      const dst = 0x402000, va = 0x401900, stack = 0x700000, code = [], record = 0x401b00;
      string(0x401800, fmt); words(values).forEach((v, i) => e.guest_write32(va + i * 4, v));
      const args = name === 'sprintf' || name === 'wsprintfA' ? [dst, 0x401800, ...words(values)] :
        name === '_vsnprintf' ? [dst, count, 0x401800, va] : [dst, 0x401800, va];
      const calleeBytes = name === 'wvsprintfA' ? args.length * 4 : 0;
      for (const [op, val] of [[0xbb, 0x12345678], [0xbe, 0x23456789], [0xbf, 0x3456789a], [0xbd, 0x456789ab]])
        code.push(op, ...u32(val));
      for (const a of args.toReversed()) code.push(0x68, ...u32(a));
      code.push(0x89, 0x25, ...u32(record), 0xff, 0x15,
        ...u32(({ sprintf: 0x4011c0, vsprintf: 0x4011c4, _vsnprintf: 0x4011c8,
          wsprintfA: 0x4011e0, wvsprintfA: 0x4011e4 })[name]), 0x89, 0x25, ...u32(record + 4));
      for (const [modrm, offset] of [[0x1d, 8], [0x35, 12], [0x3d, 16], [0x2d, 20]])
        code.push(0x89, modrm, ...u32(record + offset));
      code.push(0x81, 0xc4, ...u32(args.length * 4 - calleeBytes), 0xc3);
      const wrapper = e.guest_alloc(code.length) >>> 0;
      assert(wrapper, 'allocate a unique x86 wrapper for each call');
      put(wrapper, code); for (let i = -4; i < 2052; i++) e.guest_write8(dst + i, 0xa5);
      e.guest_write32(stack, 0); e.set_esp(stack); e.set_eip(wrapper);
      for (let i = 0; i < 100 && e.get_eip(); i++) e.run(10000);
      assert.equal(e.get_eip(), 0, name + ' returns'); assert.equal(e.get_esp(), stack + 4);
      assert.equal(e.guest_read32(record) + calleeBytes, e.guest_read32(record + 4), name + ' stack convention');
      assert.deepEqual([8, 12, 16, 20].map(n => e.guest_read32(record + n) >>> 0),
        [0x12345678, 0x23456789, 0x3456789a, 0x456789ab], name + ' nonvolatile');
      const truncated = name === '_vsnprintf' && count <= expected.length;
      assert.equal(e.get_eax() | 0, truncated ? -1 : expected.length, name + ' ' + fmt);
      const length = truncated ? count : expected.length;
      assert.equal(Buffer.from(Array.from({ length }, (_, i) => e.guest_read8(dst + i))).toString('latin1'),
        expected.slice(0, length), name + ' ' + fmt);
      assert.equal(e.guest_read8(dst + length), truncated ? 0xa5 : 0);
      assert.equal(e.guest_read8(dst - 1), 0xa5);
      assert.equal(e.guest_read8(dst + length + (truncated ? 0 : 1)), 0xa5);
      checks++;
    }
    string(0x401a00, 'Fonts\\FRIZQT__.TTF');
    const f = double => ({ double });
    const cases = [
      ...[0.015, 0.02, 1].map(x => ['%s-%d-%f|%d', [0x401a00, 0, f(x), 73], 'Fonts\\FRIZQT__.TTF-0-' + x.toFixed(6) + '|73']),
      ['%f %f %d', [f(1.25), f(-2.5), 19], '1.250000 -2.500000 19'],
      ['%d|%.3f|%s|%d', [9, f(0.125), 0x401a00, 73], '9|0.125|Fonts\\FRIZQT__.TTF|73'],
      ['%lf|%.f|% +.0f|%d', [f(0), f(-0), f(2.5), 7], '0.000000|-0|+3|7'],
      ['%f|%f|%.2f|%d', [f(Infinity), f(-Infinity), f(Infinity), 7], '1.#INF00|-1.#INF00|1.#J|7'],
      ['%.0f|%#.0f|%d', [f(1.5), f(2.5), 7], '2|3.|7'],
      ['%.2f %.2f %.2f', [f(9.999), f(1.005), f(-0.125)], '10.00 1.00 -0.13'],
      ['%+010.2f|% 8.1f|%d', [f(1.25), f(2), 7], '+000001.25|     2.0|7'],
      ['%+-010.2f|%08.2f', [f(-1.25), f(-1.25)], '-1.25     |-0001.25'],
      ['%*.*f|%d', [-10, 3, f(0.125), 73], '0.125     |73'],
      ['%.*f|%d', [-1, f(-0), 73], '-0.000000|73'],
      ['%.20f', [f(0.1)], '0.10000000000000000555'],
      ['%f|%d', [f(Number.MIN_VALUE), 73], '0.000000|73'],
      ['%.0f', [f(1e21)], '1000000000000000000000'],
      ['%.0f', [f(Number.MAX_VALUE)], BigInt(Number.MAX_VALUE).toString()],
      ['%.1074f', [f(Number.MIN_VALUE)], '0.' + (5n ** 1074n).toString().padStart(1074, '0')],
      ['%.1100f', [f(1.25)], '1.25' + '0'.repeat(1098)],
    ];
    for (const [fmt, values, expected] of cases)
      for (const name of ['sprintf', 'vsprintf', '_vsnprintf']) invoke(name, fmt, values, expected);
    for (const count of [0, 4, 8, 9]) invoke('_vsnprintf', '%f', [f(1.25)], '1.250000', count);
    // User32 has no floating conversion: preserve its existing one-word walk.
    for (const name of ['wsprintfA', 'wvsprintfA']) invoke(name, '%f|%d', [0, 73], '|73');
    console.log('PASS ' + checks + ' public IAT float/argument/ABI/guard/dialect checks');
  } finally { if (h.hostCtx.audio?.close) h.hostCtx.audio.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
