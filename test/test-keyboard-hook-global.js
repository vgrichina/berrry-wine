#!/usr/bin/env node
'use strict';

// A WH_KEYBOARD hook installed with dwThreadId 0 belongs to every thread of
// the process. NFS II SE (NFS2SEA.EXE) installs its keyboard hook 0x479c00
// that way from the main thread, while its window and GetMessage loop run on
// another thread; the hook is the only way keys reach the game. With the
// chain head in per-instance globals the window thread never ran it and the
// car never moved. Each guest thread is its own wasm instance, so this checks
// the chain from a second instance over the same memory, plus the rules that
// stay thread-local: a hook installed for a thread id, and WH_CBT.

const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { makeFixture } = require('../tools/kernel32-native-fixture');
const { attachThreads } = require('./test-input-route-foreground-public');

const extraWat = String.raw`
  (func (export "test_hook_ex")
      (param $id_hook i32) (param $proc i32) (param $tid i32) (result i32)
    (local $saved_esp i32)
    (local.set $saved_esp (i32.load offset=16 (global.get $reg_base)))
    (call $handle_SetWindowsHookExA
      (local.get $id_hook) (local.get $proc) (i32.const 0) (local.get $tid)
      (i32.const 0) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (local.get $saved_esp))
    (i32.load offset=0 (global.get $reg_base)))
  (func (export "test_unhook") (param $hhk i32) (result i32)
    (local $saved_esp i32)
    (local.set $saved_esp (i32.load offset=16 (global.get $reg_base)))
    (call $handle_UnhookWindowsHookEx
      (local.get $hhk) (i32.const 0) (i32.const 0) (i32.const 0)
      (i32.const 0) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (local.get $saved_esp))
    (i32.load offset=0 (global.get $reg_base)))
  (func (export "test_kbd_installed") (result i32) (call $keyboard_hook_installed))
  (func (export "test_head") (param $id_hook i32) (result i32)
    (call $hook_head_get (local.get $id_hook)))
  (func (export "test_next") (param $node i32) (result i32)
    (call $hook_next_live (local.get $node)))
`;

(async () => {
  const main = await bootRenderHarness({ extraWat, fonts: 'none' });
  const a = main.exports;
  const fixture = makeFixture();
  new Uint8Array(main.memory.buffer).set(fixture, a.get_staging());
  assert(checkLoadPeEntry(a.load_pe(fixture.length)));
  a.set_api_log(0);
  const world = await attachThreads(main);
  const b = world.helper.e;
  const PROC_GLOBAL = 0x401000, PROC_LOCAL = 0x401100, PROC_CBT = 0x401200;

  assert.equal(a.test_kbd_installed(), 0);
  assert.equal(b.test_kbd_installed(), 0);

  // 1. dwThreadId 0 from the main thread: the window thread runs it too.
  const global = a.test_hook_ex(2, PROC_GLOBAL, 0) >>> 0;
  assert(global, 'global keyboard hook installed');
  assert.equal(b.test_kbd_installed(), 1, 'another thread sees the process-wide hook');
  assert.equal(b.test_head(2) >>> 0, global, 'and enters it first');
  assert.equal(a.test_head(2) >>> 0, global);

  // 2. A thread hook (dwThreadId = own id) stays on that thread and runs
  //    before the process-wide chain, which CallNextHookEx then reaches.
  const local = b.test_hook_ex(2, PROC_LOCAL, 2) >>> 0;
  assert(local && local !== global);
  assert.equal(b.test_head(2) >>> 0, local, 'thread hook first');
  assert.equal(b.test_next(local) >>> 0, global, 'then the global chain');
  assert.equal(b.test_next(global) >>> 0, 0, 'which ends the walk');
  assert.equal(a.test_head(2) >>> 0, global, 'the main thread does not run the helper\'s thread hook');

  // 3. WH_CBT keeps its per-thread chain even with dwThreadId 0.
  const cbt = a.test_hook_ex(5, PROC_CBT, 0) >>> 0;
  assert(cbt);
  assert.equal(a.test_head(5) >>> 0, cbt);
  assert.equal(b.test_head(5) >>> 0, 0, 'CBT is not shared');

  // 4. Any thread can unhook the global hook; every thread then loses it.
  assert.equal(b.test_unhook(global), 1, 'helper unhooks the global hook');
  assert.equal(a.test_kbd_installed(), 0, 'main thread no longer sees it');
  assert.equal(b.test_head(2) >>> 0, local, 'the thread hook survives');
  assert.equal(b.test_next(local) >>> 0, 0, 'and its chain now ends');
  assert.equal(b.test_unhook(global), 0, 'a second unhook fails');
  assert.equal(b.test_unhook(local), 1);
  assert.equal(b.test_kbd_installed(), 0);
  assert.equal(a.test_unhook(cbt), 1);

  console.log('PASS keyboard hook: dwThreadId 0 WH_KEYBOARD runs on every guest thread');
})().catch(err => {
  console.error(err && err.stack || err);
  process.exit(1);
});
