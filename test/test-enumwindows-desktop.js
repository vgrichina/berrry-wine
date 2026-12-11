'use strict';

// Win98 guest EnumWindows compatibility: full canonical module, public PE imports and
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
      host.get_window_info=(h,p)=>{ if(p===31||p===24)trace.push([h>>>0,p]); return (process.env.ENUMWINDOWS_DESKTOP_NEGATIVE==='1'||hooks.refuse)&&p===31?0:queryInfo(h,p); };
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
    'CreateMenu', 'DestroyMenu', 'IsWindow', 'GetWindow', 'GetWindowLongA', 'IsWindowUnicode']) {
    entries[name] = call(rd(iat('GetProcAddress')), user, str(name)); assert(entries[name], name);
  }
  const kernel = call(rd(iat('GetModuleHandleA')), str('kernel32.dll'));
  for (const name of ['SetLastError','GetLastError']) { entries[name] = call(rd(iat('GetProcAddress')), kernel, str(name)); assert(entries[name]); }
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
    const name = str(wide ? 'Unicode\u03a9\u4e2d3480' : 'EnumChildDesktop3480', wide), wc = alloc(40);
    put(wc, Buffer.alloc(40)); wr(wc + 4, proc); wr(wc + 16, 0x400000); wr(wc + 36, name);
    const atom = api('RegisterClass' + (wide ? 'W' : 'A'), wc); assert(atom);
    atoms.set(name, atom); classes.push([name, wide]); return name;
  }
  const klass = register(false), unicode = register(true), builtin = str('STATIC'), builtinW = str('STATIC', true), title = str('EnumWindows desktop');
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
  const data=a.alloc(16384);a.put(data,Buffer.alloc(16384));
  const code=a.code([0x8b,0x0d,...u32(data),0x8b,0x44,0x24,4,0x89,0x04,0x8d,...u32(data+16),
    0x8b,0x44,0x24,8,0x89,0x04,0x8d,...u32(data+4112),
    0x89,0x24,0x8d,...u32(data+8208),0xff,0x05,...u32(data),
    ...action,0xb8,...u32(value),...(stop?[0x83,0x3d,...u32(data),stop,0x75,2,0x31,0xc0]:[]),0xc2,8,0]);
  return {code,data,seen:()=>Array.from({length:a.rd(data)},(_,i)=>a.rd(data+16+i*4)),
    reset(){a.put(data,Buffer.alloc(16384));}, payloads:()=>Array.from({length:a.rd(data)},(_,i)=>a.rd(data+4112+i*4)),
    frames:()=>Array.from({length:a.rd(data)},(_,i)=>a.rd(data+8208+i*4))};
}
function enumerate(a,want,label,opts={}) {
  const cb=callback(a,opts),payload=opts.payload??0xf1234567;
  const result=a.api('EnumWindows',cb.code,payload);
  check(label+' BOOL',result,opts.stop&&want.length?0:1);
  if(opts.stop){check(label+' stop count',cb.seen().length,Math.min(opts.stop,want.length));
    check(label+' stop membership',cb.seen().every(h=>want.includes(h)),true);}
  else same(label+' membership',cb.seen(),want);
  check(label+' unique',new Set(cb.seen()).size,cb.seen().length);
  check(label+' LPARAM',cb.payloads().every(v=>v===(payload>>>0)),true);
  check(label+' callback ESP',new Set(cb.frames()).size<=1,true);
  return cb;
}
const invoke=(a,cb,parent)=>[0x68,...u32(0x89abcdef),0x68,...u32(cb.code),
  ...(parent===undefined?[]:[0x68,...u32(parent)]),0xb8,...u32(a.entries[parent===undefined?'EnumWindows':'EnumChildWindows']),0xff,0xd0];
