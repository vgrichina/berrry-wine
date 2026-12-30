#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');

(async () => {
  const { exports: e } = await bootRenderHarness({ fonts: 'none', extraWat: `
    (func (export "adjustment_map") (param $ga i32) (result i32)
      (call $virtual_map_commit (local.get $ga) (i32.const 4096)))
    (func (export "adjustment_call") (param $a i32) (param $b i32) (param $c i32) (result i32)
      (i32.store offset=16 (global.get $reg_base) (i32.const 0x074ff000))
      (call $handle_GetSystemTimeAdjustment (local.get $a) (local.get $b) (local.get $c)
        (i32.const 0) (i32.const 0) (i32.const 0))
      (i32.load (global.get $reg_base)))
  ` });
  const a = 0x30000000, unrelated = 0x28000000;
  for (const ga of [a, unrelated, a + 4096]) assert.equal(e.adjustment_map(ga) >>> 0, ga);
  assert.notEqual(e.guest_to_wasm(a + 4096), e.guest_to_wasm(a) + 4096);
  const read = (ga, n) => Array.from({ length: n }, (_, i) => e.guest_read8(ga + i));
  for (let split = 0; split <= 4; split++) {
    const outputs = [a + 4096 - split, a + 512, a + 1024];
    for (const p of outputs) for (let i = -1; i < 5; i++) e.guest_write8(p + i, 0xa5);
    e.test_call_SetLastError(1234);
    assert.equal(e.adjustment_call(...outputs), 1);
    assert.equal(e.get_esp() >>> 0, 0x074ff010, 'stdcall removes three arguments and return address');
    for (let i = 0; i < 3; i++) assert.deepEqual(read(outputs[i] - 1, 6),
      [0xa5, ...(i === 2 ? [1, 0, 0, 0] : [0x10, 0x27, 0, 0]), 0xa5]);
    assert.equal(e.test_call_GetLastError(), 1234, 'successful query preserves last error');
  }
  // Required outputs are checked together: failure must not partially publish.
  const outputs = [a + 32, a + 64, a + 96];
  for (let missing = 0; missing < 3; missing++) {
    for (const p of outputs) e.guest_write32(p, 0xabababab);
    const args = [...outputs]; args[missing] = 0;
    assert.equal(e.adjustment_call(...args), 0);
    assert.equal(e.test_call_GetLastError(), 87);
    for (const p of outputs) assert.equal(e.guest_read32(p) >>> 0, 0xabababab);
    assert.equal(e.get_esp() >>> 0, 0x074ff010);
  }
  assert.equal(e.adjustment_call(outputs[0], outputs[0], outputs[0]), 1);
  assert.equal(e.guest_read32(outputs[0]), 1, 'overlapping outputs are written in argument order');
  console.log('PASS GetSystemTimeAdjustment: unslewed clock, sparse DWORD crossings, canaries, NULL without partial writes, last error, stdcall and aliasing');
})().catch(error => { console.error(error); process.exitCode = 1; });
