'use strict';

// Compile only verbatim production timer functions, never the main module.
// Registry lookup/owner seams supply two valid caller-owned window handles.
// Public Win16/Win32 creation and capacity are covered by the .js companion.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { sourceFunction } = require('./wat-source-function');
const { compile } = require('../tools/watx');
const root = path.resolve(__dirname, '..');
const TABLE = 4096, SHARED = 8192, REGS = 256, MAX = 16, SIZE = 20;

function fixture() {
  const groups = {
    '09a-handlers.wat': ['timer_set_id', 'timer_kill'],
    '09a-handlers1-user.wat': ['timer_next_auto_id', 'handle_SetTimer'],
  };
  const bodies = Object.entries(groups).flatMap(([file, names]) => {
    const source = fs.readFileSync(path.join(root, 'src', file), 'utf8');
    return names.map(n => sourceFunction(source, n));
  }).join('\n');
  const wat = `(memory 1 1 shared) (export "memory" (memory 0))
    (import "seam" "clock" (func $host_get_ticks (result i32)))
    (import "seam" "owner" (func $wnd_get_thread (param i32) (result i32)))
    (import "seam" "find" (func $wnd_table_find (param i32) (result i32)))
    (import "seam" "acquire" (func $lock_wnd_acquire))
    (import "seam" "release" (func $lock_wnd_release))
    (global $TIMER_TABLE i32 (i32.const ${TABLE}))
    (global $TIMER_SHARED i32 (i32.const ${SHARED}))
    (global $TIMER_MAX i32 (i32.const ${MAX}))
    (global $TIMER_ENTRY_SIZE i32 (i32.const ${SIZE}))
    (global $reg_base i32 (i32.const ${REGS}))
    (global $tick_count (mut i32) (i32.const 0))
    (global $current_thread_id (mut i32) (i32.const 1))
    (export "thread" (global $current_thread_id))
    ${bodies}
    (export "set" (func $timer_set_id))
    (export "kill" (func $timer_kill))
    (export "wrapper" (func $handle_SetTimer))`;
  let lock = 0, acquires = 0, releases = 0, clock = 123;
  const compiled = compile(wat, new Map(), { mode: 'production' });
  assert.ok(compiled.success && compiled.wasmBinary, compiled.error || 'capacity fixture compiles');
  const bytes = compiled.wasmBinary;
  const e = new WebAssembly.Instance(new WebAssembly.Module(bytes), { seam: {
    clock: () => { assert.equal(lock, 0); return clock; },
    owner: h => { assert.equal(lock, 0); return h ? 1 : 0; },
    find: h => { assert.equal(lock, 0); return h === 0x10001 ? 0 : h === 0x10002 ? 1 : -1; },
    acquire: () => { assert.equal(lock, 0); lock = 1; acquires++; },
    release: () => { assert.equal(lock, 1); lock = 0; releases++; },
  } }).exports;
  const read = p => new DataView(e.memory.buffer).getInt32(p, true);
  const balanced = () => { assert.equal(lock, 0); assert.equal(acquires, releases); };
  const call = (fn, ...args) => { const before = acquires; const v = fn(...args);
    balanced(); assert.equal(acquires, before + 1); return v; };
  const set = (h, id, interval = 10, callback = 0) => call(e.set, h, id, interval, callback);
  const wrapper = (h, id, interval = 10, callback = 0) => {
    const esp = read(REGS + 16);
    call(e.wrapper, h, id, interval, callback, 0, 0);
    assert.equal(read(REGS + 16), esp + 20); return read(REGS);
  };
  const records = () => ({ table: Buffer.from(e.memory.buffer, TABLE, MAX * SIZE).toString('hex'),
    owners: Buffer.from(e.memory.buffer, SHARED + 16, MAX * 4).toString('hex'), count: read(SHARED) });
  const row = i => Array.from({ length: 5 }, (_, j) => read(TABLE + i * SIZE + j * 4));
  const fill = () => { for (let i = 0; i < MAX; i++) assert.equal(set(0x10001, i + 1), i + 1);
    assert.equal(read(SHARED), MAX); };
  return { e, wat, bytes, set, wrapper, records, row, fill, read, balanced,
    kill: (h, id) => call(e.kill, h, id), clock: v => { clock = v; } };
}

