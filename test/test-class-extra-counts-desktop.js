'use strict';

// Win98 guest named GetClassLong API batch: full canonical module, public PE imports and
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
const fields = { '-18': {passed:0, failed:0}, '-20': {passed:0, failed:0} };
// Every implemented named field, plus explicit unsupported-policy controls.
// Procedure/menu values stay process-local; no foreign pointer translation.
const namedFields = [-26, -24, -16, -14, -12, -10, -8, -32, -34, -36];
const selectors = { '-26':22, '-10':25, '-12':26, '-14':27, '-18':29, '-20':30, '-16':32 };
for (const index of namedFields) fields[index] = {passed:0, failed:0};
function check(label, actual, expected) {
  const field = fields[label.split(' ').at(-1)];
  if (field) field[actual === expected ? 'passed' : 'failed']++;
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
        // Negative control disables only foreign class extra count transport.
        return Number(process.env.CLASS_EXTRA_COUNTS_DESKTOP_NEGATIVE) === p && [29,30,32].includes(p) ? 0 : value;
      };
    } });
  const { exports: e, memory, hostCtx, host } = f;
  assert.equal(memory.buffer.byteLength, 512 * 1024 * 1024, 'one weighted guest slot');
  const renderer = hostCtx.renderer;
  hostCtx.instance = f.instance; hostCtx.wasmMemory = memory;
  if (desktop) { e.set_hwnd_base(desktop.hwndBase); e.set_process_id(desktop.processId); }
  const pe = makeFixture(); new Uint8Array(memory.buffer).set(pe, e.get_staging());
  checkLoadPeEntry(e.load_pe(pe.length)); e.set_api_log(0);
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
    const saved = { ebx: 0x12346878, ebp: 0x23468789, esi: 0x3468789a, edi: 0x456789ab };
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
  const gdi = call(rd(iat('GetModuleHandleA')), str('gdi32.dll')); assert(gdi);
  const stockProc = call(rd(iat('GetProcAddress')), gdi, str('GetStockObject')); assert(stockProc);
  const stockBrush = call(stockProc, 4); assert(stockBrush, 'BLACK_BRUSH supported');
  const modules = [image, user, kernel, gdi];
  for (const name of ['GetClassInfoA', 'GetClassInfoW', 'RegisterClassA', 'RegisterClassW', 'UnregisterClassA', 'UnregisterClassW',
    'CreateWindowExA', 'CreateWindowExW', 'DestroyWindow', 'EnableWindow', 'SetWindowLongA',
    'SetWindowLongW', 'SetClassLongA', 'SetClassLongW', 'GetParent', 'GetWindow', 'GetClassLongA', 'GetClassLongW', 'GetWindowThreadProcessId',
    'CreateMenu', 'DestroyMenu', 'LoadCursorA', 'LoadCursorW', 'LoadIconA', 'LoadIconW', 'GetWindowLongA']) {
    entries[name] = call(rd(iat('GetProcAddress')), user, str(name)); assert(entries[name], name);
  }
  const api = (name, ...args) => call(entries[name], ...args);
  const cursor=api('LoadCursorA',0,32512), icon=api('LoadIconW',0,32513);
  assert(cursor); assert(icon);
  const callbackFields=[-18,-20,...namedFields];
  const logBytes=callbackFields.length*2*1024;
  const log = alloc(logBytes), counts = alloc(1024); put(log, Buffer.alloc(logBytes)); put(counts, Buffer.alloc(1024));
  const lastMessage = alloc(4); wr(lastMessage, 0);
  // Literal named-index A/W queries in a real guest WNDPROC, including live destruction.
  const procBytes = [0x55,0x89,0xe5,0x8b,0x4d,12,0x89,0x0d,...u32(lastMessage)];
  for (const [slot,[index,suffix]] of callbackFields.flatMap(index=>['A','W'].map(suffix=>[index,suffix])).entries())
    procBytes.push(0x6a,index&255,0xff,0x75,8,0xb8,...u32(entries['GetClassLong'+suffix]),0xff,0xd0,
      0x8b,0x4d,12,0x81,0xe1,255,0,0,0,0x89,0x04,0x8d,...u32(log+slot*1024));
  procBytes.push(0xff,0x04,0x8d,...u32(counts),0x6a,0,0xff,0x75,8,
    0xb8,...u32(entries.GetWindowThreadProcessId),0xff,0xd0,0xb8,1,0,0,0,0x5d,0xc2,16,0);
  const proc=code(procBytes), atoms=new Map(), records=new Map(), windowClasses=new Map();
  const zeroNamed=Object.fromEntries(namedFields.map(index=>[index,0]));
  function register(wide, windowExtra, classExtra, instance=image) {
    const name=str((wide?'CountΩ中3476':'Count3476')+windowExtra+'x'+classExtra+'i'+instance,wide),wc=alloc(40);
    const empty=windowExtra===0&&classExtra===0;
    const named={...zeroNamed,'-26':empty?0:0x2b,'-24':proc,'-16':instance,
      '-14':empty?0:icon,'-12':empty?0:cursor,'-10':empty?0:6,'-8':instance===user?325:0};
    put(wc,Buffer.alloc(40)); wr(wc,named[-26]);wr(wc+4,proc);wr(wc+8,classExtra);wr(wc+12,windowExtra);wr(wc+16,instance);
    wr(wc+20,named[-14]);wr(wc+24,named[-12]);wr(wc+28,named[-10]);wr(wc+32,named[-8]);wr(wc+36,name);
    const atom=api('RegisterClass'+(wide?'W':'A'),wc);assert(atom);
    atoms.set(name,atom);records.set(name,{wc,windowExtra,classExtra,instance,named});classes.push([name,wide,instance]);return name;
  }
  // Small supported reservations, below the existing dialog heuristic threshold.
  const klass=register(false,28,16),unicode=register(true,12,8),zero=register(false,0,0,0),
    alternate=register(true,4,12,user),builtin=str('STATIC'),builtinW=str('STATIC',true),title=str('Count desktop');
  function create(cls=klass,style=0x80000000,parent=0,wide=false,id=0,instance=records.get(cls)?.instance??image) {
    const h=api('CreateWindowEx'+(wide?'W':'A'),0,cls,wide?str('hidden Ω',true):title,
      style,31,47,80,60,parent,id,instance,0);assert(h);assert.equal(e.wnd_lookup_live(h),1);live.add(h);
    windowClasses.set(h,records.get(cls)?.named||zeroNamed);return h;
  }
  function registration(cls) {
    const r=records.get(cls);assert(r);
    check('registration cbWndExtra',rd(r.wc+12),r.windowExtra);check('registration cbClsExtra',rd(r.wc+8),r.classExtra);
    for(const suffix of ['A','W']) {
      const output=alloc(48);put(output,Buffer.alloc(48,0xa5));
      check('GetClassInfo'+suffix+' owner record',api('GetClassInfo'+suffix,r.instance,atoms.get(cls),output),1);
      check('GetClassInfo'+suffix+' cbWndExtra',rd(output+12),r.windowExtra);
      check('GetClassInfo'+suffix+' cbClsExtra',rd(output+8),r.classExtra);
      for(const [index,offset] of [[-26,0],[-24,4],[-16,16],[-14,20],[-12,24],[-10,28],[-8,32]])
        check('GetClassInfo'+suffix+' independent field '+index,rd(output+offset),r.named[index]);
      assert(read(output+40,8).every(v=>v===0xa5),'GetClassInfo guard');
    }
    return [r.windowExtra,r.classExtra];
  }
  const state = () => JSON.stringify({
    regions: ['CLASS_RECORDS', 'WND_CLASS_SLOT_TABLE', 'WND_RECORDS', 'WND_LOOKUP_RETIRED', 'WND_LOOKUP_GENERATIONS', 'WINDOW_UNICODE_TABLE', 'WND_HINSTANCE_TABLE', 'CONTROL_TABLE', 'OWNER_TABLE', 'TIMER_TABLE', 'THREAD_MSG_QUEUES', 'LOCAL_POST_QUEUES', 'PAINT_FLAGS', 'NC_FLAGS', 'UPDATE_RECT', 'UPDATE_FLAGS'].map(n =>
      hash(Buffer.from(memory.buffer, BASE[n], REGIONS[n].size))),
    callbacks: hash(read(log, logBytes)), counts: hash(read(counts, 1024)),
    windows: Object.values(renderer.windows).map(w => [w.hwnd, w.style, w.enabled, w.visible, w.zOrder]),
    focus: e.get_focus_hwnd(), capture: e.get_capture_hwnd(), main: e.get_main_hwnd(), quit: e.get_quit_flag(), lastError: e.test_get_last_error(),
    input: renderer.inputQueue, foreground: renderer._foregroundWindow?.hwnd || 0,
  });
  const named = h => e.wnd_lookup_live(h) ? windowClasses.get(h)||zeroNamed : zeroNamed;
  function query(label,h,expected,expectedNamed=named(h)) {
    const before=state();trace.length=0;
    for(const [index,count] of [[-18,expected[0]],[-20,expected[1]]]) {
      if(e.wnd_lookup_live(h))check(label+' owner class-record '+index,e.class_long_get(h,index)>>>0,count);
      for(const suffix of ['A','W'])check(label+' GetClassLong'+suffix+' '+index,api('GetClassLong'+suffix,h,index),count);
    }
    for(const index of namedFields) {
      // Foreign procedure/menu retrieval has no existing cross-process contract.
      const value=h!==0&&!e.wnd_lookup_live(h)&&[-24,-8].includes(index)?0:expectedNamed[index];
      for(const suffix of ['A','W'])check(label+' GetClassLong'+suffix+' '+index,api('GetClassLong'+suffix,h,index),value);
    }
    assert.equal(state(),before,'count queries are read only');
    if(e.wnd_lookup_live(h)||e.wnd_lookup_retired(h)||!h)assert.deepEqual(trace,[],'local/retired/NULL stay local');
    else check(label+' exact foreign scalar selectors',JSON.stringify(trace),JSON.stringify(
      [-18,-20,...namedFields].filter(i=>selectors[i]).flatMap(i=>[[h>>>0,selectors[i]],[h>>>0,selectors[i]]])));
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
    for (const [p, wide, instance] of classes) assert(api('UnregisterClass' + (wide ? 'W' : 'A'), p, instance));
    for (const [p, b] of images) assert.deepEqual(read(p, b.length), b, 'code canaries');
    for (const p of allocations.reverse()) e.guest_free(p);
    hostCtx.windowLookupLifetime = { exited: true }; hostCtx.stopAudio?.();
    assert([...live].every(h => !e.wnd_lookup_live(h)), 'all owned windows retired');
  }
  return { ...f, renderer, e, api, create, destroy, query, cleanup, klass, unicode, zero, alternate, registration, atoms, records, builtin, builtinW, live, hooks, nestedCall, lastMessage,
    log, counts, rd, trace, state, modules, image, stockBrush, named, callbackFields, calls: () => calls };
}


