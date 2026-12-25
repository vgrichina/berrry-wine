'use strict';

// Authored PE import fixture, no game files or retained-run dependencies.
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
  for (const [i, dll, names] of [[0, 'MSVCRT.dll', ['_vsnwprintf']],
    [1, 'CRTDLL.dll', ['_vsnwprintf']]]) {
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
    const read16 = p => e.guest_read8(p) | (e.guest_read8(p + 1) << 8);
    const pe = fixture(); new Uint8Array(h.memory.buffer).set(pe, e.get_staging());
    assert.equal(e.load_pe(pe.length) >>> 0, 0x401000);
    const put = (p, b) => { for (let i = 0; i < b.length; i++) e.guest_write8(p + i, b[i]); };
    const wide = (p, s) => put(p, Buffer.from(s + '\0', 'utf16le'));
    const narrow = (p, s) => put(p, Buffer.from(s + '\0', 'latin1'));
    const u32 = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return [...b]; };
    const wordValues = values => values.flatMap(v => {
      if (typeof v === 'bigint') return [Number(v & 0xffffffffn), Number(BigInt.asUintN(64, v) >> 32n)];
      if (typeof v !== 'object') return [v >>> 0];
      const b = Buffer.alloc(8); b.writeDoubleLE(v.double); return [b.readUInt32LE(0), b.readUInt32LE(4)];
    });
    // Reserve guest data so the formatter's scratch and wrapper allocations
    // cannot alias canaries. Keep addresses odd at real guest page boundaries.
    const allocation = e.guest_alloc(0x20000) >>> 0; assert(allocation);
    const arena = (allocation + 4095) & ~4095;
    const fmtPtr = arena + 0x1000, va = arena + 0x3ffd;
    const dst = arena + 0x6ffd, record = 0x401b00, stack = 0x700000;
    const widePtr = arena + 0xaffd, narrowPtr = arena + 0xbfff, countStore = arena + 0xc100;
    let checks = 0;
    function invoke(fmt, values, count, dll = 0, output = dst, format = fmtPtr) {
      wide(fmtPtr, fmt); const words = wordValues(values);
      words.forEach((v, i) => e.guest_write32(va + i * 4, v));
      const before = Buffer.from(Array.from({ length: words.length * 4 }, (_, i) => e.guest_read8(va + i)));
      const code = [];
      for (const [op, val] of [[0xbb, 0x12345678], [0xbe, 0x23456789], [0xbf, 0x3456789a], [0xbd, 0x456789ab]])
        code.push(op, ...u32(val));
      for (const arg of [output, count, format, va].reverse()) code.push(0x68, ...u32(arg));
      code.push(0x89, 0x25, ...u32(record), 0xff, 0x15, ...u32(0x4011c0 + dll * 0x20),
        0x89, 0x25, ...u32(record + 4));
      for (const [modrm, offset] of [[0x1d, 8], [0x35, 12], [0x3d, 16], [0x2d, 20]])
        code.push(0x89, modrm, ...u32(record + offset));
      code.push(0x83, 0xc4, 16, 0xc3);
      const wrapper = e.guest_alloc(code.length) >>> 0; assert(wrapper);
      put(wrapper, code); e.guest_write32(stack, 0); e.set_esp(stack); e.set_eip(wrapper);
      for (let i = 0; i < 100 && e.get_eip(); i++) e.run(10000);
      assert.equal(e.get_eip(), 0, '_vsnwprintf returns through real name-resolved IAT');
      assert.equal(e.get_esp(), stack + 4);
      assert.equal(e.guest_read32(record), e.guest_read32(record + 4), 'cdecl caller owns four args');
      assert.deepEqual([8, 12, 16, 20].map(n => e.guest_read32(record + n) >>> 0),
        [0x12345678, 0x23456789, 0x3456789a, 0x456789ab], 'preserve nonvolatiles');
      assert.deepEqual(Buffer.from(Array.from({ length: before.length }, (_, i) => e.guest_read8(va + i))),
        before, 'va_list storage unchanged');
      return e.get_eax() | 0;
    }
    function check(fmt, values, expected, count = expected.length + 1, dll = 0) {
      const allocation = Math.max(count, expected.length + 1) * 2 + 8;
      assert(allocation < 20000, 'bounded test allocation');
      for (let i = -4; i < allocation; i++) e.guest_write8(dst + i, 0xa5);
      assert.equal(invoke(fmt, values, count, dll), expected.length > count ? -1 : expected.length,
        JSON.stringify({ fmt, count, dll }));
      const n = Math.min(count, expected.length), terminated = expected.length < count;
      const b = Buffer.from(Array.from({ length: n * 2 }, (_, i) => e.guest_read8(dst + i)));
      assert.deepEqual(b, Buffer.from(expected.slice(0, n), 'utf16le'), fmt + ' UTF-16 prefix');
      if (terminated) assert.equal(read16(dst + n * 2), 0, 'NUL only when room');
      for (let i = -4; i < 0; i++) assert.equal(e.guest_read8(dst + i), 0xa5, 'prefix canary');
      for (let i = (n + (terminated ? 1 : 0)) * 2; i < allocation; i++)
        assert.equal(e.guest_read8(dst + i), 0xa5, JSON.stringify({ fmt, count, dll, offset: i }) + ' suffix canary');
      checks++;
    }
    wide(widePtr, '\u03a9\u4e2d\ud83d\ude00'); narrow(narrowPtr, 'ANSI');
    const f = double => ({ double });
    const cases = [
      ['', [], ''], ['literal \u03a9 %% done', [], 'literal \u03a9 % done'],
      // Discovered Core.dll initializer diagnostic; argument is authored.
      ['Called %s before memory init', [widePtr], 'Called \u03a9\u4e2d\ud83d\ude00 before memory init'],
      ['%s|%S|%hs|%ls|%ws', [widePtr, narrowPtr, narrowPtr, widePtr, widePtr],
        '\u03a9\u4e2d\ud83d\ude00|ANSI|ANSI|\u03a9\u4e2d\ud83d\ude00|\u03a9\u4e2d\ud83d\ude00'],
      ['%c|%C|%hc|%lc', [0x03a9, 65, 66, 0x4e2d], '\u03a9|A|B|\u4e2d'],
      ['%c:%d', [0, 73], '\0:73'],
      ['%*.*s:%d', [8, 2, widePtr, 73], '      \u03a9\u4e2d:73'],
      ['%*.*s:%d', [-8, 2, widePtr, 73], '\u03a9\u4e2d      :73'],
      ['%.*s:%d', [-1, widePtr, 73], '\u03a9\u4e2d\ud83d\ude00:73'],
      ['%.0s:%d', [0xdeadbeef, 73], ':73'], // precision zero must not dereference
      ['%03s|%03c', [widePtr, 65], '\u03a9\u4e2d\ud83d\ude00|  A'],
      ['%.*s|%S', [3, 0, 0], '(nu|(null)'],
      ['%d|%i|%u|%x|%X|%o|%p', [-2147483648, -42, -1, 0xabcdef, 0xabcdef, 511, 0xab],
        '-2147483648|-42|4294967295|abcdef|ABCDEF|777|000000AB'],
      ['%+07d|% d|%#08x|%#.0o|%.0u', [42, 42, 0xab, 0, 0], '+000042| 42|0x0000ab|0|'],
      ['%*.*d:%d', [-8, 4, -42, 73], '-0042   :73'],
      ['%hd|%hu|%ld|%I64d|%I64u|%I64X|%d', [0x8001, -1, -2147483648,
        -9223372036854775808n, 18446744073709551615n, 0x123456789abcdef0n, 73],
        '-32767|65535|-2147483648|-9223372036854775808|18446744073709551615|123456789ABCDEF0|73'],
      ['%f|%d', [f(1.25), 73], '1.250000|73'],
      ['%*.*f|%d', [-10, 3, f(0.125), 73], '0.125     |73'],
      ['%+09.2lf|%.0f|%f', [f(-1.25), f(2.5), f(-0)], '-00001.25|3|-0.000000'],
      ['%.20f', [f(0.1)], '0.10000000000000000555'],
      ['%.1074f', [f(Number.MIN_VALUE)], '0.' + (5n ** 1074n).toString().padStart(1074, '0')],
      ['%.1100f', [f(1.25)], '1.25' + '0'.repeat(1098)],
      ['%.0f', [f(Number.MAX_VALUE)], BigInt(Number.MAX_VALUE).toString()],
    ];
    // Both MSVCRT and CRTDLL imports must take the actual API hash/dispatch route.
    for (const dll of [0, 1]) for (const [fmt, values, expected] of cases)
      for (const count of new Set([0, 1, Math.max(0, expected.length - 1), expected.length, expected.length + 1]))
        check(fmt, values, expected, count, dll);
    check('x'.repeat(5000), [], 'x'.repeat(5000), 3);
    check('Called %s before memory init', [widePtr], 'Called \u03a9\u4e2d\ud83d\ude00 before memory init', 4096);
    check(Array(40).fill('%d').join(','), Array.from({ length: 40 }, (_, i) => i),
      Array.from({ length: 40 }, (_, i) => i).join(','));
    check('%1000000000d', [42], ' '.repeat(20), 8);
    check('%999999999999999999999d', [42], ' '.repeat(20), 8);
    check('%*d', [-2147483648, 42], '42' + ' '.repeat(20), 8);
    check('%.*f', [2147483647, f(1.25)], '1.25' + '0'.repeat(20), 8);
    check('%.1000000000d', [42], '0'.repeat(20), 8);
    check('ab%n:%hn:%d', [countStore, countStore + 16, 73], 'ab::73');
    assert.equal(e.guest_read32(countStore), 2); assert.equal(read16(countStore + 16), 3);
    assert.equal(invoke('%d', [73], 4, 0, 0), -1, 'NULL output rejected');
    assert.equal(invoke('%d', [73], 4, 0, dst, 0), -1, 'NULL format rejected');
    assert.equal(invoke('%d', [73], 0xffffffff), -1, 'unrepresentable guest range rejected');
    console.log(`PASS ${checks} bounded wide IAT formatting cases; MSVCRT/CRTDLL resolution, stars, I64/double varargs, UTF-16, truncation/exact-fit/zero, guards and cdecl ABI`);
  } finally { if (h.hostCtx.audio?.close) h.hostCtx.audio.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
