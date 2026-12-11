'use strict';

// Compile only the actual modal route/send and (in the ABI cases) entry/push
// functions. Host services, handle/selector translation and thread ownership
// are explicit seams. No full emulator module or retained run is needed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { sourceFunction } = require('./wat-source-function');
const { compile } = require('../tools/watx');
const root = path.resolve(__dirname, '..');
const dialog = fs.readFileSync(path.join(root, 'src/09e2-win16-dialog.wat'), 'utf8');
const api = fs.readFileSync(path.join(root, 'src/09e-win16-api.wat'), 'utf8');
const route = sourceFunction(dialog, 'win16_dlg_route');
const send = sourceFunction(dialog, 'win16_dlg_send');
const enter = sourceFunction(api, 'win16_enter_wndproc');
const push = sourceFunction(api, 'win16_push16');

// Fixture handles and far addresses deliberately differ from each other.
const DLG = 0x10002, MAIN = 0x10001, CHILD = 0x10003;
const WNDPROC = 0x170100, DLGPROC = 0x1F0300, CALLBACK = 0x270400;
const NATIVE = 0xFFFF0001 | 0, DIALOG_MARKER = 0xFFFF0002 | 0;
const THUNK = 0xF7, PUMP = 0xA0, TIMER = 0x113, ID = 42;
const signatures = [
  ['win16_enter_wndproc', 7, false], ['win16_h16', 1, true],
  ['host_get_ticks', 0, true], ['host_log_i32', 1, false],
  ['defwndproc_do_ncpaint', 1, false], ['defwndproc_do_nccalcsize', 1, false],
  ['host_erase_background', 2, true], ['paint_flush_visible_native_children', 1, true],
  ['paint_flag_clear_hwnd', 1, false], ['update_clear_hwnd', 1, false],
  ['wnd_table_get', 1, true], ['dialog_proc_get', 1, true], ['wat_wndproc_dispatch', 4, true],
];
function importFunction(namespace, name, count, result) {
  return `(import "${namespace}" "${name}" (func $${name}
    ${count ? `(param ${Array(count).fill('i32').join(' ')})` : ''}
    ${result ? '(result i32)' : ''}))`;
}
const globals = `
  (global $win16_trace i32 (i32.const 0))
  (global $post_queue_count i32 (i32.const 0))
  (global $win16_dlg_close_pending (mut i32) (i32.const 0))
  (global $WNDPROC_DIALOG i32 (i32.const ${DIALOG_MARKER}))
  (global $WIN16_THUNK_SEL i32 (i32.const ${THUNK}))
  (global $WIN16_DLG_PUMP i32 (i32.const ${PUMP}))`;
