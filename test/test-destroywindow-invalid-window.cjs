'use strict';

// Tiny production closure, not a full runtime/Windows acceptance test.
// Registry lookup, main promotion, recursive traversal, focus/activation control
// flow and guest-stack frame construction are extracted verbatim. Host calls,
// notification dispatch, resource cleanup and slot retirement are mocked below.
// Slot publication is fixture setup, not CreateWindow; no callback x86 executes.
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict'), crypto = require('node:crypto');
const {sourceFunction} = require('./wat-source-function');
const {compile} = require('../tools/watx');
const root = path.resolve(__dirname, '..');
const REGS = 256, STACK = 2048, WINDOWS = 4096, OWNERS = 5000, THREADS = 5100;
const A = 0x10001, B = 0x10002, C = 0x10020;
const hash = b => crypto.createHash('sha256').update(b).digest('hex');

function closure() {
  const sources = ['src/09a-handlers1-user.wat', 'src/09c0-window-table.wat', 'src/10-helpers.wat']
    .map(p => fs.readFileSync(path.join(root, p), 'utf8'));
  const names = [
    ['handle_DestroyWindow', 'destroy_main_window_lifecycle', 'main_hwnd_successor', 'main_hwnd_adopt'],
    ['wnd_record_addr', 'wnd_table_find', 'wnd_table_get', 'wnd_get_parent', 'wnd_get_owner',
      'wnd_get_thread', 'wnd_thread_addr', 'wnd_get_style', 'wnd_lookup_live', 'wnd_lookup_retired', 'wnd_destroy_recursive'],
    ['wnd_is_effectively_visible'],
  ];
  const functions = names.flatMap((list, i) => list.map(n => [n, sourceFunction(sources[i], n)]));
  const layout = sources[1].match(/\(layout WndRecord[\s\S]*?\(field state_ptr i32\)\)/)[0];
  const hints = ['wnd_find_hint0', 'wnd_find_hint1'].map(n =>
    sources[1].match(new RegExp(`\\(global \\$${n} \\(mut i32\\) \\(i32.const -1\\)\\)`))[0]);
  const signatures = {
    host_get_window_info: '(param i32 i32) (result i32)', current_process_id: '(result i32)',
    wnd_lookup_generation: '(param i32) (result i64)',
    ctrl_get_ex_style: '(param i32) (result i32)', ctrl_table_get_id: '(param i32) (result i32)',
    wnd_uncover_parent: '(param i32)', host_activate_window: '(param i32) (result i32)',
    post_queue_push: '(param i32 i32 i32 i32) (result i32)',
    wnd_send_message: '(param i32 i32 i32 i32) (result i32)',
    timer_kill_hwnd: '(param i32)', capture_live: '(result i32)', capture_store: '(param i32)',
    tme_window_destroyed: '(param i32)', post_queue_purge_hwnd: '(param i32)',
    host_destroy_window: '(param i32)', wnd_table_remove: '(param i32)',
    win16_is_far_proc: '(param i32) (result i32)', gl32: '(param i32) (result i32)', gs32: '(param i32 i32)',
  };
  const constants = {reg_base: REGS, WND_RECORDS: WINDOWS, OWNER_TABLE: OWNERS,
    WND_THREAD_TABLE: THREADS, MAX_WINDOWS: 8, WNDPROC_CTRL_NATIVE: -65534, setfocus_ret_thunk: 0x750000};
  const mutable = {main_hwnd: 0, focus_hwnd: 0, active_hwnd: 0, wndproc_addr: 0,
    last_error: 0, quit_flag: 0, current_thread_id: 1, win16_in_call32: 0, win16_destroy_notified: 0, eip: 0x1234, steps: 99};
  const wat = `${Object.entries(signatures).map(([n, sig]) => `(import "seam" "${n}" (func $${n} ${sig}))`).join('\n')}
    (memory 1 1 shared) (export "memory" (memory 0))
    (region.declare-fixed $WND_LOOKUP_RETIRED (base 6000) (size 8) (align 1))
    ${layout}
    ${Object.entries(constants).map(([n, v]) => `(global $${n} i32 (i32.const ${v}))`).join('\n')}
    ${Object.entries(mutable).map(([n, v]) => `(global $${n} (mut i32) (i32.const ${v})) (export "${n}" (global $${n}))`).join('\n')}
    ${hints.join('\n')}
    ${functions.map(([, text]) => text).join('\n')}
    (export "destroy" (func $handle_DestroyWindow)) (export "find" (func $wnd_table_find))`;
  return {wat, bytes: compile(wat, new Map(), {mode: 'production'}).wasmBinary,
    hashes: Object.fromEntries([...functions, ['layout', layout], ...hints.map((h, i) => [`hint${i}`, h])].map(([n, text]) => [n, hash(text)]))};
}

