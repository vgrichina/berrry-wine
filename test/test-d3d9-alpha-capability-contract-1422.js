#!/usr/bin/env node
'use strict';
// Windows 98 emulator D3D9 alpha capability contract; public compiled-x86 COM.
// D3DCMPFUNC and D3DCAPS9: https://learn.microsoft.com/en-us/windows/win32/direct3d9/alpha-testing-state
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const apis = require('../src/api_table.json');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', sha(wasm));
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'none', width: 7, height: 6, prebuiltModule: new WebAssembly.Module(wasm),
    beforeInstantiate(ctx) {
      ctx.d3d9GpsBackend = 'software'; ctx.d3d9Programmable = true;
      ctx.createCanvas = (w, h) => require('../lib/canvas-compat').createCanvas(w, h);
    },
  });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0); e.init_dx_com_thunks();
  const allocations = [], libraries = [], entries = {};
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const r = p => e.guest_read32(p) >>> 0, w = (p, v) => e.guest_write32(p, v >>> 0);
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const fill = (p, n) => { for (let i = 0; i < n; i++) e.guest_write8(p + i, (0x53 + i * 17) & 255); };
  const string = s => {
    const b = Buffer.from(s + '\0', 'latin1'), p = alloc(b.length);
    b.forEach((v, i) => e.guest_write8(p + i, v)); return p;
  };
  const stackBlock = alloc(8192), stack = stackBlock + 4096;
  let calls = 0;
  function call(entry, args, object = 0, slot = 0) {
    const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
    for (const arg of args.slice().reverse()) { body.push(0x68); word(arg); }
    if (object) {
      assert.equal(r(entry), 0xcaca0010, 'published COM thunk');
      body.push(0xb8); word(object); body.push(0x8b, 0x00, 0xff, 0x90); word(slot * 4);
    } else { body.push(0xb8); word(entry); body.push(0xff, 0xd0); }
    body.push(0xc3);
    const block = alloc(body.length + 32), code = block + 16;
    fill(block, body.length + 32);
    body.forEach((v, i) => e.guest_write8(code + i, v));
    const codeBefore = bytes(block, body.length + 32);
    fill(stackBlock, 8192); w(stack, 0);
    const stackBefore = bytes(stackBlock, 8192), argBase = stack - args.length * 4;
    const saved = { ebx: 0x12345678, esi: 0x23456789, edi: 0x3456789a, ebp: 0x456789ab };
    for (const [reg, value] of Object.entries(saved)) e['set_' + reg](value);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 64 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(), 5, 'only expected DLL unload yield');
        const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
        assert(outcome && !outcome.terminal, 'public DLL unload completed');
      }
    }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall cleanup');
    assert.deepEqual(bytes(argBase - 12, 8), stackBefore.subarray(argBase - 12 - stackBlock,
      argBase - 4 - stackBlock), 'guard immediately below x86 return address');
    assert.deepEqual(bytes(stackBlock, argBase - 4 - stackBlock), stackBefore.subarray(0, argBase - 4 - stackBlock), 'entire lower stack guard');
    assert.deepEqual(bytes(stack + 4, 4092), stackBefore.subarray(4100), 'entire upper stack guard');
    assert.deepEqual(args.map((_, i) => r(argBase + i * 4)), args.map(v => v >>> 0), 'arguments preserved');
    assert.deepEqual(bytes(block, body.length + 32), codeBefore, 'whole x86 call and perimeter unchanged');
    for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'public return releases spans');
    calls++; return e.get_eax() >>> 0;
  }
  const com = (object, slot, ...args) => call(r(r(object) + slot * 4), [object, ...args], object, slot);
  const ok = (object, slot, ...args) => assert.equal(com(object, slot, ...args), 0, 'D3D_OK slot ' + slot);
  let dll = 0, user = 0, hwnd = 0, parent = 0, device = 0, back = 0, target = 0;
  let locked = false, scene = false;
  let parentCaps, deviceCaps;
  let stats; const images = [];
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [/Window/.test(name) ? user : dll, string(name)]);
      assert(entries[name], name);
    }
    return call(entries[name], args);
  }
  // Every pointer/LOCKED_RECT output has its entire allocation checked.
  const output = alloc(48), lockOutput = alloc(48);
  function guarded(p, size, action) {
    fill(p, 48); const before = bytes(p, 48);
    action(p + 16);
    const wanted = Buffer.from(before); bytes(p + 16, size).copy(wanted, 16);
    assert.deepEqual(bytes(p, 48), wanted, 'exact output extent and full allocation guards');
    return r(p + 16);
  }
  function caps(action) {
    const p = alloc(336); fill(p,336); const before = bytes(p,336);
    action(p+16);
    assert.deepEqual(bytes(p,16),before.subarray(0,16),'caps prefix');
    assert.deepEqual(bytes(p+320,16),before.subarray(320),'caps suffix');
    return bytes(p+16,304);
  }
  try {
    dll = call(r(iat('LoadLibraryA')), [string('d3d9.dll')]); assert(dll); libraries.push(dll);
    user = call(r(iat('LoadLibraryA')), [string('user32.dll')]); assert(user); libraries.push(user);
    hwnd = api('CreateWindowExA',0,string('STATIC'),string('Alpha capability boundary contract'),
      0x10000000,0,0,7,3,0,0,0,0); assert(hwnd);
    parent = api('Direct3DCreate9',32); assert(parent);
    const ppBlock=alloc(88),pp=ppBlock+16; fill(ppBlock,88);
    for(let i=0;i<56;i+=4)w(pp+i,0);
    [7,3,22,1,0,0,1,hwnd,1].forEach((v,i)=>w(pp+i*4,v));
    const ppBefore=bytes(ppBlock,88);
    guarded(output,4,p=>{ok(parent,16,0,1,hwnd,0x40,pp,p);device=r(p);});assert(device);
    assert.deepEqual(bytes(ppBlock,88),ppBefore,'whole presentation input and guards');
    parentCaps=caps(p=>ok(parent,14,0,1,p));
    deviceCaps=caps(p=>ok(device,7,p));
    assert.deepEqual(parentCaps,deviceCaps,'all 304 parent/device caps bytes');
    console.log('CAPS '+JSON.stringify({parent:parentCaps.toString('hex'),device:deviceCaps.toString('hex')}));
    assert.equal(com(parent,14,0,1,0),0x8876086c);
    assert.equal(com(device,7,0),0x8876086c);
    guarded(output,4,p=>{ok(device,18,0,0,0,p);back=r(p);});assert(back);
    guarded(output,4,p=>{ok(device,28,7,3,21,0,0,1,p,0);target=r(p);});assert(target);
    ok(device,37,0,target);ok(device,39,0);
    const bits=n=>new Uint32Array(new Float32Array([n]).buffer)[0],immutable=[];
    function input(values){
      const p=alloc(values.length*4+32);fill(p,values.length*4+32);
      values.forEach((v,i)=>w(p+16+i*4,v));
      immutable.push([p,bytes(p,values.length*4+32)]);return p+16;
    }
    const matrix=input([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1].map(bits));
    for(const t of [256,2,3])ok(device,44,t,matrix);
    ok(device,89,0x42); // XYZ | DIFFUSE, no texture or programmable shader.
    for(const [k,v]of [[7,0],[14,0],[15,1],[22,1],[27,0],[28,0],[29,0],[137,0],[168,15],[174,0],[194,0]])
      ok(device,57,k,v);
    for(const [k,v]of [[1,2],[2,0],[4,2],[5,0]])ok(device,67,0,k,v);
    ok(device,67,1,1,1);ok(device,65,0,0);
    const B=0xff25496d;
    // Five independent constant-alpha tiles: 0,127,128,129,255.
    // Whole 7x3 image has 16 untouched exterior pixels. Tile edges avoid
    // integer sample centers and their diagonal misses each covered center.
    const colors=[0x00112345,0x7f325476,0x80547698,0x817698ba,0xff98badc],values=[];
    colors.forEach((color,i)=>{
      const x=i+1,l=x-.5,rr=x+.5,t=.5,b=1.25;
      for(const [xx,yy]of [[l,t],[rr,t],[rr,b],[l,t],[rr,b],[l,b]])
        values.push(bits(2*xx/7-1),bits(1-2*yy/3),bits(.5),color);
    });
    const vertices=input(values);
    function pixels(label,mask){
      guarded(lockOutput,8,p=>{ok(target,13,p,0,16);locked=true;});
      const pitch=r(lockOutput+16),data=r(lockOutput+20);
      assert(data);assert(pitch>=28&&pitch<=4096&&pitch%4===0);
      const got=[];for(let y=0;y<3;y++)for(let x=0;x<7;x++)got.push(r(data+y*pitch+x*4));
      ok(target,14);locked=false;
      const [a,b,c,d,f]=colors;
      // Masks below are literal truth tables, independent of renderer code.
      const expected=[B,B,B,B,B,B,B,B,
        mask[0]?a:B,mask[1]?b:B,mask[2]?c:B,mask[3]?d:B,mask[4]?f:B,B,
        B,B,B,B,B,B,B];
      assert.deepEqual(got,expected.map(n=>n>>>0),label+' whole literal ARGB image');
      images.push({label,pixels:got});
    }
    const table=[
      [1,'NEVER',       ['00000','00000','00000'],0x01],
      [2,'LESS',        ['00000','11000','11110'],0x02],
      [3,'EQUAL',       ['10000','00100','00001'],0x04],
      [4,'LESSEQUAL',   ['10000','11100','11111'],0x08],
      [5,'GREATER',     ['01111','00011','00000'],0x10],
      [6,'NOTEQUAL',    ['01111','11011','11110'],0x20],
      [7,'GREATEREQUAL',['11111','00111','00001'],0x40],
      [8,'ALWAYS',      ['11111','11111','11111'],0x80],
    ];
    let proven=0;
    for(const [func,name,masks,bit]of table){
      ok(device,57,25,func);
      // Also prove high ALPHAREF bits are ignored, as documented.
      for(const [reference,which]of [[0,0],[128,1],[255,2],[0xab000080,1]]){
        ok(device,57,24,reference);
        for(const [k,v]of [[15,1],[24,reference],[25,func],[27,0]])
          assert.equal(guarded(output,4,p=>ok(device,58,k,p)),v>>>0,'state '+k);
        ok(device,43,0,0,1,B,bits(1),0);
        ok(device,41);scene=true;ok(device,83,4,10,vertices,16);ok(device,42);scene=false;
        pixels(name+' ref '+reference,[...masks[which]].map(c=>c==='1'));
      }
      proven|=bit;
    }
    for(const [p,before]of immutable)assert.deepEqual(bytes(p,before.length),before,'whole input and guards');
    stats={draws:e.d3d9_gps_stat(0)>>>0,clears:e.d3d9_gps_stat(2)>>>0,declines:e.d3d9_gps_stat(12)>>>0};
    assert.deepEqual(stats,{draws:32,clears:32,declines:0});
    assert.equal(proven,0xff);
    console.log('PIXELS PASS '+JSON.stringify({proven,calls,stats,images}));
    // Advertisement assertion deliberately last: the unmodified module must
    // first prove all literal pixels and then fail only this concrete mismatch.
    assert.equal(deviceCaps.readUInt32LE(52),proven,'AlphaCmpCaps advertises exactly proven software comparisons');
  } finally {
    const errors=[],clean=fn=>{try{fn();}catch(error){errors.push(error);}};
    if(locked)clean(()=>{ok(target,14);locked=false;});
    if(scene)clean(()=>{ok(device,42);scene=false;});
    if(device&&back)clean(()=>ok(device,37,0,back));
    if(target)clean(()=>assert.equal(com(target,2),0,'target final Release'));
    if(back)clean(()=>assert.equal(com(back,2),1,'backbuffer device reference'));
    if(device)clean(()=>assert.equal(com(device,2),0,'device final Release'));
    if(parent)clean(()=>assert.equal(com(parent,2),0,'parent final Release'));
    if(hwnd)clean(()=>assert.equal(api('DestroyWindow',hwnd),1));
    for(const library of libraries.reverse())clean(()=>assert.equal(call(r(iat('FreeLibrary')),[library]),1));
    for(const p of allocations.reverse())clean(()=>e.guest_free(p));
    if(errors.length)throw new AggregateError(errors,'fixture cleanup');
    console.log('cleanup PASS locks/scene/bindings/target/backbuffer/device/parent/window/DLLs/guest allocations');
  }
  console.log('PASS D3D9 alpha capability contract '+JSON.stringify({moduleSHA256:sha(wasm),fixturePESHA256:sha(pe),calls,stats,
    scope:'Software compiled-x86 public COM only; no native Windows, WebGL, browser, game or performance validation.'}));
}
main().catch(error=>{console.error(error.stack||error);process.exitCode=1;});

