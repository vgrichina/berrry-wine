'use strict';

// Small production closure only: no main module, original app, or retained run.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { sourceFunction } = require('./wat-source-function');
const { compile } = require('../tools/watx');
const { closure, complete, form } = require('./helpers/wat-closure-fixture');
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

function fixture({tailCalls = true, setupControls = false} = {}) {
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
  const imports = [...new Set([...bodies.matchAll(/\(call \$([\w]+)/g)].map(m => m[1]))]
    .filter(n => !declared.has(n));
  // Keep the existing host/GDI/ABI model, but obtain every import signature
  // from the maintained production closure. Newly reached subsystems are real
  // bodies or exact-signature traps, never guessed one-argument no-ops.
  const outside = new Set(['mdi_client_state', 'mdi_client_active',
    'mdi_client_next_child', 'menu_remove_item', 'win16_mdi_activate_continue']);
  const modeled = (`host_get_ticks wnd_get_thread lock_wnd_acquire lock_wnd_release
    shared_post_queue_matches gs32 msg_store_input_tail post_queue_push_flags_observed gl32
    mm_timer_thread_owned mm_timer_due_slot mm_timer_consume_slot host_get_window_info
    current_process_id wnd_lookup_generation wnd_get_parent wnd_get_owner
    destroy_main_window_lifecycle wnd_uncover_parent wnd_table_get host_activate_window
    main_hwnd_adopt main_hwnd_successor post_queue_push tme_window_destroyed focus_publish
    host_set_window_class gdi_window_surface_release gl_sw_delete_drawable heap_free
    wnd_bg_brush_reset_slot wnd_class_cursor_reset_slot nc_flags_reset_slot title_table_reset_slot
    client_rect_reset_slot wnd_region_reset_slot paint_flag_reset_slot ctrl_table_reset_slot
    richedit_format_reset_slot wnd_owner_reset_slot menu_data_reset_slot dialog_state_reset_slot
    wnd_unicode_reset_slot wnd_extra_reset_slot wnd_z_reset_slot wnd_thread_reset_slot
    shared_post_queue_purge_hwnd wnd_legacy_dc_release win16_h16_forget_window
    wnd_own_dc_addr_for_slot wnd_own_dc_reset_slot wnd_get_style ctrl_get_ex_style
    wnd_send_message ctrl_table_get_id win16_is_far_proc capture_live capture_store
    post_queue_purge_hwnd host_destroy_window win16_h32 win16_arg16 win16_arg32
    win16_call32_begin win16_call32_end win16_api_return win16_cont_resume
    ctrl_table_get_class`).trim().split(/\s+/);
  // Future callees outside this explicit model are supplied by complete(),
  // which traps if a test unexpectedly reaches their subsystem.
  assert(imports.filter(n => outside.has(n)).includes('menu_remove_item'));
  const signatures = closure({real: [], roots: modeled.map(n => '$' + n), passthrough: []}).traps;
  // The index sees the earlier export reference for this name as a func.
  // Read its actual declaration, using the same balanced source extractor.
  const exStyle = sourceFunction(fs.readFileSync(path.join(root, 'src/09c3-controls.wat'), 'utf8'), 'ctrl_get_ex_style');
  const exStyleSignature = exStyle.match(/^\(func \$ctrl_get_ex_style((?:\s*\((?:param|result)[^)]*\))*)/)[1];
  signatures.set('$ctrl_get_ex_style', `(func $ctrl_get_ex_style ${exStyleSignature} (unreachable))`);
  const importText = modeled.map(n => '(import "seam" "' + n + '" ' +
    signatures.get('$' + n).replace(/\s*\(unreachable\)\)$/, ')') + ')').join('\n');
  const body = `(memory 1 1 shared)
    (export "memory" (memory 0))
    (region.declare-fixed $WND_LOOKUP_RETIRED (base 2048) (size 16) (align 1))
    ${layout}
    ${globals.filter(n => n in values).map(n => `(global $${n} (mut i32) (i32.const ${values[n]}))`).join('\n')}
    ${importText}
    ${bodies}
    ${Object.values(groups).flat().filter(n => !bodies.includes(`(export "${n}")`))
      .map(n => `(export "${n}" (func $${n}))`).join('\n')}
    (export "tid" (global $current_thread_id))`;
  const support = complete(body, {real: ['$mdi_client_state', '$mdi_client_active',
    '$wnd_get_state_ptr', '$menu_remove_item'],
    supplyOptions: {regionTop: 65536, regionFloor: 16384}});
  const wat = body + '\n' + support + '\n(export "fixture_mdi_state" (func $mdi_client_state))';
  const options = {mode: 'production', tailCalls};
  if (setupControls) {
    const wrong = wat.replace(sourceFunction(support, 'menu_remove_item'),
      '(func $menu_remove_item (param i32) (result i32) (unreachable))');
    const arity = compile(wrong, new Map(), options);
    assert(!arity.success && /menu_remove_item: expected 1 args, got 4/.test(arity.error), arity.error);
    const missing = compile(wat.replace(sourceFunction(support, 'menu_remove_item'), ''), new Map(), options);
    assert(!missing.success && /Unknown function '\$menu_remove_item'/.test(missing.error), missing.error);
    const tickDeclaration = form(support, support.indexOf('(global $tick_count '));
    const missingGlobal = compile(wat.replace(tickDeclaration, ''), new Map(), options);
    assert(!missingGlobal.success && /Unknown global '\$tick_count'/.test(missingGlobal.error), missingGlobal.error);
  }
  let e, clock = 0, args = [], lock = 0, resumed = 0, controlClass = 0;
  const seam = Object.fromEntries(modeled.map(n => [n, () => 0]));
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
    ctrl_table_get_class: () => controlClass,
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
  const built = compile(wat, new Map(), options);
  assert.ok(built.success, built.error || built.message);
  const bytes = built.wasmBinary;
  e = new WebAssembly.Instance(new WebAssembly.Module(bytes), { seam }).exports;
  const read = p => new DataView(e.memory.buffer).getInt32(p, true);
  const write = (p, v) => new DataView(e.memory.buffer).setInt32(p, v, true);
  const window = (slot, h, parent = 0) => { write(12288 + slot * 24, h); write(12288 + slot * 24 + 4, 0x170100); write(12288 + slot * 24 + 8, parent); };
  if (setupControls) {
    // The isolated model has no MDI controls. Prove the real production query
    // rejects a non-MDI class even with state, and admits class 33's state.
    window(0, 0x10001); write(12288 + 20, 15360);
    controlClass = 32; assert.equal(e.fixture_mdi_state(0x10001), 0);
    controlClass = 33; assert.equal(e.fixture_mdi_state(0x10001), 15360);
    assert.equal(e.fixture_mdi_state(0x10002), 0);
    controlClass = 0; new Uint8Array(e.memory.buffer, 12288, 24).fill(0);
  }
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

function run(artifacts, options = {}) {
  if (options.setupControls) fixture(options);
  options = {...options, setupControls: false};
  const cases = [];
  const check = (name, fn) => { try { fn(); cases.push({ name, pass: true }); }
    catch (error) { cases.push({ name, pass: false, error: error.stack }); } };
  check('Win16 registration, ID zero, replacement and cancellation', () => {
    const f = fixture(options); f.window(0, 0x10001);
    assert.equal(f.set(0x10001, 0), 1); assert.equal(f.count(), 1);
    f.clock(10); assert.deepEqual(f.due(), [0x10001, 0x113, 0, 0]);
    f.set(0x10001, 0, 30, 0x270400); assert.equal(f.count(), 1);
    f.clock(39); assert.equal(f.due(), null);
    f.clock(40); assert.deepEqual(f.due(), [0x10001, 0x113, 0, 0x270400]);
    f.kill(0x10001, 0); assert.equal(f.count(), 0);
    f.clock(100); assert.equal(f.due(), null);
  });
  check('NULL KillTimer is exact ID and calling thread, never all-window cancellation', () => {
    const f = fixture(options); f.window(0, 0x10001); f.window(1, 0x10002);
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
    const f = fixture(options); const a = f.set(0, 0), b = f.set(0, 0);
    assert.ok(a && b && a !== b); assert.equal(f.count(), 2);
    f.kill(0, a); f.clock(10); assert.deepEqual(f.due(), [0, 0x113, b, 0]);
  });
  check('zero and unknown window retirement preserve thread and unrelated timers', () => {
    const f = fixture(options); f.window(0, 0x10001);
    f.set(0x10001, 7); f.set(0, 7, 10, 0x270400);
    f.e.wnd_table_remove(0); f.e.wnd_table_remove(0x10004);
    assert.equal(f.count(), 2);
    assert.equal(f.e.timer_kill(0x10004, 7), 0);
    assert.equal(f.e.timer_kill(0, 8), 0); assert.equal(f.count(), 2);
    f.clock(10); assert.deepEqual(f.due(), [0x10001, 0x113, 7, 0]);
    assert.deepEqual(f.due(), [0, 0x113, 7, 0x270400]);
  });
  check('readiness probe neither consumes nor protects a retired timer', () => {
    const f = fixture(options); f.window(0, 0x10001); f.set(0x10001, 2, 10, 0x270400);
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
    const f = fixture(options); f.window(0, 0x10001); f.window(1, 0x10002, 0x10001); f.window(2, 0x10003);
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
    fs.mkdirSync(artifacts, { recursive: true }); const f = fixture(options);
    fs.writeFileSync(path.join(artifacts, 'closure.wat'), f.wat);
    fs.writeFileSync(path.join(artifacts, 'closure.wasm'), f.bytes);
    fs.writeFileSync(path.join(artifacts, 'cases.json'), JSON.stringify(cases, null, 2) + '\n');
  }
  console.log(JSON.stringify(cases, null, 2));
  assert.equal(cases.filter(c => !c.pass).length, 0, 'isolated production lifetime cases');
}
if (require.main === module) run(process.argv.find(a => !a.startsWith('--') && a !== process.argv[0] && a !== process.argv[1]),
  {tailCalls: !process.argv.includes('--compat'), setupControls: true});
module.exports = { fixture, run };
