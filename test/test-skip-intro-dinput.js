#!/usr/bin/env node
'use strict';

// The skip-intro `D<n>+<d>` trigger: d batches after the main instance's nth
// DirectInput device read (docs/skip-intro.md). GTA III's two logo-movie
// states wait for a key and present nothing (the movie would be DirectShow's,
// and we have none), so its old present-counted plan never fired and a plain
// `node test/run.js --app=gta3` sat on a blank window. Those states do read
// the DirectInput mouse once per frame, and that is what the gta3 entry now
// counts.
//
//   1. get_di_device_reads counts every GetDeviceState/GetDeviceData call,
//      whatever its result (an unacquired poll is still the game polling).
//   2. resolveSkipIntro parses D triggers and refuses D0; the gta3 entry is
//      a balanced Enter per logo on D triggers, with no present trigger.
//   3. With the owner's portable tree present (gitignored; skipped
//      otherwise), the registered plan fires all four steps and the game
//      leaves the logos: D3D presents follow.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { bootRenderHarness } = require('./render-helper');
const { APPS, resolveSkipIntro } = require('../lib/apps');

const ROOT = path.join(__dirname, '..');

const extraWat = `
  (func (export "test_di_mouse_create") (result i32)
    (local $obj i32)
    (global.set $DX_VTBL_DIDEV2 (i32.const 0x52000000))
    (local.set $obj (call $dx_create_com_obj (i32.const 7) (global.get $DX_VTBL_DIDEV2)))
    (i32.store offset=8 (call $dx_from_this (local.get $obj)) (i32.const 2))
    (i32.store offset=16 (call $dx_from_this (local.get $obj)) (i32.const 0x0700))
    (local.get $obj))
  (func (export "test_di_get_state") (param $obj i32) (param $buffer i32) (result i32)
    (i32.store offset=16 (global.get $reg_base) (i32.const 0x074ff000))
    (call $handle_IDirectInputDevice_GetDeviceState
      (local.get $obj) (i32.const 16) (local.get $buffer)
      (i32.const 0) (i32.const 0) (i32.const 0))
    (i32.load offset=0 (global.get $reg_base)))
  (func (export "test_di_get_data") (param $obj i32) (param $buffer i32) (param $count i32) (result i32)
    (i32.store offset=16 (global.get $reg_base) (i32.const 0x074ff000))
    (call $handle_IDirectInputDevice_GetDeviceData
      (local.get $obj) (i32.const 16) (local.get $buffer) (local.get $count)
      (i32.const 0) (i32.const 0))
    (i32.load offset=0 (global.get $reg_base)))
  (func (export "test_di_set_data_format") (param $obj i32) (param $format i32) (result i32)
    (i32.store offset=16 (global.get $reg_base) (i32.const 0x074ff000))
    (call $handle_IDirectInputDevice_SetDataFormat
      (local.get $obj) (local.get $format) (i32.const 0)
      (i32.const 0) (i32.const 0) (i32.const 0))
    (i32.load offset=0 (global.get $reg_base)))
  (func (export "test_di_acquire") (param $obj i32) (result i32)
    (i32.store offset=16 (global.get $reg_base) (i32.const 0x074ff000))
    (call $handle_IDirectInputDevice_Acquire
      (local.get $obj) (i32.const 0) (i32.const 0)
      (i32.const 0) (i32.const 0) (i32.const 0))
    (i32.load offset=0 (global.get $reg_base)))
`;