const fail = name => () => { throw Error(`unexpected seam: ${name}`); };
let cases = 0;
function instantiate(realEntry = false) {
  const state = { calls: [], target: WNDPROC, ticks: 0x89ABCDEF | 0,
    dataSelector: 0x37, prologue: 0x90909090, view: null };
  const record = (name, value) => (...args) => { state.calls.push([name, ...args]); return value; };
  const seam = {
    win16_enter_wndproc: record('guest'), win16_h16: hwnd => hwnd & 0xFFFF,
    host_get_ticks: () => { state.calls.push(['ticks']); return state.ticks; },
    host_log_i32: fail('trace'),
    defwndproc_do_ncpaint: record('ncpaint'), defwndproc_do_nccalcsize: record('nccalc'),
    host_erase_background: record('erase', 1),
    paint_flush_visible_native_children: record('children', 1),
    paint_flag_clear_hwnd: record('clearPaint'), update_clear_hwnd: record('clearUpdate'),
    wnd_table_get: hwnd => { state.calls.push(['lookup', hwnd]); return state.target; },
    dialog_proc_get: record('dialogLookup', DLGPROC),
    wat_wndproc_dispatch: record('native', 0),
  };
  let wat = signatures.filter(([name]) => !realEntry || name !== 'win16_enter_wndproc')
    .map(args => importFunction('seam', ...args)).join('\n') + globals + '\n' + send + '\n' + route;
  const abi = {};
  if (realEntry) {
    // The guest memory and selector map are small fixture services; frame
    // construction and callback entry remain verbatim production functions.
    const abiSignatures = [['gs16', 2, false], ['gl32', 1, true], ['win16_h32', 1, true],
      ['wnd_get_thread', 1, true], ['win16_thread_send_park', 0, false],
      ['win16_msg_lparam16', 2, true], ['win16_proc_data_sel', 1, true],
      ['win16_set_sreg', 2, false]];
    wat += '\n' + abiSignatures.map(args => importFunction('abi', ...args)).join('\n') + `
      (memory 1) (export "memory" (memory 0))
      (global $reg_base i32 (i32.const 0))
      (global $seg_base_cs (mut i32) (i32.const 0))
      (global $eip (mut i32) (i32.const 0))
      (global $steps (mut i32) (i32.const 99))
      (global $current_thread_id i32 (i32.const 1))
      ${['send_target_tid', 'send_hwnd', 'send_msg', 'send_wparam', 'send_lparam', 'send_post_kind']
        .map(name => `(global $${name} (mut i32) (i32.const 0))`).join('\n')}
      (func (export "csBase") (param $v i32) (global.set $seg_base_cs (local.get $v)))
      (func (export "eip") (result i32) (global.get $eip))
      (func (export "steps") (result i32) (global.get $steps))
      (func (export "resetSteps") (global.set $steps (i32.const 99)))
      ${push}
      ${enter}`;
    Object.assign(abi, {
      gs16: (p, value) => state.view.setUint16(p, value, true),
      gl32: p => { state.calls.push(['readCode', p]); return state.prologue; },
      win16_h32: hwnd => hwnd ? 0x10000 + hwnd : 0,
      wnd_get_thread: () => 1, win16_thread_send_park: fail('cross-thread park'),
      win16_msg_lparam16: (msg, lp) => { assert.equal(msg, TIMER); return lp; },
      win16_proc_data_sel: proc => { state.calls.push(['data', proc]); return state.dataSelector; },
      win16_set_sreg: (which, sel) => {
        assert.equal(which, 1, 'entry changes CS only');
        state.calls.push(['cs', sel]); state.exports.csBase(sel << 4);
      },
    });
  }
  wat += '\n(export "route" (func $win16_dlg_route))';
  const compiled = compile(wat, new Map(), { mode: 'production' });
  assert.ok(compiled.success, compiled.error || compiled.message);
  const bytes = compiled.wasmBinary;
  state.exports = new WebAssembly.Instance(new WebAssembly.Module(bytes), { seam, abi }).exports;
  if (realEntry) state.view = new DataView(state.exports.memory.buffer);
  state.invoke = (hwnd, msg, lp, target = WNDPROC) => {
    state.calls = []; state.target = target;
    const ret = state.exports.route(DLG, DLGPROC, hwnd, msg, ID, lp);
    return { ret, calls: state.calls };
  };
  return state;
}
const s = instantiate();
const guest = (proc, hwnd, msg, lp) => ['guest', proc, hwnd & 0xFFFF, msg, ID, lp, THUNK, PUMP];
function check(name, hwnd, msg, lp, target, ret, calls) {
  assert.deepEqual(s.invoke(hwnd, msg, lp, target), { ret, calls }, name);
  cases++;
}
// The callback must win before HWND lookup, dialog selection or native dispatch.
// An even selector catches the raw-integer/boolean AND pitfall; a zero offset
// is still a valid callback when its selector is nonzero.
for (const hwnd of [0, MAIN, DLG, CHILD]) {
  for (const target of [WNDPROC, NATIVE, 0, DIALOG_MARKER]) {
    for (const callback of [CALLBACK, 0x280000]) {
      check('TIMERPROC precedes HWND routing', hwnd, TIMER, callback, target, 1,
        [['ticks'], guest(callback, hwnd, TIMER, s.ticks)]);
    }
  }
}
// A zero selector is not a TIMERPROC. Preserve both zero and nonzero low words.
for (const hwnd of [0, MAIN, DLG, CHILD]) for (const lp of [0, 0x400]) {
  check('ordinary window timer', hwnd, TIMER, lp, WNDPROC, 1,
    [['lookup', hwnd], guest(WNDPROC, hwnd, TIMER, lp)]);
}
for (const msg of [0, 0x111, 0x112]) {
  check('other message with far lParam', MAIN, msg, CALLBACK, WNDPROC, 1,
    [['lookup', MAIN], guest(WNDPROC, MAIN, msg, CALLBACK)]);
}
for (const msg of [TIMER, 0x111]) {
  check('native ordinary message', CHILD, msg, 0, NATIVE, 0,
    [['lookup', CHILD], ['native', CHILD, msg, ID, 0]]);
  check('absent procedure', MAIN, msg, 0, 0, 0, [['lookup', MAIN]]);
  check('dialog DLGPROC fallback', DLG, msg, 0, DIALOG_MARKER, 1,
    [['lookup', DLG], guest(DLGPROC, DLG, msg, 0)]);
  check('outer dialog recursion', CHILD, msg, 0, DIALOG_MARKER, 1,
    [['lookup', CHILD], ['dialogLookup', CHILD], ['lookup', CHILD], guest(DLGPROC, CHILD, msg, 0)]);
}
// Real NULL HWND lookup has no procedure. Keep thread messages with opaque
// far-looking payloads and callback-free timers out of guest/native dispatch.
for (const [msg, lp] of [[TIMER, 0], [TIMER, 0x400], [0x111, CALLBACK], [0, CALLBACK]]) {
  check('NULL HWND without TIMERPROC', 0, msg, lp, 0, 0, [['lookup', 0]]);
}
check('dialog paint', DLG, 15, CALLBACK, WNDPROC, 1,
  [['clearPaint', DLG], ['clearUpdate', DLG], ['lookup', DLG], guest(WNDPROC, DLG, 15, CALLBACK)]);
