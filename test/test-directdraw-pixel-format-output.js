#!/usr/bin/env node
'use strict';

// Microsoft requires initialized DDPIXELFORMAT.dwSize; GetPixelFormat returns
// DD_OK, DDERR_INVALIDOBJECT or DDERR_INVALIDPARAMS. Mapping rejection and
// atomicity below are emulator safety contracts, not a Windows fault oracle.
// https://learn.microsoft.com/en-us/windows/win32/api/ddraw/ns-ddraw-ddpixelformat
// https://learn.microsoft.com/en-us/windows/win32/api/ddraw/nf-ddraw-idirectdrawsurface7-getpixelformat
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { REGIONS } = require('../lib/region-map.generated');

const extraWat = String.raw`
(func (export "pf_seed") (result i32)
 (global.set $DX_VTBL_DDRAW (i32.const 0x51000000))
 (global.set $DX_VTBL_DDSURF2 (i32.const 0x52000000))
 (call $dx_create_com_obj (i32.const 1) (global.get $DX_VTBL_DDRAW)))
(func (export "pf_create") (param $dd i32) (param $desc i32) (param $out i32) (result i32)
 (i32.store offset=16 (global.get $reg_base) (i32.const 0x30000))
 (call $handle_IDirectDraw_CreateSurface (local.get $dd) (local.get $desc) (local.get $out) (i32.const 0) (i32.const 0) (i32.const 0))
 (i32.load (global.get $reg_base)))
(func (export "pf_get") (param $obj i32) (param $out i32) (result i32)
 (i32.store offset=16 (global.get $reg_base) (i32.const 0x30000))
 (call $handle_IDirectDrawSurface_GetPixelFormat (local.get $obj) (local.get $out) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))
 (i32.load (global.get $reg_base)))
(func (export "pf_view") (param $obj i32) (param $version i32) (result i32)
 (call $dx_get_wrapper_for_vtbl (call $dx_slot_of (call $dx_from_this (local.get $obj)))
  (i32.add (i32.const 0x54000000) (local.get $version))))
(func (export "pf_release") (param $obj i32) (result i32)
 (call $dx_surface_release (local.get $obj)))
(export "pf_mapped" (func $guest_addr_mapped))
`;

