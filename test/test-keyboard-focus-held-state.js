#!/usr/bin/env node
'use strict';

// Production DOM bridge -> renderer -> host -> native USER PeekMessage.
// No browser/game launch: the DOM fixture models capture and non-bubbling
// element focus, while real WASM instances own native focus and MSG delivery.
const assert = require('assert/strict');
const fs = require('fs');
const vm = require('vm');
const crypto = require('crypto');
const { createHostImports } = require('../lib/host-imports');
const { inputEventHwnd } = require('../lib/host-window');
const { Win98Renderer } = require('../lib/renderer');
const { createCanvas } = require('../lib/raster-canvas');
const { ThreadManager } = require('../lib/thread-manager');
const context = { console, createHostImports, inputEventHwnd, performance,
  require: require('node:module').createRequire(require.resolve('../host.js')),
  setTimeout, clearTimeout, setInterval, clearInterval, WebAssembly };
vm.runInNewContext(fs.readFileSync(require.resolve('../host.js'), 'utf8') +
  '\n;globalThis.WineAssembly = WineAssembly;', context);
const extraWat = `
  (func (export "held_peek") (result i32)
    (local $sp i32) (local $ip i32) (local $result i32)
    (local.set $sp (i32.load offset=16 (global.get $reg_base)))
    (local.set $ip (global.get $eip))
    (call $handle_PeekMessageA_fetch (i32.const 0x403000) (i32.const 0)
      (i32.const 0x100) (i32.const 0x105) (i32.const 1) (i32.const 0))
    (local.set $result (i32.load (global.get $reg_base)))
    (i32.store offset=16 (global.get $reg_base) (local.get $sp))
    (global.set $eip (local.get $ip))
    (local.get $result))
  (func (export "held_capture") (param $hwnd i32)
    (call $handle_SetCapture (local.get $hwnd) (i32.const 0) (i32.const 0)
      (i32.const 0) (i32.const 0) (i32.const 0)))
`;
const bytes = process.env.INPUT_FOCUS_MODULE
  ? fs.readFileSync(process.env.INPUT_FOCUS_MODULE)
  : require('./compile-src').compileSrcWasm((file, source) =>
    file === '13-exports.wat' ? source + extraWat : source,
    { tailCalls: !process.argv.includes('--compat') });
if (process.env.INPUT_FOCUS_SAVE_MODULE) fs.writeFileSync(process.env.INPUT_FOCUS_SAVE_MODULE, bytes);
console.log('native module SHA256=' + crypto.createHash('sha256').update(bytes).digest('hex'));
const wasm = new WebAssembly.Module(bytes);
const selected = process.argv.find(arg => arg.startsWith('--case='))?.slice(7);
const runs = name => !selected || selected === name;

