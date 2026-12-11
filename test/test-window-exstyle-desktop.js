'use strict';

// Win98 guest API compatibility: full canonical module, public PE imports and
// two independent Worker/socket desktop clients. No input.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { ProcessDesktop } = require('../lib/process-desktop');
const { makeFixture: kernelFixture, iat: kernelIat } = require('../tools/kernel32-native-fixture');
// Literal USER32 import descriptors, resolved by the real PE loader.
const PUBLIC = ['RegisterClassA', 'RegisterClassW', 'UnregisterClassA', 'UnregisterClassW',
  'CreateWindowExA', 'CreateWindowExW', 'DestroyWindow', 'EnableWindow', 'SetWindowLongA',
  'GetWindowLongA', 'GetWindowLongW', 'SetWindowLongW', 'GetWindowThreadProcessId'];
const iat = name => PUBLIC.includes(name) ? 0x400000 + 0x1950 + PUBLIC.indexOf(name) * 4 : kernelIat(name);
function makeFixture() {
  const b = kernelFixture(), raw = rva => rva - 0x1000 + 0x200;
  b.writeUInt32LE(60, 0x80 + 24 + 108);
  for (const [offset, value] of [[0, 0x1950], [12, 0x18a0], [16, 0x1950]])
    b.writeUInt32LE(value, raw(0x1814 + offset));
  b.write('user32.dll\0', raw(0x18a0));
  let cursor = 0x1b00;
  for (const name of PUBLIC) {
    b.writeUInt32LE(cursor, raw(iat(name) - 0x400000));
    b.write(name + '\0', raw(cursor + 2)); cursor += name.length + 3;
  }
  assert(cursor < 0x2000); return b;
}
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
        // Negative control disables only foreign EXSTYLE transport.
        return process.env.EXSTYLE_DESKTOP_NEGATIVE === '1' && p === 10 ? 0 : value;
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
    if (entry === entries.GetWindowLongA || entry === entries.GetWindowLongW) assert.deepEqual(read(stack, 4096), upper, 'query frame unchanged');
    assert(read(stackBase, 4096).every(b => b === 0xa5), 'lower stack guard');
    assert(read(stack + 8 + args.length * 4, 4096 - 8 - args.length * 4).every(b => b === 0xa5), 'upper guard');
    calls++; return e.get_eax() >>> 0;
  }
  for (const name of PUBLIC) { entries[name] = rd(iat(name)); assert(entries[name], name); }
  const api = (name, ...args) => call(entries[name], ...args);
  const log = alloc(2048), counts = alloc(1024); put(log, Buffer.alloc(2048)); put(counts, Buffer.alloc(1024));
  // Every genuine guest callback queries EXSTYLE through both A and W.
  const lastMessage = alloc(4); wr(lastMessage, 0);
  const proc = code([0x55, 0x89, 0xe5, 0x8b, 0x4d, 12, 0x89, 0x0d, ...u32(lastMessage), 0x6a, 0xec, 0xff, 0x75, 8, 0xb8, ...u32(entries.GetWindowLongA), 0xff, 0xd0,
    0x8b, 0x4d, 12, 0x81, 0xe1, 255, 0, 0, 0, 0x89, 0x04, 0x8d, ...u32(log),
    0xff, 0x04, 0x8d, ...u32(counts), 0x6a, 0xec, 0xff, 0x75, 8,
    0xb8, ...u32(entries.GetWindowLongW), 0xff, 0xd0,
    0x8b, 0x4d, 12, 0x81, 0xe1, 255, 0, 0, 0, 0x89, 0x04, 0x8d, ...u32(log + 1024),
    0x6a, 0, 0xff, 0x75, 8, 0xb8, ...u32(entries.GetWindowThreadProcessId), 0xff, 0xd0,
    0xb8, 1, 0, 0, 0, 0x5d, 0xc2, 16, 0]);
  const atoms = new Map();
  function register(wide) {
    const name = str(wide ? 'Unicode\u03a9\u4e2d3408' : 'ExstyleDesktop3404', wide), wc = alloc(40);
    put(wc, Buffer.alloc(40)); wr(wc + 4, proc); wr(wc + 16, 0x400000); wr(wc + 36, name);
    const atom = api('RegisterClass' + (wide ? 'W' : 'A'), wc); assert(atom);
    atoms.set(name, atom); classes.push([name, wide]); return name;
  }
  const klass = register(false), unicode = register(true), builtin = str('STATIC'), builtinW = str('STATIC', true), title = str('EXSTYLE desktop');
  function create(cls = klass, style = 0x80000000, parent = 0, wide = false, exStyle = 0x208) {
    const h = api('CreateWindowEx' + (wide ? 'W' : 'A'), exStyle, cls, wide ? str('hidden \u03a9', true) : title,
      style, 31, 47, 80, 60, parent, 0, 0x400000, 0);
    assert(h); assert.equal(e.wnd_lookup_live(h), 1); live.add(h); return h;
  }
  const state = () => JSON.stringify({
    regions: ['WND_RECORDS', 'WND_LOOKUP_RETIRED', 'WND_LOOKUP_GENERATIONS', 'WINDOW_UNICODE_TABLE',
      'CONTROL_TABLE', 'OWNER_TABLE', 'WND_CLASS_SLOT_TABLE', 'WINDOW_EXTRA_TABLE', 'SHOW_STATE_TABLE',
      'TIMER_TABLE', 'THREAD_MSG_QUEUES', 'PAINT_FLAGS', 'NC_FLAGS', 'UPDATE_FLAGS'].map(n =>
      hash(Buffer.from(memory.buffer, BASE[n], REGIONS[n].size))),
    callbacks: hash(read(log, 2048)), counts: hash(read(counts, 1024)),
    windows: Object.values(renderer.windows).map(w => [w.hwnd, w.style, w.enabled, w.visible, w.zOrder]),
    focus: e.get_focus_hwnd(), capture: e.get_capture_hwnd(), main: e.get_main_hwnd(), quit: e.get_quit_flag(),
    input: renderer.inputQueue, foreground: renderer._foregroundWindow?.hwnd || 0,
  });
  function query(label, h, expected) {
    const before = state(); trace.length = 0;
    for (const suffix of ['A', 'W']) check(label + suffix, api('GetWindowLong' + suffix, h, -20), expected);
    assert.equal(state(), before, 'EXSTYLE query has no mutation');
    if (e.wnd_lookup_live(h) || e.wnd_lookup_retired(h) || !h)
      assert.deepEqual(trace, [], 'local/retired/NULL never consult foreign authority');
    else if (trace.length) assert.deepEqual(trace, [[h >>> 0, 10], [h >>> 0, 10]], 'only EXSTYLE selector');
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
    log, counts, rd, trace, state, calls: () => calls };
}
function foreignQuery(observer, owner, label, hwnd, expected) {
  const before = owner.state();
  observer.query(label, hwnd, expected);
  assert.equal(owner.state(), before, 'foreign query leaves owner metadata unchanged');
}
async function desktopProof(module) {
  let d, peer, a, b;
  try {
    d = new ProcessDesktop({ endpoint: null }); peer = new ProcessDesktop({ endpoint: d.endpoint });
    assert.notEqual(d.processId, peer.processId); assert.notEqual(d.hwndBase, peer.hwndBase);
    a = await actor(module, d); b = await actor(module, peer);
    const targets = [];
    for (const wide of [false, true]) {
      const parent = b.create(wide ? b.unicode : b.klass, 0x80000000, 0, wide, 0x81);
      for (const [label, cls, style, par] of [
        ['registered hidden', wide ? b.unicode : b.klass, 0x80000000, 0],
        ['registered visible', wide ? b.unicode : b.klass, 0x90000000, 0],
        ['owned popup', wide ? b.unicode : b.klass, 0x80000000, parent],
        ['native hidden', wide ? b.builtinW : b.builtin, 0x80000000, 0],
        ['native child', wide ? b.builtinW : b.builtin, 0x40000000, parent],
        ['zero proc', wide ? b.builtinW : b.builtin, 0x80000000, 0],
      ]) {
        const h = b.create(cls, style, par, wide);
        check('owner parent/owner retained', b.api('GetWindowLongA', h, -8), par);
        if (b.renderer.windows[h]) b.renderer.windows[h].exStyle = 0xdeadbeef;
        if (label === 'zero proc') b.api('SetWindowLongA', h, -4, 0);
        targets.push({label, h, expected: 0x208});
      }
    }
    // Both class-atom creation encodings retain their explicit window bits.
    targets.push({label: 'ANSI registered atom created W', h: b.create(b.atoms.get(b.klass), 0x80000000, 0, true), expected: 0x208});
    targets.push({label: 'W registered atom created A', h: b.create(b.atoms.get(b.unicode)), expected: 0x208});
    peer.publish();
    for (const t of targets) {
      assert.equal(a.e.wnd_lookup_live(t.h), 0, 'foreign query has no local row');
      b.query('owner ' + t.label, t.h, t.expected);
      foreignQuery(a, b, 'FOREIGN ' + t.label, t.h, t.expected);
      check('owner update old', b.api('SetWindowLongW', t.h, -20, 0x40081), 0x208);
      peer.publish(); b.query('owner updated', t.h, 0x40081); foreignQuery(a, b, 'FOREIGN updated', t.h, 0x40081);
      check('owner clear old', b.api('SetWindowLongA', t.h, -20, 0), 0x40081);
      peer.publish(); b.query('owner explicit zero', t.h, 0); foreignQuery(a, b, 'FOREIGN explicit zero', t.h, 0);
      b.api('SetWindowLongA', t.h, -20, t.expected); peer.publish();
    }
    for (const wide of [false, true]) {
      const h = a.create(wide ? a.unicode : a.klass, 0x80000000, 0, wide); d.publish();
      a.query('reverse owner', h, 0x208); foreignQuery(b, a, 'FOREIGN reverse', h, 0x208);
      const target = b.create(wide ? b.unicode : b.klass, 0x80000000, 0, wide);
      const generation = b.e.wnd_lookup_generation(target);
      let observed = 0, retiredGap = 0;
      b.hooks.callback = hwnd => {
        const msg = b.rd(b.lastMessage);
        if (hwnd !== target || ![2, 0x82].includes(msg)) return;
        observed++; peer.publish(); assert(d.lookup(target));
        foreignQuery(a, b, 'FOREIGN live WM_' + msg, target, 0x208);
      };
      const windows = b.renderer.windows;
      b.renderer.windows = new Proxy(windows, {deleteProperty(object, key) {
        if (Number(key) === target && !retiredGap) {
          retiredGap++; assert.equal(b.e.wnd_lookup_retired(target), 1); assert(object[key]);
          b.nestedCall(() => b.query('local retired still projected', target, 0));
          peer.publish(); foreignQuery(a, b, 'FOREIGN retired before surface removal', target, 0);
        }
        return Reflect.deleteProperty(object, key);
      }});
      try { b.destroy(target); } finally { b.renderer.windows = windows; delete b.hooks.callback; }
      assert.equal(observed, 2); assert.equal(retiredGap, 1);
      for (const msg of [2, 0x82]) {
        assert(b.rd(b.counts + msg * 4)); for (const offset of [0, 1024]) check('own live callback ' + msg, b.rd(b.log + offset + msg * 4), 0x208);
      }
      peer.publish(); b.query('local retired', target, 0); foreignQuery(a, b, 'FOREIGN retired', target, 0);
      b.e.set_hwnd_base(target);
      const reused = b.create(wide ? b.klass : b.unicode, 0x80000000, 0, !wide, 0x81);
      assert.equal(reused, target); assert.notEqual(b.e.wnd_lookup_generation(target), generation);
      peer.publish(); b.query('owner reused opposite encoding', reused, 0x81);
      foreignQuery(a, b, 'FOREIGN reused opposite encoding', reused, 0x81);
      b.destroy(reused); peer.publish();
    }
    for (const g of [a, b]) for (const h of [0, 1, 0x10000, 0x7bad1234, 0xffffffff]) g.query('unknown/desktop policy', h, 0);
    const fake = 0x6fff0001;
    a.renderer.createWindow(fake, 0x90000000, 1, 2, 20, 20, 'surface only', 0, a.instance, a.memory);
    a.query('renderer-only', fake, 0); delete a.renderer.windows[fake];
    peer.retire();
    for (const t of targets) foreignQuery(a, b, 'FOREIGN process retired', t.h, 0);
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
      b.query('shared owner native', h, 0x208); foreignQuery(a, b, 'shared FOREIGN native', h, 0x208);
      const surface = a.renderer.windows[h]; delete a.renderer.windows[h];
      try { foreignQuery(a, b, 'shared foreign USER without surface', h, 0x208); }
      finally { if (surface) a.renderer.windows[h] = surface; }
      b.hostCtx.windowLookupLifetime = {exited: true};
      a.query('shared retired process with retained row', h, 0);
      b.hostCtx.windowLookupLifetime = {exited: false};
      b.destroy(h); a.query('shared retired HWND', h, 0);
    }
  } finally { b?.cleanup(); a?.cleanup(); }
}

