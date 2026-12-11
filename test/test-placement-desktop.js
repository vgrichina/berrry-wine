'use strict';

// Win98 guest API compatibility: full canonical module, public PE imports and
// two independent Worker/socket desktop clients. No real input collection.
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
        // Corrupt only the two new authoritative query answers.
        return process.env.PLACEMENT_DESKTOP_NEGATIVE === '1' && (p === 7 || p === 8) ? 0 : value;
      };
    } });
  const { exports: e, memory, hostCtx, host } = f;
  const renderer = hostCtx.renderer;
  hostCtx.instance = f.instance; hostCtx.wasmMemory = memory;
  if (desktop) { e.set_hwnd_base(desktop.hwndBase); e.set_process_id(desktop.processId); }
  const pe = makeFixture(); pe.writeUInt16LE(4, pe.readUInt32LE(0x3c) + 0x48); new Uint8Array(memory.buffer).set(pe, e.get_staging());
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
    if (entry === entries.GetWindowPlacement || entry === entries.IsIconic || entry === entries.IsZoomed) assert.deepEqual(read(stack, 4096), upper, 'query frame unchanged');
    assert(read(stackBase, 4096).every(b => b === 0xa5), 'lower stack guard');
    assert(read(stack + 8 + args.length * 4, 4096 - 8 - args.length * 4).every(b => b === 0xa5), 'upper guard');
    calls++; return e.get_eax() >>> 0;
  }
  const user = call(rd(iat('GetModuleHandleA')), str('user32.dll'));
  for (const name of ['RegisterClassA', 'RegisterClassW', 'UnregisterClassA', 'UnregisterClassW',
    'CreateWindowExA', 'CreateWindowExW', 'DestroyWindow', 'EnableWindow', 'SetWindowLongA',
    'HeapCreate', 'HeapAlloc', 'HeapFree', 'HeapDestroy', 'VirtualFree', 'GetWindowLongA', 'GetWindowThreadProcessId', 'ShowWindow', 'GetWindowPlacement', 'IsIconic', 'IsZoomed']) {
    entries[name] = call(rd(iat('GetProcAddress')), /^(Heap|Virtual)/.test(name) ? call(rd(iat('GetModuleHandleA')), str('kernel32.dll')) : user, str(name)); assert(entries[name], name);
  }
  const api = (name, ...args) => call(entries[name], ...args);
  const log = alloc(2048), counts = alloc(1024); put(log, Buffer.alloc(2048)); put(counts, Buffer.alloc(1024));
  // Every genuine guest callback queries both still-live USER show bits.
  const lastMessage = alloc(4); wr(lastMessage, 0);
  const callbackOutput=alloc(44); wr(callbackOutput,44);
  const proc = code([0x55, 0x89, 0xe5, 0x8b, 0x4d, 12, 0x89, 0x0d, ...u32(lastMessage), 0x68,...u32(callbackOutput), 0xff,0x75,8,0xb8,...u32(entries.GetWindowPlacement),0xff,0xd0, 0xff, 0x75, 8, 0xb8, ...u32(entries.IsIconic), 0xff, 0xd0,
    0x8b, 0x4d, 12, 0x81, 0xe1, 255, 0, 0, 0, 0x89, 0x04, 0x8d, ...u32(log),
    0xff, 0x04, 0x8d, ...u32(counts), 0xff, 0x75, 8,
    0xb8, ...u32(entries.IsZoomed), 0xff, 0xd0,
    0x8b, 0x4d, 12, 0x81, 0xe1, 255, 0, 0, 0, 0x89, 0x04, 0x8d, ...u32(log + 1024),
    0x6a, 0, 0xff, 0x75, 8, 0xb8, ...u32(entries.GetWindowThreadProcessId), 0xff, 0xd0,
    0xb8, 1, 0, 0, 0, 0x5d, 0xc2, 16, 0]);
  function register(wide) {
    const name = str(wide ? 'Placement\u03a9\u4e2d3412' : 'PlacementDesktop3412', wide), wc = alloc(40);
    put(wc, Buffer.alloc(40)); wr(wc + 4, proc); wr(wc + 16, 0x400000); wr(wc + 36, name);
    assert(api('RegisterClass' + (wide ? 'W' : 'A'), wc)); classes.push([name, wide]); return name;
  }
  const klass = register(false), unicode = register(true), builtin = str('STATIC'), title = str('minmax desktop');
  function create(cls = klass, style = 0x80000000, parent = 0, wide = false) {
    const h = api('CreateWindowEx' + (wide ? 'W' : 'A'), 0, cls, wide ? str('hidden \u03a9', true) : title,
      style, 31, 47, 80, 60, parent, 0, 0x400000, 0);
    assert(h); assert.equal(e.wnd_lookup_live(h), 1); live.add(h); return h;
  }
  const state = () => JSON.stringify({
    regions: ['WND_RECORDS', 'WND_LOOKUP_RETIRED', 'WND_LOOKUP_GENERATIONS', 'SHOW_STATE_TABLE', 'PAINT_FLAGS', 'NC_FLAGS', 'UPDATE_FLAGS', 'THREAD_MSG_QUEUES'].map(n =>
      hash(Buffer.from(memory.buffer, BASE[n], REGIONS[n].size))),
    callbacks: hash(read(log, 2048)), counts: hash(read(counts, 1024)),
    windows: Object.values(renderer.windows).map(w => [w.hwnd, w.style, w.enabled, w.visible, w.zOrder]),
    focus: e.get_focus_hwnd(), capture: e.get_capture_hwnd(), main: e.get_main_hwnd(), quit: e.get_quit_flag(),
    input: renderer.inputQueue, foreground: renderer._foregroundWindow?.hwnd || 0,
  });
  // Three independent valid guest output transports; every test snapshots all
  // backing bytes, including an untouched spacer page and unrelated allocation.
  const heap=api('HeapCreate',0x04000000,4096,0); assert(heap);
  const shared=api('HeapAlloc',heap,8,96); assert(shared>=0x80000000 && shared<0x81000000);
  const linear=alloc(96), unrelated=alloc(96); put(unrelated,Buffer.alloc(96,0x79));
  const page=0x30000000, spacer=0x28000000;
  for(const p of [page,spacer,page+4096]) assert.equal(e.test_virtual_map_commit(p,4096)>>>0,p);
  const backing=[page,spacer,page+4096].map(p=>e.guest_to_wasm(p)>>>0);
  assert.notEqual(backing[2],backing[0]+4096,'nonaffine output pages');
  const outputs=[{label:'linear',base:linear,p:linear+17},
    {label:'shared',base:shared,p:shared+19},
    ...[1,5,9,13,29,43].map(n=>({label:'split'+n,p:page+4096-n,split:true}))];
  let queries=0;
  function query(label,h,expected,rect,selected=outputs,lengths=[44]) {
    const admitted=expected!==null; let lastOutput=null;
    for(const out of selected) for(const length of lengths) {
      if(out.split)backing.forEach((p,i)=>new Uint8Array(memory.buffer,p,4096).fill(0x80+i));
      else put(out.base,Buffer.from(Array.from({length:96},(_,i)=>(i*17+queries+0x53)&255)));
      wr(out.p,length);
      const buffers=out.split?backing.map(p=>({p,n:4096,physical:true})):[{p:out.base,n:96}];
      for(const p of [linear,shared])if(p!==out.base)buffers.push({p,n:96});
      buffers.push({p:unrelated,n:96});
      const snapshots=buffers.map(b=>Buffer.from(b.physical?new Uint8Array(memory.buffer,b.p,b.n):read(b.p,b.n)));
      const want=snapshots.map(b=>Buffer.from(b)); const before=state();trace.length=0;
      const result=api('GetWindowPlacement',h,out.p); const valid=admitted&&length===44;
      lastOutput=result?Array.from({length:11},(_,i)=>rd(out.p+i*4)|0):null;
      const fields=valid?[44,expected[0]&&expected[1]?2:0,expected[0]?2:expected[1]?3:1,0,0,-1,-1]:[];
      // Rectangle policy is checked against independent renderer/publication
      // metadata when supplied. Special desktop/failure controls retain policy.
      if(valid) fields.push(...(rect||Array.from({length:4},(_,i)=>rd(out.p+28+i*4))));
      fields.forEach((v,i)=>u32(v).forEach((byte,j)=>{
        const guest=out.p+i*4+j,physical=out.split?e.guest_to_wasm(guest)>>>0:0;
        const index=buffers.findIndex(b=>b.physical?physical>=b.p&&physical<b.p+b.n:guest>=b.p&&guest<b.p+b.n);
        assert(index>=0);want[index][buffers[index].physical?physical-buffers[index].p:guest-buffers[index].p]=byte;
      }));
      check(label+' '+out.label+' length='+length+' BOOL',result,valid?1:0);
      check(label+' '+out.label+' full44+canaries',buffers.every((b,i)=>{
        const actual=b.physical?Buffer.from(memory.buffer,b.p,b.n):read(b.p,b.n);return actual.equals(want[i]);
      }),true);
      assert.equal(state(),before,'placement query does not mutate USER/renderer/callbacks');
      if(e.wnd_lookup_live(h)||e.wnd_lookup_retired(h)||!h||h===0x10000)
        assert(!trace.some(t=>t[1]===7||t[1]===8),'local/retired/NULL/desktop never borrow show-state');
      if(length!==44) assert(!trace.some(t=>t[1]===7||t[1]===8),'length rejection before foreign show-state reads');
      queries++;
    }
    return lastOutput;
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
    assert.equal(api('HeapFree',heap,0,shared),1); assert.equal(api('HeapDestroy',heap),1);
    for(const p of [page,spacer,page+4096])assert.equal(api('VirtualFree',p,4096,0x4000),1);
    for (const p of allocations.reverse()) e.guest_free(p);
    hostCtx.windowLookupLifetime = { exited: true }; hostCtx.stopAudio?.();
    assert.equal(Object.keys(renderer.windows).length, 0);
  }
  return { ...f, renderer, e, api, create, destroy, query, cleanup, klass, unicode, builtin, live, hooks, nestedCall, lastMessage,
    log, counts, rd, wr, alloc, put, trace, callbackOutput, outputs, state, calls: () => calls };
}
function foreignQuery(observer,owner,...args) {
  const before=owner.state(); const result=observer.query(...args);
  assert.equal(owner.state(),before,'foreign placement does not mutate owner metadata/callbacks');
  return result;
}
async function desktopProof(module) {
  let d, peer, a, b;
  try {
    d = new ProcessDesktop({ endpoint: null }); peer = new ProcessDesktop({ endpoint: d.endpoint });
    assert.notEqual(d.processId, peer.processId); assert.notEqual(d.hwndBase, peer.hwndBase);
    a = await actor(module, d); b = await actor(module, peer);
    const parent = b.create();
    const targets = [
      ['custom hidden', b.create()],
      ['builtin hidden', b.create(b.builtin)],
      ['custom child', b.create(b.klass, 0x40000000, parent)],
      ['builtin child', b.create(b.builtin, 0x40000000, parent)],
      ['owned popup', b.create(b.klass, 0x80000000, parent)],
      ['Unicode hidden', b.create(b.unicode, 0x80000000, 0, true)],
      ['zero WNDPROC', b.create()],
    ];
    b.api('SetWindowLongA', targets.at(-1)[1], -4, 0);
    const placement = b.alloc(44);
    function proof(label, h, expected) {
      peer.publish();
      const row = d.lookup(h); assert(row, 'accepted authoritative live USER row');
      assert.equal(row.processId, peer.processId);
      assert.equal(row.minimized, !!expected[0], 'accepted explicit USER minimize bit');
      assert.equal(row.maximized, !!expected[1], 'accepted explicit USER maximize bit');
      b.put(placement, Buffer.alloc(44)); b.wr(placement, 44);
      assert.equal(b.api('GetWindowPlacement', h, placement), 1);
      assert.equal(b.rd(placement + 8), expected[0] ? 2 : expected[1] ? 3 : 1, 'independent public placement');
      assert.equal(a.e.wnd_lookup_live(h), 0);
      const w=b.renderer.windows[h]; assert(w);
      const ownRect=(w.style&0x40000000)?[31,47,31+w.w,47+w.h]:[w.x,w.y,w.x+w.w,w.y+w.h];
      b.query('owner '+label,h,expected,ownRect); foreignQuery(a,b,'FOREIGN '+label,h,expected,ownRect);
      if(JSON.stringify(ownRect)!==JSON.stringify(row.rect))console.log('SCREEN_RECT_TRANSLATION '+JSON.stringify({label,placementRect:ownRect,screenRect:row.rect}));
      console.log('OBS '+JSON.stringify({label,hwnd:h,processId:row.processId,generation:row.generation,
        minimized:row.minimized,maximized:row.maximized,showCmd:b.rd(placement+8),expected}));
    }
    for (const [name, h] of targets) {
      proof(name + ' initial hidden', h, [0, 0]);
      for (const [cmd, expected] of [[3,[0,1]],[2,[1,1]],[0,[1,1]],[5,[1,1]],
        [9,[0,1]],[1,[0,0]],[6,[1,0]],[0,[1,0]],[9,[0,0]]]) {
        b.api('ShowWindow', h, cmd); proof(name + ' ShowWindow ' + cmd, h, expected);
      }
    }
    // Parent/owner state is independent of the child's own show bits.
    b.api('ShowWindow', parent, 3); b.api('ShowWindow', parent, 2);
    proof('minimized maximized parent', parent, [1,1]);
    for (const [name,h] of targets.slice(2,5)) proof('parent does not change '+name,h,[0,0]);
    const reverse = a.create(); a.api('ShowWindow', reverse, 3); a.api('ShowWindow', reverse, 2); d.publish();
    a.query('reverse owner', reverse, [1,1]); foreignQuery(b,a,'FOREIGN reverse other client', reverse, [1,1]);
    for (const expected of [[1,0],[0,1],[1,1]]) {
      const h = b.create(); b.api('ShowWindow', h, expected[1] ? 3 : 1);
      if (expected[0]) b.api('ShowWindow', h, 2);
      proof('before destruction', h, expected);
      const generation = b.e.wnd_lookup_generation(h); let observed = 0;
      b.hooks.callback = hwnd => {
        const msg = b.rd(b.lastMessage);
        if (hwnd !== h || ![2,0x82].includes(msg)) return;
        observed++; peer.publish(); assert(d.lookup(h));
        check('owner live callback placement showCmd '+msg,b.rd(b.callbackOutput+8),expected[0]?2:expected[1]?3:1);
        check('owner live callback placement flags '+msg,b.rd(b.callbackOutput+4),expected[0]&&expected[1]?2:0);
        foreignQuery(a,b,'FOREIGN live destruction callback '+msg,h,expected);
      };
      const windows = b.renderer.windows; let retiredGap = 0;
      b.renderer.windows = new Proxy(windows, { deleteProperty(object,key) {
        if (Number(key) === h && !retiredGap) {
          retiredGap++; assert.equal(b.e.wnd_lookup_retired(h),1); assert(object[key]);
          b.nestedCall(() => b.query('local retired still rendered',h,null));
          peer.publish(); foreignQuery(a,b,'FOREIGN retired before surface removal',h,null);
        }
        return Reflect.deleteProperty(object,key);
      }});
      try { b.destroy(h); } finally { b.renderer.windows=windows; delete b.hooks.callback; }
      assert.equal(observed,2); assert.equal(retiredGap,1); peer.publish();
      for (const msg of [2,0x82]) {
        assert(b.rd(b.counts+msg*4));
        check('live callback IsIconic '+msg,b.rd(b.log+msg*4),expected[0]);
        check('live callback IsZoomed '+msg,b.rd(b.log+1024+msg*4),expected[1]);
      }
      assert(!d.lookup(h)); b.query('local retired',h,null); foreignQuery(a,b,'FOREIGN retired',h,null);
      b.e.set_hwnd_base(h); const reused=b.create(); assert.equal(reused,h);
      assert.notEqual(b.e.wnd_lookup_generation(h),generation); proof('numeric reuse fresh normal',h,[0,0]);
      b.api('ShowWindow',h,expected[0]?3:2); proof('numeric reuse changed state',h,expected[0]?[0,1]:[1,0]);
      b.destroy(h); peer.publish();
    }
    for (const g of [a,b]) for (const h of [0,1,0x10000,0x7bad1234,0xffffffff]) g.query('invalid/desktop policy '+h,h,h===0x10000?[0,0]:null);
    const fake=d.hwndBase+0xff00;
    a.renderer.createWindow(fake,0x90000000,1,2,20,20,'surface only',0,a.instance,a.memory);
    a.query('renderer only local-range policy',fake,[0,0],[1,2,21,22]); delete a.renderer.windows[fake];
    const foreignFake=0x6fff0001;
    a.renderer.createWindow(foreignFake,0x90000000,1,2,20,20,'foreign-range surface only',0,a.instance,a.memory);
    a.query('renderer only foreign-range policy',foreignFake,null); delete a.renderer.windows[foreignFake];
    // Exact-length rejection with valid allocated metadata, including splits.
    a.query('foreign exact length',targets[0][1],[0,0],undefined,a.outputs,[0,43,45,48,0xffffffff]);
    const survivors=targets.map(t=>t[1]); peer.retire();
    for (const h of survivors) foreignQuery(a,b,'FOREIGN process retired',h,null);
    console.log(JSON.stringify({desktop:true,clients:2,workerSocket:true,calls:[a.calls(),b.calls()],passed,failed}));
  } finally {
    try { await peer?.close(); b?.cleanup(); a?.cleanup(); } finally { await d?.close(); }
    if(d?.directory) assert(!fs.existsSync(d.directory),'socket directory removed');
    console.log(JSON.stringify({desktopCleanup:true,socketDirectoryRemoved:true,clientsClosed:2}));
  }
}
async function sharedRendererProof(module) {
  let a,b;
  try {
    a=await actor(module); b=await actor(module,null,a.renderer);
    a.e.set_hwnd_base(0x30001); b.e.set_hwnd_base(0x40001);
    const parent=b.create(), child=b.create(b.builtin,0x40000000,parent), h=b.create();
    for(const target of [parent,child,h]) {
      for(const [cmd,expected] of [[3,[0,1]],[2,[1,1]],[0,[1,1]],[9,[0,1]],[1,[0,0]]]) {
        b.api('ShowWindow',target,cmd);
        const own=b.query('shared owner',target,expected),foreign=foreignQuery(a,b,'shared FOREIGN',target,expected);
        console.log('SHARED_OUTPUT '+JSON.stringify({target,cmd,own,foreign}));
        if(JSON.stringify(own.slice(7))!==JSON.stringify(foreign.slice(7)))console.log('RECT_DIFFERENCE '+JSON.stringify({target,cmd,ownRect:own.slice(7),foreignRect:foreign.slice(7)}));
      }
    }
    b.api('ShowWindow',child,3); b.api('ShowWindow',child,2);
    const surface=a.renderer.windows[child]; delete a.renderer.windows[child];
    try { a.query('shared native live USER without surface',child,null); }
    finally { if(surface) a.renderer.windows[child]=surface; }
    const fake=0x6fff0002;
    a.renderer.createWindow(fake,0x90000000,1,2,20,20,'surface only',0,b.instance,b.memory);
    a.query('shared surface only',fake,[0,0]); delete a.renderer.windows[fake];
    b.api('ShowWindow',h,3); b.hostCtx.windowLookupLifetime={exited:true};
    a.query('shared exited owner retained row',h,[0,0]); b.hostCtx.windowLookupLifetime={exited:false};
    b.destroy(h); a.query('shared destroyed foreign',h,null);
    b.cleanup(); a.cleanup(); console.log(JSON.stringify({sharedRenderer:true,passed,failed}));
  } finally { a?.hostCtx.stopAudio?.(); b?.hostCtx.stopAudio?.(); }
}
if(require.main===module) (async()=>{
  const file=process.env.WINE_TEST_WASM;
  const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();
  console.log('test SHA256='+hash(fs.readFileSync(__filename))); console.log('module SHA256='+hash(bytes)); const module=new WebAssembly.Module(bytes);
  await desktopProof(module); await sharedRendererProof(module);
  console.log(JSON.stringify({passed,failed})); assert.equal(failed,0,'public placement desktop contract');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
