#!/usr/bin/env node

// A timer armed while the winmm timer thread is idle must be served at its
// own deadline. The thread used to idle in blind 50ms sleeps, so a one-shot
// waitable timer set just after it dozed off was signalled up to 50ms late.
// GameMaker:Studio 1.4 paces every frame that way (CreateWaitableTimer,
// SetWaitableTimer, WaitForSingleObject, CloseHandle), which locked its games
// to 20 fps however idle the machine was. Runs the emitted runtime, real x86
// and the cooperative ThreadManager on a clock this test owns.
'use strict';
const assert = require('assert/strict');
const { createHostImports } = require('../lib/host-imports');
const { ThreadManager } = require('../lib/thread-manager');
const R = require('../lib/region-map.generated');
const api = require('../src/api_table.json');

const IMAGE = 0x400000, THUNK = 0x7500000, CODE = 0x402000, CALLBACK = 0x401000;
const DUE = 0x520000, STARTS = 0x530000, ENDS = 0x531000, FIRED = 0x532000, CURSOR = 0x533000;
const NAMES = ['CreateWaitableTimerW', 'SetWaitableTimer', 'WaitForSingleObject',
  'CloseHandle', 'GetTickCount', 'Sleep', 'timeSetEvent'];

async function boot(bytes) {
  const module = await WebAssembly.compile(bytes);
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const dv = new DataView(memory.buffer);
  const thunk = Object.fromEntries(NAMES.map((n, i) => [n, THUNK + 8 * i]));
  NAMES.forEach((name, i) => dv.setUint32(R.BASE.THUNK_BASE + 8 * i + 4,
    api.find(x => x.name === name).id, true));
  const state = { clock: 1000, manager: null };
  const makeImports = () => {
    const ctx = { getMemory: () => memory.buffer, onExit: () => {} };
    const im = createHostImports(ctx);
    Object.assign(im.host, {
      memory, log: () => {}, log_i32: () => {}, log_api_exit: () => {},
      get_ticks: () => state.clock,
      create_thread: (...a) => state.manager.createThread(...a),
      create_event: (...a) => state.manager.createEvent(...a),
      set_event: h => state.manager.setEvent(h),
      reset_event: h => state.manager.resetEvent(h),
      wait_single: (h, t) => state.manager.waitSingle(h, t, 1),
    });
    im._ctx = ctx;
    return im;
  };
  const im = makeImports();
  const instance = await WebAssembly.instantiate(module, im);
  im._ctx.exports = instance.exports;
  const main = instance.exports;
  main.init_thread(0, IMAGE, 0x400000, 0x600000, THUNK, THUNK + 8 * NAMES.length, NAMES.length, 0);
  state.manager = new ThreadManager(module, memory, instance, makeImports,
    { now: () => state.clock, sleepNow: () => state.clock });
  main.set_mm_timer_thread_mode(1);
  const at = g => main.guest_to_wasm(g);
  return { state, main, thunk, write: (g, n) => dv.setUint32(at(g), n >>> 0, true),
    writeS64: (g, n) => dv.setBigInt64(at(g), BigInt(n), true),
    read: g => dv.getUint32(at(g), true),
    program(base, body) {
      const code = [], u32 = n => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, n >>> 24];
      body({
        raw: (...n) => code.push(...n),
        push: n => code.push(0x68, ...u32(n)),
        call: n => code.push(0xe8, ...u32(n - (base + code.length) - 5)),
        // mov ecx,[CURSOR] / mov [table+ecx*4],eax
        store: table => code.push(0x8b, 0x0d, ...u32(CURSOR), 0x89, 0x04, 0x8d, ...u32(table)),
        inc: n => code.push(0xff, 0x05, ...u32(n)),
        jump: () => code.push(0xe9, ...u32(-(code.length + 5))),
      });
      new Uint8Array(memory.buffer).set(code, at(base));
    } };
}

