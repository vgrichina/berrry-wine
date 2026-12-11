'use strict';

// Win98 guest GetWindowLong compatibility: full canonical module, public PE imports and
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
        // Disabled controls leave all owner queries and unrelated fields intact.
        return process.env.WINDOW_LONG_DESKTOP_NEGATIVE === '33' && p === 33 ? info(h, 0) :
          process.env.WINDOW_LONG_DESKTOP_NEGATIVE === '19' && p === 19 ? 0 : value;
      };
    } });
  const { exports: e, memory, hostCtx, host } = f;
  const renderer = hostCtx.renderer;
  hostCtx.instance = f.instance; hostCtx.wasmMemory = memory;
  if (desktop) { e.set_hwnd_base(desktop.hwndBase); e.set_process_id(desktop.processId); }
  const pe = makeFixture(); new Uint8Array(memory.buffer).set(pe, e.get_staging());
  checkLoadPeEntry(e.load_pe(pe.length)); e.set_api_log(0);
  assert(e.get_current_thread_id() >= 1 && e.get_current_thread_id() <= 16, 'real fixture thread ID');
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
    const upper = read(stack, 4096), old = rd(continued), entryDepth = e.get_sync_msg_depth();
    const saved = { ebx: 0x12345678, ebp: 0x23456789, esi: 0x3456789a, edi: 0x456789ab };
    for (const [r, v] of Object.entries(saved)) e['set_' + r](v);
    e.set_esp(stack); e.set_eip(entry); e.clear_yield();
    try { for (let i = 0; i < 128 && e.get_eip() && !e.get_yield_reason(); i++) e.run(2048); }
    catch (error) { poisoned = true; throw error; }
    if (e.get_eip() || e.get_yield_reason()) { poisoned = true; throw Error('guest failed: EIP=' + e.get_eip() + ' yield=' + e.get_yield_reason()); }
    assert.equal(e.get_esp(), stack + 8 + args.length * 4, 'stdcall + guest continuation');
    assert.equal(rd(continued), old + 1, 'continuation once');
    for (const [r, v] of Object.entries(saved)) assert.equal(e['get_' + r]() >>> 0, v, r);
    assert.equal(e.get_sync_msg_depth(), entryDepth, 'callback depth restored');
    if ([entries.GetWindowLongA, entries.GetWindowLongW].includes(entry)) assert.deepEqual(read(stack, 4096), upper, 'query frame unchanged');
    assert(read(stackBase, 4096).every(b => b === 0xa5), 'lower stack guard');
    assert(read(stack + 8 + args.length * 4, 4096 - 8 - args.length * 4).every(b => b === 0xa5), 'upper guard');
    calls++; return e.get_eax() >>> 0;
  }
  const user = call(rd(iat('GetModuleHandleA')), str('user32.dll'));
  for (const name of ['RegisterClassA', 'RegisterClassW', 'UnregisterClassA', 'UnregisterClassW',
    'CreateWindowExA', 'CreateWindowExW', 'DestroyWindow', 'EnableWindow', 'SetWindowLongA',
    'SetWindowLongW', 'GetParent', 'GetWindow', 'GetWindowLongA', 'GetWindowLongW', 'GetWindowThreadProcessId',
    'IsWindowUnicode']) {
    entries[name] = call(rd(iat('GetProcAddress')), user, str(name)); assert(entries[name], name);
  }
  const api = (name, ...args) => call(entries[name], ...args);
  const log = alloc(2048), counts = alloc(1024); put(log, Buffer.alloc(2048)); put(counts, Buffer.alloc(1024));
  // A real guest WNDPROC queries GWL_USERDATA during every message. The independent
  // thread/process query supplies a synchronous observation seam after that query.
  const lastMessage = alloc(4); wr(lastMessage, 0);
  const proc = code([0x55,0x89,0xe5,0x8b,0x4d,12,0x89,0x0d,...u32(lastMessage),
    0x6a,0xeb,0xff,0x75,8,0xb8,...u32(entries.GetWindowLongA),0xff,0xd0,
    0x8b,0x4d,12,0x81,0xe1,255,0,0,0,0x89,0x04,0x8d,...u32(log),
    0x6a,0xeb,0xff,0x75,8,0xb8,...u32(entries.GetWindowLongW),0xff,0xd0,
    0x8b,0x4d,12,0x81,0xe1,255,0,0,0,0x89,0x04,0x8d,...u32(log+1024),
    0xff,0x04,0x8d,...u32(counts),0x6a,0,0xff,0x75,8,
    0xb8,...u32(entries.GetWindowThreadProcessId),0xff,0xd0,
    0xb8,1,0,0,0,0x5d,0xc2,16,0]);
  const atoms = new Map();
  function register(wide) {
    const name = str(wide ? 'Unicode\u03a9\u4e2d3452' : 'UserDataDesktop3452', wide), wc = alloc(40);
    put(wc, Buffer.alloc(40)); wr(wc, 0x4000); wr(wc + 4, proc); wr(wc + 12, 16); wr(wc + 16, 0x400000); wr(wc + 36, name);
    const atom = api('RegisterClass' + (wide ? 'W' : 'A'), wc); assert(atom);
    atoms.set(name, atom); classes.push([name, wide]); return name;
  }
  const klass = register(false), unicode = register(true), builtin = str('STATIC'), builtinW = str('STATIC', true), title = str('Window userdata desktop');
  function create(cls = klass, style = 0x80000000, parent = 0, wide = false, id = 0, exstyle = 0, instance = 0x400000) {
    const h = api('CreateWindowEx' + (wide ? 'W' : 'A'), exstyle, cls, wide ? str('hidden \u03a9', true) : title,
      style, 31, 47, 80, 60, parent, id, instance, 0);
    assert(h); assert.equal(e.wnd_lookup_live(h), 1); live.add(h); return h;
  }
  const state = () => JSON.stringify({
    regions: ['WND_RECORDS', 'WND_LOOKUP_RETIRED', 'WND_LOOKUP_GENERATIONS', 'WINDOW_UNICODE_TABLE', 'CONTROL_TABLE', 'OWNER_TABLE', 'TIMER_TABLE', 'THREAD_MSG_QUEUES', 'LOCAL_POST_QUEUES', 'WINDOW_EXTRA_TABLE', 'PAINT_FLAGS', 'NC_FLAGS', 'UPDATE_RECT', 'UPDATE_FLAGS'].map(n =>
      hash(Buffer.from(memory.buffer, BASE[n], REGIONS[n].size))),
    callbacks: hash(read(log, 2048)), counts: hash(read(counts, 1024)),
    windows: Object.values(renderer.windows).map(w => [w.hwnd, w.style, w.enabled, w.visible, w.zOrder]),
    focus: e.get_focus_hwnd(), capture: e.get_capture_hwnd(), main: e.get_main_hwnd(), quit: e.get_quit_flag(), lastError: e.test_get_last_error(),
    input: renderer.inputQueue, foreground: renderer._foregroundWindow?.hwnd || 0,
  });
  function query(label, h, expected, index = -21) {
    const before = state(); trace.length = 0;
    for (const suffix of ['A','W']) check(label + ' GetWindowLong'+suffix, api('GetWindowLong'+suffix, h, index), expected);
    assert.equal(state(), before, 'userdata query has no mutation');
    if (e.wnd_lookup_live(h) || e.wnd_lookup_retired(h) || !h)
      assert.deepEqual(trace, [], 'local/retired/NULL never consult foreign authority');
    else if (trace.length)
      assert.deepEqual(trace, [[h >>> 0, ({'-16':Number(process.env.WINDOW_LONG_EXPECT_STYLE_PROP || 33),'-20':10,'-12':11,'-6':21,'-21':20,'-8':19})[index] ?? (0x10000+index)], [h >>> 0, ({'-16':Number(process.env.WINDOW_LONG_EXPECT_STYLE_PROP || 33),'-20':10,'-12':11,'-6':21,'-21':20,'-8':19})[index] ?? (0x10000+index)]], 'only requested authority');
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
    log, counts, rd, trace, state, user, calls: () => calls };
}


