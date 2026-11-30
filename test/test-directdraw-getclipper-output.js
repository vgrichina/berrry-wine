#!/usr/bin/env node
'use strict';

// Rejection of malformed guest receivers and output mappings is emulator safety
// policy. This test makes no claim about native Windows fault/error precedence.
const assert = require('assert/strict');
const crypto = require('crypto');
const { bootRenderHarness } = require('./render-helper');
const { REGIONS } = require('../lib/region-map.generated');

const extraWat = String.raw`
(func (export "co_surface") (result i32)
 (call $dx_create_com_obj (i32.const 2) (i32.const 0x52000000)))
(func (export "co_clipper") (result i32)
 (call $dx_create_com_obj (i32.const 10) (i32.const 0x53000000)))
(func (export "co_refs") (param $s i32) (result i32)
 (load.field DxObject refcount (call $dx_from_this (local.get $s))))
(func (export "co_release") (param $s i32) (result i32)
 (call $dx_com_release_basic (local.get $s)))
(func (export "co_release_surface") (param $s i32) (result i32)
 (call $dx_surface_release (local.get $s)))
(func (export "co_aux") (param $s i32) (result i32)
 (call $dx_get_wrapper_for_vtbl (call $dx_slot_of (call $dx_from_this (local.get $s)))
  (i32.const 0x54000000)))
(func (export "co_set") (param $s i32) (param $c i32) (result i32)
 (call $handle_IDirectDrawSurface_SetClipper (local.get $s) (local.get $c)
  (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))
 (i32.load (global.get $reg_base)))
(func (export "co_get") (param $s i32) (param $p i32) (result i32)
 (i32.store offset=16 (global.get $reg_base) (i32.const 0x30000))
 (call $handle_IDirectDrawSurface_GetClipper (local.get $s) (local.get $p)
  (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))
 (i32.load (global.get $reg_base)))
(export "co_mapped" (func $guest_addr_mapped))
`;