(async () => {
  // 2 first: it needs no module.
  const plan = resolveSkipIntro({ skipIntro: { method: 'input', why: 'Enter on the first polled logo frame',
    input: 'D1+0:keydown:13,D3+2:keyup:13,P4+0:keydown:27,90:keyup:27' } });
  assert.deepStrictEqual(plan.input, [
    { dinput: 1, delay: 0, action: 'keydown:13' },
    { dinput: 3, delay: 2, action: 'keyup:13' },
    { present: 4, delay: 0, action: 'keydown:27' },
    { batch: 90, action: 'keyup:27' },
  ]);
  for (const input of ['D0+0:keydown:13', 'D1:keydown:13', 'd1+0:keydown:13']) {
    assert.throws(() => resolveSkipIntro({ skipIntro: { method: 'input', why: 'Enter on a polled frame', input } }),
      `refused: ${input}`);
  }
  const gta = resolveSkipIntro(APPS.gta3);
  assert(gta.input.every(s => s.dinput >= 1 && s.present === undefined && s.batch === undefined),
    'gta3: every press waits for a DirectInput read (its logo states present nothing)');
  const seq = gta.input.map(s => `${s.dinput}:${s.action}`);
  assert.deepStrictEqual(seq, ['1:keydown:13', '3:keyup:13', '5:keydown:13', '7:keyup:13'],
    'gta3: one balanced Enter per logo movie, each edge on a distinct read');

  // 1. The counter.
  const { exports: wat } = await bootRenderHarness({ extraWat });
  assert.strictEqual(typeof wat.get_di_device_reads, 'function', 'get_di_device_reads is exported');
  const reads = () => wat.get_di_device_reads() >>> 0;
  const mouse = wat.test_di_mouse_create() >>> 0;
  const data = 0x00410200, count = 0x00410100, format = 0x00411000, objects = 0x00412000;
  const r0 = reads();
  assert.strictEqual(wat.test_di_get_state(mouse, data) >>> 0, 0x8007000c, 'unacquired GetDeviceState');
  wat.guest_write32(count, 1);
  assert.strictEqual(wat.test_di_get_data(mouse, data, count) >>> 0, 0x8007000c, 'unacquired GetDeviceData');
  assert.strictEqual(reads() - r0, 2, 'a refused read is still the guest polling');
  // Standard DIMOUSESTATE format, then an acquired read.
  wat.guest_write32(format, 24); wat.guest_write32(format + 4, 16); wat.guest_write32(format + 8, 2);
  wat.guest_write32(format + 12, 16); wat.guest_write32(format + 16, 7); wat.guest_write32(format + 20, objects);
  for (let i = 0; i < 7; i++) {
    wat.guest_write32(objects + i * 16, 0);
    wat.guest_write32(objects + i * 16 + 4, i < 3 ? i * 4 : i + 9);
    wat.guest_write32(objects + i * 16 + 8, i < 3 ? 0x00ffff03 : 0x00ffff0c);
    wat.guest_write32(objects + i * 16 + 12, 0);
  }
  assert.strictEqual(wat.test_di_set_data_format(mouse, format) >>> 0, 0);
  assert.strictEqual(wat.test_di_acquire(mouse) >>> 0, 0);
  const r1 = reads();
  assert.strictEqual(wat.test_di_get_state(mouse, data) >>> 0, 0, 'acquired GetDeviceState');
  assert.strictEqual(wat.test_di_get_state(mouse, data) >>> 0, 0);
  assert.strictEqual(reads() - r1, 2, 'one count per acquired read');
  assert.strictEqual(wat.test_di_set_data_format(mouse, format) >>> 0, 0x800700aa);
  assert.strictEqual(reads() - r1, 2, 'other device methods do not count');

  // 3. The real game, when the owner's tree is here.
  const exe = path.join(ROOT, APPS.gta3.exe);
  const manifest = path.join(ROOT, APPS.gta3.localFileManifest);
  if (!fs.existsSync(exe) || !fs.existsSync(manifest) || !fs.existsSync(path.join(ROOT, 'build/wine-assembly.wasm'))) {
    console.log('PASS test-skip-intro-dinput (counter + parser; GTA III run skipped: portable tree or build absent)');
    return;
  }
  const r = spawnSync(process.execPath, [path.join(ROOT, 'test/run.js'), '--app=gta3', '--no-build',
    '--quiet-api', '--quiet-blocks', '--max-batches=3000', '--max-seconds=150'],
  { cwd: ROOT, encoding: 'utf8', timeout: 240000, maxBuffer: 64 << 20 });
  assert.strictEqual(r.status, 0, `run.js exited ${r.status}\n${r.stderr}\n${(r.stdout || '').slice(-3000)}`);
  const out = r.stdout;
  const fired = [...out.matchAll(/\[skip-intro\] dinput read #(\d+) at batch (\d+): (\S+)/g)]
    .map(m => ({ read: +m[1], batch: +m[2], action: m[3] }));
  assert.deepStrictEqual(fired.map(f => f.action), ['keydown:13', 'keyup:13', 'keydown:13', 'keyup:13'],
    `all four presses fired in order\n${out.slice(-3000)}`);
  for (let i = 1; i < fired.length; i++) assert(fired[i].batch > fired[i - 1].batch, 'each edge in its own batch');
  const gps = /\[d3d9-gps\] draws=\d+ prims=\d+ clears=\d+ presents=(\d+)/.exec(out);
  assert(gps && +gps[1] > 0, `GTA III left the logo states and presented (got ${gps && gps[1]})`);
  console.log(`PASS test-skip-intro-dinput (counter + parser; GTA III: presses at batches ${fired.map(f => f.batch).join('/')}, ${gps[1]} presents by batch 3000)`);
})().catch(e => { console.error(e); process.exit(1); });
