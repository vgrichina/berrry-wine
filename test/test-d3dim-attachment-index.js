#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const { compileSrcWasm } = require('./compile-src');
const { bootRenderHarness } = require('./render-helper');

const exportsWat = String.raw`
  (global $test_z_visits (mut i32) (i32.const 0))
  (func (export "test_visits") (result i32) (global.get $test_z_visits))
  (func (export "test_draw_ddraw") (result i32)
    (global.set $DX_VTBL_DDRAW (i32.const 0x51000000))
    (global.set $DX_VTBL_DDSURF2 (i32.const 0x52000000))
    (call $dx_create_com_obj (i32.const 1) (global.get $DX_VTBL_DDRAW)))
  (func (export "test_unrelated")
    (drop (call $dx_alloc (i32.const 1))))
  (func (export "test_surface") (param $dd i32) (param $desc i32) (param $out i32) (result i32)
    (i32.store offset=16 (global.get $reg_base) (i32.const 0x30000))
    (call $handle_IDirectDraw_CreateSurface (local.get $dd) (local.get $desc) (local.get $out)
      (i32.const 0) (i32.const 0) (i32.const 0))
    (i32.load (global.get $reg_base)))
  (func (export "test_attach") (param $parent i32) (param $child i32)
    (i32.store offset=16 (global.get $reg_base) (i32.const 0x30000))
    (call $handle_IDirectDrawSurface_AddAttachedSurface (local.get $parent) (local.get $child)
      (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0)))
  (func (export "test_detach") (param $parent i32) (param $child i32) (result i32)
    (call $dx_surface_delete_attached (local.get $parent) (i32.const 0) (local.get $child)))
  (func (export "test_release") (param $surface i32) (result i32)
    (call $dx_surface_release (local.get $surface)))
  (func (export "test_find_z") (param $target i32) (result i32)
    (global.set $test_z_visits (i32.const 0))
    (call $d3dim_attached_zbuffer (call $dx_from_this (local.get $target))))
  (func (export "test_entry") (param $surface i32) (result i32)
    (call $dx_from_this (local.get $surface)))
`;

async function main() {
  const wasm = new WebAssembly.Module(compileSrcWasm((file, source) => {
    if (file === '09ab-handlers-d3dim-core.wat') {
      const loop = '(loop $attached_scan';
      assert(source.includes(loop));
      return source.replaceAll(loop, loop + String.raw`
        (global.set $test_z_visits (i32.add (global.get $test_z_visits) (i32.const 1)))`);
    }
    if (file === '13-exports.wat') return source + '\n' + exportsWat;
  }));
  const { exports: e } = await bootRenderHarness({ fonts: 'none', prebuiltModule: wasm });
  const dd = e.test_draw_ddraw();
  const desc = e.guest_alloc(256);
  const out = desc + 128;
  function surface(size, depth = false) {
    for (let i = 0; i < 108; i += 4) e.guest_write32(desc + i, 0);
    for (const [i, val] of [[0, 108], [4, 0x1007], [8, size], [12, size],
      [72, 32], [76, depth ? 0x400 : 0x40], [84, depth ? 16 : 32],
      [88, depth ? 0x0000ffff : 0xff0000], [92, depth ? 0 : 0xff00],
      [96, depth ? 0 : 0xff], [104, depth ? 0x20000 : 0x2840]]) {
      e.guest_write32(desc + i, val);
    }
    assert.equal(e.test_surface(dd, desc, out), 0);
    return e.guest_read32(out);
  }
  function depthIs(target, depth, maxVisits) {
    assert.equal(e.test_find_z(target) >>> 0, depth ? e.test_entry(depth) >>> 0 : 0);
    assert(e.test_visits() <= maxVisits, 'depth lookup must visit only children of this target');
  }
  const a = surface(16), b = surface(16), color = surface(16), wrongSize = surface(8, true);
  for (let i = 0; i < 1024; i++) e.test_unrelated();
  const first = surface(16, true), second = surface(16, true);
  depthIs(a, 0, 1);
  e.test_attach(a, color);
  e.test_attach(a, wrongSize);
  e.test_attach(a, second);
  e.test_attach(a, first);
  depthIs(a, first, 3);
  e.test_attach(b, first);
  depthIs(a, second, 3);
  depthIs(b, first, 1);
  assert.equal(e.test_detach(b, first), 0);
  depthIs(b, 0, 1);
  assert.equal(e.test_release(second), 1);
  assert.equal(e.test_detach(a, second), 0);
  depthIs(a, 0, 3);
  assert.equal(e.test_detach(a, 0), 0);
  depthIs(a, 0, 1);
  console.log('PASS D3DIM depth lookup is bounded by the target’s children and preserves attachment order and lifetime');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
