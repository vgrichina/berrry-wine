'use strict';

// Guest Win98 input compatibility. Full production module and public x86
// USER calls; the hardware FIFO and foreground renderer are host seams.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

function caller(e, peekEntry = 0) {
  const stack = e.guest_alloc(16384) + 12288;
  return (entry, ...args) => {
    e.guest_write32(stack, 0);
    args.forEach((v, i) => e.guest_write32(stack + 4 + 4 * i, v));
    e.set_esp(stack); e.clear_yield(); e.set_eip(entry);
    for (let i = 0; i < 128 && e.get_eip() && !e.get_yield_reason(); i++) e.run(2048);
    if (e.get_yield_reason() === 15) {
      // Repeated empty public PeekMessage calls can park before returning.
      // This is an absence check, never a successful delivery. Verify its
      // retained stdcall frame rather than fabricating a completed return.
      assert.equal(entry, peekEntry, 'only an empty Peek may park here');
      assert.equal(e.get_eax(), 0);
      assert.equal(e.get_esp(), stack, 'empty Peek retains its original frame');
      assert.equal(e.guest_read32(stack), 0);
      args.forEach((v, i) => assert.equal(e.guest_read32(stack + 4 + 4 * i) >>> 0, v >>> 0));
      return 0;
    }
    assert.equal(e.get_yield_reason(), 0, 'public call completes');
    assert.equal(e.get_eip(), 0, 'guest returns to caller');
    assert.equal(e.get_esp(), stack + 4 + args.length * 4, 'stdcall cleanup');
    return e.get_eax() >>> 0;
  };
}
function string(e, text) {
  const bytes = Buffer.from(text + '\0'), p = e.guest_alloc(bytes.length);
  bytes.forEach((v, i) => e.guest_write8(p + i, v));
  return p;
}
// Instances have actual register/cache arenas; init_thread takes slot index,
// whereas GetCurrentThreadId returns the public IDs 1..16.
async function attachThreads(main, overrides = {}) {
  const instance = new WebAssembly.Instance(main.module, { host: { ...main.host, ...overrides } });
  const second = { instance, exports: instance.exports, memory: main.memory, module: main.module };
  const a = main.exports, b = second.exports;
  b.init_thread(1, a.get_image_base(), a.get_code_start(), a.get_code_end(),
    a.get_thunk_base(), a.get_thunk_end(), a.get_num_thunks(), a.get_rsrc_rva());
  b.set_hwnd_base(0x18001); // ThreadManager reserves a separate worker HWND range
  const call = caller(a), rd = p => a.guest_read32(p) >>> 0;
  const kernel = call(rd(iat('GetModuleHandleA')), string(a, 'kernel32.dll'));
  const user = call(rd(iat('GetModuleHandleA')), string(a, 'user32.dll'));
  const names = ['CreateWindowExA', 'DestroyWindow', 'GetWindowThreadProcessId',
    'IsWindowVisible', 'SetForegroundWindow', 'GetForegroundWindow', 'SetFocus',
    'GetFocus', 'PeekMessageA', 'PostMessageA', 'ValidateRect'];
  const entries = {};
  for (const name of names) {
    entries[name] = call(rd(iat('GetProcAddress')), user, string(a, name));
    assert(entries[name], name);
  }
  entries.GetCurrentThreadId = call(rd(iat('GetProcAddress')), kernel, string(a, 'GetCurrentThreadId'));
  const make = harness => {
    const e = harness.exports, invoke = caller(e, entries.PeekMessageA);
    const api = (name, ...args) => invoke(entries[name], ...args);
    const tid = api('GetCurrentThreadId');
    const create = (title, visible) => api('CreateWindowExA', 0, string(e, 'STATIC'),
      string(e, title), visible ? 0x90000000 : 0x80000000, 0, 0, 100, 100, 0, 0, a.get_image_base(), 0);
    return { harness, e, api, tid, create };
  };
  const game = make(main), helper = make(second);
  assert.equal(game.tid, 1); assert.equal(helper.tid, 2);
  const gameWindow = game.create('Foreground game', true);
  const helperWindow = helper.create('Hidden WinSock helper', false);
  assert(gameWindow && helperWindow && gameWindow !== helperWindow);
  assert.equal(game.api('GetWindowThreadProcessId', gameWindow, 0), game.tid);
  assert.equal(game.api('GetWindowThreadProcessId', helperWindow, 0), helper.tid);
  assert.equal(game.api('IsWindowVisible', gameWindow), 1);
  assert.equal(game.api('IsWindowVisible', helperWindow), 0);
  assert.equal(a.get_main_hwnd() >>> 0, gameWindow);
  assert.equal(b.get_main_hwnd() >>> 0, helperWindow);
  return { game, helper, gameWindow, helperWindow, entries };
}

