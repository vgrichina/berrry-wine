'use strict';
// Real PeekMessage dispatch with the synchronous renderer and a counted FIFO.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHostImports } = require('../lib/host-imports');
const { installInputHandlers } = require('../lib/renderer-input');
class Renderer {}
installInputHandlers(Renderer);

async function fixture(connect) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const r = Object.assign(new Renderer(), { windows: {}, inputQueue: [], wasmMemory: memory });
  const ctx = { renderer: r, getMemory: () => memory.buffer, guestNowMs: () => 1000,
    resourceJson: { menus: {}, dialogs: {}, strings: {}, bitmaps: {} }, onExit() {} };
  const imports = createHostImports(ctx);
  const h = imports.host;
  h.memory = memory;
  for (const name of ['create_thread', 'exit_thread', 'terminate_thread', 'create_event',
    'set_event', 'reset_event', 'wait_single', 'wait_multiple']) h[name] = () => 0;
  const calls = { check: 0, token: 0, idle: 0 };
  h.check_input = () => {
    calls.check++;
    const ev = r.checkInput();
    return ev ? ev.msg : 0;
  };
  h.check_input_token = () => { calls.token++; return 0; };
  const idle = h.input_pump_idle;
  h.input_pump_idle = (...args) => { calls.idle++; idle(...args); };
  connect?.(h, memory, ctx);
  const { instance } = await WebAssembly.instantiate(
    fs.readFileSync(path.join(__dirname, '../build/wine-assembly.wasm')), imports);
  const e = ctx.exports = instance.exports;
  r.wasm = instance;
  e.init_thread(1, 0x400000, 0, 0, 0, 0, 0);
  e.set_current_thread_id(1);
  const peek = () => e.test_peek_spin_once(0x402000);
  return { r, e, calls, peek };
}

async function workerPoll() {
  const RPC = require('../lib/guest-rpc');
  let broker, worker, cuts = 0, imports = 0;
  const f = await fixture((h, memory, ctx) => {
    const sigs = {
      check_input: { params: [], results: ['i32'] },
      check_input_token: { params: [], results: ['i32'] },
      input_pump_idle: { params: Array(4).fill('i32'), results: [] },
      gdi_surface_upload: { params: ['i32'], results: ['i32'] },
    };
    broker = RPC.createMainBroker(memory, { ...h, gdi_surface_upload: () => 1 }, sigs);
    worker = RPC.createWorkerImports(memory, sigs, message => {
      if (message.t === 'rpc') broker.serveRpc(message.slot);
      else if (message.t === 'calls') broker.serveCalls(message);
    }, { slot: 0, getExports: () => ctx.exports, endSlice: () => cuts++ });
    for (const name of ['check_input', 'check_input_token', 'input_pump_idle']) {
      h[name] = (...args) => { imports++; return worker.imports.host[name](...args); };
    }
  });
  f.e.set_spin_park_k(0);
  // A descheduled test can cross the 4 ms async flush deadline. Wait
  // for two polls in one batch before testing the steady state.
  function untilQuiet() {
    for (let i = 0; i < 50; i++) {
      const before = imports;
      f.peek();
      if (imports === before) return;
    }
    assert.fail('Worker never entered WASM polling');
  }
  untilQuiet();
  assert.ok(imports >= 6 && f.calls.idle >= 1, 'publish before going quiet');
  const steady = imports;
  for (let i = 0; i < 50; i++) f.peek();
  assert.equal(imports, steady, 'the Worker checks depth in WASM');
  worker.imports.host.gdi_surface_upload(0x200000);
  f.peek();
  assert.equal(cuts, 1, 'a present still cuts on the next empty poll');
  untilQuiet();
  const before = imports;
  f.peek();
  assert.equal(imports, before, 'quiet again after the presentation cut');
  worker.flushAsync();
  f.peek();
  assert.equal(imports, before + 3, 'a new slice must re-observe the queue');
  untilQuiet();
  f.r.inputQueue.push({ msg: 0x1235, hwnd: 0, wParam: 0, lParam: 0 });
  broker.publish({ inputPending: 1 });
  assert.equal(f.peek() & 16, 0, 'published depth breaks the WASM shortcut');
  assert.equal(f.calls.check, 1);
  assert.equal(f.r.inputQueue.length, 0);
}

async function test() {
  await workerPoll();
  const { r, e, calls, peek } = await fixture();
  const k = e.get_spin_park_k();
  e.test_spin_reset();
  r.runInputSlice(e, () => {
    for (let i = 1; i < k; i++) assert.equal(peek() & 1, 0);
    assert.equal(peek() & 3, 3, 'same-site loop parks with intact frame');
    assert.deepEqual(calls, { check: 1, token: 1, idle: 1 });
  });
  e.test_spin_reset();
  r.runInputSlice(e, () => {
    peek();
    assert.equal(calls.check, 2, 'slice starts with a fresh observation');
    assert.equal(e.test_shared_post(0, 0x1234, 0, 0), 1);
    assert.equal(peek() & 16, 0, 'USER post still visible');
    assert.equal(e.test_shared_post_read(0x402000, 1), 1);
    r.inputQueue.push({ msg: 0x1235, hwnd: 0, wParam: 0, lParam: 0 });
    r._wakeMessageWait(true);
    assert.equal(peek() & 16, 0, 'new input cancels the proof immediately');
    assert.equal(r.inputQueue.length, 0);
    assert.equal(calls.check, 3);
  });
  const f = await fixture();
  f.r.windows[1] = { hwnd: 1, visible: false };
  f.r.runInputSlice(f.e, () => {
    f.peek(); f.peek();
    assert.equal(f.calls.idle, 1, 'hidden windows do not require initialization');
    f.r.invalidateInputPoll();
    f.r.windows[1].visible = true;
    f.peek(); f.peek();
    assert.equal(f.calls.idle, 3, 'newly visible windows need a valid owner');
    f.r.windows[1]._nativeInputPumpCompletion = true;
    f.r._pointerMoves = { 1: { window: f.r.windows[1], nativePump: true, polled: false } };
    f.peek(); f.peek();
    assert.equal(f.calls.idle, 5, 'a pending native arrival blocks the shortcut');
  });
  f.r.windows = {};
  assert.throws(() => f.r.runInputSlice(f.e, () => {
    f.peek(); f.peek();
    throw new Error('unwind');
  }), /unwind/);
  f.peek();
  assert.equal(f.calls.check, 7, 'unwinding cancels the proof');
  console.log('PASS WASM empty polls, wait, post, wake, window lifetime and unwind');
}
if (require.main === module) test().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { fixture };
