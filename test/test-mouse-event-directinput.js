'use strict';
// Guest-only mouse_event compatibility. Public x86 thunks, production host
// imports/renderer, shared guest memory and a physically executing Worker.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { GuestThreadHost } = require('../lib/guest-thread-host');
const { sigs } = require('../lib/host-import-sigs.generated.json');
const { REGIONS } = require('../lib/region-map.generated');
const vm = require('node:vm');
const { createHostImports } = require('../lib/host-imports');
const { inputEventHwnd } = require('../lib/host-window');
const hostScope = vm.createContext({ console, performance, WebAssembly, createHostImports, inputEventHwnd,
  require: require('node:module').createRequire(require.resolve('../host.js')), setTimeout, clearTimeout, setInterval, clearInterval });
vm.runInContext(fs.readFileSync(require.resolve('../host.js'), 'utf8'), hostScope);
const WineAssembly = vm.runInContext('WineAssembly', hostScope);
let passed = 0, failed = 0;
const u32 = n => [n, n >>> 8, n >>> 16, n >>> 24].map(v => v & 255);
function check(label, actual, expected) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) passed++;
  else { failed++; console.error('FAIL', label, JSON.stringify(actual), 'expected', JSON.stringify(expected)); }
}
async function actor(module, owner = null, tid = 1) {
  let metricHook = null, inputHost = null, injectionHook = null;
  const f = await bootRenderHarness({ fonts: 'none', prebuiltModule: module, memory: owner?.memory,
    beforeInstantiate(ctx, host) {
      if (owner) ctx.renderer = owner.renderer;
      // Establish the primary production context before making detached thread
      // scopes, as in test-cursor-warp-native-delivery. All actors are threads
      // of that process; each scope must resolve its own instance after boot.
      inputHost = owner ? owner.inputHost : new WineAssembly();
      if (!owner) {
        inputHost.renderer = ctx.renderer; inputHost.memory = host.memory;
        inputHost.logToUI = () => {};
      }
      const production = inputHost.getImports({ detached: !!owner, threadId: tid,
        instance: () => ctx.instance }).host;
      ctx.windowLookupLifetime = inputHost._processObject;
      for (const n of ['check_input', 'check_input_token', 'check_input_hwnd', 'check_input_lparam', 'check_input_wparam']) host[n] = production[n];
      // Deterministic guest clock, as in CLI batch-clock operation. No input
      // or queue import is replaced, and production hold rules stay enabled.
      if (!owner) ctx.renderer._mouseBatchClock = 1000;
      host.get_ticks = () => (ctx.renderer._mouseBatchClock += 17);
      ctx.renderer._guestNowMs = ctx.renderer._inputNowMs = () => ctx.renderer._mouseBatchClock;
      const inject = host.queue_mouse_input;
      host.queue_mouse_input = (...args) => { const result = inject(...args); injectionHook?.(); return result; };
      const get = host.get_screen_size;
      host.get_screen_size = () => { const size = get(); metricHook?.(); return size; };
    } });
  const e = f.exports, renderer = f.hostCtx.renderer;
  if (!owner) inputHost.instance = f.instance;
  f.hostCtx.instance = f.instance; f.hostCtx.wasmMemory = f.memory;
  if (owner) {
    const m = owner.e;
    e.init_thread(tid - 1, m.get_image_base(), m.get_code_start(), m.get_code_end(),
      m.get_thunk_base(), m.get_thunk_end(), m.get_num_thunks(), m.get_rsrc_rva());
  } else {
    const pe = makeFixture(); new Uint8Array(f.memory.buffer).set(pe, e.get_staging());
    checkLoadPeEntry(e.load_pe(pe.length));
    e.init_dx_com_thunks();
  }
  e.set_api_log(0); assert.equal(e.get_current_thread_id(), tid);
  const allocations = [], guards = [], codeImages = [];
  const alloc = n => {
    const p = e.guest_alloc(n + 32) >>> 0; assert(p); allocations.push(p);
    for (const at of [p, p + 16 + n]) {
      guards.push(at); for (let i = 0; i < 16; i++) e.guest_write8(at + i, 0xa5);
    }
    return p + 16;
  };
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const wr = (p, v) => e.guest_write32(p, v), rd = p => e.guest_read32(p) >>> 0;
  const input = b => { const p = alloc(b.length); put(p, b); return p; };
  const text = s => input(Buffer.from(s + '\0'));
  const code = b => { const p = input(b); codeImages.push([p, Buffer.from(b)]); return p; };
  const stackBase = alloc(8192), stack = stackBase + 4096, caller = alloc(256), continued = alloc(4);
  wr(continued, 0); const continuation = code([0xff, 0x05, ...u32(continued), 0xc3]);
  function prepare(entry, args) {
    const body = [];
    for (const v of [...args].reverse()) body.push(0x68, ...u32(v));
    body.push(0xba, ...u32(entry), 0xff, 0xd2); const returned = caller + body.length;
    body.push(0xba, ...u32(continuation), 0xff, 0xe2);
    const image = Buffer.alloc(256, 0xcc); Buffer.from(body).copy(image); put(caller, image);
    e.invalidate_code_range(caller, 256); put(stackBase, Buffer.alloc(8192, 0xa5)); wr(stack, 0);
    const count = rd(continued), saved = { ebx: 0x12345678, ebp: 0x23456789, esi: 0x3456789a, edi: 0x456789ab };
    const setup = [['set_esp', stack], ['set_eip', caller], ['clear_yield']];
    for (const [r, v] of Object.entries(saved)) setup.push(['set_' + r, v]);
    return { setup, finish(regs = null) {
      const reg = n => regs ? regs[n] : e[n]();
      check('finite continuation', [reg('get_eip'), reg('get_yield_reason')], [0, 0]);
      check('stdcall and RET', reg('get_esp'), stack + 4);
      assert.equal(reg('get_eip'), 0, 'close failed public call at ' + entry.toString(16));
      assert.equal(reg('get_esp'), stack + 4, 'close failed ABI at ' + entry.toString(16));
      check('one continuation', rd(continued), count + 1);
      for (const [r, v] of Object.entries(saved)) check(r, reg('get_' + r) >>> 0, v);
      check('caller code unchanged', read(caller, 256).equals(image), true);
      check('lower stack canary', read(stackBase, 2048).every(v => v === 0xa5), true);
      check('upper caller frame', read(stack + 4, 4092).every(v => v === 0xa5), true);
      // Creation/callback APIs may reuse the completed argument area for
      // nested guest frames. Cursor APIs have no guest callback frame.
      if (['mouse_event', 'SetCursorPos', 'GetCursorPos', 'ClipCursor', 'GetClipCursor', 'GetMessagePos'].some(n => entries[n] === entry)) {
        const frame = Buffer.from([returned, ...args].flatMap(u32));
        check('public cursor argument frame', read(stack - frame.length, frame.length).equals(frame), true);
      }
      return reg('get_eax') >>> 0;
    } };
  }
  function invoke(entry, ...args) {
    const p = prepare(entry, args); for (const [n, ...a] of p.setup) e[n](...a);
    for (let i = 0; i < 128 && e.get_eip() && !e.get_yield_reason(); i++) e.run(2048);
    return p.finish();
  }
  const entries = {};
  const user = invoke(rd(iat('GetModuleHandleA')), text('user32.dll'));
  const kernel = invoke(rd(iat('GetModuleHandleA')), text('kernel32.dll'));
  for (const name of ['SetCursorPos', 'GetCursorPos', 'ClipCursor', 'GetClipCursor', 'GetMessagePos',
    'GetMessageExtraInfo', 'GetKeyState', 'GetAsyncKeyState', 'GetSystemMetrics', 'ChangeDisplaySettingsA', 'RegisterClassA', 'CreateWindowExA', 'DestroyWindow', 'SetFocus', 'SetCapture',
    'ReleaseCapture', 'ShowWindow', 'SetWindowPos', 'GetWindowRect', 'mouse_event', 'PeekMessageA', 'DispatchMessageA', 'ClientToScreen', 'ScreenToClient',
    'VirtualAlloc', 'VirtualFree', 'HeapCreate', 'HeapAlloc', 'HeapFree', 'HeapDestroy']) {
    entries[name] = invoke(rd(iat('GetProcAddress')), /^(Virtual|Heap)/.test(name) ? kernel : user, text(name));
    assert(entries[name], name);
  }
  const api = (n, ...args) => invoke(entries[n], ...args);
  function resolve(dll, name) {
    const h = invoke(rd(iat('LoadLibraryA')), text(dll)); assert(h, dll);
    const entry = invoke(rd(iat('GetProcAddress')), h, text(name)); assert(entry, name); return entry;
  }
  const pointOut = alloc(8), rect = alloc(16);
  function point() { check('GetCursorPos BOOL', api('GetCursorPos', pointOut), 1); return [rd(pointOut) | 0, rd(pointOut + 4) | 0]; }
  function clip(bounds) {
    if (bounds) put(rect, bounds.flatMap(u32)); const before = read(rect, 16);
    check('ClipCursor BOOL', api('ClipCursor', bounds ? rect : 0), 1);
    check('const clipping rectangle', read(rect, 16).equals(before), true);
  }
  function cleanup() {
    for (const [p, b] of codeImages) check('callback code canary', read(p, b.length).equals(b), true);
    for (const p of guards) check('allocation canary', read(p, 16).every(v => v === 0xa5), true);
    for (const p of allocations.reverse()) e.guest_free(p);
    f.hostCtx.stopAudio?.(); renderer.wasm = null; renderer.wasmMemory = null;
  }
  return { ...f, e, renderer, inputHost, alloc, put, read, wr, rd, code, text, api, entries, prepare, point, clip, cleanup, invoke, resolve,
    setMetricHook(fn) { metricHook = fn; }, setInjectionHook(fn) { injectionHook = fn; } };
}
function directInput(a) {
  const out = a.alloc(4), guid = a.alloc(16), fmt = a.alloc(24), objects = a.alloc(96), prop = a.alloc(20);
  const invoke = (obj, slot, ...args) => a.invoke(a.rd(a.rd(obj) + slot * 4), obj, ...args);
  check('DirectInputCreateA', a.invoke(a.resolve('dinput.dll', 'DirectInputCreateA'), a.e.get_image_base(), 0x700, out, 0), 0);
  const root = a.rd(out); assert(root);
  a.put(guid, [0x6f1d2b60, 0x11cfd5a0, 0x4544c7bf, 0x00005453].flatMap(u32));
  check('CreateDevice mouse', invoke(root, 3, guid, out, 0), 0); const obj = a.rd(out); assert(obj);
  a.put(prop, [20, 16, 0, 0, 64].flatMap(u32)); check('buffered mouse', invoke(obj, 6, 1, prop), 0);
  a.put(fmt, [24, 16, 2, 16, 6, objects].flatMap(u32));
  [[0, 3], [4, 0x103], [8, 0x203], [12, 0x30c], [13, 0x40c], [14, 0x50c]].forEach(([ofs, type], i) => a.put(objects + i * 16, [0, ofs, type, 0].flatMap(u32)));
  check('mouse format', invoke(obj, 11, fmt), 0); check('initial mouse acquisition', invoke(obj, 7), 0);
  const state = a.alloc(48), records = a.alloc(64 * 20 + 32), count = a.alloc(4);
  function immediate(label, expected) {
    a.put(state, Buffer.alloc(48, 0xa5)); check(label + ' state HRESULT', invoke(obj, 9, 16, state + 16), 0);
    check(label + ' axes/buttons', [0, 4, 8, 12].map(i => a.rd(state + 16 + i) | 0), expected);
    check(label + ' state perimeter', [...a.read(state, 16), ...a.read(state + 32, 16)], Array(32).fill(0xa5));
  }
  function data(label, expected, peek = 0) {
    a.put(records, Buffer.alloc(64 * 20 + 32, 0xa5)); a.wr(count, 64);
    check(label + ' data HRESULT', invoke(obj, 10, 20, records + 16, count, peek), 0);
    const n = a.rd(count); assert(n <= 64);
    check(label + ' ordered records', Array.from({ length: n }, (_, i) => [a.rd(records + 16 + i * 20), a.rd(records + 20 + i * 20) | 0]), expected);
    check(label + ' record perimeter', [...a.read(records, 16), ...a.read(records + 16 + n * 20, 64 * 20 + 16 - n * 20)].every(v => v === 0xa5), true);
    for (let i = 0; i < n; i++) check(label + ' stride padding', a.rd(records + 32 + i * 20), 0xa5a5a5a5);
  }
  return { immediate, data, acquire: () => invoke(obj, 7), unacquire: () => invoke(obj, 8),
    cleanup() { invoke(obj, 8); invoke(obj, 2); invoke(root, 2); } };
}
function deviceCases(a, b, di, label) {
  di.unacquire(); di.acquire(); a.api('SetCursorPos', 300, 240);
  b.api('mouse_event', 1 | 2 | 8 | 32 | 0x800, 7, -5, 240, 0x12345678);
  di.immediate(label + ' combined state', [7, -5, 240, 0x00808080]);
  const expected = [[0, 7], [4, -5], [12, 128], [13, 128], [14, 128], [8, 240]];
  di.data(label + ' independent buffered peek', expected, 1); di.data(label + ' ordered consume', expected);
  di.immediate(label + ' consumed axes retain buttons', [0, 0, 0, 0x00808080]);
  b.api('mouse_event', 4 | 16 | 64 | 0x800, 2147483647, -2147483648, -120, 0xffffffff);
  di.immediate(label + ' releases and negative wheel', [0, 0, -120, 0]);
  di.data(label + ' release records', [[12, 0], [13, 0], [14, 0], [8, -120]]);
  // Unacquired input is discarded on successful reacquisition. A redundant
  // Acquire returns S_FALSE and must preserve motion/wheel accumulated since.
  check(label + ' Unacquire', di.unacquire(), 0);
  b.api('mouse_event', 1 | 0x800, 19, -11, 120, 0);
  check(label + ' reacquire', di.acquire(), 0); di.immediate(label + ' fresh acquisition', [0, 0, 0, 0]); di.data(label + ' fresh FIFO', []);
  b.api('mouse_event', 1 | 0x800, -4, 9, -240, 0);
  check(label + ' repeated acquisition', di.acquire(), 1);
  di.immediate(label + ' repeated acquisition retains input', [-4, 9, -240, 0]);
  di.data(label + ' repeated acquisition FIFO', [[0, -4], [4, 9], [8, -240]]);
  a.api('SetCursorPos', 17, 29); di.immediate(label + ' warp is no input', [0, 0, 0, 0]); di.data(label + ' warp is no record', []);
}