function run(artifacts) {
  const cases = [];
  const check = (name, fn) => { try { fn(); cases.push({ name, pass: true }); }
    catch (error) { cases.push({ name, pass: false, error: error.stack }); } };
  for (const route of ['set', 'wrapper']) {
    for (const [name, hwnd, id, thread] of [
      ['new window', 0x10002, 99, 1], ['new explicit thread', 0, 99, 1],
      ['automatic ID', 0, 0, 1], ['other thread same ID', 0, 77, 2],
      ['new window ID zero', 0x10002, 0, 1],
    ]) check(`${route}: full table rejects ${name} without record mutation`, () => {
      const f = fixture();
      // Include a thread-owned record so another queue cannot replace it.
      assert.equal(f.set(0, 77), 77);
      for (let i = 1; i < MAX; i++) f.set(0x10001, i);
      f.e.thread.value = thread;
      const before = f.records();
      const result = f[route](hwnd, id, 42, 0x123456);
      assert.deepEqual(f.records(), before);
      assert.equal(result, 0);
      f.balanced();
    });
    check(`${route}: replace window timer at capacity and reuse cancelled slot`, () => {
      const f = fixture(); f.fill(); f.clock(456);
      assert.ok(f[route](0x10001, 8, 99, 0x123456));
      assert.deepEqual(f.row(7), [0x10001, 8, 99, 456, 0x123456]);
      assert.equal(f.read(SHARED), MAX);
      assert.equal(f.kill(0x10001, 8), 1); assert.equal(f.read(SHARED), MAX - 1);
      assert.equal(f[route](0, 0, 33, 0x654321), 0x1001);
      assert.deepEqual(f.row(7), [0, 0x1001, 33, 456, 0x654321]);
      assert.equal(f.read(SHARED), MAX); assert.equal(f.kill(0, 999), 0);
    });
    check(`${route}: replace thread timer at capacity`, () => {
      const f = fixture(); assert.equal(f.set(0, 77), 77);
      for (let i = 1; i < MAX; i++) f.set(0x10001, i);
      f.clock(789); assert.equal(f[route](0, 77, 55, 0x1234), 77);
      assert.deepEqual(f.row(0), [0, 77, 55, 789, 0x1234]); assert.equal(f.read(SHARED), MAX);
    });
  }
  check('HWND ID zero retains stored identity and wrapper success at capacity', () => {
    const f = fixture(); assert.ok(f.wrapper(0x10001, 0));
    assert.deepEqual(f.row(0), [0x10001, 0, 10, 123, 0]);
    for (let i = 1; i < MAX; i++) f.set(0x10001, i);
    assert.ok(f.wrapper(0x10001, 0, 88, 0x1234));
    assert.deepEqual(f.row(0), [0x10001, 0, 88, 123, 0x1234]);
    assert.equal(f.read(SHARED), MAX); assert.equal(f.kill(0x10001, 0), 1);
  });
  check('automatic collision does not replace existing thread timer', () => {
    const f = fixture(); f.set(0, 0x1001, 44, 0x1234);
    assert.equal(f.wrapper(0, 0), 0x1002);
    assert.deepEqual(f.row(0), [0, 0x1001, 44, 123, 0x1234]); assert.equal(f.read(SHARED), 2);
  });
  if (artifacts) {
    fs.mkdirSync(artifacts, { recursive: true }); const f = fixture();
    fs.writeFileSync(path.join(artifacts, 'closure.wat'), f.wat);
    fs.writeFileSync(path.join(artifacts, 'closure.wasm'), f.bytes);
    fs.writeFileSync(path.join(artifacts, 'cases.json'), JSON.stringify(cases, null, 2) + '\n');
  }
  console.log(JSON.stringify(cases, null, 2));
  assert.equal(cases.filter(c => !c.pass).length, 0, 'production timer capacity cases');
}
if (require.main === module) run(process.argv[2]);
module.exports = { fixture, run };
