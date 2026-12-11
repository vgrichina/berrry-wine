'use strict';

// Tiny production WATX closure, never the main module. Timer registration,
// cancellation, registry lookup (including hints) and thread lookup are verbatim.
// Seams: small memory/region placements, direct registry fixture publication
// and retirement (not Create/DestroyWindow), synchronous locks, controlled clock.
// No Windows/Win16 reference or concurrent lifetime-race claim.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {sourceFunction} = require('./wat-source-function');
const {compile} = require('../tools/watx');
const root = path.resolve(__dirname, '..');
const TABLE = 4096, SHARED = 8192, REGS = 256, WINDOWS = 12288, OWNERS = 13000;
const A = 0x10001, B = 0x10002, C = 0x10003, MAX = 16;
const groups = {
  '09a-handlers.wat': ['timer_set_id', 'timer_kill'],
  '09a-handlers1-user.wat': ['timer_next_auto_id', 'handle_SetTimer'],
  '09c0-window-table.wat': ['wnd_record_addr', 'wnd_thread_addr', 'wnd_table_find', 'wnd_get_thread'],
};

function closure() {
  const sources = Object.fromEntries(Object.keys(groups).map(file =>
    [file, fs.readFileSync(path.join(root, 'src', file), 'utf8')]));
  const bodies = Object.entries(groups).flatMap(([file, names]) =>
    names.map(name => sourceFunction(sources[file], name))).join('\n');
  const layout = sources['09c0-window-table.wat'].match(/\(layout WndRecord[\s\S]*?\(field state_ptr i32\)\)/)[0];
  const wat = `(memory 1 1 shared) (export "memory" (memory 0))
    (import "seam" "clock" (func $host_get_ticks (result i32)))
    (import "seam" "acquire" (func $lock_wnd_acquire))
    (import "seam" "release" (func $lock_wnd_release))
    ${layout}
    (global $TIMER_TABLE i32 (i32.const ${TABLE}))
    (global $TIMER_SHARED i32 (i32.const ${SHARED}))
    (global $TIMER_MAX i32 (i32.const ${MAX}))
    (global $TIMER_ENTRY_SIZE i32 (i32.const 20))
    (global $reg_base i32 (i32.const ${REGS}))
    (global $WND_RECORDS i32 (i32.const ${WINDOWS}))
    (global $WND_THREAD_TABLE i32 (i32.const ${OWNERS}))
    (global $MAX_WINDOWS i32 (i32.const 8))
    (global $wnd_find_hint0 (mut i32) (i32.const -1))
    (global $wnd_find_hint1 (mut i32) (i32.const -1))
    (global $tick_count (mut i32) (i32.const 0))
    (global $current_thread_id (mut i32) (i32.const 1))
    (export "thread" (global $current_thread_id))
    ${bodies}
    (export "wrapper" (func $handle_SetTimer))
    (export "set" (func $timer_set_id))
    (export "kill" (func $timer_kill))
    (export "find" (func $wnd_table_find))
    (export "owner" (func $wnd_get_thread))`;
  return {wat, bytes: compile(wat, new Map(), {mode: 'production'}).wasmBinary};
}