(async () => {
  const h = await bootRenderHarness({ extraWat, fonts: 'none' }), e = h.exports;
  const bytes = new Uint8Array(h.memory.buffer), checks = [];
  const digest = b => crypto.createHash('sha256').update(b).digest('hex');
  function check(name, actual, expected) {
    try { assert.deepEqual(actual, expected); checks.push({ name, pass: true }); }
    catch { checks.push({ name, pass: false, actual, expected }); }
  }
  // Catch baseline traps to record all independent cases; a trap is a failure.
  function get(s, p) {
    try { return e.co_get(s, p) >>> 0; }
    catch (err) { return { trap: String(err) }; }
  }
  const s = e.co_surface() >>> 0, empty = e.co_surface() >>> 0;
  const clip = e.co_clipper() >>> 0, second = e.co_clipper() >>> 0;
  const aux = e.co_aux(s) >>> 0, out = 0x410200, fake = 0x410300;
  assert.equal(e.co_set(s, clip), 0);
  assert.equal(e.co_refs(clip), 2);
  for (const p of [0x30000000, 0x31000000, 0x30001000])
    assert(e.test_virtual_map_commit(p, 4096));
  assert.notEqual(e.guest_to_wasm(0x30000000) + 4096, e.guest_to_wasm(0x30001000));
  assert.equal(e.co_mapped(0x30002000), 0);
  assert.equal(e.co_mapped(0x32000000), 0);
  if (process.argv.includes('--fault-unmapped')) e.set_fault_unmapped(1);
  const span = (p, n) => digest(bytes.subarray(p, p + n));
  const state = () => ({
    refs: e.co_refs(clip), secondRefs: e.co_refs(second), yield: e.get_yield_reason(),
    regions: Object.entries(REGIONS).filter(([n]) => /^DX_|^HEAP_SHARED$|^HEAP_ARENAS$/.test(n))
      .map(([n, r]) => [n, span(r.base, r.size)]),
    sentinel: span(0, 256),
    pages: [0x30000000, 0x31000000, 0x30001000].map(p => span(e.guest_to_wasm(p), 4096)),
  });
  function valid(receiver, attached, p, label) {
    for (let i = -2; i < 6; i++) e.guest_write8(p + i, 0xa5);
    const refs = e.co_refs(clip);
    const neighbor = span(e.guest_to_wasm(0x31000000), 4096);
    check(label + ' HRESULT', get(receiver, p), attached ? 0 : 0x88760238);
    check(label + ' stdcall', e.get_esp(), 0x3000c);
    check(label + ' output identity/null', e.guest_read32(p) >>> 0, attached ? clip : 0);
    check(label + ' guards', [-2, -1, 4, 5].map(i => e.guest_read8(p + i)), [165, 165, 165, 165]);
    check(label + ' unrelated physical page', span(e.guest_to_wasm(0x31000000), 4096), neighbor);
    check(label + ' AddRef once', e.co_refs(clip), refs + (attached ? 1 : 0));
    if (attached) check(label + ' release fetched reference', e.co_release(clip), refs);
  }
  for (const [receiver, attached] of [[s, true], [aux, true], [empty, false]]) {
    for (const p of [0, 0x32000000, 0x30001ffd, 0x30001ffe, 0x30001fff, 0xfffffffd, 0xfffffffe, 0xffffffff]) {
      const label = `${receiver} output 0x${p.toString(16)}`;
      for (let i = 0; i < 7; i++) e.guest_write8(0x30001ff9 + i, 0xa5);
      const before = state();
      check(label + ' rejected', get(receiver, p), 0x80070057);
      check(label + ' stdcall', e.get_esp(), 0x3000c);
      check(label + ' atomic output/refs/allocation', state(), before);
      // Balance baseline's erroneous AddRef so every pointer is independent.
      if (e.co_refs(clip) > before.refs) e.co_release(clip);
      valid(receiver, attached, out, label + ' later valid');
    }
    for (const p of [out, 0x30000ffd, 0x30000ffe, 0x30000fff])
      valid(receiver, attached, p, `${receiver} valid 0x${p.toString(16)}`);
  }
  e.guest_write32(fake, e.guest_read32(s));
  e.guest_write32(fake + 4, e.guest_read32(s + 4));
  for (const receiver of [0, 0xdeadbeef, 0xffffffff, s + 1, fake, clip]) {
    e.guest_write32(out, 0xdeadbeef);
    const before = state();
    check('invalid receiver HRESULT ' + receiver, get(receiver, out), 0x88760082);
    check('invalid receiver output', e.guest_read32(out) >>> 0, 0xdeadbeef);
    check('invalid receiver atomic', state(), before);
    if (e.co_refs(clip) > before.refs) e.co_release(clip);
  }
  const slot = e.guest_read32(s + 4);
  e.guest_write32(s + 4, 0xffffffff);
  const corruptBefore = state();
  check('corrupt slot rejected', get(s, out), 0x88760082);
  check('corrupt slot output untouched', e.guest_read32(out) >>> 0, 0xdeadbeef);
  check('corrupt slot atomic', state(), corruptBefore);
  e.guest_write32(s + 4, slot);
  valid(aux, true, out, 'registered view survives receiver checks');
  check('replacement succeeds', e.co_set(s, second), 0);
  check('replacement releases first attachment', e.co_refs(clip), 1);
  check('replacement owns second', e.co_refs(second), 2);
  check('detach succeeds', e.co_set(s, 0), 0);
  check('detach releases second', e.co_refs(second), 1);
  valid(aux, false, out, 'view sees detachment');
  check('reattach succeeds', e.co_set(s, clip), 0);
  check('surface final Release', e.co_release_surface(s), 0);
  check('surface final Release balances clipper', e.co_refs(clip), 1);
  for (const receiver of [s, aux]) {
    e.guest_write32(out, 0xdeadbeef);
    const before = state();
    check('retired receiver rejected ' + receiver, get(receiver, out), 0x88760082);
    check('retired output untouched', e.guest_read32(out) >>> 0, 0xdeadbeef);
    check('retired receiver atomic', state(), before);
  }
  check('caller final clipper Release', e.co_release(clip), 0);
  check('caller final second Release', e.co_release(second), 0);
  console.log(JSON.stringify({ passed: checks.filter(c => c.pass).length, total: checks.length, checks }, null, 2));
  assert(checks.every(c => c.pass), 'GetClipper output/receiver safety and ownership');
  console.log('PASS test-directdraw-getclipper-output');
})().catch(err => { console.error(err); process.exitCode = 1; });
