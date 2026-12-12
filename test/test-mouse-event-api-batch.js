'use strict';
// Guest-only mouse_event compatibility. Public x86 thunks, production host
// imports/renderer, shared guest memory and a physically executing Worker.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { GuestThreadHost } = require('../lib/guest-thread-host');
const { sigs } = require('../lib/host-import-sigs.generated.json');
const { REGIONS } = require('../lib/region-map.generated');
const vm = require('node:vm');
const { createHostImports } = require('../lib/host-imports');
const { inputEventHwnd } = require('../lib/host-window');
const hostScope = vm.createContext({ console, performance, WebAssembly, createHostImports, inputEventHwnd,
  require: require('node:module').createRequire(require.resolve('../host.js')), setTimeout, clearTimeout, setInterval, clearInterval });
vm.runInContext(fs.readFileSync(require.resolve('../host.js'), 'utf8'), hostScope);
const WineAssembly = vm.runInContext('WineAssembly', hostScope);
let passed = 0, failed = 0;
const u32 = n => [n, n >>> 8, n >>> 16, n >>> 24].map(v => v & 255);
function check(label, actual, expected) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) passed++;
  else { failed++; console.error('FAIL', label, JSON.stringify(actual), 'expected', JSON.stringify(expected)); }
}
async function actor(module, owner = null, tid = 1) {
  let metricHook = null, inputHost = null, injectionHook = null;
  const f = await bootRenderHarness({ fonts: 'none', prebuiltModule: module, memory: owner?.memory,
    beforeInstantiate(ctx, host) {
      if (owner) ctx.renderer = owner.renderer;
      inputHost = new WineAssembly(); inputHost.renderer = ctx.renderer; inputHost.logToUI = () => {};
      // Bind process identity before getImports captures its lifetime scope.
      if (owner) inputHost._processObject = owner.hostCtx.windowLookupLifetime;
      ctx.processId = owner ? owner.hostCtx.processId : inputHost.processId;
      inputHost.processId = ctx.processId;
      const production = inputHost.getImports({ detached: true, threadId: tid }).host;
      ctx.windowLookupLifetime = owner ? owner.hostCtx.windowLookupLifetime : inputHost._processObject;
      inputHost._processObject = ctx.windowLookupLifetime;
      for (const n of ['check_input', 'check_input_token', 'check_input_hwnd', 'check_input_lparam', 'check_input_wparam', 'check_input_extra_info']) host[n] = production[n];
      Object.defineProperty(host, 'inputEventScope', Object.getOwnPropertyDescriptor(production, 'inputEventScope'));
      // Deterministic guest clock, as in CLI batch-clock operation. No input
      // or queue import is replaced, and production hold rules stay enabled.
      if (!owner) ctx.renderer._mouseBatchClock = 1000;
      host.get_ticks = () => (ctx.renderer._mouseBatchClock += 17);
      ctx.renderer._guestNowMs = ctx.renderer._inputNowMs = () => ctx.renderer._mouseBatchClock;
      const inject = host.queue_mouse_input;
      host.queue_mouse_input = (...args) => { const result = inject(...args); injectionHook?.(); return result; };
      const get = host.get_screen_size;
      host.get_screen_size = () => { const size = get(); metricHook?.(); return size; };
    } });
  const e = f.exports, renderer = f.hostCtx.renderer;
  inputHost.instance = f.instance; inputHost.memory = f.memory;
  f.hostCtx.instance = f.instance; f.hostCtx.wasmMemory = f.memory;
  if (owner) {
    const m = owner.e;
    e.init_thread(tid - 1, m.get_image_base(), m.get_code_start(), m.get_code_end(),
      m.get_thunk_base(), m.get_thunk_end(), m.get_num_thunks(), m.get_rsrc_rva());
  } else {
    const pe = makeFixture(); new Uint8Array(f.memory.buffer).set(pe, e.get_staging());
    checkLoadPeEntry(e.load_pe(pe.length));
    e.init_dx_com_thunks();
  }
  e.set_api_log(0); assert.equal(e.get_current_thread_id(), tid);
  const allocations = [], guards = [], codeImages = [];
  const alloc = n => {
    const p = e.guest_alloc(n + 32) >>> 0; assert(p); allocations.push(p);
    for (const at of [p, p + 16 + n]) {
      guards.push(at); for (let i = 0; i < 16; i++) e.guest_write8(at + i, 0xa5);
    }
    return p + 16;
  };
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const wr = (p, v) => e.guest_write32(p, v), rd = p => e.guest_read32(p) >>> 0;
  const input = b => { const p = alloc(b.length); put(p, b); return p; };
  const text = s => input(Buffer.from(s + '\0'));
  const code = b => { const p = input(b); codeImages.push([p, Buffer.from(b)]); return p; };
  const stackBase = alloc(8192), stack = stackBase + 4096, caller = alloc(256), continued = alloc(4);
  wr(continued, 0); const continuation = code([0xff, 0x05, ...u32(continued), 0xc3]);
  function prepare(entry, args) {
    const body = [];
    for (const v of [...args].reverse()) body.push(0x68, ...u32(v));
    body.push(0xba, ...u32(entry), 0xff, 0xd2); const returned = caller + body.length;
    body.push(0xba, ...u32(continuation), 0xff, 0xe2);
    const image = Buffer.alloc(256, 0xcc); Buffer.from(body).copy(image); put(caller, image);
    e.invalidate_code_range(caller, 256); put(stackBase, Buffer.alloc(8192, 0xa5)); wr(stack, 0);
    const count = rd(continued), saved = { ebx: 0x12345678, ebp: 0x23456789, esi: 0x3456789a, edi: 0x456789ab };
    const setup = [['set_esp', stack], ['set_eip', caller], ['clear_yield']];
    for (const [r, v] of Object.entries(saved)) setup.push(['set_' + r, v]);
    return { setup, finish(regs = null) {
      const reg = n => regs ? regs[n] : e[n]();
      check('finite continuation', [reg('get_eip'), reg('get_yield_reason')], [0, 0]);
      check('stdcall and RET', reg('get_esp'), stack + 4);
      assert.equal(reg('get_eip'), 0, 'close failed public call at ' + entry.toString(16));
      assert.equal(reg('get_esp'), stack + 4, 'close failed ABI at ' + entry.toString(16));
      check('one continuation', rd(continued), count + 1);
      for (const [r, v] of Object.entries(saved)) check(r, reg('get_' + r) >>> 0, v);
      check('caller code unchanged', read(caller, 256).equals(image), true);
      check('lower stack canary', read(stackBase, 2048).every(v => v === 0xa5), true);
      check('upper caller frame', read(stack + 4, 4092).every(v => v === 0xa5), true);
      // Creation/callback APIs may reuse the completed argument area for
      // nested guest frames. Cursor APIs have no guest callback frame.
      if (['mouse_event', 'SetCursorPos', 'GetCursorPos', 'ClipCursor', 'GetClipCursor', 'GetMessagePos', 'GetMessageExtraInfo', 'SetMessageExtraInfo'].some(n => entries[n] === entry)) {
        const frame = Buffer.from([returned, ...args].flatMap(u32));
        check('public cursor argument frame', read(stack - frame.length, frame.length).equals(frame), true);
      }
      return reg('get_eax') >>> 0;
    } };
  }
  function invoke(entry, ...args) {
    const p = prepare(entry, args); for (const [n, ...a] of p.setup) e[n](...a);
    for (let i = 0; i < 128 && e.get_eip(); i++) {
      if (e.get_yield_reason() === 15) e.clear_yield(); // ordinary bounded peek-spin scheduling
      if (e.get_yield_reason()) break;
      e.run(2048);
    }
    return p.finish();
  }
  const entries = {};
  const user = invoke(rd(iat('GetModuleHandleA')), text('user32.dll'));
  const kernel = invoke(rd(iat('GetModuleHandleA')), text('kernel32.dll'));
  for (const name of ['SetCursorPos', 'GetCursorPos', 'ClipCursor', 'GetClipCursor', 'GetMessagePos',
    'GetMessageA', 'GetMessageW', 'PeekMessageW', 'PostMessageA', 'SetMessageExtraInfo', 'MsgWaitForMultipleObjectsEx', 'WaitMessage', 'GetMessageExtraInfo', 'GetKeyState', 'GetAsyncKeyState', 'GetSystemMetrics', 'ChangeDisplaySettingsA', 'RegisterClassA', 'CreateWindowExA', 'DestroyWindow', 'SetFocus', 'SetCapture',
    'ReleaseCapture', 'ShowWindow', 'SetWindowPos', 'GetWindowRect', 'mouse_event', 'PeekMessageA', 'DispatchMessageA', 'ClientToScreen', 'ScreenToClient',
    'VirtualAlloc', 'VirtualFree', 'HeapCreate', 'HeapAlloc', 'HeapFree', 'HeapDestroy']) {
    entries[name] = invoke(rd(iat('GetProcAddress')), /^(Virtual|Heap)/.test(name) ? kernel : user, text(name));
    assert(entries[name], name);
  }
  const api = (n, ...args) => invoke(entries[n], ...args);
  function resolve(dll, name) {
    const h = invoke(rd(iat('LoadLibraryA')), text(dll)); assert(h, dll);
    const entry = invoke(rd(iat('GetProcAddress')), h, text(name)); assert(entry, name); return entry;
  }
  const pointOut = alloc(8), rect = alloc(16);
  function point() { check('GetCursorPos BOOL', api('GetCursorPos', pointOut), 1); return [rd(pointOut) | 0, rd(pointOut + 4) | 0]; }
  function clip(bounds) {
    if (bounds) put(rect, bounds.flatMap(u32)); const before = read(rect, 16);
    check('ClipCursor BOOL', api('ClipCursor', bounds ? rect : 0), 1);
    check('const clipping rectangle', read(rect, 16).equals(before), true);
  }
  function cleanup() {
    for (const [p, b] of codeImages) check('callback code canary', read(p, b.length).equals(b), true);
    for (const p of guards) check('allocation canary', read(p, 16).every(v => v === 0xa5), true);
    for (const p of allocations.reverse()) e.guest_free(p);
    f.hostCtx.stopAudio?.(); renderer.wasm = null; renderer.wasmMemory = null;
  }
  return { ...f, e, renderer, alloc, put, read, wr, rd, code, text, api, entries, prepare, point, clip, cleanup, invoke, resolve,
    setMetricHook(fn) { metricHook = fn; }, setInjectionHook(fn) { injectionHook = fn; } };
}
function setupWindow(a, title = 'MouseEvent3864') {
  const wc = a.alloc(40), name = a.text(title);
  const calls = a.alloc(4); a.wr(calls, 0);
  const proc = a.code([0xff, 0x05, ...u32(calls), 0xb8, 1, 0, 0, 0, 0xc2, 16, 0]);
  a.put(wc, Buffer.alloc(40)); a.wr(wc + 4, proc); a.wr(wc + 16, a.e.get_image_base()); a.wr(wc + 36, name);
  assert(a.api('RegisterClassA', wc));
  const hwnd = a.api('CreateWindowExA', 0, name, name, 0x90000000, 31, 47, 400, 300, 0, 0, a.e.get_image_base(), 0);
  assert(hwnd); a.api('SetWindowPos', hwnd, 0, 31, 47, 400, 300, 0x14);
  a.api('SetFocus', hwnd); a.api('SetCapture', hwnd);
  const msg = a.alloc(28);
  function drain() {
    const out = [];
    for (let n = 0; n < 128; n++) {
      a.put(msg, Buffer.alloc(28, 0xa5));
      const yes = a.api('PeekMessageA', msg, 0, 0x200, 0x20e, 1);
      if (!yes) { if (a.renderer.inputQueue.length) continue; return out; }
      out.push({ hwnd: a.rd(msg), msg: a.rd(msg + 4), w: a.rd(msg + 8), l: a.rd(msg + 12),
        x: a.rd(msg + 20) | 0, y: a.rd(msg + 24) | 0, extra: a.api('GetMessageExtraInfo') });
    }
    throw Error('bounded input queue did not drain');
  }
  drain();
  return { hwnd, drain, calls, msg };
}
function directInput(a) {
  const out = a.alloc(4), guid = a.alloc(16), fmt = a.alloc(24), objects = a.alloc(96), prop = a.alloc(20);
  const invoke = (obj, slot, ...args) => a.invoke(a.rd(a.rd(obj) + slot * 4), obj, ...args);
  check('DirectInputCreateA', a.invoke(a.resolve('dinput.dll', 'DirectInputCreateA'), a.e.get_image_base(), 0x700, out, 0), 0);
  const root = a.rd(out); assert(root);
  a.put(guid, [0x6f1d2b60, 0x11cfd5a0, 0x4544c7bf, 0x00005453].flatMap(u32));
  check('CreateDevice mouse', invoke(root, 3, guid, out, 0), 0); const obj = a.rd(out); assert(obj);
  a.put(prop, [20, 16, 0, 0, 64].flatMap(u32)); check('buffered mouse', invoke(obj, 6, 1, prop), 0);
  a.put(fmt, [24, 16, 2, 16, 6, objects].flatMap(u32));
  [[0, 3], [4, 0x103], [8, 0x203], [12, 0x30c], [13, 0x40c], [14, 0x50c]].forEach(([ofs, type], i) => a.put(objects + i * 16, [0, ofs, type, 0].flatMap(u32)));
  check('mouse format', invoke(obj, 11, fmt), 0); check('initial mouse acquisition', invoke(obj, 7), 0);
  const state = a.alloc(48), records = a.alloc(64 * 20 + 32), count = a.alloc(4);
  function immediate(label, expected) {
    a.put(state, Buffer.alloc(48, 0xa5)); check(label + ' state HRESULT', invoke(obj, 9, 16, state + 16), 0);
    check(label + ' axes/buttons', [0, 4, 8, 12].map(i => a.rd(state + 16 + i) | 0), expected);
    check(label + ' state perimeter', [...a.read(state, 16), ...a.read(state + 32, 16)], Array(32).fill(0xa5));
  }
  function data(label, expected, peek = 0) {
    a.put(records, Buffer.alloc(64 * 20 + 32, 0xa5)); a.wr(count, 64);
    check(label + ' data HRESULT', invoke(obj, 10, 20, records + 16, count, peek), 0);
    const n = a.rd(count); assert(n <= 64);
    check(label + ' ordered records', Array.from({ length: n }, (_, i) => [a.rd(records + 16 + i * 20), a.rd(records + 20 + i * 20) | 0]), expected);
    check(label + ' record perimeter', [...a.read(records, 16), ...a.read(records + 16 + n * 20, 64 * 20 + 16 - n * 20)].every(v => v === 0xa5), true);
    for (let i = 0; i < n; i++) check(label + ' stride padding', a.rd(records + 32 + i * 20), 0xa5a5a5a5);
  }
  return { immediate, data, acquire: () => invoke(obj, 7), unacquire: () => invoke(obj, 8),
    cleanup() { invoke(obj, 8); invoke(obj, 2); invoke(root, 2); } };
}
const relative = [
  [[1, -2], [301, 238]], [[-7, 9], [293, 249]], [[0, 0], [300, 240]],
  [[32768, -32769], [639, 0]], [[65536, -65536], [639, 0]],
  [[2147483647, -2147483648], [639, 0]], [[-2147483648, 2147483647], [0, 479]],
];
const absolute = [
  [[0, 0], [0, 0]], [[65535, 65535], [639, 479]],
  [[0, 65535], [0, 479]], [[65535, 0], [639, 0]],
  [[32768, 32768], [320, 240]], [[16384, 49151], [160, 359]],
];
function packed(x, y) { return (((y & 65535) << 16) | (x & 65535)) >>> 0; }
function surface(a, b, w, label) {
  a.clip(null); w.drain();
  for (const [flags, rows] of [[1, relative], [0x8001, absolute]]) for (const [request, expected] of rows) {
    b.api('SetCursorPos', 300, 240); w.drain();
    const before = a.rd(w.calls);
    b.api('mouse_event', flags, ...request, 0x7fffffff, 0xfedcba98);
    check(label + ' no synchronous WNDPROC', a.rd(w.calls), before);
    check(label + ' position ' + flags + '/' + request, a.point(), expected);
    const events = w.drain();
    check(label + ' one move', events.map(v => [v.hwnd, v.msg, v.w, v.l]), [[w.hwnd, 0x200, 0, packed(expected[0] - 31, expected[1] - 47)]]);
    check(label + ' queue screen point', events.map(v => [v.x, v.y]), [expected]);
    check(label + ' opaque extraInfo public observation', events.map(v => v.extra), [0xfedcba98]);
  }
  for (const bounds of [[101, 79, 211, 167], [7, 11, 8, 12], [-20, -15, 30, 25]]) {
    a.clip(bounds); b.api('mouse_event', 0x8001, 65535, 65535, 0, 0);
    check(label + ' absolute clipped', a.point(), [bounds[2] - 1, bounds[3] - 1]);
    b.api('mouse_event', 1, -2147483648, -2147483648, 0, 0);
    check(label + ' relative clipped', a.point(), [Math.max(0, bounds[0]), Math.max(0, bounds[1])]);
    w.drain();
  }
  a.clip(null); b.api('SetCursorPos', 300, 240); w.drain();
  // Flags are changes, with event-time button state retained even when every
  // down/up is injected before the guest removes its first queued message.
  b.api('mouse_event', 2 | 4 | 8 | 16 | 32 | 64 | 0x800, 0x80000000, 0x7fffffff, -240, 0x80000000);
  const messages = w.drain();
  check(label + ' supported transition order', messages.map(v => [v.msg, v.w, v.l]), [
    [0x201, 1, packed(269, 193)], [0x202, 0, packed(269, 193)],
    [0x204, 2, packed(269, 193)], [0x205, 0, packed(269, 193)],
    [0x207, 16, packed(269, 193)], [0x208, 0, packed(269, 193)],
    [0x20a, 0xff100000, packed(300, 240)],
  ]);
  check(label + ' combined extraInfo', messages.map(v => v.extra), Array(7).fill(0x80000000));
  check(label + ' no MOVE ignores coordinates', a.point(), [300, 240]);
  for (const delta of [0, 1, 60, 120, -120, 240, -32768, 32767]) {
    b.api('mouse_event', 0x800, 999, 999, delta, 0xffffffff);
    check(label + ' wheel data ' + delta, w.drain().map(v => [v.msg, v.w >>> 16, v.l]), [[0x20a, delta & 65535, packed(300, 240)]]);
  }
  for (const [down, up, vk] of [[2, 4, 1], [8, 16, 2], [32, 64, 4]]) {
    b.api('mouse_event', down, 0, 0, 0, 0); check(label + ' async down', a.api('GetAsyncKeyState', vk) & 0x8000, 0x8000);
    b.api('mouse_event', up, 0, 0, 0, 0); check(label + ' async up', a.api('GetAsyncKeyState', vk) & 0x8000, 0); w.drain();
  }
  b.api('mouse_event', 1, 3, 4, 0, 7); b.api('mouse_event', 1, -1, 2, 0, 8);
  check(label + ' adjacent move final point', w.drain().map(v => [v.msg, v.x, v.y]), [[0x200, 302, 246]]);
  // Warp preserves already queued message coordinates; it contributes no DI
  // delta. Subsequent synthetic input starts at the new guest cursor point.
  b.api('mouse_event', 1, 2, 3, 0, 9); b.api('SetCursorPos', 100, 100);
  check(label + ' native warp preserves queued point', w.drain().map(v => [v.x, v.y]), [[304, 249]]);
  b.api('mouse_event', 1, -4, 5, 0, 10); check(label + ' post-warp input point', a.point(), [96, 105]); w.drain();
}
function deviceCases(a, b, w, di, label) {
  di.unacquire(); di.acquire(); a.api('SetCursorPos', 300, 240);
  b.api('mouse_event', 1 | 2 | 8 | 32 | 0x800, 7, -5, 240, 0x12345678);
  di.immediate(label + ' combined state', [7, -5, 240, 0x00808080]);
  const expected = [[0, 7], [4, -5], [12, 128], [13, 128], [14, 128], [8, 240]];
  di.data(label + ' independent buffered peek', expected, 1); di.data(label + ' ordered consume', expected);
  di.immediate(label + ' consumed axes retain buttons', [0, 0, 0, 0x00808080]);
  b.api('mouse_event', 4 | 16 | 64 | 0x800, 2147483647, -2147483648, -120, 0xffffffff);
  di.immediate(label + ' releases and negative wheel', [0, 0, -120, 0]);
  di.data(label + ' release records', [[12, 0], [13, 0], [14, 0], [8, -120]]);
  // Unacquired input is discarded on successful reacquisition. A redundant
  // Acquire returns S_FALSE and must preserve motion/wheel accumulated since.
  check(label + ' Unacquire', di.unacquire(), 0);
  b.api('mouse_event', 1 | 0x800, 19, -11, 120, 0);
  check(label + ' reacquire', di.acquire(), 0); di.immediate(label + ' fresh acquisition', [0, 0, 0, 0]); di.data(label + ' fresh FIFO', []);
  b.api('mouse_event', 1 | 0x800, -4, 9, -240, 0);
  check(label + ' repeated acquisition', di.acquire(), 1);
  di.immediate(label + ' repeated acquisition retains input', [-4, 9, -240, 0]);
  di.data(label + ' repeated acquisition FIFO', [[0, -4], [4, 9], [8, -240]]);
  a.api('SetCursorPos', 17, 29); di.immediate(label + ' warp is no input', [0, 0, 0, 0]); di.data(label + ' warp is no record', []); w.drain();
}

