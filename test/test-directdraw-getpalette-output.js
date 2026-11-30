#!/usr/bin/env node
'use strict';

// Microsoft documents GetPalette's output, successful AddRef, and INVALIDPARAMS:
// https://learn.microsoft.com/en-us/windows/win32/api/ddraw/nf-ddraw-idirectdrawsurface7-getpalette
// https://learn.microsoft.com/en-us/windows/win32/directdraw/directdraw-return-codes
// Malformed guest mappings and rejection atomicity are emulator contracts;
// this test does not assert native Windows fault/parameter precedence.
const assert = require('assert/strict');
const crypto = require('crypto');
const { bootRenderHarness } = require('./render-helper');
const { REGIONS } = require('../lib/region-map.generated');

const calls = {
  create: ['IDirectDraw_CreateSurface', 4],
  palette: ['IDirectDraw_CreatePalette', 5],
  attach: ['IDirectDrawSurface_SetPalette', 2],
  get: ['IDirectDrawSurface_GetPalette', 2],
  release: ['IDirectDrawPalette_Release', 1],
  entries: ['IDirectDrawPalette_GetEntries', 5],
};
const extraWat = Object.entries(calls).map(([name, [handler, argc]]) => `
(func (export "po_${name}") ${Array.from({ length: argc }, (_, i) => `(param $a${i} i32)`).join(' ')} (result i32)
 (i32.store offset=16 (global.get $reg_base) (i32.const 0x30000))
 (call $handle_${handler} ${Array.from({ length: 6 }, (_, i) => i < argc ? `(local.get $a${i})` : '(i32.const 0)').join(' ')})
 (i32.load (global.get $reg_base)))`).join('\n') + String.raw`
(func (export "po_seed") (result i32)
 (global.set $DX_VTBL_DDRAW (i32.const 0x51000000))
 (global.set $DX_VTBL_DDSURF2 (i32.const 0x52000000))
 (global.set $DX_VTBL_DDPAL (i32.const 0x53000000))
 (call $dx_create_com_obj (i32.const 1) (global.get $DX_VTBL_DDRAW)))
(func (export "po_refs") (param $p i32) (result i32)
 (load.field DxObject refcount (call $dx_from_this (local.get $p))))
(func (export "po_bits") (param $p i32) (result i32)
 (load.field DxObject misc1 (call $dx_from_this (local.get $p))))
(func (export "po_type") (param $p i32) (result i32)
 (load.field DxObject type (call $dx_from_this (local.get $p))))
(func (export "po_aux") (param $s i32) (result i32)
 (call $dx_get_wrapper_for_vtbl (call $dx_slot_of (call $dx_from_this (local.get $s)))
  (i32.const 0x54000000)))
(export "po_mapped" (func $guest_addr_mapped))
`;

