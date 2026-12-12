'use strict';
// Guest-only keybd_event contract. Public x86 thunks, production host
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
      inputHost = new WineAssembly(); inputHost.renderer = ctx.renderer; inputHost.logToUI = () => {};
      // Bind process identity before getImports captures its lifetime scope.
      if (owner) inputHost._processObject = owner.hostCtx.windowLookupLifetime;
      ctx.processId = owner ? owner.hostCtx.processId : inputHost.processId;
      inputHost.processId = ctx.processId;
      const production = inputHost.getImports({ detached: true, threadId: tid }).host;
      ctx.windowLookupLifetime = owner ? owner.hostCtx.windowLookupLifetime : inputHost._processObject;
      inputHost._processObject = ctx.windowLookupLifetime;
      for (const n of ['check_input', 'check_input_token', 'check_input_hwnd', 'check_input_lparam', 'check_input_wparam', 'check_input_extra_info']) host[n] = production[n];
      Object.defineProperty(host, 'inputEventScope', Object.getOwnPropertyDescriptor(production, 'inputEventScope'));
      // Deterministic guest clock, as in CLI batch-clock operation. No input
      // or queue import is replaced, and production hold rules stay enabled.
      if (!owner) ctx.renderer._mouseBatchClock = 1000;
      host.get_ticks = () => (ctx.renderer._mouseBatchClock += 17);
      ctx.renderer._guestNowMs = ctx.renderer._inputNowMs = () => ctx.renderer._mouseBatchClock;
      const inject = host.queue_keyboard_input;
      host.queue_keyboard_input = (...args) => { const result = inject(...args); injectionHook?.(); return result; };
      const get = host.get_screen_size;
      host.get_screen_size = () => { const size = get(); metricHook?.(); return size; };
    } });
  const e = f.exports, renderer = f.hostCtx.renderer;
  inputHost.instance = f.instance; inputHost.memory = f.memory;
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
      check('one continuation TID'+tid+' '+(Object.keys(entries).find(n=>entries[n]===entry)||entry.toString(16)), rd(continued), count + 1);
      for (const [r, v] of Object.entries(saved)) check(r, reg('get_' + r) >>> 0, v);
      check('caller code unchanged', read(caller, 256).equals(image), true);
      check('lower stack canary', read(stackBase, 2048).every(v => v === 0xa5), true);
      check('upper caller frame', read(stack + 4, 4092).every(v => v === 0xa5), true);
      // Creation/callback APIs may reuse the completed argument area for
      // nested guest frames. Cursor APIs have no guest callback frame.
      if (['keybd_event', 'GetMessageExtraInfo', 'SetMessageExtraInfo'].some(n => entries[n] === entry)) {
        const frame = Buffer.from([returned, ...args].flatMap(u32));
        check('public cursor argument frame', read(stack - frame.length, frame.length).equals(frame), true);
      }
      return reg('get_eax') >>> 0;
    } };
  }
  function invoke(entry, ...args) {
    const p = prepare(entry, args); for (const [n, ...a] of p.setup) e[n](...a);
    for (let i = 0; i < 128 && e.get_eip(); i++) {
      if (e.get_yield_reason() === 15) e.clear_yield(); // ordinary bounded peek-spin scheduling
      if (e.get_yield_reason()) break;
      e.run(2048);
    }
    return p.finish();
  }
  const entries = {};
  const user = invoke(rd(iat('GetModuleHandleA')), text('user32.dll'));
  const kernel = invoke(rd(iat('GetModuleHandleA')), text('kernel32.dll'));
  for (const name of ['GetMessageA', 'GetMessageW', 'PeekMessageW', 'PostMessageA', 'SetMessageExtraInfo',
    'MsgWaitForMultipleObjectsEx', 'WaitMessage', 'GetMessageExtraInfo', 'GetKeyState', 'RegisterClassA',
    'CreateWindowExA', 'DestroyWindow', 'SetFocus', 'keybd_event', 'PeekMessageA']) {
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
  return { ...f, e, renderer, alloc, put, read, wr, rd, code, text, api, entries, prepare, point, clip, cleanup, invoke, resolve,
    setMetricHook(fn) { metricHook = fn; }, setInjectionHook(fn) { injectionHook = fn; } };
}

