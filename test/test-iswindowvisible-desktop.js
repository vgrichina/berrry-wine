'use strict';

// Win98 guest IsWindowVisible compatibility: full canonical module, public PE imports and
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
        // Negative control disables only foreign parent/owner transport.
        return process.env.ISWINDOWVISIBLE_DESKTOP_NEGATIVE === '1' && p === 1 ? 0 : value;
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
    if (entry === entries.IsWindowVisible) assert.deepEqual(read(stack, 4096), upper, 'query frame unchanged');
    assert(read(stackBase, 4096).every(b => b === 0xa5), 'lower stack guard');
    assert(read(stack + 8 + args.length * 4, 4096 - 8 - args.length * 4).every(b => b === 0xa5), 'upper guard');
    calls++; return e.get_eax() >>> 0;
  }
  const user = call(rd(iat('GetModuleHandleA')), str('user32.dll'));
  for (const name of ['RegisterClassA', 'RegisterClassW', 'UnregisterClassA', 'UnregisterClassW',
    'CreateWindowExA', 'CreateWindowExW', 'DestroyWindow', 'EnableWindow', 'SetWindowLongA',
    'GetParent', 'GetWindow', 'GetWindowLongA', 'GetWindowLongW', 'GetWindowThreadProcessId',
    'ShowWindow', 'IsWindowVisible', 'IsIconic', 'IsZoomed', 'CreateMenu', 'DestroyMenu']) {
    entries[name] = call(rd(iat('GetProcAddress')), user, str(name)); assert(entries[name], name);
  }
  const api = (name, ...args) => call(entries[name], ...args);
  const log = alloc(2048), counts = alloc(1024); put(log, Buffer.alloc(2048)); put(counts, Buffer.alloc(1024));
  // A real guest WNDPROC queries IsWindowVisible during every message. The independent
  // thread/process query supplies a synchronous observation seam after that query.
  const lastMessage = alloc(4); wr(lastMessage, 0);
  const proc = code([0x55,0x89,0xe5,0x8b,0x4d,12,0x89,0x0d,...u32(lastMessage),
    0xff,0x75,8,0xb8,...u32(entries.IsWindowVisible),0xff,0xd0,
    0x8b,0x4d,12,0x81,0xe1,255,0,0,0,0x89,0x04,0x8d,...u32(log),
    0xff,0x04,0x8d,...u32(counts),0x6a,0,0xff,0x75,8,
    0xb8,...u32(entries.GetWindowThreadProcessId),0xff,0xd0,
    0xb8,1,0,0,0,0x5d,0xc2,16,0]);
  const atoms = new Map();
  function register(wide) {
    const name = str(wide ? 'Unicode\u03a9\u4e2d3448' : 'VisibilityDesktop3448', wide), wc = alloc(40);
    put(wc, Buffer.alloc(40)); wr(wc + 4, proc); wr(wc + 16, 0x400000); wr(wc + 36, name);
    const atom = api('RegisterClass' + (wide ? 'W' : 'A'), wc); assert(atom);
    atoms.set(name, atom); classes.push([name, wide]); return name;
  }
  const klass = register(false), unicode = register(true), builtin = str('STATIC'), builtinW = str('STATIC', true), title = str('Window parent desktop');
  function create(cls = klass, style = 0x80000000, parent = 0, wide = false, id = 0) {
    const h = api('CreateWindowEx' + (wide ? 'W' : 'A'), 0, cls, wide ? str('hidden \u03a9', true) : title,
      style, 31, 47, 80, 60, parent, id, 0x400000, 0);
    assert(h); assert.equal(e.wnd_lookup_live(h), 1); live.add(h); return h;
  }
  const state = () => JSON.stringify({
    regions: ['WND_RECORDS', 'WND_LOOKUP_RETIRED', 'WND_LOOKUP_GENERATIONS', 'WINDOW_UNICODE_TABLE', 'CONTROL_TABLE', 'OWNER_TABLE', 'TIMER_TABLE', 'THREAD_MSG_QUEUES', 'LOCAL_POST_QUEUES', 'WINDOW_EXTRA_TABLE', 'PAINT_FLAGS', 'NC_FLAGS', 'UPDATE_RECT', 'UPDATE_FLAGS', 'PAINT_WORK_COUNTS'].map(n =>
      hash(Buffer.from(memory.buffer, BASE[n], REGIONS[n].size))),
    callbacks: hash(read(log, 2048)), counts: hash(read(counts, 1024)),
    windows: Object.values(renderer.windows).map(w => [w.hwnd, w.style, w.enabled, w.visible, w.zOrder]),
    focus: e.get_focus_hwnd(), capture: e.get_capture_hwnd(), main: e.get_main_hwnd(), quit: e.get_quit_flag(), lastError: e.test_get_last_error(),
    input: renderer.inputQueue, foreground: renderer._foregroundWindow?.hwnd || 0,
  });
  function query(label, h, expected) {
    const before = state(); trace.length = 0;
    check(label, api('IsWindowVisible', h), expected);
    assert.equal(state(), before, 'visibility query has no mutation');
    if (e.wnd_lookup_live(h) || e.wnd_lookup_retired(h) || !h)
      assert.deepEqual(trace, [], 'local/retired/NULL never consult foreign authority');
    else if (trace.length)
      assert.deepEqual(trace, [[h >>> 0, 1]], 'foreign query uses only visibility authority');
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
    assert([...live].every(h => !e.wnd_lookup_live(h)), 'all owned windows retired');
  }
  return { ...f, renderer, e, api, create, destroy, query, cleanup, klass, unicode, atoms, builtin, builtinW, live, hooks, nestedCall, lastMessage,
    log, counts, rd, trace, state, calls: () => calls };
}