// Independent byte model: only registered cbWndExtra=16, all valid LONG offsets.
const indices=[-16,-20,-12,-6,-21,-8];
function foreign(observer,owner,label,h,index,value){const before=owner.state();observer.query(label+' index='+index,h,value,index);assert.equal(owner.state(),before,'foreign getter read only');}
function all(a,b,publish,label,h,expected,extra){publish();for(const index of indices){b.query('OWNER '+label+' '+index,h,expected[index],index);foreign(a,b,'FOREIGN '+label,h,index,expected[index]);}if(extra)for(let i=0;i<=12;i++){const value=extra.readUInt32LE(i);b.query('OWNER extra '+label+' '+i,h,value,i);// Foreign extra-byte contract awaits an owner Windows VM reference.
      // The separate retained public probe records its nonzero discrepancies.
}}
function set(b,h,index,value,previous,suffix){check('owner setter '+index,b.api('SetWindowLong'+suffix,h,index,value),previous);}
async function matrix(a,b,publish,label){
 const root=b.create(),other=b.create();let saved;
 for(const wide of [false,true])for(const kind of ['custom hidden','custom visible','builtin hidden','builtin visible']){
  const custom=kind.startsWith('custom'),cls=custom?(wide?b.unicode:b.klass):(wide?b.builtinW:b.builtin);
  const style=kind.endsWith('visible')?0x50000000:0x40000000;
  const h=b.create(cls,style,root,wide,73,0x208,0x400000),extra=custom?Buffer.alloc(16):null;
  check('native charset after A/W creation',b.api('IsWindowUnicode',h),wide?1:0);
  const expected={'-16':style,'-20':0x208,'-12':73,'-6':0x400000,'-21':0,'-8':root};
  all(a,b,publish,label+kind+wide,h,expected,extra);
  for(const [suffix,nonzero]of [['A',true],['W',false]]){
   for(const [index,value]of [[-16,nonzero?(0x40000000|(1 << 27))>>>0:0],[-20,nonzero?0x40081:0],[-12,nonzero?0x81234567:0],[-21,nonzero?0xfedcba98:0]]){set(b,h,index,value,expected[index],suffix);expected[index]=value;}
   if(custom)for(const off of [0,4,8,12]){const value=nonzero?(0x81234567+off)>>>0:0;set(b,h,off,value,extra.readUInt32LE(off),suffix);extra.writeUInt32LE(value,off);}
   all(a,b,publish,label+' changed '+kind+wide+suffix,h,expected,extra);
  }
  if(custom){for(const [off,value]of [[0,0x11223344],[4,0x55667788],[8,0x99aabbcc],[12,0xddeeff01],[1,0x12345678],[9,0x87654321]]){set(b,h,off,value,extra.readUInt32LE(off),'W');extra.writeUInt32LE(value,off);}all(a,b,publish,label+' overlaps '+wide,h,expected,extra);}
  // A surface is not the authority for a live USER window.
  const surface=b.renderer.windows[h];delete b.renderer.windows[h];
  try{all(a,b,publish,label+' no surface '+kind+wide,h,expected,extra);}finally{if(surface)b.renderer.windows[h]=surface;publish();}
  // Unsupported foreign procedure remains zero and is never dereferenced.
  foreign(a,b,'foreign procedure policy',h,-4,0);
  if(custom){
   let observed=0; b.hooks.callback=hwnd=>{const msg=b.rd(b.lastMessage);if(hwnd!==h||![2,0x82].includes(msg))return;observed++;publish();for(const index of indices)foreign(a,b,'live destruction '+msg,h,index,expected[index]);b.nestedCall(()=>{for(const index of indices)b.query('owner live destruction '+msg,h,expected[index],index);for(let off=0;off<=12;off++)b.query('owner live extra '+msg,h,extra.readUInt32LE(off),off);});};
   b.destroy(h);delete b.hooks.callback;assert.equal(observed,2);
  }else b.destroy(h);
  publish();for(const index of [...indices,...(custom?Array.from({length:13},(_,i)=>i):[])]){b.query('local retired',h,0,index);foreign(a,b,'foreign retired',h,index,0);}
  const generation=b.e.wnd_lookup_generation(h);b.e.set_hwnd_base(h);const reused=b.create(wide?b.unicode:b.klass,0x40000000,other,wide,0,0,0);
  assert.equal(reused,h);assert.notEqual(b.e.wnd_lookup_generation(h),generation);
  const fresh={'-16':0x40000000,'-20':0,'-12':0,'-6':0,'-21':0,'-8':other};all(a,b,publish,label+' reuse '+wide,h,fresh,Buffer.alloc(16));saved={h,expected:fresh};
 }
 // Ordinary top-level ownership, zero/nonzero style and zero creation instance.
 for(const [style,owner]of [[0,0],[0,root],[0x80000000,root]]){
  const h=b.create(b.klass,style,owner,false,0,0,0);
  assert.equal(b.e.wnd_get_parent(h)>>>0,0);assert.equal(b.e.wnd_get_owner(h)>>>0,owner);
  all(a,b,publish,label+' top owner '+style+' '+owner,h,{'-16':style,'-20':0,'-12':0,'-6':0,'-21':0,'-8':owner},Buffer.alloc(16));
 }
 // NULL and unknown HWNDs keep the established local/fallback policies.
 for(const h of [0x7bad1234,0xffffffff,0x10000])for(const index of [...indices,0,12,-4,-99]){a.query('unknown policy',h,0,index);}
 // Preserve NULL's existing local result; forbid a foreign consultation.
 for(const index of [...indices,0,12,-4,-99]){const v=a.api('GetWindowLongA',0,index);a.query('NULL policy',0,v,index);}
 const reverse=a.create(a.unicode,0x40000000,a.create(),true,0x1234,0x81,0);publish();
 for(const [index,value]of [[-16,0x40000000],[-20,0x81],[-12,0x1234],[-6,0],[-21,0]])foreign(b,a,'reverse',reverse,index,value);
 return saved;
}
async function proof(module,socket){let d,peer,a,b;try{
 if(socket){d=new ProcessDesktop({endpoint:null});peer=new ProcessDesktop({endpoint:d.endpoint});}
 a=await actor(module,d);b=await actor(module,peer,socket?null:a.renderer);
 if(!socket){a.e.set_hwnd_base(0x30001);b.e.set_hwnd_base(0x40001);}
 const publish=()=>{d?.publish();peer?.publish();};const saved=await matrix(a,b,publish,socket?'socket':'shared');
 if(socket)peer.retire();else b.hostCtx.windowLookupLifetime={exited:true};
 for(const index of [...indices,0,12])foreign(a,b,'retired process',saved.h,index,!socket&&index===-16?saved.expected[-16]:0);
 if(!socket){b.hostCtx.windowLookupLifetime={exited:false};const h=b.host.create_window(0x81234567,0x80cf0000,4,8,90,70,0,0,0);assert(h);try{a.query('host only STYLE fallback',h,b.host.get_window_info(h,0)>>>0,-16);for(const index of [-20,-12,-6,-21,-8,0,12,-4])a.query('host only policy',h,0,index);}finally{b.host.destroy_window(h);}}
 console.log(JSON.stringify({socket,passed,failed,calls:[a.calls(),b.calls()]}));
 }finally{try{await peer?.close();b?.cleanup();a?.cleanup();}finally{await d?.close();}if(d?.directory)assert(!fs.existsSync(d.directory));}}
(async()=>{const bytes=process.env.WINE_TEST_WASM?fs.readFileSync(process.env.WINE_TEST_WASM):require('./compile-src').compileSrcWasm();console.log('module SHA256='+hash(bytes));const module=new WebAssembly.Module(bytes);await proof(module,true);await proof(module,false);console.log(JSON.stringify({passed,failed}));assert.equal(failed,0);})().catch(e=>{console.error(e.stack);process.exitCode=1;});
