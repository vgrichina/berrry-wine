#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
(async () => {
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none', extraWat: `
    (func (export "capacity_load") (param $module i32) (param $resource i32) (result i32)
      (call $icon_intern (local.get $module) (local.get $resource)))
    (func (export "capacity_copy") (param $icon i32) (result i32)
      (call $icon_copy_handle (local.get $icon)))
    (func (export "capacity_destroy") (param $icon i32) (result i32)
      (call $icon_destroy_handle (local.get $icon)))
    (func (export "capacity_limit") (result i32) (global.get $MAX_ICONS))
    (func (export "capacity_base") (result i32) (global.get $ICON_TABLE))
    (func (export "capacity_bytes") (result i32) (global.get $ICON_TABLE_SIZE))
  ` });
  const limit = e.capacity_limit(), base = e.capacity_base(), bytes = e.capacity_bytes();
  assert.ok(limit >= 96, 'startup must retain a toolbar and tree icon set larger than 32 resources');
  assert.equal(bytes, limit * 8, 'storage and slot limit agree');
  const view = new DataView(memory.buffer), handles = [];
  const guard = Array.from(new Uint8Array(memory.buffer, base + bytes, 16));
  for (let i = 0; i < 96; i++) {
    const handle = e.capacity_load(0x400000, i + 1) >>> 0;
    assert.ok(handle); assert.ok(!handles.includes(handle)); handles.push(handle);
    assert.equal(view.getUint32(base + i * 8, true), 0x400000);
    assert.equal(view.getUint32(base + i * 8 + 4, true), i + 1);
  }
  const copy = e.capacity_copy(handles[80]) >>> 0;
  assert.ok(copy && !handles.includes(copy), 'later resource can acquire independent ownership');
  assert.equal(e.capacity_destroy(copy), 1);
  assert.equal(e.capacity_load(0x400000, 81) >>> 0, handles[80], 'copy destruction leaves shared resource intact');
  for (let i = 96; i < limit; i++) assert.ok(e.capacity_load(0x400000, i + 1));
  assert.equal(e.capacity_load(0x400000, limit + 1), 0, 'full bounded table refuses a new resource');
  assert.equal(e.capacity_load(0x400000, 1) >>> 0, handles[0], 'full table still interns an existing resource');
  assert.equal(e.capacity_load(0x500000, 1), 0, 'same resource in another module needs a separate slot');
  assert.deepEqual(Array.from(new Uint8Array(memory.buffer, base + bytes, 16)), guard, 'no write beyond table');
  console.log('PASS icon resource capacity: 96 distinct keys, independent copy lifetime, complete bounded exhaustion, duplicate lookup and guard bytes');
})().catch(error => { console.error(error); process.exitCode = 1; });