function window(a, title) {
  const name = a.text(title), wc = a.alloc(40), calls = a.alloc(4);
  a.wr(calls, 0);
  const proc = a.code([0xff,0x05,...u32(calls),0xb8,1,0,0,0,0xc2,16,0]);
  a.put(wc, Buffer.alloc(40)); a.wr(wc+4,proc); a.wr(wc+16,a.e.get_image_base()); a.wr(wc+36,name);
  assert(a.api('RegisterClassA',wc));
  const hwnd=a.api('CreateWindowExA',0,name,name,0x90000000,31,47,400,300,0,0,a.e.get_image_base(),0);
  assert(hwnd); a.api('SetFocus',hwnd);
  const msg=a.alloc(28);
  function take(api='PeekMessageA',min=0x100,max=0x105,remove=1,filter=0) {
    a.put(msg,Buffer.alloc(28,0xa5));
    const yes=a.api(api,msg,filter,min,max,...(api.startsWith('Peek')?[remove]:[]));
    if(!yes) return null;
    return [a.rd(msg),a.rd(msg+4),a.rd(msg+8),a.rd(msg+12),a.api('GetMessageExtraInfo')];
  }
  function drain() { for(let n=0;n<128;n++) { if(!take()) return; } throw Error('keyboard drain bound'); }
  drain(); return {hwnd,msg,calls,take,drain,name,owner:a};
}
// Literals are independent Set-1/Win32 message vectors. No production table is
// used to construct expected scan codes or extended flags. Lock-key historical
// toggle ordering and unspecified flag/VK behavior are outside this contract.
const vectors=[
  [0x41,0x1e,0], [0x5a,0x2c,0], [0x30,0x0b,0], [0x20,0x39,0],
  [0x0d,0x1c,0], [0x0d,0x1c,1], [0x09,0x0f,0], [0x1b,0x01,0],
  [0x25,0x4b,1], [0x26,0x48,1], [0x27,0x4d,1], [0x28,0x50,1],
  [0x21,0x49,1], [0x22,0x51,1], [0x23,0x4f,1], [0x24,0x47,1],
  [0x2d,0x52,1], [0x2e,0x53,1],
  [0x60,0x52,0], [0x61,0x4f,0], [0x62,0x50,0], [0x63,0x51,0],
  [0x64,0x4b,0], [0x65,0x4c,0], [0x66,0x4d,0], [0x67,0x47,0],
  [0x68,0x48,0], [0x69,0x49,0], [0x6a,0x37,0], [0x6b,0x4e,0],
  [0x6d,0x4a,0], [0x6e,0x53,0], [0x6f,0x35,1], [0x79,0x44,0],
  [0x14,0x3a,0], [0x90,0x45,1], [0x91,0x46,0],
];
function fields(a,b,w,label) {
  const extraValues=[0,0x80000000,0xffffffff,0xfedcba98,0x00010000];
  for(const [vk,scan,flags] of vectors) {
    const base=(1|(scan<<16)|(flags<<24))>>>0, family=vk===0x79?0x104:0x100;
    const before=a.rd(w.calls), extra=extraValues[(vk+scan)%extraValues.length];
    b.api('keybd_event',vk,scan,flags,extra);
    b.api('keybd_event',vk,scan,flags,extra^0x13579bdf);
    b.api('keybd_event',vk,scan,flags|2,extra^0x2468ace0);
    check(label+' no synchronous window callback',a.rd(w.calls),before);
    for(const [i,lp] of [base,(base|0x40000000)>>>0,(base|0xc0000000)>>>0].entries()) {
      check(label+' full message fields '+vk+'/'+i,w.take(i===1?'GetMessageW':'PeekMessageA'),
        [w.hwnd,family+(i===2?1:0),vk,lp,(extra^(i===1?0x13579bdf:i===2?0x2468ace0:0))>>>0]);
      check(label+' removed event key state '+vk+'/'+i,a.api('GetKeyState',vk)&0x8000,i===2?0:0x8000);
    }
  }
  // BYTE scan is opaque, including zero and high-bit OEM values. This does
  // not infer an unspecified physical identity from arbitrary scan/VK pairs.
  const scans=a===b?Array.from({length:256},(_,i)=>i):[0,1,0x7f,0x80,0xfe,0xff];
  for(const scan of scans) for(const ext of [0,1]) {
    const lp=(1|(scan<<16)|(ext<<24))>>>0;
    b.api('keybd_event',0x42,scan,ext,0x80000001);
    b.api('keybd_event',0x42,scan,ext|2,0x76543210);
    check(label+' BYTE scan down',w.take(),[w.hwnd,0x100,0x42,lp,0x80000001]);
    check(label+' BYTE scan up',w.take(),[w.hwnd,0x101,0x42,(lp|0xc0000000)>>>0,0x76543210]);
  }
  // WM_KEYUP always sets bits 30 and 31, even if this caller did not
  // synthesize a corresponding press. A second release is not a keydown.
  for(const [vk,scan,ext] of [[0x41,0x1e,0],[0x26,0x48,1]]) {
    b.api('keybd_event',vk,scan,ext|2,0xa5a55a5a);
    check(label+' unmatched keyup previous/transition',w.take(),
      [w.hwnd,0x101,vk,(0xc0000001|(scan<<16)|(ext<<24))>>>0,0xa5a55a5a]);
  }
}
function modifiers(a,b,w,label) {
  // Opposite-side first presses are not typematic repeats of the held side.
  for(const [vk,leftScan,rightScan,rightFlag,side] of [[16,42,54,0,160],[17,29,29,1,162],[18,56,56,1,164]]) {
    const lpL=(1|(leftScan<<16))>>>0,lpR=(1|(rightScan<<16)|(rightFlag<<24))>>>0;
    for(const [scan,flags] of [[leftScan,0],[rightScan,rightFlag],[rightScan,rightFlag],[leftScan,2],[rightScan,rightFlag|2]])
      b.api('keybd_event',vk,scan,flags,0x81234567);
    const sys=vk===18?4:0;
    const expected=[
      [0x100|sys,lpL,[0x8000,0x8000,0]],
      [0x100|sys,(lpR|(vk===18?1<<29:0))>>>0,[0x8000,0x8000,0x8000]],
      [0x100|sys,(lpR|0x40000000|(vk===18?1<<29:0))>>>0,[0x8000,0x8000,0x8000]],
      [0x101|sys,(lpL|0xc0000000|(vk===18?1<<29:0))>>>0,[0x8000,0,0x8000]],
      [0x101|sys,(lpR|0xc0000000|(vk===18?1<<29:0))>>>0,[0,0,0]],
    ];
    for(const [i,[msg,lp,state]] of expected.entries()) {
      check(label+' modifier side/repeat '+vk+'/'+i,w.take(),[w.hwnd,msg,vk,lp,0x81234567]);
      check(label+' modifier event state '+vk+'/'+i,[vk,side,side+1].map(k=>a.api('GetKeyState',k)&0x8000),state);
    }
  }
}
function metadata(a,b,w,label) {
  a.api('SetMessageExtraInfo',0x12345678);
  b.api('keybd_event',0x43,0x2e,0,0xfedcba98);
  b.api('keybd_event',0x43,0x2e,2,0x80000001);
  check(label+' disjoint filter retains input',w.take('PeekMessageA',0x200,0x200),null);
  const first=[w.hwnd,0x100,0x43,0x002e0001,0xfedcba98];
  check(label+' PM_NOREMOVE metadata',w.take('PeekMessageW',0x100,0x100,0),first);
  check(label+' repeat PM_NOREMOVE',w.take('PeekMessageW',0x100,0x100,0),first);
  check(label+' remove retained metadata',w.take('GetMessageA',0x100,0x100),first);
  check(label+' excluded up survives',w.take(),[w.hwnd,0x101,0x43,0xc02e0001,0x80000001]);
  a.api('PostMessageA',w.hwnd,0x100,0x44,0xdeadbeef);
  check(label+' posted keyboard-lookalike has no input metadata',w.take(),[w.hwnd,0x100,0x44,0xdeadbeef,0]);
  b.api('keybd_event',0x45,0x12,0,0x89abcdef);
  if(a!==b) {
    check(label+' sibling forwards owner input',b.api('PeekMessageA',w.msg,0,0x100,0x105,1),0);
    check(label+' sibling observation private',b.api('GetMessageExtraInfo'),0);
  }
  check(label+' forwarded full metadata',w.take(),[w.hwnd,0x100,0x45,0x00120001,0x89abcdef]);
  b.api('keybd_event',0x45,0x12,2,0x76543210);
  check(label+' input wakes WaitMessage',a.api('WaitMessage'),1);
  check(label+' wait retained full payload',w.take('GetMessageW'),[w.hwnd,0x101,0x45,0xc0120001,0x76543210]);
  for(let i=0;i<80;i++) b.api('keybd_event',0x46,0x21,i&1?2:0,(0x90000000+i)>>>0);
  for(let i=0;i<82;i++) check(label+' excluded burst',w.take('PeekMessageA',0x200,0x200),null);
  for(let i=0;i<80;i++) check(label+' FIFO ring/overflow '+i,w.take(i&1?'GetMessageA':'PeekMessageW'),
    [w.hwnd,i&1?0x101:0x100,0x46,i&1?0xc0210001:0x00210001,(0x90000000+i)>>>0]);
  check(label+' queue empty',w.take(),null);
}
function routing(a,b,w,label) {
  const child=a.api('CreateWindowExA',0,w.name,w.name,0x50000000,3,7,90,70,w.hwnd,0,a.e.get_image_base(),0);
  assert(child);a.api('SetFocus',child);
  try {
    b.api('keybd_event',0x47,0x22,0,0x87654321);
    check(label+' thread-only excludes window key',w.take('PeekMessageA',0x100,0x105,1,-1),null);
    check(label+' explicit child input target',w.take('PeekMessageA',0x100,0x105,0,child),[child,0x100,0x47,0x00220001,0x87654321]);
    check(label+' parent filter includes focused child',w.take('GetMessageA',0x100,0x105,1,w.hwnd),[child,0x100,0x47,0x00220001,0x87654321]);
    b.api('keybd_event',0x47,0x22,2,0xfedcba98);
    check(label+' child release',w.take(),[child,0x101,0x47,0xc0220001,0xfedcba98]);
  } finally {a.api('SetFocus',w.hwnd);a.api('DestroyWindow',child);}
  b.api('keybd_event',0x48,0x23,0,0x80000001);
  a.api('PostMessageA',w.hwnd,0x400,0x89abcdef,0xfedcba98);
  // Select the ordinary post explicitly. The emulator's existing unfiltered
  // hardware-first policy is outside this API repair; no Windows priority
  // parity is inferred from this filtered ordering check.
  check(label+' filtered ordinary post excludes hardware input',w.take('PeekMessageA',0x400,0x400),[w.hwnd,0x400,0x89abcdef,0xfedcba98,0]);
  check(label+' hardware metadata after ordinary post',w.take(),[w.hwnd,0x100,0x48,0x00230001,0x80000001]);
  b.api('keybd_event',0x48,0x23,2,0);w.drain();
}
function device(a) {
  const out=a.alloc(4), guid=a.alloc(16),fmt=a.alloc(24),objects=a.alloc(128),prop=a.alloc(20);
  const com=(obj,slot,...args)=>a.invoke(a.rd(a.rd(obj)+slot*4),obj,...args);
  check('keyboard DirectInputCreateA',a.invoke(a.resolve('dinput.dll','DirectInputCreateA'),a.e.get_image_base(),0x700,out,0),0);
  const root=a.rd(out);
  a.put(guid,[0x6f1d2b61,0x11cfd5a0,0x4544c7bf,0x00005453].flatMap(u32));
  check('keyboard actual CreateDevice',com(root,3,guid,out,0),0); const obj=a.rd(out); assert(obj);
  const selected=[[0x1c,31],[0x9c,7],[0x2a,29],[0x36,9],[0x1d,27],[0x9d,11],[0x38,25],[0xb8,13]];
  a.put(objects,selected.flatMap(([dik,ofs])=>[0,ofs,(dik<<8)|12,0].flatMap(u32)));
  a.put(fmt,[24,16,2,40,selected.length,objects].flatMap(u32));
  check('keyboard physical custom format',com(obj,11,fmt),0);
  a.put(prop,[20,16,0,0,64].flatMap(u32));check('keyboard buffer property',com(obj,6,1,prop),0);
  check('keyboard acquire',com(obj,7),0);
  const state=a.alloc(72),records=a.alloc(64*20+32),count=a.alloc(4);
  return {
    reset() {check('keyboard unacquire reset',com(obj,8),0);check('keyboard reacquire reset',com(obj,7),0);},
    state(label,expected) {
      a.put(state,Buffer.alloc(72,0xa5));check(label+' state HRESULT',com(obj,9,40,state+16),0);
      check(label+' physical selected states',selected.map(([,ofs])=>a.read(state+16+ofs,1)[0]),expected);
      check(label+' state canaries',[...a.read(state,16),...a.read(state+56,16)],Array(32).fill(0xa5));
    },
    data(label,expected) {
      a.put(records,Buffer.alloc(64*20+32,0xa5));a.wr(count,64);
      check(label+' data HRESULT',com(obj,10,20,records+16,count,0),0);
      const n=a.rd(count);assert(n<=64);
      check(label+' ordered physical records',Array.from({length:n},(_,i)=>[a.rd(records+16+i*20),a.rd(records+20+i*20)]),expected);
      check(label+' record guards',[...a.read(records,16),...a.read(records+16+n*20,64*20+16-n*20)].every(v=>v===0xa5),true);
      for(let i=0;i<n;i++) check(label+' COM stride guard',a.rd(records+32+i*20),0xa5a5a5a5);
    },
    cleanup() {com(obj,8);com(obj,2);com(root,2);}
  };
}
function physicalCases(a,b,w,di,label) {
  di.reset(); // Earlier USER phases intentionally generated other device input.
  for(const [vk,ls,rs,rf,lo,ro] of [[13,28,28,1,31,7],[16,42,54,0,29,9],[17,29,29,1,27,11],[18,56,56,1,25,13]]) {
    b.api('keybd_event',vk,ls,0,1);b.api('keybd_event',vk,rs,rf,2);
    const states=Array(8).fill(0);const li=[13,16,17,18].indexOf(vk)*2;states[li]=states[li+1]=128;
    di.state(label+' both sides '+vk,states);
    b.api('keybd_event',vk,ls,2,3);states[li]=0;di.state(label+' release one '+vk,states);
    b.api('keybd_event',vk,rs,rf|2,4);di.state(label+' released '+vk,Array(8).fill(0));
    di.data(label+' exact DIK '+vk,[[lo,128],[ro,128],[lo,0],[ro,0]]);w.drain();
  }
}
async function physical(a,b,w,di) {
  const remote=new GuestThreadHost({module:a.module,memory:a.memory,hostImports:b.host,sigs,clockIntervalMs:0,workerUrl:path.resolve(__dirname,'../lib/guest-worker.js')});
  let link;
  try {
    await remote.start();link=remote.link;const e=a.e;
    a.renderer._inputPendingPublishers=new Set([depth=>remote.broker.publish({inputPending:depth})]);a.renderer._publishInputQueueDepth();
    await remote.callExport('init_thread',15,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());
    await remote.callExport('set_api_log',0);
    check('physical real TID',await remote.callExport('get_current_thread_id'),16);
    async function run(entry,args) {
      const p=b.prepare(entry,args);for(const [n,...v]of p.setup)await remote.callExport(n,...v);
      await remote.callExport('run',8192);
      return p.finish(await remote.readExports(['get_eax','get_eip','get_esp','get_yield_reason','get_ebx','get_ebp','get_esi','get_edi']));
    }
    const result=b.alloc(4),body=[];
    // Same executing Worker turn: synthesis followed by a public pump forwards
    // the event to TID1. No test-side event publication between those calls.
    for(const [name,args] of [['keybd_event',[0x41,0x1e,0,0xfedcba98]],['PeekMessageA',[w.msg,0,0x100,0x105,1]],['GetMessageExtraInfo',[]]]) {
      for(const v of [...args].reverse())body.push(0x68,...u32(v));
      body.push(0xba,...u32(b.entries[name]),0xff,0xd2);
    }
    body.push(0xa3,...u32(result),0xc3);await run(b.code(body),[]);
    check('physical sibling full metadata private',b.rd(result),0);
    check('physical forwarded same-turn event',w.take(),[w.hwnd,0x100,0x41,0x001e0001,0xfedcba98]);
    await run(b.entries.keybd_event,[0x41,0x1e,2,0x80000001]);
    check('physical up actual observer',w.take('GetMessageA'),[w.hwnd,0x101,0x41,0xc01e0001,0x80000001]);
    await run(b.entries.keybd_event,[0x41,0x1e,2,0xfedcba98]);
    check('physical unmatched keyup previous/transition',w.take(),[w.hwnd,0x101,0x41,0xc01e0001,0xfedcba98]);
    for(const [vk,scan,ext]of [[0x26,0x48,1],[0x68,0x48,0],[0x41,0xff,0],[0x42,0,1]]) {
      await run(b.entries.keybd_event,[vk,scan,ext,0x80000000]);
      check('physical BYTE scan/extended down',w.take(),[w.hwnd,0x100,vk,(1|(scan<<16)|(ext<<24))>>>0,0x80000000]);
      await run(b.entries.keybd_event,[vk,scan,ext|2,0xffffffff]);
      check('physical BYTE scan/extended up',w.take(),[w.hwnd,0x101,vk,(0xc0000001|(scan<<16)|(ext<<24))>>>0,0xffffffff]);
    }
    for(const [vk,ls,rs,rf,lo,ro] of [[13,28,28,1,31,7],[16,42,54,0,29,9],[17,29,29,1,27,11],[18,56,56,1,25,13]]) {
      const body=[];
      for(const [scan,flags]of [[ls,0],[rs,rf],[rs,rf],[ls,2],[rs,rf|2]]) {
        for(const v of [vk,scan,flags,0x87654321].reverse())body.push(0x68,...u32(v));
        body.push(0xba,...u32(b.entries.keybd_event),0xff,0xd2);
      }
      body.push(0xc3);await run(b.code(body),[]);
      di.data('physical Worker DIK '+vk,[[lo,128],[ro,128],[lo,0],[ro,0]]);
      const family=vk===18?0x104:0x100, context=vk===18?1<<29:0;
      const left=(1|(ls<<16))>>>0,right=(1|(rs<<16)|(rf<<24))>>>0;
      for(const [i,lp] of [left,(right|context|(vk===13?0x40000000:0))>>>0,
        (right|context|0x40000000)>>>0,(left|context|0xc0000000)>>>0,(right|context|0xc0000000)>>>0].entries())
        check('physical Worker exact key fields '+vk+'/'+i,w.take(),[w.hwnd,family+(i>=3?1:0),vk,lp,0x87654321]);
    }
  } finally {
    await remote.stop();a.renderer._inputPendingPublishers=null;
    if(link){check('physical Worker retired',link._retirementComplete,true);check('physical requests cleared',link._pending.size,0);}
    check('physical endpoint cleared',remote.link,null);check('physical ownership cleared',remote._retirementLinks,null);
  }
}
async function main(module) {
  const a=await actor(module),actors=[a];let w,di;
  try {
    w=window(a,'KeybdEvent3888');
    fields(a,a,w,'TID1');modifiers(a,a,w,'TID1');metadata(a,a,w,'TID1');routing(a,a,w,'TID1');
    di=device(a);physicalCases(a,a,w,di,'TID1');
    for(let tid=2;tid<=16;tid++) {
      const b=await actor(module,a,tid);actors.push(b);
      fields(a,b,w,'TID'+tid);modifiers(a,b,w,'TID'+tid);metadata(a,b,w,'TID'+tid);routing(a,b,w,'TID'+tid);
      physicalCases(a,b,w,di,'TID'+tid);
    }
    let entered=false;
    a.setInjectionHook(()=>{if(entered)return;entered=true;actors[1].api('keybd_event',0x42,0x30,0,0x80000001);});
    a.api('keybd_event',0x41,0x1e,0,0xfedcba98);a.setInjectionHook(null);
    check('reentry reached',entered,true);
    check('reentry outer FIFO',w.take(),[w.hwnd,0x100,0x41,0x001e0001,0xfedcba98]);
    check('reentry inner FIFO',w.take(),[w.hwnd,0x100,0x42,0x00300001,0x80000001]);
    a.api('keybd_event',0x41,0x1e,2,0);a.api('keybd_event',0x42,0x30,2,0);w.drain();
    await physical(a,actors[15],w,di);
    a.api('DestroyWindow',w.hwnd);w=null;
    const b=actors[15];
    // The executing Worker owned this TID's cache partition. Reinitialize the
    // dormant local instance before it executes in that partition again.
    b.e.init_thread(15,a.e.get_image_base(),a.e.get_code_start(),a.e.get_code_end(),a.e.get_thunk_base(),a.e.get_thunk_end(),a.e.get_num_thunks(),a.e.get_rsrc_rva());
    w=window(b,'KeybdEventReuse3888');
    a.api('SetMessageExtraInfo',0x13579bdf);
    b.api('keybd_event',0x41,0x1e,0,0xdeadbeef);
    check('retirement seeds actual PM_NOREMOVE',w.take('PeekMessageA',0x100,0x100,0),[w.hwnd,0x100,0x41,0x001e0001,0xdeadbeef]);
    a.e.reset_thread_message_queue(16);
    b.e.init_thread(15,a.e.get_image_base(),a.e.get_code_start(),a.e.get_code_end(),a.e.get_thunk_base(),a.e.get_thunk_end(),a.e.get_num_thunks(),a.e.get_rsrc_rva());
    check('incarnation observation cleared',b.api('GetMessageExtraInfo'),0);
    check('retirement drops retained event',w.take(),null);
    check('other observer survives retirement',a.api('GetMessageExtraInfo'),0x13579bdf);
    b.api('keybd_event',0x41,0x1e,2,0x80000001);
    check('new incarnation input',w.take(),[w.hwnd,0x101,0x41,0xc01e0001,0x80000001]);
  } finally {
    di?.cleanup();if(w)w.owner.api('DestroyWindow',w.hwnd);
    for(const b of actors.reverse())b.cleanup();
  }
}
(async()=>{
  const modulePath=path.resolve(process.env.WINE_TEST_WASM||path.join(__dirname,'../build/wine-assembly.wasm'));
  const bytes=fs.readFileSync(modulePath);
  console.log('module path='+modulePath);console.log('module SHA256='+crypto.createHash('sha256').update(bytes).digest('hex'));
  await main(new WebAssembly.Module(bytes));console.log(JSON.stringify({passed,failed}));
  assert.equal(failed,0,'keybd_event supported batch');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});

