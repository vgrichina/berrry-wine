'use strict';

// Original-free PE fixture: real MSVCRT/CRTDLL IATs, x86 cdecl callers and
// production local calendar (including SetLocalTime). No test-only WAT exports.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');
process.env.TZ = 'America/Los_Angeles';
const imports = [
  ['MSVCRT.dll', ['_strdate', '_strtime', '_errno']],
  ['CRTDLL.dll', ['_strdate', '_strtime', '_errno']],
  ['kernel32.dll', ['SetLocalTime', 'GetLocalTime', 'GetSystemTime',
    'SetLastError', 'GetLastError', 'VirtualAlloc']],
];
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
  const file = process.env.CRT_DATE_TEST_WASM || require('node:path').join(__dirname, '../build/wine-assembly.wasm');
  const prebuiltModule = await WebAssembly.compile(fs.readFileSync(file));
  let now = Date.UTC(1999, 0, 1, 0, 1, 2), clockCalls = 0, failClock = false, corruptClock = false;
  const h = await bootRenderHarness({ prebuiltModule, fonts: 'none', beforeInstantiate(ctx, host) {
    ctx.wallNowMs = () => now;
    ctx.guestNowMs = () => 987654321; // elapsed ticks must not drive dates
    const wall = host.wall_clock;
    host.wall_clock = (out, kind) => {
      if (kind === 1) {
        clockCalls++;
        if (failClock) return 0;
      }
      const ret = wall(out, kind);
      if (kind === 1 && corruptClock) new Uint8Array(ctx.getMemory()).fill(0xff, out, out + 16);
      return ret;
    };
  }});
  const e = h.exports;
  try {
    const pe = fixture(); new Uint8Array(h.memory.buffer).set(pe, e.get_staging());
    assert.equal(e.load_pe(pe.length) >>> 0, 0x401000);
    const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
    const put = (p, bytes) => bytes.forEach((v, i) => e.guest_write8(p + i, v));
    const word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return [...b]; };
    const arena = e.guest_alloc(0x5000) >>> 0; assert(arena);
    const output = arena + 0x101, input = arena + 0x200, clockOut = arena + 0x240;
    const record = arena + 0x300, stack = arena + 0x4000;
    let checks = 0;
    function call(dll, name, args) {
      const code = [];
      for (const [op, val] of [[0xbb, 0x12345678], [0xbe, 0x23456789], [0xbf, 0x3456789a], [0xbd, 0x456789ab]])
        code.push(op, ...word(val));
      for (const arg of [...args].reverse()) code.push(0x68, ...word(arg));
      code.push(0x89, 0x25, ...word(record), 0xff, 0x15, ...word(iat(dll, name)),
        0x89, 0x25, ...word(record + 4));
      for (const [modrm, offset] of [[0x1d, 8], [0x35, 12], [0x3d, 16], [0x2d, 20]])
        code.push(0x89, modrm, ...word(record + offset));
      if (dll !== 2 && args.length) code.push(0x83, 0xc4, args.length * 4);
      code.push(0xc3);
      const wrapper = e.guest_alloc(code.length) >>> 0; assert(wrapper);
      put(wrapper, code); e.guest_write32(stack, 0); e.set_esp(stack); e.set_eip(wrapper);
      for (let i = 0; i < 100 && e.get_eip(); i++) e.run(10000);
      assert.equal(e.get_eip(), 0, name + ' actual IAT return');
      assert.equal(e.get_esp(), stack + 4, name + ' balanced caller stack');
      assert.equal(e.guest_read32(record + 4) >>> 0,
        (e.guest_read32(record) + (dll === 2 ? args.length * 4 : 0)) >>> 0, name + ' cdecl/stdcall ABI');
      assert.deepEqual([8, 12, 16, 20].map(n => e.guest_read32(record + n) >>> 0),
        [0x12345678, 0x23456789, 0x3456789a, 0x456789ab], name + ' nonvolatiles');
      checks++;
      return e.get_eax() >>> 0;
    }
    const api = (name, args = []) => call(2, name, args);
    const errno = call(0, '_errno', []); assert(errno);
    function check(dll, name, expected, out = output) {
      put(out - 4, Buffer.alloc(17, 0xa5)); e.guest_write32(errno, 777);
      api('SetLastError', [12345]); const before = clockCalls;
      assert.equal(call(dll, name, [out]), out);
      assert.equal(clockCalls - before, 1, 'one coherent local calendar read');
      assert.deepEqual(read(out, 9), Buffer.from(expected + '\0'));
      assert.deepEqual(read(out - 4, 4), Buffer.alloc(4, 0xa5), 'prefix guard');
      assert.deepEqual(read(out + 9, 4), Buffer.alloc(4, 0xa5), 'suffix guard');
      assert.equal(e.guest_read32(errno), 777, 'success preserves errno');
      assert.equal(api('GetLastError'), 12345, 'CRT preserves Win32 last error');
    }
    // UTC has crossed the year boundary while local time is still 1998.
    for (const dll of [0, 1]) {
      check(dll, '_strdate', '12/31/98'); check(dll, '_strtime', '16:01:02');
      assert.equal(call(dll, '_errno', []), errno, 'shared CRT errno');
    }
    function setLocal(y, mo, d, h, m, s, ms = 0) {
      [y, mo, 65535, d, h, m, s, ms].forEach((n, i) => put(input + i * 2, [n & 255, n >>> 8]));
      assert.equal(api('SetLocalTime', [input]), 1);
      // The established SetLocalTime contract uses the OLD instant's bias.
      // A second call settles a change between standard and daylight time.
      assert.equal(api('SetLocalTime', [input]), 1);
      api('GetLocalTime', [clockOut]);
      assert.deepEqual(Array.from({ length: 8 }, (_, i) => read(clockOut, 16).readUInt16LE(i * 2)).filter((_, i) => i !== 2),
        [y, mo, d, h, m, s, ms]);
    }
    for (const [year, month, day, dateAfter] of [[1999, 12, 31, '01/01/00'],
      [2000, 2, 28, '02/29/00'], [2000, 2, 29, '03/01/00'],
      [2001, 2, 28, '03/01/01'], [2099, 12, 31, '01/01/00']]) {
      setLocal(year, month, day, 23, 59, 59, 999);
      for (const dll of [0, 1]) {
        check(dll, '_strdate', `${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')}/${String(year % 100).padStart(2, '0')}`);
        check(dll, '_strtime', '23:59:59');
      }
      now++;
      for (const dll of [0, 1]) { check(dll, '_strdate', dateAfter); check(dll, '_strtime', '00:00:00'); }
    }
    // Sparse output crosses nonadjacent linear pages, at every possible split.
    const page = api('VirtualAlloc', [0, 8192, 0x2000, 4]); assert(page);
    assert.equal(api('VirtualAlloc', [page, 4096, 0x1000, 4]), page);
    assert(api('VirtualAlloc', [0, 4096, 0x3000, 4]));
    assert.equal(api('VirtualAlloc', [page + 4096, 4096, 0x1000, 4]), page + 4096);
    assert.notEqual(e.guest_to_wasm(page + 4096), e.guest_to_wasm(page) + 4096);
    setLocal(2000, 6, 7, 5, 4, 3);
    for (let split = 1; split <= 8; split++) for (const dll of [0, 1]) {
      check(dll, '_strdate', '06/07/00', page + 4096 - split);
      check(dll, '_strtime', '05:04:03', page + 4096 - split);
    }
    for (const dll of [0, 1]) for (const name of ['_strdate', '_strtime']) {
      for (const bad of [0, 0xfffffff8, 0xffffffff]) {
        e.guest_write32(errno, 777); const before = clockCalls;
        assert.equal(call(dll, name, [bad]), name === '_strdate' ? 0xffffffff : 0);
        assert.equal(e.guest_read32(errno), 22); assert.equal(clockCalls, before, 'invalid pointer rejected before clock');
      }
      for (const failure of ['host', 'invalid']) {
        failClock = failure === 'host'; corruptClock = failure === 'invalid';
        put(output - 4, Buffer.alloc(17, 0xa5)); e.guest_write32(errno, 777);
        assert.equal(call(dll, name, [output]), name === '_strdate' ? 0xffffffff : 0);
        assert.equal(e.guest_read32(errno), 5); assert.deepEqual(read(output - 4, 17), Buffer.alloc(17, 0xa5));
        failClock = corruptClock = false;
      }
    }
    console.log(`PASS CRT date/time: ${checks} actual IAT calls; local calendar, rollover, sparse guards, errors and cdecl`);
  } finally { h.renderer?.destroy?.(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