// One host round: each guest thread gets a slice, then 1ms passes.
function rounds(g, n, done) {
  for (let i = 0; i < n && !done(); i++) {
    if (!g.state.manager.checkMainYield()) { g.main.run(20000); }
    g.main.get_sleep_yielded();
    g.state.manager.spawnPending();
    g.state.manager.runSlice(20000, { quantumSteps: 20000 });
    g.state.clock++;
  }
}

async function pacedFrames(bytes) {
  const g = await boot(bytes);
  const FRAMES = 12, WAIT = 17;
  g.writeS64(DUE, -WAIT * 10000);
  g.program(CODE, a => {
    a.call(g.thunk.GetTickCount); a.store(STARTS);
    a.push(0); a.push(1); a.push(0); a.call(g.thunk.CreateWaitableTimerW);
    a.raw(0x89, 0xc3);                                   // mov ebx,eax
    for (let i = 0; i < 4; i++) a.push(0);
    a.push(DUE); a.raw(0x53); a.call(g.thunk.SetWaitableTimer);
    a.push(-1); a.raw(0x53); a.call(g.thunk.WaitForSingleObject);
    a.raw(0x53); a.call(g.thunk.CloseHandle);
    a.call(g.thunk.GetTickCount); a.store(ENDS); a.inc(CURSOR);
    a.jump();
  });
  g.main.set_esp(0x510000); g.main.set_eip(CODE);
  rounds(g, 4000, () => g.read(CURSOR) >= FRAMES);
  assert.ok(g.read(CURSOR) >= FRAMES, `only ${g.read(CURSOR)} waits completed`);
  const waits = Array.from({ length: FRAMES }, (_, i) => g.read(ENDS + 4 * i) - g.read(STARTS + 4 * i));
  for (const w of waits) assert.ok(w >= WAIT, `no wait returns early (${waits})`);
  assert.ok(Math.max(...waits) <= WAIT + 6, `each ${WAIT}ms wait ends near its deadline (${waits})`);
  return waits;
}

async function idleThenCallback(bytes) {
  const g = await boot(bytes);
  // A one-shot callback first, whose code sits inside the EXE and contains a
  // CALL: the idle wait after it must still resume at the loop thunk.
  g.program(CALLBACK, a => {
    a.call(g.thunk.GetTickCount); a.store(FIRED); a.inc(CURSOR); a.raw(0xc2, 20, 0);
  });
  g.program(CODE, a => {
    a.push(0); a.push(0); a.push(CALLBACK); a.push(0); a.push(5); a.call(g.thunk.timeSetEvent);
    a.push(137); a.call(g.thunk.Sleep);
    a.jump();
  });
  g.main.set_esp(0x510000); g.main.set_eip(CODE);
  // Main's Sleep is the host's to honour; sleep it out by not running main.
  let wake = 0, armed = [];
  for (let i = 0; i < 4000 && g.read(CURSOR) < 5; i++) {
    if (g.state.clock >= wake && !g.state.manager.checkMainYield()) {
      g.main.run(20000);
      if (g.main.get_sleep_yielded()) { armed.push(g.state.clock); wake = g.state.clock + 137; }
    }
    g.state.manager.spawnPending();
    g.state.manager.runSlice(20000, { quantumSteps: 20000 });
    g.state.clock++;
  }
  assert.ok(g.read(CURSOR) >= 5, `only ${g.read(CURSOR)} callbacks ran`);
  const late = Array.from({ length: 5 }, (_, i) => g.read(FIRED + 4 * i) - armed[i]);
  for (const ms of late) assert.ok(ms >= 5 && ms <= 11, `5ms one-shots run at 5ms (${late})`);
  return late;
}

(async () => {
  const bytes = require('./compile-src').compileSrcWasm();
  console.log('17ms waits:', (await pacedFrames(bytes)).join(' '));
  console.log('5ms one-shots:', (await idleThenCallback(bytes)).join(' '));
  console.log('PASS  a timer armed while the winmm timer thread is idle is served on time');
})().catch(error => { console.error(error && error.stack || error); process.exit(1); });
