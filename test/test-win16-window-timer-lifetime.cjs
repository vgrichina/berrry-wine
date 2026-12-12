'use strict';

// Small production closure only: no main module, original app, or retained run.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { sourceFunction } = require('./wat-source-function');
const { compile } = require('../tools/watx');
const root = path.resolve(__dirname, '..');
const groups = {
  '09a-handlers.wat': ['timer_set_id', 'timer_kill', 'timer_kill_hwnd',
    'timer_check_due', 'timer_check_due_filtered', 'timer_consume_due_tick'],
  '09a-handlers1-user.wat': ['timer_next_auto_id', 'handle_SetTimer',
    'handle_KillTimer', 'handle_DestroyWindow'],
  '09c0-window-table.wat': ['wnd_record_addr', 'wnd_table_find',
    'wnd_table_remove', 'wnd_destroy_recursive', 'wnd_lookup_live', 'wnd_lookup_retired'],
  '09c3a-dialog-runtime.wat': ['wnd_destroy_tree', 'wnd_destroy_children'],
  '09e-win16-api.wat': ['win16_SetTimer', 'win16_KillTimer', 'win16_destroy_finish'],
};

function fixture() {
  const sources = Object.fromEntries(Object.keys(groups).map(file =>
    [file, fs.readFileSync(path.join(root, 'src', file), 'utf8')]));
  const bodies = Object.entries(groups).flatMap(([file, names]) =>
    names.map(name => sourceFunction(sources[file], name))).join('\n');
  // Extract the production layout too; these functions retain their field ops.
  const layout = sources['09c0-window-table.wat'].match(/\(layout WndRecord[\s\S]*?\(field state_ptr i32\)\)/)[0];
  const values = { TIMER_TABLE: 4096, TIMER_SHARED: 8192, TIMER_MAX: 16,
    TIMER_ENTRY_SIZE: 20, WND_RECORDS: 12288, MAX_WINDOWS: 8, reg_base: 256,
    current_thread_id: 1, wnd_find_hint0: -1, wnd_find_hint1: -1 };
  const globals = [...new Set([...bodies.matchAll(/global\.(?:get|set) \$([\w]+)/g)].map(m => m[1]))];
  const declared = new Set(Object.values(groups).flat());
  // These explicit seams isolate GDI/host/focus/guest ABI and MM timers.
  // Timer storage, polling, removal and both destruction paths remain real.
  const results = new Set(['host_get_ticks', 'wnd_get_thread', 'focus_publish',
    'wnd_own_dc_addr_for_slot', 'capture_live', 'wnd_table_get', 'win16_is_far_proc',
    'wnd_send_message', 'post_queue_push', 'mm_timer_thread_owned', 'mm_timer_due_slot',
    'gl32', 'wnd_get_parent', 'wnd_get_owner', 'host_activate_window',
    'wnd_lookup_live', 'win16_arg16', 'win16_arg32', 'win16_h32',
    'shared_post_queue_matches', 'post_queue_push_flags_observed', 'host_get_window_info',
    'current_process_id', 'ctrl_get_ex_style', 'ctrl_table_get_id', 'main_hwnd_successor', 'wnd_get_style']);
  const counts = { host_get_ticks: 0, lock_wnd_acquire: 0, lock_wnd_release: 0,
    capture_live: 0, mm_timer_thread_owned: 0, mm_timer_due_slot: 0, current_process_id: 0,
    win16_call32_end: 0, win16_cont_resume: 0, host_set_window_class: 2, host_get_window_info: 2,
    win16_h16_forget_window: 2, gs32: 2, msg_store_input_tail: 4,
    post_queue_push: 4, wnd_send_message: 4, shared_post_queue_matches: 5,
    post_queue_push_flags_observed: 6 };
  const imports = [...new Set([...bodies.matchAll(/\(call \$([\w]+)/g)].map(m => m[1]))]
    .filter(n => !declared.has(n));
  const wat = `(memory 1 1 shared)
    (export "memory" (memory 0))
    (region.declare-fixed $WND_LOOKUP_RETIRED (base 2048) (size 16) (align 1))
    ${layout}
    ${globals.map(n => `(global $${n} (mut i32) (i32.const ${values[n] ?? 0}))`).join('\n')}
    ${imports.map(n => `(import "seam" "${n}" (func $${n}
      ${Array(counts[n] ?? 1).fill('(param i32)').join(' ')}
      ${n === 'wnd_lookup_generation' ? '(result i64)' : results.has(n) ? '(result i32)' : ''}))`).join('\n')}
    ${bodies}
    ${Object.values(groups).flat().filter(n => !bodies.includes(`(export "${n}")`))
      .map(n => `(export "${n}" (func $${n}))`).join('\n')}
    (export "tid" (global $current_thread_id))`;
  let e, clock = 0, args = [], lock = 0, resumed = 0;
  const seam = Object.fromEntries(imports.map(n => [n, () => 0]));
  Object.assign(seam, {
    host_get_ticks: () => { assert.equal(lock, 0); return clock; },
    lock_wnd_acquire: () => { lock++; },
    lock_wnd_release: () => { assert.ok(lock > 0); lock--; },
    wnd_get_thread: h => h ? 1 : 0,
    current_process_id: () => 1000,
    // No allocation callbacks in this supplementary timer closure; the full
    // public DestroyWindow batch covers actual generation reuse.
    wnd_lookup_generation: h => e.wnd_table_find(h) >= 0 ? BigInt(h >>> 0) : 0n,
    ctrl_get_ex_style: () => 4, ctrl_table_get_id: () => 0,
    gs32: (p, v) => new DataView(e.memory.buffer).setInt32(p, v, true),
    gl32: p => new DataView(e.memory.buffer).getInt32(p, true),
    win16_arg16: i => args[i] & 65535,
    win16_arg32: i => (args[i] | (args[i + 1] << 16)),
    win16_h32: h => h ? 0x10000 + h : 0,
    mm_timer_thread_owned: () => 1,
    // The real two-argument wrapper asks for an unfiltered query. Filtering
    // itself is covered by the queue tests; lifetime polling must admit it.
    shared_post_queue_matches: (h, m, filter, min, max) => {
      assert.deepEqual([filter, min, max], [0, 0, 0]); return 1;
    },
    win16_cont_resume: () => { resumed++; },
    wnd_table_get: h => { const i = e.wnd_table_find(h); return i < 0 ? 0 : read(12288 + i * 24 + 4); },
    wnd_get_parent: h => { const i = e.wnd_table_find(h); return i < 0 ? 0 : read(12288 + i * 24 + 8); },
    // The test does not execute guest notifications or host/GDI teardown.
  });
  const built = compile(wat, new Map(), { mode: 'production' });
  assert.ok(built.success, built.error || built.message);
  const bytes = built.wasmBinary;
  e = new WebAssembly.Instance(new WebAssembly.Module(bytes), { seam }).exports;
  const read = p => new DataView(e.memory.buffer).getInt32(p, true);
  const write = (p, v) => new DataView(e.memory.buffer).setInt32(p, v, true);
  const window = (slot, h, parent = 0) => { write(12288 + slot * 24, h); write(12288 + slot * 24 + 4, 0x170100); write(12288 + slot * 24 + 8, parent); };
  const set = (h, id, interval = 10, proc = 0) => {
    args = [proc & 65535, proc >>> 16, interval, id, h & 65535];
    e.win16_SetTimer(); assert.equal(lock, 0); return read(256);
  };
  const kill = (h, id) => { args = [id, h & 65535]; e.win16_KillTimer(); assert.equal(lock, 0); };
  const due = (consume = 1) => e.timer_check_due(1024, consume) ?
    [read(1024), read(1028), read(1032), read(1036)] : null;
  return { e, wat, bytes, read, write, window, set, kill, due,
    clock: v => { clock = v; }, count: () => read(8192), resumed: () => resumed };
}

function run(artifacts) {
  const cases = [];
  const check = (name, fn) => { try { fn(); cases.push({ name, pass: true }); }
    catch (error) { cases.push({ name, pass: false, error: error.stack }); } };
  check('Win16 registration, ID zero, replacement and cancellation', () => {
    const f = fixture(); f.window(0, 0x10001);
    assert.equal(f.set(0x10001, 0), 1); assert.equal(f.count(), 1);
    f.clock(10); assert.deepEqual(f.due(), [0x10001, 0x113, 0, 0]);
    f.set(0x10001, 0, 30, 0x270400); assert.equal(f.count(), 1);
    f.clock(39); assert.equal(f.due(), null);
    f.clock(40); assert.deepEqual(f.due(), [0x10001, 0x113, 0, 0x270400]);
    f.kill(0x10001, 0); assert.equal(f.count(), 0);
    f.clock(100); assert.equal(f.due(), null);
  });
  check('NULL KillTimer is exact ID and calling thread, never all-window cancellation', () => {
    const f = fixture(); f.window(0, 0x10001); f.window(1, 0x10002);
    f.set(0x10001, 7); f.set(0x10002, 7); f.set(0, 7, 10, 0x270400);
    f.e.tid.value = 2; f.set(0, 7, 10, 0x280500);
    f.kill(0, 7); assert.equal(f.count(), 3); f.clock(10); assert.equal(f.due(), null);
    f.e.tid.value = 1;
    assert.deepEqual(f.due(), [0x10001, 0x113, 7, 0]);
    assert.deepEqual(f.due(), [0x10002, 0x113, 7, 0]);
    assert.deepEqual(f.due(), [0, 0x113, 7, 0x270400]);
    f.kill(0, 7); assert.equal(f.count(), 2);
    assert.equal(f.e.timer_kill(0, 7), 0);
  });
  check('NULL automatic IDs allocate independently', () => {
    const f = fixture(); const a = f.set(0, 0), b = f.set(0, 0);
    assert.ok(a && b && a !== b); assert.equal(f.count(), 2);
    f.kill(0, a); f.clock(10); assert.deepEqual(f.due(), [0, 0x113, b, 0]);
  });
  check('zero and unknown window retirement preserve thread and unrelated timers', () => {
    const f = fixture(); f.window(0, 0x10001);
    f.set(0x10001, 7); f.set(0, 7, 10, 0x270400);
    f.e.wnd_table_remove(0); f.e.wnd_table_remove(0x10004);
    assert.equal(f.count(), 2);
    assert.equal(f.e.timer_kill(0x10004, 7), 0);
    assert.equal(f.e.timer_kill(0, 8), 0); assert.equal(f.count(), 2);
    f.clock(10); assert.deepEqual(f.due(), [0x10001, 0x113, 7, 0]);
    assert.deepEqual(f.due(), [0, 0x113, 7, 0x270400]);
  });
  check('readiness probe neither consumes nor protects a retired timer', () => {
    const f = fixture(); f.window(0, 0x10001); f.set(0x10001, 2, 10, 0x270400);
    f.clock(10);
    assert.deepEqual(f.due(0), [0x10001, 0x113, 2, 0x270400]);
    assert.deepEqual(f.due(0), [0x10001, 0x113, 2, 0x270400]);
    f.e.win16_destroy_finish(0x10001, 1);
    assert.equal(f.due(), null); assert.equal(f.count(), 0);
  });
  for (const [name, destroy] of [
    ['ordinary Win16 teardown', f => f.e.win16_destroy_finish(0x10001, 0)],
    ['modal Win16 teardown', f => f.e.win16_destroy_finish(0x10001, 1)],
    ['shared direct retirement', f => f.e.wnd_table_remove(0x10001)],
    ['native tree teardown', f => f.e.wnd_destroy_tree(0x10001)],
  ]) check(name + ' cancels root and child timers while preserving unrelated and NULL timers', () => {
    const f = fixture(); f.window(0, 0x10001); f.window(1, 0x10002, 0x10001); f.window(2, 0x10003);
    f.set(0x10001, 0); f.set(0x10001, 2, 10, 0x270400);
    f.set(0x10002, 2); f.set(0x10003, 2); f.set(0, 2, 10, 0x280500);
    destroy(f);
    assert.equal(f.e.wnd_table_find(0x10001), -1);
    if (name === 'shared direct retirement') f.e.wnd_table_remove(0x10002);
    else assert.equal(f.e.wnd_table_find(0x10002), -1);
    f.clock(10); assert.deepEqual(f.due(), [0x10003, 0x113, 2, 0], 'poll must skip destroyed HWNDs');
    assert.equal(f.count(), 2, 'no dead-HWND timer records remain');
    assert.deepEqual(f.due(), [0, 0x113, 2, 0x280500]); assert.equal(f.due(), null);
    // Synthetic reuse tests the stronger invariant; production HWNDs increase.
    f.window(0, 0x10001); f.clock(100); f.kill(0x10003, 2); f.kill(0, 2);
    assert.equal(f.due(), null, 'reused numeric HWND inherits no timer');
    f.set(0x10001, 2, 10, 0x290600); f.clock(110);
    assert.deepEqual(f.due(), [0x10001, 0x113, 2, 0x290600]);
    f.e.wnd_table_remove(0x10001); f.e.wnd_table_remove(0x10001);
    assert.equal(f.count(), 0, 'repeat cleanup must not underflow');
  });
  if (artifacts) {
    fs.mkdirSync(artifacts, { recursive: true }); const f = fixture();
    fs.writeFileSync(path.join(artifacts, 'closure.wat'), f.wat);
    fs.writeFileSync(path.join(artifacts, 'closure.wasm'), f.bytes);
    fs.writeFileSync(path.join(artifacts, 'cases.json'), JSON.stringify(cases, null, 2) + '\n');
  }
  console.log(JSON.stringify(cases, null, 2));
  assert.equal(cases.filter(c => !c.pass).length, 0, 'isolated production lifetime cases');
}
if (require.main === module) run(process.argv[2]);
module.exports = { fixture, run };