function fixture(module) {
  let e, capture = 0;
  const trace = [], log = (n, ...args) => trace.push([n, ...args]);
  const seams = {
    host_get_window_info: () => 0, current_process_id: () => 1000,
    // Supplementary seam has no allocation callbacks; full public batch proves reuse.
    wnd_lookup_generation: h => e.find(h)>=0 ? BigInt(h>>>0) : 0n,
    ctrl_get_ex_style: () => 4, ctrl_table_get_id: () => 0,
    wnd_uncover_parent: h => log('uncover', h),
    host_activate_window: h => {log('activate', h); return 1;},
    post_queue_push: (...args) => {log('post', ...args); return 1;},
    wnd_send_message: (...args) => {log('send', ...args); return 0;},
    timer_kill_hwnd: h => log('timers', h), capture_live: () => capture,
    capture_store: h => {capture = h; log('capture', h);},
    tme_window_destroyed: h => log('tracking', h), post_queue_purge_hwnd: h => log('purge', h),
    host_destroy_window: h => log('hostDestroy', h),
    wnd_table_remove: h => {log('remove', h); const slot = e.find(h); if (slot >= 0) write(WINDOWS + slot * 24, 0);},
    win16_is_far_proc: p => Number(p > 0 && p < 0x10000),
    gl32: p => read(p), gs32: (p, v) => write(p, v),
  };
  e = new WebAssembly.Instance(module, {seam: seams}).exports;
  const view = new DataView(e.memory.buffer);
  const read = p => view.getUint32(p, true), write = (p, v) => view.setUint32(p, v, true);
  function publish(slot, hwnd, proc = 0x401000, parent = 0, owner = 0, style = 0x10000000, thread = 1) {
    [hwnd, proc, parent, 0, style, 0].forEach((v, i) => write(WINDOWS + slot * 24 + i * 4, v));
    write(OWNERS + slot * 4, owner); write(THREADS + slot * 4, thread);
  }
  function call(h) {
    trace.length = 0;
    for (let i = 0; i < 32; i += 4) write(REGS + i, 0x12340000 + i);
    write(REGS + 16, STACK); write(STACK, 0x405000); write(STACK + 4, h);
    e.destroy(h, 0, 0, 0, 0, 0);
    for (const i of [4, 8, 12, 20, 24, 28]) assert.equal(read(REGS + i), 0x12340000 + i);
    return {bool: read(REGS), esp: read(REGS + 16), trace: trace.slice(),
      main: e.main_hwnd.value, focus: e.focus_hwnd.value, active: e.active_hwnd.value,
      quit: e.quit_flag.value, eip: e.eip.value, steps: e.steps.value, capture};
  }
  return {e, publish, call, read, write, trace, setCapture: h => {capture = h;}};
}