async function run() {
  const bytes = process.argv.find(a => a.endsWith('.wasm'));
  const module = new WebAssembly.Module(bytes ? fs.readFileSync(bytes) : require('./compile-src').compileSrcWasm());
  const fifo = []; let active = null, foreground = 0;
  const overrides = {
    check_input: () => { active = fifo.shift() || null; return active ? (active.wp << 16) | active.msg : 0; },
    check_input_hwnd: focus => active ? (active.hwnd || focus) : 0,
    check_input_lparam: () => active?.lp || 0,
    check_input_wparam: () => active?.wp || 0,
    foreground_window: () => foreground,
    activate_window: hwnd => { foreground = hwnd; return 1; },
  };
  const main = await bootRenderHarness({ fonts: 'none', prebuiltModule: module, extraHostOverrides: overrides });
  const fixture = makeFixture(), a = main.exports;
  new Uint8Array(main.memory.buffer).set(fixture, a.get_staging());
  assert(checkLoadPeEntry(a.load_pe(fixture.length)));
  a.set_api_log(0);
  const world = await attachThreads(main, overrides);
  const { game, helper, gameWindow, helperWindow } = world;
  helper.e.set_api_log(0);
  game.api('SetForegroundWindow', gameWindow);
  // The host's foreground selection is observable through the public API.
  assert.equal(game.api('GetForegroundWindow'), gameWindow);
  helper.api('SetFocus', 0); assert.equal(helper.api('GetFocus'), 0);
  game.api('SetFocus', gameWindow); assert.equal(game.api('GetFocus'), gameWindow);
  for (const t of [game, helper]) {
    t.msg = t.e.guest_alloc(28);
    t.peek = (min = 0x100, max = 0x209) => t.api('PeekMessageA', t.msg, 0, min, max, 1);
    t.shape = () => Array.from({ length: 4 }, (_, i) => t.e.guest_read32(t.msg + 4 * i) >>> 0);
    t.api('ValidateRect', t === game ? gameWindow : helperWindow, 0);
  }
  const events = [
    { msg: 0x100, wp: 32, lp: 0x00390001, hwnd: 0 },
    { msg: 0x101, wp: 32, lp: 0xc0390001, hwnd: 0 },
    { msg: 0x100, wp: 65, lp: 0x001e0001, hwnd: 0 },
    { msg: 0x101, wp: 65, lp: 0xc01e0001, hwnd: 0 },
    { msg: 0x201, wp: 1, lp: 0x00220011, hwnd: gameWindow },
    { msg: 0x202, wp: 0, lp: 0x00240013, hwnd: gameWindow },
  ];
  // Poll the complete batch on the wrong thread before the owner can read it.
  // Expected packets come from independently authored hardware events.
  const control = process.argv.find(arg => arg.startsWith('--control='))?.slice(10);
  for (const [index, event] of events.entries()) {
    if (!(control === 'lostevent' && index === 1))
      fifo.push(control === 'wrongowner' && index === 0 ? { ...event, hwnd: helperWindow } : event);
    if (control === 'duplicateevent' && index === 0) {
      fifo.push({ ...event });
      assert.equal(helper.peek(), 0);
    }
    assert.equal(helper.peek(), 0, 'hidden helper cannot consume game input');
    assert.equal(fifo.length, 0, 'helper actually polled hardware');
  }
  for (const event of events) {
    assert.equal(game.peek(), 1, 'no event lost');
    assert.deepEqual(game.shape(), [gameWindow, event.msg, event.wp, event.lp >>> 0], 'FIFO and complete payload');
    assert.equal(helper.peek(), 0, 'wrong owner stays empty');
  }
  assert.equal(game.peek(), 0, 'no duplicate event');
  // Explicit mouse hit target wins over the foreground keyboard recipient.
  fifo.push({ msg: 0x201, wp: 1, lp: 0x00090007, hwnd: helperWindow });
  assert.equal(game.peek(), 0, 'game cannot steal helper-targeted mouse');
  assert.equal(helper.peek(), 1);
  assert.deepEqual(helper.shape(), [helperWindow, 0x201, 1, 0x00090007]);
  assert.equal(helper.peek(), 0); assert.equal(game.peek(), 0);
  // Focus owned by the poller continues to resolve keys locally.
  helper.api('SetFocus', helperWindow);
  fifo.push({ msg: 0x100, wp: 66, lp: 0x00300001, hwnd: 0 });
  assert.equal(helper.peek(), 1);
  assert.deepEqual(helper.shape(), [helperWindow, 0x100, 66, 0x00300001]);
  assert.equal(game.peek(), 0); assert.equal(helper.peek(), 0);
  helper.api('SetFocus', 0);
  // Public creator lifetime, numeric handle reuse and ordinary posts exercise
  // the retained owner mapping independently of hardware routing.
  helper.api('DestroyWindow', helperWindow);
  const replacement = helper.create('Replacement hidden helper', false);
  assert(replacement);
  assert.equal(game.api('GetWindowThreadProcessId', replacement, 0), helper.tid);
  assert.equal(game.api('PostMessageA', replacement, 0x501, 91, 92), 1);
  assert.equal(game.peek(0x501, 0x501), 0);
  assert.equal(helper.peek(0x501, 0x501), 1);
  assert.deepEqual(helper.shape(), [replacement, 0x501, 91, 92]);
  assert.equal(helper.peek(0x501, 0x501), 0);
  helper.api('DestroyWindow', replacement);
  await workerRouting(world, fifo, module, main.memory, main.host);
  game.api('DestroyWindow', gameWindow);
  console.log('PASS public foreground input: real creator threads, hidden helper, key/mouse owner, exact-once FIFO/lParam');
}
module.exports = { attachThreads, caller, string };
const { isMainThread, workerData } = require('node:worker_threads');
if (!isMainThread && workerData?.foregroundWorker) workerMain(workerData).catch(error => { throw error; });
else if (require.main === module) run().catch(error => { console.error(error.stack || error); process.exitCode = 1; });