(async () => {
  const h = await bootRenderHarness({ extraWat, fonts: 'none' }), e = h.exports;
  const bytes = new Uint8Array(h.memory.buffer), checks = [];
  const check = (name, actual, expected) => {
    try { assert.deepEqual(actual, expected); checks.push({ name, pass: true }); }
    catch { checks.push({ name, pass: false, actual, expected }); }
  };
  const read = (p, n) => Array.from({ length: n }, (_, i) => e.guest_read8(p + i));
  const w = (p, v) => e.guest_write32(p, v);
  const hash = data => crypto.createHash('sha256').update(data).digest('hex');
  const dd = e.pf_seed(), desc = 0x410000, out = 0x410200, pf = 0x410300;
  const formats = [
    ['indexed4', [32, 0x48, 0, 4, 0, 0, 0, 0]],
    ['indexed8', [32, 0x60, 0, 8, 0, 0, 0, 0]],
    ['rgb565', [32, 0x40, 0, 16, 0xf800, 0x7e0, 0x1f, 0]],
    ['rgb555', [32, 0x40, 0, 16, 0x7c00, 0x3e0, 0x1f, 0]],
    ['argb1555', [32, 0x41, 0, 16, 0x7c00, 0x3e0, 0x1f, 0x8000]],
    ['argb4444', [32, 0x41, 0, 16, 0xf00, 0xf0, 0xf, 0xf000]],
    ['rgb24', [32, 0x40, 0, 24, 0xff0000, 0xff00, 0xff, 0]],
    ['xrgb32', [32, 0x40, 0, 32, 0xff0000, 0xff00, 0xff, 0]],
    ['argb32', [32, 0x41, 0, 32, 0xff0000, 0xff00, 0xff, 0xff000000]],
    ...Array.from({ length: 5 }, (_, i) => [`DXT${i + 1}`, [32, 4, 0x31545844 + i * 0x1000000, 0, 0, 0, 0, 0]]),
  ];
  const surfaces = formats.map(([name, words]) => {
    for (let i = 0; i < 128; i += 4) w(desc + i, 0);
    for (const [offset, value] of [[0, 108], [4, 0x1007], [8, 8], [12, 8], [104, 0x40]]) w(desc + offset, value);
    words.forEach((v, i) => w(desc + 72 + 4 * i, v));
    assert.equal(e.pf_create(dd, desc, out), 0, name + ' public CreateSurface');
    const obj = e.guest_read32(out) >>> 0;
    const expected = Buffer.alloc(32); words.forEach((v, i) => expected.writeUInt32LE(v >>> 0, i * 4));
    return { name, obj, expected: [...expected], views: [obj, ...[2, 3, 4, 7].map(v => e.pf_view(obj, v))] };
  });
  for (const p of [0x30000000, 0x31000000, 0x30001000]) assert(e.test_virtual_map_commit(p, 4096));
  const wa0 = e.guest_to_wasm(0x30000000), wa1 = e.guest_to_wasm(0x30001000);
  assert.notEqual(wa0 + 4096, wa1, 'guest neighbor has noncontiguous physical backing');
  assert.equal(e.pf_mapped(0x30002000), 0);
  if (process.argv.includes('--fault-unmapped')) e.set_fault_unmapped(1);
  const state = () => ({
    regions: Object.entries(REGIONS).filter(([n]) => /^DX_|^COM_|^HEAP_SHARED$|^HEAP_ARENAS$|^GUEST_SPAN_SCRATCH$/.test(n))
      .map(([n, r]) => [n, hash(bytes.subarray(r.base, r.base + r.size))]),
    sentinel: hash(bytes.subarray(0, 512)),
    sparse: hash(bytes.subarray(wa0, wa0 + 8192)),
    tail: hash(bytes.subarray(wa1, wa1 + 4096)),
    output: read(pf - 8, 48), cursor: e.guest_span_cursor_bytes(), yield: e.get_yield_reason(),
  });
  function valid(s, obj, p, label) {
    for (let i = -8; i < 40; i++) e.guest_write8(p + i, 0xa5);
    w(p, 32);
    const neighbor = [...bytes.subarray(wa0 + 4096, wa0 + 4096 + 64)];
    const cursor = e.guest_span_cursor_bytes();
    check(label + ' HRESULT', e.pf_get(obj, p) >>> 0, 0);
    check(label + ' stdcall', e.get_esp(), 0x3000c);
    check(label + ' complete format', read(p, 32), s.expected);
    check(label + ' guards', [...read(p - 8, 8), ...read(p + 32, 8)], Array(16).fill(0xa5));
    check(label + ' adjacent physical allocation untouched', [...bytes.subarray(wa0 + 4096, wa0 + 4096 + 64)], neighbor);
    check(label + ' scratch balanced', e.guest_span_cursor_bytes(), cursor);
  }
  for (const s of surfaces) {
    for (const [v, obj] of s.views.entries()) {
      valid(s, obj, pf, `${s.name}/view${v} contiguous`);
      // Every split, including all three possible unaligned dwSize splits.
      for (let n = 1; n < 32; n++) valid(s, obj, 0x30001000 - n, `${s.name}/view${v} split${n}`);
    }
  }
  const s = surfaces[2];
  for (const obj of [s.obj, s.views[4]]) {
    for (const p of [0, 0x32000000, ...Array.from({ length: 31 }, (_, i) => 0x30002000 - i - 1),
      ...Array.from({ length: 31 }, (_, i) => 0x100000000 - i - 1)]) {
      // The first dword is valid for most partial cases; no early write is allowed.
      for (let i = 0; i < 64; i++) e.guest_write8(0x30001fc0 + i, 0xa5);
      if (p >= 0x30001fc0 && p <= 0x30001ffc) w(p, 32);
      const before = state(), label = `invalid output ${obj}/${p.toString(16)}`;
      check(label + ' HRESULT', e.pf_get(obj, p) >>> 0, 0x80070057);
      check(label + ' stdcall', e.get_esp(), 0x3000c);
      check(label + ' no mutation', state(), before);
    }
    for (const size of [0, 1, 4, 28, 31, 33, 108, 124, 0xffffffff]) {
      for (const p of [pf, 0x30000fff]) {
        w(p, size); const before = state();
        check(`invalid dwSize ${size}/${p} HRESULT`, e.pf_get(obj, p) >>> 0, 0x80070057);
        check(`invalid dwSize ${size}/${p} no mutation`, state(), before);
      }
    }
  }
  const stale = surfaces[0].obj;
  assert.equal(e.pf_release(stale), 0);
  // Foreign/fabricated COM wrappers, retired surfaces, misalignment and wrap.
  w(out, 0x52000000); w(out + 4, 0);
  for (const obj of [0, dd, stale, surfaces[0].views[4], s.obj + 1, out, 0x32000000, 0xffffffff]) {
    w(pf, 32); const before = state();
    check(`invalid receiver ${obj} HRESULT`, e.pf_get(obj, pf) >>> 0, 0x88760082);
    check(`invalid receiver ${obj} stdcall`, e.get_esp(), 0x3000c);
    check(`invalid receiver ${obj} no mutation`, state(), before);
  }
  valid(s, s.obj, pf, 'valid call after rejection');
  console.log(JSON.stringify({ passed: checks.filter(c => c.pass).length, total: checks.length,
    failures: checks.filter(c => !c.pass) }, null, 2));
  assert(checks.every(c => c.pass), 'GetPixelFormat safe output and format preservation');
  console.log('PASS test-directdraw-pixel-format-output');
})().catch(err => { console.error(err); process.exitCode = 1; });