function wheelCases(a, b, di, label) {
  di.unacquire(); di.acquire(); a.api('SetCursorPos', 300, 240);
  for (const delta of [0, 1, 60, 120, -120, 240, -32768, 32767, 65536, -65536]) {
    b.api('mouse_event', 0x800, -2147483648, 2147483647, delta, 0xdeadbeef);
    check(label+' wheel-only ignores dx/dy', a.point(), [300,240]);
    di.immediate(label+' wheel '+delta, [0,0,delta,0]);
    di.data(label+' buffered wheel '+delta, delta ? [[8,delta]] : []);
  }
  b.api('mouse_event', 0, 1, -2, 240, 0xffffffff);
  di.immediate(label+' no wheel flag ignores data', [0,0,0,0]); di.data(label+' no flag has no record', []);
  a.clip([100,80,200,140]); b.api('mouse_event', 1|0x800, 2147483647, -2147483648, -120, 0);
  check(label+' clipping changes point only', a.point(), [199,80]);
  // Extreme signed movement is observed only through immediate state: the
  // existing buffered motion representation has a narrower supported range.
  di.immediate(label+' raw signed motion independent of clip', [2147483647,-2147483648,-120,0]);
  di.unacquire(); di.acquire(); a.clip(null);
}
function reentry(a, b, di) {
  a.api('SetCursorPos',100,100); di.unacquire(); di.acquire(); let entered=false;
  a.setInjectionHook(()=>{ if(entered)return; entered=true; b.api('mouse_event',1|0x800,-2,4,-120,0x76543210); });
  try { a.api('mouse_event',1|0x800,7,-5,240,0x12345678); } finally { a.setInjectionHook(null); }
  check('deterministic import reentry executed',entered,true); check('reentrant final point',a.point(),[105,99]);
  di.immediate('reentrant total',[5,-1,120,0]);
  di.data('reentrant FIFO',[[0,7],[4,-5],[8,240],[0,-2],[4,4],[8,-120]]);
}
async function physical(a,b,di) {
  const remote=new GuestThreadHost({module:a.module,memory:a.memory,hostImports:b.host,sigs,clockIntervalMs:0,workerUrl:path.resolve(__dirname,'../lib/guest-worker.js')});
  let link;
  try {
    await remote.start(); link=remote.link; const e=a.e;
    a.renderer._mousePointPublishers=new Set([(x,y)=>remote.broker.publish({mouseX:x,mouseY:y})]);
    await remote.callExport('init_thread',15,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());
    await remote.callExport('set_api_log',0); check('physical guest TID',await remote.callExport('get_current_thread_id'),16);
    const run=async(entry,args)=>{const p=b.prepare(entry,args);for(const[n,...v]of p.setup)await remote.callExport(n,...v);await remote.callExport('run',8192);
      p.finish(await remote.readExports(['get_eax','get_eip','get_esp','get_yield_reason','get_ebx','get_ebp','get_esi','get_edi']));};
    di.unacquire();di.acquire();
    const out=b.alloc(8),body=[];
    for(const[name,args]of [['SetCursorPos',[100,100]],['mouse_event',[1|0x800,7,-5,120,0xfedcba98]],['GetCursorPos',[out]]]){
      for(const v of [...args].reverse())body.push(0x68,...u32(v));body.push(0xba,...u32(b.entries[name]),0xff,0xd2);}
    body.push(0xc3);await run(b.code(body),[]);
    check('physical same-turn position',[b.rd(out),b.rd(out+4)],[107,95]);check('physical published point',a.point(),[107,95]);
    di.immediate('physical',[7,-5,120,0]);di.data('physical',[[0,7],[4,-5],[8,120]]);
    await run(b.entries.mouse_event,[0x800,0,0,-240,0xffffffff]);
    di.immediate('physical negative wheel',[0,0,-240,0]);di.data('physical negative wheel',[[8,-240]]);
  } finally {
    await remote.stop();a.renderer._mousePointPublishers=null;
    if(link){check('physical Worker retired',link._retirementComplete,true);check('physical pending requests',link._pending.size,0);}
    check('physical endpoint cleared',remote.link,null);check('physical retirement owners cleared',remote._retirementLinks,null);
  }
}
async function main(module) {
  const a = await actor(module), actors = [a]; let di;
  try {
    di = directInput(a);
    deviceCases(a, a, di, 'TID1');
    for (let tid=2; tid<=16; tid++) { const b=await actor(module,a,tid); actors.push(b); deviceCases(a,b,di,'TID'+tid); wheelCases(a,b,di,'TID'+tid); }
    wheelCases(a,a,di,'TID1'); reentry(a,actors[1],di); await physical(a,actors[15],di);
    a.e.reset_thread_message_queue(16); const b=actors[15];
    b.e.init_thread(15,a.e.get_image_base(),a.e.get_code_start(),a.e.get_code_end(),a.e.get_thunk_base(),a.e.get_thunk_end(),a.e.get_num_thunks(),a.e.get_rsrc_rva());
    b.api('mouse_event',0x800,0,0,120,0); di.immediate('reused TID',[0,0,120,0]);di.data('reused TID',[[8,120]]);
  } finally { di?.cleanup(); for (const b of actors.reverse()) b.cleanup(); }
}
(async () => {
 const bytes=fs.readFileSync(process.env.WINE_TEST_WASM||path.join(__dirname,'../build/wine-assembly.wasm'));
 console.log('module SHA256='+crypto.createHash('sha256').update(bytes).digest('hex'));
 await main(new WebAssembly.Module(bytes)); console.log(JSON.stringify({passed,failed}));
 assert.equal(failed,0,'mouse_event DirectInput wheel publication');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