function fixture(module) {
  let depth = 0, clock = 123, clockCalls = 0, locks = 0, unlocks = 0;
  const e = new WebAssembly.Instance(module, {seam: {
    clock: () => { assert.equal(depth, 0, 'clock outside lock'); clockCalls++; return clock; },
    acquire: () => { assert.equal(depth, 0); depth++; locks++; },
    release: () => { assert.equal(depth, 1); depth--; unlocks++; },
  }}).exports;
  const read = p => new DataView(e.memory.buffer).getUint32(p, true);
  const write = (p, v) => new DataView(e.memory.buffer).setUint32(p, v, true);
  const publish = (slot, hwnd, owner = 1) => {
    write(OWNERS + slot * 4, owner); write(WINDOWS + slot * 24, hwnd);
  };
  publish(0, A); publish(7, B);
  const balanced = () => { assert.equal(depth, 0); assert.equal(locks, unlocks); };
  const wrapper = (h, id, interval = 10, callback = 0) => {
    write(REGS, 0xdeadbeef); write(REGS + 16, 2048);
    e.wrapper(h, id, interval, callback, 0, 0); balanced();
    assert.equal(read(REGS + 16), 2068, 'stdcall cleanup'); return read(REGS);
  };
  const snapshot = () => ({table: Buffer.from(e.memory.buffer, TABLE, MAX * 20).toString('hex'),
    shared: Buffer.from(e.memory.buffer, SHARED, 16 + MAX * 4).toString('hex')});
  return {e, read, write, wrapper, snapshot, publish, balanced,
    clock: v => {clock = v;}, clockCalls: () => clockCalls,
    row: i => Array.from({length: 5}, (_, j) => read(TABLE + i * 20 + j * 4)),
    count: () => read(SHARED), owner: i => read(SHARED + 16 + i * 4),
    fill: () => {for (let i = 0; i < MAX; i++) assert.equal(wrapper(A, i + 1), i + 1);},
  };
}

