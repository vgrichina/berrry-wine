'use strict';

// Public LoadLibrary/GetProcAddress factory and guest x86 COM vtable calls.
// https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee417894(v=vs.85)
// A successful mouse reacquire starts fresh motion and FIFO consumption.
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
  if (process.env.DI_REACQUIRE_MODULE_OUT) fs.writeFileSync(process.env.DI_REACQUIRE_MODULE_OUT, zlib.gzipSync(bytes));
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
    let keyboardFailure = 0, afterMouseAcquire = () => {};
    const { exports: e, memory, renderer } = await bootRenderHarness({ fonts: 'none', prebuiltModule: module,
      beforeInstantiate(ctx, host) {
        host.get_ticks = () => 1000;
        ctx.renderer._guestNowMs = ctx.renderer._inputNowMs = () => 1000;
        const keyboardBuffer = host.di_keyboard_buffer, receipt = host.di_mouse_receipt;
        host.di_keyboard_buffer = (device, op, value) =>
          op === keyboardFailure ? 1 : keyboardBuffer(device, op, value);
        host.di_mouse_receipt = (...args) => {
          const result = receipt(...args);
          if (args[1] === 7) afterMouseAcquire();
          return result;
        };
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
    const pairs=p=>p.records.map(r=>[r[0],r[1]|0]);
    const mouse=device(false);
    const unformatted=device(false);
    assert.equal(format(mouse,[[0,3],[4,0x103],[8,0x203],[12,0x30c],[13,0x40c],[14,0x50c]]),0,'mouse format');
    const move=(x,y)=>renderer.handleRelativeMouseMove(x,y,{guestCounts:true});
    const wheel=()=>renderer.handleWheel(20,20,1);
    function immediate(want,label) {
      publishBoundary(); raw(state,256).fill(165);
      equal(com(mouse,9,16,state),0,label+' HRESULT');
      equal([0,4,8,12].map(o=>rd(state+o)|0),want,label);
      equal([...raw(state+16,240)],Array(240).fill(165),label+' perimeter');
    }
    // No synthetic state seeding: all old and new deltas enter via the renderer.
    move(41,-23);
    equal(com(mouse,7),0,'initial Acquire');
    immediate([0,0,0,0],'initial Acquire drops pre-acquire motion');
    equal(pairs(poll(mouse)),[],'initial Acquire drops pre-acquire FIFO');
    for(const overflow of [false,true])for(const observeFirst of ['state','data']) {
      const label=JSON.stringify({rpc,overflow,observeFirst});
      move(7,-5);
      equal(com(unformatted,7),0x80070057,'failed Acquire leaves active mouse input intact');
      equal(com(mouse,7),1,'already acquired preserves unread input');
      immediate([7,-5,0,0],label+' repeated Acquire keeps state');
      equal(pairs(poll(mouse)),[[0,7],[4,-5]],label+' repeated Acquire keeps FIFO');
      // Leave old acquired input unread, add input during the unacquired gap,
      // then reacquire without polling anything during the gap.
      move(19,-11); equal(com(mouse,8),0,label+' Unacquire');
      move(-13,17);wheel();
      if(overflow)for(let i=0;i<80;i++){move(2,-3);wheel();}
      raw(state,16).fill(165);
      equal(com(mouse,9,16,state),0x8007000c,label+' unacquired state refuses');
      equal([...raw(state,16)],Array(16).fill(165),label+' refused state untouched');
      equal(com(mouse,7),0,label+' reacquire');
      // Both consumption orders must start empty; neither API clears the other.
      if(observeFirst==='state')immediate([0,0,0,0],label+' fresh state');
      equal(pairs(poll(mouse,1)),[],label+' fresh FIFO peek');
      equal(pairs(poll(mouse)),[],label+' fresh FIFO read');
      if(observeFirst==='data')immediate([0,0,0,0],label+' fresh state');
      move(-4,9);wheel();
      const peek=poll(mouse,1);
      equal(pairs(peek),[[0,-4],[4,9],[8,-120]],label+' new input survives');
      equal(poll(mouse,1),peek,label+' PEEK stable');
      immediate([-4,9,-120,0],label+' new immediate input survives');
      equal(poll(mouse),peek,label+' state does not consume FIFO');
      equal(pairs(poll(mouse)),[],label+' consume once');
      immediate([0,0,0,0],label+' state consumed once');
    }
    // A held physical button remains down across acquisition; historical edges
    // are discarded and a subsequent real release is reported exactly once.
    renderer.handleMouseDown(20,20,0);
    equal(pairs(poll(mouse)),[[12,128]],'old acquired press');
    equal(com(mouse,8),0,'button Unacquire');
    equal(com(mouse,7),0,'held-button reacquire');
    immediate([0,0,0,128],'held button is current state');
    equal(pairs(poll(mouse)),[],'no invented held-button edge');
    renderer.handleMouseUp(20,20,0);
    equal(pairs(poll(mouse)),[[12,0]],'new release survives');
    immediate([0,0,0,0],'button releases after reacquire');
    equal(com(mouse,8),0,'boundary Unacquire');move(31,-29);
    afterMouseAcquire=()=>{move(3,-8);afterMouseAcquire=()=>{};};
    equal(com(mouse,7),0,'input arriving at host receipt boundary');
    immediate([3,-8,0,0],'new receipt-boundary state survives');
    equal(pairs(poll(mouse)),[[0,3],[4,-8]],'new receipt-boundary FIFO survives');
    equal(com(mouse,8),0,'final Unacquire');equal(com(mouse,2),0,'release mouse');
    equal(com(unformatted,2),0,'release unformatted device');
    // Failure injection only at the real producer's admission/commit calls.
    // Public reads must stay unacquired and a subsequent acquisition starts clean.
    const keyboard=device(true);
    assert.equal(format(keyboard,[[5,0x110c]]),0,'keyboard W format');
    for(const op of [12,10]) {
      keyboardFailure=op;
      equal(com(keyboard,7),0x8007000e,'failed keyboard admission/commit');
      keyboardFailure=0;
      renderer.handleKeyDown(87);renderer.handleKeyUp(87);publishBoundary();
      equal(com(keyboard,9,16,state),0x8007000c,'failed Acquire stays unacquired');
      equal(com(keyboard,7),0,'keyboard recovery Acquire');
      equal(pairs(poll(keyboard)),[],'failed Acquire leaked no input');
      renderer.handleKeyDown(87);renderer.handleKeyUp(87);
      equal(pairs(poll(keyboard)),[[5,128],[5,0]],'fresh keyboard input after failure');
      equal(com(keyboard,8),0,'keyboard Unacquire');
    }
    equal(com(keyboard,2),0,'release keyboard');
    equal(com(root,2),0,'release factory');
    console.log(JSON.stringify({rpc,rpcCalls,calls,checks,failures:failures.length}));
  }
  console.log(JSON.stringify({checks,failures}));
  assert.equal(failures.length,0,'mouse acquisition must discard old input and retain new input');
})().catch(error=>{console.error(error.stack);process.exitCode=1;});

