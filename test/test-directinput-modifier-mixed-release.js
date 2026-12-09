'use strict';

// Public LoadLibrary/GetProcAddress factory and guest x86 COM vtable calls.
// https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee417894(v=vs.85)
// Numeric release resets numeric and physical owners; each admitted down needs its release.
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
  if (process.env.DI_MODIFIER_MODULE_OUT) fs.writeFileSync(process.env.DI_FORMAT_MODULE_OUT, zlib.gzipSync(bytes));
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
      assert(n<=16,'bounded records');
      const records=Array.from({length:n},(_,i)=>Array.from({length:4},(_,j)=>rd(data+i*20+j*4)));
      equal([...raw(area,16),...raw(data+n*20,336-n*20)],Array(352-n*20).fill(165),'output perimeter');
      for(let i=0;i<n;i++)equal(rd(data+i*20+16),0xa5a5a5a5,'stride padding');
      return {hr,records};
    }
    const pairs=p=>p.records.map(r=>[r[0],r[1]|0]);
    const keyboard=device(true);
    const aliases=[
      {vk:16,diks:[42,54],codes:['ShiftLeft','ShiftRight']},
      {vk:17,diks:[29,157],codes:['ControlLeft','ControlRight']},
      {vk:18,diks:[56,184],codes:['AltLeft','AltRight']},
      {vk:13,diks:[28,156],codes:['Enter','NumpadEnter']}
    ];
    const edge=(a,side,down)=>renderer[down?'handleKeyDown':'handleKeyUp'](a.vk,side===null?undefined:{code:a.codes[side]});
    function immediate(size,offsets,want,label){
      publishBoundary();
      raw(state,256).fill(165);
      equal(com(keyboard,9,size,state),0,label+' state HRESULT');
      equal(offsets.map(o=>raw(state,size)[o]),want,label+' state bytes');
      equal([...raw(state+size,256-size)],Array(256-size).fill(165),label+' state guard');
    }
    for(const a of aliases)for(const selection of ['standard','left','right','both']) {
      const standard=selection==='standard';
      const selected=standard?Array.from({length:256},(_,dik)=>[dik,(dik<<8)|12]):
        selection==='left'?[[11,(a.diks[0]<<8)|12]]:selection==='right'?[[7,(a.diks[1]<<8)|12]]:
        [[7,(a.diks[1]<<8)|12],[11,(a.diks[0]<<8)|12]];
      const size=standard?256:16, offsets=standard?a.diks:selection==='left'?[11]:selection==='right'?[7]:[11,7];
      const ofs=side=>standard?a.diks[side]:side===0?11:7;
      const includes=side=>standard||selection==='both'||selection===(side===0?'left':'right');
      const representative=selection==='right'?7:ofs(0);
      equal(format(keyboard,selected,size),0,'SetDataFormat '+selection);
      equal(com(keyboard,7),0,'Acquire '+selection);
      for(const sides of [[0],[1],[0,1],[1,0]]) {
        const label=JSON.stringify({rpc,vk:a.vk,selection,sides});
        // A legacy numeric press has an explicit aggregate owner. A later
        // physical press must not discard that owner's release when a numeric
        // keyup resets all owners. Compare actual COM state and FIFO edges.
        edge(a,null,true);immediate(size,offsets,offsets.map(()=>128),label+' numeric down');
        for(const side of sides)edge(a,side,true);
        const wantDown=[[representative,128],...sides.filter(includes).map(s=>[ofs(s),128])];
        equal(pairs(poll(keyboard)),wantDown,label+' admitted down records');
        edge(a,null,false);
        immediate(size,offsets,offsets.map(()=>0),label+' reset release');
        const wantUp=[[representative,0],...[0,1].filter(s=>sides.includes(s)&&includes(s)).map(s=>[ofs(s),0])];
        const peek=poll(keyboard,1);
        equal(pairs(peek),wantUp,label+' release records include numeric owner');
        equal(poll(keyboard,1),peek,label+' repeated PEEK metadata');
        equal(poll(keyboard),peek,label+' consume exactly once');
        equal(pairs(poll(keyboard)),[],label+' drained');
        for(const side of sides)edge(a,side,false);
        equal(pairs(poll(keyboard)),[],label+' stale physical release suppressed');
      }
      // Physical-only injection keeps the selected side, including omission.
      for(const side of [0,1]) {
        edge(a,side,true);edge(a,side,false);
        equal(pairs(poll(keyboard)),includes(side)?[[ofs(side),128],[ofs(side),0]]:[],
          'physical identity '+selection+' side='+side);
      }
      // Numeric-only input keeps the lowest selected DIK representative.
      edge(a,null,true);edge(a,null,false);
      equal(pairs(poll(keyboard)),[[representative,128],[representative,0]],'numeric fallback');
      equal(com(keyboard,8),0,'Unacquire');
    }
    equal(com(keyboard,2),0,'Release device');equal(com(root,2),0,'Release root');
    console.log(JSON.stringify({rpc,calls,rpcCalls,checks,failures}));
  }
  console.log(JSON.stringify({checks,failures}));
  assert.equal(failures.length,0,'public modifier mixed-release regression');
})().catch(error=>{console.error(error);process.exitCode=1;});