async function proof(module,desktopMode) {
  let d,peer,a,b;
  try {
    if(desktopMode){d=new ProcessDesktop({endpoint:null});peer=new ProcessDesktop({endpoint:d.endpoint});}
    a=await actor(module,d);b=await actor(module,peer,desktopMode?null:a.renderer);
    if(!desktopMode){a.e.set_hwnd_base(0x30001);b.e.set_hwnd_base(0x40001);}
    const publish=()=>{d?.publish();peer?.publish();};
    const roots=[],excluded=[];
    const local=a.create(a.klass,0x00cf0000);roots.push(local);
    const owner=b.create(b.klass,0x00cf0000);roots.push(owner);
    for(const wide of [false,true])for(const kind of ['custom','builtin hidden','builtin visible','zero-proc']) {
      const cls=kind==='custom'?(wide?b.unicode:b.klass):(wide?b.builtinW:b.builtin);
      const top=b.create(cls,kind==='builtin visible'?0x90000000:0x80000000,0,wide);
      const popup=b.create(cls,0x80000000,owner,wide);
      const child=b.create(cls,0x40000000,top,wide),grand=b.create(cls,0x40000000,child,wide);
      if(kind==='zero-proc')for(const h of [top,popup,child,grand])b.api('SetWindowLongA',h,-4,0);
      roots.push(top,popup);excluded.push(child,grand);publish();
      check('owner GetWindow owned popup',b.api('GetWindow',popup,4),owner);
      if(desktopMode)check('observer GetWindow owned popup',a.api('GetWindow',popup,4),owner);
      for(const h of [top,popup,child,grand]) {
        check('owner IsWindow',b.api('IsWindow',h),1);
        check('observer IsWindow',a.api('IsWindow',h),1);
        const style=b.api('GetWindowLongA',h,-16);
        check('observer style metadata',a.api('GetWindowLongA',h,-16),style);
        check('owner explicit style',style,(h===child||h===grand)?0x40000000:(h===top&&kind==='builtin visible'?0x90000000:0x80000000));
        check('owner Unicode metadata',b.api('IsWindowUnicode',h),wide?1:0);
        check('observer Unicode metadata',a.api('IsWindowUnicode',h),wide?1:0);
        if(d){assert(d.lookup(h));assert.equal(d.lookup(h).hwnd,h);}
      }
      check('owner child GetParent',b.api('GetParent',child),top);
      check('owner grandchild GetParent',b.api('GetParent',grand),child);
      const cb=enumerate(a,roots,'FOREIGN '+desktopMode+' '+wide+' '+kind);
      check('FOREIGN excludes child/grandchild',cb.seen().every(h=>!excluded.includes(h)),true);
      enumerate(b,roots,'owner desktop creation oracle');
    }
    for(const value of [1,2,0x80000000,0xffffffff])for(const stop of [0,1,2])
      enumerate(a,roots,'FOREIGN BOOL '+value+' stop '+stop,{value,stop,payload:stop?0:0xffffffff});
    for(const error of [0,0x12345678,0xffffffff]) {
      a.api('SetLastError',0xdeadbeef);
      enumerate(a,roots,'FOREIGN early FALSE LastError',{stop:1,action:[0x68,...u32(error),0xb8,...u32(a.entries.SetLastError),0xff,0xd0]});
      check('callback supplied LastError retained',a.api('GetLastError'),error);
    }
    const child=a.create(a.builtin,0x40000000,local),grand=a.create(a.klass,0x40000000,child);publish();
    const inner=callback(a);enumerate(a,roots,'FOREIGN nested mode0',{action:invoke(a,inner)});
    same('nested mode0 callbacks',inner.seen(),Array.from({length:roots.length},()=>roots).flat());
    const innerChild=callback(a);enumerate(a,roots,'FOREIGN nested local mode2',{action:invoke(a,innerChild,local)});
    same('nested mode2 callbacks',innerChild.seen(),Array.from({length:roots.length},()=>[child,grand]).flat());
    const nestedForeign=callback(a);enumerate(a,roots,'FOREIGN nested foreign mode2',{action:invoke(a,nestedForeign,excluded[0])});
    same('nested foreign mode2 callbacks',nestedForeign.seen(),Array(roots.length).fill(excluded[1]));
    const fromChild=callback(a);check('mode2 reenters mode0 BOOL',a.api('EnumChildWindows',local,callback(a,{action:invoke(a,fromChild)}).code,0),1);
    same('mode2 reenters mode0 callbacks',fromChild.seen(),[...roots,...roots]);
    const windows=[a,b].map(x=>x.hostCtx.renderer);a.hostCtx.renderer=null;b.hostCtx.renderer=null;
    try{publish();enumerate(a,roots,'FOREIGN no renderer');}finally{[a.hostCtx.renderer,b.hostCtx.renderer]=windows;publish();}
    for(const wide of [false,true]) {
      const doomed=b.create(wide?b.unicode:b.klass,0x80000000,0,wide);roots.push(doomed);publish();let observations=0;
      b.hooks.callback=h=>{const msg=b.rd(b.lastMessage);if(h!==doomed||![2,0x82].includes(msg))return;
        observations++;publish();check('FOREIGN live destroy IsWindow',a.api('IsWindow',h),1);
        enumerate(a,roots,'FOREIGN live destroy '+msg);
        b.nestedCall(()=>enumerate(b,roots,'owner live destroy '+msg));};
      try{b.destroy(doomed);}finally{delete b.hooks.callback;}
      check('destroy callbacks observed',observations,2);roots.splice(roots.indexOf(doomed),1);publish();
      check('FOREIGN retired IsWindow',a.api('IsWindow',doomed),0);enumerate(a,roots,'FOREIGN retired');
      const generation=b.e.wnd_lookup_generation(doomed);b.e.set_hwnd_base(doomed);
      const reused=b.create(b.builtin,0x80000000,owner);assert.equal(reused,doomed);assert.notEqual(b.e.wnd_lookup_generation(reused),generation);
      roots.push(reused);publish();enumerate(a,roots,'FOREIGN reused popup');
    }
    // Reentrant ordinary owner DestroyWindow/CreateWindowEx via a public query
    // observation seam: a pending identity must not follow numeric HWND reuse.
    let changed=false,victim=0;
    a.hooks.callback=h=>{if(changed)return;changed=true;victim=roots.find(x=>x!==h&&b.live.has(x)&&x!==owner);
      b.destroy(victim);b.e.set_hwnd_base(victim);assert.equal(b.create(b.builtin,0x80000000),victim);publish();};
    const action=[0x6a,0,0xff,0x74,0x24,8,0xb8,...u32(a.entries.GetWindowThreadProcessId),0xff,0xd0];
    try{const cb=callback(a,{action});check('FOREIGN snapshot BOOL',a.api('EnumWindows',cb.code,0x98765432),1);
      check('FOREIGN snapshot retirement/reuse count',cb.seen().length,roots.length-1);
      check('FOREIGN snapshot excludes replaced lifetime',cb.seen().includes(victim),false);
      check('FOREIGN snapshot payload',cb.payloads().every(v=>v===0x98765432),true);
    }finally{delete a.hooks.callback;}
    enumerate(a,roots,'FOREIGN fresh snapshot includes reused lifetime');
    // Allocation/query refusal follows existing local enumeration fallback.
    a.hooks.refuse=true;
    try{enumerate(a,[local],'refused snapshot local fallback');}finally{delete a.hooks.refuse;}
    if(peer){peer.retire();enumerate(a,[local],'FOREIGN process retired');}
    console.log(JSON.stringify({desktopMode,clients:2,calls:[a.calls(),b.calls()],passed,failed}));
  }finally{try{await peer?.close();b?.cleanup();a?.cleanup();}finally{await d?.close();}if(d?.directory)assert(!fs.existsSync(d.directory));}
}
if(require.main===module)(async()=>{
  const bytes=process.env.WINE_TEST_WASM?fs.readFileSync(process.env.WINE_TEST_WASM):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+hash(bytes));const module=new WebAssembly.Module(bytes);
  await proof(module,true);await proof(module,false);
  console.log(JSON.stringify({passed,failed}));assert.equal(failed,0,'public EnumWindows foreign desktop');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
