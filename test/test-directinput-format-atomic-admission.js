'use strict';

// Public LoadLibrary/GetProcAddress factory and guest x86 COM vtable calls.
// https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee417894(v=vs.85)
// Custom format rejection must preserve installed offsets and pending input.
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
  if (process.env.DI_FORMAT_MODULE_OUT) fs.writeFileSync(process.env.DI_FORMAT_MODULE_OUT, zlib.gzipSync(bytes));
  const module = new WebAssembly.Module(bytes), failures = [];
  let checks = 0;
  const equal = (a, b, label) => {
    checks++;
    try { assert.deepEqual(a, b, label); }
    catch { failures.push({ label, actual: a, expected: b }); }
  };
  for (const rpc of [false, true]) {
    let rpcCalls = 0;
    const { exports: e, memory, renderer } = await bootRenderHarness({ fonts: 'none', prebuiltModule: module,
      beforeInstantiate(ctx, host) {
        host.get_ticks = () => 1000;
        ctx.renderer._guestNowMs = ctx.renderer._inputNowMs = () => 1000;
        if (!rpc) return;
        const sigs = Object.fromEntries(['get_mouse_buttons_live', 'di_mouse_receipt', 'queue_mouse_input',
          'di_keyboard_buffer', 'get_key_down_state', 'queue_keyboard_input'].map(n => [n, signatures[n]]));
        const broker = RPC.createMainBroker(host.memory, { ...host }, sigs);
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
    const area = alloc(352), data = area + 16, count = alloc(4), state = alloc(64);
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
      assert(n<=16,'bounded records');
      const records=Array.from({length:n},(_,i)=>Array.from({length:4},(_,j)=>rd(data+i*20+j*4)));
      equal([...raw(area,16),...raw(data+n*20,336-n*20)],Array(352-n*20).fill(165),'output perimeter');
      for(let i=0;i<n;i++)equal(rd(data+i*20+16),0xa5a5a5a5,'stride padding');
      return {hr,records};
    }
    const pairs=p=>p.records.map(r=>[r[0],r[1]|0]);
    const keyboard=device(true), mouse=device(false);
    const goodKeys=[[7,0x1e0c],[11,0x390c]], goodMouse=[[8,3],[0,0x103],[15,0x30c]];
    const keyBad=[
      ['overlapping keys',[[1,0x1e0c],[1,0x390c]]],
      ['late out of range',[[2,0x1e0c],[16,0x390c]]],
      ['wrapped offset',[[2,0x1e0c],[0xffffffff,0x390c]]]
    ];
    const mouseBad=[
      ['overlapping axes',[[4,3],[4,0x103]]],
      ['button within axis',[[4,3],[6,0x30c]]],
      ['axis covers earlier button',[[7,0x30c],[4,3]]],
      ['late out of range',[[4,3],[16,0x103]]],
      ['late misaligned axis',[[4,3],[2,0x103]]]
    ];
    for(const [obj,good,bad,isKey] of [[keyboard,goodKeys,keyBad,true],[mouse,goodMouse,mouseBad,false]]) {
      for(const [name,list] of bad) {
        equal(format(obj,good),0,'install working '+name);
        const hr=format(obj,list);
        equal(hr,0x80070057,'reject '+name);
        console.log(JSON.stringify({rpc,name,rejectedHRESULT:hr}));
        equal(com(obj,7),0,'Acquire preserved format');
        if(!isKey)equal(poll(obj).records,[],'initialize mouse');
        if(isKey){renderer.handleKeyDown(65);renderer.handleKeyUp(65);renderer.handleKeyDown(32);renderer.handleKeyUp(32);}
        else renderer.handleRelativeMouseMove(5,-3,{guestCounts:true});
        const peek=poll(obj,1);
        equal(peek.hr,0,'PEEK status');
        equal(pairs(peek),isKey?[[7,128],[7,0],[11,128],[11,0]]:[[8,5],[0,-3]],'old offsets survive '+name);
        // Both valid and malformed mutation while acquired reject before input
        // collection; caller descriptors remain separate from the installed map.
        equal(format(obj,good,32),0x800700aa,'acquired valid mutation');
        equal(format(obj,list),0x800700aa,'acquired malformed mutation');
        equal(poll(obj,1),peek,'failed mutations preserve full PEEK metadata');
        equal(poll(obj),peek,'consume once after failed mutations');
        equal(poll(obj).records,[],'fully drained');
        equal(com(obj,8),0,'Unacquire');
      }
    }
    // Adjacent intervals, repeated replacements, and caller mutation are legal.
    for(let cycle=0;cycle<3;cycle++) {
      equal(format(mouse,[[0,3],[4,0x103],[8,0x30c]]),0,'adjacent axis/button ranges');
      raw(objects,48).fill(255);
      equal(com(mouse,7),0,'Acquire copied map');
      renderer.handleRelativeMouseMove(2,3,{guestCounts:true});
      equal(pairs(poll(mouse)),[[0,2],[4,3]],'adjacent copied offsets');
      equal(com(mouse,8),0,'replacement Unacquire');
    }
    for(const obj of [keyboard,mouse])equal(com(obj,2),0,'Release device');
    equal(com(root,2),0,'Release root');
    if(rpc)assert(rpcCalls>0,'production broker used');
    console.log(JSON.stringify({rpc,rpcCalls,calls,checks,failures}));
  }
  assert.equal(failures.length,0,JSON.stringify(failures));
  console.log('PASS public COM custom-format atomic admission and acquired immutability');
})().catch(error=>{console.error(error.stack);process.exitCode=1;});
