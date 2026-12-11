'use strict';

// Whole canonical module, public loader-resolved calls and independently
// initialized guest threads sharing memory. Window creation publishes owners;
// observations never write owner metadata. No host threads or game media.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {bootRenderHarness} = require('./render-helper');
const {createHostImports} = require('../lib/host-imports');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const {BASE, REGIONS} = require('../lib/region-map.generated');
const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];

async function run({bytes: suppliedBytes} = {}) {
  const file = process.argv.find(a => a.endsWith('.wasm')) || process.env.WINE_TEST_WASM;
  const bytes = suppliedBytes || (file ? fs.readFileSync(file) : require('./compile-src').compileSrcWasm());
  const module = new WebAssembly.Module(bytes), cases = [];
  console.log('module SHA256=' + crypto.createHash('sha256').update(bytes).digest('hex'));
  let ticks = 100, clocks = 0, calls = 0, reenter = null;
  const clock = () => {clocks++; if (reenter) {const fn = reenter; reenter = null; fn();} return ticks;};
  const h = await bootRenderHarness({fonts: 'none', prebuiltModule: module,
    extraHostOverrides: {get_ticks: clock}});
  const {exports: main, memory, renderer} = h;
  const pe = makeFixture(); new Uint8Array(memory.buffer).set(pe, main.get_staging());
  assert(checkLoadPeEntry(main.load_pe(pe.length))); main.set_api_log(0);
  const ctx = {getMemory: () => memory.buffer, renderer, resourceJson: h.hostCtx.resourceJson, onExit: () => {}};
  const imports = createHostImports(ctx); imports.host.memory = memory; imports.host.get_ticks = clock;
  const instance = new WebAssembly.Instance(module, imports), worker = instance.exports;
  ctx.exports = worker; ctx.instance = instance; ctx.wasmMemory = memory;
  worker.init_thread(1, main.get_image_base(), main.get_code_start(), main.get_code_end(),
    main.get_thunk_base(), main.get_thunk_end(), main.get_num_thunks(), main.get_rsrc_rva());
  worker.set_hwnd_base(0x18001); worker.set_api_log(0);
  const alloc = n => {const p = main.guest_alloc(n) >>> 0; assert(p); return p;};
  const raw = (p, n) => new Uint8Array(memory.buffer, main.guest_to_wasm(p) >>> 0, n);
  const rd = p => main.guest_read32(p) >>> 0, wr = (p, v) => main.guest_write32(p, v >>> 0);
  const input = b => {const p = alloc(b.length); raw(p, b.length).set(b); return p;};
  const str = s => input(Buffer.from(s + '\0'));
  const actors = [main, worker].map((e, i) => ({e, tid: i + 1, stack: alloc(16384) + 12288, entries: {}}));
  function call(a, entry, ...args) {
    calls++;
    const {e, stack} = a;
    wr(stack, 0); args.forEach((v, i) => wr(stack + 4 + i * 4, v)); wr(stack + 4 + args.length * 4, 0xa5c3a5c3);
    const saved = {ebx: 0x12345678, esi: 0x23456789, edi: 0x3456789a, ebp: 0x456789ab};
    for (const [r, v] of Object.entries(saved)) e['set_' + r](v);
    e.set_esp(stack); e.set_eip(entry); e.clear_yield();
    for (let i = 0; i < 64 && e.get_eip() && !e.get_yield_reason(); i++) e.run(2048);
    assert.equal(e.get_eip(), 0, 'public x86 return'); assert.equal(e.get_yield_reason(), 0);
    assert.equal(e.get_esp(), stack + 4 + args.length * 4, 'stdcall cleanup');
    assert.equal(rd(stack + 4 + args.length * 4), 0xa5c3a5c3, 'caller guard');
    for (const [r, v] of Object.entries(saved)) assert.equal(e['get_' + r]() >>> 0, v, r);
    assert.equal(e.get_current_thread_id(), a.tid); assert.equal(e.get_sync_msg_depth(), 0);
    return e.get_eax() >>> 0;
  }
  const api = (a, name, ...args) => call(a, a.entries[name], ...args);
  for (const a of actors) {
    const user = call(a, rd(iat('GetModuleHandleA')), str('user32.dll'));
    const kernel = call(a, rd(iat('GetModuleHandleA')), str('kernel32.dll'));
    a.currentTid = call(a, rd(iat('GetProcAddress')), kernel, str('GetCurrentThreadId'));
    for (const name of ['CreateWindowExA', 'RegisterClassA', 'DestroyWindow', 'IsWindow',
      'GetWindowThreadProcessId', 'SetTimer', 'KillTimer', 'PeekMessageA', 'PostMessageA', 'DispatchMessageA']) {
      a.entries[name] = call(a, rd(iat('GetProcAddress')), user, str(name)); assert(a.entries[name], name);
    }
    a.msg = alloc(28); a.notices = alloc(1024); raw(a.notices, 1024).fill(0);
    a.callbackCount = alloc(4); wr(a.callbackCount, 0);
    a.callback = input([0xff, 0x05, ...u32(a.callbackCount), 0xc2, 16, 0]);
    // Count guest window notifications and accept WM_NCCREATE.
    const proc = input([0x8b, 0x44, 0x24, 8, 0x3d, 0, 1, 0, 0, 0x73, 8,
      0xb9, ...u32(a.notices), 0xff, 0x04, 0x81,
      0x81, 0x7c, 0x24, 8, 0x81, 0, 0, 0, 0xb8, 0, 0, 0, 0, 0x0f, 0x94, 0xc0, 0xc2, 16, 0]);
    a.klass = str('SetTimerGuestThread' + a.tid); const wc = alloc(40); raw(wc, 40).fill(0);
    wr(wc + 4, proc); wr(wc + 16, 0x400000); wr(wc + 36, a.klass);
    assert(api(a, 'RegisterClassA', wc));
  }
  const title = str('Timer ownership');
  const create = a => {
    const hwnd = api(a, 'CreateWindowExA', 0, a.klass, title, 0x90000000,
      0, 0, 40, 30, 0, 0, 0x400000, 0);
    assert(hwnd); assert.equal(api(a, 'IsWindow', hwnd), 1);
    assert.equal(api(a, 'GetWindowThreadProcessId', hwnd, 0), a.tid);
    assert.equal(main.get_window_thread(hwnd), a.tid); return hwnd;
  };
  const hex = (p, n) => Buffer.from(memory.buffer, p, n).toString('hex');
  const state = () => ({table: hex(BASE.TIMER_TABLE, 16 * 20), shared: hex(BASE.TIMER_SHARED, 80),
    queues: hex(BASE.THREAD_MSG_QUEUES, REGIONS.THREAD_MSG_QUEUES.size), clocks,
    windows: actors.map(a => [main.get_window_thread(a.root), main.wnd_lookup_generation(a.root),
      Buffer.from(raw(a.notices, 1024)).toString('hex'), rd(a.callbackCount)]),
    renderer: Object.entries(renderer.windows).map(([hwnd, w]) =>
      [hwnd, w.x, w.y, w.w, w.h, w.style, w.parentHwnd, w.title, w.visible, w.zOrder])});
  const row = (hwnd, id) => {
    const view = new DataView(memory.buffer);
    for (let i = 0; i < 16; i++) {
      const p = BASE.TIMER_TABLE + i * 20;
      if (view.getUint32(p, true) === hwnd && view.getUint32(p + 4, true) === id)
        return {values: Array.from({length: 5}, (_, j) => view.getUint32(p + j * 4, true)),
          owner: view.getUint32(BASE.TIMER_SHARED + 16 + i * 4, true)};
    }
    return null;
  };
  const peek = (a, remove = 1) => api(a, 'PeekMessageA', a.msg, 0, 0x113, 0x113, remove)
    ? [0, 4, 8, 12].map(o => rd(a.msg + o)) : null;
  const check = (name, fn) => {try {fn(); cases.push({name, pass: true}); console.log('PASS ' + name);}
    catch (error) {cases.push({name, pass: false, error: error.stack}); console.error('FAIL ' + name + '\n' + error.stack);}};
  for (const a of actors) {a.root = create(a); assert.equal(call(a, a.currentTid), a.tid);}
  assert.notEqual(actors[0].root, actors[1].root);
  assert.notEqual(main.get_post_queue_base(), worker.get_post_queue_base());
  console.log('PASS independent public creation/thread/query controls');
  try {
    for (const a of actors) check('same-thread ID0/explicit replacement and cancellation tid=' + a.tid, () => {
      for (const id of [0, 7]) {
        assert(api(a, 'SetTimer', a.root, id, 100, a.callback));
        ticks += 1; assert(api(a, 'SetTimer', a.root, id, 200, 0));
        assert.deepEqual(row(a.root, id), {values: [a.root, id, 200, ticks, 0], owner: a.tid});
        assert.equal(api(a, 'KillTimer', a.root, id), 1);
      }
    });
    for (const [caller, owner] of [[actors[0], actors[1]], [actors[1], actors[0]]]) {
      for (const id of [0, 7]) for (const replace of [false, true]) check(
        `foreign ${replace ? 'replace' : 'insert'} id=${id} caller=${caller.tid}`, () => {
          if (replace) assert(api(owner, 'SetTimer', owner.root, id, 100, owner.callback));
          const before = state();
          try {
            assert.equal(api(caller, 'SetTimer', owner.root, id, 55, caller.callback), 0);
            assert.deepEqual(state(), before, 'refusal has no timer/ID/owner/queue/clock/callback effects');
            assert.equal(api(caller, 'GetWindowThreadProcessId', owner.root, 0), owner.tid);
            assert.equal(api(caller, 'IsWindow', owner.root), 1);
          } finally {api(owner, 'KillTimer', owner.root, id);}
        });
    }
    check('NULL auto IDs and equal explicit IDs stay caller-owned', () => {
      const [a, b] = actors;
      const first = api(a, 'SetTimer', 0, 0, 100, 0), second = api(b, 'SetTimer', 0, 0, 100, 0);
      assert(first); assert(second); assert.notEqual(first, second);
      assert.equal(api(b, 'SetTimer', 0, first, 100, b.callback), first);
      assert.equal(api(a, 'KillTimer', 0, first), 1);
      assert.equal(api(b, 'KillTimer', 0, first), 1);
      assert.equal(api(b, 'KillTimer', 0, second), 1);
    });
    check('foreign refusal at capacity leaves ID0 and same-thread replacement working', () => {
      const [caller, owner] = actors;
      try {
        for (let id = 0; id < 16; id++) assert(api(owner, 'SetTimer', owner.root, id, 100, owner.callback));
        const before = state(); assert.equal(api(caller, 'SetTimer', owner.root, 0, 55, caller.callback), 0);
        assert.deepEqual(state(), before);
        assert(api(owner, 'SetTimer', owner.root, 0, 200, owner.callback));
        assert.equal(api(owner, 'SetTimer', owner.root, 99, 100, 0), 0);
        assert.equal(api(owner, 'KillTimer', owner.root, 1), 1);
        assert.equal(api(owner, 'SetTimer', 0, 0, 100, 0) !== 0, true);
      } finally {
        for (let id = 0; id < 16; id++) api(owner, 'KillTimer', owner.root, id);
        const view = new DataView(memory.buffer);
        for (let i = 0; i < 16; i++) {
          const p = BASE.TIMER_TABLE + 20 * i;
          if (!view.getUint32(p, true) && view.getUint32(p + 4, true))
            api(owner, 'KillTimer', 0, view.getUint32(p + 4, true));
        }
      }
    });
    for (const a of actors) check('invalid and publicly retired HWND caller=' + a.tid, () => {
      const dead = create(a); assert.equal(api(a, 'DestroyWindow', dead), 1);
      assert.equal(api(a, 'GetWindowThreadProcessId', dead, 0), 0);
      for (const hwnd of [dead, 0x90001, 0xffffffff]) {
        const before = state();
        try {assert.equal(api(a, 'SetTimer', hwnd, 0, 10, a.callback), 0); assert.deepEqual(state(), before);}
        finally {api(a, 'KillTimer', hwnd, 0);}
      }
    });
    check('foreign replacement preserves already generated WM_TIMER and callback', () => {
      const [caller, owner] = actors;
      assert(api(owner, 'SetTimer', owner.root, 9, 10, owner.callback)); ticks += 10;
      assert.deepEqual(peek(owner, 0), [owner.root, 0x113, 9, owner.callback]);
      const before = state();
      try {
        assert.equal(api(caller, 'SetTimer', owner.root, 9, 100, caller.callback), 0);
        assert.deepEqual(state(), before);
        assert.equal(api(owner, 'KillTimer', owner.root, 9), 1);
        assert.deepEqual(peek(owner), [owner.root, 0x113, 9, owner.callback]);
        api(owner, 'DispatchMessageA', owner.msg);
        assert.equal(rd(owner.callbackCount), 1); assert.equal(rd(caller.callbackCount), 0);
        assert.equal(peek(owner), null);
      } finally {api(owner, 'KillTimer', owner.root, 9);}
    });
    check('public timer admission during synchronous clock reentry', () => {
      const [caller, owner] = actors; let observed = 0;
      reenter = () => {
        const before = state();
        assert.equal(api(owner, 'SetTimer', caller.root, 13, 10, owner.callback), 0);
        assert.deepEqual(state(), before); observed++;
      };
      try {assert(api(caller, 'SetTimer', caller.root, 12, 100, 0)); assert.equal(observed, 1);}
      finally {reenter = null; api(caller, 'KillTimer', caller.root, 12); api(caller, 'KillTimer', caller.root, 13);}
    });
    check('host-visible window with unavailable local creator is distinct from a known foreign thread', () => {
      // Real separate process memory shares only the renderer registry. The
      // public creator query's fallback 1 is not an authoritative local owner.
      const otherMemory = new WebAssembly.Memory({initial: 8192, maximum: 8192, shared: true});
      const otherCtx = {getMemory: () => otherMemory.buffer, renderer,
        resourceJson: h.hostCtx.resourceJson, onExit: () => {}};
      const otherImports = createHostImports(otherCtx); otherImports.host.memory = otherMemory;
      otherImports.host.get_ticks = clock;
      const otherInstance = new WebAssembly.Instance(module, otherImports), e = otherInstance.exports;
      otherCtx.exports = e; otherCtx.instance = otherInstance; otherCtx.wasmMemory = otherMemory;
      new Uint8Array(otherMemory.buffer).set(pe, e.get_staging()); assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
      e.set_hwnd_base(0x28001);
      const put = s => {const p = e.guest_alloc(s.length + 1); const b = Buffer.from(s + '\0');
        new Uint8Array(otherMemory.buffer, e.guest_to_wasm(p), b.length).set(b); return p;};
      const stack = e.guest_alloc(4096) + 2048;
      const invoke = (entry, args) => {
        calls++; e.guest_write32(stack, 0); args.forEach((v, i) => e.guest_write32(stack + 4 + 4 * i, v));
        e.set_esp(stack); e.set_eip(entry); e.clear_yield();
        for (let i = 0; i < 64 && e.get_eip() && !e.get_yield_reason(); i++) e.run(2048);
        assert.equal(e.get_eip(), 0); assert.equal(e.get_yield_reason(), 0);
        assert.equal(e.get_esp(), stack + 4 + args.length * 4); return e.get_eax() >>> 0;
      };
      const user = invoke(e.guest_read32(iat('GetModuleHandleA')), [put('user32.dll')]);
      const resolve = name => invoke(e.guest_read32(iat('GetProcAddress')), [user, put(name)]);
      const query = resolve('GetWindowThreadProcessId'), set = resolve('SetTimer');
      const createLocal = resolve('CreateWindowExA'), destroyLocal = resolve('DestroyWindow'), killLocal = resolve('KillTimer');
      const own = invoke(createLocal, [0, put('STATIC'), put('Local process control'), 0x90000000,
        0, 0, 40, 30, 0, 0, 0x400000, 0]);
      assert(own); assert.equal(invoke(query, [own, 0]), 1);
      assert.equal(invoke(set, [own, 7, 100, 0]), 7);
      assert.equal(invoke(killLocal, [own, 7]), 1);
      const threadId = invoke(set, [0, 0, 100, 0]); assert(threadId);
      assert.equal(invoke(killLocal, [0, threadId]), 1);
      assert.equal(e.get_window_thread(actors[1].root), 0, 'creator genuinely unavailable in this process');
      assert.equal(invoke(query, [actors[1].root, 0]), 1, 'historical public query fallback');
      const localState = () => [BASE.TIMER_TABLE, BASE.TIMER_SHARED, BASE.THREAD_MSG_QUEUES].map((p, i) =>
        Buffer.from(otherMemory.buffer, p, [320, 80, REGIONS.THREAD_MSG_QUEUES.size][i]).toString('hex'));
      const before = state(), localBefore = localState();
      try {
        assert.equal(invoke(set, [actors[1].root, 7, 100, 0]), 0, 'no local window admission from fallback 1');
        assert.deepEqual(state(), before); assert.deepEqual(localState(), localBefore);
      } finally {assert.equal(invoke(destroyLocal, [own]), 1);}
    });
  } finally {
    for (const a of actors) assert.equal(api(a, 'DestroyWindow', a.root), 1);
    assert.equal(Object.keys(renderer.windows).length, 0, 'all owned windows retired');
  }
  const summary = {passed: cases.filter(c => c.pass).length, failed: cases.filter(c => !c.pass).length, calls, cases};
  console.log(JSON.stringify(summary)); assert.equal(summary.failed, 0, 'public SetTimer admission');
  return summary;
}
if (require.main === module) run().catch(error => {console.error(error.stack || error); process.exitCode = 1;});
module.exports = {run};
