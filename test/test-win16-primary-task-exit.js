'use strict';
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
const { compileSrcWasm } = require('./compile-src');

// Exercise the real DOS termination handler and the shared NE task records.
// A pending task has a record before its first scheduler slice, which is the
// important case for bootstrap installers that immediately exit after WinExec.
const extraWat = `
  (func (export "primary_exit_fixture_slot") (param $slot i32) (param $id i32)
    (i32.store (call $win16_task_start_slot (local.get $slot)) (local.get $id)))
  (func (export "primary_exit_fixture_run") (param $code i32)
    (global.set $is_win16 (i32.const 1))
    (global.set $win16_task_module (i32.const 0))
    (global.set $eip (i32.const 0x100100))
    (global.set $steps (i32.const 100))
    (i32.store (global.get $reg_base) (i32.or (i32.const 0x4c00) (local.get $code)))
    (call $win16_dos_int21))
`;
(async () => {
  const processExits = [], taskExits = [];
  const bytes = compileSrcWasm((file, source) => file === '13-exports.wat' ? source + extraWat : source);
  const { exports: e } = await bootRenderHarness({ prebuiltModule: await WebAssembly.compile(bytes), fonts: 'none',
    extraHostOverrides: { exit: c => processExits.push(c), exit_thread: c => taskExits.push(c) } });
  for (const [slot, id] of [[0, 14], [7, 16]]) {
    e.primary_exit_fixture_slot(slot, id);
    e.primary_exit_fixture_run(37);
    assert.deepEqual(processExits, [], 'pending NE sibling survives primary termination');
    assert.equal(taskExits.at(-1), 37, 'AL is primary task status');
    assert.equal(e.get_eip(), 0, 'terminated primary cannot resume');
    assert.equal(e.get_yield_reason(), 2);
    e.primary_exit_fixture_slot(slot, 0);
  }
  assert.deepEqual(taskExits, [37, 37]);
  e.primary_exit_fixture_run(9);
  assert.deepEqual(processExits, [9], 'last remaining primary retains ordinary process completion');
  assert.deepEqual(taskExits, [37, 37], 'cleared task record does not keep host alive');
  assert.equal(e.get_eip(), 0);
  assert.equal(e.get_yield_reason(), 2);
  console.log('PASS Win16 primary DOS exit preserves pending NE siblings and standalone exit');
})().catch(error => { console.error(error); process.exitCode = 1; });
