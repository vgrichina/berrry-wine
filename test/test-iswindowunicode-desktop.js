'use strict';

// Win98 guest API compatibility: full canonical module, public PE imports and
// two independent Worker/socket desktop clients. No input.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { ProcessDesktop } = require('../lib/process-desktop');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const { BASE, REGIONS } = require('../lib/region-map.generated');
const u32 = n => [n, n >>> 8, n >>> 16, n >>> 24].map(v => v & 255);
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
let passed = 0, failed = 0;
function check(label, actual, expected) {
  if (actual === expected) passed++;
  else { failed++; console.error(`FAIL ${label}: ${actual} expected ${expected}`); }
}
async function actor(module, desktop, sharedRenderer) {
  const hooks = {};
  const trace = [];
  const f = await bootRenderHarness({ fonts: 'none', prebuiltModule: module,
    beforeInstantiate(ctx, host) {
      if (sharedRenderer) ctx.renderer = sharedRenderer;
      desktop?.attach(ctx, host);
      const info = host.get_window_info;
      host.get_window_info = (h, p) => {
        trace.push([h >>> 0, p]);
        if (p === 3) hooks.callback?.(h >>> 0);
        const value = info(h, p);
        // Negative control disables only foreign Unicode transport.
        return process.env.ISWINDOWUNICODE_NEGATIVE === '1' && p === 9 ? 0 : value;
      };
    } });
  const { exports: e, memory, hostCtx, host } = f;
  const renderer = hostCtx.renderer;
  hostCtx.instance = f.instance; hostCtx.wasmMemory = memory;
  if (desktop) { e.set_hwnd_base(desktop.hwndBase); e.set_process_id(desktop.processId); }
  const pe = makeFixture(); new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const allocations = [], images = [], entries = {}, live = new Set(), classes = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const wr = (p, v) => e.guest_write32(p, v >>> 0), rd = p => e.guest_read32(p) >>> 0;
  const input = b => { const p = alloc(b.length); put(p, b); return p; };
  const str = (s, wide = false) => input(Buffer.from(s + '\0', wide ? 'utf16le' : 'latin1'));
  const code = b => { const p = input(b); images.push([p, Buffer.from(b)]); return p; };
  const continued = alloc(4); wr(continued, 0);
  const continuation = code([0xff, 0x05, ...u32(continued), 0xc3]);
  let stackBase = alloc(16384), stack = stackBase + 12288;
  const nestedStack = alloc(16384);
  let calls = 0, poisoned = false;
  function call(entry, ...args) {
    put(stackBase, Buffer.alloc(16384, 0xa5)); wr(stack, continuation);
    args.forEach((v, i) => wr(stack + 4 + i * 4, v)); wr(stack + 4 + args.length * 4, 0);
    const upper = read(stack, 4096), old = rd(continued);
    const saved = { ebx: 0x12345678, ebp: 0x23456789, esi: 0x3456789a, edi: 0x456789ab };
    for (const [r, v] of Object.entries(saved)) e['set_' + r](v);
    e.set_esp(stack); e.set_eip(entry); e.clear_yield();
    for (let i = 0; i < 128 && e.get_eip() && !e.get_yield_reason(); i++) e.run(2048);
    if (e.get_eip() || e.get_yield_reason()) { poisoned = true; throw Error('guest failed: EIP=' + e.get_eip() + ' yield=' + e.get_yield_reason()); }
    assert.equal(e.get_esp(), stack + 8 + args.length * 4, 'stdcall + guest continuation');
    assert.equal(rd(continued), old + 1, 'continuation once');
    for (const [r, v] of Object.entries(saved)) assert.equal(e['get_' + r]() >>> 0, v, r);
    assert.equal(e.get_sync_msg_depth(), 0);
    if (entry === entries.IsWindowUnicode) assert.deepEqual(read(stack, 4096), upper, 'query frame unchanged');
    assert(read(stackBase, 4096).every(b => b === 0xa5), 'lower stack guard');
    assert(read(stack + 8 + args.length * 4, 4096 - 8 - args.length * 4).every(b => b === 0xa5), 'upper guard');
    calls++; return e.get_eax() >>> 0;
  }
  const user = call(rd(iat('GetModuleHandleA')), str('user32.dll'));
  for (const name of ['RegisterClassA', 'RegisterClassW', 'UnregisterClassA', 'UnregisterClassW',
    'CreateWindowExA', 'CreateWindowExW', 'DestroyWindow', 'EnableWindow', 'SetWindowLongA',
    'GetWindowLongA', 'GetWindowThreadProcessId', 'IsWindowUnicode']) {
    entries[name] = call(rd(iat('GetProcAddress')), user, str(name)); assert(entries[name], name);
  }
  const api = (name, ...args) => call(entries[name], ...args);
  const log = alloc(2048), counts = alloc(1024); put(log, Buffer.alloc(2048)); put(counts, Buffer.alloc(1024));
  // Every genuine guest callback queries its own encoding and own style.
  const lastMessage = alloc(4); wr(lastMessage, 0);
  const proc = code([0x55, 0x89, 0xe5, 0x8b, 0x4d, 12, 0x89, 0x0d, ...u32(lastMessage), 0xff, 0x75, 8, 0xb8, ...u32(entries.IsWindowUnicode), 0xff, 0xd0,
    0x8b, 0x4d, 12, 0x81, 0xe1, 255, 0, 0, 0, 0x89, 0x04, 0x8d, ...u32(log),
    0xff, 0x04, 0x8d, ...u32(counts), 0x6a, 0xf0, 0xff, 0x75, 8,
    0xb8, ...u32(entries.GetWindowLongA), 0xff, 0xd0,
    0x8b, 0x4d, 12, 0x81, 0xe1, 255, 0, 0, 0, 0x89, 0x04, 0x8d, ...u32(log + 1024),
    0x6a, 0, 0xff, 0x75, 8, 0xb8, ...u32(entries.GetWindowThreadProcessId), 0xff, 0xd0,
    0xb8, 1, 0, 0, 0, 0x5d, 0xc2, 16, 0]);
  const atoms = new Map();
  function register(wide) {
    const name = str(wide ? 'Unicode\u03a9\u4e2d3404' : 'UnicodeDesktop3404', wide), wc = alloc(40);
    put(wc, Buffer.alloc(40)); wr(wc + 4, proc); wr(wc + 16, 0x400000); wr(wc + 36, name);
    const atom = api('RegisterClass' + (wide ? 'W' : 'A'), wc); assert(atom);
    atoms.set(name, atom); classes.push([name, wide]); return name;
  }
  const klass = register(false), unicode = register(true), builtin = str('STATIC'), builtinW = str('STATIC', true), title = str('Unicode desktop');
  function create(cls = klass, style = 0x80000000, parent = 0, wide = false) {
    const h = api('CreateWindowEx' + (wide ? 'W' : 'A'), 0, cls, wide ? str('hidden \u03a9', true) : title,
      style, 31, 47, 80, 60, parent, 0, 0x400000, 0);
    assert(h); assert.equal(e.wnd_lookup_live(h), 1); live.add(h); return h;
  }
  const state = () => JSON.stringify({
    regions: ['WND_RECORDS', 'WND_LOOKUP_RETIRED', 'WND_LOOKUP_GENERATIONS', 'WINDOW_UNICODE_TABLE'].map(n =>
      hash(Buffer.from(memory.buffer, BASE[n], REGIONS[n].size))),
    callbacks: hash(read(log, 2048)), counts: hash(read(counts, 1024)),
    windows: Object.values(renderer.windows).map(w => [w.hwnd, w.style, w.enabled, w.visible, w.zOrder]),
    focus: e.get_focus_hwnd(), capture: e.get_capture_hwnd(), main: e.get_main_hwnd(), quit: e.get_quit_flag(),
    input: renderer.inputQueue, foreground: renderer._foregroundWindow?.hwnd || 0,
  });
  function query(label, h, expected) {
    const before = state(); trace.length = 0;
    check(label, api('IsWindowUnicode', h), expected);
    assert.equal(state(), before, 'encoding query has no mutation');
    if (e.wnd_lookup_live(h) || e.wnd_lookup_retired(h) || !h)
      assert.deepEqual(trace, [], 'local/retired/NULL never consult foreign authority');
  }
  function destroy(h) { assert.equal(api('DestroyWindow', h), 1); live.delete(h); }
  function nestedCall(fn) {
    const saved = {};
    for (const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip']) saved[r] = e['get_' + r]();
    const old = [stackBase, stack], count = rd(continued);
    stackBase = nestedStack; stack = nestedStack + 12288;
    try { return fn(); } finally {
      wr(continued, count); [stackBase, stack] = old;
      for (const [r, v] of Object.entries(saved)) e['set_' + r](v);
    }
  }
  function cleanup() {
    if (poisoned) { hostCtx.windowLookupLifetime = { exited: true }; hostCtx.stopAudio?.(); return; }
    for (const h of [...live].reverse()) if (e.wnd_lookup_live(h)) destroy(h);
    for (const [p, wide] of classes) assert(api('UnregisterClass' + (wide ? 'W' : 'A'), p, 0x400000));
    for (const [p, b] of images) assert.deepEqual(read(p, b.length), b, 'code canaries');
    for (const p of allocations.reverse()) e.guest_free(p);
    hostCtx.windowLookupLifetime = { exited: true }; hostCtx.stopAudio?.();
    assert.equal(Object.keys(renderer.windows).length, 0);
  }
  return { ...f, renderer, e, api, create, destroy, query, cleanup, klass, unicode, atoms, builtin, builtinW, live, hooks, nestedCall, lastMessage,
    log, counts, rd, trace, calls: () => calls };
}
async function desktopProof(module) {
  let d, peer, a, b;
  try {
    d = new ProcessDesktop({ endpoint: null }); peer = new ProcessDesktop({ endpoint: d.endpoint });
    assert.notEqual(d.processId, peer.processId); assert.notEqual(d.hwndBase, peer.hwndBase);
    a = await actor(module, d); b = await actor(module, peer);
    const targets = [];
    for (const wide of [false, true]) {
      const parent = b.create(wide ? b.unicode : b.klass, 0x80000000, 0, wide);
      for (const [label, cls, style, par] of [
        ['registered hidden', wide ? b.unicode : b.klass, 0x80000000, 0],
        ['registered visible', wide ? b.unicode : b.klass, 0x90000000, 0],
        ['native hidden', wide ? b.builtinW : b.builtin, 0x80000000, 0],
        ['native child', wide ? b.builtinW : b.builtin, 0x40000000, parent],
        ['zero proc', wide ? b.builtinW : b.builtin, 0x80000000, 0],
      ]) {
        const h = b.create(cls, style, par, wide);
        if (label === 'zero proc') b.api('SetWindowLongA', h, -4, 0);
        targets.push({label, h, expected: +wide});
      }
    }
    // Same registered class/procedure can produce genuine differing window
    // encodings. Neither class-name width nor procedure identity is an oracle.
    targets.push({label: 'ANSI registered atom created W', h: b.create(b.atoms.get(b.klass), 0x80000000, 0, true), expected: 1});
    targets.push({label: 'W registered atom created A', h: b.create(b.atoms.get(b.unicode)), expected: 0});
    peer.publish();
    for (const t of targets) {
      assert.equal(a.e.wnd_lookup_live(t.h), 0, 'foreign query has no local row');
      b.query('owner ' + t.label, t.h, t.expected);
      a.query('FOREIGN ' + t.label, t.h, t.expected);
    }
    for (const wide of [false, true]) {
      const h = a.create(wide ? a.unicode : a.klass, 0x80000000, 0, wide); d.publish();
      a.query('reverse owner', h, +wide); b.query('FOREIGN reverse', h, +wide);
      const target = b.create(wide ? b.unicode : b.klass, 0x80000000, 0, wide);
      const generation = b.e.wnd_lookup_generation(target);
      let observed = 0, retiredGap = 0;
      b.hooks.callback = hwnd => {
        const msg = b.rd(b.lastMessage);
        if (hwnd !== target || ![2, 0x82].includes(msg)) return;
        observed++; peer.publish(); assert(d.lookup(target));
        a.query('FOREIGN live WM_' + msg, target, +wide);
      };
      const windows = b.renderer.windows;
      b.renderer.windows = new Proxy(windows, {deleteProperty(object, key) {
        if (Number(key) === target && !retiredGap) {
          retiredGap++; assert.equal(b.e.wnd_lookup_retired(target), 1); assert(object[key]);
          b.nestedCall(() => b.query('local retired still projected', target, 0));
          peer.publish(); a.query('FOREIGN retired before surface removal', target, 0);
        }
        return Reflect.deleteProperty(object, key);
      }});
      try { b.destroy(target); } finally { b.renderer.windows = windows; delete b.hooks.callback; }
      assert.equal(observed, 2); assert.equal(retiredGap, 1);
      for (const msg of [2, 0x82]) {
        assert(b.rd(b.counts + msg * 4)); check('own live callback ' + msg, b.rd(b.log + msg * 4), +wide);
      }
      peer.publish(); b.query('local retired', target, 0); a.query('FOREIGN retired', target, 0);
      b.e.set_hwnd_base(target);
      const reused = b.create(wide ? b.klass : b.unicode, 0x80000000, 0, !wide);
      assert.equal(reused, target); assert.notEqual(b.e.wnd_lookup_generation(target), generation);
      peer.publish(); b.query('owner reused opposite encoding', reused, +!wide);
      a.query('FOREIGN reused opposite encoding', reused, +!wide);
      b.destroy(reused); peer.publish();
    }
    for (const g of [a, b]) for (const h of [0, 1, 0x10000, 0x7bad1234, 0xffffffff]) g.query('unknown/desktop policy', h, 0);
    const fake = 0x6fff0001;
    a.renderer.createWindow(fake, 0x90000000, 1, 2, 20, 20, 'surface only', 0, a.instance, a.memory);
    a.query('renderer-only', fake, 0); delete a.renderer.windows[fake];
    peer.retire();
    for (const t of targets) a.query('FOREIGN process retired', t.h, 0);
    console.log(JSON.stringify({desktop: true, clients: 2, workerSocket: true, calls: [a.calls(), b.calls()], passed, failed}));
  } finally {
    try { await peer?.close(); b?.cleanup(); a?.cleanup(); } finally { await d?.close(); }
    if (d?.directory) assert(!fs.existsSync(d.directory));
  }
}
async function sharedRendererProof(module) {
  let a, b;
  try {
    a = await actor(module); b = await actor(module, null, a.renderer);
    a.e.set_hwnd_base(0x30001); b.e.set_hwnd_base(0x40001);
    for (const wide of [false, true]) {
      const parent = b.create(wide ? b.unicode : b.klass, 0x80000000, 0, wide);
      const h = b.create(wide ? b.builtinW : b.builtin, 0x40000000, parent, wide);
      b.query('shared owner native', h, +wide); a.query('shared FOREIGN native', h, +wide);
      const surface = a.renderer.windows[h]; delete a.renderer.windows[h];
      try { a.query('shared foreign USER without surface', h, +wide); }
      finally { if (surface) a.renderer.windows[h] = surface; }
      b.hostCtx.windowLookupLifetime = {exited: true};
      a.query('shared retired process with retained row', h, 0);
      b.hostCtx.windowLookupLifetime = {exited: false};
      b.destroy(h); a.query('shared retired HWND', h, 0);
    }
  } finally { b?.cleanup(); a?.cleanup(); }
}
if (require.main === module) (async () => {
  const bytes = process.env.WINE_TEST_WASM ? fs.readFileSync(process.env.WINE_TEST_WASM) : require('./compile-src').compileSrcWasm();
  console.log('module SHA256=' + hash(bytes)); const module = new WebAssembly.Module(bytes);
  await desktopProof(module); await sharedRendererProof(module);
  console.log(JSON.stringify({passed, failed})); assert.equal(failed, 0, 'public IsWindowUnicode foreign desktop');
})().catch(error => {console.error(error.stack || error); process.exitCode = 1;});