// Public retrieval/storage checks distinguish cached, scanned-ring, overflow,
// forwarded and removed events. Expected metadata comes from each API call,
// never from a private implementation helper or a retained run artifact.
function metadataCases(a, b, w, label) {
  a.clip(null); w.drain(); a.api('SetCursorPos', 300, 240);
  const read = (name, min, max, remove = 1) => {
    a.put(w.msg, Buffer.alloc(28, 0xa5));
    const yes = /GetMessage/.test(name) ? a.api(name, w.msg, 0, min, max)
      : a.api(name, w.msg, 0, min, max, remove);
    check(label + ' public message result', yes, 1);
    return [a.rd(w.msg + 4), a.rd(w.msg + 8), a.rd(w.msg + 12), a.api('GetMessageExtraInfo')];
  };
  // Empty and excluded queries preserve the calling thread's current metadata.
  a.api('SetMessageExtraInfo', 0x11223344);
  b.api('mouse_event', 0x800, 0, 0, -1, 0x89abcdef);
  check(label + ' filtered query empty', a.api('PeekMessageA', w.msg, 0, 0x201, 0x201, 1), 0);
  check(label + ' excluded event does not replace metadata', a.api('GetMessageExtraInfo'), 0x11223344);
  check(label + ' retained wheel peek', read('PeekMessageA', 0x20a, 0x20a, 0), [0x20a, 0xffff0000, packed(300,240), 0x89abcdef]);
  check(label + ' repeated Unicode peek', read('PeekMessageW', 0x20a, 0x20a, 0), [0x20a, 0xffff0000, packed(300,240), 0x89abcdef]);
  check(label + ' Unicode removal', read('GetMessageW', 0x20a, 0x20a), [0x20a, 0xffff0000, packed(300,240), 0x89abcdef]);
  check(label + ' empty queue', a.api('PeekMessageA', w.msg, 0, 0x200, 0x20e, 1), 0);
  check(label + ' metadata remains until next delivered message', a.api('GetMessageExtraInfo'), 0x89abcdef);
  check(label + ' ordinary post', a.api('PostMessageA', w.hwnd, 0x20a, 0xabc00009, packed(18,19)), 1);
  check(label + ' post has own payload and zero metadata', read('GetMessageA', 0x20a, 0x20a), [0x20a, 0xabc00009, packed(18,19), 0]);
  // Keep the modifier/button low bits from the event, independent of signed
  // high data and later releases. Normalize only the public 16 wheel bits.
  for (const delta of [0x80000000, 0x7fffffff, -65537, 65536, -32768, 32767, -60, 1]) {
    b.api('mouse_event', 2 | 0x800, 0, 0, delta, 0xffffffff);
    b.api('mouse_event', 4, 0, 0, 0, 0);
    const events = w.drain();
    check(label + ' full signed data and flag order', events.map(v => [v.msg,v.w,v.extra]),
      [[0x201,1,0xffffffff],[0x20a,(((delta & 65535) << 16) | 1) >>> 0,0xffffffff],[0x202,0,0]]);
  }
  // A sibling pump forwards the event to the actual owning TID's shared FIFO.
  b.api('mouse_event', 0x800, 0, 0, -240, 0xfedcba98);
  if (b !== a) {
    check(label + ' sibling does not steal owner input', b.api('PeekMessageA', w.msg, 0, 0x20a, 0x20a, 1), 0);
    check(label + ' sibling metadata remains private', b.api('GetMessageExtraInfo'), 0);
  }
  check(label + ' forwarded or direct payload', read('GetMessageA', 0x20a, 0x20a), [0x20a,0xff100000,packed(300,240),0xfedcba98]);
  // MsgWait probes input without removing it; WaitMessage transfers a checked
  // cache into the existing observed FIFO. Both must retain opaque metadata.
  b.api('mouse_event', 0x800, 0, 0, 60, 0x80000000);
  check(label + ' zero-time input wait', a.api('MsgWaitForMultipleObjectsEx', 0, 0, 0, 0x4ff, 0), 0);
  check(label + ' wait cached payload', read('PeekMessageA', 0x20a, 0x20a), [0x20a,0x003c0000,packed(300,240),0x80000000]);
  b.api('mouse_event', 0x800, 0, 0, -60, 0x76543210);
  check(label + ' new input WaitMessage', a.api('WaitMessage'), 1);
  check(label + ' WaitMessage retention payload', read('GetMessageA', 0x20a, 0x20a), [0x20a,0xffc40000,packed(300,240),0x76543210]);
  // Force >64 retained inputs via a disjoint filter. Every record has unique
  // metadata so stale-ring, omitted shift and overflow-promotion bugs differ.
  for (let i=0;i<80;i++) b.api('mouse_event', 0x800, 0, 0, i & 1 ? -i : i, (0x90000000+i) >>> 0);
  for (let i=0;i<82;i++) check(label + ' retain excluded burst', a.api('PeekMessageA', w.msg, 0, 0x201, 0x201, 1), 0);
  for (let i=0;i<80;i++) check(label + ' FIFO metadata across ring and heap ' + i,
    read(i & 1 ? 'GetMessageA' : 'PeekMessageA', 0x20a, 0x20a),
    [0x20a,(((i & 1 ? -i : i) & 65535) << 16) >>> 0,packed(300,240),(0x90000000+i) >>> 0]);
  check(label + ' consumed burst empty', a.api('PeekMessageA', w.msg, 0, 0x200, 0x20e, 1), 0);
  a.api('SetMessageExtraInfo', 0);
}

