'use strict';

// Win98 guest visual class handles compatibility: full canonical module, public PE imports and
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
const fields = [
  { index: -12, selector: 26, row: 'classCursor', offset: 24, load: 'LoadCursor', first: 32512, second: 32514 },
  { index: -14, selector: 27, row: 'classIcon', offset: 20, load: 'LoadIcon', first: 32512, second: 32513 },
  // Selector 28 stays unallocated: the local small-icon getter is unsupported.
  { index: -34, selector: 28, row: 'classIconSm', offset: 44, load: 'LoadIcon', first: 32514, second: 32515 },
];
let field;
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
        // Negative control disables only foreign visual handle transport.
        return Number(process.env.CLASS_VISUAL_DESKTOP_NEGATIVE) === field.selector && p === field.selector ? 0 : value;
      };
    } });
  const { exports: e, memory, hostCtx, host } = f;
  assert.equal(memory.buffer.byteLength, 512 * 1024 * 1024, 'one weighted guest slot');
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
    const saved = { ebx: 0x12347278, ebp: 0x23472789, esi: 0x3472789a, edi: 0x456789ab };
    for (const [r, v] of Object.entries(saved)) e['set_' + r](v);
    e.set_esp(stack); e.set_eip(entry); e.clear_yield();
    try { for (let i = 0; i < 128 && e.get_eip() && !e.get_yield_reason(); i++) e.run(2048); }
    catch (error) { poisoned = true; throw error; }
    if (e.get_eip() || e.get_yield_reason()) { poisoned = true; throw Error('guest failed: EIP=' + e.get_eip() + ' yield=' + e.get_yield_reason()); }
    assert.equal(e.get_esp(), stack + 8 + args.length * 4, 'stdcall + guest continuation');
    assert.equal(rd(continued), old + 1, 'continuation once');
    for (const [r, v] of Object.entries(saved)) assert.equal(e['get_' + r]() >>> 0, v, r);
    assert.equal(e.get_sync_msg_depth(), 0);
    if ([entries.GetClassLongA, entries.GetClassLongW].includes(entry)) assert.deepEqual(read(stack, 4096), upper, 'query frame unchanged');
    assert(read(stackBase, 4096).every(b => b === 0xa5), 'lower stack guard');
    assert(read(stack + 8 + args.length * 4, 4096 - 8 - args.length * 4).every(b => b === 0xa5), 'upper guard');
    calls++; return e.get_eax() >>> 0;
  }
  const image = call(rd(iat('GetModuleHandleA')), 0); assert(image);
  const user = call(rd(iat('GetModuleHandleA')), str('user32.dll')); assert(user);
  const kernel = call(rd(iat('GetModuleHandleA')), str('kernel32.dll')); assert(kernel);
  const modules = [image, user, kernel];
  for (const name of ['RegisterClassA', 'RegisterClassW', 'RegisterClassExA', 'RegisterClassExW', 'LoadCursorA', 'LoadCursorW', 'LoadIconA', 'LoadIconW', 'UnregisterClassA', 'UnregisterClassW',
    'CreateWindowExA', 'CreateWindowExW', 'DestroyWindow', 'EnableWindow', 'SetWindowLongA',
    'SetWindowLongW', 'SetClassLongA', 'SetClassLongW', 'GetParent', 'GetWindow', 'GetClassLongA', 'GetClassLongW', 'GetWindowThreadProcessId',
    'CreateMenu', 'DestroyMenu']) {
    entries[name] = call(rd(iat('GetProcAddress')), user, str(name)); assert(entries[name], name);
  }
  const api = (name, ...args) => call(entries[name], ...args);
  const stockHandle = api(field.load+'A', 0, field.first), stockWide = api(field.load+'W', 0, field.second);
  assert(stockHandle); assert(stockWide);
  const log = alloc(2048), counts = alloc(1024); put(log, Buffer.alloc(2048)); put(counts, Buffer.alloc(1024));
  // A real guest WNDPROC queries visual class handles during every message. The independent
  // thread/process query supplies a synchronous observation seam after that query.
  const lastMessage = alloc(4); wr(lastMessage, 0);
  const proc = code([0x55,0x89,0xe5,0x8b,0x4d,12,0x89,0x0d,...u32(lastMessage),
    0x68,...u32(field.index),0xff,0x75,8,0xb8,...u32(entries.GetClassLongA),0xff,0xd0,
    0x8b,0x4d,12,0x81,0xe1,255,0,0,0,0x89,0x04,0x8d,...u32(log),
    0x68,...u32(field.index),0xff,0x75,8,0xb8,...u32(entries.GetClassLongW),0xff,0xd0,
    0x8b,0x4d,12,0x81,0xe1,255,0,0,0,0x89,0x04,0x8d,...u32(log+1024),
    0xff,0x04,0x8d,...u32(counts),
    0x6a,0,0xff,0x75,8,
    0xb8,...u32(entries.GetWindowThreadProcessId),0xff,0xd0,
    0xb8,1,0,0,0,0x5d,0xc2,16,0]);
  const atoms = new Map(), records = new Map();
  let registration = 0;
  function register(wide, value = wide ? stockWide : stockHandle, extended = wide || field.index === -34) {
    const style = wide ? 0x208 : 0x2b;
    const name = str((wide ? 'Unicode\u03a9\u4e2d3472' : 'VisualDesktop3472') + (++registration), wide);
    const wc = alloc(extended ? 48 : 40), shift = extended ? 4 : 0;
    put(wc, Buffer.alloc(extended ? 48 : 40));
    if (extended) wr(wc, 48);
    wr(wc+shift, style); wr(wc+shift+4, proc); wr(wc+shift+12, 16); wr(wc+shift+16, image); wr(wc+shift+36, name);
    // Values come only from supported stock LoadCursor/LoadIcon identifiers.
    if (field.index !== -34) wr(wc+shift+field.offset, value);
    else if (extended) wr(wc+44, value);
    const expected = field.index === -34 ? 0 : value;
    const atom = api('RegisterClass'+(extended?'Ex':'')+(wide?'W':'A'), wc); assert(atom);
    atoms.set(name, atom); records.set(name, {wc, style, value: expected, inputValue: value, registeredOffset: field.index === -34 ? 44 : shift+field.offset, extended});
    classes.push([name, wide]); return name;
  }
  const klass=register(false), unicode=register(true), stockA=register(false,0,false), stockW=register(true,0,true),
    builtin=str('STATIC'), builtinW=str('STATIC',true), title=str('Visual handles');
  function create(cls = klass, style = 0x80000000, parent = 0, wide = false, id = 0, instance = image) {
    const h = api('CreateWindowEx' + (wide ? 'W' : 'A'), 0, cls, wide ? str('hidden \u03a9', true) : title,
      style, 31, 47, 80, 60, parent, id, instance, 0);
    assert(h); assert.equal(e.wnd_lookup_live(h), 1); live.add(h); return h;
  }
  const state = () => JSON.stringify({
    regions: ['CLASS_RECORDS', 'WND_CLASS_CURSOR_TABLE', 'WND_CLASS_ICON_TABLE', 'ICON_TABLE', 'CLASS_EXTRA_TABLE', 'WND_CLASS_SLOT_TABLE', 'WND_RECORDS', 'WND_LOOKUP_RETIRED', 'WND_LOOKUP_GENERATIONS', 'WINDOW_UNICODE_TABLE', 'WND_HINSTANCE_TABLE', 'CONTROL_TABLE', 'OWNER_TABLE', 'TIMER_TABLE', 'THREAD_MSG_QUEUES', 'LOCAL_POST_QUEUES', 'WINDOW_EXTRA_TABLE', 'PAINT_FLAGS', 'NC_FLAGS', 'UPDATE_RECT', 'UPDATE_FLAGS'].map(n =>
      hash(Buffer.from(memory.buffer, BASE[n], REGIONS[n].size))),
    callbacks: hash(read(log, 2048)), counts: hash(read(counts, 1024)),
    windows: Object.values(renderer.windows).map(w => [w.hwnd, w.style, w.enabled, w.visible, w.zOrder]),
    focus: e.get_focus_hwnd(), capture: e.get_capture_hwnd(), main: e.get_main_hwnd(), quit: e.get_quit_flag(), lastError: e.test_get_last_error(),
    input: renderer.inputQueue, foreground: renderer._foregroundWindow?.hwnd || 0,
  });
  function query(label, h, expected) {
    const before = state(); trace.length = 0;
    if (e.wnd_lookup_live(h) && e.class_long_get) check(label+' owner class-record lookup', e.class_long_get(h, field.index) >>> 0, expected);
    for (const suffix of ['A','W']) check(label + ' GetClassLong'+suffix, api('GetClassLong'+suffix, h, field.index), expected);
    assert.equal(state(), before, 'visual handle query has no mutation');
    if (e.wnd_lookup_live(h) || e.wnd_lookup_retired(h) || !h)
      assert.deepEqual(trace, [], 'local/retired/NULL never consult foreign authority');
    else if (field.index===-34) assert.deepEqual(trace, [], 'unsupported small-icon never consults foreign authority');
    else if (trace.length)
      assert.deepEqual(trace, [[h >>> 0, field.selector], [h >>> 0, field.selector]], 'foreign query uses only visual handle authority');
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
    for (const [p, wide] of classes) assert(api('UnregisterClass' + (wide ? 'W' : 'A'), p, image));
    for (const [p, b] of images) assert.deepEqual(read(p, b.length), b, 'code canaries');
    for (const p of allocations.reverse()) e.guest_free(p);
    hostCtx.windowLookupLifetime = { exited: true }; hostCtx.stopAudio?.();
    assert([...live].every(h => !e.wnd_lookup_live(h)), 'all owned windows retired');
  }
  return { ...f, renderer, e, api, create, destroy, query, cleanup, klass, unicode, stockA, stockW, atoms, records, builtin, builtinW, live, hooks, nestedCall, lastMessage,
    log, counts, rd, trace, state, modules, image, stockHandle, stockWide, calls: () => calls };
}


