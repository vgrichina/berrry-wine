#!/usr/bin/env node
'use strict';
// Guest Win98 keyboard API compatibility only, never real-user input capture.
// Public x86 MDI setup and TranslateMDISysAccel with actual child callbacks.
// The literal oracle is independent of the production matcher and handler.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const { exports: e, memory, renderer, hostCtx } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const allocations = [], sharedAllocations = [], entries = {};
  let dll = 0, heap = 0, hwnd = 0, client = 0, registered = false, calls = 0, queries = 0;
  const children = [];
  let wndproc = 0, callbackEntries = 0;
  let api, cls, call;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const str = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
  try {
    const pe = makeFixture();
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)), 'authored PE process'); e.set_api_log(0);
    const stackBase = alloc(4096), stack = stackBase + 2048, pc = alloc(128);
    call = (entry, args, callback = false) => {
      const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
      for (const v of args.slice().reverse()) { body.push(0x68); word(v); }
      body.push(0xba); word(entry); body.push(0xff, 0xd2, 0xc3);
      assert(body.length <= 128); put(pc, body);
      const expected = Buffer.alloc(4096, 0x6d);
      put(stackBase, expected); expected.writeUInt32LE(0, 2048);
      args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 2048 - args.length * 4 + i * 4));
      expected.writeUInt32LE(pc + body.length - 1, 2048 - args.length * 4 - 4);
      e.guest_write32(stack, 0);
      const saved = { ebx: 0x12345678, ebp: 0x456789ab, esi: 0x23456789, edi: 0x3456789a };
      for (const [reg, value] of Object.entries(saved)) e['set_' + reg](value);
      e.set_eax(0x81234567); e.set_esp(stack); e.clear_yield(); e.set_eip(pc);
      for (let n = 0; n < 4096 && e.get_eip(); n++) {
        if (e.get_eip() === wndproc) { assert.equal(e.guest_span_cursor_bytes(), 0, "no span across guest callback"); callbackEntries++; }
        e.run(1);
        if (e.get_yield_reason()) {
          assert.equal(e.get_yield_reason(), 5, 'only DLL unload yield');
          const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
          assert(outcome && !outcome.terminal, 'DLL unload serviced');
        }
      }
      assert.equal(e.get_eip(), 0, 'finite x86 return');
      assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall removes exactly all arguments');
      // Window callbacks legitimately use the stack below the original frame.
      if (callback) { assert.deepEqual(bytes(stackBase, 256), expected.subarray(0, 256), "lower stack guards"); }
      if (callback) assert.deepEqual(bytes(stack, 2048), expected.subarray(2048), 'upper stack guards');
      else assert.deepEqual(bytes(stackBase, 4096), expected, 'complete call stack guards');
      for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
      assert.equal(e.guest_span_cursor_bytes(), 0, 'no retained spans');
      assert.equal(e.guest_span_overflow_count(), 0, 'no span overflow');
      calls++; return e.get_eax() >>> 0;
    };
    const kernel = call(e.guest_read32(iat('GetModuleHandleA')), [str('kernel32.dll')]); assert(kernel);
    dll = call(e.guest_read32(iat('LoadLibraryA')), [str('user32.dll')]); assert(dll);
    api = (name, ...args) => {
      if (!entries[name]) {
        entries[name] = call(e.guest_read32(iat('GetProcAddress')),
          [/^(Heap|SetLastError|GetLastError)/.test(name) ? kernel : dll, str(name)]);
        assert(entries[name], name + ' public export');
      }
      return call(entries[name], args, /^(CreateWindowExA|DestroyWindow|TranslateMDISysAccel|SendMessageA|DispatchMessageA)$/.test(name));
    };
    const resolve = name => {
      if (!entries[name]) entries[name] = call(e.guest_read32(iat('GetProcAddress')), [dll, str(name)]);
      assert(entries[name], name); return entries[name];
    };

    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const sharedAlloc = n => {
      const p = api('HeapAlloc', heap, 8, n); assert(p); sharedAllocations.push(p);
      assert(p >= 0x80000000 && p < 0x81000000, 'actual allocated HEAP_SHARED authority');
      assert.equal(api('HeapSize', heap, 0, p), n);
      assert.equal(api('HeapValidate', heap, 0, p), 1); return p;
    };
    const linear = alloc(67), shared = sharedAlloc(67), unrelated = sharedAlloc(73);
    const nested = sharedAlloc(28), nestedLinear = alloc(28), nestedArg = alloc(4);
    const log = alloc(128), count = alloc(4), reenter = alloc(4), nestedResult = alloc(4);
    const delegate = alloc(4), clientArg = alloc(4);
    const unrelatedBytes = Buffer.alloc(73, 0xa7); put(unrelated, unrelatedBytes);
    const nestedBytes = Buffer.alloc(28);
    [0x76543210, 0x101, 0x75, 0x00250001, 0x12345678, 123, 456]
      .forEach((v, i) => nestedBytes.writeUInt32LE(v, i * 4));
    put(nested, nestedBytes); put(nestedLinear, nestedBytes);
    // Real guest stdcall child procedure logs only WM_SYSCOMMAND. Other
    // messages chain to public DefMDIChildProcA, including creation/activation.
    // The delegate switch also lets us prove real child activation and close.
    const translate = resolve('TranslateMDISysAccel'), def = resolve('DefMDIChildProcA');
    wndproc = alloc(256);
    const code = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); code.push(...b); };
    const emit = (...b) => code.push(...b);
    const branches = [], branch = condition => {emit(0x0f, condition); const at=code.length; word(0); branches.push(at);};
    emit(0x81, 0x7c, 0x24, 8); word(0x112); branch(0x85);
    emit(0x8b, 0x0d); word(count); emit(0xc1, 0xe1, 4, 0x81, 0xc1); word(log);
    for (let i=0;i<4;i++) emit(0x8b,0x44,0x24,4+i*4,0x89,0x41,i*4);
    emit(0xff,0x05); word(count);
    emit(0x83,0x3d); word(reenter); emit(1,0x0f,0x85); const skip=code.length; word(0);
    emit(0xc7,0x05); word(reenter); word(0);
    emit(0xff,0x35); word(nestedArg); emit(0xff,0x35); word(clientArg);
    emit(0xb8); word(translate); emit(0xff,0xd0,0xa3); word(nestedResult);
    const afterNested=code.length;
    emit(0x83,0x3d); word(delegate); emit(1); branch(0x84);
    emit(0xb8); word(0xdeadbeef); emit(0xc2,16,0);
    const chain=code.length;
    for(let i=0;i<4;i++) emit(0xff,0x74,0x24,16);
    emit(0xb8); word(def); emit(0xff,0xd0,0xc2,16,0);
    const callback=Buffer.from(code); callback.writeInt32LE(afterNested-skip-4,skip);
    for(const at of branches) callback.writeInt32LE(chain-at-4,at);
    put(wndproc,callback); e.guest_write32(delegate,0); e.guest_write32(reenter,0);
    cls=str('MDISysAccelSharedMSG_2836'); const wc=alloc(40);
    put(wc,Buffer.alloc(40)); e.guest_write32(wc+4,wndproc);
    e.guest_write32(wc+16,0x400000); e.guest_write32(wc+36,cls);
    assert(api('RegisterClassA',wc)); registered=true;
    hwnd=api('CreateWindowExA',0,str('STATIC'),str('MDI frame'),0x80000000,
      31,47,400,300,0,0,0x400000,0); assert(hwnd);
    const ccs=alloc(8); e.guest_write32(ccs,0); e.guest_write32(ccs+4,0xea00);
    client=api('CreateWindowExA',0,str('MDICLIENT'),0,0x50000000,
      0,0,350,240,hwnd,0,0x400000,ccs); assert(client);
    e.guest_write32(clientArg,client);
    const createChild=()=>{
      const mdi=alloc(36); put(mdi,Buffer.alloc(36));
      [cls,str('MDI child'),0x400000,3,4,120,80,0x10000000,0x12345678]
        .forEach((v,i)=>e.guest_write32(mdi+i*4,v));
      const child=api('SendMessageA',client,0x220,0,mdi); assert(child); children.push(child);
      assert.equal(api('GetParent',child),client,'real MDI child parent'); return child;
    };
    const first=createChild(), second=createChild(), third=createChild();
    assert.equal(api('GetDlgCtrlID',first),0xea00,'real MDI first child ID');
    assert.equal(api('SendMessageA',client,0x229,0,0),third,'real newest child active');
    const activate=child=>{
      api('SendMessageA',client,0x222,child,0);
      assert.equal(api('SendMessageA',client,0x229,0,0),child,'public MDI activation');
    };
    const rows=[
      {name:'Ctrl F4',mods:2,key:0x73,cmd:0xf060},
      {name:'Ctrl F6',mods:2,key:0x75,cmd:0xf040},
      {name:'Ctrl Shift F6',mods:3,key:0x75,cmd:0xf050},
      {name:'F4 keyup consumed',mods:2,key:0x73,msg:0x101,consume:true},
      {name:'F6 keyup consumed',mods:2,key:0x75,msg:0x101,consume:true},
      {name:'Shift F6 keyup consumed',mods:3,key:0x75,msg:0x101,consume:true},
      {name:'F4 without Ctrl',key:0x73},
      {name:'F6 Shift only',mods:1,key:0x75},
      {name:'wrong key',mods:2,key:0x74},
      {name:'nonkey',mods:2,key:0x73,msg:0x111},
      {name:'system key excluded',mods:2,key:0x73,msg:0x104},
      {name:'character excluded',mods:2,key:0x73,msg:0x102},
      {name:'null MSG',mods:2,key:0x73,nullMsg:true},
      {name:'null MDI client',mods:2,key:0x73,invalid:0},
      {name:'invalid MDI client',mods:2,key:0x73,invalid:0x7fff1234},
      {name:'ordinary window not MDI',mods:2,key:0x73,frame:true},
      {name:'no active child still consumed',mods:2,key:0x73,consume:true,noActive:true},
      {name:'reentry',mods:2,key:0x75,cmd:0xf040,nested:true},
    ];
    // Complete all literal linear controls before the first actual shared MSG.
    for(const [label,p,other] of [['linear',linear,shared],['shared',shared,linear]]) {
      for(const offset of [16,17,18,19,39]) for(const row of rows) {
        activate(row.noActive?0:second);
        const expected=Buffer.from(Array.from({length:67},(_,i)=>(i*13+queries*17)&255));
        const message=Buffer.alloc(28);
        [0x76543210,row.msg??0x100,row.key,0x20000001,0xa1b2c3d4,0xfffffff1,0x12345678]
          .forEach((v,i)=>message.writeUInt32LE(v>>>0,i*4));
        message.copy(expected,offset); put(p,expected); const inactive=bytes(other,67);
        for(const [i,vk] of [16,17,18].entries()) renderer.pokeKeyDownState(vk,!!((row.mods||0)&(1<<i)));
        put(log,Buffer.alloc(128,0xcd)); e.guest_write32(count,0);
        e.guest_write32(reenter,row.nested?1:0); e.guest_write32(nestedResult,0xabcdef01);
        e.guest_write32(nestedArg,label==='linear'?nestedLinear:nested);
        api('SetLastError',0x13572468);
        console.log(JSON.stringify({begin:row.name,label,offset,queries}));
        const result=api('TranslateMDISysAccel',row.frame?hwnd:row.invalid??client,row.nullMsg?0:p+offset);
        assert.equal(result,row.cmd!==undefined||row.consume?1:0,row.name+' exact BOOL');
        assert.equal(api('GetLastError'),0x13572468,'LastError preserved');
        const records=row.cmd===undefined?[]:[[second,0x112,row.cmd,0]];
        assert.equal(e.guest_read32(count),records.length,'synchronous command count');
        records.forEach((record,i)=>assert.deepEqual(Array.from({length:4},(_,j)=>e.guest_read32(log+i*16+j*4)>>>0),record,'literal command arguments'));
        assert.deepEqual(bytes(log+records.length*16,128-records.length*16),Buffer.alloc(128-records.length*16,0xcd),'callback log guards');
        if(row.nested) assert.equal(e.guest_read32(nestedResult),1,'nested public keyup consumes without send');
        assert.equal(api('SendMessageA',client,0x229,0,0),row.noActive?0:second,'command recorder preserves active child');
        assert.deepEqual(bytes(p,67),expected,'full MSG allocation immutable');
        assert.deepEqual(bytes(other,67),inactive,'inactive allocation immutable');
        assert.deepEqual(bytes(nested,28),nestedBytes,'nested shared immutable');
        assert.deepEqual(bytes(nestedLinear,28),nestedBytes,'nested linear immutable');
        assert.deepEqual(bytes(unrelated,73),unrelatedBytes,'unrelated shared guards'); queries++;
      }
      // Chain through the real default child procedure: forward/reverse
      // activation and close are observed through public APIs and host windows.
      e.guest_write32(delegate,1);
      for(const [key,shift,expectedActive] of [[0x75,false,third],[0x75,true,first]]) {
        activate(second); put(p,Buffer.alloc(67,0)); e.guest_write32(p+20,0x100);e.guest_write32(p+24,key);
        renderer.pokeKeyDownState(17,true);renderer.pokeKeyDownState(16,shift);
        e.guest_write32(count,0);
        assert.equal(api('TranslateMDISysAccel',client,p+16),1);
        assert.equal(api('SendMessageA',client,0x229,0,0),expectedActive,'default child changes active sibling');queries++;
      }
      const closing=createChild(); activate(closing); e.guest_write32(p+24,0x73);
      renderer.pokeKeyDownState(16,false); e.guest_write32(count,0);
      assert.equal(api('TranslateMDISysAccel',client,p+16),1);
      const closeMsg=alloc(28);
      assert.equal(api('PeekMessageA',closeMsg,closing,0x10,0x10,1),1,'SC_CLOSE posts WM_CLOSE');
      assert.deepEqual(Array.from({length:4},(_,i)=>e.guest_read32(closeMsg+i*4)>>>0),[closing,0x10,0,0],'literal posted close');
      api('DispatchMessageA',closeMsg);
      assert.equal(api('IsWindow',closing),0,'dispatch of posted close destroys real child');
      assert(!renderer.windows[closing],'closed child retired from renderer');queries++;
      e.guest_write32(delegate,0);
    }
    assert.equal(queries,rows.length*10+6);
    for(const p of sharedAllocations) assert.equal(api('HeapValidate',heap,0,p),1);
  } finally {
    try {
      const errors=[],clean=f=>{try{f();}catch(error){errors.push(error);}};
      for(const vk of [16,17,18]) renderer.pokeKeyDownState(vk,false);
      for(const child of children.reverse()) if(api && api('IsWindow',child)) clean(()=>assert.equal(api('DestroyWindow',child),1));
      if(client) clean(()=>assert.equal(api('DestroyWindow',client),1));
      if(hwnd) clean(()=>{assert.equal(api('DestroyWindow',hwnd),1);assert(!renderer.windows[hwnd]);});
      if(registered) clean(()=>assert.equal(api('UnregisterClassA',cls,0x400000),1));
      for(const p of sharedAllocations.reverse()) clean(()=>assert.equal(api('HeapFree',heap,0,p),1));
      if(heap) clean(()=>assert.equal(api('HeapDestroy',heap),1));
      if(dll) clean(()=>assert.equal(call(e.guest_read32(iat('FreeLibrary')),[dll]),1));
      for(const p of allocations.reverse()) clean(()=>e.guest_free(p));
      assert.deepEqual(errors,[],'cleanup succeeded');assert.equal(e.guest_span_cursor_bytes(),0);
      console.log('cleanup PASS windows/class/shared allocations/heap/DLL/guest allocations');
    } finally {if(hostCtx.stopAudio) hostCtx.stopAudio();}
  }
  console.log(JSON.stringify({passed:true,calls,queries,callbackEntries,fullGuards:true,stdcall:true,nonvolatiles:true,resourcesClosed:true,
    moduleSHA256:crypto.createHash('sha256').update(wasm).digest('hex')}));
}
main().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