function run(artifacts) {
  const extracted = closure(), module = new WebAssembly.Module(extracted.bytes), cases = [];
  const check = (name, fn) => {try {fn(); cases.push({name, pass: true});}
    catch (error) {cases.push({name, pass: false, error: error.stack});}};
  for (const [label, h] of [['unknown odd', 0x90001], ['unknown even', 0x90002],
    ['negative', -1], ['stale cached slot', A], ['stale reused slot', B]]) {
    for (const id of [0, 7]) check(`${label}, ID ${id}: zero return and no timer mutation`, () => {
      const f = fixture(module);
      if (h === A || h === B) {
        assert.ok(f.e.find(h) >= 0); // Populate the actual production cache.
        f.publish(h === A ? 0 : 7, h === A ? 0 : C, 2);
      }
      assert.equal(f.e.find(h), -1); assert.equal(f.e.owner(h), 0);
      f.wrapper(0, 55, 77, 0x1234); // Refusal must preserve unrelated timers.
      const before = f.snapshot(), clocks = f.clockCalls();
      const result = f.wrapper(h, id, 42, 0x9876);
      assert.equal(result, 0, 'nonexistent non-NULL HWND must fail');
      assert.deepEqual(f.snapshot(), before); assert.equal(f.clockCalls(), clocks);
    });
  }
  check('helper baseline seam: unknown HWND still falls back to current thread', () => {
    const f = fixture(module); f.e.thread.value = 3;
    assert.equal(f.e.set(0x90002, 7, 42, 0x9876), 7);
    assert.deepEqual(f.row(0), [0x90002, 7, 42, 123, 0x9876]);
    assert.equal(f.owner(0), 3); f.balanced();
  });
  for (const h of [A, B]) for (const id of [0, 7]) {
    check(`valid HWND ${h}, ID ${id}: replacement, stored identity and exact cancellation`, () => {
      const f = fixture(module);
      assert.equal(f.wrapper(h, id, 10, 0x1234), id || 1);
      assert.deepEqual(f.row(0), [h, id, 10, 123, 0x1234]); assert.equal(f.owner(0), 1);
      f.clock(456); assert.equal(f.wrapper(h, id, 99, 0x5678), id || 1);
      assert.equal(f.count(), 1); assert.deepEqual(f.row(0), [h, id, 99, 456, 0x5678]);
      assert.equal(f.e.kill(h, id), 1); assert.equal(f.count(), 0); f.balanced();
    });
  }
  check('live registry entry with zero owner retains helper fallback', () => {
    const f = fixture(module); f.publish(7, B, 0); f.e.thread.value = 3;
    assert.equal(f.wrapper(B, 8), 8); assert.equal(f.owner(0), 3);
  });
  // Independent public creator/admission controls: test-settimer-foreign-thread.js.
  check('live known foreign-thread HWND is refused without timer mutation', () => {
    const f = fixture(module); f.publish(7, B, 2);
    const before = f.snapshot(), clocks = f.clockCalls();
    assert.equal(f.wrapper(B, 8), 0); assert.deepEqual(f.snapshot(), before);
    assert.equal(f.clockCalls(), clocks);
  });
  check('NULL auto allocation, explicit replacement, collision and thread identity', () => {
    const f = fixture(module); assert.equal(f.wrapper(0, 0x1001, 44), 0x1001);
    assert.equal(f.wrapper(0, 0), 0x1002); assert.equal(f.row(1)[1], 0x1002);
    f.e.thread.value = 2; assert.equal(f.wrapper(0, 0x1001, 55), 0x1001);
    assert.equal(f.count(), 3); assert.equal(f.owner(2), 2);
    f.clock(456); assert.equal(f.wrapper(0, 0x1001, 66, 99), 0x1001);
    assert.deepEqual(f.row(0), [0, 0x1001, 44, 123, 0]);
    assert.deepEqual(f.row(2), [0, 0x1001, 66, 456, 99]);
    assert.equal(f.e.kill(0, 0x1001), 1); assert.equal(f.count(), 2);
    f.e.thread.value = 1; assert.equal(f.e.kill(0, 0x1001), 1); assert.equal(f.count(), 1);
  });
  check('same ID on distinct live windows stays distinct', () => {
    const f = fixture(module); f.wrapper(A, 7); f.wrapper(B, 7);
    assert.equal(f.count(), 2); assert.equal(f.row(0)[0], A); assert.equal(f.row(1)[0], B);
  });
  for (const [label, h, id, tid] of [['valid ID zero', B, 0, 1], ['valid ID seven', B, 7, 1],
    ['NULL auto', 0, 0, 1], ['NULL explicit', 0, 99, 1], ['other thread same ID', 0, 7, 2]]) {
    check(`capacity failure propagates: ${label}`, () => {
      const f = fixture(module); f.wrapper(0, 7);
      for (let i = 1; i < MAX; i++) f.wrapper(A, i);
      f.e.thread.value = tid;
      const before = f.snapshot(); assert.equal(f.wrapper(h, id), 0);
      // Automatic allocation can advance its counter on exhaustion.
      const after = f.snapshot(); assert.equal(after.table, before.table);
      assert.equal(f.count(), MAX);
      assert.equal(after.shared.slice(16), before.shared.slice(16));
    });
  }
  check('full table still permits replacement including window ID zero and reuse', () => {
    const f = fixture(module); f.wrapper(A, 0);
    for (let i = 1; i < MAX; i++) f.wrapper(A, i);
    f.clock(789); assert.equal(f.wrapper(A, 0, 33, 99), 1);
    assert.deepEqual(f.row(0), [A, 0, 33, 789, 99]); assert.equal(f.count(), MAX);
    assert.equal(f.e.kill(A, 0), 1); assert.equal(f.wrapper(B, 0), 1); assert.equal(f.count(), MAX);
  });
  if (artifacts) {
    fs.mkdirSync(artifacts, {recursive: true});
    fs.writeFileSync(path.join(artifacts, 'closure.wat'), extracted.wat);
    fs.writeFileSync(path.join(artifacts, 'closure.wasm'), extracted.bytes);
    fs.writeFileSync(path.join(artifacts, 'cases.json'), JSON.stringify(cases, null, 2) + '\n');
  }
  console.log(JSON.stringify({passed: cases.filter(c => c.pass).length,
    failed: cases.filter(c => !c.pass).length, cases}, null, 2));
  assert.equal(cases.filter(c => !c.pass).length, 0, 'SetTimer invalid HWND production closure');
}
if (require.main === module) run(process.argv[2]);
module.exports = {closure, fixture, run};
