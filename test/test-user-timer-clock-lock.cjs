'use strict';

// Small production-extracted USER poll closure. Lock/guest memory/queue/MM
// seams are synchronous instrumentation, not a concurrency or deadlock test.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {sourceFunction} = require('./wat-source-function');
const {compile} = require('../tools/watx');
const root = path.resolve(__dirname, '..');
const TABLE = 4096, SHARED = 8192, MSG = 1024, SIZE = 20, MAX = 16;

function fixture(source = fs.readFileSync(path.join(root, 'src/09a-handlers.wat'), 'utf8')) {
  const helper = fs.readFileSync(path.join(root, 'src/10-helpers.wat'), 'utf8');
  const extracted = ['timer_check_due', 'timer_check_due_filtered', 'timer_consume_due_tick',
    'shared_post_queue_matches', 'message_hwnd_matches'].map(n => sourceFunction(source, n));
  extracted.push(sourceFunction(helper, 'msg_store_input_tail'));
  const wat = `(memory 1 1 shared) (export "memory" (memory 0))
    (import "seam" "clock" (func $host_get_ticks (result i32)))
    (import "seam" "acquire" (func $lock_wnd_acquire))
    (import "seam" "release" (func $lock_wnd_release))
    (import "seam" "store" (func $gs32 (param i32 i32)))
    (import "seam" "load" (func $gl32 (param i32) (result i32)))
    (import "seam" "post" (func $post_queue_push_flags_observed (param i32 i32 i32 i32 i32 i32) (result i32)))
    (func $wnd_is_child (param i32 i32) (result i32) (unreachable))
    (func $wnd_mouse_msg_origin_x (param i32) (result i32) (unreachable))
    (func $wnd_mouse_msg_origin_y (param i32) (result i32) (unreachable))
    ;; Multimedia delivery is excluded, not replaced with a USER implementation.
    (func $mm_timer_thread_owned (result i32) (i32.const 1))
    (func $mm_timer_due_slot (result i32) (i32.const 0))
    (func $mm_timer_consume_slot (param i32) (unreachable))
    (global $TIMER_TABLE i32 (i32.const ${TABLE}))
    (global $TIMER_SHARED i32 (i32.const ${SHARED}))
    (global $TIMER_MAX i32 (i32.const ${MAX}))
    (global $TIMER_ENTRY_SIZE i32 (i32.const ${SIZE}))
    (global $tick_count (mut i32) (i32.const 0))
    (global $current_thread_id (mut i32) (i32.const 1))
    (global $last_msg_time (mut i32) (i32.const 0))
    (global $last_msg_pos_x (mut i32) (i32.const -27))
    (global $last_msg_pos_y (mut i32) (i32.const 345))
    (export "time" (global $last_msg_time))
    ${extracted.join('\n')}
    (export "poll" (func $timer_check_due))`;
  const compiled = compile(wat, new Map(), {mode: 'production'});
  assert.ok(compiled.success && compiled.wasmBinary, compiled.error || 'fixture compilation failed');
  const bytes = compiled.wasmBinary;
  let e, clock = 1150, depth = 0, acquires = 0, releases = 0, clockCalls = 0;
  let releaseHook = null, queueResult = 1;
  const events = [], queue = [];
  const read = p => new DataView(e.memory.buffer).getUint32(p, true);
  const write = (p, v) => new DataView(e.memory.buffer).setUint32(p, v, true);
  e = new WebAssembly.Instance(new WebAssembly.Module(bytes), {seam: {
    clock: () => { events.push(`clock:${depth}`); clockCalls++;
      assert.equal(depth, 0, 'host_get_ticks called under LOCK_WND'); return clock + clockCalls - 1; },
    acquire: () => { assert.equal(depth, 0); depth++; acquires++; events.push('acquire'); },
    release: () => { assert.equal(depth, 1); depth--; releases++; events.push('release');
      if (releaseHook) releaseHook(); },
    store: (p, v) => { assert.equal(depth, 0, 'MSG store called under LOCK_WND'); write(p, v); },
    load: p => { assert.equal(depth, 0, 'guest MSG load called under LOCK_WND'); return read(p); },
    post: (...args) => { assert.equal(depth, 0, 'queue called under LOCK_WND');
      assert.deepEqual(args.slice(4), [0, 1], 'generated timer is retained as observed');
      assert.equal(read(MSG + 16), clock + clockCalls - 1, 'tail precedes queue');
      events.push('post'); if (queueResult) queue.push(args.slice(0, 4).map(v => v >>> 0)); return queueResult; },
  }}).exports;
  function row(i, values, owner = 1) {
    values.forEach((v, j) => write(TABLE + i * SIZE + j * 4, v));
    write(SHARED + 16 + i * 4, owner);
  }
  return {e, wat, bytes, events, queue, read, write, row,
    last: i => read(TABLE + i * SIZE + 12),
    clock: v => { clock = v; clockCalls = 0; },
    afterRelease: fn => { releaseHook = fn; },
    queueResult: v => { queueResult = v; },
    message: () => Array.from({length: 7}, (_, j) => read(MSG + j * 4)),
    poll: consume => { const before = acquires; const value = e.poll(MSG, consume);
      assert.equal(depth, 0); assert.equal(acquires, releases); assert.equal(acquires, before + 1);
      return value; },
  };
}

