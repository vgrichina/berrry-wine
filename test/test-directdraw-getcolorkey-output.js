#!/usr/bin/env node
'use strict';

// Malformed receiver/output rejection and precedence are emulator safety policy.
// Native Windows malformed-pointer precedence is unmeasured; no Wine oracle.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { REGIONS } = require('../lib/region-map.generated');

const extraWat = String.raw`
(func (export "ck_seed") (result i32)
 (global.set $DX_VTBL_DDRAW (i32.const 0x51000000))
 (global.set $DX_VTBL_DDSURF2 (i32.const 0x52000000))
 (call $dx_create_com_obj (i32.const 1) (global.get $DX_VTBL_DDRAW)))
(func (export "ck_create") (param $dd i32) (param $desc i32) (param $out i32) (result i32)
 (call $handle_IDirectDraw_CreateSurface (local.get $dd) (local.get $desc) (local.get $out)
  (i32.const 0) (i32.const 0) (i32.const 0))
 (i32.load (global.get $reg_base)))
(func (export "ck_view") (param $s i32) (param $v i32) (result i32)
 (call $dx_get_wrapper_for_vtbl (call $dx_slot_of (call $dx_from_this (local.get $s)))
  (i32.add (i32.const 0x54000000) (local.get $v))))
(func (export "ck_get") (param $s i32) (param $f i32) (param $p i32) (result i32)
 (i32.store offset=16 (global.get $reg_base) (i32.const 0x30000))
 (call $handle_IDirectDrawSurface_GetColorKey (local.get $s) (local.get $f) (local.get $p)
  (i32.const 0) (i32.const 0) (i32.const 0))
 (i32.load (global.get $reg_base)))
(func (export "ck_set") (param $s i32) (param $f i32) (param $p i32) (result i32)
 (call $handle_IDirectDrawSurface_SetColorKey (local.get $s) (local.get $f) (local.get $p)
  (i32.const 0) (i32.const 0) (i32.const 0))
 (i32.load (global.get $reg_base)))
(export "ck_release" (func $dx_surface_release))
(export "ck_mapped" (func $guest_addr_mapped))
`;