async function workerRouting(world, fifo, module, memory, host) {
  const { Worker } = require('node:worker_threads');
  const RPC = require('../lib/guest-rpc');
  const signatures = require('../lib/host-import-sigs.generated.json').sigs;
  const sigs = Object.fromEntries(WebAssembly.Module.imports(module)
    .filter(x => x.kind === 'function').map(x => [x.name, signatures[x.name]]));
  const a = world.game.e;
  const geometry = [a.get_image_base(), a.get_code_start(), a.get_code_end(),
    a.get_thunk_base(), a.get_thunk_end(), a.get_num_thunks(), a.get_rsrc_rva()];
  const broker = RPC.createMainBroker(memory, host, sigs, {});
  const worker = new Worker(__filename, { workerData: { foregroundWorker: true,
    module, memory, geometry, entries: world.entries, sigs } });
  let serial = 0;
  const pending = new Map();
  worker.on('message', m => {
    if (m.t === 'rpc') { broker.serveRpc(m.slot); return; }
    const p = pending.get(m.id); if (!p) return;
    pending.delete(m.id); m.error ? p.reject(Error(m.error)) : p.resolve(m.value);
  });
  worker.on('error', error => { for (const p of pending.values()) p.reject(error); });
  const request = (action, ...args) => new Promise((resolve, reject) => {
    const id = ++serial; pending.set(id, { resolve, reject });
    broker.publish({ inputPending: 1 }); worker.postMessage({ id, action, args });
  });
  const timeout = setTimeout(() => { for (const p of pending.values()) p.reject(Error('bounded Worker deadline')); worker.terminate(); }, 30000);
  try {
    for (let slot = 1; slot < 16; slot++) {
      const tid = slot + 1;
      assert.equal(await request('init', slot), tid, 'real public TID');
      const hwnd = await request('create', 'Worker helper ' + tid);
      world.game.api('SetForegroundWindow', world.gameWindow);
      assert.equal(world.game.api('GetForegroundWindow'), world.gameWindow);
      assert.equal(world.game.api('GetWindowThreadProcessId', hwnd, 0), tid);
      assert.equal(world.game.api('IsWindowVisible', hwnd), 0);
      const packets = [
        [0x100, 32, 0x00390001], [0x101, 32, 0xc0390001],
        [0x201, 1, 0x00330022], [0x202, 0, 0x00340023],
      ];
      for (const [msg, wp, lp] of packets) {
        fifo.push({ msg, wp, lp, hwnd: msg >= 0x200 ? world.gameWindow : 0 });
        assert.equal(await request('peek'), null, 'actual Worker cannot steal foreground event');
        assert.equal(fifo.length, 0);
      }
      for (const [msg, wp, lp] of packets) {
        assert.equal(world.game.peek(), 1, 'Worker forwarded event retained');
        assert.deepEqual(world.game.shape(), [world.gameWindow, msg, wp, lp >>> 0]);
      }
      assert.equal(world.game.peek(), 0, 'Worker forwards exactly once');
      assert.equal(await request('peek'), null);
      // A caller on main polling an explicitly addressed helper mouse must
      // forward in the opposite direction through the same public APIs.
      fifo.push({ msg: 0x201, wp: 1, lp: 0x00120034, hwnd });
      assert.equal(world.game.peek(), 0);
      assert.deepEqual(await request('peek'), [hwnd, 0x201, 1, 0x00120034]);
      assert.equal(await request('peek'), null);
      assert.equal(await request('init', slot), tid, 'rejoin keeps public identity');
      assert.equal(world.game.api('GetWindowThreadProcessId', hwnd, 0), tid, 'rejoin keeps creator association');
      assert.equal(world.game.api('PostMessageA', hwnd, 0x501, 97, 98), 1);
      assert.deepEqual(await request('peek', 0x501, 0x501), [hwnd, 0x501, 97, 98]);
      assert.equal(await request('destroy', hwnd), 1);
    }
    const reused = await request('create', 'Reused former TID 2 HWND', 0x18001);
    assert.equal(reused, 0x18001, 'deliberate retired numeric HWND reuse');
    assert.equal(world.game.api('GetWindowThreadProcessId', reused, 0), 16, 'reuse publishes the new creator');
    fifo.push({ msg: 0x202, wp: 0, lp: 0x00330044, hwnd: reused });
    assert.equal(world.game.peek(), 0);
    assert.deepEqual(await request('peek'), [reused, 0x202, 0, 0x00330044]);
    assert.equal(await request('peek'), null);
    assert.equal(await request('destroy', reused), 1);
    console.log('PASS actual Worker public input: TIDs 2..16/rejoin, bidirectional ownership and exact-once key/mouse payloads');
  } finally {
    clearTimeout(timeout);
    await worker.terminate();
  }
}

