#!/usr/bin/env node
'use strict';
// A Direct3D device must still be created when GDI bitmaps have used up the
// 63 MB DIB arena: its back buffer then takes heap storage. Karoshi (Game
// Maker 7) reached CreateDevice with 242 contiguous pages free, a 640x480
// back buffer needs 300, and the game stopped on "Failed to initialize
// drawing surfaces". Reset takes the same path; Release returns the block to
// the allocator it came from and leaves the arena as it was.
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');

const SP = 0x074ff000;
const setSp = `(i32.store offset=16 (global.get $reg_base) (i32.const ${SP}))`;
const Z = n => '(i32.const 0) '.repeat(n);
const eax = '(i32.load offset=0 (global.get $reg_base))';
const extraWat = String.raw`
(func (export "t_dib") (param $n i32) (result i32) (call $dib_alloc (local.get $n)))
(func (export "t_heap") (result i32) (i32.sub (global.get $heap_stat_allocs) (global.get $heap_stat_frees)))
(func (export "t_rt_flags") (param $dev i32) (result i32)
 (load.field DxObject flags (call $d3ddev_rt_entry (local.get $dev))))
(func (export "t_rt_wa") (param $dev i32) (result i32)
 (load.field DxObject misc1 (call $d3ddev_rt_entry (local.get $dev))))
(func (export "t_d3d8") (result i32) ${setSp} (call $handle_Direct3DCreate8 (i32.const 220) ${Z(5)}) ${eax})
(func (export "t_create") (param $pp i32) (param $out i32) (result i32) ${setSp}
 (call $gs32 (i32.const ${SP + 0x18}) (local.get $pp)) (call $gs32 (i32.const ${SP + 0x1c}) (local.get $out))
 (call $handle_IDirect3D8_CreateDevice (i32.const 0) (i32.const 0) (i32.const 1) (i32.const 0) (i32.const 0x20) (i32.const 0)) ${eax})
(func (export "t_reset") (param $dev i32) (param $pp i32) (result i32) ${setSp}
 (call $handle_IDirect3DDevice8_Reset (local.get $dev) (local.get $pp) ${Z(4)}) ${eax})
(func (export "t_release") (param $dev i32) (result i32) ${setSp}
 (call $handle_IDirect3DDevice9_Release (local.get $dev) ${Z(5)}) ${eax})
`;

(async () => {
  const { exports: e } = await bootRenderHarness({ fonts: 'none', extraWat,
    beforeInstantiate: ctx => {
      ctx.d3d9GpsBackend = 'software';
      ctx.createCanvas = (w, h) => require('../lib/canvas-compat').createCanvas(w, h);
    } });
  e.init_dx_com_thunks();
  assert(e.t_d3d8(), 'Direct3DCreate8');
  const pp = e.guest_alloc(64) >>> 0, out = e.guest_alloc(4) >>> 0;
  const setPP = (w, h) => {
    for (let i = 0; i < 13; i++) e.guest_write32(pp + i * 4, 0);
    [[0, w], [4, h], [8, 22 /* X8R8G8B8 */], [12, 1], [20, 1 /* DISCARD */], [28, 1 /* windowed */]]
      .forEach(([o, v]) => e.guest_write32(pp + o, v));
  };
  const create = () => {
    e.guest_write32(out, 0xdeadbeef); setPP(640, 480);
    assert.equal(e.t_create(pp, out) >>> 0, 0, 'CreateDevice');
    return e.guest_read32(out) >>> 0;
  };

  // With room in the arena the back buffer stays there.
  let dev = create();
  assert.equal(e.t_rt_flags(dev) & 0x400, 0, 'an ordinary device keeps arena storage');
  assert.equal(e.t_release(dev), 0);
  // Heap blocks one create/reset/release cycle leaves behind with room free.
  const cycle = () => {
    const before = e.t_heap();
    dev = create(); setPP(800, 600);
    assert.equal(e.t_reset(dev, pp) >>> 0, 0, 'Reset');
    assert.equal(e.t_release(dev), 0);
    return e.t_heap() - before;
  };
  const kept = [cycle(), cycle(), cycle()];
  console.log('blocks kept per cycle with a free arena:', kept.join());

  // Leave holes smaller than one back buffer, as Karoshi does.
  while (e.t_dib(1 << 20)) { /* 1 MB blocks */ }
  while (e.t_dib(242 * 4096)) { /* no run of 242 pages left */ }
  assert(e.gdi_dib_arena_stat(2) < 300, 'no run fits 640x480x4');
  const used = e.gdi_dib_arena_stat(0);

  for (let i = 0; i < 3; i++) {
    const heap = e.t_heap();
    dev = create();
    assert(e.t_rt_flags(dev) & 0x400, 'the back buffer is heap-owned');
    assert(e.t_rt_wa(dev) >>> 0, 'and has addressable pixels');
    setPP(800, 600);
    assert.equal(e.t_reset(dev, pp) >>> 0, 0, 'Reset with a full arena');
    assert(e.t_rt_flags(dev) & 0x400, 'the new back buffer is heap-owned too');
    assert.equal(e.t_release(dev), 0, 'Release');
    assert.equal(e.gdi_dib_arena_stat(0), used, 'the arena is untouched');
    assert.equal(e.t_heap() - heap, kept[2], 'heap-owned back buffers are freed');
  }
  console.log('PASS  D3D8 CreateDevice/Reset/Release with the DIB arena full');
})().catch(err => { console.error(err.stack || err); process.exitCode = 1; });
