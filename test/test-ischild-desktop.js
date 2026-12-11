'use strict';

// Win98 guest IsChild compatibility: full canonical module, public PE imports and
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
      const childQuery = host.is_child;
      host.is_child = (p, c) => { trace.push([p >>> 0, c >>> 0]); const v = childQuery(p,c); return process.env.ISCHILD_DESKTOP_NEGATIVE === '1' ? 0 : v; };
      const info = host.get_window_info;
      host.get_window_info = (h, p) => {
        if (p === 3) hooks.callback?.(h >>> 0);
        const value = info(h, p);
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
    if ([entries.IsChild, entries.GetParent, entries.GetAncestor].includes(entry)) assert.deepEqual(read(stack, 4096), upper, 'query frame unchanged');
    assert(read(stackBase, 4096).every(b => b === 0xa5), 'lower stack guard');
    assert(read(stack + 8 + args.length * 4, 4096 - 8 - args.length * 4).every(b => b === 0xa5), 'upper guard');
    calls++; return e.get_eax() >>> 0;
  }
  const user = call(rd(iat('GetModuleHandleA')), str('user32.dll'));
  for (const name of ['RegisterClassA', 'RegisterClassW', 'UnregisterClassA', 'UnregisterClassW',
    'CreateWindowExA', 'CreateWindowExW', 'DestroyWindow', 'EnableWindow', 'SetWindowLongA',
    'IsChild', 'GetParent', 'GetAncestor', 'GetWindowThreadProcessId',
    'CreateMenu', 'DestroyMenu']) {
    entries[name] = call(rd(iat('GetProcAddress')), user, str(name)); assert(entries[name], name);
  }
  const api = (name, ...args) => call(entries[name], ...args);
  const log = alloc(2048), counts = alloc(1024); put(log, Buffer.alloc(2048)); put(counts, Buffer.alloc(1024));
  // A real guest WNDPROC queries IsChild(GetParent(hwnd), hwnd). The independent
  // thread/process query supplies a synchronous observation seam after that query.
  const lastMessage = alloc(4); wr(lastMessage, 0);
  const proc = code([0x55,0x89,0xe5,0x8b,0x4d,12,0x89,0x0d,...u32(lastMessage),
    0xff,0x75,8,0xb8,...u32(entries.GetParent),0xff,0xd0,
    0xff,0x75,8,0x50,0xb8,...u32(entries.IsChild),0xff,0xd0,
    0x8b,0x4d,12,0x81,0xe1,255,0,0,0,0x89,0x04,0x8d,...u32(log),
    0xff,0x04,0x8d,...u32(counts),0x6a,0,0xff,0x75,8,
    0xb8,...u32(entries.GetWindowThreadProcessId),0xff,0xd0,
    0xb8,1,0,0,0,0x5d,0xc2,16,0]);
  const atoms = new Map();
  function register(wide) {
    const name = str(wide ? 'Unicode\u03a9\u4e2d3444' : 'IsChildDesktop3444', wide), wc = alloc(40);
    put(wc, Buffer.alloc(40)); wr(wc + 4, proc); wr(wc + 16, 0x400000); wr(wc + 36, name);
    const atom = api('RegisterClass' + (wide ? 'W' : 'A'), wc); assert(atom);
    atoms.set(name, atom); classes.push([name, wide]); return name;
  }
  const klass = register(false), unicode = register(true), builtin = str('STATIC'), builtinW = str('STATIC', true), title = str('IsChild desktop');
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
  function query(label, parent, child, expected) {
    const before = state(); trace.length = 0;
    check(label + ' IsChild', api('IsChild', parent, child), expected);
    assert.equal(state(), before, 'IsChild query has no mutation');
    if (!parent || !child || parent === child || e.wnd_lookup_retired(parent) || e.wnd_lookup_retired(child) ||
        (e.wnd_lookup_live(parent) && e.wnd_lookup_live(child)))
      assert.deepEqual(trace, [], 'guarded/local endpoints never consult foreign authority');
    else if (trace.length) assert.deepEqual(trace, [[parent >>> 0, child >>> 0]], 'exact readonly pair query');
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
function ownerOracle(a, parent, child, expected, directParent, root) {
  check('owner literal IsChild', a.api('IsChild',parent,child), expected);
  if (directParent !== undefined) check('owner independent GetParent',a.api('GetParent',child),directParent);
  if (root !== undefined) check('owner independent GetAncestor',a.api('GetAncestor',child,2),root);
  a.query('owner public',parent,child,expected);
}
function foreignQuery(observer, owner, label, parent, child, expected) {
  const before=owner.state(); observer.query(label,parent,child,expected);
  assert.equal(owner.state(),before,'foreign query leaves owner metadata and callbacks unchanged');
}
function matrix(a,b,label,root,child,nested,sibling,popup,popupChild) {
  for (const h of [root,child,nested,sibling,popup,popupChild]) assert(b.e.wnd_lookup_live(h));
  for(const [p,c,want] of [[root,child,1],[root,nested,1],[child,nested,1],
    [root,sibling,1],[child,sibling,0],[sibling,nested,0],[root,popup,0],
    [root,root,0],[child,child,0],[child,root,0],[popup,child,0],[popup,nested,0],
    [root,popupChild,0],[popup,popupChild,1],[child,popupChild,0]]) {
    ownerOracle(b,p,c,want); foreignQuery(a,b,label,p,c,want);
  }
}
async function desktopProof(module) {
  let d,peer,a,b;
  try {
    d=new ProcessDesktop({endpoint:null}); peer=new ProcessDesktop({endpoint:d.endpoint});
    assert.notEqual(d.processId,peer.processId);assert.notEqual(d.hwndBase,peer.hwndBase);
    a=await actor(module,d); b=await actor(module,peer);
    const root=b.create(b.klass,0x00cf0000),second=b.create(b.klass,0x00cf0000),targets=[];
    for(const wide of [false,true]) for(const kind of ['custom hidden','native hidden','native visible','zero proc']) {
      const cls=kind.startsWith('custom')?(wide?b.unicode:b.klass):(wide?b.builtinW:b.builtin);
      const style=kind==='native visible'?0x50000000:0x40000000;
      const child=b.create(cls,style,root,wide),nested=b.create(cls,style,child,wide),
        sibling=b.create(cls,style,root,wide),popup=b.create(cls,0x80000000,root,wide),
        popupChild=b.create(cls,style,popup,wide);
      if(kind==='zero proc')for(const h of [child,nested,sibling,popup,popupChild])b.api('SetWindowLongA',h,-4,0);
      peer.publish();
      for(const [h,parent,ancestor]of [[root,0,root],[child,root,root],[nested,child,root],[sibling,root,root],[popup,root,popup]]) {
        assert.equal(a.e.wnd_lookup_live(h),0);assert(d.lookup(h));
        check('published parent',d.lookup(h).parent>>>0,b.e.wnd_get_parent(h)>>>0);
        check('published owner',d.lookup(h).owner>>>0,b.e.wnd_get_owner(h)>>>0);
        ownerOracle(b,root,h,h!==root&&h!==popup?1:0,parent,ancestor);
      }
      matrix(a,b,'FOREIGN '+kind+' '+wide,root,child,nested,sibling,popup,popupChild);
      targets.push(child,nested,sibling,popup,popupChild);
    }
    const surfaceLess=b.create(b.builtin,0x40000000,root);
    a.hostCtx.renderer=null;b.hostCtx.renderer=null;
    try {peer.publish();ownerOracle(b,root,surfaceLess,1,root,root);foreignQuery(a,b,'FOREIGN no renderer',root,surfaceLess,1);}
    finally{a.hostCtx.renderer=a.renderer;b.hostCtx.renderer=b.renderer;peer.publish();}
    const reverseRoot=a.create(),reverse=a.create(a.builtin,0x40000000,reverseRoot);d.publish();
    foreignQuery(b,a,'FOREIGN reverse direction',reverseRoot,reverse,1);
    for(const wide of [false,true]) {
      const target=b.create(wide?b.unicode:b.klass,0x40000000,second,wide),generation=b.e.wnd_lookup_generation(target);
      let observed=0,retiredGap=0;
      b.hooks.callback=hwnd=>{
        const msg=b.rd(b.lastMessage);if(hwnd!==target||![2,0x82].includes(msg))return;
        observed++;peer.publish();assert(d.lookup(target));
        foreignQuery(a,b,'FOREIGN live destroy '+msg,second,target,1);
      };
      const windows=b.renderer.windows;
      b.renderer.windows=new Proxy(windows,{deleteProperty(object,key){
        if(Number(key)===target&&!retiredGap){retiredGap++;assert.equal(b.e.wnd_lookup_retired(target),1);
          b.nestedCall(()=>b.query('local retired still projected',second,target,0));
          peer.publish();foreignQuery(a,b,'FOREIGN retired before surface removal',second,target,0);}
        return Reflect.deleteProperty(object,key);
      }});
      try{b.destroy(target);}finally{b.renderer.windows=windows;delete b.hooks.callback;}
      assert.equal(observed,2);assert.equal(retiredGap,1);
      for(const msg of [2,0x82]){assert(b.rd(b.counts+msg*4));check('owner live callback IsChild '+msg,b.rd(b.log+msg*4),1);}
      peer.publish();b.query('local retired',second,target,0);foreignQuery(a,b,'FOREIGN retired',second,target,0);
      b.e.set_hwnd_base(target);const reused=b.create(b.builtin,0x40000000,root);
      assert.equal(reused,target);assert.notEqual(b.e.wnd_lookup_generation(target),generation);peer.publish();
      foreignQuery(a,b,'FOREIGN reuse old parent',second,reused,0);foreignQuery(a,b,'FOREIGN reuse new parent',root,reused,1);
      b.destroy(reused);peer.publish();
    }
    const doomed=b.create(),child=b.create(b.klass,0x40000000,doomed),nested=b.create(b.builtin,0x40000000,child);
    peer.publish();foreignQuery(a,b,'FOREIGN before recursive destroy',doomed,nested,1);
    b.destroy(doomed);peer.publish();
    for(const h of [doomed,child,nested])foreignQuery(a,b,'FOREIGN recursive retirement',doomed,h,0);
    for(const g of [a,b])for(const h of [0,1,0x10000,0x7bad1234,0xffffffff]){
      g.query('unknown/NULL parent',h,surfaceLess,0);g.query('unknown/NULL child',root,h,0);
    }
    peer.retire();for(const h of targets)foreignQuery(a,b,'FOREIGN process retired',root,h,0);
    console.log(JSON.stringify({desktop:true,clients:2,workerSocket:true,calls:[a.calls(),b.calls()],passed,failed}));
  }finally{try{await peer?.close();b?.cleanup();a?.cleanup();}finally{await d?.close();}if(d?.directory)assert(!fs.existsSync(d.directory));}
}
async function sharedRendererProof(module) {
  let a,b;
  try {
    a=await actor(module);b=await actor(module,null,a.renderer);
    a.e.set_hwnd_base(0x30001);b.e.set_hwnd_base(0x40001);
    const root=b.create(b.klass,0x00cf0000);
    for(const wide of [false,true]){
      const child=b.create(wide?b.unicode:b.builtin,0x40000000,root,wide),nested=b.create(b.builtin,0x40000000,child),
        sibling=b.create(b.builtin,0x40000000,root),popup=b.create(b.klass,0x80000000,root),
        popupChild=b.create(b.builtin,0x40000000,popup);
      matrix(a,b,'shared FOREIGN',root,child,nested,sibling,popup,popupChild);
      const surface=a.renderer.windows[child];delete a.renderer.windows[child];
      try{foreignQuery(a,b,'shared USER without surface',root,nested,1);}finally{if(surface)a.renderer.windows[child]=surface;}
      b.hostCtx.windowLookupLifetime={exited:true};a.query('shared retired process',root,nested,0);
      b.hostCtx.windowLookupLifetime={exited:false};
    }
    const child=b.create(b.builtin,0x40000000,root);
    a.hostCtx.renderer=null;b.hostCtx.renderer=null;
    try{foreignQuery(a,b,'shared no renderer',root,child,1);}finally{a.hostCtx.renderer=a.renderer;b.hostCtx.renderer=b.renderer;}
    const localRoot=a.create(),local=a.create(a.builtin,0x40000000,localRoot);a.query('same-process native child',localRoot,local,1);
  }finally{b?.cleanup();a?.cleanup();}
}
if(require.main===module)(async()=>{
  const bytes=process.env.WINE_TEST_WASM?fs.readFileSync(process.env.WINE_TEST_WASM):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+hash(bytes));const module=new WebAssembly.Module(bytes);
  await desktopProof(module);await sharedRendererProof(module);
  console.log(JSON.stringify({passed,failed}));assert.equal(failed,0,'public IsChild foreign desktop');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
