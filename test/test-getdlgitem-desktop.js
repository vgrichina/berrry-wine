'use strict';

// Win98 GetDlgItem compatibility: full canonical module, public PE imports and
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
      const setClass = host.set_window_class;
      host.set_window_class = (...args) => {
        const value = setClass(...args);
        if(args[1] === -2) hooks.retire?.(args[0] >>> 0);
        return value;
      };
      for (const name of ['get_window_related', 'get_dialog_item']) {
        const original = host[name];
        if (original) host[name] = (...args) => {
          trace.push([name, ...args.map(v => v >>> 0)]);
          const value = original(...args);
          return process.env.DLGITEM_DESKTOP_NEGATIVE === '1' && name === 'get_dialog_item' ? 0 : value;
        };
      }
      const info = host.get_window_info;
      host.get_window_info = (h, p) => {
        trace.push([h >>> 0, p]);
        if (p === 3) hooks.callback?.(h >>> 0);
        const value = info(h, p);
        // Negative control disables only foreign control-ID transport.
        return value;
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
    try { for (let i = 0; i < 128 && e.get_eip() && !e.get_yield_reason(); i++) e.run(2048); }
    catch (error) { poisoned = true; throw error; }
    if (e.get_eip() || e.get_yield_reason()) { poisoned = true; throw Error('guest failed: EIP=' + e.get_eip() + ' yield=' + e.get_yield_reason()); }
    assert.equal(e.get_esp(), stack + 8 + args.length * 4, 'stdcall + guest continuation');
    assert.equal(rd(continued), old + 1, 'continuation once');
    for (const [r, v] of Object.entries(saved)) assert.equal(e['get_' + r]() >>> 0, v, r);
    assert.equal(e.get_sync_msg_depth(), 0);
    if (entry === entries.GetDlgItem) assert.deepEqual(read(stack, 4096), upper, 'query frame unchanged');
    assert(read(stackBase, 4096).every(b => b === 0xa5), 'lower stack guard');
    assert(read(stack + 8 + args.length * 4, 4096 - 8 - args.length * 4).every(b => b === 0xa5), 'upper guard');
    calls++; return e.get_eax() >>> 0;
  }
  const user = call(rd(iat('GetModuleHandleA')), str('user32.dll'));
  for (const name of ['RegisterClassA', 'RegisterClassW', 'UnregisterClassA', 'UnregisterClassW',
    'CreateWindowExA', 'CreateWindowExW', 'DestroyWindow', 'EnableWindow', 'SetWindowLongA',
    'GetWindowLongA', 'GetWindowLongW', 'SetWindowLongW', 'GetDlgItem', 'GetWindowThreadProcessId', 'GetDlgCtrlID', 'CreateDialogIndirectParamA', 'SetWindowPos']) {
    entries[name] = call(rd(iat('GetProcAddress')), user, str(name)); assert(entries[name], name);
  }
  const api = (name, ...args) => call(entries[name], ...args);
  const log = alloc(2048), counts = alloc(1024); put(log, Buffer.alloc(2048)); put(counts, Buffer.alloc(1024));
  // Every genuine guest callback queries its own ID and independent GWL_ID.
  const lastMessage = alloc(4); wr(lastMessage, 0);
  const proc = code([0x55, 0x89, 0xe5, 0x8b, 0x4d, 12, 0x89, 0x0d, ...u32(lastMessage), 0xff, 0x75, 8, 0xb8, ...u32(entries.GetDlgCtrlID), 0xff, 0xd0,
    0x8b, 0x4d, 12, 0x81, 0xe1, 255, 0, 0, 0, 0x89, 0x04, 0x8d, ...u32(log),
    0xff, 0x04, 0x8d, ...u32(counts), 0x6a, 0xf4, 0xff, 0x75, 8,
    0xb8, ...u32(entries.GetWindowLongA), 0xff, 0xd0,
    0x8b, 0x4d, 12, 0x81, 0xe1, 255, 0, 0, 0, 0x89, 0x04, 0x8d, ...u32(log + 1024),
    0x6a, 0, 0xff, 0x75, 8, 0xb8, ...u32(entries.GetWindowThreadProcessId), 0xff, 0xd0,
    0xb8, 1, 0, 0, 0, 0x5d, 0xc2, 16, 0]);
  const atoms = new Map();
  function register(wide) {
    const name = str(wide ? 'Unicode\u03a9\u4e2d3420' : 'DlgItemDesktop3420', wide), wc = alloc(40);
    put(wc, Buffer.alloc(40)); wr(wc + 4, proc); wr(wc + 16, 0x400000); wr(wc + 36, name);
    const atom = api('RegisterClass' + (wide ? 'W' : 'A'), wc); assert(atom);
    atoms.set(name, atom); classes.push([name, wide]); return name;
  }
  const klass = register(false), unicode = register(true), builtin = str('STATIC'), builtinW = str('STATIC', true), title = str('Control ID desktop');
  function create(cls = klass, style = 0x80000000, parent = 0, wide = false, id = 0) {
    const h = api('CreateWindowEx' + (wide ? 'W' : 'A'), 0, cls, wide ? str('hidden \u03a9', true) : title,
      style, 31, 47, 80, 60, parent, id, 0x400000, 0);
    assert(h); assert.equal(e.wnd_lookup_live(h), 1); live.add(h); return h;
  }
  const state = () => JSON.stringify({
    regions: ['WND_RECORDS', 'WND_LOOKUP_RETIRED', 'WND_LOOKUP_GENERATIONS', 'WINDOW_UNICODE_TABLE', 'CONTROL_TABLE', 'OWNER_TABLE'].map(n =>
      hash(Buffer.from(memory.buffer, BASE[n], REGIONS[n].size))),
    callbacks: hash(read(log, 2048)), counts: hash(read(counts, 1024)),
    windows: Object.values(renderer.windows).map(w => [w.hwnd, w.style, w.enabled, w.visible, w.zOrder]),
    focus: e.get_focus_hwnd(), capture: e.get_capture_hwnd(), main: e.get_main_hwnd(), quit: e.get_quit_flag(),
    input: renderer.inputQueue, foreground: renderer._foregroundWindow?.hwnd || 0,
  });
  function query(label, parent, id, expected) {
    const before = state(); trace.length = 0;
    const result=api('GetDlgItem', parent, id);
    check(label, result, expected >>> 0);
    console.log('OBS '+JSON.stringify({label,parent,id:id>>>0,result,expected:expected>>>0,trace}));
    assert.equal(state(), before, 'GetDlgItem has no metadata or callback mutation');
    if (!parent || e.wnd_lookup_live(parent) || e.wnd_lookup_retired(parent))
      assert.deepEqual(trace, [], 'local/NULL/retired parent never uses host fallback');
  }
  function destroy(h) { assert.equal(api('DestroyWindow', h), 1); live.delete(h); }
  function dialog() {
    const template=Buffer.alloc(78);
    template.writeUInt32LE(0x80000000,0); template.writeUInt16LE(2,8);
    template.writeUInt16LE(100,14); template.writeUInt16LE(60,16);
    for(const [at,id] of [[24,100],[52,101]]) {
      template.writeUInt32LE(0x40000000,at);
      template.writeUInt16LE(40,at+12); template.writeUInt16LE(12,at+14);
      template.writeUInt16LE(id,at+16); template.writeUInt16LE(0xffff,at+18);
      template.writeUInt16LE(0x82,at+20);
    }
    const p=api('CreateDialogIndirectParamA',0x400000,input(template),0,code([0x31,0xc0,0xc2,16,0]),0);
    assert(p); live.add(p);
    const h=api('GetDlgItem',p,100);
    assert(h); assert(!renderer.windows[h],'native resource has no surface');
    return {p,h,id:100};
  }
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
    for(let i=0;i<256;i++)assert(!e.wnd_lookup_slot(i) || !e.wnd_lookup_live(e.wnd_lookup_slot(i)), 'own USER rows closed');
  }
  return { ...f, renderer, e, api, create, destroy, query, cleanup, klass, unicode, atoms, builtin, builtinW, live, hooks, nestedCall, lastMessage,
    log, counts, rd, trace, state, dialog, calls: () => calls };
}