// Actual NE loader, relocated far USER.452/135/136/53, no extra exports.
function win16Image() {
  const {b} = modalImage(); b.fill(0, 0x200, 0x1800);
  const c=[], relocs=[], refs=[], cases=[];
  const emit=(...v)=>c.push(...v), word=v=>emit(v&255,v>>>8&255);
  const push=v=>{emit(0x68);word(v);}, save=o=>{emit(0xa3);word(o);};
  const store=(o,v)=>{emit(0xc7,0x06);word(o);word(v);};
  const mempush=o=>{emit(0xff,0x36);word(o);};
  const api=ordinal=>{emit(0x9a);relocs.push({at:c.length,ordinal});word(0xffff);word(0);};
  emit(0x89,0x3e,0,0,0xb8);refs.push(c.length);word(0);save(0x82);emit(0x8c,0xc8);save(0x84);
  emit(0xa1,0,0);save(0x8a);store(0x96,0xc0);emit(0x8c,0xd8);save(0x98);
  emit(0x1e);push(0x80);api(57);save(2);
  const create=()=>{
    push(0);push(0x208); // dwExStyle, first Pascal argument
    emit(0x1e);push(0xc0);push(0);push(0);push(0x8000);push(0);
    push(0);push(0);push(40);push(30);push(0);push(0);mempush(0);push(0);push(0);api(452);save(4);
  };
  function operation(label,target,expected,value) {
    const o=0x200+cases.length*32; cases.push({label,o,expected});store(o+16,0x3939);
    emit(0x8b,0xc4);save(o+4);
    emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0xbd,0x4d,0x4d);
    if(target==='live')mempush(4);else push(target);push(-20);
    if(value!==undefined){push(value>>>16);push(value&65535);}
    api(value===undefined?135:136);save(o);emit(0x89,0x16);word(o+2);emit(0x8b,0xc4);save(o+6);
    for(const [op,r]of [[0x1e,8],[0x36,10],[0x3e,12],[0x2e,14]]){emit(0x89,op);word(o+r);}
  }
  operation('NULL before',0,0);create();operation('CreateWindowEx bits','live',0x208);
  operation('owner SetWindowLong previous','live',0x208,0x40081);
  operation('owner update full LONG','live',0x40081);
  operation('owner clear previous','live',0x40081,0);operation('explicit zero','live',0);
  operation('owner restore previous','live',0,0x208);
  mempush(4);api(53);save(6);operation('destroyed narrow mapping','live',0);
  for(const [from,to]of [[0x60,0x70],[0x62,0x72],[0x68,0x74],[0x6a,0x76]]){emit(0xa1);word(from);save(to);}
  create();operation('next narrow lifetime','live',0x208);mempush(4);api(53);save(8);
  operation('NULL after',0,0);store(0x7e,0x600d);emit(0xeb,0xfe);
  const proc=c.length;
  emit(0x55,0x8b,0xec,0x53,0x56,0x57);
  for(const [msg,o]of [[2,0x60],[0x82,0x68]]) {
    emit(0x81,0x7e,12);word(msg);emit(0x75);const jump=c.length;emit(0);
    emit(0xff,0x76,14);push(-20);api(135);save(o);emit(0x89,0x16);word(o+2);
    c[jump]=c.length-jump-1;assert(c[jump]<128);
  }
  emit(0xb8,1,0,0x33,0xd2,0x5f,0x5e,0x5b,0x5d,0xca,10,0);
  refs.forEach(at=>{c[at]=proc&255;c[at+1]=proc>>>8;});assert(c.length<0x1000);
  b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
  relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(1,p+4);b.writeUInt16LE(r.ordinal,p+6);});
  b.write('ExstyleQueryBridge\0',0x18c0,'ascii');return {b,cases};
}
async function win16(module) {
  const f=await bootRenderHarness({fonts:'none',prebuiltModule:module}),e=f.exports;
  try {
    const {b,cases}=win16Image();new Uint8Array(f.memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
    const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
    const long=o=>(get(o)|(get(o+2)<<16))>>>0;
    for(let i=0;i<200&&get(0x7e)!==0x600d;i++){e.clear_yield();e.run(500);}
    assert.equal(get(0x7e),0x600d,'actual NE finite completion');assert(get(2));assert(get(4));assert(get(6));assert(get(8));
    for(const t of cases){check('actual NE '+t.label,long(t.o),t.expected);
      assert.equal(get(t.o+4),get(t.o+6),'Pascal cleanup');
      assert.deepEqual([8,10,12,14].map(i=>get(t.o+i)),[0x5a5a,0x6b6b,0x7c7c,0x4d4d],'nonvolatiles');
      assert.equal(get(t.o+16),0x3939,'output guard');}
    assert.deepEqual([0x70,0x74,0x60,0x68].map(long),[0x208,0x208,0x208,0x208],
      'EXSTYLE still live inside actual far destruction callbacks');
    assert.equal(Object.keys(f.renderer.windows).length,0);assert.equal(e.get_sync_msg_depth(),0);
    console.log(JSON.stringify({win16:true,cases:cases.length,cleanup:true}));
  }finally{f.hostCtx.stopAudio?.();}
}

if (require.main === module) (async () => {
  const bytes = process.env.WINE_TEST_WASM ? fs.readFileSync(process.env.WINE_TEST_WASM) : require('./compile-src').compileSrcWasm();
  console.log('module SHA256=' + hash(bytes)); const module = new WebAssembly.Module(bytes);
  await desktopProof(module); await sharedRendererProof(module); await win16(module);
  console.log(JSON.stringify({passed, failed})); assert.equal(failed, 0, 'public GetWindowLongA/W EXSTYLE foreign desktop');
})().catch(error => {console.error(error.stack || error); process.exitCode = 1;});
