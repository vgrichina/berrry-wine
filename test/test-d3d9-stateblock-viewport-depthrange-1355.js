#!/usr/bin/env node
'use strict';
// Windows 98 emulator compatibility: public viewport Capture/change/Apply with literal depth competition.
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
    fonts: 'none', width: 4, height: 4, prebuiltModule: new WebAssembly.Module(wasm),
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
  let depth = 0, block = 0, locked = false, scene = false;
  let pixels, stats; const frames = [];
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
    const extent = size === 64 ? 96 : 48; fill(p, extent); const before = bytes(p, extent);
    action(p + 16);
    const wanted = Buffer.from(before); bytes(p + 16, size).copy(wanted, 16);
    assert.deepEqual(bytes(p, extent), wanted, 'exact output extent and full allocation guards');
    return r(p + 16);
  }
  try {
    dll = call(r(iat('LoadLibraryA')), [string('d3d9.dll')]); assert(dll); libraries.push(dll);
    user = call(r(iat('LoadLibraryA')), [string('user32.dll')]); assert(user); libraries.push(user);
    hwnd = api('CreateWindowExA', 0, string('STATIC'), string('Stateblock viewport depth'), 0x10000000,
      0, 0, 7, 6, 0, 0, 0, 0); assert(hwnd);
    parent = api('Direct3DCreate9', 32); assert(parent);
    const ppBlock = alloc(88), pp = ppBlock + 16; fill(ppBlock, 88);
    for (let i = 0; i < 56; i += 4) w(pp + i, 0);
    [7, 6, 22, 1, 0, 0, 1, hwnd, 1].forEach((v, i) => w(pp + i * 4, v));
    const ppBefore = bytes(ppBlock, 88);
    guarded(output, 4, p => { ok(parent, 16, 0, 1, hwnd, 0x40, pp, p); device = r(p); }); assert(device);
    assert.deepEqual(bytes(ppBlock,88),ppBefore,'entire explicit presentation parameters and perimeter');
    for (const [slot, name] of [[29, 'CreateDepthStencilSurface'], [47, 'SetViewport'], [48, 'GetViewport'], [60, 'BeginStateBlock'], [61, 'EndStateBlock'], [83, 'DrawPrimitiveUP']])
      assert.equal(r(r(r(device) + slot * 4) + 4), apis.find(a => a.name === 'IDirect3DDevice9_' + name).id,
        'published Device9 slot ' + slot);
    guarded(output, 4, p => { ok(device, 18, 0, 0, 0, p); back = r(p); }); assert(back);
    guarded(output, 4, p => { ok(device, 28, 7, 6, 21, 0, 0, 1, p, 0); target = r(p); }); assert(target);
    guarded(output, 4, p => { ok(device, 29, 7, 6, 80, 0, 0, 0, p, 0); depth = r(p); }); assert(depth);
    ok(device,37,0,target); ok(device,39,depth);
    ok(device,89,0x42); // XYZ | DIFFUSE, identity transforms.
    for (const [k,v] of [[7,1],[14,1],[23,2],[15,0],[22,1],[27,0],[28,0],[29,0],[137,0],[168,15],[174,0]]) ok(device,57,k,v);
    for (const [k,v] of [[1,2],[2,0],[4,2],[5,0]]) ok(device,67,0,k,v);
    ok(device,67,1,1,1);
    const bits = n => new Uint32Array(new Float32Array([n]).buffer)[0];
    const matrix=alloc(96); fill(matrix,96);
    [1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1].forEach((n,i)=>w(matrix+16+i*4,bits(n)));
    const matrixBefore=bytes(matrix,96);
    for (const t of [256,2,3]) ok(device,44,t,matrix+16);
    assert.deepEqual(bytes(matrix,96),matrixBefore,'entire identity transform input');
    const viewport=alloc(56), getter=alloc(56), vertices=alloc(80);
    fill(viewport,56); fill(vertices,80);
    const full=[0,0,7,6,0,bits(1)], a=[2,1,4,4,bits(.125),bits(.625)],
      b=[1,2,4,4,bits(.5),bits(1)], base=[2,1,4,4,bits(.5),bits(1)];
    const setViewport=fields=>{
      fields.forEach((v,i)=>w(viewport+16+i*4,v)); const before=bytes(viewport,56);
      ok(device,47,viewport+16); assert.deepEqual(bytes(viewport,56),before,'whole SetViewport input');
    };
    const getViewport=fields=>{
      fill(getter,56); const expected=bytes(getter,56);
      fields.forEach((v,i)=>expected.writeUInt32LE(v>>>0,16+i*4));
      ok(device,48,getter+16); assert.deepEqual(bytes(getter,56),expected,'exact 24 output bytes and whole allocation guards');
    };
    const triangle=(z,color)=>{
      [[-.75,.75],[.75,.75],[-.75,-.625]].forEach(([x,y],i)=>{
        [x,y,z].forEach((v,j)=>w(vertices+16+i*16+j*4,bits(v))); w(vertices+28+i*16,color);
      });
      const before=bytes(vertices,80); ok(device,83,4,1,vertices+16,16);
      assert.deepEqual(bytes(vertices,80),before,'entire vertex payload and guards');
    };
    const readPixels=()=>{
      guarded(lockOutput,8,p=>{ok(target,13,p,0,16);locked=true;});
      const pitch=r(lockOutput+16), data=r(lockOutput+20);
      assert(data); assert(pitch>=28 && pitch<=4096 && pitch%4===0);
      const result=[];
      for(let y=0;y<6;y++)for(let x=0;x<7;x++)result.push(r(data+y*pitch+x*4));
      ok(target,14);locked=false;return result;
    };
    const K=0xff25496d,R=0xffca3917,B=0xff176bce;
    // Record a different value so stale creation-time values cannot satisfy Capture.
    ok(device,60);setViewport(full);
    guarded(output,4,p=>{ok(device,61,p);block=r(p);});assert(block);
    for(const [slot,name] of [[4,'Capture'],[5,'Apply'],[2,'Release']])
      assert.equal(r(r(r(block)+slot*4)+4),apis.find(v=>v.name==='IDirect3DStateBlock9_'+name).id);
    setViewport(a);getViewport(a);ok(block,4); // Capture live A.
    const expectedA=[
      K,K,K,K,K,K,K,
      K,K,K,K,K,K,K,
      K,K,K,B,B,K,K,
      K,K,K,B,K,K,K,
      K,K,K,K,K,K,K,
      K,K,K,K,K,K,K];
    const expectedB=[
      K,K,K,K,K,K,K,
      K,K,K,K,K,K,K,
      K,K,K,R,R,K,K,
      K,K,B,R,K,K,K,
      K,K,B,K,K,K,K,
      K,K,K,K,K,K,K];
    const draw=(mode,expected)=>{
      setViewport(full);ok(device,43,0,0,3,K,bits(.9),0);
      assert.deepEqual(readPixels(),Array(42).fill(K),'whole-target clear control');
      ok(device,41);scene=true;
      setViewport(base);triangle(.125,R); // .5 + .125*(1-.5) = .5625.
      if(mode==='change')setViewport(b);else if(mode==='initial')setViewport(a);else {setViewport(b);getViewport(b);ok(block,5);}
      getViewport(mode==='change'?b:a);
      triangle(.75,B);ok(device,42);scene=false;
      pixels=readPixels();frames.push(pixels);
      assert.deepEqual(pixels,expected,'all 42 independently literal placement/depth pixels '+mode);
    };
    // A maps blue .75 to .5, beating red .5625 at (3,2),(4,2),(3,3).
    // B maps blue to .875 and moves it to (2,3),(3,3),(2,4).
    // At shared (3,3), red wins B. Restoring only XY or either depth endpoint
    // leaves blue behind red (.78125 or .59375), so final A must fail.
    draw('initial',expectedA);draw('change',expectedB);draw('restore',expectedA);
    stats={draws:e.d3d9_gps_stat(0)>>>0,clears:e.d3d9_gps_stat(2)>>>0,declines:e.d3d9_gps_stat(12)>>>0};
    assert.deepEqual(stats,{draws:6,clears:3,declines:0});
  } finally {
    const errors = [], clean = fn => { try { fn(); } catch (error) { errors.push(error); } };
    if (locked) clean(() => { ok(target, 14); locked = false; });
    if (scene) clean(() => { ok(device, 42); scene = false; });
    if (block) clean(() => { assert.equal(com(block, 2), 0); block = 0; });
    if (device) clean(() => ok(device,39,0));
    if (depth) clean(() => assert.equal(com(depth,2),0,'depth final Release'));
    if (device && back) clean(() => ok(device, 37, 0, back));
    if (target) clean(() => assert.equal(com(target, 2), 0, 'target final Release'));
    if (back) clean(() => { com(back, 2); });
    if (device) clean(() => assert.equal(com(device, 2), 0, 'device final Release'));
    if (parent) clean(() => assert.equal(com(parent, 2), 0, 'parent final Release'));
    if (hwnd) clean(() => assert.equal(api('DestroyWindow', hwnd), 1));
    for (const library of libraries.reverse()) clean(() => assert.equal(call(r(iat('FreeLibrary')), [library]), 1));
    for (const p of allocations.reverse()) clean(() => e.guest_free(p));
    if (errors.length) throw new AggregateError(errors, 'fixture cleanup');
    console.log('cleanup PASS block/depth/target/backbuffer/device/parent/window/DLLs/guest allocations');
  }
  console.log('PASS D3D9 stateblock viewport depth range ' + JSON.stringify({ moduleSHA256: sha(wasm),
    fixturePESHA256: sha(pe), calls, stats, frames, resourcesClosed: true }));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