function query(observer, owner, label, parent, id, expected) {
  const before = owner.state();
  observer.query(label, parent, id, expected);
  assert.equal(owner.state(), before, 'foreign query leaves owner state unchanged');
}
async function proof(module, socket) {
  let d, peer, a, b;
  try {
    if (socket) { d = new ProcessDesktop({endpoint: null}); peer = new ProcessDesktop({endpoint: d.endpoint}); }
    a = await actor(module, d); b = await actor(module, peer, socket ? null : a.renderer);
    if (!socket) { a.e.set_hwnd_base(0x30001); b.e.set_hwnd_base(0x40001); }
    const publish = () => peer?.publish();
    const parents = [b.create(), b.create()];
    const rows = [];
    for (const wide of [false, true]) for (const kind of ['custom', 'native hidden', 'native visible', 'zero proc']) {
      for (const id of [0, 1, 0xffff, 0x1234abcd, 0x80000001, 0xffffffff]) {
        // Separate parents keep literal expectations independent of duplicates.
        const p = b.create();
        const cls = kind === 'custom' ? (wide ? b.unicode : b.klass) : (wide ? b.builtinW : b.builtin);
        const h = b.create(cls, kind === 'native visible' ? 0x50000000 : 0x40000000, p, wide, id);
        if (kind === 'zero proc') b.api('SetWindowLongA', h, -4, 0);
        assert.equal(a.e.wnd_lookup_live(p), 0);
        check('owner GetDlgItem literal', b.api('GetDlgItem', p, id), h);
        check('owner GetDlgCtrlID literal', b.api('GetDlgCtrlID', h), id);
        publish();
        if (socket) {
          const authority = d.snapshot().rows.find(r => r.hwnd === h);
          assert.equal(authority.parent, p); assert.equal(authority.controlId, id);
          assert.equal(a.host.get_window_info(h, 11) >>> 0, id, 'published full ID query');
          // Trace the maintained child relation independently of GetDlgItem.
          assert.equal(a.host.get_window_related(p, 5) >>> 0, h);
          console.log('AUTHORITY '+JSON.stringify({parent:p,hwnd:h,id,child:a.host.get_window_related(p,5)>>>0,controlId:a.host.get_window_info(h,11)>>>0}));
        }
        query(a, b, `FOREIGN ${kind} W=${wide} ID=${id}`, p, id, h);
        rows.push({p,h,id});
        const changed = (id ^ 0x76543210) >>> 0;
        for (const suffix of ['A','W']) {
          const next = suffix === 'A' ? changed : id;
          b.api('SetWindowLong'+suffix, h, -12, next); publish();
          check('owner changed GetDlgCtrlID', b.api('GetDlgCtrlID', h), next);
          query(a, b, 'FOREIGN changed '+suffix, p, next, h);
          query(a, b, 'old ID absent '+suffix, p, suffix === 'A' ? id : changed, 0);
        }
      }
    }
    const first = b.create(b.klass, 0x40000000, parents[0], false, 777);
    const second = b.create(b.builtin, 0x40000000, parents[0], false, 777);
    const other = b.create(b.klass, 0x40000000, parents[1], false, 777);
    const grand = b.create(b.builtin, 0x40000000, first, false, 778);
    const owned = b.create(b.klass, 0x80000000, parents[0]);
    b.api('SetWindowLongA', owned, -12, 779); publish();
    check('owner duplicate first slot', b.api('GetDlgItem', parents[0], 777), first);
    query(a,b,'FOREIGN duplicate first slot',parents[0],777,first);
    assert(b.api('SetWindowPos',second,0,0,0,0,0,0x13)); publish();
    assert.equal(a.host.get_window_related(parents[0],5)>>>0,second,'z-order differs from ID slot order');
    query(a,b,'FOREIGN duplicate ignores child z-order',parents[0],777,first);
    check('owner duplicate ignores child z-order',b.api('GetDlgItem',parents[0],777),first);
    query(a,b,'FOREIGN other parent',parents[1],777,other);
    query(a,b,'grandchild excluded',parents[0],778,0);
    query(a,b,'FOREIGN direct grandchild',first,778,grand);
    query(a,b,'owner is not parent',parents[0],779,0);
    query(a,b,'local unchanged duplicate',a.create(),777,0);
    b.destroy(first); publish();
    query(a,b,'FOREIGN duplicate successor',parents[0],777,second);
    query(a,b,'destroyed grandchild parent',first,778,0);
    for (const {p,h,id} of rows.slice(0,4)) {
      const childGeneration=b.e.wnd_lookup_generation(h), parentGeneration=b.e.wnd_lookup_generation(p);
      b.destroy(h); publish(); query(a,b,'destroyed child',p,id,0);
      b.e.set_hwnd_base(h);
      const reused = b.create(b.builtin,0x40000000,p,false,id);
      assert.equal(reused,h,'numeric child reuse'); publish();
      assert.notEqual(b.e.wnd_lookup_generation(h),childGeneration,'child new generation');
      query(a,b,'FOREIGN reused child',p,id,reused);
      b.destroy(p); b.live.delete(h); publish();
      query(a,b,'destroyed parent',p,id,0);
      b.e.set_hwnd_base(p);
      const reusedParent=b.create(); assert.equal(reusedParent,p); publish();
      assert.notEqual(b.e.wnd_lookup_generation(p),parentGeneration,'parent new generation');
      query(a,b,'reused empty parent',p,id,0);
    }
    b.e.set_hwnd_base(Math.max(...b.live)+16);
    // The WNDPROC calls GetWindowThreadProcessId during genuine destruction;
    // its read-only host callback observes foreign GetDlgItem while still live.
    for (const wide of [false,true]) {
      const p=b.create(), id=0x8123abcd;
      const h=b.create(wide?b.unicode:b.klass,0x40000000,p,wide,id); publish();
      const seen=[];
      b.hooks.callback = hwnd => {
        const msg=b.rd(b.lastMessage);
        if (hwnd===h && [2,0x82].includes(msg)) {
          publish(); seen.push(msg);
          query(a,b,'FOREIGN live destroy '+msg,p,id,h);
        }
      };
      b.destroy(h); b.hooks.callback=null; publish();
      assert.deepEqual(seen,[2,0x82]); query(a,b,'after NCDESTROY',p,id,0);
    }
    {
      const p=b.create(),id=0x66334422,h=b.create(b.klass,0x40000000,p,false,id);
      publish(); const seen=[],retired=[];
      b.hooks.callback = hwnd => {
        const msg=b.rd(b.lastMessage);
        if(hwnd===p && [2,0x82].includes(msg)) {
          publish(); seen.push(msg);
          assert.equal(b.e.wnd_lookup_live(p),1,'parent procedure remains live');
          assert.equal(b.e.wnd_lookup_live(h),0,'existing recursive destruction has already removed child');
          query(a,b,'parent live destruction '+msg,p,id,0);
        }
      };
      b.hooks.retire = hwnd => {
        if(hwnd===p || hwnd===h) {
          assert.equal(b.e.wnd_lookup_live(hwnd),0,'genuine retirement before host surface removal');
          publish(); retired.push(hwnd);
          query(a,b,'retired row with retained renderer',p,id,0);
        }
      };
      b.destroy(p); b.live.delete(h); b.hooks.callback=null;b.hooks.retire=null;publish();
      assert.deepEqual(seen,[2,0x82]); assert(retired.includes(h)&&retired.includes(p));
    }
    // Dialog-template native USER controls naturally have no renderer surfaces.
    const native=b.dialog(); publish();
    query(a,b,'FOREIGN native without renderer surface',native.p,native.id,native.h);
    query(a,b,'NULL parent',0,0,0); query(a,b,'unknown parent',0xdeadbeef,0,0);
    const reverseParent=a.create(), reverse=a.create(a.builtin,0x40000000,reverseParent,false,0x76543210);
    d?.publish(); query(b,a,'FOREIGN reverse direction',reverseParent,0x76543210,reverse);
    if(socket) peer.retire(); else b.hostCtx.windowLookupLifetime={exited:true};
    query(a,b,'retired owner',parents[0],777,0);
    if(!socket)b.hostCtx.windowLookupLifetime={exited:false};
    console.log(JSON.stringify({socket,clients:2,calls:[a.calls(),b.calls()],passed,failed}));
  } finally {
    try { await peer?.close(); b?.cleanup(); a?.cleanup(); } finally { await d?.close(); }
    if(a)assert.equal(Object.keys(a.renderer.windows).length,0);
    if(d?.directory)assert(!fs.existsSync(d.directory));
  }
}
if(require.main===module)(async()=>{
  const bytes=process.env.WINE_TEST_WASM?fs.readFileSync(process.env.WINE_TEST_WASM):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+hash(bytes));const module=new WebAssembly.Module(bytes);
  await proof(module,true); if(!process.argv.includes('--socket-only'))await proof(module,false);
  console.log(JSON.stringify({passed,failed}));assert.equal(failed,0,'public GetDlgItem foreign desktop');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