(async () => {
  const h = await bootRenderHarness({ extraWat, fonts: 'none' }), e = h.exports;
  const bytes = new Uint8Array(h.memory.buffer), checks = [];
  function check(name, actual, expected) {
    try { assert.deepEqual(actual, expected); checks.push({ name, pass: true }); }
    catch { checks.push({ name, pass: false, actual, expected }); }
  }
  const dd = e.po_seed(), desc = 0x410000, out = 0x410200, input = 0x411000;
  const surface = () => {
    for (let i = 0; i < 128; i += 4) e.guest_write32(desc + i, 0);
    for (const [offset, value] of [[0, 108], [4, 0x1007], [8, 8], [12, 8],
      [72, 32], [76, 0x60], [84, 8], [104, 0x40]]) e.guest_write32(desc + offset, value);
    assert.equal(e.po_create(dd, desc, out, 0), 0);
    return e.guest_read32(out) >>> 0;
  };
  const attached = surface(), fallback = surface(), aux = e.po_aux(attached);
  for (let i = 0; i < 256; i++) e.guest_write32(input + i * 4, 0x00332211 + i);
  assert.equal(e.po_palette(dd, 4, input, out, 0), 0);
  const palette = e.guest_read32(out) >>> 0;
  assert.equal(e.po_attach(attached, palette), 0);
  assert.equal(e.po_refs(palette), 2);
  for (const p of [0x30000000, 0x31000000, 0x30001000])
    assert(e.test_virtual_map_commit(p, 4096));
  assert.notEqual(e.guest_to_wasm(0x30000000) + 4096, e.guest_to_wasm(0x30001000));
  assert.equal(e.po_mapped(0x30002000), 0);
  assert.equal(e.po_mapped(0x32000000), 0);
  if (process.argv.includes('--fault-unmapped')) e.set_fault_unmapped(1);
  const hash = data => crypto.createHash('sha256').update(data).digest('hex');
  const state = () => ({
    refs: e.po_refs(palette), display: e.get_dx_primary_pal_wa(),
    regions: Object.entries(REGIONS).filter(([n]) => /^DX_|^HEAP_SHARED$|^HEAP_ARENAS$/.test(n))
      .map(([n, r]) => [n, hash(bytes.subarray(r.base, r.base + r.size))]),
    sentinel: hash(bytes.subarray(0, 256)),
    partial: hash(bytes.subarray(e.guest_to_wasm(0x30001ff9), e.guest_to_wasm(0x30001ff9) + 7)),
    yield: e.get_yield_reason(),
  });
  function valid(s, mode, p, label) {
    e.guest_write32(p, 0xdeadbeef);
    const refs = e.po_refs(palette);
    check(label + ' HRESULT', e.po_get(s, p) >>> 0, mode === 'none' ? 0x8876023c : 0);
    check(label + ' stdcall', e.get_esp(), 0x3000c);
    const fetched = e.guest_read32(p) >>> 0;
    if (mode === 'none') { check(label + ' null palette', fetched, 0); return; }
    if (mode === 'attached') {
      check(label + ' identity', fetched, palette);
      check(label + ' AddRef once', e.po_refs(palette), refs + 1);
      check(label + ' Release fetched', e.po_release(fetched), refs);
    } else {
      check(label + ' wrapper type', e.po_type(fetched), 3);
      check(label + ' wrapper refs', e.po_refs(fetched), 1);
      check(label + ' display data identity', e.po_bits(fetched), e.po_bits(palette));
      check(label + ' GetEntries', e.po_entries(fetched, 0, 0, 1, out + 16), 0);
      check(label + ' display color', e.guest_read32(out + 16) >>> 0, 0x00332211);
      check(label + ' Release wrapper', e.po_release(fetched), 0);
      check(label + ' retired wrapper', e.po_type(fetched), 0);
    }
    check(label + ' attached references balanced', e.po_refs(palette), refs);
  }
  for (const [s, mode] of [[attached, 'attached'], [aux, 'attached'], [fallback, 'fallback'], [fallback, 'none']]) {
    e.test_dx_set_primary_palette_wa(mode === 'fallback' ? e.po_bits(palette) : 0);
    for (const p of [0, 0x32000000, 0x30001ffd, 0x30001ffe, 0x30001fff, 0xfffffffd, 0xfffffffe, 0xffffffff]) {
      const label = `${mode}/${s} output 0x${p.toString(16)}`;
      for (let i = 0; i < 7; i++) e.guest_write8(0x30001ff9 + i, 0xa5);
      const before = state();
      check(label + ' rejected', e.po_get(s, p) >>> 0, 0x80070057);
      check(label + ' stdcall', e.get_esp(), 0x3000c);
      check(label + ' no mutation or allocation', state(), before);
      // Balance baseline's erroneous AddRef so every pointer reproduces independently.
      if (mode === 'attached' && e.po_refs(palette) > before.refs) e.po_release(palette);
      valid(s, mode, out, label + ' later valid');
    }
    for (const p of [0x30000ffd, 0x30000ffe, 0x30000fff]) valid(s, mode, p, mode + ' physically split');
  }
  e.test_dx_set_primary_palette_wa(0);
  assert.equal(e.po_attach(attached, 0), 0);
  check('detach releases attachment', e.po_refs(palette), 1);
  check('caller final Release retires palette', e.po_release(palette), 0);
  console.log(JSON.stringify({ passed: checks.filter(c => c.pass).length, total: checks.length, checks }, null, 2));
  assert(checks.every(c => c.pass), 'GetPalette output and COM lifetime');
  console.log('PASS test-directdraw-getpalette-output');
})().catch(err => { console.error(err); process.exitCode = 1; });
