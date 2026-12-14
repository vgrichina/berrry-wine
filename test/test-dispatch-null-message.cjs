'use strict';

// Tiny production closure only. Full DispatchMessageA/W bodies and real registry
// publication/lookup construct the guest frame. Guest address translation is an
// identity fixture; no x86 interpreter, Win16 adapter, host/control/dialog proc,
// ShowWindow activation chain, multimedia register continuation or lock races
// execute here. Selected diagnostics use their actual helper closure/globals,
// default off. Armed qualification belongs to test-native-user-selected-message.
// Imported routing seams are recorded, not claimed as runtime coverage.
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict'), crypto = require('node:crypto');
const {sourceFunction} = require('./wat-source-function');
const {compile} = require('../tools/watx');
const root = path.resolve(__dirname, '..');
const REGS = 256, MSG = 1024, STACK = 2048, WINDOWS = 4096, THREADS = 5000;
const HWND = 0x10002, PROC = 0x401234, RET = 0x405678, EAX = 0x13572468;
const hash = b => crypto.createHash('sha256').update(b).digest('hex');

function closure() {
  const files = ['src/09a5-handlers-window.wat', 'src/09a5b-handlers-window-late.wat', 'src/09c0-window-table.wat'];
  const sources = files.map(p => fs.readFileSync(path.join(root, p), 'utf8'));
  const names = [['handle_DispatchMessageA', 'nsm_enter', 'nsm_ret', 'nsm_active',
    'nsm_match', 'nsm_omit', 'nsm_missing', 'nsm_fail', 'nsm_row', 'nsm_copy_msg',
    'nsm_emit', 'native_user_event'], ['handle_DispatchMessageW'],
    ['wnd_record_addr', 'wnd_thread_addr', 'wnd_table_set', 'wnd_table_get']];
  const functions = names.flatMap((list, i) => list.map(n => [n, sourceFunction(sources[i], n)]));
  const layout = sources[2].match(/\(layout WndRecord[\s\S]*?\(field state_ptr i32\)\)/)[0];
  const header = fs.readFileSync(path.join(root, 'src/01-header.wat'), 'utf8');
  const markers = ['WNDPROC_DIALOG', 'WNDPROC_BUILTIN'].map(n =>
    header.match(new RegExp(`\\(global \\$${n}\\s+i32 \\(i32.const [^)]+\\)\\)`))[0]);
  const signatures = {
    user_observe_begin: '(param i32 i32 i32 i32 i32 i32) (result i32)',
    host_real_time_ms: '(result i32)',
    gl32: '(param i32) (result i32)', gs32: '(param i32 i32)',
    show_window_core: '(param i32 i32 i32 i32 i32 i32 i32 i32) (result i32)',
    mm_callback_begin: '(param i32 i32)', save_caller_regs: '', callback_feed_emit: '(param i32)',
    tab_native_is: '(param i32) (result i32)', tab_native_note_message: '(param i32 i32 i32 i32)',
    update_clear_hwnd: '(param i32)', paint_flag_clear_hwnd: '(param i32)',
    tab_native_paint: '(param i32) (result i32)', statusbar_native_is: '(param i32) (result i32)',
    nc_flags_clear: '(param i32 i32)', statusbar_wndproc: '(param i32 i32 i32 i32) (result i32)',
    ctrl_table_get_class: '(param i32) (result i32)', ctrl_is_subclassed: '(param i32) (result i32)',
    control_wndproc_dispatch: '(param i32 i32 i32 i32) (result i32)',
    dialog_proc_get: '(param i32) (result i32)', dialog_default_proc: '(param i32 i32 i32 i32) (result i32)',
    wat_wndproc_dispatch: '(param i32 i32 i32 i32) (result i32)',
    ctrl_dispatch_with_tail: '(param i32 i32 i32 i32 i32)',
    lock_wnd_acquire: '', lock_wnd_release: '', wnd_slot_reset: '(param i32)', wnd_z_init_slot: '(param i32)',
  };
  const constants = {reg_base: REGS, WND_RECORDS: WINDOWS, WND_THREAD_TABLE: THREADS,
    MAX_WINDOWS: 8, mm_timer_ret_thunk: 0x75000a};
  const mutable = {user_observe_budget: 0, user_observe_dispatch_sequence: 0,
    user_observe_dispatch_hwnd: 0, user_observe_dispatch_msg: 0, eip: 0x1234, steps: 99,
    mm_timer_resume_yield: 0, mm_timer_in_cb: 0, tick_count: 0xabcdef,
    main_hwnd: 0x10001, wndproc_addr: 0x402000, current_thread_id: 1};
  // Resolve only actual declarations used by the explicitly selected bodies.
  // Missing functions/globals still fail compilation; no inferred zero seams.
  const declarationSource = sources.join('\n') + '\n' + header;
  const diagnosticGlobals = [...new Set(functions.flatMap(([, text]) =>
    [...text.matchAll(/\(global\.(?:get|set) \$([^\s()]+)/g)].map(m => m[1])))]
    .filter(n => !(n in constants) && !(n in mutable) && !markers.some(s => s.startsWith('(global $' + n + ' ')))
    .map(n => {
      const declarations = [...declarationSource.matchAll(
        new RegExp(`\\(global \\$${n}\\s+\\(mut i32\\)\\s+\\(i32.const [^)]+\\)\\)`, 'g'))];
      assert.equal(declarations.length, 1, 'unique production global ' + n);
      return [n, declarations[0][0]];
    });
  const wat = `${Object.entries(signatures).map(([n, sig]) => `(import "seam" "${n}" (func $${n} ${sig}))`).join('\n')}
    (memory 1 1 shared) (export "memory" (memory 0)) ${layout} ${markers.join('\n')}
    ${Object.entries(constants).map(([n, v]) => `(global $${n} i32 (i32.const ${v}))`).join('\n')}
    ${Object.entries(mutable).map(([n, v]) => `(global $${n} (mut i32) (i32.const ${v})) (export "${n}" (global $${n}))`).join('\n')}
    ${diagnosticGlobals.map(([n, text]) => `${text} (export "${n}" (global $${n}))`).join('\n')}
    ${functions.map(([, text]) => text).join('\n')}
    (export "A" (func $handle_DispatchMessageA)) (export "W" (func $handle_DispatchMessageW))
    (export "diagnostic_enter" (func $nsm_enter)) (export "diagnostic_return" (func $nsm_ret))
    (export "set" (func $wnd_table_set)) (export "get" (func $wnd_table_get))`;
  const compiled = compile(wat, new Map(), {mode: 'production'});
  assert(compiled.success && compiled.wasmBinary, 'dispatch closure compilation failed: ' + compiled.error);
  return {wat, bytes: compiled.wasmBinary,
    hashes: Object.fromEntries([...functions, ...diagnosticGlobals, ['layout', layout], ...markers.map((s, i) => [`marker${i}`, s])]
      .map(([n, s]) => [n, hash(s)])), signatures};
}

function fixture(module, signatures) {
  let e, view;
  const trace = [], returns = {};
  const read = p => view.getUint32(p, true), write = (p, v) => view.setUint32(p, v, true);
  const seams = Object.fromEntries(Object.keys(signatures).map(n => [n, (...args) => {
    trace.push([n, ...args.map(v => v >>> 0)]); return returns[n] || 0;
  }]));
  for (const n of ['user_observe_begin', 'host_real_time_ms']) seams[n] = () => {
    throw new Error('unsupported armed diagnostic seam: ' + n);
  };
  seams.gl32 = p => read(p); seams.gs32 = (p, v) => write(p, v);
  e = new WebAssembly.Instance(module, {seam: seams}).exports;
  view = new DataView(e.memory.buffer);
  const inactive = () => {
    assert.equal(e.nuc_armed.value, 0, 'unsupported armed native observer in dispatch fixture');
    assert.equal(e.user_observe_budget.value, 0, 'unsupported armed pump observer in dispatch fixture');
  };
  function call(api, hwnd, msg = 0, wp = 0x81234567, lp = 0xfedcba98, ptr = MSG) {
    inactive();
    trace.length = 0;
    for (let i = 0; i < 32; i += 4) write(REGS + i, 0x12340000 + i);
    write(REGS, EAX); write(REGS + 16, STACK);
    write(STACK - 16, 0xaaaaaaaa); write(STACK + 8, 0xbbbbbbbb);
    write(STACK, RET); write(STACK + 4, ptr);
    [hwnd, msg, wp, lp, 0x11223344, 0x55667788, 0x99aabbcc].forEach((v, i) => write(ptr + i * 4, v));
    const before = Buffer.from(e.memory.buffer).subarray(ptr, ptr + 28).toString('hex');
    e[api](ptr, 0, 0, 0, 0, 0);
    for (const i of [4, 8, 12, 20, 24, 28]) assert.equal(read(REGS + i), 0x12340000 + i);
    assert.equal(Buffer.from(e.memory.buffer).subarray(ptr, ptr + 28).toString('hex'), before);
    return {eax: read(REGS), esp: read(REGS + 16), eip: e.eip.value >>> 0, steps: e.steps.value,
      trace: trace.slice(), frame: Array.from({length: 5}, (_, i) => read(STACK - 12 + i * 4))};
  }
  const diagnosticEnter = (...args) => {inactive(); e.diagnostic_enter(...args);};
  const diagnosticReturn = (ret, esp) => {inactive(); e.diagnostic_return(ret, esp);};
  return {e, read, write, call, trace, returns, diagnosticEnter, diagnosticReturn};
}

function run(artifacts) {
  const extracted = closure(), module = new WebAssembly.Module(extracted.bytes), cases = [], observations = [];
  const check = (name, fn) => {try {fn(); cases.push({name, pass: true});}
    catch (error) {cases.push({name, pass: false, error: error.stack});}};
  const fresh = () => fixture(module, extracted.signatures);
  for (const api of ['A', 'W']) {
    check(`${api} null MSG guard cannot construct a guest callback from low-memory contents`, () => {
      const f = fresh(); f.e.set(HWND, PROC);
      const r = f.call(api, HWND, 0x401, 7, 9, 0);
      assert.deepEqual([r.eax, r.esp, r.eip, r.steps], [0, STACK + 8, 0x1234, 99]);
      assert.equal(f.read(STACK - 16), 0xaaaaaaaa); assert.equal(f.read(STACK + 8), 0xbbbbbbbb);
      assert.equal(f.e.nsm_depth.value, 0);
    });
    check(`${api} actual inactive diagnostic entry/return preserves MSG, registers and callback frame`, () => {
      const f = fresh(); f.e.set(HWND, PROC);
      assert.equal(f.e.nsm_mode.value, 0); assert.equal(f.e.nuc_armed.value, 0);
      assert.equal(f.e.nsm_depth.value, 0);
      const diagnosticState = () => Object.entries(f.e).filter(([n, v]) =>
        /^(nsm_|nuc_)/.test(n) && v instanceof WebAssembly.Global).map(([n, v]) => [n, v.value]);
      const beforeDiagnostics = diagnosticState();
      const r = f.call(api, HWND, 0x401, 0x81234567, 0xfedcba98);
      assert.deepEqual([r.eip, r.esp, r.steps, r.eax], [PROC, STACK - 12, 0, EAX]);
      assert.deepEqual(r.frame, [RET, HWND, 0x401, 0x81234567, 0xfedcba98]);
      const before = Buffer.from(new Uint8Array(f.e.memory.buffer));
      // Inactive entry must return before even reading this invalid MSG pointer.
      f.diagnosticEnter(-1, HWND, 0x401, 7, 9, RET, r.esp, 3);
      assert.deepEqual(Buffer.from(f.e.memory.buffer), before, 'inactive entry is read/write silent');
      assert.deepEqual(diagnosticState(), beforeDiagnostics);
      // The extraction models RET 16; the public PE executes the real x86 RET.
      f.write(REGS, 0x87654321);
      const beforeReturn = Buffer.from(new Uint8Array(f.e.memory.buffer));
      f.diagnosticReturn(RET, r.esp);
      assert.deepEqual(Buffer.from(f.e.memory.buffer), beforeReturn, 'inactive return is read/write silent');
      assert.deepEqual(diagnosticState(), beforeDiagnostics, 'no invented diagnostic context or owner');
      assert.equal(f.e.eip.value, PROC); assert.equal(f.read(REGS + 16), STACK - 12);
      f.e.eip.value = f.read(r.esp); f.write(REGS + 16, r.esp + 20);
      assert.deepEqual([f.read(REGS), f.e.eip.value, f.read(REGS + 16)], [0x87654321, RET, STACK + 8]);
      assert.deepEqual(Buffer.from(f.e.memory.buffer).subarray(MSG, MSG + 28), before.subarray(MSG, MSG + 28));
      assert.equal(f.read(STACK - 16), 0xaaaaaaaa); assert.equal(f.read(STACK + 8), 0xbbbbbbbb);
      assert.deepEqual(diagnosticState(), beforeDiagnostics);
    });
    check(`${api} fixture rejects armed diagnostics instead of inventing a zero result`, () => {
      const f = fresh(); f.e.nsm_mode.value = 1; f.e.nuc_armed.value = 1;
      assert.throws(() => f.call(api, HWND), /unsupported armed native observer/);
      assert.throws(() => f.diagnosticEnter(MSG, HWND, 0, 7, 9, RET, STACK - 12, 3), /unsupported armed native observer/);
      assert.throws(() => f.diagnosticReturn(RET, STACK - 12), /unsupported armed native observer/);
      f.e.nuc_armed.value = 0; f.e.user_observe_budget.value = 1;
      assert.throws(() => f.call(api, HWND), /unsupported armed pump observer/);
    });
    for (const hwnd of [HWND, 0x10001]) for (const [wp, lp] of [[0, 0], [0x81234567, 0xfedcba98]]) {
      const label = `${api} WM_NULL hwnd=${hwnd} payload=${wp}/${lp}`;
      const f = fresh(); f.e.set(hwnd, PROC); assert.equal(f.e.get(hwnd), PROC);
      const r = f.call(api, hwnd, 0, wp, lp); observations.push({name: label, ...r});
      check(label + ' registry procedure entry and frame', () => {
        assert.equal(r.eip, PROC); assert.equal(r.steps, 0); assert.equal(r.esp, STACK - 12);
        assert.deepEqual(r.frame, [RET, hwnd, 0, wp, lp]);
        assert.equal(f.read(STACK - 16), 0xaaaaaaaa); assert.equal(f.read(STACK + 8), 0xbbbbbbbb);
        assert.equal(r.eax, EAX); // Guest owns LRESULT; handler must not force zero.
      });
      check(label + ' no timer/private/native callback seam', () => {
        assert.deepEqual(r.trace.map(t => t[0]), ['tab_native_is', 'statusbar_native_is',
          'statusbar_native_is', 'ctrl_table_get_class', 'ctrl_is_subclassed']);
      });
      check(label + ' modeled guest RET 16 preserves LRESULT and caller stack', () => {
        // This models a stdcall return, it does not execute x86 instructions.
        assert.equal(r.eip, PROC);
        f.write(REGS, 0x87654321); f.e.eip.value = f.read(r.esp);
        f.write(REGS + 16, r.esp + 20);
        assert.equal(f.read(REGS), 0x87654321); assert.equal(f.e.eip.value, RET);
        assert.equal(f.read(REGS + 16), STACK + 8);
      });
    }
    for (const msg of [0, 0x401, 0x113]) check(`${api} NULL HWND ordinary thread msg=${msg}`, () => {
      const f = fresh(); const r = f.call(api, 0, msg, 3, 0);
      assert.deepEqual([r.eax, r.esp, r.eip, r.steps], [0, STACK + 8, 0x1234, 99]);
      assert.deepEqual(r.trace, []);
    });
    check(`${api} NULL HWND WM_NULL nonzero payload remains a thread message`, () => {
      const f = fresh(); const r = f.call(api, 0, 0, 0xffffffff, 0x406000);
      assert.deepEqual([r.eax, r.esp, r.eip, r.steps], [0, STACK + 8, 0x1234, 99]);
      assert.deepEqual(r.trace, []);
    });
    for (const subclassed of [0, 1]) check(`${api} WM_NULL registered native mirrors preserve guest proc subclass=${subclassed}`, () => {
      const f = fresh(); f.e.set(HWND, PROC);
      Object.assign(f.returns, {tab_native_is: 1, statusbar_native_is: 1,
        ctrl_table_get_class: 3, ctrl_is_subclassed: subclassed});
      const r = f.call(api, HWND, 0, 7, 9);
      assert.deepEqual([r.eip, r.esp, r.eax], [PROC, STACK - 12, EAX]);
      assert.deepEqual(r.frame, [RET, HWND, 0, 7, 9]);
      assert.deepEqual(r.trace.find(t => t[0] === 'tab_native_note_message'), ['tab_native_note_message', HWND, 0, 7, 9]);
      assert.equal(r.trace.some(t => /paint|wndproc|ctrl_dispatch/.test(t[0])), false);
    });
    check(`${api} WM_NULL dialog wrapper boundary receives payload and returns LRESULT`, () => {
      const f = fresh(); f.e.set(HWND, 0xffff0004); f.returns.dialog_default_proc = 0x12345678;
      const r = f.call(api, HWND, 0, 7, 9);
      assert.deepEqual([r.eax, r.esp, r.eip], [0x12345678, STACK + 8, 0x1234]);
      assert.deepEqual(r.trace.at(-1), ['dialog_default_proc', HWND, 0, 7, 9]);
    });
    check(`${api} WM_NULL builtin boundary receives payload and cleanup size`, () => {
      const f = fresh(); f.e.set(HWND, 0xfffe0001); f.returns.ctrl_table_get_class = 3;
      const r = f.call(api, HWND, 0, 7, 9);
      assert.deepEqual(r.trace.at(-1), ['ctrl_dispatch_with_tail', HWND, 0, 7, 9, 8]);
      // Imported tail seam performs no cleanup; only call boundary is covered.
      assert.deepEqual([r.esp, r.eip, r.eax], [STACK, 0x1234, EAX]);
    });
    for (const hwnd of [HWND, 0x10001]) check(`${api} normal message existing frame hwnd=${hwnd}`, () => {
      const f = fresh(); f.e.set(hwnd, PROC); const r = f.call(api, hwnd, 0x401, 7, 9);
      assert.deepEqual([r.eip, r.esp, r.steps, r.eax], [PROC, STACK - 12, 0, EAX]);
      assert.deepEqual(r.frame, [RET, hwnd, 0x401, 7, 9]);
    });
    for (const hwnd of [HWND, 0x10001]) check(`${api} WM_NULL native WndProc result hwnd=${hwnd}`, () => {
      const f = fresh(); f.e.set(hwnd, -65535); f.returns.wat_wndproc_dispatch = 0x76543210;
      const r = f.call(api, hwnd, 0, 7, 9);
      assert.deepEqual([r.eax, r.esp, r.eip, r.steps], [0x76543210, STACK + 8, 0x1234, 99]);
      assert.deepEqual(r.trace.at(-1), ['wat_wndproc_dispatch', hwnd, 0, 7, 9]);
    });
    check(`${api} missing child has no main fallback`, () => {
      const f = fresh(); const r = f.call(api, HWND);
      assert.deepEqual([r.eax, r.esp, r.eip], [0, STACK + 8, 0x1234]);
    });
    check(`${api} existing main fallback reaches proc`, () => {
      const f = fresh(); const r = f.call(api, 0x10001);
      assert.deepEqual([r.eip, r.esp], [0x402000, STACK - 12]);
    });
    for (const hwnd of [0, HWND]) check(`${api} TIMERPROC frame hwnd=${hwnd}`, () => {
      const f = fresh(); f.e.set(HWND, PROC); const r = f.call(api, hwnd, 0x113, 42, 0x406000);
      assert.deepEqual([r.eip, r.esp, r.steps], [0x406000, STACK - 12, 0]);
      assert.deepEqual(r.frame, [RET, hwnd, 0x113, 42, 0xabcdef]); assert.deepEqual(r.trace, []);
    });
    for (const hwnd of [0, HWND]) check(`${api} multimedia callback construction hwnd=${hwnd}`, () => {
      const f = fresh(); const r = f.call(api, hwnd, 0x7ff0, 43, 0x407000);
      assert.deepEqual([r.eip, r.esp, r.steps], [0x407000, STACK - 16, 0]);
      assert.deepEqual(Array.from({length: 6}, (_, i) => f.read(r.esp + 4 * i)), [0x75000a, 43, 0, hwnd, 0, 0]);
      assert.deepEqual(r.trace, [['mm_callback_begin', STACK - 32, 2], ['save_caller_regs'], ['callback_feed_emit', 2]]);
      assert.equal(f.e.mm_timer_in_cb.value, 1);
    });
    for (const coreResult of [0, 1]) check(`${api} private ShowWindow route core=${coreResult}`, () => {
      const f = fresh(); f.returns.show_window_core = coreResult;
      const r = f.call(api, HWND, 0x7fef, 5, 0x53485741);
      assert.equal(r.eax, 0); assert.equal(r.esp, coreResult ? STACK + 8 : STACK - 4);
      assert.equal(f.read(STACK - 4), RET);
      assert.deepEqual(r.trace, [['show_window_core', HWND, 5, 0, 0, 0, 0, 2, 0]]);
    });
  }
  const summary = {passed: cases.filter(c => c.pass).length, failed: cases.filter(c => !c.pass).length,
    hashes: extracted.hashes, observations, cases};
  if (artifacts) {
    fs.mkdirSync(artifacts, {recursive: true}); fs.writeFileSync(path.join(artifacts, 'closure.wat'), extracted.wat);
    fs.writeFileSync(path.join(artifacts, 'closure.wasm'), extracted.bytes);
    fs.writeFileSync(path.join(artifacts, 'cases.json'), JSON.stringify(summary, null, 2) + '\n');
  }
  console.log(JSON.stringify({passed: summary.passed, failed: summary.failed, failures: cases.filter(c => !c.pass)}, null, 2));
  assert.equal(summary.failed, 0, 'WM_NULL tiny production dispatch closure');
}
if (require.main === module) run(process.argv[2]);
module.exports = {closure, fixture, run};