function run(artifacts) {
  const extracted = closure(), module = new WebAssembly.Module(extracted.bytes), cases = [], observations = [];
  const check = (name, fn) => {try {fn(); cases.push({name, pass: true});}
    catch (error) {cases.push({name, pass: false, error: error.stack});}};
  const invalid = [
    ['NULL empty', 0, () => {}], ['NULL partial', 0, f => f.publish(0, B)],
    ['NULL full', 0, f => {for (let i = 0; i < 8; i++) f.publish(i, B + i);}],
    ['missing empty', A, () => {}], ['missing full', A, f => {for (let i = 0; i < 8; i++) f.publish(i, B + i);}],
    ['missing even', 0x90002, f => f.publish(0, B)], ['negative', -1, () => {}],
    ['stale hint0', A, f => {f.publish(0, A); f.e.find(A); f.publish(0, 0);}],
    ['stale hint1', A, f => {f.publish(0, A); f.publish(7, B); f.e.find(A); f.e.find(B); f.publish(0, 0);}],
    ['hint slot replaced', A, f => {f.publish(0, A); f.e.find(A); f.publish(0, C);}],
    ['stale main and focus', A, f => {f.publish(7, C); f.e.main_hwnd.value = A; f.e.focus_hwnd.value = A; f.e.active_hwnd.value = A;}],
  ];
  for (const [label, h, setup] of invalid) {
    const f = fixture(module); setup(f); f.e.quit_flag.value = 2; f.setCapture(h);
    const before = Buffer.from(f.e.memory.buffer).subarray(WINDOWS, THREADS + 32).toString('hex');
    const state = [f.e.main_hwnd.value, f.e.focus_hwnd.value, f.e.active_hwnd.value];
    const r = f.call(h); observations.push({name: label, ...r});
    check(`${label}: failure BOOL`, () => assert.equal(r.bool, 0));
    check(`${label}: no cleanup notification host seams`, () => assert.deepEqual(r.trace, []));
    check(`${label}: lifecycle and execution state unchanged`, () => {
      assert.deepEqual([r.main, r.focus, r.active], state); assert.equal(r.quit, 2);
      assert.equal(r.eip, 0x1234); assert.equal(r.steps, 99); assert.equal(r.capture, h);
      assert.equal(Buffer.from(f.e.memory.buffer).subarray(WINDOWS, THREADS + 32).toString('hex'), before);
    });
    check(`${label}: stdcall pops 8`, () => assert.equal(r.esp, STACK + 8));
  }
  for (const [label, setup, h] of [
    ['live WNDPROC zero', f => f.publish(0, A, 0), A],
    ['hint0 live', f => {f.publish(0, A); f.e.find(A);}, A],
    ['hint1 live', f => {f.publish(0, A); f.publish(7, B); f.e.find(A); f.e.find(B);}, A],
    ['numeric reused new slot', f => {f.publish(0, A); f.e.find(A); f.publish(0, 0); f.publish(7, A, 0);}, A],
    ['slot reused new numeric', f => {f.publish(0, A); f.e.find(A); f.publish(0, C);}, C],
    ['full live', f => {for (let i = 0; i < 8; i++) f.publish(i, A + i);}, A],
  ]) check(`${label}: valid destruction and repeat failure`, () => {
    const f = fixture(module); setup(f); const r = f.call(h);
    assert.equal(r.bool, 1); assert.equal(r.esp, STACK + 8); assert.equal(f.e.find(h), -1);
    assert.deepEqual(r.trace.map(t => t[0]), ['uncover', 'send', 'send', 'timers', 'tracking', 'purge', 'hostDestroy', 'remove']);
    assert.deepEqual(r.trace.filter(t => t[0] === 'send').map(t => t[2]), [2, 0x82]);
    const repeat = f.call(h); assert.equal(repeat.bool, 0); assert.deepEqual(repeat.trace, []);
  });
  for (const win16 of [0, 1]) check(`focused child, owner activation and main promotion, win16=${win16}`, () => {
    const f = fixture(module);
    f.publish(0, A); f.publish(1, B, 0x402000, A); f.publish(7, C, 0x403000);
    f.write(OWNERS, C); f.e.main_hwnd.value = A; f.e.focus_hwnd.value = B;
    f.e.active_hwnd.value = A; f.e.win16_in_call32.value = win16; f.setCapture(B);
    const r = f.call(A); assert.equal(r.main, C); assert.equal(r.focus, C); assert.equal(r.active, C);
    assert.equal(r.capture, 0); assert.equal(f.e.find(A), -1); assert.equal(f.e.find(B), -1);
    assert.deepEqual(r.trace.filter(t => t[0] === 'hostDestroy'), [['hostDestroy', B], ['hostDestroy', A]]);
    assert.deepEqual(r.trace.filter(t => t[0] === 'activate'), [['activate', C]]);
    if (win16) {assert.equal(r.bool, 1); assert.equal(r.esp, STACK + 8);
      assert.deepEqual(r.trace.filter(t => t[0] === 'post'), [['post', C, 7, 0, 0]]);
    } else {
      assert.equal(r.esp, STACK - 40); assert.equal(r.eip, 0x403000); assert.equal(r.steps, 0);
      assert.deepEqual(Array.from({length: 11}, (_, i) => f.read(STACK - 40 + i * 4)),
        [0x750000, C, 7, 0, 0, 0x405000, 1, 0x1234000c, 0x12340018, 0x1234001c, 0x12340014]);
      // Frame only: the real x86 callback and CACA002A continuation are outside this closure.
    }
  });
  check('last main clears without synthetic quit', () => {
    const f = fixture(module); f.publish(0, A, 0); f.e.main_hwnd.value = A; f.e.quit_flag.value = 2;
    const r = f.call(A); assert.equal(r.bool, 1); assert.equal(r.main, 0); assert.equal(r.quit, 2);
  });
  const summary = {passed: cases.filter(c => c.pass).length, failed: cases.filter(c => !c.pass).length,
    hashes: extracted.hashes, observations, cases};
  if (artifacts) {
    fs.mkdirSync(artifacts, {recursive: true}); fs.writeFileSync(path.join(artifacts, 'closure.wat'), extracted.wat);
    fs.writeFileSync(path.join(artifacts, 'closure.wasm'), extracted.bytes);
    fs.writeFileSync(path.join(artifacts, 'cases.json'), JSON.stringify(summary, null, 2) + '\n');
  }
  console.log(JSON.stringify(summary, null, 2)); assert.equal(summary.failed, 0, 'DestroyWindow tiny production closure');
}
if (require.main === module) run(process.argv[2]);
module.exports = {closure, fixture, run};
