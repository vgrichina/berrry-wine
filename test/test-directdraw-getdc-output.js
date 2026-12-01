#!/usr/bin/env node
'use strict';

// Microsoft documents INVALIDPARAMS and GetDC's internal lock lifetime:
// https://learn.microsoft.com/en-us/windows/win32/api/ddraw/nf-ddraw-idirectdrawsurface7-getdc
// https://learn.microsoft.com/en-us/windows/win32/api/ddraw/nf-ddraw-idirectdrawsurface7-releasedc
// Failure atomicity and malformed guest mappings are emulator regressions,
// not a claim about native Windows fault/parameter precedence.
const assert = require('assert/strict');
const crypto = require('crypto');
const { bootGpsDevice } = require('./helpers/d3dim-gps-device');
const { REGIONS } = require('../lib/region-map.generated');

const extraWat = String.raw`
(func (export "out_getdc") (param $s i32) (param $p i32) (result i32)
 (i32.store offset=16 (global.get $reg_base) (i32.const 0x30000))
 (call $handle_IDirectDrawSurface_GetDC (local.get $s) (local.get $p)
  (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))
 (i32.load (global.get $reg_base)))
(func (export "out_releasedc") (param $s i32) (param $dc i32) (result i32)
 (call $handle_IDirectDrawSurface_ReleaseDC (local.get $s) (local.get $dc)
  (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))
 (i32.load (global.get $reg_base)))
(func (export "out_lock") (param $s i32) (param $desc i32) (result i32)
 (call $handle_IDirectDrawSurface_Lock (local.get $s) (i32.const 0) (local.get $desc)
  (i32.const 1) (i32.const 0) (i32.const 0))
 (i32.load (global.get $reg_base)))
(func (export "out_unlock") (param $s i32) (result i32)
 (call $handle_IDirectDrawSurface_Unlock (local.get $s) (i32.const 0)
  (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))
 (i32.load (global.get $reg_base)))
(func (export "out_release") (param $s i32) (result i32)
 (call $handle_IDirectDrawSurface_Release (local.get $s) (i32.const 0)
  (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))
 (i32.load (global.get $reg_base)))
(func (export "out_state") (param $s i32) (result i32)
 (call $vbdd_draw_state_ptr (call $dx_from_this (local.get $s))))
(func (export "out_locks") (param $s i32) (result i32)
 (call $dx_surface_locks (call $dx_from_this (local.get $s))))
(func (export "out_aux") (param $s i32) (result i32)
 (call $dx_get_wrapper_for_vtbl (call $dx_slot_of (call $dx_from_this (local.get $s)))
  (i32.const 0x53000000)))
(export "out_mapped" (func $guest_addr_mapped))
(func (export "out_other") (result i32)
 (call $dx_create_com_obj (i32.const 1) (global.get $DX_VTBL_DDRAW)))
(func (export "out_gpu") (result i32) (i32.load offset=8 (global.get $D3DIM_GPS)))
`;