function dom(renderer) {
  let document;
  // The proxy defers a real keyup until its minimum hold expires. Drive the
  // production timeout, rather than silently discarding that release callback.
  let now = 0, timerId = 0;
  const timers = new Map();
  class ClockDate extends Date { static now() { return now; } }
  function advance(ms) {
    const end = now + ms;
    for (let count = 0; ; count++) {
      assert(count < 100, 'bounded DOM timeout pump');
      const next = [...timers].filter(([, timer]) => timer.at <= end)
        .sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
      if (!next) break;
      const [id, timer] = next;
      timers.delete(id); now = timer.at; timer.fn();
    }
    now = end;
  }
  class Target {
    constructor(tagName) {
      this.tagName = tagName; this.listeners = new Map(); this.style = {};
      this.classList = { toggle() {}, contains() { return false; } };
      this.width = 320; this.height = 200; this.value = '';
    }
    addEventListener(type, fn, options) {
      const rows = this.listeners.get(type) || [];
      rows.push({ fn, capture: options === true || !!options?.capture });
      this.listeners.set(type, rows);
    }
    removeEventListener() {}
    setAttribute() {}
    getBoundingClientRect() { return { left: 0, top: 0, width: 320, height: 200 }; }
    focus() {
      const old = document.activeElement;
      if (old === this) return;
      if (old) dispatch(old, 'blur', {}, false);
      document.activeElement = this;
      dispatch(this, 'focus', {}, false);
    }
    closest() { return null; }
    contains(el) { return this === el; }
  }
  const window = new Target(), canvas = new Target('CANVAS'), proxy = new Target('TEXTAREA');
  document = new Target(); document.body = new Target('BODY');
  document.documentElement = new Target('HTML'); document.activeElement = canvas;
  document.getElementById = id => id === 'mobile-keyboard-proxy' ? proxy : null;
  document.querySelectorAll = () => [];
  function dispatch(target, type, props = {}, bubbles = true) {
    const event = { type, target, preventDefault() {}, stopPropagation() {}, ...props };
    const chain = target === window ? [window] : target === document
      ? [window, document] : [window, document, target];
    for (const node of chain)
      for (const row of node.listeners.get(type) || []) if (row.capture) row.fn(event);
    for (const node of bubbles ? [...chain].reverse() : [target])
      for (const row of node.listeners.get(type) || []) if (!row.capture) row.fn(event);
  }
  const ctx = { window, document, Node: Target, module: { exports: {} },
    setInterval() { return 1; }, clearInterval() {}, Date: ClockDate,
    setTimeout(fn, ms) { const id = ++timerId; timers.set(id, { fn, at: now + ms }); return id; },
    clearTimeout(id) { timers.delete(id); }, performance };
  vm.runInNewContext(fs.readFileSync(require.resolve('../lib/browser-input.js'), 'utf8'), ctx);
  ctx.module.exports.wireCanvasInput(canvas, renderer, { runningApps: [{ wine: { running: true } }] });
  return {
    key(type, vk = 38, code = 'ArrowUp', repeat = false, target = canvas) {
      dispatch(target, type, { keyCode: vk, code, key: 'Unidentified', location: 0, repeat });
    },
    blur() { dispatch(window, 'blur', {}, false); },
    hidden(value) { document.hidden = value; dispatch(document, 'visibilitychange'); },
    proxy, advance,
  };
}
function fixture() {
  const renderer = new Win98Renderer(createCanvas(320, 200));
  const bridge = dom(renderer);
  const hosts = [];
  function processHost(base, publicPeek = false) {
    const host = new context.WineAssembly();
    hosts.push(host);
    host.memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
    host.renderer = renderer; host._multiApp = true; host._hwndBase = base;
    host.logToUI = () => {};
    const imports = host.getImports();
    const h = imports.host; h.memory = host.memory;
    host.instance = new WebAssembly.Instance(wasm, imports);
    const e = host.instance.exports;
    if (publicPeek) {
      const { BASE } = require('../lib/region-map.generated');
      const api = require('../src/api_table.json').find(row => row.name === 'PeekMessageA');
      new DataView(host.memory.buffer).setUint32(BASE.THUNK_BASE + 4, api.id, true);
    }
    e.init_thread(0, 0x400000, 0x401000, 0x402000, 0x7500000, 0x7510000, publicPeek ? 1 : 0, 0);
    host.threadManager = new ThreadManager(wasm, host.memory, host.instance, tid => {
      let instance;
      const imports = host.getImports({ detached: true, threadId: tid,
        instance: () => instance, exports: () => instance?.exports });
      imports.host.memory = host.memory;
      imports.__setInstance = value => { instance = value; };
      return imports;
    }, { hwndBase: () => base });
    let caller = 0x404000;
    function peek() {
      const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
      // Authored x86 CALL to the public API thunk, with actual stdcall/RET
      // checks. Every invocation gets fresh code to avoid decoder-cache reuse.
      const code = [];
      for (const arg of [0x403000, 0, 0x100, 0x105, 1].reverse()) code.push(0x68, ...u32(arg));
      code.push(0xb8, ...u32(0x7500000), 0xff, 0xd0, 0xc3);
      new Uint8Array(host.memory.buffer).set(code, e.guest_to_wasm(caller));
      const before = new Uint8Array(host.memory.buffer, e.guest_to_wasm(0x402ff0), 16);
      const after = new Uint8Array(host.memory.buffer, e.guest_to_wasm(0x40301c), 16);
      before.fill(0xa5); after.fill(0x5a);
      const stack = 0x410000;
      e.clear_yield(); e.set_esp(stack); e.call_func(caller, 0, 0, 0, 0);
      caller += 128;
      for (let count = 0; count < 32 && e.get_eip(); count++) e.run(10000);
      assert.equal(e.get_eip(), 0, 'public PeekMessageA returned');
      assert.equal(e.get_esp(), stack - 16, 'public PeekMessageA stdcall and caller RET stack');
      assert(before.every(value => value === 0xa5), 'MSG preceding guard');
      assert(after.every(value => value === 0x5a), 'MSG trailing guard');
      return e.get_eax();
    }
    return { host, h, instance: host.instance, peek: publicPeek ? peek : () => e.held_peek() };
  }
  function windowFor(p, hwnd) {
    p.instance.exports.wnd_table_set(hwnd, 0xffff0001);
    p.h.create_window(hwnd, 0x90000000, 0, 0, 320, 200, 0, 0);
    renderer.showWindow(hwnd, 5);
    p.instance.exports.set_focus(hwnd);
    assert.equal(p.instance.exports.get_focus_hwnd(), hwnd, 'native focus transition completed');
    p.h.activate_window(hwnd);
    return renderer.windows[hwnd];
  }
  function drain(p) {
    const rows = [], e = p.instance.exports;
    const view = new DataView(p.host.memory.buffer, e.get_guest_base() + 0x3000, 28);
    for (let i = 0; (p.peek ? p.peek() : e.held_peek()); i++) {
      assert(i < 30, 'bounded native pump');
      rows.push([view.getUint32(0, true), view.getUint32(4, true),
        view.getUint32(8, true), view.getUint32(12, true)]);
    }
    return rows;
  }
  return { renderer, bridge, processHost, windowFor, drain,
    close() { for (const host of hosts) if (!host._processObject.exited) host.stop({ repaint: false }); } };
}

