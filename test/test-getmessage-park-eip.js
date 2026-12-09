#!/usr/bin/env node
'use strict';

// tl;dr: a GetMessageA that parks (yield 7, nothing queued) must leave EIP on
// its thunk with the stdcall frame intact, whatever block made the call.
//
//   node test/test-getmessage-park-eip.js
//
// $win32_dispatch used to leave EIP untouched for this park. Untouched EIP is
// whatever the calling block started at: the CALL itself when a block begins
// there (a uop program's exit), and an earlier instruction when the block
// began earlier (threaded code). So the EIP that a parked batch ended on
// depended on the tier. AoE at batch 485 under --branch-clock stopped at
// 0x418732 with --uop-opt=0 and at 0x418727 with --no-uop. Both layouts below
// must park on the thunk, under the block clock and the branch clock, with
// [esp] the return address and the four arguments still above it.

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { bootRenderHarness } = require('./render-helper');

const EXTRA_WAT = `
  (func (export "test_park_thunk") (param $api i32) (result i32)
    (local $addr i32)
    (local.set $addr (i32.add (global.get $THUNK_BASE) (i32.mul (global.get $num_thunks) (i32.const 8))))
    (i32.store (local.get $addr) (i32.const 0))
    (i32.store offset=4 (local.get $addr) (local.get $api))
    (global.set $num_thunks (i32.add (global.get $num_thunks) (i32.const 1)))
    (call $update_thunk_end)
    (i32.add (i32.sub (local.get $addr) (global.get $GUEST_BASE)) (global.get $image_base)))
  (func (export "test_park_yield") (result i32) (global.get $yield_reason))
`;

const apiTable = require('../src/api_table.json');
const GETMESSAGEA = apiTable.findIndex(row => row.name === 'GetMessageA');

const u32 = v => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
// prefix, then push 0 x3 / push msg / call thunk / jmp $
function code(at, prefix, msg, thunk) {
  const b = [...prefix];
  for (let i = 0; i < 3; i++) b.push(0x6a, 0x00);
  b.push(0x68, ...u32(msg));
  const callAt = at + b.length;
  b.push(0xe8, ...u32((thunk - (callAt + 5)) >>> 0));
  b.push(0xeb, 0xfe);
  return { bytes: Uint8Array.from(b), ret: (callAt + 5) >>> 0 };
}

(async () => {
  assert(GETMESSAGEA > 0, 'GetMessageA is in api_table.json');
  const { exports: e, memory } = await bootRenderHarness({ extraWat: EXTRA_WAT, fonts: 'none' });
  const fixture = fs.readFileSync(path.join(__dirname, 'binaries', 'notepad.exe'));
  new Uint8Array(memory.buffer).set(fixture, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(fixture.length)), 'fixture PE loads');

  const imageBase = e.get_image_base() >>> 0;
  const guestBase = e.get_guest_base() >>> 0;
  const wa = ga => e.test_g2w ? e.test_g2w(ga) >>> 0 : (ga - imageBase + guestBase) >>> 0;
  const codeBase = (imageBase + 0x2600) >>> 0;
  const arena = e.guest_alloc(0x80000) >>> 0;
  const msg = (arena + 0x100) >>> 0;
  const stack = (arena + 0x70000) >>> 0;
  const thunk = e.test_park_thunk(GETMESSAGEA) >>> 0;

  // Layout A: the block starts on the pushes, well before the CALL.
  // Layout B: a short-jump target lands on the CALL's own first push, so the
  // block that makes the call begins after unrelated work in another block.
  const layouts = {
    'block starts at the pushes': [],
    'block starts after a jmp': [0xb8, 0x01, 0x00, 0x00, 0x00, 0xeb, 0x00],
  };
  let checked = 0;
  for (const clock of [0, 1]) {
    e.set_branch_clock(clock);
    let slot = 0;
    for (const [name, prefix] of Object.entries(layouts)) {
      const at = (codeBase + 0x100 * (slot++ + 4 * clock)) >>> 0;
      const { bytes, ret } = code(at, prefix, msg, thunk);
      new Uint8Array(memory.buffer).set(bytes, wa(at));
      e.set_esp(stack); e.set_eip(at);
      e.clear_yield();
      e.run(1000);
      const tag = `clock ${clock}, ${name}`;
      assert.strictEqual(e.test_park_yield(), 7, `${tag}: GetMessageA parked on a message wait`);
      assert.strictEqual(e.get_eip() >>> 0, thunk,
        `${tag}: parked EIP is the GetMessageA thunk (got 0x${(e.get_eip() >>> 0).toString(16)})`);
      const esp = e.get_esp() >>> 0;
      assert.strictEqual(esp, (stack - 20) >>> 0, `${tag}: the stdcall frame is intact`);
      assert.strictEqual(e.guest_read32(esp) >>> 0, ret, `${tag}: [esp] is the return address`);
      assert.strictEqual(e.guest_read32(esp + 4) >>> 0, msg, `${tag}: lpMsg is still the first argument`);
      checked++;
    }
  }
  e.set_branch_clock(0);
  console.log(`PASS  a parked GetMessageA leaves EIP on its thunk (${checked} cases)`);
})().catch(error => {
  console.error(error.stack || error);
  process.exit(1);
});
