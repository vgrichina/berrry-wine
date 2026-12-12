'use strict';

// Public LoadLibrary/GetProcAddress factory and guest x86 COM vtable calls.
// https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee417921(v=vs.85)
// Cooperative configuration precedes acquisition; a live acquisition must keep
// its native settings and host binding until Unacquire.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const RPC = require('../lib/guest-rpc');
const signatures = require('../lib/host-import-sigs.generated.json').sigs;

(async () => {
  let bytes = process.argv[2] ? fs.readFileSync(process.argv[2]) : require('./compile-src').compileSrcWasm();
  if (bytes[0] === 0x1f) bytes = zlib.gunzipSync(bytes);
  console.log('module SHA256=' + crypto.createHash('sha256').update(bytes).digest('hex'));
  if (process.env.DI_COOPERATIVE_MODULE_OUT) fs.writeFileSync(process.env.DI_REACQUIRE_MODULE_OUT, zlib.gzipSync(bytes));
  const module = new WebAssembly.Module(bytes), failures = [];
  let checks = 0;
  const equal = (a, b, label) => {
    checks++;
    try { assert.deepEqual(a, b, label); }
    catch { failures.push({ label, actual: a, expected: b }); }
  };
  for (const rpc of [false, true]) {
    let rpcCalls = 0;
    let publishBoundary = () => {};
    const { exports: e, memory, renderer } = await bootRenderHarness({ fonts: 'none', prebuiltModule: module,
      beforeInstantiate(ctx, host) {
        host.get_ticks = () => 1000;
        ctx.renderer._guestNowMs = ctx.renderer._inputNowMs = () => 1000;
        if (!rpc) return;
        const sigs = Object.fromEntries(['get_mouse_buttons_live', 'di_mouse_receipt', 'queue_mouse_input',
          'di_keyboard_buffer', 'get_key_down_state', 'queue_keyboard_input'].map(n => [n, signatures[n]]));
        const broker = RPC.createMainBroker(host.memory, { ...host }, sigs);
        publishBoundary = () => broker.publish({});
        const worker = RPC.createWorkerImports(host.memory, sigs, m => { rpcCalls++; broker.serveRpc(m.slot); }, { slot: 2 });
        Object.assign(host, worker.imports.host);
      } });
    const pe = makeFixture();
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length))); e.init_dx_com_thunks(); e.set_api_log(0);
    const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); return p; };
    const wr = (p, v) => e.guest_write32(p, v >>> 0), rd = p => e.guest_read32(p) >>> 0;
    const raw = (p, n) => new Uint8Array(memory.buffer, e.guest_to_wasm(p) >>> 0, n);
    const str = s => { const p = alloc(s.length + 1); Buffer.from(s + '\0').forEach((v, i) => e.guest_write8(p + i, v)); return p; };
    const stackBase = alloc(512), stack = stackBase + 128;
    let code = alloc(65536), calls = 0;
    function call(entry, args) {
      raw(stackBase, 512).fill(165); wr(stack, 0);
      args.forEach((v, i) => wr(stack + 4 + i * 4, v));
      const before = Buffer.from(raw(stackBase, 512));
      e.set_esp(stack); e.clear_yield(); e.set_eip(entry);
      for (let i = 0; i < 32 && e.get_eip(); i++) e.run(64);
      assert.equal(e.get_eip(), 0, 'bounded guest return');
      equal(e.get_esp() >>> 0, stack + 4 + args.length * 4, 'stdcall ESP');
      equal(Buffer.from(raw(stackBase, 512)), before, 'caller stack guards');
      calls++; return e.get_eax() >>> 0;
    }
    function com(obj, slot, ...args) {
      const b = Buffer.from([0xb8, 0, 0, 0, 0, 0x8b, 0x10, 0xff, 0xa2, 0, 0, 0, 0]);
      b.writeUInt32LE(obj, 1); b.writeUInt32LE(slot * 4, 9);
      const pc = code; code += 32; b.forEach((v, i) => e.guest_write8(pc + i, v));
      return call(pc, [obj, ...args]);
    }
    const dll = call(rd(iat('LoadLibraryA')), [str('dinput.dll')]); assert(dll);
    const factory = call(rd(iat('GetProcAddress')), [dll, str('DirectInputCreateA')]); assert(factory);
    const out = alloc(4), guid = alloc(16);
    equal(call(factory, [0x400000, 0x700, out, 0]), 0, 'public factory');
    const root = rd(out);

    const fmt = alloc(24), objects = alloc(4096), prop = alloc(20);
    const area = alloc(352), data = area + 16, count = alloc(4), state = alloc(256);
    function device(keyboard) {
      [keyboard ? 0x6f1d2b61 : 0x6f1d2b60, 0x11cfd5a0, 0x4544c7bf, 0x00005453].forEach((v,i)=>wr(guid+i*4,v));
      equal(com(root,3,guid,out,0),0,'CreateDevice');
      const obj=rd(out);
      [20,16,0,0,16].forEach((v,i)=>wr(prop+i*4,v));
      equal(com(obj,6,1,prop),0,'buffer property');
      return obj;
    }
    function format(obj,list,size=16) {
      [24,16,2,size,list.length,objects].forEach((v,i)=>wr(fmt+i*4,v));
      list.forEach(([ofs,type],i)=>[0,ofs,type,0].forEach((v,j)=>wr(objects+i*16+j*4,v)));
      return com(obj,11,fmt);
    }
    function poll(obj,flags=0) {
      raw(area,352).fill(165);wr(count,16);
      const hr=com(obj,10,20,data,count,flags), n=rd(count);
      equal(hr,0,'GetDeviceData HRESULT');
      assert(n<=16,'bounded records');
      const records=Array.from({length:n},(_,i)=>Array.from({length:4},(_,j)=>rd(data+i*20+j*4)));
      equal([...raw(area,16),...raw(data+n*20,336-n*20)],Array(352-n*20).fill(165),'output perimeter');
      for(let i=0;i<n;i++)equal(rd(data+i*20+16),0xa5a5a5a5,'stride padding');
      return {hr,records};
    }
    const user = call(rd(iat('LoadLibraryA')), [str('user32.dll')]);
    const apis = new Map();
    function api(name, ...args) {
      if (!apis.has(name)) apis.set(name, call(rd(iat('GetProcAddress')), [user,str(name)]));
      assert(apis.get(name),name); return call(apis.get(name),args);
    }
    const createWindow = (style,parent=0) => api('CreateWindowExA',0,str('STATIC'),str('cooperation'),style,0,0,320,200,parent,0,0x400000,0);
    const a=createWindow(0x90000000), b=createWindow(0x90000000);
    const child=createWindow(0x50000000,a), dead=createWindow(0x90000000);
    assert(a && b && child && dead); equal(api('DestroyWindow',dead),1,'destroyed window control');
    const desktop=api('GetDesktopWindow'); assert(desktop);
    const coop=(obj,hwnd,flags)=>com(obj,13,hwnd,flags);
    const pairs=p=>p.records.map(r=>[r[0],r[1]|0]);
    function notAcquired(obj,label,hr=0x8007000c) {
      raw(state,256).fill(165);wr(count,16);raw(area,352).fill(165);
      equal(com(obj,9,16,state),hr,label+' state denied');
      equal([...raw(state,256)],Array(256).fill(165),label+' state unchanged');
      equal(com(obj,10,20,data,count,0),hr,label+' FIFO denied');
      equal(rd(count),16,label+' count unchanged');
      equal([...raw(area,352)],Array(352).fill(165),label+' FIFO unchanged');
    }
    for (const keyboard of [false,true]) {
      const obj=device(keyboard), label=keyboard?'keyboard':'mouse';
      assert.equal(format(obj,keyboard?[[5,0x110c]]:[[0,3],[4,0x103],[12,0x30c]]),0);
      const input=()=> keyboard
        ? (renderer.handleKeyDown(87),renderer.handleKeyUp(87))
        : renderer.handleRelativeMouseMove(7,-5,{guestCounts:true});
      const expected=keyboard?[[5,128],[5,0]]:[[0,7],[4,-5]];
      equal(com(obj,8),1,label+' initial Unacquire');
      // Historical flag/window validation order and compatibility are controls.
      // Retain all previously accepted low-five-bit combinations, even those
      // for which this emulator does not implement platform exclusivity.
      for(let flags=0;flags<64;flags++) {
        const valid=(flags&~31)===0 && [1,2].includes(flags&3) && [4,8].includes(flags&12);
        equal(coop(obj,a,flags),valid?0:0x80070057,label+' flag matrix '+flags);
      }
      for(const hwnd of [child,dead,0xdead,0])
        equal(coop(obj,hwnd,6),0x80070006,label+' invalid window '+hwnd);
      equal(coop(obj,0,10),0,label+' NULL background desktop compatibility');
      equal(coop(obj,desktop,6),0,label+' explicit desktop compatibility');
      equal(coop(obj,b,6),0,label+' second top-level');
      equal(coop(obj,a,10),0,label+' background configuration');
      equal(com(obj,7),0,label+' acquire background');
      for(const [hwnd,flags] of [[a,10],[b,6],[a,5],[0,10],[a,22]]) {
        input();
        equal(coop(obj,hwnd,flags),0x800700aa,label+' acquired cooperative change '+hwnd+':'+flags);
        equal(com(obj,7),1,label+' rejected change keeps acquisition');
        equal(pairs(poll(obj,1)),expected,label+' rejected change preserves queued input');
        equal(pairs(poll(obj)),expected,label+' rejected change preserves consumable input');
        equal(pairs(poll(obj)),[],label+' queue consumed once');
      }
      // Invalid calls must keep their historical errors even while acquired.
      equal(coop(obj,child,6),0x80070006,label+' acquired child validation');
      equal(coop(obj,a,0),0x80070057,label+' acquired flag validation');
      input();equal(com(obj,8),0,label+' release active acquisition');
      input();equal(com(obj,8),1,label+' repeat Unacquire during input gap');
      publishBoundary();notAcquired(obj,label+' gap');
      equal(coop(obj,b,10),0,label+' change after Unacquire');
      equal(com(obj,7),0,label+' new acquisition');
      equal(pairs(poll(obj)),[],label+' old and gap FIFO excluded');
      input();equal(pairs(poll(obj)),expected,label+' new acquisition input');
      equal(com(obj,8),0,label+' final Unacquire');
      equal(com(obj,8),1,label+' repeat final Unacquire');
      if(keyboard) {
        // An unobserved foreground loss clears the acquisition before checking
        // whether a cooperative change is allowed. No GetState/GetData first.
        api('SetForegroundWindow',a);equal(coop(obj,a,6),0,'foreground setup');
        equal(com(obj,7),0,'foreground Acquire');
        api('SetForegroundWindow',b);api('SetForegroundWindow',a);
        equal(coop(obj,b,10),0,'cooperation after sticky focus loss');
        notAcquired(obj,'cooperation after focus loss',0x8007001e);
        equal(com(obj,7),0,'background Acquire after focus loss');
        input();equal(pairs(poll(obj)),expected,'focus-loss reconfiguration fresh input');
        equal(com(obj,8),0,'focus-loss final Unacquire');
      }
      equal(com(obj,2),0,label+' release');
    }
    equal(com(root,2),0,'release factory');
    for(const hwnd of [child,b,a])equal(api('DestroyWindow',hwnd),1,'destroy live window');
    console.log(JSON.stringify({rpc,rpcCalls,calls,checks,failures:failures.length}));
  }
  console.log(JSON.stringify({checks,failures}));
  assert.equal(failures.length,0,'cooperative configuration must preserve a live acquisition');
})().catch(error=>{console.error(error.stack);process.exitCode=1;});

