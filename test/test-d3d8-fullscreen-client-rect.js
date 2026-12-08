#!/usr/bin/env node
'use strict';
// A fullscreen Direct3D device resizes its device window to the display mode,
// and GetClientRect must follow: the client rect is USER state, recomputed
// from the new window rect, not something the renderer can leave stale. GTA
// III (RenderWare) creates a 648x476 window, creates a 640x480 fullscreen
// device on it and then refuses its 640x480 camera raster while the client
// still reads the window's pre-device size. Reset to another mode must do the
// same.
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');

const SP = 0x074ff000;
const extraWat = String.raw`
(func (export "rt_register") (param $wc i32) (param $cls i32) (result i32)
 (local $sp i32) (local.set $sp (i32.load offset=16 (global.get $reg_base)))
 (call $gs32 (i32.add (local.get $wc) (i32.const 4)) (global.get $WNDPROC_BUILTIN))
 (call $gs32 (i32.add (local.get $wc) (i32.const 36)) (local.get $cls))
 (call $handle_RegisterClassA (local.get $wc) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))
 (i32.store offset=16 (global.get $reg_base) (local.get $sp)) (i32.load (global.get $reg_base)))
(func (export "rt_create") (param $cls i32) (param $style i32) (param $cx i32) (param $cy i32) (param $sp i32) (result i32)
 (i32.store offset=16 (global.get $reg_base) (local.get $sp))
 (call $gs32 (local.get $sp) (i32.const 0))
 (call $gs32 (i32.add (local.get $sp) (i32.const 24)) (i32.const 0))
 (call $gs32 (i32.add (local.get $sp) (i32.const 28)) (local.get $cx))
 (call $gs32 (i32.add (local.get $sp) (i32.const 32)) (local.get $cy))
 (call $gs32 (i32.add (local.get $sp) (i32.const 36)) (i32.const 0))
 (call $gs32 (i32.add (local.get $sp) (i32.const 40)) (i32.const 0))
 (call $gs32 (i32.add (local.get $sp) (i32.const 44)) (global.get $image_base))
 (call $gs32 (i32.add (local.get $sp) (i32.const 48)) (i32.const 0))
 (call $handle_CreateWindowExA (i32.const 0) (local.get $cls) (i32.const 0) (local.get $style) (i32.const 0) (i32.const 0))
 (i32.load (global.get $reg_base)))
(func (export "rt_client") (param $h i32) (param $p i32)
 (local $sp i32) (local.set $sp (i32.load offset=16 (global.get $reg_base)))
 (call $handle_GetClientRect (local.get $h) (local.get $p) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))
 (i32.store offset=16 (global.get $reg_base) (local.get $sp)))
(func (export "d3d8_create") (result i32)
 (i32.store offset=16 (global.get $reg_base) (i32.const ${SP}))
 (call $handle_Direct3DCreate8 (i32.const 220) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))
 (i32.load offset=0 (global.get $reg_base)))
(func (export "d3d8_create_device") (param $hwnd i32) (param $pp i32) (param $out i32) (result i32)
 (i32.store offset=16 (global.get $reg_base) (i32.const ${SP}))
 (call $gs32 (i32.const ${SP + 0x18}) (local.get $pp))
 (call $gs32 (i32.const ${SP + 0x1c}) (local.get $out))
 (call $handle_IDirect3D8_CreateDevice (i32.const 0) (i32.const 0) (i32.const 1) (local.get $hwnd)
   (i32.const 0x20) (i32.const 0))
 (i32.load offset=0 (global.get $reg_base)))
(func (export "d3d8_reset") (param $dev i32) (param $pp i32) (result i32)
 (i32.store offset=16 (global.get $reg_base) (i32.const ${SP}))
 (call $handle_IDirect3DDevice8_Reset (local.get $dev) (local.get $pp)
   (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0)) (i32.load offset=0 (global.get $reg_base)))
`;

(async () => {
  const { exports: e } = await bootRenderHarness({ fonts: 'none', extraWat,
    beforeInstantiate: ctx => {
      ctx.d3d9GpsBackend = 'software';
      ctx.createCanvas = (w, h) => require('../lib/canvas-compat').createCanvas(w, h);
    } });
  const cls = e.guest_alloc(16) >>> 0;
  Buffer.from('FsClient\0').forEach((v, i) => e.guest_write8(cls + i, v));
  const wc = e.guest_alloc(40) >>> 0;
  for (let i = 0; i < 40; i += 4) e.guest_write32(wc + i, 0);
  assert(e.rt_register(wc, cls), 'window class registered');
  const sp = (e.guest_alloc(1024) >>> 0) + 768;
  const hwnd = e.rt_create(cls, 0x90000000 /* WS_POPUP|WS_VISIBLE */, 648, 476, sp) >>> 0;
  assert(hwnd, 'device window created');
  const rect = e.guest_alloc(16) >>> 0;
  const client = () => { e.rt_client(hwnd, rect); return [2, 3].map(i => e.guest_read32(rect + i * 4) | 0); };
  assert.deepEqual(client(), [648, 476], 'the window starts at its own size');

  assert(e.d3d8_create(), 'Direct3DCreate8');
  const pp = e.guest_alloc(64) >>> 0, out = e.guest_alloc(4) >>> 0;
  const setPP = (w, h) => {
    for (let i = 0; i < 13; i++) e.guest_write32(pp + i * 4, 0);
    e.guest_write32(pp, w); e.guest_write32(pp + 4, h);
    e.guest_write32(pp + 8, 22);      // X8R8G8B8
    e.guest_write32(pp + 12, 1);      // one back buffer
    e.guest_write32(pp + 20, 1);      // DISCARD
    e.guest_write32(pp + 24, hwnd);   // hDeviceWindow
    e.guest_write32(pp + 28, 0);      // fullscreen
    e.guest_write32(pp + 32, 1); e.guest_write32(pp + 36, 75); // D24S8 auto depth
  };
  setPP(640, 480);
  assert.equal(e.d3d8_create_device(hwnd, pp, out) >>> 0, 0, 'fullscreen CreateDevice');
  const device = e.guest_read32(out) >>> 0;
  assert(device);
  assert.deepEqual(client(), [640, 480], 'GetClientRect follows the fullscreen device window');

  setPP(800, 600);
  assert.equal(e.d3d8_reset(device, pp) >>> 0, 0, 'fullscreen Reset to another mode');
  assert.deepEqual(client(), [800, 600], 'and GetClientRect follows the reset');
  console.log('PASS  fullscreen D3D8 CreateDevice/Reset keep USER client rect in step with the device window');
})().catch(err => { console.error(err.stack || err); process.exitCode = 1; });
