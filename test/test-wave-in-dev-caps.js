#!/usr/bin/env node
'use strict';

const assert = require('assert');
const { bootRenderHarness } = require('./render-helper');

const extraWat = String.raw`
  (func (export "test_wave_in_get_dev_caps_w") (param $device i32) (param $caps i32) (param $cb i32) (result i64)
    (i32.store offset=16 (global.get $reg_base) (i32.const 0x00300000))
    (call $handle_waveInGetDevCapsW
      (local.get $device) (local.get $caps) (local.get $cb)
      (i32.const 0) (i32.const 0) (i32.const 0))
    (i64.or
      (i64.extend_i32_u (i32.load offset=0 (global.get $reg_base)))
      (i64.shl (i64.extend_i32_u (i32.load offset=16 (global.get $reg_base))) (i64.const 32))))
  (func (export "test_wave_message") (param $in i32) (param $h i32) (param $msg i32) (param $a i32) (param $b i32) (result i64)
    (i32.store offset=16 (global.get $reg_base) (i32.const 0x00300000))
    (if (local.get $in)
      (then (call $handle_waveInMessage (local.get $h) (local.get $msg) (local.get $a) (local.get $b) (i32.const 0) (i32.const 0)))
      (else (call $handle_waveOutMessage (local.get $h) (local.get $msg) (local.get $a) (local.get $b) (i32.const 0) (i32.const 0))))
    (i64.or
      (i64.extend_i32_u (i32.load offset=0 (global.get $reg_base)))
      (i64.shl (i64.extend_i32_u (i32.load offset=16 (global.get $reg_base))) (i64.const 32))))
`;

function utf16z(view, offset, maxChars) {
  let result = '';
  for (let i = 0; i < maxChars; i++) {
    const code = view.getUint16(offset + i * 2, true);
    if (!code) break;
    result += String.fromCharCode(code);
  }
  return result;
}

(async () => {
  const { exports: e, memory } = await bootRenderHarness({ extraWat, fonts: 'none' });
  const caps = e.guest_alloc(128) >>> 0;
  const wasmCaps = (caps - (e.get_image_base() >>> 0) + (e.get_guest_base() >>> 0)) >>> 0;
  const view = new DataView(memory.buffer);

  let result = e.test_wave_in_get_dev_caps_w(0, caps, 128);
  assert.strictEqual(Number(result & 0xffffffffn), 0, 'device zero succeeds');
  assert.strictEqual(Number(result >> 32n), 0x00300010,
    'three-argument stdcall pops return plus arguments');
  assert.strictEqual(view.getUint16(wasmCaps, true), 1, 'manufacturer id');
  assert.strictEqual(view.getUint16(wasmCaps + 2, true), 1, 'product id');
  assert.strictEqual(view.getUint32(wasmCaps + 4, true), 0x0400, 'driver version');
  assert.strictEqual(utf16z(view, wasmCaps + 8, 32), 'Microphone');
  assert.strictEqual(view.getUint32(wasmCaps + 72, true), 0x0fff, 'common PCM formats');
  assert.strictEqual(view.getUint16(wasmCaps + 76, true), 2, 'stereo capture');

  result = e.test_wave_in_get_dev_caps_w(1, caps, 128);
  assert.strictEqual(Number(result & 0xffffffffn), 2, 'only device zero exists');
  result = e.test_wave_in_get_dev_caps_w(0, caps, 79);
  assert.strictEqual(Number(result & 0xffffffffn), 0, 'short WAVEINCAPSW copies a bounded prefix');

  // DRVM_MAPPER_PREFERRED_GET, which OpenAL32 sends both mappers at start-up.
  for (const input of [1, 0]) {
    view.setUint32(wasmCaps, 0xdeadbeef, true);
    view.setUint32(wasmCaps + 4, 0xdeadbeef, true);
    result = e.test_wave_message(input, -1, 0x2015, caps, caps + 4);
    assert.strictEqual(Number(result & 0xffffffffn), 0, 'the mapper names its preferred device');
    assert.strictEqual(Number(result >> 32n), 0x00300014, 'four-argument stdcall cleanup');
    assert.strictEqual(view.getUint32(wasmCaps, true), 0, 'preferred device id');
    assert.strictEqual(view.getUint32(wasmCaps + 4, true), 0, 'preferred device flags');
    assert.strictEqual(Number(e.test_wave_message(input, -1, 0x2015, 0, caps) & 0xffffffffn), 11,
      'a NULL output is MMSYSERR_INVALPARAM');
  }
  assert.strictEqual(Number(e.test_wave_message(1, 0, 0x4000, 0, 0) & 0xffffffffn), 8,
    'the capture driver has no private messages');
  console.log('PASS waveInGetDevCapsW exposes one coherent PCM capture device');
})().catch(error => {
  console.error(error.stack || error.message);
  process.exit(1);
});