async function workerMain(data) {
  const { parentPort } = require('node:worker_threads');
  const RPC = require('../lib/guest-rpc');
  const { imports } = RPC.createWorkerImports(data.memory, data.sigs,
    message => parentPort.postMessage(message), { slot: 2 });
  imports.host.memory = data.memory;
  const instance = await WebAssembly.instantiate(data.module, imports), e = instance.exports;
  let invoke, msg;
  const api = (name, ...args) => invoke(data.entries[name], ...args);
  parentPort.on('message', ({ id, action, args }) => {
    try {
      let value;
      if (action === 'init') {
        e.init_thread(args[0], ...data.geometry); e.set_api_log(0);
        e.set_hwnd_base(0x18001 + (args[0] - 1) * 0x800);
        invoke = caller(e, data.entries.PeekMessageA); msg = e.guest_alloc(28);
        value = api('GetCurrentThreadId');
      } else if (action === 'create') {
        if (args[1]) e.set_hwnd_base(args[1]);
        value = api('CreateWindowExA', 0, string(e, 'STATIC'), string(e, args[0]),
          0x80000000, 0, 0, 100, 100, 0, 0, data.geometry[0], 0);
        assert.equal(e.get_main_hwnd() >>> 0, value);
        api('SetFocus', 0); assert.equal(api('GetFocus'), 0);
      } else if (action === 'peek') {
        const found = api('PeekMessageA', msg, 0, args[0] || 0x100, args[1] || 0x209, 1);
        value = found ? Array.from({ length: 4 }, (_, i) => e.guest_read32(msg + 4 * i) >>> 0) : null;
      } else if (action === 'destroy') value = api('DestroyWindow', args[0]);
      else throw Error('unknown Worker command');
      parentPort.postMessage({ id, value });
    } catch (error) { parentPort.postMessage({ id, error: error.stack || String(error) }); }
  });
}