check('dialog native paint fallback', DLG, 15, 0, DIALOG_MARKER, 1,
  [['clearPaint', DLG], ['clearUpdate', DLG], ['lookup', DLG], guest(DLGPROC, DLG, 15, 0)]);
check('main paint', MAIN, 15, 0, WNDPROC, 1, [['lookup', MAIN], guest(WNDPROC, MAIN, 15, 0)]);
check('child native paint', CHILD, 15, 0, NATIVE, 0,
  [['lookup', CHILD], ['native', CHILD, 15, ID, 0]]);
check('dialog nonclient paint', DLG, 0x85, 0, WNDPROC, 0, [['ncpaint', DLG]]);
check('dialog nonclient sizing', DLG, 0x83, 0, WNDPROC, 0, [['nccalc', DLG]]);
check('dialog erase', DLG, 0x14, 0, WNDPROC, 0, [['erase', DLG, 16], ['children', DLG]]);

const a = instantiate(true);
const routingCases = cases;
for (const hwnd of [0, MAIN, DLG, CHILD]) {
  for (const [dataSelector, prologue] of [[0x37, 0x90909090], [0x37, 0x7F90581E],
    [0, 0x7F90581E], [0x37, 0x7F90581F]]) {
    for (const ticks of [0, 0x89ABCDEF | 0, -1]) {
      a.ticks = ticks; a.dataSelector = dataSelector; a.prologue = prologue;
      const v = a.view, initialSP = 0x1000;
      new Uint8Array(a.exports.memory.buffer).fill(0xCC);
      v.setUint32(16, initialSP, true); v.setUint32(0, 0xAABBCCDD, true);
      a.exports.resetSteps();
      const actual = a.invoke(hwnd, TIMER, CALLBACK, NATIVE);
      assert.equal(actual.ret, 1);
      const entry = (CALLBACK >>> 16 << 4) + (CALLBACK & 0xFFFF);
      // WAT i32.and evaluates both operands, including the code read even
      // when the data selector is zero.
      assert.deepEqual(actual.calls, [['ticks'], ['data', CALLBACK], ['cs', CALLBACK >>> 16],
        ['readCode', entry]]);
      const sp = v.getUint32(16, true);
      assert.equal(sp, initialSP - 14, 'Pascal arguments plus far return');
      assert.deepEqual(Array.from({ length: 7 }, (_, i) => v.getUint16(sp + i * 2, true)),
        [PUMP, THUNK, ticks & 0xFFFF, ticks >>> 16, ID, TIMER, hwnd & 0xFFFF],
        'pump far return, full tick DWORD, timer ID, message, narrow HWND');
      assert.equal(v.getUint16(sp - 2, true), 0xCCCC, 'no write below frame');
      assert.equal(v.getUint16(initialSP, true), 0xCCCC, 'pump record untouched');
      assert.equal(v.getUint32(0, true), dataSelector ? (0xAABB0000 | dataSelector) >>> 0 : 0xAABBCCDD,
        'DGROUP loads AX only; no data selector preserves AX');
      const skip = dataSelector && (prologue & 0xFFFFFF) === 0x90581E ? 3 : 0;
      assert.equal(a.exports.eip(), entry + skip, 'only exact placeholder prologue is skipped');
      assert.equal(a.exports.steps(), 0, 'production entry resets dispatch steps');
      cases++;
    }
  }
}
console.log(`PASS ${cases} isolated production cases (${routingCases} routing/paint, ${cases - routingCases} real entry/frame).`);
console.log('Extraction limits: guest execution/RETF and modal lifecycle are covered by the .js whole-module companion.');