// Expectations retain the exact public load result written into registration metadata.
// The observer never reads the owner's class record to manufacture its oracle.
function foreignQuery(observer, owner, label, h, expected) {
  const before=owner.state(); observer.query(label,h,expected);
  assert.equal(owner.state(),before,'foreign getter leaves owner unchanged');
}
function otherFields(a,h) {
  const before=a.state(),trace=a.trace; trace.length=0;
  const values=[-26,-10,-24,-20,-18,-16,-8,0,4].map(index=>
    ['A','W'].map(suffix=>a.api('GetClassLong'+suffix,h,index)));
  assert.equal(a.state(),before,'other class queries read only');
  assert.deepEqual(trace,[22,22,25,25,30,30,29,29,32,32].map(p=>[h>>>0,p]),'supported foreign class fields retain their distinct selectors'); return values;
}
async function matrix(a,b,publish,lookup,label) {
  const root=b.create(),isolated=b.create();publish();
  for(const wide of [false,true])for(const kind of ['custom hidden','custom visible','custom zero handles','native hidden','native visible','zero proc']) {
    const custom=kind.startsWith('custom')||kind==='zero proc';
    const cls=kind==='custom zero handles'?(wide?b.stockW:b.stockA):custom?(wide?b.unicode:b.klass):(wide?b.builtinW:b.builtin);
    const style=kind.endsWith('visible')?0x50000000:0x40000000;
    const h=b.create(cls,style,root,wide),sibling=b.create(cls,0x40000000,root,wide);
    if(kind==='zero proc')b.api('SetWindowLongA',h,-4,0);
    let expected=custom?b.records.get(cls).value:b.api('GetClassLongA',h,field.index);
    if(custom) {
      const record=b.records.get(cls);
      if(record.extended || field.index!==-34) check('independent literal registration record', b.rd(record.wc+record.registeredOffset), record.inputValue);
    }
    b.query('owner independent supported class value',h,expected);b.query('owner sibling class value',sibling,expected);
    publish();assert.equal(a.e.wnd_lookup_live(h),0,'genuine foreign HWND');
    const fields=otherFields(a,h);
    for(const target of [h,sibling]) {
      const row=lookup?.(target);if(row&&b.e.class_long_get&&Object.hasOwn(row,field.row))check('published authoritative '+field.row,row[field.row]>>>0,expected);
      foreignQuery(a,b,label+' FOREIGN '+kind+' '+wide,target,expected);
    }
    if(custom && field.index !== -34) {
      // SetClassLong mutates one class; both existing siblings see it.
      for(const [suffix,changed]of [['A',b.stockWide],['W',b.stockHandle],['A',0]]) {
        check('SetClassLong old visual handle',b.api('SetClassLong'+suffix,h,field.index,changed),expected);
        expected=changed;
        b.query('owner changed sibling',sibling,expected);publish();
        foreignQuery(a,b,label+' FOREIGN updated class',h,expected);
        foreignQuery(a,b,label+' FOREIGN updated sibling',sibling,expected);
      }
      b.api('SetClassLongA',sibling,field.index,b.records.get(cls).value);publish();
    }else if (!custom) {
      const surface=b.renderer.windows[h];delete b.renderer.windows[h];
      try{publish();foreignQuery(a,b,label+' FOREIGN native without surface',h,expected);}
      finally{if(surface)b.renderer.windows[h]=surface;publish();}
    }
    if(custom && field.index===-34) {
      check('unsupported small-icon setter unchanged',b.api('SetClassLongA',h,-34,b.stockHandle),0);
      b.query('unsupported small-icon owner remains zero',h,0); publish();
      foreignQuery(a,b,label+' unsupported small-icon remains zero',h,0);
    }
    assert.deepEqual(otherFields(a,h),fields,'other GCL fields preserved');
    b.destroy(h);publish();b.query('local retired',h,0);foreignQuery(a,b,label+' retired',h,0);
    b.destroy(sibling);publish();
  }
  for(const wide of [false,true]) {
    const expected=b.records.get(wide?b.unicode:b.klass).value;
    const target=b.create(wide?b.unicode:b.klass,0x40000000,root,wide),generation=b.e.wnd_lookup_generation(target);
    publish();let observed=0,retiredGap=0;
    b.hooks.callback=hwnd=>{
      const msg=b.rd(b.lastMessage);if(hwnd!==target||![2,0x82].includes(msg))return;
      observed++;publish();foreignQuery(a,b,label+' FOREIGN live destruction '+msg,target,expected);
    };
    const windows=b.renderer.windows;
    b.renderer.windows=new Proxy(windows,{deleteProperty(object,key){
      if(Number(key)===target&&!retiredGap){retiredGap++;assert.equal(b.e.wnd_lookup_retired(target),1);
        b.nestedCall(()=>b.query('local retired before surface removal',target,0));
        publish();foreignQuery(a,b,label+' FOREIGN retired before surface removal',target,0);}
      return Reflect.deleteProperty(object,key);
    }});
    try{b.destroy(target);}finally{b.renderer.windows=windows;delete b.hooks.callback;}
    assert.equal(observed,2);assert.equal(retiredGap,1);
    for(const msg of [2,0x82])for(const offset of [0,1024])check('owner live A/W callback '+msg,b.rd(b.log+offset+msg*4),expected);
    publish();foreignQuery(a,b,label+' destroyed',target,0);
    b.e.set_hwnd_base(target);const reused=b.create(wide?b.klass:b.unicode,0x40000000,root,!wide);
    assert.equal(reused,target);assert.notEqual(b.e.wnd_lookup_generation(target),generation);
    publish();foreignQuery(a,b,label+' FOREIGN reuse new class',reused,b.records.get(wide?b.klass:b.unicode).value);
    b.destroy(reused);publish();
  }
  const reverse=a.create();publish();foreignQuery(b,a,label+' FOREIGN reverse',reverse,a.records.get(a.klass).value);
  for(const g of [a,b]) {
    g.query('local NULL policy retained',0,g.api('GetClassLongA',0,field.index));
    for(const h of [1,0x10000,0x7bad1234,0xffffffff])g.query('unknown/desktop policy',h,0);
  }
  return isolated;
}
async function desktopProof(module) {
  let d,peer,a,b;
  try {
    d=new ProcessDesktop({endpoint:null});peer=new ProcessDesktop({endpoint:d.endpoint});
    assert.notEqual(d.processId,peer.processId);assert.notEqual(d.hwndBase,peer.hwndBase);
    a=await actor(module,d);b=await actor(module,peer);
    const isolated=await matrix(a,b,()=>{d.publish();peer.publish();},h=>d.lookup(h),'socket');
    peer.retire();foreignQuery(a,b,'FOREIGN process retired',isolated,0);
    console.log(JSON.stringify({desktop:true,clients:2,workerSocket:true,calls:[a.calls(),b.calls()],passed,failed}));
  } finally {
    try{await peer?.close();b?.cleanup();a?.cleanup();}finally{await d?.close();}
    if(d?.directory)assert(!fs.existsSync(d.directory));
  }
}
async function sharedRendererProof(module) {
  let a,b;
  try {
    a=await actor(module);b=await actor(module,null,a.renderer);
    a.e.set_hwnd_base(0x30001);b.e.set_hwnd_base(0x40001);
    const isolated=await matrix(a,b,()=>{},null,'shared');
    b.hostCtx.windowLookupLifetime={exited:true};a.query('shared retired process with retained row',isolated,0);
    b.hostCtx.windowLookupLifetime={exited:false};
    const hostOnly=b.host.create_window(0x81234727,0x80cf0000,4,8,90,70,0,0,0);
    assert(hostOnly);assert.equal(b.e.wnd_lookup_live(hostOnly),0);
    try{a.query('host-only record lacks USER visual handle authority',hostOnly,0);}finally{b.host.destroy_window(hostOnly);}
  }finally{b?.cleanup();a?.cleanup();}
}
if(require.main===module)(async()=>{
  const bytes=process.env.WINE_TEST_WASM?fs.readFileSync(process.env.WINE_TEST_WASM):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+hash(bytes));const module=new WebAssembly.Module(bytes);
  for (field of fields) {
    const before={passed,failed};
    await desktopProof(module);await sharedRendererProof(module);
    console.log(JSON.stringify({field:field.row,passed:passed-before.passed,failed:failed-before.failed}));
  }
  console.log(JSON.stringify({passed,failed}));assert.equal(failed,0,'public visual class handles foreign desktop');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
