'use strict';

// Only eight verbatim production function closures. Registry publication and
// retirement are fixture seams, not Create/DestroyWindow or a lifetime race.
// Small fixed region placements, synchronous locks and a controlled host clock.
// Supplementary to test-settimer-foreign-thread.js, which executes public calls
// in the whole module. Zero-owner rows and hint manipulation remain seam tests.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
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
const hash = text => crypto.createHash('sha256').update(text).digest('hex');
function closure() {
  const sources = Object.fromEntries(Object.keys(groups).map(file =>
    [file, fs.readFileSync(path.join(root, 'src', file), 'utf8')]));
  const functions = Object.fromEntries(Object.entries(groups).flatMap(([file, names]) =>
    names.map(name => [name, sourceFunction(sources[file], name)])));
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
    (export "tick" (global $tick_count))
    (export "hint0" (global $wnd_find_hint0))
    (export "hint1" (global $wnd_find_hint1))
    ${Object.values(functions).join('\n')}
    (export "wrapper" (func $handle_SetTimer))
    (export "set" (func $timer_set_id))
    (export "kill" (func $timer_kill))
    (export "find" (func $wnd_table_find))
    (export "owner" (func $wnd_get_thread))`;
  return {wat, bytes: compile(wat, new Map(), {mode: 'production'}).wasmBinary,
    hashes: {...Object.fromEntries(Object.entries(functions).map(([n, f]) => [n, hash(f)])),
      shared_post_queue_matches: hash(sourceFunction(sources['09a-handlers.wat'], 'shared_post_queue_matches'))}};
}
function fixture(module) {
  let depth = 0, clock = 123, clockCalls = 0, locks = 0, unlocks = 0;
  const e = new WebAssembly.Instance(module, {seam: {
    clock: () => {assert.equal(depth, 0); clockCalls++; return clock;},
    acquire: () => {assert.equal(depth, 0); depth++; locks++;},
    release: () => {assert.equal(depth, 1); depth--; unlocks++;},
  }}).exports;
  const read = p => new DataView(e.memory.buffer).getUint32(p, true);
  const write = (p, v) => new DataView(e.memory.buffer).setUint32(p, v, true);
  const publish = (slot, hwnd, owner) => {
    write(OWNERS + slot * 4, owner); write(WINDOWS + slot * 24, hwnd);
  };
  publish(0, A, 1); publish(7, B, 2);
  const balanced = () => {assert.equal(depth, 0); assert.equal(locks, unlocks);};
  const wrapper = (h, id, interval = 10, callback = 0) => {
    write(REGS, 0xdeadbeef); write(REGS + 16, 2048);
    e.wrapper(h, id, interval, callback, 0, 0); balanced();
    assert.equal(read(REGS + 16), 2068, 'stdcall cleanup'); return read(REGS);
  };
  // Covers the complete timer shared header (count, auto-ID, queue clocks)
  // and all per-slot owners. Message queue dispatch is outside this closure.
  const snapshot = () => ({table: Buffer.from(e.memory.buffer, TABLE, MAX * 20).toString('hex'),
    shared: Buffer.from(e.memory.buffer, SHARED, 16 + MAX * 4).toString('hex'),
    tick: e.tick.value, clockCalls});
  return {e, read, write, wrapper, snapshot, publish, balanced,
    clock: v => {clock = v;}, count: () => read(SHARED),
    owner: i => read(SHARED + 16 + i * 4),
    row: i => Array.from({length: 5}, (_, j) => read(TABLE + i * 20 + j * 4)),
  };
}
function run(artifacts) {
  const extracted = closure(), module = new WebAssembly.Module(extracted.bytes), cases = [];
  const check = (name, fn) => {try {fn(); cases.push({name, pass: true});}
    catch (error) {cases.push({name, pass: false, error: error.stack});}};
  for (const id of [0, 7]) for (const route of ['insert', 'replace'])
    for (const cached of ['cold', 'hint0', 'hint1']) {
      check(`foreign ${route} ID ${id}, ${cached}: failure preserves timers and clock`, () => {
        const f = fixture(module);
        f.wrapper(A, 99); f.wrapper(0, 0); // Keep unrelated HWND and thread timers.
        if (route === 'replace') {f.e.thread.value = 2; f.wrapper(B, id, 88, 0x1234); f.e.thread.value = 1;}
        f.e.hint0.value = -1; f.e.hint1.value = -1;
        if (cached !== 'cold') {f.e.find(B); if (cached === 'hint1') f.e.find(A);}
        f.write(SHARED + 8, 765); f.write(SHARED + 12, 432); f.clock(999);
        assert.equal(f.e.owner(B), 2);
        const before = f.snapshot(), value = f.wrapper(B, id, 42, 0x9876);
        assert.equal(value, 0); assert.deepEqual(f.snapshot(), before);
      });
    }
  check('helper stays unchanged: foreign HWND uses registry owner', () => {
    const f = fixture(module); assert.equal(f.e.set(B, 7, 42, 0x1234), 7);
    assert.equal(f.owner(0), 2); f.balanced();
  });
  for (const state of ['removed', 'slot reused', 'same handle new owner'])
    check(`cached registry ${state} is checked afresh`, () => {
      const f = fixture(module); f.e.find(A);
      f.publish(0, state === 'removed' ? 0 : state === 'slot reused' ? C : A, 2);
      const before = f.snapshot(); assert.equal(f.wrapper(A, 7), 0);
      assert.deepEqual(f.snapshot(), before);
      if (state === 'slot reused') assert.equal(f.wrapper(C, 7), 0);
    });
  for (const thread of [1, 2, 16]) for (const id of [0, 7])
    check(`current thread ${thread}, ID ${id}: insert replace cancel`, () => {
      const f = fixture(module); f.publish(7, B, thread); f.e.thread.value = thread;
      assert.equal(f.wrapper(B, id, 10, 0x1234), id || 1);
      f.clock(456); assert.equal(f.wrapper(B, id, 99, 0x5678), id || 1);
      assert.equal(f.count(), 1); assert.equal(f.owner(0), thread);
      assert.deepEqual(f.row(0), [B, id, 99, 456, 0x5678]);
      assert.equal(f.e.kill(B, id), 1); assert.equal(f.count(), 0); f.balanced();
    });
  check('live zero-owner registry record retains helper fallback', () => {
    const f = fixture(module); f.publish(7, B, 0); f.e.thread.value = 3;
    assert.equal(f.wrapper(B, 7), 7); assert.equal(f.owner(0), 3);
  });
  check('NULL auto allocation and same-ID thread timers remain independent', () => {
    const f = fixture(module); assert.equal(f.wrapper(0, 0), 0x1001);
    f.e.thread.value = 2; assert.equal(f.wrapper(0, 0x1001), 0x1001);
    assert.equal(f.count(), 2); assert.equal(f.owner(0), 1); assert.equal(f.owner(1), 2);
    f.clock(456); assert.equal(f.wrapper(0, 0x1001, 88, 99), 0x1001);
    assert.deepEqual(f.row(0), [0, 0x1001, 10, 123, 0]);
    assert.deepEqual(f.row(1), [0, 0x1001, 88, 456, 99]);
    assert.equal(f.e.kill(0, 0x1001), 1); f.e.thread.value = 1;
    assert.equal(f.e.kill(0, 0x1001), 1); assert.equal(f.count(), 0); f.balanced();
  });
  for (const h of [0x90001, 0x90002, -1]) check(`nonexistent HWND ${h} still fails`, () => {
    const f = fixture(module), before = f.snapshot(); assert.equal(f.wrapper(h, 0), 0);
    assert.deepEqual(f.snapshot(), before);
  });
  check('capacity and ID-zero success retained', () => {
    const f = fixture(module); assert.equal(f.wrapper(A, 0), 1);
    for (let i = 1; i < MAX; i++) assert.equal(f.wrapper(A, i), i);
    const before = f.snapshot(); assert.equal(f.wrapper(B, 99), 0);
    assert.deepEqual(f.snapshot(), before); // Foreign refusal even at capacity.
    f.publish(7, B, 1); assert.equal(f.wrapper(B, 99), 0); assert.equal(f.count(), MAX);
    assert.equal(f.wrapper(A, 0, 88, 99), 1); assert.deepEqual(f.row(0), [A, 0, 88, 123, 99]);
    assert.equal(f.e.kill(A, 0), 1); assert.equal(f.wrapper(B, 0), 1); assert.equal(f.count(), MAX);
  });
  if (artifacts) {
    fs.mkdirSync(artifacts, {recursive: true});
    fs.writeFileSync(path.join(artifacts, 'closure.wat'), extracted.wat);
    fs.writeFileSync(path.join(artifacts, 'closure.wasm'), extracted.bytes);
    fs.writeFileSync(path.join(artifacts, 'hashes.json'), JSON.stringify(extracted.hashes, null, 2) + '\n');
    fs.writeFileSync(path.join(artifacts, 'cases.json'), JSON.stringify(cases, null, 2) + '\n');
  }
  console.log(JSON.stringify({passed: cases.filter(c => c.pass).length,
    failed: cases.filter(c => !c.pass).length, cases}, null, 2));
  assert.equal(cases.filter(c => !c.pass).length, 0, 'SetTimer foreign-thread contract');
}
if (require.main === module) run(process.argv[2]);
module.exports = {closure, fixture, run};
