'use strict';

// Win98 guest API compatibility: full canonical module, public PE imports and
// actual far USER.31/272; two independent Worker/socket desktop clients. No input.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { ProcessDesktop } = require('../lib/process-desktop');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const { modalImage } = require('./helpers/ne-modal-destroy-image');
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
        return process.env.MINMAX_DESKTOP_NEGATIVE === '1' && (p === 7 || p === 8) ? 0 : value;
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
    if (entry === entries.IsIconic || entry === entries.IsZoomed) assert.deepEqual(read(stack, 4096), upper, 'query frame unchanged');
    assert(read(stackBase, 4096).every(b => b === 0xa5), 'lower stack guard');
    assert(read(stack + 8 + args.length * 4, 4096 - 8 - args.length * 4).every(b => b === 0xa5), 'upper guard');
    calls++; return e.get_eax() >>> 0;
  }
  const user = call(rd(iat('GetModuleHandleA')), str('user32.dll'));
  for (const name of ['RegisterClassA', 'RegisterClassW', 'UnregisterClassA', 'UnregisterClassW',
    'CreateWindowExA', 'CreateWindowExW', 'DestroyWindow', 'EnableWindow', 'SetWindowLongA',
    'GetWindowLongA', 'GetWindowThreadProcessId', 'ShowWindow', 'GetWindowPlacement', 'IsIconic', 'IsZoomed']) {
    entries[name] = call(rd(iat('GetProcAddress')), user, str(name)); assert(entries[name], name);
  }
  const api = (name, ...args) => call(entries[name], ...args);
  const log = alloc(2048), counts = alloc(1024); put(log, Buffer.alloc(2048)); put(counts, Buffer.alloc(1024));
  // Every genuine guest callback queries both still-live USER show bits.
  const lastMessage = alloc(4); wr(lastMessage, 0);
  const proc = code([0x55, 0x89, 0xe5, 0x8b, 0x4d, 12, 0x89, 0x0d, ...u32(lastMessage), 0xff, 0x75, 8, 0xb8, ...u32(entries.IsIconic), 0xff, 0xd0,
    0x8b, 0x4d, 12, 0x81, 0xe1, 255, 0, 0, 0, 0x89, 0x04, 0x8d, ...u32(log),
    0xff, 0x04, 0x8d, ...u32(counts), 0xff, 0x75, 8,
    0xb8, ...u32(entries.IsZoomed), 0xff, 0xd0,
    0x8b, 0x4d, 12, 0x81, 0xe1, 255, 0, 0, 0, 0x89, 0x04, 0x8d, ...u32(log + 1024),
    0x6a, 0, 0xff, 0x75, 8, 0xb8, ...u32(entries.GetWindowThreadProcessId), 0xff, 0xd0,
    0xb8, 1, 0, 0, 0, 0x5d, 0xc2, 16, 0]);
  function register(wide) {
    const name = str(wide ? 'MinMax\u03a9\u4e2d3400' : 'MinMaxDesktop3400', wide), wc = alloc(40);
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
  function query(label, h, expected) {
    for (const [i, name] of ['IsIconic', 'IsZoomed'].entries()) {
      const before = state(); trace.length = 0;
      check(label + ' ' + name, api(name, h), expected[i]);
      assert.equal(state(), before, 'query has no mutation');
      if (e.wnd_lookup_live(h) || e.wnd_lookup_retired(h) || !h)
        assert.deepEqual(trace, [], 'local/retired/NULL never consult foreign authority');
    }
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
  return { ...f, renderer, e, api, create, destroy, query, cleanup, klass, unicode, builtin, live, hooks, nestedCall, lastMessage,
    log, counts, rd, wr, alloc, put, trace, calls: () => calls };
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
      b.query('owner ' + label, h, expected); a.query('FOREIGN ' + label, h, expected);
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
    a.query('reverse owner', reverse, [1,1]); b.query('FOREIGN reverse other client', reverse, [1,1]);
    for (const expected of [[1,0],[0,1],[1,1]]) {
      const h = b.create(); b.api('ShowWindow', h, expected[1] ? 3 : 1);
      if (expected[0]) b.api('ShowWindow', h, 2);
      proof('before destruction', h, expected);
      const generation = b.e.wnd_lookup_generation(h); let observed = 0;
      b.hooks.callback = hwnd => {
        const msg = b.rd(b.lastMessage);
        if (hwnd !== h || ![2,0x82].includes(msg)) return;
        observed++; peer.publish(); assert(d.lookup(h));
        a.query('FOREIGN live destruction callback '+msg,h,expected);
      };
      const windows = b.renderer.windows; let retiredGap = 0;
      b.renderer.windows = new Proxy(windows, { deleteProperty(object,key) {
        if (Number(key) === h && !retiredGap) {
          retiredGap++; assert.equal(b.e.wnd_lookup_retired(h),1); assert(object[key]);
          b.nestedCall(() => b.query('local retired still rendered',h,[0,0]));
          peer.publish(); a.query('FOREIGN retired before surface removal',h,[0,0]);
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
      assert(!d.lookup(h)); b.query('local retired',h,[0,0]); a.query('FOREIGN retired',h,[0,0]);
      b.e.set_hwnd_base(h); const reused=b.create(); assert.equal(reused,h);
      assert.notEqual(b.e.wnd_lookup_generation(h),generation); proof('numeric reuse fresh normal',h,[0,0]);
      b.api('ShowWindow',h,expected[0]?3:2); proof('numeric reuse changed state',h,expected[0]?[0,1]:[1,0]);
      b.destroy(h); peer.publish();
    }
    for (const g of [a,b]) for (const h of [0,1,0x10000,0x7bad1234,0xffffffff]) g.query('invalid/desktop policy '+h,h,[0,0]);
    const fake=0x6fff0001;
    a.renderer.createWindow(fake,0x90000000,1,2,20,20,'surface only',0,a.instance,a.memory);
    a.query('renderer only',fake,[0,0]); delete a.renderer.windows[fake];
    const survivors=targets.map(t=>t[1]); peer.retire();
    for (const h of survivors) a.query('FOREIGN process retired',h,[0,0]);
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
        b.api('ShowWindow',target,cmd); b.query('shared owner',target,expected); a.query('shared FOREIGN',target,expected);
      }
    }
    b.api('ShowWindow',child,3); b.api('ShowWindow',child,2);
    const surface=a.renderer.windows[child]; delete a.renderer.windows[child];
    try { a.query('shared native live USER without surface',child,[1,1]); }
    finally { if(surface) a.renderer.windows[child]=surface; }
    const fake=0x6fff0002;
    a.renderer.createWindow(fake,0x90000000,1,2,20,20,'surface only',0,b.instance,b.memory);
    a.query('shared surface only',fake,[0,0]); delete a.renderer.windows[fake];
    b.api('ShowWindow',h,3); b.hostCtx.windowLookupLifetime={exited:true};
    a.query('shared exited owner retained row',h,[0,0]); b.hostCtx.windowLookupLifetime={exited:false};
    b.destroy(h); a.query('shared destroyed foreign',h,[0,0]);
    b.cleanup(); a.cleanup(); console.log(JSON.stringify({sharedRenderer:true,passed,failed}));
  } finally { a?.hostCtx.stopAudio?.(); b?.hostCtx.stopAudio?.(); }
}
function win16Image() {
  const {b}=modalImage();b.fill(0,0x200,0x1800);
  const c=[],relocs=[],refs=[],cases=[];
  const emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255);
  const push=v=>{emit(0x68);word(v);},save=o=>{emit(0xa3);word(o);};
  const store=(o,v)=>{emit(0xc7,0x06);word(o);word(v);};
  const mempush=o=>{emit(0xff,0x36);word(o);};
  const api=ordinal=>{emit(0x9a);relocs.push({at:c.length,ordinal});word(0xffff);word(0);};
  emit(0x89,0x3e,0,0,0xb8);refs.push(c.length);word(0);save(0x82);emit(0x8c,0xc8);save(0x84);
  emit(0xa1,0,0);save(0x8a);store(0x96,0xc0);emit(0x8c,0xd8);save(0x98);
  emit(0x1e);push(0x80);api(57);save(2);
  const create=()=>{
    emit(0x1e);push(0xc0);push(0);push(0);push(0x8000);push(0);
    push(0);push(0);push(40);push(30);push(0);push(0);mempush(0);push(0);push(0);api(41);save(4);
  };
  function query(label,target,expected){
    for(const [i,ordinal]of [31,272].entries()) {
      const o=0x200+cases.length*32;cases.push({label,ordinal,o,expected:expected[i]});store(o+14,0x3939);
      emit(0x8b,0xc4);save(o+2);
      emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0xbd,0x4d,0x4d);
      if(target==='live')mempush(4);else push(target);api(ordinal);save(o);emit(0x8b,0xc4);save(o+4);
      for(const [op,r]of [[0x1e,6],[0x36,8],[0x3e,10],[0x2e,12]]){emit(0x89,op);word(o+r);}
    }
  }
  const show=cmd=>{mempush(4);push(cmd);api(42);};
  query('NULL empty',0,[0,0]);create();query('normal mapped WORD','live',[0,0]);
  show(3);query('maximized mapped WORD','live',[0,1]);
  show(2);query('minimized from max','live',[1,1]);
  show(0);query('hidden min+max','live',[1,1]);
  show(9);query('restore to max','live',[0,1]);
  show(1);query('restored normal','live',[0,0]);
  show(2);query('minimized from normal','live',[1,0]);
  query('NULL partial',0,[0,0]);query('unknown WORD',0x42,[0,0]);query('FFFF WORD',0xffff,[0,0]);
  show(3);show(2);mempush(4);api(53);save(6);
  query('destroyed narrow mapping','live',[0,0]);query('NULL emptied stale row',0,[0,0]);
  for(const [from,to]of [[0x60,0x70],[0x62,0x72],[0x68,0x74],[0x6a,0x76]]){emit(0xa1);word(from);save(to);}
  create();query('new narrow lifetime normal','live',[0,0]);mempush(4);api(53);save(8);
  store(0x7e,0x600d);emit(0xeb,0xfe);
  const proc=c.length;
  // Real far WM_DESTROY/WM_NCDESTROY callbacks query before retirement.
  emit(0x55,0x8b,0xec,0x53,0x56,0x57);
  for(const [msg,o]of [[2,0x60],[0x82,0x68]]) {
    emit(0x81,0x7e,12);word(msg);emit(0x75);const jump=c.length;emit(0);
    for(const [i,ordinal]of [31,272].entries()){emit(0xff,0x76,14);api(ordinal);save(o+i*2);}
    c[jump]=c.length-jump-1;assert(c[jump]<128);
  }
  emit(0xb8,1,0,0x33,0xd2,0x5f,0x5e,0x5b,0x5d,0xca,10,0);
  refs.forEach(at=>{c[at]=proc&255;c[at+1]=proc>>>8;});assert(c.length<0x1000);
  b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
  relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(1,p+4);b.writeUInt16LE(r.ordinal,p+6);});
  b.write('MinMaxQueryBridge\0',0x18c0,'ascii');return {b,cases};
}
async function win16(module) {
  const f=await bootRenderHarness({fonts:'none',prebuiltModule:module}),e=f.exports,results=[];
  const check=(name,fn)=>{try{fn();results.push(true);}catch(error){results.push(false);console.error('FAIL '+name+' '+error.message);}};
  try {
    const {b,cases}=win16Image();new Uint8Array(f.memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
    const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
    for(let i=0;i<200&&get(0x7e)!==0x600d;i++){e.clear_yield();e.run(500);}
    assert.equal(get(0x7e),0x600d,'actual NE finite completion');assert(get(2));assert(get(4));assert(get(6));assert(get(8));
    for(const t of cases){check('USER.'+t.ordinal+' '+t.label,()=>assert.equal(get(t.o),t.expected));
      assert.equal(get(t.o+2),get(t.o+4),'Pascal cleanup');
      assert.deepEqual([6,8,10,12].map(i=>get(t.o+i)),[0x5a5a,0x6b6b,0x7c7c,0x4d4d],'nonvolatiles');
      assert.equal(get(t.o+14),0x3939,'output guard');}
    assert.deepEqual([0x70,0x72,0x74,0x76].map(get),[1,1,1,1],
      'min+max still live inside actual far destruction callbacks');
    assert.deepEqual([0x60,0x62,0x68,0x6a].map(get),[0,0,0,0]);
    assert.equal(Object.keys(f.renderer.windows).length,0);assert.equal(e.get_sync_msg_depth(),0);
    console.log(JSON.stringify({win16:true,cases:cases.length,passed:results.filter(Boolean).length,failed:results.filter(x=>!x).length,cleanup:true}));
    assert(results.every(Boolean),'actual Win16 query results');
  }finally{f.hostCtx.stopAudio?.();}
}


if(require.main===module) (async()=>{
  const file=process.env.WINE_TEST_WASM;
  const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+hash(bytes)); const module=new WebAssembly.Module(bytes);
  await desktopProof(module); await sharedRendererProof(module); await win16(module);
  console.log(JSON.stringify({passed,failed})); assert.equal(failed,0,'public minmax desktop contract');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