// Foreign expected values are literal registration counts, never extra storage.
function foreignQuery(observer,owner,label,h,expected,active=true) {
  const before=owner.state();observer.query(label,h,expected,
    active?owner.named(h):Object.fromEntries(namedFields.map(index=>[index,0])));
  assert.equal(owner.state(),before,'owner read only');
}
async function matrix(a,b,publish,lookup,label) {
  const root=b.create(),isolated=b.create();publish();
  for(const [wide,cls,expected] of [[false,b.klass,[28,16]],[true,b.unicode,[12,8]],
      [false,b.zero,[0,0]],[true,b.alternate,[4,12]]]) {
    assert.deepEqual(b.registration(cls),expected,'independent registration oracle');
    for(const kind of ['hidden','visible','zero proc']) {
      const classModule=b.records.get(cls).instance;
      const windowModule=classModule===b.image?b.modules[1]:b.image;
      const h=b.create(cls,kind==='visible'?0x50000000:0x40000000,root,wide,0,
        kind==='visible'?windowModule:classModule),sibling=b.create(cls,0x40000000,root,wide);
      if(kind==='zero proc')b.api('SetWindowLongA',h,-4,0);
      if(kind==='visible') {
        check('independent creation window instance',b.api('GetWindowLongA',h,-6),windowModule);
        assert.notEqual(windowModule,b.records.get(cls).named[-16],'class module oracle differs from window instance');
      }
      b.query('owner '+kind,h,expected);b.query('owner shared-class sibling',sibling,expected);publish();
      assert.equal(a.e.wnd_lookup_live(h),0,'genuine foreign handle');
      for(const target of [h,sibling]) {
        const row=lookup?.(target);
        if(row&&Object.hasOwn(row,'classWindowExtra'))check('published window count',row.classWindowExtra,expected[0]);
        if(row&&Object.hasOwn(row,'classClassExtra'))check('published class count',row.classClassExtra,expected[1]);
        if(row&&Object.hasOwn(row,'classModule'))check('published class module',row.classModule,b.records.get(cls).named[-16]);
        foreignQuery(a,b,label+' FOREIGN '+kind,target,expected);
      }
      b.destroy(h);publish();b.query('local retired',h,[0,0]);foreignQuery(a,b,'retired',h,[0,0]);
      foreignQuery(a,b,label+' FOREIGN surviving class sibling',sibling,expected);b.destroy(sibling);publish();
    }
  }
  for(const wide of [false,true]) {
    const h=b.create(wide?b.builtinW:b.builtin,0x40000000,root,wide);
    // Native STATIC class has zero registered extra counts in the existing model.
    b.query('native owner',h,[0,0]);publish();foreignQuery(a,b,label+' FOREIGN native',h,[0,0]);
    const surface=b.renderer.windows[h];delete b.renderer.windows[h];
    try{publish();foreignQuery(a,b,label+' FOREIGN native without surface',h,[0,0]);}
    finally{if(surface)b.renderer.windows[h]=surface;publish();}
    b.destroy(h);publish();
  }
  for(const wide of [false,true]) {
    const expected=wide?[12,8]:[28,16],target=b.create(wide?b.unicode:b.klass,0x40000000,root,wide),generation=b.e.wnd_lookup_generation(target);
    const callbackNamed=b.named(target);
    publish();let observed=0,retiredGap=0;
    b.hooks.callback=hwnd=>{const msg=b.rd(b.lastMessage);if(hwnd!==target||![2,0x82].includes(msg))return;
      observed++;publish();foreignQuery(a,b,label+' FOREIGN live destruction '+msg,target,expected);};
    const windows=b.renderer.windows;
    b.renderer.windows=new Proxy(windows,{deleteProperty(object,key){
      if(Number(key)===target&&!retiredGap){retiredGap++;assert.equal(b.e.wnd_lookup_retired(target),1);
        b.nestedCall(()=>b.query('local retired before surface removal',target,[0,0]));
        publish();foreignQuery(a,b,'retired before surface removal',target,[0,0]);}
      return Reflect.deleteProperty(object,key);}});
    try{b.destroy(target);}finally{b.renderer.windows=windows;delete b.hooks.callback;}
    assert.equal(observed,2);assert.equal(retiredGap,1);
    for(const msg of [2,0x82])for(const [slot,count] of [[0,expected[0]],[1,expected[0]],[2,expected[1]],[3,expected[1]]])
      check('owner live A/W callback '+msg,b.rd(b.log+slot*1024+msg*4),count);
    for(const msg of [2,0x82])for(const [at,index] of b.callbackFields.entries()) {
      if([-18,-20].includes(index))continue;
      for(const suffix of [0,1])check('owner live named callback '+msg+' '+index,
        b.rd(b.log+(at*2+suffix)*1024+msg*4),callbackNamed[index]);
    }
    publish();foreignQuery(a,b,'destroyed',target,[0,0]);b.e.set_hwnd_base(target);
    const reused=b.create(wide?b.klass:b.unicode,0x40000000,root,!wide);
    assert.equal(reused,target);assert.notEqual(b.e.wnd_lookup_generation(target),generation);
    publish();foreignQuery(a,b,label+' FOREIGN reuse new class',reused,wide?[28,16]:[12,8]);b.destroy(reused);publish();
  }
  const reverse=a.create();publish();foreignQuery(b,a,label+' FOREIGN reverse',reverse,[28,16]);
  for(const g of [a,b]) {
    g.query('local NULL policy retained',0,[-18,-20].map(index=>g.api('GetClassLongA',0,index)),
      Object.fromEntries(namedFields.map(index=>[index,g.api('GetClassLongA',0,index)])));
    for(const h of [1,0x10000,0x7bad1234,0xffffffff])g.query('unknown/desktop policy',h,[0,0]);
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
    peer.retire();foreignQuery(a,b,'FOREIGN process retired',isolated,[0,0],false);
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
    b.hostCtx.windowLookupLifetime={exited:true};a.query('shared retired process with retained row',isolated,[0,0]);
    b.hostCtx.windowLookupLifetime={exited:false};
    const hostOnly=b.host.create_window(0x81234687,0x80cf0000,4,8,90,70,0,0,0);
    assert(hostOnly);assert.equal(b.e.wnd_lookup_live(hostOnly),0);
    try{a.query('host-only record lacks USER class extra count authority',hostOnly,[0,0]);}finally{b.host.destroy_window(hostOnly);}
  }finally{b?.cleanup();a?.cleanup();}
}
if(require.main===module)(async()=>{
  const bytes=process.env.WINE_TEST_WASM?fs.readFileSync(process.env.WINE_TEST_WASM):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+hash(bytes));const module=new WebAssembly.Module(bytes);
  if(!process.argv.includes('--shared-only'))await desktopProof(module);if(!process.argv.includes('--desktop-only'))await sharedRendererProof(module);
  console.log(JSON.stringify({passed,failed,fields}));assert.equal(failed,0,'public named GetClassLong foreign desktop');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