for (const cancellation of ['blur', 'hidden', 'keyup']) {
  if (!runs(cancellation)) continue;
  const f = fixture();
  try {
    const p = f.processHost(0x10000);
    const win = f.windowFor(p, 0x10001);
    // Capture is legitimate and must survive an unrelated key/focus sequence.
    p.instance.exports.held_capture(win.hwnd);
    for (const [vk, code, scan] of [[38, 'ArrowUp', 0x01480001], [87, 'KeyW', 0x00110001], [19, 'Pause', 0x00450001]]) {
      f.bridge.key('keydown', vk, code);
      if (cancellation === 'blur') f.bridge.blur();
      else if (cancellation === 'hidden') { f.bridge.hidden(true); f.bridge.hidden(false); }
      else f.bridge.key('keyup', vk, code);
      assert.equal(f.renderer.peekKeyDownState(vk), 0, 'physical release precedes queued delivery');
      assert.equal(f.renderer.peekAsyncKeyState(vk), 0x8000, 'earlier queued snapshot stays down');
      // Guest focus can move while the old pair is waiting. HWND zero must
      // continue to follow the native caller's current focus at dequeue.
      const nextHwnd = win.hwnd + 1;
      p.instance.exports.wnd_table_set(nextHwnd, 0xffff0001);
      p.instance.exports.set_focus(nextHwnd);
      f.bridge.key('keydown', vk, code);
      f.bridge.key('keyup', vk, code);
      const rows = f.drain(p);
      console.log(cancellation, code, JSON.stringify(rows));
      assert.deepEqual(rows.map(row => row[1]), [0x100, 0x101, 0x100, 0x101]);
      assert.deepEqual(rows.map(row => row[3]), [scan, (scan | 0xc0000000) >>> 0,
        scan, (scan | 0xc0000000) >>> 0], 'a released key must not remain held in the next native keydown');
      assert(rows.every(row => row[0] === nextHwnd), 'live native focus owns all queued messages');
      assert.equal(rows.filter(row => row[1] === 0x100 && !(row[3] & 0x40000000)).length, 2,
        'a game rejecting repeats must receive both legitimate presses');
      assert.equal(f.renderer.getAsyncKeyState(vk) & 0x8000, 0);
      assert.equal(p.instance.exports.get_capture_hwnd(), win.hwnd, 'valid capture survives');
    }
  } finally { f.close(); }
}

