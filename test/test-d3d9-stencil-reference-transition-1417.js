#!/usr/bin/env node
'use strict';
// Guest Windows 98 compatibility: visible stencil reference transitions without clearing stencil.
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
  let depth = 0, locked = false, scene = false;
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
  try {
    dll = call(r(iat('LoadLibraryA')), [string('d3d9.dll')]); assert(dll); libraries.push(dll);
    user = call(r(iat('LoadLibraryA')), [string('user32.dll')]); assert(user); libraries.push(user);
    hwnd = api('CreateWindowExA', 0, string('STATIC'), string('Stencil reference transitions'),
      0x10000000, 0, 0, 7, 6, 0, 0, 0, 0); assert(hwnd);
    parent = api('Direct3DCreate9', 32); assert(parent);
    const ppBlock = alloc(88), pp = ppBlock + 16; fill(ppBlock, 88);
    for (let i = 0; i < 56; i += 4) w(pp + i, 0);
    [7,6,22,1,0,0,1,hwnd,1].forEach((v,i) => w(pp + i*4,v));
    const ppBefore = bytes(ppBlock,88);
    guarded(output,4,p => { ok(parent,16,0,1,hwnd,0x40,pp,p); device = r(p); }); assert(device);
    assert.deepEqual(bytes(ppBlock,16),ppBefore.subarray(0,16));
    assert.deepEqual(bytes(pp+56,16),ppBefore.subarray(72));
    for (const [slot,name] of [[18,'GetBackBuffer'],[28,'CreateRenderTarget'],[29,'CreateDepthStencilSurface'],
      [37,'SetRenderTarget'],[39,'SetDepthStencilSurface'],[43,'Clear'],[57,'SetRenderState'],
      [58,'GetRenderState'],[83,'DrawPrimitiveUP']])
      assert.equal(r(r(r(device)+slot*4)+4),apis.find(a => a.name === 'IDirect3DDevice9_'+name).id,
        'public Device9 slot '+slot);
    guarded(output,4,p => { ok(device,18,0,0,0,p); back = r(p); }); assert(back);
    guarded(output,4,p => { ok(device,28,7,6,21,0,0,1,p,0); target = r(p); }); assert(target);
    guarded(output,4,p => { ok(device,29,7,6,75,0,0,0,p,0); depth = r(p); }); assert(depth);
    ok(device,37,0,target); ok(device,39,depth);
    const bits = n => new Uint32Array(new Float32Array([n]).buffer)[0];
    const immutable = [];
    function input(values) {
      const block = alloc(values.length*4+32); fill(block,values.length*4+32);
      values.forEach((v,i) => w(block+16+i*4,v));
      immutable.push([block,bytes(block,values.length*4+32)]);
      return block+16;
    }
    const matrix = input([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1].map(bits));
    for (const transform of [256,2,3]) ok(device,44,transform,matrix);
    ok(device,47,input([0,0,7,6,bits(0),bits(1)]));
    ok(device,89,0x42); // XYZ | DIFFUSE.
    for (const [key,value] of [[7,0],[14,0],[23,2],[15,0],[22,1],[27,0],[28,0],[29,0],
      [137,0],[174,0],[185,0]]) ok(device,57,key,value);
    for (const [key,value] of [[1,2],[2,0],[4,2],[5,0]]) ok(device,67,0,key,value);
    ok(device,67,1,1,1); ok(device,65,0,0);
    const B = 0xff010203, C = 0xff112233, D = 0xff214263;
    const readPixels = label => {
      guarded(lockOutput,8,p => { ok(target,13,p,0,16); locked = true; });
      const pitch = r(lockOutput+16), data = r(lockOutput+20);
      assert(data); assert(pitch >= 28 && pitch <= 4096 && pitch%4 === 0);
      const pixels = [];
      for (let y=0;y<6;y++) for (let x=0;x<7;x++) pixels.push(r(data+y*pitch+x*4));
      ok(target,14); locked = false; images.push({label,pixels}); return pixels;
    };
    const empty = [
      B,B,B,B,B,B,B,
      B,B,B,B,B,B,B,
      B,B,B,B,B,B,B,
      B,B,B,B,B,B,B,
      B,B,B,B,B,B,B,
      B,B,B,B,B,B,B,
    ];
    // Only clear in the test: color/depth/stencil. Depth zero is hostile to LESS;
    // depth testing and writes remain disabled throughout the five draw calls.
    ok(device,43,0,0,7,B,bits(0),0);
    assert.deepEqual(readPixels('initial'),empty);
    // Convert independent render-target coordinates to identity-transform XYZ.
    function vertices(points) {
      return input(points.flatMap(([x,y]) => [bits(2*x/7-1),bits(1-y/3),bits(.5),0xff102030]));
    }
    // A strict 3+2 footprint: (2,2),(3,2),(4,2),(2,3),(3,3).
    // Corners avoid integer sample edges; diagonal 11*x+16*y=84.5.
    const a = vertices([[1.5,1.5],[5.5,1.5],[1.5,4.25]]);
    const quad = (l,t,rr,b) => [[l,t],[rr,t],[rr,b],[l,t],[rr,b],[l,b]];
    // B is four disjoint samples (5,4),(6,4),(5,5),(6,5).
    const b = vertices(quad(4.5,3.5,6.5,5.5));
    const full = vertices(quad(-.5,-.5,6.5,5.5));
    function draw(p,count) {
      ok(device,41); scene = true; ok(device,83,4,count,p,16); ok(device,42); scene = false;
    }
    // ALWAYS + REPLACE, color writes disabled: seed both stencil values with
    // public geometry only. No private attachment reads or guest layout writes.
    for (const [key,value] of [[52,1],[53,1],[54,1],[55,3],[56,8],[57,1],[58,255],[59,255],[168,0]])
      ok(device,57,key,value);
    draw(a,1); assert.deepEqual(readPixels('seed A=1'),empty);
    ok(device,57,57,2); draw(b,2); assert.deepEqual(readPixels('seed B=2'),empty);
    // EQUAL + KEEP. Additive ONE/ONE makes revisiting A visible while using
    // byte-identical full-target geometry/color, blend state and attachments.
    // 0x010203 + 0x102030 = 0x112233; a second visit = 0x214263.
    for (const [key,value] of [[168,15],[55,1],[56,3],[57,1],[27,1],[19,2],[20,2],[171,1]])
      ok(device,57,key,value);
    const keys = [7,14,15,19,20,22,23,27,52,53,54,55,56,57,58,59,168,171,174,185];
    const states = () => keys.map(key => guarded(output,4,p => ok(device,58,key,p)));
    const initialStates = states();
    const expectedStates = ref => initialStates.map((v,i) => keys[i] === 57 ? ref : v);
    draw(full,2);
    assert.deepEqual(readPixels('reference 1'),[
      B,B,B,B,B,B,B,
      B,B,B,B,B,B,B,
      B,B,C,C,C,B,B,
      B,B,C,C,B,B,B,
      B,B,B,B,B,B,B,
      B,B,B,B,B,B,B,
    ],'reference 1 selects five A pixels; B and all 33 unseeded pixels unchanged');
    // Between selection draws, the only state-setting call changes STENCILREF.
    ok(device,57,57,2); assert.deepEqual(states(),expectedStates(2));
    draw(full,2);
    assert.deepEqual(readPixels('reference 2'),[
      B,B,B,B,B,B,B,
      B,B,B,B,B,B,B,
      B,B,C,C,C,B,B,
      B,B,C,C,B,B,B,
      B,B,B,B,B,C,C,
      B,B,B,B,B,C,C,
    ],'reference 2 selects four B pixels; A and all unseeded pixels unchanged');
    ok(device,57,57,1); assert.deepEqual(states(),expectedStates(1));
    draw(full,2);
    assert.deepEqual(readPixels('reference 1 restored'),[
      B,B,B,B,B,B,B,
      B,B,B,B,B,B,B,
      B,B,D,D,D,B,B,
      B,B,D,D,B,B,B,
      B,B,B,B,B,C,C,
      B,B,B,B,B,C,C,
    ],'restored reference revisits exactly A; B and all unseeded pixels unchanged');
    for (const [p,before] of immutable) assert.deepEqual(bytes(p,before.length),before,
      'whole immutable input plus perimeter');
    stats = {draws:e.d3d9_gps_stat(0)>>>0,clears:e.d3d9_gps_stat(2)>>>0,declines:e.d3d9_gps_stat(12)>>>0};
    assert.deepEqual(stats,{draws:5,clears:1,declines:0});
  } finally {
    const errors = [], clean = fn => { try { fn(); } catch (error) { errors.push(error); } };
    if (locked) clean(() => { ok(target,14); locked = false; });
    if (scene) clean(() => { ok(device,42); scene = false; });
    if (device) clean(() => ok(device,39,0));
    if (depth) clean(() => assert.equal(com(depth,2),0,'depth final Release'));
    if (device && back) clean(() => ok(device,37,0,back));
    if (target) clean(() => assert.equal(com(target,2),0,'target final Release'));
    if (back) clean(() => assert.equal(com(back,2),1,'backbuffer device reference'));
    if (device) clean(() => assert.equal(com(device,2),0,'device final Release'));
    if (parent) clean(() => assert.equal(com(parent,2),0,'parent final Release'));
    if (hwnd) clean(() => assert.equal(api('DestroyWindow',hwnd),1));
    for (const library of libraries.reverse()) clean(() => assert.equal(call(r(iat('FreeLibrary')),[library]),1));
    for (const p of allocations.reverse()) clean(() => e.guest_free(p));
    if (errors.length) throw new AggregateError(errors,'fixture cleanup');
    console.log('cleanup PASS depth/target/backbuffer/device/parent/window/DLLs/guest allocations');
  }
  console.log('PASS D3D9 stencil reference transitions '+JSON.stringify({
    moduleSHA256:sha(wasm),fixturePESHA256:sha(pe),calls,stats,images,resourcesClosed:true,
    scope:'Software compiled-x86 public COM only; no native Windows, WebGL, browser, game or performance validation.',
  }));
}
main().catch(error => { console.error(error); process.exitCode = 1; });