async function physical(a, b, w, di) {
  const remote = new GuestThreadHost({ module: a.module, memory: a.memory, hostImports: b.host,
    sigs, clockIntervalMs: 0, workerUrl: path.resolve(__dirname, '../lib/guest-worker.js') });
  let link;
  try {
    await remote.start(); link = remote.link; const e = a.e;
    a.renderer._inputPendingPublishers = new Set([depth => remote.broker.publish({ inputPending: depth })]);
    a.renderer._publishInputQueueDepth();
    a.renderer._mousePointPublishers = new Set([(x, y) => remote.broker.publish({ mouseX: x, mouseY: y })]);
    await remote.callExport('init_thread', 15, e.get_image_base(), e.get_code_start(), e.get_code_end(), e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva());
    await remote.callExport('set_api_log', 0);
    check('physical real guest TID', await remote.callExport('get_current_thread_id'), 16);
    const run = async (entry, args) => {
      const p = b.prepare(entry, args); for (const [n, ...v] of p.setup) await remote.callExport(n, ...v);
      await remote.callExport('run', 8192);
      return p.finish(await remote.readExports(['get_eax', 'get_eip', 'get_esp', 'get_yield_reason', 'get_ebx', 'get_ebp', 'get_esi', 'get_edi']));
    };
    di.unacquire(); di.acquire(); a.api('SetCursorPos', 300, 240); w.drain();
    // One executing guest turn, without a test-side publication/drain between
    // API calls: warp, synthetic move+wheel, public position observation.
    const out = b.alloc(8), body = [];
    for (const [name, args] of [['SetCursorPos', [100, 100]], ['mouse_event', [1 | 0x800, 7, -5, 120, 0xfedcba98]], ['GetCursorPos', [out]]]) {
      for (const v of [...args].reverse()) body.push(0x68, ...u32(v));
      body.push(0xba, ...u32(b.entries[name]), 0xff, 0xd2);
    }
    body.push(0xc3); await run(b.code(body), []);
    check('physical same-turn position', [b.rd(out), b.rd(out + 4)], [107, 95]);
    check('physical publication', a.point(), [107, 95]);
    di.immediate('physical Worker', [7, -5, 120, 0]); di.data('physical Worker', [[0, 7], [4, -5], [8, 120]]);
    check('physical queued order', w.drain().map(v => [v.msg, v.x, v.y]), [[0x200, 107, 95], [0x20a, 107, 95]]);
    for (const [flags, args, expected] of [[0x8001, [65535, 0], [639, 0]], [1, [-2147483648, 2147483647], [0, 479]]]) {
      await run(b.entries.mouse_event, [flags, ...args, 0, 7]); check('physical signed/absolute position', a.point(), expected); w.drain();
    }
    // A real sibling pump fetches and forwards both records to the existing
    // owning TID. This exercises per-slot broker payload reads and shared
    // storage without inventing a window/thread ownership fixture.
    const own=w.hwnd;
    const dm=b.alloc(156), msg=b.alloc(28), extra=b.alloc(4), xy=b.alloc(8);
    b.put(dm,Buffer.alloc(156));b.wr(dm+40,0x180000);
    for(const [width,height] of [[800,600],[640,400],[640,480]]) {
      b.wr(dm+108,width);b.wr(dm+112,height);
      const body=[];
      for(const [name,args] of [['ChangeDisplaySettingsA',[dm,0]],['mouse_event',[0x8001|0x800,65535,65535,-32769,0xfedcba98]],
        ['GetCursorPos',[xy]],['PeekMessageA',[msg,0,0x20a,0x20a,1]],
        ['PeekMessageA',[msg,0,0x20a,0x20a,1]],['PeekMessageA',[msg,0,0x20a,0x20a,1]],['GetMessageExtraInfo',[]]]) {
        for(const v of [...args].reverse())body.push(0x68,...u32(v));
        body.push(0xba,...u32(b.entries[name]),0xff,0xd2);
      }
      body.push(0xa3,...u32(extra),0xc3);await run(b.code(body),[]);
      check('physical changed-mode same-turn observer',[b.rd(xy),b.rd(xy+4)],[width-1,height-1]);
      check('physical sibling metadata stays private',b.rd(extra),0);
      check('physical owner receives forwarded wheel',a.api('GetMessageA',msg,0,0x20a,0x20a),1);
      check('physical actual USER wheel payload',[b.rd(msg),b.rd(msg+4),b.rd(msg+8),b.rd(msg+12)],
        [own,0x20a,0x7fff0000,packed(width-1,height-1)]);
      check('physical actual queued screen point',[b.rd(msg+20),b.rd(msg+24)],[width-1,height-1]);
      check('physical forwarded full opaque metadata',a.api('GetMessageExtraInfo'),0xfedcba98);
      // An empty poll on a distinct instance must not clear the Worker's
      // thread-local observation; it also exercises the broker's event scope.
      a.api('PeekMessageA',w.msg,0,0x20a,0x20a,1);
      check('physical sibling thread has no metadata leak',await run(b.entries.GetMessageExtraInfo,[]),0);
      check('physical owner metadata survives empty poll',a.api('GetMessageExtraInfo'),0xfedcba98);w.drain();
    }

    const outDD=b.alloc(4);check('Worker-mode restore factory',b.invoke(b.resolve('ddraw.dll','DirectDrawCreate'),0,outDD,0),0);
    const dd=b.rd(outDD);check('Worker-mode restore desktop',b.invoke(b.rd(b.rd(dd)+19*4),dd),0);b.invoke(b.rd(b.rd(dd)+2*4),dd);
    check('Worker-mode restore visible across instances',[a.api('GetSystemMetrics',0),a.api('GetSystemMetrics',1)],[640,480]);

  } finally {
    await remote.stop(); a.renderer._mousePointPublishers = null; a.renderer._inputPendingPublishers = null;
    if (link) { check('physical Worker retired', link._retirementComplete, true); check('physical pending requests', link._pending.size, 0); }
    check('physical endpoint cleared', remote.link, null); check('physical retirement owners cleared', remote._retirementLinks, null);
  }
}
function auditModes(a, b, w) {
  const dm = b.alloc(156); b.put(dm, Buffer.alloc(156)); b.wr(dm + 40, 0x00180000);
  for (const [width, height] of [[800, 600], [640, 400]]) {
    b.wr(dm + 108, width); b.wr(dm + 112, height);
    check('supported display-mode setup', b.api('ChangeDisplaySettingsA', dm, 0), 0);
    check('guest metrics in changed mode', [a.api('GetSystemMetrics', 0), a.api('GetSystemMetrics', 1)], [width, height]);
    b.api('mouse_event', 0x8001, 65535, 65535, 0, 0);
    check('absolute endpoint uses guest display mode', a.point(), [width - 1, height - 1]);
    check('queued absolute endpoint uses guest display mode', w.drain().map(v => [v.x, v.y]), [[width - 1, height - 1]]);
    b.api('SetCursorPos', 300, 240); b.api('mouse_event', 1, 2147483647, 2147483647, 0, 0);
    check('relative endpoint uses guest display mode', a.point(), [width - 1, height - 1]); w.drain();
  }
  const out = b.alloc(4);
  check('DirectDraw for mode restore', b.invoke(b.resolve('ddraw.dll', 'DirectDrawCreate'), 0, out, 0), 0);
  const dd = b.rd(out); assert(dd); check('restore desktop mode', b.invoke(b.rd(b.rd(dd) + 19 * 4), dd), 0);
  b.invoke(b.rd(b.rd(dd) + 2 * 4), dd);
  check('restored desktop metrics', [a.api('GetSystemMetrics', 0), a.api('GetSystemMetrics', 1)], [640, 480]);
}
function reentry(a, b, w, di) {
  a.api('SetCursorPos', 100, 100); di.unacquire(); di.acquire(); w.drain();
  let entered = false;
  a.setInjectionHook(() => {
    if (entered) return; entered = true;
    b.api('mouse_event', 1 | 0x800, -2, 4, -120, 0x76543210);
  });
  a.api('mouse_event', 1 | 0x800, 7, -5, 240, 0x12345678); a.setInjectionHook(null);
  check('host import reentry executed', entered, true);
  check('reentrant final point', a.point(), [105, 99]);
  di.immediate('reentrant total', [5, -1, 120, 0]);
  di.data('reentrant FIFO', [[0, 7], [4, -5], [8, 240], [0, -2], [4, 4], [8, -120]]);
  const events = w.drain();
  check('reentrant USER order', events.map(v => [v.msg, v.x, v.y]), [[0x200,107,95],[0x20a,107,95],[0x200,105,99],[0x20a,105,99]]);
  check('reentrant wheel public high words', events.map(v => v.w), [0,240<<16,0,(-120<<16)>>>0]);
  check('reentrant metadata lifetime and FIFO', events.map(v => v.extra), [0x12345678,0x12345678,0x76543210,0x76543210]);
}
async function main(module) {
  const a = await actor(module), actors = [a]; let w, di;
  try {
    w = setupWindow(a); di = directInput(a);
    surface(a, a, w, 'TID1'); deviceCases(a, a, w, di, 'TID1'); metadataCases(a,a,w,'TID1');
    console.log('PASS reached public main mouse/DirectInput phases');
    for (let tid = 2; tid <= 16; tid++) {
      const b = await actor(module, a, tid); actors.push(b);
      surface(a, b, w, 'TID' + tid); deviceCases(a, b, w, di, 'TID' + tid); metadataCases(a,b,w,'TID'+tid);
    }
    console.log('PASS reached actual TID1..16 phases');
    auditModes(a, actors[15], w); reentry(a, actors[1], w, di);
    await physical(a, actors[15], w, di);
    a.e.reset_thread_message_queue(16);
    actors[15].e.init_thread(15, a.e.get_image_base(), a.e.get_code_start(), a.e.get_code_end(), a.e.get_thunk_base(), a.e.get_thunk_end(), a.e.get_num_thunks(), a.e.get_rsrc_rva());
    check('reused TID has no prior metadata', actors[15].api('GetMessageExtraInfo'), 0);
    actors[15].api('mouse_event', 0x8001, 65535, 65535, 0, 0);
    check('reused TID position', a.point(), [639, 479]); w.drain();
    // Retire the original window before reusing its numeric handle on TID16.
    // Seed reset from an actual delivered event, rather than an already-zero
    // observer, and leave PM_NOREMOVE input live at the incarnation boundary.
    a.api('ReleaseCapture'); a.api('DestroyWindow', w.hwnd); w = null;
    const b = actors[15], reused = setupWindow(b, 'MouseEventMetadataReuse');
    try {
      b.api('SetCursorPos', 150, 110); reused.drain();
      a.api('SetMessageExtraInfo', 0x13579bdf);
      b.api('mouse_event', 0x800, 0, 0, -120, 0xdeadbeef);
      check('reused owner observes real retained input', b.api('PeekMessageA', reused.msg, 0, 0x20a, 0x20a, 0), 1);
      check('real event seeds full metadata before reset', b.api('GetMessageExtraInfo'), 0xdeadbeef);
      check('other TID observation remains independent', a.api('GetMessageExtraInfo'), 0x13579bdf);
      // ThreadManager clears the retiring TID queue at the creator boundary.
      // init_thread deliberately preserves messages posted after that boundary.
      a.e.reset_thread_message_queue(16);
      b.e.init_thread(15, a.e.get_image_base(), a.e.get_code_start(), a.e.get_code_end(), a.e.get_thunk_base(), a.e.get_thunk_end(), a.e.get_num_thunks(), a.e.get_rsrc_rva());
      check('incarnation reset clears actual event observation', b.api('GetMessageExtraInfo'), 0);
      check('creator retirement drops retained input', b.api('PeekMessageA', reused.msg, 0, 0x20a, 0x20a, 1), 0);
      check('reset empty query cannot revive metadata', b.api('GetMessageExtraInfo'), 0);
      check('other TID survives incarnation reset', a.api('GetMessageExtraInfo'), 0x13579bdf);
      b.api('mouse_event', 0x800, 0, 0, 60, 0x80000001);
      check('fresh event after reuse owns its metadata', reused.drain().map(v => [v.msg,v.w,v.extra]), [[0x20a,60<<16,0x80000001]]);
    } finally { b.api('ReleaseCapture'); b.api('DestroyWindow', reused.hwnd); }

  } finally {
    di?.cleanup(); if (w) { a.api('ReleaseCapture'); a.api('DestroyWindow', w.hwnd); }
    for (const b of actors.reverse()) b.cleanup();
  }
}
(async () => {
  const bytes = fs.readFileSync(process.env.WINE_TEST_WASM || path.join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module path=' + path.resolve(process.env.WINE_TEST_WASM || path.join(__dirname, '../build/wine-assembly.wasm')));
  console.log('module SHA256=' + crypto.createHash('sha256').update(bytes).digest('hex'));
  await main(new WebAssembly.Module(bytes)); console.log(JSON.stringify({ passed, failed }));
  assert.equal(failed, 0, 'mouse_event supported batch');
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
