#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
(async () => {
  const { exports: e } = await bootRenderHarness({ fonts: 'none', extraWat: `
    (func (export "activate_layout") (param $layout i32) (param $flags i32) (result i32)
      (i32.store offset=16 (global.get $reg_base) (i32.const 0x00300000))
      (call $handle_ActivateKeyboardLayout (local.get $layout) (local.get $flags)
        (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))
      (i32.load (global.get $reg_base)))
    (func (export "current_layout") (result i32)
      (i32.store offset=16 (global.get $reg_base) (i32.const 0x00300000))
      (call $handle_GetKeyboardLayout (i32.const 0) (i32.const 0) (i32.const 0)
        (i32.const 0) (i32.const 0) (i32.const 0))
      (i32.load (global.get $reg_base)))
  ` });
  const us = e.current_layout() >>> 0;
  assert.equal(us, 0x04090409);
  for (const handle of [0, 1, us]) for (const flags of [0, 8, 0x100, 0x108]) {
    e.test_call_SetLastError(1234);
    assert.equal(e.activate_layout(handle, flags) >>> 0, us, 'returns previous installed layout');
    assert.equal(e.get_esp() >>> 0, 0x0030000c);
    assert.equal(e.test_call_GetLastError(), 1234);
    assert.equal(e.current_layout() >>> 0, us);
  }
  for (const handle of [0x04070407, 0xdeadbeef, 0xffffffff]) {
    assert.equal(e.activate_layout(handle, 0), 0);
    assert.equal(e.test_call_GetLastError(), 87);
    assert.equal(e.get_esp() >>> 0, 0x0030000c);
    assert.equal(e.current_layout() >>> 0, us, 'failure leaves layout unchanged');
  }
  for (const flags of [1, 0x10000, 0x40000000, 0xffffffff]) {
    assert.equal(e.activate_layout(us, flags), 0);
    assert.equal(e.test_call_GetLastError(), 1004);
  }
  console.log('PASS ActivateKeyboardLayout: installed guest layout, NEXT/PREV, reorder/process selection, invalid layouts/flags, last error and stdcall');
})().catch(error => { console.error(error); process.exitCode = 1; });