(async () => {
  const g = await bootGpsDevice({ extraWat }), { e, h, m } = g;
  const bytes = new Uint8Array(h.memory.buffer);
  const digest = b => crypto.createHash('sha256').update(b).digest('hex');
  const span = (p, n) => digest(bytes.subarray(p, p + n));
  const checks = [];
  function check(name, actual, expected) {
    try { assert.deepEqual(actual, expected); checks.push({ name, pass: true }); }
    catch { checks.push({ name, pass: false, actual, expected }); }
  }
  const out = e.guest_alloc(4), desc = e.guest_alloc(124);
  // Two guest pages separated in physical backing; a third page is absent.
  for (const p of [0x30000000, 0x31000000, 0x30001000])
    assert(e.test_virtual_map_commit(p, 4096));
  assert.notEqual(e.guest_to_wasm(0x30000000) + 4096, e.guest_to_wasm(0x30001000));
  assert.equal(e.out_mapped(0x30002000), 0);
  assert.equal(e.out_mapped(0x32000000), 0);
  if (process.argv.includes('--fault-unmapped')) e.set_fault_unmapped(1);
  const invalid = [0, 0x32000000, 0x30001ffd, 0x30001ffe, 0x30001fff, 0xffffffff];
  function snapshot(s) {
    const state = e.out_state(s), pb = e.out_gpu();
    return {
      entry: span(g.entry(s), 32), state, stateBytes: state ? span(state, 36) : null,
      locks: e.out_locks(s), pixels: span(g.dib(s), g.pitch(s) * g.height(s)),
      dcUsed: e.gdi_dc_state_used(), presentations: [...h.gdi.surfacePresentations.keys()],
      gdi: Object.entries(REGIONS).filter(([n]) => /^GDI_DC_|^HEAP_SHARED$|^HEAP_ARENAS$/.test(n))
        .map(([n, r]) => [n, span(r.base, r.size)]),
      gpu: pb ? span(pb, 23360) : null, stats: g.stats(), kicks: g.kicks.n,
      yieldReason: e.get_yield_reason(),
    };
  }
  function lifecycle(s, label, p = out) {
    check(label + ' valid GetDC', e.out_getdc(s, p) >>> 0, 0);
    const dc = e.guest_read32(p) >>> 0;
    check(label + ' published HDC', dc, 0x200000 + (g.entry(s) - REGIONS.DX_OBJECTS.base) / 32);
    check(label + ' ReleaseDC', e.out_releasedc(s, dc) >>> 0, 0);
    check(label + ' DC lock removed', e.out_locks(s), 0);
    g.w32(desc, 108);
    check(label + ' later Lock', e.out_lock(s, desc) >>> 0, 0);
    check(label + ' later Unlock', e.out_unlock(s) >>> 0, 0);
    check(label + ' no remaining lock', e.out_locks(s), 0);
  }
  for (const gpu of [false, true]) {
    const s = g.surface(16, 16, { caps: gpu ? 0x6040 : 0x840 });
    let dirty = () => {};
    if (gpu) {
      const dev = g.device(s);
      for (const [r, v] of [[7, 0], [22, 1], [27, 0]]) e.gd_rs(dev, r, v);
      for (const [t, v] of [[1, 2], [2, 0], [4, 2], [5, 0]]) e.gd_tss(dev, 0, t, v);
      const vb = e.guest_alloc(256);
      g.vertices(vb, [[0, 0], [16, 0], [0, 16]].map(([x, y]) => [x, y, .5, 1, 0xffff0000]));
      dirty = () => {
        const draws = g.stat(0);
        e.gd_draw(dev, 4, vb, 3);
        assert.equal(g.stat(0), draws + 1, 'fixture produces GPU-owned pixels');
      };
    }
    for (const p of invalid) {
      dirty();
      const label = `${gpu ? 'GPU dirty' : 'system memory'} output 0x${p.toString(16)}`;
      g.w32(0x30001ff9, 0xa5a5a5a5);
      e.guest_write8(0x30001ffd, 0xa5); e.guest_write8(0x30001ffe, 0xa5); e.guest_write8(0x30001fff, 0xa5);
      const before = snapshot(s);
      check(label + ' HRESULT', e.out_getdc(s, p) >>> 0, 0x80070057);
      check(label + ' stdcall', e.get_esp(), 0x3000c);
      check(label + ' atomic state', snapshot(s), before);
      check(label + ' mapped output prefix untouched', span(e.guest_to_wasm(0x30001ff9), 7), digest(Buffer.alloc(7, 0xa5)));
      lifecycle(s, label);
      // Allows the baseline to expose every bad pointer independently.
      if (e.out_locks(s)) e.out_releasedc(s, 0x200000 + (g.entry(s) - REGIONS.DX_OBJECTS.base) / 32);
    }
    for (const p of [0x30000ffd, 0x30000ffe, 0x30000fff]) lifecycle(s, 'mapped split output', p);
    const aux = e.out_aux(s) >>> 0;
    lifecycle(aux, 'registered interface view');
  }
  const s = g.surface(8, 8), fake = e.guest_alloc(8), other = e.out_other();
  g.w32(fake, e.guest_read32(s)); g.w32(fake + 4, e.guest_read32(s + 4));
  const slot = e.guest_read32(s + 4);
  for (const receiver of [0, 0xdeadbeef, 0xffffffff, s + 1, fake, other]) {
    g.w32(out, 0xdeadbeef);
    const before = snapshot(s);
    check('invalid receiver HRESULT ' + receiver, e.out_getdc(receiver, out) >>> 0, 0x88760082);
    check('invalid receiver output', e.guest_read32(out) >>> 0, 0xdeadbeef);
    check('invalid receiver atomic', snapshot(s), before);
  }
  g.w32(s + 4, 0xffffffff);
  check('corrupt slot rejected', e.out_getdc(s, out) >>> 0, 0x88760082);
  g.w32(s + 4, slot);
  lifecycle(s, 'receiver checks preserve live surface');
  e.out_release(s);
  check('retired receiver rejected', e.out_getdc(s, out) >>> 0, 0x88760082);
  console.log(JSON.stringify({ passed: checks.filter(c => c.pass).length, total: checks.length, checks }, null, 2));
  assert(checks.every(c => c.pass), 'GetDC invalid output and receiver lifecycle');
  console.log('PASS test-directdraw-getdc-output');
})().catch(err => { console.error(err); process.exitCode = 1; });