const V = 0x10000000, C = 0x40000000, P = 0x80000000;
function foreignQuery(observer, owner, label, hwnd, expected) {
  const before = owner.state();
  observer.query(label, hwnd, expected);
  assert.equal(owner.state(), before, 'foreign query leaves owner metadata and callbacks unchanged');
}
function oracle(a, h, expected) {
  a.query('OWNER independent public', h, expected);
  // Walk literal public WS_VISIBLE and actual parent links, never renderer state.
  let cur = h, result = 1, depth = 0;
  while (cur && depth++ < 256) {
    if (!(a.api('GetWindowLongA', cur, -16) & V)) { result = 0; break; }
    cur = a.e.wnd_get_parent(cur) >>> 0;
  }
  check('independent literal WS_VISIBLE parent-chain', result, expected);
}
async function matrix(module, socket) {
  let d, peer, a, b;
  const publish = () => peer?.publish();
  try {
    if (socket) {
      d = new ProcessDesktop({endpoint:null}); peer = new ProcessDesktop({endpoint:d.endpoint});
      assert.notEqual(d.processId, peer.processId); assert.notEqual(d.hwndBase, peer.hwndBase);
    }
    a = await actor(module,d); b = await actor(module,peer,socket ? null : a.renderer);
    if (!socket) { a.e.set_hwnd_base(0x30001); b.e.set_hwnd_base(0x40001); }
    const test = (label,h,want) => {
      assert.equal(a.e.wnd_lookup_live(h),0); assert.equal(b.e.wnd_lookup_live(h),1);
      oracle(b,h,want); publish();
      if (socket) { const row = d.lookup(h); assert(row); check('published parent oracle',row.parent>>>0,b.e.wnd_get_parent(h)>>>0); }
      foreignQuery(a,b,'FOREIGN '+label,h,want);
    };
    for (const wide of [false,true]) for (const kind of ['custom','native','zero proc']) {
      const cls = kind === 'native' ? (wide?b.builtinW:b.builtin) : (wide?b.unicode:b.klass);
      const root = b.create(wide?b.unicode:b.klass,V,0,wide);
      const parent = b.create(cls,C|V,root,wide), child = b.create(cls,C|V,parent,wide);
      const hiddenOwner = b.create(b.klass,0), popup = b.create(cls,P|V,hiddenOwner,wide);
      const popupChild = b.create(cls,C|V,popup,wide);
      assert.equal(b.api('GetParent',parent),root); assert.equal(b.api('GetParent',child),parent);
      assert.equal(b.api('GetWindow',popup,4),hiddenOwner); assert.equal(b.e.wnd_get_parent(popup),0);
      if (kind === 'zero proc') for (const h of [parent,child,popup,popupChild]) b.api('SetWindowLongA',h,-4,0);
      test(kind+' '+wide+' creation visible',child,1);
      for (let bits=0;bits<8;bits++) {
        for (const [h,bit] of [[root,4],[parent,2],[child,1]]) b.api('ShowWindow',h,bits&bit?5:0);
        for (const [h,bit] of [[root,4],[parent,2],[child,1]])
          check('creation/ShowWindow own visible bit',!!(b.api('GetWindowLongA',h,-16)&V),!!(bits&bit));
        test(kind+' '+wide+' three levels '+bits,child,bits===7?1:0);
      }
      b.api('ShowWindow',root,5); b.api('ShowWindow',parent,5); b.api('ShowWindow',child,5);
      for (const h of [root,parent,child]) {
        const style=b.api('GetWindowLongA',h,-16);
        b.api('SetWindowLongA',h,-16,style&~V); test('SetWindowLong hidden '+kind,child,0);
        b.api('SetWindowLongA',h,-16,style|V); test('SetWindowLong restored '+kind,child,1);
      }
      test('hidden owner does not hide API popup',popup,1);
      test('hidden owner does not hide popup descendant',popupChild,1);
      b.api('ShowWindow',popup,0); test('hidden popup hides descendant',popupChild,0);
      b.api('ShowWindow',popup,5); test('restored popup descendant',popupChild,1);
      b.api('ShowWindow',root,6); check('actual minimized owner',b.api('IsIconic',root),1);
      test('minimized root retains visibility',root,1); test('minimized ancestor retains child style visibility',child,1);
      b.api('ShowWindow',root,3); check('actual maximized owner',b.api('IsZoomed',root),1);
      test('maximized ancestor retains child visibility',child,1); b.api('ShowWindow',root,9);
      const cover=b.create(b.klass,V); test('occluded window retains style visibility',root,1); b.destroy(cover);
      // Host projection decoys never replace the real live USER row. Controls
      // with no renderer are also covered without modifying their guest metadata.
      const surface=b.renderer.windows[child]; delete b.renderer.windows[child];
      try {
        test('native/custom live USER without renderer',child,1);
        b.api('ShowWindow',parent,0); test('no renderer hidden ancestor',child,0);
        b.api('ShowWindow',parent,5);
      } finally { if(surface)b.renderer.windows[child]=surface; }
      const decoy=b.renderer.windows[root];
      if(decoy) {
        const saved={visible:decoy.visible,style:decoy.style}; decoy.visible=false;decoy.style&=~V;
        try {test('renderer hidden/style decoy for visible USER',root,1);test('ancestor renderer decoy',child,1);}
        finally {Object.assign(decoy,saved);}
        b.api('ShowWindow',root,0); decoy.visible=true;decoy.style|=V;
        try {test('renderer visible/style decoy for hidden USER',root,0);test('hidden ancestor despite renderer decoy',child,0);}
        finally {b.api('ShowWindow',root,5);}
      }
      for(const h of [popupChild,popup,hiddenOwner,child,parent,root]) b.destroy(h);
      publish();
    }
    // Observe public calls from real x86 WM_DESTROY and WM_NCDESTROY callbacks.
    for(const wide of [false,true]) for(const visible of [false,true]) {
      const root=b.create(b.klass,visible?V:0), target=b.create(wide?b.unicode:b.klass,C|V,root,wide);
      const generation=b.e.wnd_lookup_generation(target); let observed=0,retiredGap=0;
      b.hooks.callback=hwnd=>{
        const msg=b.rd(b.lastMessage); if(hwnd!==target||![2,0x82].includes(msg))return;
        observed++; publish(); assert.equal(b.e.wnd_lookup_live(target),1);
        foreignQuery(a,b,'FOREIGN live destroy '+msg+' '+visible,target,+visible);
      };
      const windows=b.renderer.windows;
      b.renderer.windows=new Proxy(windows,{deleteProperty(object,key){
        if(Number(key)===target&&!retiredGap){retiredGap++; assert.equal(b.e.wnd_lookup_retired(target),1);
          b.nestedCall(()=>b.query('local retired projected surface',target,0));publish();
          foreignQuery(a,b,'FOREIGN retired projected surface',target,0);}
        return Reflect.deleteProperty(object,key);
      }});
      try{b.destroy(target);}finally{b.renderer.windows=windows;delete b.hooks.callback;}
      assert.equal(observed,2);assert.equal(retiredGap,1);
      for(const msg of [2,0x82])check('owner live destroy self-query '+msg,b.rd(b.log+msg*4),+visible);
      publish(); b.query('local retired',target,0);foreignQuery(a,b,'FOREIGN destroyed',target,0);
      b.e.set_hwnd_base(target);const reused=b.create(b.builtin,C|V,root);assert.equal(reused,target);
      assert.notEqual(b.e.wnd_lookup_generation(target),generation);test('HWND reuse new live style',reused,+visible);
      b.api('ShowWindow',root,visible?0:5);test('HWND reuse changing parent visibility',reused,+!visible);
      b.destroy(root);publish();foreignQuery(a,b,'FOREIGN recursive destroyed child',reused,0);
    }
    const reverse=a.create(a.builtin,C|V,a.create(a.klass,0));d?.publish();
    oracle(a,reverse,0);foreignQuery(b,a,'FOREIGN reverse direction hidden ancestor',reverse,0);
    for(const g of [a,b])for(const h of [0,1,0x10000,0x7bad1234,0xffffffff])g.query('NULL/unknown desktop policy',h,0);
    // Existing renderer-only compatibility remains, but cannot override NULL,
    // locally retired handles, or a known live foreign USER row.
    const h=0x81234567, hostOnly=b.host.create_window(h,V,4,8,90,70,0,0,0); assert(hostOnly);
    try {a.query('host-only policy',h,socket?0:1);}finally{b.host.destroy_window(h);}
    const retained=b.create(b.klass,V);publish();test('live process before retirement',retained,1);
    if(socket){peer.retire();foreignQuery(a,b,'FOREIGN retired process',retained,0);}
    else{b.hostCtx.windowLookupLifetime={exited:true};
      // Existing host-only renderer policy applies after USER process retirement.
      a.query('retired process retained renderer compatibility',retained,1);
      b.hostCtx.windowLookupLifetime={exited:false};}
    console.log(JSON.stringify({socket,clients:2,calls:[a.calls(),b.calls()],passed,failed}));
  } finally {
    try {await peer?.close();b?.cleanup();a?.cleanup();}finally{await d?.close();}
    if(d?.directory)assert(!fs.existsSync(d.directory));
  }
}
if(require.main===module)(async()=>{
  const bytes=process.env.WINE_TEST_WASM?fs.readFileSync(process.env.WINE_TEST_WASM):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+hash(bytes));const module=new WebAssembly.Module(bytes);
  await matrix(module,true);await matrix(module,false);
  console.log(JSON.stringify({passed,failed}));assert.equal(failed,0,'public IsWindowVisible foreign desktop');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