function run(artifacts, source) {
  const cases = [];
  const check = (name, fn) => { try { fn(); cases.push({name, pass: true}); }
    catch (error) { cases.push({name, pass: false, error: error.stack}); } };
  // Fail at the dependency seam explicitly, before interpreting behavioral cases.
  check('fixture compiles, validates and instantiates', () => {
    const f = fixture(source); assert(WebAssembly.validate(f.bytes));
    assert.equal(typeof f.e.poll, 'function');
  });
  for (const consume of [0, 1, 2]) {
    check(`consume=${consume}: no due leaves MSG and queue untouched with balanced locks`, () => {
      const f = fixture(source); f.row(0, [0, 0, 0, 0, 0]);
      f.row(1, [0, 2, 100, 0, 77], 2); f.row(2, [0x10001, 4, 1000, 1000, 88]);
      new Uint8Array(f.e.memory.buffer, MSG, 28).fill(0xa5);
      assert.equal(f.poll(consume), 0);
      assert.deepEqual(f.message(), Array(7).fill(0xa5a5a5a5));
      assert.equal(f.e.time.value, 0); assert.deepEqual(f.queue, []);
      assert.deepEqual(f.events, ['clock:0', 'acquire', 'release']);
    });
    check(`consume=${consume}: clock unlocked, MSG tail, cadence, queue order`, () => {
      const f = fixture(source); f.row(0, [0x10001, 2, 1000, 0, 0x12345678]);
      f.queue.push([9, 0x400, 7, 8]);
      assert.equal(f.poll(consume), 1);
      assert.deepEqual(f.message(), [0x10001, 0x113, 2, 0x12345678, 1151, (-27) >>> 0, 345]);
      assert.equal(f.e.time.value, 1151);
      assert.equal(f.last(0), consume ? 1000 : 0);
      assert.deepEqual(f.events, ['clock:0', 'acquire', 'release', 'clock:0', ...(consume === 2 ? ['post'] : [])]);
      assert.deepEqual(f.queue, [[9, 0x400, 7, 8], ...(consume === 2 ? [[0x10001, 0x113, 2, 0x12345678]] : [])]);
      f.clock(1999); assert.equal(f.poll(0), consume ? 0 : 1);
      f.clock(2000); assert.equal(f.poll(1), 1); assert.equal(f.last(0), 2000);
    });
    check(`consume=${consume}: captured MSG survives slot replacement at unlock`, () => {
      const f = fixture(source); f.row(0, [0, 4, 100, 1000, 0x76543210]);
      f.afterRelease(() => f.row(0, [0x90001, 6, 100, 1150, 0x11112222], 2));
      assert.equal(f.poll(consume), 1);
      assert.deepEqual(f.message(), [0, 0x113, 4, 0x76543210, 1151, (-27) >>> 0, 345]);
      assert.deepEqual(f.queue, consume === 2 ? [[0, 0x113, 4, 0x76543210]] : []);
    });
    check(`consume=${consume}: empty, future and foreign-owner entries ignored`, () => {
      const f = fixture(source); f.row(0, [0, 0, 0, 0, 0]);
      f.row(1, [0x10001, 2, 100, 0, 77], 2);
      f.row(2, [0, 4, 1000, 1000, 88]);
      new Uint8Array(f.e.memory.buffer, MSG, 28).fill(0xa5);
      assert.equal(f.poll(consume), 0);
      assert.deepEqual(f.message(), Array(7).fill(0xa5a5a5a5));
      assert.deepEqual(f.events, ['clock:0', 'acquire', 'release']); assert.deepEqual(f.queue, []);
      f.row(3, [0x20001, 6, 100, 1000, 99]);
      assert.equal(f.poll(consume), 1); assert.equal(f.message()[2], 6);
      assert.equal(f.last(1), 0); assert.equal(f.last(2), 1000);
    });
  }
  check('table order, missed-period coalescing, wrap and zero interval', () => {
    const f = fixture(source); f.row(0, [0, 2, 100, 0xfffffff0, 0]);
    f.row(1, [0, 4, 100, 0xfffffff0, 0]); f.clock(0x150);
    assert.equal(f.poll(1), 1); assert.equal(f.message()[2], 2); assert.equal(f.last(0), 284);
    assert.equal(f.poll(1), 1); assert.equal(f.message()[2], 4); assert.equal(f.last(1), 284);
    assert.equal(f.poll(1), 0);
    f.row(0, [0, 2, 0, 0, 0]); f.clock(400);
    assert.equal(f.poll(1), 1); assert.equal(f.last(0), 400);
  });
  check('queue rejection return preserved after period consumption', () => {
    const f = fixture(source); f.row(0, [0, 2, 100, 1000, 0]); f.queueResult(0);
    assert.equal(f.poll(2), 0); assert.equal(f.last(0), 1100); assert.deepEqual(f.queue, []);
  });
  if (artifacts) {
    fs.mkdirSync(artifacts, {recursive: true}); const f = fixture(source);
    fs.writeFileSync(path.join(artifacts, 'closure.wat'), f.wat);
    fs.writeFileSync(path.join(artifacts, 'closure.wasm'), f.bytes);
    fs.writeFileSync(path.join(artifacts, 'cases.json'), JSON.stringify(cases, null, 2) + '\n');
  }
  console.log(JSON.stringify(cases, null, 2));
  assert.equal(cases.filter(c => !c.pass).length, 0, 'USER timer clock/lock cases');
}
if (require.main === module) run(process.argv[2]);
module.exports = {fixture, run};