// Element blur is not window blur: holding through canvas -> proxy focus
// must retain genuine repeat flags, and the delivered up still reaches USER.
if (runs('element')) {
  const f = fixture();
  try {
    const p = f.processHost(0x20000, true); const win = f.windowFor(p, 0x20001);
    p.instance.exports.held_capture(win.hwnd);
    f.bridge.key('keydown'); f.bridge.proxy.focus();
    assert.equal(f.renderer.peekKeyDownState(38), 0x8000);
    assert.deepEqual(f.renderer.inputQueue.map(row => row.msg), [0x100],
      'ordinary element focus must not fabricate a release');
    f.bridge.advance(40);
    f.bridge.key('keydown', 38, 'ArrowUp', true, f.bridge.proxy);
    f.bridge.key('keyup', 38, 'ArrowUp', false, f.bridge.proxy);
    f.bridge.advance(59);
    assert.equal(f.renderer.peekKeyDownState(38), 0x8000, 'proxy hold has not expired');
    assert.deepEqual(f.renderer.inputQueue.map(row => row.msg), [0x100, 0x100]);
    f.bridge.advance(1);
    assert.equal(f.renderer.peekKeyDownState(38), 0, 'actual proxy up releases after its hold');
    assert.equal(f.renderer.peekAsyncKeyState(38), 0x8000, 'queued down snapshot is retained');
    const rows = f.drain(p);
    assert.deepEqual(rows.map(row => row[3]), [0x01480001, 0x41480001, 0xc1480001]);
    assert.deepEqual(rows.map(row => row.slice(0, 3)),
      [[win.hwnd, 0x100, 38], [win.hwnd, 0x100, 38], [win.hwnd, 0x101, 38]]);
    console.log('element public PeekMessageA', JSON.stringify(rows));
    assert.equal(f.renderer.getAsyncKeyState(38) & 0x8000, 0);
    assert.equal(p.instance.exports.get_capture_hwnd(), win.hwnd, 'valid capture survives proxy focus');
    // A second legitimate press must start fresh; elapsed time alone cannot
    // release it before the DOM up, even after the minimum hold has elapsed.
    f.bridge.key('keydown', 38, 'ArrowUp', false, f.bridge.proxy);
    f.bridge.advance(100);
    assert.equal(f.renderer.peekKeyDownState(38), 0x8000, 'elapsed hold cannot invent a keyup');
    f.bridge.key('keyup', 38, 'ArrowUp', false, f.bridge.proxy);
    assert.equal(f.renderer.peekKeyDownState(38), 0);
    assert.deepEqual(f.drain(p).map(row => row[3]), [0x01480001, 0xc1480001]);
    f.bridge.advance(100);
    assert.deepEqual(f.drain(p), [], 'no duplicate delayed release');
  } finally { f.close(); }
}

// A real cooperative auxiliary changes focus and pumps the same process's
// pending pair, without letting an unrelated process steal the release.
if (runs('auxiliary')) {
  const f = fixture();
  try {
    const p = f.processHost(0x30000); f.windowFor(p, 0x30001);
    const other = f.processHost(0x40000); f.windowFor(other, 0x40001);
    p.h.activate_window(0x30001);
    f.bridge.key('keydown'); f.bridge.blur();
    const handle = p.host.threadManager.createThread(0x401000, 0, 0x10000, 4, 0, 1);
    p.host.threadManager.spawnPending();
    const thread = p.host.threadManager.threads.get(handle);
    assert.equal(thread.state, 'active');
    const h = p.host.getImports({ detached: true, threadId: thread.tid,
      instance: () => thread.instance, exports: () => thread.instance.exports }).host;
    const aux = { host: p.host, h, instance: thread.instance };
    f.windowFor(aux, 0x38001);
    f.bridge.key('keydown'); f.bridge.key('keyup');
    assert.deepEqual(f.drain(other), [], 'foreign native pump leaves owned keys intact');
    const rows = f.drain(aux);
    assert.deepEqual(rows.map(row => row[3]), [0x01480001, 0xc1480001, 0x01480001, 0xc1480001]);
    assert(rows.every(row => row[0] === 0x38001));
    console.log('same-process auxiliary', JSON.stringify(rows));
  } finally { f.close(); }
}

// Stop drops a retired queued pair; its old async snapshot cannot turn the
// first fresh press after relaunch (same HWND) into a held-key repeat.
if (runs('relaunch')) {
  const f = fixture();
  try {
    const old = f.processHost(0x50000); f.windowFor(old, 0x50001);
    f.bridge.key('keydown'); f.bridge.blur();
    old.host.stop({ repaint: false });
    assert.equal(f.renderer.inputQueue.length, 0);
    const live = f.processHost(0x50000); f.windowFor(live, 0x50001);
    f.bridge.key('keydown'); f.bridge.key('keyup');
    assert.equal(old.h.check_input(), 0);
    const rows = f.drain(live);
    assert.deepEqual(rows.map(row => row[3]), [0x01480001, 0xc1480001]);
    console.log('Stop/relaunch', JSON.stringify(rows));
  } finally { f.close(); }
}
console.log('PASS native keyboard focus/physical release/repress, DOM cancellation, real auxiliary, ownership, valid capture, Stop/relaunch');
