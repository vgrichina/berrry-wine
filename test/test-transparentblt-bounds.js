#!/usr/bin/env node
'use strict';

// Contract: https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-transparentblt
// Tiny public DIBs with huge integer scaling. All setup,
// transfers and readbacks use GetProcAddress thunks and production dispatch.
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
const RegionMap = require('../lib/region-map.generated');
const apiTable = require('../src/api_table.json');

(async () => {
  const prebuiltModule = process.env.TRANSPARENTBLT_TEST_MODULE
    ? new WebAssembly.Module(require('node:zlib').gunzipSync(require('node:fs').readFileSync(process.env.TRANSPARENTBLT_TEST_MODULE))) : null;
  const { exports: e, memory } = await bootRenderHarness({
    prebuiltModule, fonts: 'none', width: 8, height: 8
  });
  const thunkBase = (0x400000 + RegionMap.BASE.THUNK_BASE - RegionMap.GUEST_BASE) >>> 0;
  e.init_thread(1, 0x400000, 0, 0, thunkBase, thunkBase, 0, 0); e.heap_init(0x800000); e.set_api_log(0);
  const mem = new Uint8Array(memory.buffer), dv = new DataView(memory.buffer);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); return p; };
  const wa = p => e.guest_to_wasm(p) >>> 0;
  const str = s => { const p = alloc(s.length + 1); Buffer.from(s + '\0').forEach((b, i) => e.guest_write8(p + i, b)); return p; };
  const frame = alloc(256), stack = frame + 64, regs = e.uop_reg_base() >>> 0;
  const entries = new Map();
  let calls = 0, cases = 0;
  const observations = [];
  // Seed the loader's normal two-DWORD import descriptor for GetProcAddress
  // only. Every tested GDI entry is then discovered by that public API,
  // including TransparentBlt; no synthetic TransparentBlt entry is installed.
  const lookup = apiTable.find(r => r.name === 'GetProcAddress');
  e.guest_write32(thunkBase, str('GetProcAddress') - 0x400000);
  e.guest_write32(thunkBase + 4, lookup.id);
  e.sync_thunk_state(thunkBase + 8, 1); e.seal_thunks();
  entries.set('GetProcAddress', { thunk: thunkBase, nargs: 2 });
  e.set_esp(stack); const gdi = e.test_call_GetModuleHandleA(str('GDI32.DLL')) >>> 0; assert(gdi);
  e.set_esp(stack); const msimg = e.test_call_GetModuleHandleA(str('MSIMG32.DLL')) >>> 0; assert(msimg);
  for (const name of ['TransparentBlt', 'CreateDIBSection', 'CreateCompatibleDC', 'SelectObject',
    'CombineRgn', 'GetDIBits', 'DeleteDC', 'DeleteObject', 'CreateRectRgn', 'SelectClipRgn', 'SetStretchBltMode',
    'SetViewportOrgEx', 'SetWindowOrgEx', 'SetMapMode', 'SetWindowExtEx', 'SetViewportExtEx']) {
    e.set_esp(stack);
    const thunk = call('GetProcAddress', [name === 'TransparentBlt' ? msimg : gdi, str(name)]) >>> 0;
    assert(thunk, name + ' public lookup');
    const row = apiTable.find(r => r.name === name);
    assert.equal(e.guest_read32(thunk + 4), row.id, name + ' thunk identity');
    assert.equal(row.convention, 'stdcall');
    entries.set(name, { thunk, nargs: row.nargs });
  }
  assert.equal(entries.get('TransparentBlt').nargs, 11);
  function call(name, args) {
    const { thunk, nargs } = entries.get(name); assert.equal(args.length, nargs);
    mem.fill(0x6d, wa(frame), wa(frame) + 256);
    e.guest_write32(stack, 0x12345678);
    args.forEach((v, i) => e.guest_write32(stack + 4 + i * 4, v));
    const before = mem.slice(wa(frame), wa(frame) + 256);
    const seed = [0x81234567, 0x12345678, 0x23456789, 0x3456789a, stack, 0x456789ab, 0x56789abc, 0x6789abc];
    seed.forEach((v, i) => dv.setUint32(regs + i * 4, v, true));
    // Enter the real guest thunk through the interpreter, including its
    // normal return-address restoration. One block services exactly one API.
    e.set_eip(thunk); e.run(1); calls++;
    assert.equal(e.get_esp() >>> 0, stack + 4 + nargs * 4, name + ' stdcall ESP');
    assert.equal(e.get_eip() >>> 0, 0x12345678, name + ' thunk return EIP');
    assert.equal(e.get_last_run_halt(), 1, name + ' finite block budget');
    for (const i of [1, 2, 3, 5, 6, 7]) assert.equal(dv.getUint32(regs + i * 4, true), seed[i], name + ' register');
    assert.deepEqual(mem.slice(wa(frame), wa(frame) + 256), before, name + ' guarded stack');
    return e.get_eax() >>> 0;
  }
  const info = alloc(40), pp = alloc(4), output = alloc(6 * 6 * 4 + 32);
  function header(bpp = 32) {
    mem.fill(0, wa(info), wa(info) + 40);
    for (const [off, value] of [[0, 40], [4, 6], [8, -6], [12, (bpp << 16) | 1]]) e.guest_write32(info + off, value);
  }
  function surface(bpp = 32) {
    header(bpp);
    const bmp = call('CreateDIBSection', [0, info, 0, pp, 0, 0]); assert(bmp);
    const bits = e.guest_read32(pp) >>> 0; assert(bits);
    const dc = call('CreateCompatibleDC', [0]); assert(dc);
    const old = call('SelectObject', [dc, bmp]); assert(old);
    return { bmp, bits, dc, old, bpp, stride: bpp === 32 ? 24 : 20 };
  }
  // DIB DWORDs are AARRGGBB; unequal R/B and nontrivial alpha catch swapped
  // COLORREF keys, alpha-as-transparency and alpha destruction.
  const colors = { Q: 0x7f18395a, A: 0x11375b9d, K: 0xa1c527e3,
    B: 0x52e39147, C: 0xf125a76b, '.': 0x6a284e72 };
  const key = 0xe327c5; // COLORREF for K, independent of its alpha.
  const blank = ['......', '......', '......', '......', '......', '......'];
  const small = ['QQQQQQ', 'QAKQQQ', 'QBCQQQ', 'QQQQQQ', 'QQQQQQ', 'QQQQQQ'];
  const large = ['QQQQQQ', 'QAAKKQ', 'QAAKKQ', 'QBBCCQ', 'QBBCCQ', 'QQQQQQ'];
  function put(s, rows) {
    mem.fill(0x9b, wa(s.bits), wa(s.bits) + s.stride * 6);
    rows.forEach((row, y) => [...row].forEach((c, x) => {
      const p = s.bits + y * s.stride + x * (s.bpp / 8), color = colors[c];
      for (let i = 0; i < s.bpp / 8; i++) e.guest_write8(p + i, color >>> (8 * i));
    }));
  }
  function read(s) {
    header(); mem.fill(0xd7, wa(output), wa(output) + 176);
    // GetDIBits requires the bitmap to be deselected.
    assert(call('SelectObject', [s.dc, s.old]));
    assert.equal(call('GetDIBits', [s.dc, s.bmp, 0, 6, output + 16, info, 0]), 6);
    assert(call('SelectObject', [s.dc, s.bmp]));
    assert(mem.slice(wa(output), wa(output) + 16).every(b => b === 0xd7));
    assert(mem.slice(wa(output) + 160, wa(output) + 176).every(b => b === 0xd7));
    return Array.from({ length: 36 }, (_, i) => e.guest_read32(output + 16 + i * 4) >>> 0);
  }
  const src = surface(), dst = surface();
  function grid(label, rows, expectedColors = colors) {
    const expected = rows.flatMap(row => [...row].map(c => expectedColors[c] >>> 0));
    // GetDIBits' BI_RGB conversion normalizes its reserved high byte. Check
    // its literal RGB grid and independently check the caller-visible DIB
    // storage, including copied alpha and untouched destination alpha.
    const dibits = read(dst).map(c => c & 0xffffff);
    const raw = Array.from({ length: 36 }, (_, i) => e.guest_read32(dst.bits + i * 4) >>> 0);
    assert.deepEqual(dibits, expected.map(c => c & 0xffffff), label);
    assert.deepEqual(raw, expected, label + ' raw alpha');
    observations.push({ label, literal: rows, expected, dibits, raw });
  }
  function check(label, dims, expected, { input = small, transparent = key, clip = null, mode = 3, result = 1,
    source = src, expectedColors = colors, setup = () => {}, teardown = () => {} } = {}) {
    put(source, input); put(dst, blank);
    const guarded = mem.slice(wa(source.bits), wa(source.bits) + source.stride * 6);
    call('SetStretchBltMode', [dst.dc, mode]);
    let region = 0;
    if (clip) { region = call('CreateRectRgn', clip); assert(region); assert(call('SelectClipRgn', [dst.dc, region])); }
    setup();
    const [dx, dy, dw, dh, sx, sy, sw, sh] = dims;
    assert.equal(call('TransparentBlt', [dst.dc, dx, dy, dw, dh, source.dc, sx, sy, sw, sh, transparent]), result, label);
    teardown();
    assert.deepEqual(mem.slice(wa(source.bits), wa(source.bits) + source.stride * 6), guarded, label + ' complete guarded source');
    grid(label, expected, expectedColors);
    if (region) { call('SelectClipRgn', [dst.dc, 0]); assert(call('DeleteObject', [region])); }
    cases++; console.log('PASS ' + label);
  }

  const patterned = ['AKBCQA', 'BCQAKB', 'CQAKBC', 'QAKBCQ', 'AKBCQA', 'BCQAKB'];
  function expected(dims, input, transparent, clip) {
    const [dx, dy, dw, dh, sx, sy, sw, sh] = dims;
    return Array.from({length: 6}, (_, y) => Array.from({length: 6}, (_, x) => {
      const ix = BigInt(x) - BigInt(dx), iy = BigInt(y) - BigInt(dy);
      if (ix < 0n || iy < 0n || ix >= BigInt(dw) || iy >= BigInt(dh) ||
          (clip && (x < clip[0] || y < clip[1] || x >= clip[2] || y >= clip[3]))) return '.';
      const c = input[sy + Number(iy * BigInt(sh) / BigInt(dh))][sx + Number(ix * BigInt(sw) / BigInt(dw))];
      return transparent === key && c === 'K' ? '.' : c;
    }).join(''));
  }
  check('ordinary integer scale control', [-1, -1, 12, 12, 0, 0, 6, 6],
    expected([-1,-1,12,12,0,0,6,6], patterned, key), {input: patterned});
  console.log('ordinary control passed; valid huge public TransparentBlt next');
  check('INTMAX destination with one source pixel', [0,0,2147483647,2147483647,1,1,1,1],
    ['AAAAAA','AAAAAA','AAAAAA','AAAAAA','AAAAAA','AAAAAA']);
  if (!process.env.TRANSPARENTBLT_BOUNDS_BASELINE) {
    for (const source of [src, surface(24)]) {
      for (const clip of [null, [1,1,5,4], [0,0,0,0]]) for (const transparent of [key, 0x102030]) {
        for (const dims of [
          [0,0,2147483646,2147483646,0,0,6,6],
          [-1048576,-1048576,1048578,1048578,0,0,6,6],
          [-524289,-524289,1048578,1048578,0,0,6,6],
          [1,2,2147483646,2147483646,0,0,6,6],
          [100,100,2147483646,2147483646,0,0,6,6],
          [-3,-2,12,18,0,0,6,6], [0,0,6,6,0,0,6,6], [0,0,3,3,0,0,6,6],
          [0,0,1048576,1048576,1,1,1,1], [0,0,1048577,1048577,1,1,1,1]
        ]) check('bounded scale '+JSON.stringify({dims,clip,transparent,bpp:source.bpp}), dims,
          expected(dims, patterned, transparent, clip), {input:patterned, source, clip, transparent,
            expectedColors: source.bpp === 24 ? Object.fromEntries(Object.entries(colors).map(([k,v]) => [k,k === '.' ? v : v & 0xffffff])) : colors});
      }
      if (source !== src) { call('SelectObject',[source.dc,source.old]); assert(call('DeleteDC',[source.dc])); assert(call('DeleteObject',[source.bmp])); }
    }
    for (const dims of [[0,0,-12,12,0,0,6,6], [0,0,12,12,0,0,-6,6],
      [0,0,0,12,0,0,6,6], [0,0,1048577,12,0,0,6,6], [0,0,12,12,1,0,6,6], [0,0,2147483647,12,1,0,2147483647,6],
      [0,0,12,2147483647,0,1,6,2147483647]])
      check('no-write rejected '+dims, dims, blank, {result:0});
    check('HALFTONE no-write huge', [0,0,2147483646,2147483646,0,0,6,6], blank, {mode:4,result:0});

    const outer = call('CreateRectRgn',[0,0,6,6]), hole = call('CreateRectRgn',[2,2,4,4]);
    assert(call('CombineRgn',[outer,outer,hole,4]));
    check('huge complex clip hole', [0,0,2147483647,2147483647,1,1,1,1],
      ['AAAAAA','AAAAAA','AA..AA','AA..AA','AAAAAA','AAAAAA'], {
        setup: () => assert(call('SelectClipRgn',[dst.dc,outer])),
        teardown: () => assert(call('SelectClipRgn',[dst.dc,0]))
      });
    assert(call('DeleteObject',[outer])); assert(call('DeleteObject',[hole]));
    put(dst, patterned); const alias = mem.slice(wa(dst.bits), wa(dst.bits)+144);
    assert.equal(call('TransparentBlt',[dst.dc,0,0,2147483646,2147483646,dst.dc,0,0,6,6,key]),0);
    assert.deepEqual(mem.slice(wa(dst.bits),wa(dst.bits)+144),alias);
  }
  for (const s of [src,dst]) { call('SelectObject',[s.dc,s.old]); assert(call('DeleteDC',[s.dc])); assert(call('DeleteObject',[s.bmp])); }
  console.log(JSON.stringify({cases,publicCalls:calls,result:'PASS'}));
})().catch(error => { console.error(error); process.exitCode=1; });