(async () => {
  const h = await bootRenderHarness({ extraWat, fonts: 'none' }), e = h.exports;
  const bytes = new Uint8Array(h.memory.buffer), checks = [];
  const hash = b => crypto.createHash('sha256').update(b).digest('hex');
  const check = (name, actual, expected) => {
    try { assert.deepEqual(actual, expected); checks.push({ name, pass: true }); }
    catch { checks.push({ name, pass: false, actual, expected }); }
  };
  const get = (s, f, p) => {
    try { return e.ck_get(s, f, p) >>> 0; }
    catch (err) { return { trap: String(err) }; }
  };
  const read = (p, n) => Array.from({ length: n }, (_, i) => e.guest_read8(p + i));
  const w = (p, v) => e.guest_write32(p, v);
  const dd = e.ck_seed(), desc = 0x410000, out = 0x410200, key = 0x410300, fake = 0x410400;
  const surfaces = [8, 16, 32].map(bpp => {
    for (let i = 0; i < 128; i += 4) w(desc + i, 0);
    for (const [o, v] of [[0, 108], [4, 0x1007], [8, 8], [12, 8], [72, 32],
      [76, bpp === 8 ? 0x60 : 0x40], [84, bpp], [88, bpp === 16 ? 0xf800 : 0xff0000],
      [92, bpp === 16 ? 0x7e0 : 0xff00], [96, bpp === 16 ? 0x1f : 0xff], [104, 0x40]]) w(desc + o, v);
    assert.equal(e.ck_create(dd, desc, out), 0);
    const obj = e.guest_read32(out) >>> 0;
    return { obj, bpp, views: [obj, ...[2, 3, 4, 7].map(v => e.ck_view(obj, v))] };
  });
  for (const p of [0x30000000, 0x31000000, 0x30001000]) assert(e.test_virtual_map_commit(p, 4096));
  const wa0 = e.guest_to_wasm(0x30000000), wa1 = e.guest_to_wasm(0x30001000);
  assert.notEqual(wa0 + 4096, wa1, 'neighboring guest pages have noncontiguous backing');
  assert.equal(e.ck_mapped(0x30002000), 0);
  assert.equal(e.ck_mapped(0x32000000), 0);
  if (process.argv.includes('--fault-unmapped')) e.set_fault_unmapped(1);
  const state = () => ({
    regions: Object.entries(REGIONS).filter(([n]) => /^DX_|^COM_|^HEAP_SHARED$|^HEAP_ARENAS$|^GUEST_SPAN_SCRATCH$/.test(n))
      .map(([n, r]) => [n, hash(bytes.subarray(r.base, r.base + r.size))]),
    sentinel: hash(bytes.subarray(0, 512)), sparse: hash(bytes.subarray(wa0, wa0 + 8192)),
    tail: hash(bytes.subarray(wa1, wa1 + 4096)), output: read(out - 8, 24),
    cursor: e.guest_span_cursor_bytes(), yield: e.get_yield_reason(),
  });
  function valid(obj, f, p, expected, label) {
    for (let i = -8; i < 16; i++) e.guest_write8(p + i, 0xa5);
    const before = state(), neighbor = hash(bytes.subarray(wa0 + 4096, wa0 + 8192));
    check(label + ' HRESULT', get(obj, f, p), expected ? 0 : 0x887600d7);
    check(label + ' stdcall', e.get_esp(), 0x30010);
    check(label + ' low/high or unchanged no-key', [e.guest_read32(p) >>> 0, e.guest_read32(p + 4) >>> 0], expected || [0xa5a5a5a5, 0xa5a5a5a5]);
    check(label + ' guards', [...read(p - 8, 8), ...read(p + 8, 8)], Array(16).fill(0xa5));
    check(label + ' physical neighbor', hash(bytes.subarray(wa0 + 4096, wa0 + 8192)), neighbor);
    const after = state();
    check(label + ' no object/heap mutation', after.regions, before.regions);
    check(label + ' no fault/scratch', [after.yield, after.cursor, after.sentinel], [before.yield, before.cursor, before.sentinel]);
  }
  for (const s of surfaces) {
    for (const obj of s.views) for (const f of [2, 8]) valid(obj, f, out, null, `${s.bpp} unkeyed ${obj}/${f}`);
    const mask = s.bpp === 8 ? 0xff : s.bpp === 16 ? 0xffff : 0xffffffff;
    const src = [0x12345612 & mask, 0x23456734 & mask].map(v => v >>> 0);
    const dst = [0x34567856 & mask, 0x45678978 & mask].map(v => v >>> 0);
    for (const [f, values] of [[9, [0x12345612, 0x23456734]], [3, [0x34567856, 0x45678978]]]) {
      w(key, values[0]); w(key + 4, values[1]); assert.equal(e.ck_set(s.obj, f, key), 0);
    }
    for (const obj of s.views) for (const [f, expected] of [[8, src], [2, dst]]) {
      for (const p of [out, ...Array.from({ length: 7 }, (_, i) => 0x30001000 - i - 1)])
        valid(obj, f, p, expected, `${s.bpp} ${obj}/${f}/${p}`);
      for (const p of [0, 0x32000000, ...Array.from({ length: 7 }, (_, i) => 0x30002000 - i - 1),
        ...Array.from({ length: 7 }, (_, i) => 0x100000000 - i - 1)]) {
        for (let i = 0; i < 32; i++) e.guest_write8(0x30001fe0 + i, 0xa5);
        const before = state(), label = `invalid output ${obj}/${f}/${p}`;
        check(label + ' HRESULT', get(obj, f, p), 0x80070057);
        check(label + ' stdcall', e.get_esp(), 0x30010);
        check(label + ' atomic', state(), before);
      }
    }
    for (const f of [0, 1, 3, 4, 9, 10, 16, 24, 0xffffffff]) {
      const before = state();
      check(`flags ${f} HRESULT`, get(s.obj, f, out), [4, 16].includes(f) ? 0x80004001 : 0x80070057);
      check(`flags ${f} atomic`, state(), before);
    }
    for (const f of [2, 8]) {
      assert.equal(e.ck_set(s.obj, f, 0), 0);
      valid(s.views[4], f, out, null, `removed ${s.bpp}/${f}`);
      const before = state();
      check(`no-key bad output ${s.bpp}/${f}`, get(s.obj, f, 0x30001ffc), 0x80070057);
      check(`no-key bad output atomic ${s.bpp}/${f}`, state(), before);
    }
    // Without COLORSPACE, SetColorKey stores a single value in both bounds.
    w(key, 0x12345678); w(key + 4, 0x87654321);
    assert.equal(e.ck_set(s.obj, 8, key), 0);
    valid(s.obj, 8, out, Array(2).fill((0x12345678 & mask) >>> 0), `single ${s.bpp}`);
  }
  const s = surfaces[2], stale = surfaces[0];
  assert.equal(e.ck_release(stale.obj), 0);
  w(fake, e.guest_read32(s.obj)); w(fake + 4, e.guest_read32(s.obj + 4));
  for (const obj of [0, dd, stale.obj, ...stale.views.slice(1), s.obj + 1, s.obj + 4, fake, 0x32000000, 0xffffffff]) {
    for (const p of [out, 0]) {
      w(out, 0xdeadbeef); w(out + 4, 0xcafef00d); const before = state();
      check(`invalid receiver ${obj}/${p}`, get(obj, 8, p), 0x88760082);
      check(`invalid receiver stdcall ${obj}/${p}`, e.get_esp(), 0x30010);
      check(`invalid receiver atomic ${obj}/${p}`, state(), before);
    }
  }
  const slot = e.guest_read32(s.obj + 4); w(s.obj + 4, 0xffffffff);
  const before = state();
  check('corrupt registered slot', get(s.obj, 8, out), 0x88760082);
  check('corrupt slot atomic', state(), before); w(s.obj + 4, slot);
  valid(s.views[4], 8, out, [0x12345678, 0x12345678], 'valid after rejections');
  console.log(JSON.stringify({ passed: checks.filter(c => c.pass).length, total: checks.length,
    failures: checks.filter(c => !c.pass) }, null, 2));
  assert(checks.every(c => c.pass), 'GetColorKey registered receiver and atomic full output');
  console.log('PASS test-directdraw-getcolorkey-output');
})().catch(err => { console.error(err); process.exitCode = 1; });
