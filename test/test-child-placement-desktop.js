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
        // Negative control disables only foreign child-coordinate admission.
        return process.env.CHILD_PLACEMENT_NEGATIVE === '1' && p === 12 ? 0 : value;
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
    const direct = entry === entries.MoveWindow;
    put(stackBase, Buffer.alloc(16384, 0xa5)); wr(stack, direct ? 0 : continuation);
    args.forEach((v, i) => wr(stack + 4 + i * 4, v)); wr(stack + 4 + args.length * 4, 0);
    const upper = read(stack, 4096), old = rd(continued);
    const saved = { ebx: 0x12345678, ebp: 0x23456789, esi: 0x3456789a, edi: 0x456789ab };
    for (const [r, v] of Object.entries(saved)) e['set_' + r](v);
    e.set_esp(stack); e.set_eip(entry); e.clear_yield();
    for (let i = 0; i < 128 && e.get_eip() && !e.get_yield_reason(); i++) e.run(2048);
    if (e.get_eip() || e.get_yield_reason()) { poisoned = true; throw Error('guest failed: EIP=' + e.get_eip() + ' yield=' + e.get_yield_reason()); }
    assert.equal(e.get_esp(), stack + (direct ? 4 : 8) + args.length * 4, 'stdcall + guest continuation');
    assert.equal(rd(continued), old + (direct ? 0 : 1), 'continuation once');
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
    'HeapCreate', 'HeapAlloc', 'HeapFree', 'HeapDestroy', 'VirtualFree', 'GetWindowLongA', 'GetWindowThreadProcessId', 'ShowWindow', 'GetWindowPlacement', 'IsIconic', 'IsZoomed', 'GetWindowRect', 'MapWindowPoints', 'GetParent', 'MoveWindow']) {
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
    const name = str(wide ? 'ChildPlacement\u03a9\u4e2d3428' : 'ChildPlacementDesktop3428', wide), wc = alloc(40);
    put(wc, Buffer.alloc(40)); wr(wc + 4, proc); wr(wc + 16, 0x400000); wr(wc + 36, name);
    assert(api('RegisterClass' + (wide ? 'W' : 'A'), wc)); classes.push([name, wide]); return name;
  }
  const klass = register(false), unicode = register(true), builtin = str('STATIC'), title = str('minmax desktop');
  function create(cls = klass, style = 0x80000000, parent = 0, wide = false, coords = [31,47,80,60]) {
    const h = api('CreateWindowEx' + (wide ? 'W' : 'A'), 0, cls, wide ? str('hidden \u03a9', true) : title,
      style, ...coords, parent, 0, 0x400000, 0);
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
        assert(!trace.some(t=>[7,8,12,13,14].includes(t[1])),'local/retired/NULL/desktop never borrow foreign state');
      if(length!==44) assert(!trace.some(t=>[7,8,12,13,14].includes(t[1])),'length rejection before foreign state reads');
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
function equalRect(label, actual, expected) {
  check(label, JSON.stringify(actual), JSON.stringify(expected));
}
async function proof(module, socket) {
  let d, peer, a, b;
  try {
    if (socket) {
      d = new ProcessDesktop({endpoint:null}); peer = new ProcessDesktop({endpoint:d.endpoint});
      assert.notEqual(d.processId, peer.processId);
    }
    a = await actor(module,d); b = await actor(module,peer,socket?null:a.renderer);
    if (!socket) { a.e.set_hwnd_base(0x30001); b.e.set_hwnd_base(0x40001); }
    const rect=b.alloc(32), origin=b.alloc(16), foreignRect=a.alloc(32);
    const parent=b.create(b.klass,0x80000000,0,false,[31,47,300,240]);
    const caption=b.create(b.builtin,0x00cf0000,0,false,[-211,137,360,260]);
    const nested=b.create(b.builtin,0x40000000,parent,false,[-17,23,180,140]);
    const targets=[
      ['literal named child',b.create(b.builtin,0x40000000,parent,false,[31,47,80,60]),parent,[31,47,111,107]],
      ['custom hidden negative',b.create(b.klass,0x40000000,caption,false,[-29,-13,91,67]),caption,[-29,-13,62,54]],
      ['Unicode hidden nested',b.create(b.unicode,0x40000000,nested,true,[7,-19,53,41]),nested,[7,-19,60,22]],
      ['zero WNDPROC',b.create(b.klass,0x40000000,parent,false,[0,0,65,49]),parent,[0,0,65,49]],
      ['owned popup',b.create(b.klass,0x80000000,parent,false,[43,59,103,71]),0,[43,59,146,130]],
      ['top-level',b.create(b.builtin,0x80000000,0,false,[79,53,113,89]),0,[79,53,192,142]],
      ['nested parent',nested,parent,[-17,23,163,163]],
    ];
    b.api('SetWindowLongA',targets[3][1],-4,0);
    function observe(label,h,parent,local,state=[0,0]) {
      const ownerBefore=b.state();
      local.forEach((v,i)=>b.wr(rect+i*4,v));
      if(parent)b.api('MapWindowPoints',parent,0,rect,2);
      const screen=Array.from({length:4},(_,i)=>b.rd(rect+i*4)|0);
      assert.equal(b.api('GetWindowRect',h,origin),1);
      const ownerScreen=Array.from({length:4},(_,i)=>b.rd(origin+i*4)|0);
      equalRect(label+' owner GetWindowRect vs public MapWindowPoints',ownerScreen,screen);
      if(parent) {
        b.api('MapWindowPoints',0,parent,rect,2);
        equalRect(label+' public map roundtrip',Array.from({length:4},(_,i)=>b.rd(rect+i*4)|0),local);
      }
      peer?.publish();
      if(socket)equalRect(label+' published screen rectangle',d.lookup(h).rect,screen);
      const owner=b.query(label+' owner',h,state,local);
      const foreign=a.query(label+' FOREIGN',h,state,local);
      assert.equal(a.api('GetWindowRect',h,foreignRect),1);
      equalRect(label+' FOREIGN GetWindowRect',Array.from({length:4},(_,i)=>a.rd(foreignRect+i*4)|0),screen);
      assert.equal(b.state(),ownerBefore,'all rectangle queries leave owner metadata unchanged');
      console.log('OBS '+JSON.stringify({socket,label,h,parent,literal:local,screen,ownerScreen,
        ownerPlacement:owner?.slice(7),foreignPlacement:foreign?.slice(7),published:socket?d.lookup(h).rect:null}));
    }
    for(const [name,h,p,r] of targets)observe(name,h,p,r);
    // The child's show bits, not its parent's, retain selectors 7/8 authority.
    const [name,h,p,r]=targets[0];
    for(const [cmd,state] of [[3,[0,1]],[2,[1,1]],[0,[1,1]],[9,[0,1]],[1,[0,0]]]) {
      b.api('ShowWindow',h,cmd);observe(name+' show '+cmd,h,p,r,state);
    }
    b.api('ShowWindow',parent,3); b.api('ShowWindow',parent,2);
    // Current-rectangle policy is retained; no restore-history expectations.
    observe('independent parent state',h,p,r);
    b.api('ShowWindow',parent,1);
    assert.equal(b.api('MoveWindow',parent,-157,-109,300,240,0),1);
    for(const t of targets.filter(t=>t[2]))observe(t[0]+' moved ancestor',...t.slice(1));
    // Live destruction callbacks query placement before USER retirement.
    const dying=b.create(b.klass,0x40000000,nested,false,[-9,11,45,37]);
    const generation=b.e.wnd_lookup_generation(dying);let callbacks=0;
    b.hooks.callback=target=>{
      const msg=b.rd(b.lastMessage);
      if(target!==dying||![2,0x82].includes(msg))return;
      callbacks++;
      equalRect('live owner callback '+msg,Array.from({length:4},(_,i)=>b.rd(b.callbackOutput+28+i*4)|0),[-9,11,36,48]);
      peer?.publish();a.query('live FOREIGN destruction '+msg,dying,[0,0],[-9,11,36,48]);
    };
    const windows=b.renderer.windows;let retiredGap=0;
    b.renderer.windows=new Proxy(windows,{deleteProperty(object,key){
      if(Number(key)===dying&&!retiredGap){
        retiredGap++;assert.equal(b.e.wnd_lookup_retired(dying),1);assert(object[key]);
        b.nestedCall(()=>b.query('local retired before surface removal',dying,null));
        if(socket){peer.publish();a.query('FOREIGN retired before surface removal',dying,null);}
      }
      return Reflect.deleteProperty(object,key);
    }});
    try { b.destroy(dying); } finally { b.renderer.windows=windows;delete b.hooks.callback; }
    assert.equal(callbacks,2);assert.equal(retiredGap,1);
    peer?.publish();b.query('retired local',dying,null);a.query('retired FOREIGN',dying,null);
    b.e.set_hwnd_base(dying);const reused=b.create(b.builtin,0x40000000,parent,false,[19,-27,61,43]);
    assert.equal(reused,dying);assert.notEqual(b.e.wnd_lookup_generation(reused),generation);
    observe('numeric reuse fresh coordinates',reused,parent,[19,-27,80,16]);
    // A native child can remain a live USER window without a renderer surface.
    // Keep existing placement admission: desktop publication admits it, a
    // shared renderer alone does not. Its owner's local placement stays valid.
    const surface=windows[reused];assert(surface);delete windows[reused];
    try {
      peer?.publish();b.query('native child without surface owner',reused,[0,0],[19,-27,80,16]);
      a.query('native child without surface FOREIGN',reused,socket?[0,0]:null,[19,-27,80,16]);
      if(socket){
        assert.equal(a.api('GetWindowRect',reused,foreignRect),1);
        equalRect('native rendererless public screen rect',Array.from({length:4},(_,i)=>a.rd(foreignRect+i*4)|0),[-138,-136,-77,-93]);
      }
    } finally { windows[reused]=surface;peer?.publish(); }
    a.query('exact length child',h,[0,0],r,a.outputs,[0,43,45,48,0xffffffff]);
    for(const g of [a,b])for(const target of [0,1,0x7bad1234,0xffffffff])g.query('unknown HWND '+target,target,null);
    a.query('desktop existing policy',0x10000,[0,0]);
    const fake=(socket?d.hwndBase:0x30001)+0xff00;
    a.renderer.createWindow(fake,0x90000000,1,2,20,20,'surface only',0,a.instance,a.memory);
    try { a.query('renderer only existing policy',fake,[0,0],[1,2,21,22]); }
    finally { delete a.renderer.windows[fake]; }
    if(socket) {
      peer.retire();for(const t of targets)a.query('retired process',t[1],null);
    }
    console.log(JSON.stringify({socket,workerSocket:socket,clients:2,calls:[a.calls(),b.calls()],passed,failed}));
  } finally {
    try { await peer?.close();b?.cleanup();a?.cleanup(); } finally { await d?.close(); }
    if(d?.directory)assert(!fs.existsSync(d.directory));
    console.log(JSON.stringify({cleanup:true,socket,clientsClosed:2,socketDirectoryRemoved:true}));
  }
}
if(require.main===module)(async()=>{
  const file=process.env.WINE_TEST_WASM;
  const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();
  console.log('test SHA256='+hash(fs.readFileSync(__filename)));console.log('module SHA256='+hash(bytes));
  const module=new WebAssembly.Module(bytes);await proof(module,true);await proof(module,false);
  console.log(JSON.stringify({passed,failed}));assert.equal(failed,0,'public child placement desktop contract');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
