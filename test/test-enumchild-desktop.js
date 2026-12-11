'use strict';

// Win98 guest EnumChildWindows compatibility: full canonical module, public PE imports and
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
      const queryInfo=host.get_window_info;
      host.get_window_info=(h,p)=>{ if(p===23||p===24)trace.push([h>>>0,p]); return process.env.ENUMCHILD_DESKTOP_NEGATIVE==='1'&&p===23?0:queryInfo(h,p); };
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
    const upper = read(stack, 4096), old = rd(continued), depth=e.get_sync_msg_depth();
    const saved = { ebx: 0x12345678, ebp: 0x23456789, esi: 0x3456789a, edi: 0x456789ab };
    for (const [r, v] of Object.entries(saved)) e['set_' + r](v);
    e.set_esp(stack); e.set_eip(entry); e.clear_yield();
    try { for (let i = 0; i < 128 && e.get_eip() && !e.get_yield_reason(); i++) e.run(2048); }
    catch (error) { poisoned = true; throw error; }
    if (e.get_eip() || e.get_yield_reason()) { poisoned = true; throw Error('guest failed: EIP=' + e.get_eip() + ' yield=' + e.get_yield_reason()); }
    assert.equal(e.get_esp(), stack + 8 + args.length * 4, 'stdcall + guest continuation');
    assert.equal(rd(continued), old + 1, 'continuation once');
    for (const [r, v] of Object.entries(saved)) assert.equal(e['get_' + r]() >>> 0, v, r);
    assert.equal(e.get_sync_msg_depth(), depth);
    if ([entries.IsChild, entries.GetParent, entries.GetAncestor].includes(entry)) assert.deepEqual(read(stack, 4096), upper, 'query frame unchanged');
    assert(read(stackBase, 4096).every(b => b === 0xa5), 'lower stack guard');
    assert(read(stack + 8 + args.length * 4, 4096 - 8 - args.length * 4).every(b => b === 0xa5), 'upper guard');
    calls++; return e.get_eax() >>> 0;
  }
  const user = call(rd(iat('GetModuleHandleA')), str('user32.dll'));
  for (const name of ['RegisterClassA', 'RegisterClassW', 'UnregisterClassA', 'UnregisterClassW',
    'CreateWindowExA', 'CreateWindowExW', 'DestroyWindow', 'EnableWindow', 'SetWindowLongA',
    'EnumChildWindows', 'EnumWindows', 'EnumThreadWindows', 'GetDlgItem', 'IsChild', 'GetParent', 'GetAncestor', 'GetWindowThreadProcessId',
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
    const name = str(wide ? 'Unicode\u03a9\u4e2d3464' : 'EnumChildDesktop3464', wide), wc = alloc(40);
    put(wc, Buffer.alloc(40)); wr(wc + 4, proc); wr(wc + 16, 0x400000); wr(wc + 36, name);
    const atom = api('RegisterClass' + (wide ? 'W' : 'A'), wc); assert(atom);
    atoms.set(name, atom); classes.push([name, wide]); return name;
  }
  const klass = register(false), unicode = register(true), builtin = str('STATIC'), builtinW = str('STATIC', true), title = str('EnumChild desktop');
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
    log, counts, rd, wr, alloc, put, code, entries, trace, state, calls: () => calls };
}
const same = (label, got, want) => check(label, JSON.stringify([...got].sort((a,b)=>a-b)), JSON.stringify([...want].sort((a,b)=>a-b)));
// Literal guest WNDENUMPROC: records HWND, opaque LPARAM and callback ESP,
// invokes only normal public APIs, returns a DWORD BOOL with RET 8.
function callback(a,{stop=0,value=0x80000002,action=[]}={}) {
  const data=a.alloc(4096);a.put(data,Buffer.alloc(4096));
  const code=a.code([0x8b,0x0d,...u32(data),0x8b,0x44,0x24,4,0x89,0x04,0x8d,...u32(data+16),
    0x8b,0x44,0x24,8,0x89,0x04,0x8d,...u32(data+1040),
    0x89,0x24,0x8d,...u32(data+2064),0xff,0x05,...u32(data),
    ...action,0xb8,...u32(value),...(stop?[0x83,0x3d,...u32(data),stop,0x75,2,0x31,0xc0]:[]),0xc2,8,0]);
  return {code,data,seen:()=>Array.from({length:a.rd(data)},(_,i)=>a.rd(data+16+i*4)),
    reset(){a.put(data,Buffer.alloc(4096));}, payloads:()=>Array.from({length:a.rd(data)},(_,i)=>a.rd(data+1040+i*4)),
    frames:()=>Array.from({length:a.rd(data)},(_,i)=>a.rd(data+2064+i*4))};
}
function enumerate(a,parent,want,label,opts={}) {
  const cb=callback(a,opts),payload=opts.payload??0xf1234567;
  const at=a.trace.length;
  const result=a.api('EnumChildWindows',parent,cb.code,payload);
  if(!opts.action&&(!parent||a.e.wnd_lookup_live(parent)||a.e.wnd_lookup_retired(parent)))
    assert(!a.trace.slice(at).some(row=>row[1]===23||row[1]===24),'local/NULL mode2 never queries foreign list');
  check(label+' existing mode2 BOOL',result,1);
  if(opts.stop) {check(label+' stop count',cb.seen().length,Math.min(opts.stop,want.length));
    check(label+' stop membership',cb.seen().every(h=>want.includes(h)),true);}
  else same(label+' membership',cb.seen(),want);
  check(label+' unique',new Set(cb.seen()).size,cb.seen().length);
  check(label+' LPARAM',cb.payloads().every(v=>v===(payload>>>0)),true);
  check(label+' stable callback ESP',new Set(cb.frames()).size<=1,true);
  return cb;
}
const invoke=(a,parent,cb,payload=0x1234)=>[0x68,...u32(payload),0x68,...u32(cb.code),0x68,...u32(parent),0xb8,...u32(a.entries.EnumChildWindows),0xff,0xd0];
async function proof(module,desktopMode) {
  let d,peer,a,b;
  try {
    if(desktopMode){d=new ProcessDesktop({endpoint:null});peer=new ProcessDesktop({endpoint:d.endpoint});}
    a=await actor(module,d);b=await actor(module,peer,desktopMode?null:a.renderer);
    if(!desktopMode){a.e.set_hwnd_base(0x30001);b.e.set_hwnd_base(0x40001);}
    const publish=()=>{d?.publish();peer?.publish();};
    const root=b.create(b.klass,0x00cf0000),other=b.create(),all=[];
    for(const wide of [false,true])for(const kind of ['custom','builtin hidden','builtin visible','zero-proc']) {
      const cls=kind==='custom'?(wide?b.unicode:b.klass):(wide?b.builtinW:b.builtin);
      const style=kind==='builtin visible'?0x50000000:0x40000000;
      const child=b.create(cls,style,root,wide,100+all.length),grand=b.create(cls,style,child,wide,200+all.length),
        sibling=b.create(cls,style,root,wide,300+all.length),popup=b.create(cls,0x80000000,root,wide),
        popupChild=b.create(cls,style,popup,wide);
      if(kind==='zero-proc')for(const h of [child,grand,sibling])b.api('SetWindowLongA',h,-4,0);
      all.push(child,grand,sibling);publish();
      assert.equal(a.e.wnd_lookup_live(root),0);assert.equal(b.e.wnd_lookup_live(root),1);
      if(d){assert(d.lookup(root));assert.equal(d.lookup(grand).parent,child);}
      check('owner GetParent child',b.api('GetParent',child),root);
      check('owner IsChild grand',b.api('IsChild',root,grand),1);
      check('observer IsChild grand',a.api('IsChild',root,grand),1);
      check('owner GetDlgItem',b.api('GetDlgItem',root,100+all.length-3),child);
      check('observer GetDlgItem',a.api('GetDlgItem',root,100+all.length-3),child);
      enumerate(b,root,all,'owner creation oracle');
      enumerate(a,root,all,'FOREIGN '+desktopMode+' '+wide+' '+kind);
      enumerate(a,child,[grand],'FOREIGN subtree');
      enumerate(a,popup,[popupChild],'FOREIGN popup children');
    }
    for(const value of [1,2,0x80000000,0xffffffff])for(const stop of [0,1,2])
      enumerate(a,root,all,'FOREIGN BOOL '+value+' stop '+stop,{value,stop,payload:stop?0:0xffffffff});
    const localRoot=a.create(),local=a.create(a.builtin,0x40000000,localRoot),localGrand=a.create(a.klass,0x40000000,local);
    publish();
    const inner=callback(a),outer=enumerate(a,root,all,'FOREIGN nested local',{action:invoke(a,localRoot,inner)});
    same('nested local repeated callbacks',inner.seen(),Array.from({length:all.length},()=>[local,localGrand]).flat());
    check('outer nested payload',outer.payloads().every(v=>v===0xf1234567),true);
    const nestedForeign=callback(a);
    enumerate(a,root,all,'FOREIGN nested foreign',{action:invoke(a,all[0],nestedForeign)});
    same('nested foreign repeated callbacks',nestedForeign.seen(),Array(all.length).fill(all[1]));
    const reentrant=callback(a,{action:invoke(a,all[0],callback(a))});
    enumerate(a,localRoot,[local,localGrand],'local callback reenters foreign',{action:invoke(a,root,reentrant)});
    check('foreign invoked from local callback',reentrant.seen().length,all.length*2);
    const windows=[a,b].map(x=>x.hostCtx.renderer);a.hostCtx.renderer=null;b.hostCtx.renderer=null;
    try{publish();enumerate(a,root,all,'FOREIGN no renderer');}finally{[a.hostCtx.renderer,b.hostCtx.renderer]=windows;publish();}
    for(const wide of [false,true]) {
      const child=b.create(wide?b.unicode:b.klass,0x40000000,other,wide);publish();let observations=0;
      b.hooks.callback=h=>{const msg=b.rd(b.lastMessage);if(h!==child||![2,0x82].includes(msg))return;
        observations++;publish();enumerate(a,other,[child],'FOREIGN live destroy '+msg);
        b.nestedCall(()=>enumerate(b,other,[child],'owner live destroy '+msg));};
      try{b.destroy(child);}finally{delete b.hooks.callback;}
      check('destroy callbacks observed',observations,2);publish();enumerate(a,other,[],'FOREIGN retired');
      const generation=b.e.wnd_lookup_generation(child);b.e.set_hwnd_base(child);
      const reused=b.create(b.builtin,0x40000000,root);assert.equal(reused,child);assert.notEqual(b.e.wnd_lookup_generation(reused),generation);
      all.push(reused);publish();enumerate(a,other,[],'FOREIGN reuse old parent');enumerate(a,root,all,'FOREIGN reuse new parent');
    }
    // Guest callback causes an ordinary public DestroyWindow/reuse on owner via
    // a synchronous observation seam; later callbacks must not visit old life.
    const first=b.create(b.builtin,0x40000000,other),later=b.create(b.builtin,0x40000000,other);publish();
    let changed=false;
    a.hooks.callback=h=>{if(changed)return;changed=true;const victim=h===first?later:first;
      b.destroy(victim);b.e.set_hwnd_base(victim);
      assert.equal(b.create(b.builtin,0x40000000,other),victim);publish();};
    const action=[0x6a,0,0xff,0x74,0x24,8,0xb8,...u32(a.entries.GetWindowThreadProcessId),0xff,0xd0];
    try{const cb=callback(a,{action});check('FOREIGN snapshot BOOL',a.api('EnumChildWindows',other,cb.code,0x98765432),1);
      check('FOREIGN snapshot retirement/reuse count',cb.seen().length,1);
      check('FOREIGN snapshot visited valid member',cb.seen().every(h=>[first,later].includes(h)),true);
      check('FOREIGN snapshot payload',cb.payloads().every(v=>v===0x98765432),true);
    }finally{delete a.hooks.callback;}
    const doomed=b.create(),doomedChild=b.create(b.klass,0x40000000,doomed),
      doomedGrand=b.create(b.builtin,0x40000000,doomedChild);publish();
    enumerate(b,doomed,[doomedChild,doomedGrand],'owner recursive creation oracle');
    enumerate(a,doomed,[doomedChild,doomedGrand],'FOREIGN before recursive destroy');
    let parentDestroy=0;
    b.hooks.callback=h=>{const msg=b.rd(b.lastMessage);if(h!==doomed||![2,0x82].includes(msg))return;
      parentDestroy++;publish();
      const expected=[doomedChild,doomedGrand].filter(c=>b.nestedCall(()=>b.api('IsChild',doomed,c)));
      b.nestedCall(()=>enumerate(b,doomed,expected,'owner live parent destroy '+msg));
      enumerate(a,doomed,expected,'FOREIGN live parent destroy '+msg);
    };
    try{b.destroy(doomed);}finally{delete b.hooks.callback;}
    check('parent destroy observations',parentDestroy,2);publish();
    enumerate(a,doomed,[],'FOREIGN recursive retired parent');
    for(const h of [doomed,doomedChild,doomedGrand])check('recursive retirement public',b.api('IsChild',root,h),0);
    // Existing NULL selects caller-local roots; foreign lists must never leak.
    const nullBefore=callback(a);a.api('EnumChildWindows',0,nullBefore.code,0);
    enumerate(a,root,all,'FOREIGN before NULL control');
    const nullAfter=callback(a);a.api('EnumChildWindows',0,nullAfter.code,0);
    same('NULL existing policy',nullAfter.seen(),nullBefore.seen());
    for(const p of [1,0x10000,0x7bad1234,0xffffffff])enumerate(a,p,[],'unknown unchanged');
    if(peer){peer.retire();enumerate(a,root,[],'FOREIGN process retired');}
    console.log(JSON.stringify({desktopMode,clients:2,calls:[a.calls(),b.calls()],passed,failed}));
  }finally{try{await peer?.close();b?.cleanup();a?.cleanup();}finally{await d?.close();}if(d?.directory)assert(!fs.existsSync(d.directory));}
}
if(require.main===module)(async()=>{
  const bytes=process.env.WINE_TEST_WASM?fs.readFileSync(process.env.WINE_TEST_WASM):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+hash(bytes));const module=new WebAssembly.Module(bytes);
  await proof(module,true);await proof(module,false);
  console.log(JSON.stringify({passed,failed}));assert.equal(failed,0,'public EnumChildWindows foreign desktop');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
