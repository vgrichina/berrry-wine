#!/usr/bin/env node
'use strict';
// GetAdapterMonitor must return a handle USER32 accepts. Deus Ex: Invisible War
// builds its launcher's arguments from GetMonitorInfoA(GetAdapterMonitor(0)).
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');

const STACK = 0x074ff000;
const call = (name, handler, params) => `
  (func (export "${name}") (param $a i32) (param $b i32) (result i32)
    (i32.store offset=16 (global.get $reg_base) (i32.const ${STACK}))
    (call $${handler} ${params} (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))
    (i32.load offset=0 (global.get $reg_base)))`;

(async () => {
  const { exports: e } = await bootRenderHarness({ fonts: 'none', width: 800, height: 600, extraWat:
    call('mon8', 'handle_IDirect3D8_GetAdapterMonitor', '(i32.const 0) (local.get $a)')
    + call('mon9', 'handle_IDirect3D9_GetAdapterMonitor', '(i32.const 0) (local.get $a)')
    + call('info', 'handle_GetMonitorInfoA', '(local.get $a) (local.get $b)')
    + call('from_point', 'handle_MonitorFromPoint', '(local.get $a) (local.get $b)') });
  const primary = e.from_point(0, 0);
  assert(primary);
  const mi = e.guest_alloc(72);
  for (const get of ['mon8', 'mon9']) {
    assert.equal(e[get](0, 0), primary, `${get}: adapter 0 is USER32's primary monitor`);
    assert.equal(e.get_esp() >>> 0, STACK + 12, `${get}: stdcall pops this and Adapter`);
    for (let i = 0; i < 72; i++) e.guest_write8(mi + i, 0);
    e.guest_write32(mi, 72);
    assert.equal(e.info(e[get](0, 0), mi), 1, `${get}: GetMonitorInfoA accepts the handle`);
    assert.deepEqual([4, 8, 12, 16].map(o => e.guest_read32(mi + o)), [0, 0, 800, 600]);
    let device = '';
    for (let c, p = mi + 40; (c = e.guest_read8(p)); p++) device += String.fromCharCode(c);
    assert.equal(device, '\\\\.\\DISPLAY1');
    for (const absent of [1, -1]) assert.equal(e[get](absent, 0), 0, `${get}: no adapter ${absent}`);
  }
  console.log('PASS Direct3D adapter monitor');
})().catch(error => { console.error(error); process.exit(1); });
