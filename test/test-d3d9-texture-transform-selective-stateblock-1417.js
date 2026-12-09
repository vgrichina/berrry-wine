#!/usr/bin/env node
'use strict';
// Guest Windows 98 compatibility: matrix-only recording preserves unrelated live COLOROP through Apply.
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
  let texture = 0, block = 0, external = false, bound = false, locked = false, textureLocked = false, scene = false;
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
    hwnd = api('CreateWindowExA', 0, string('STATIC'), string('Selective stateblock texture matrix'), 0x10000000,
      0, 0, 4, 4, 0, 0, 0, 0); assert(hwnd);
    parent = api('Direct3DCreate9', 32); assert(parent);
    const ppBlock = alloc(88), pp = ppBlock + 16; fill(ppBlock, 88);
    for (let i = 0; i < 56; i += 4) w(pp + i, 0);
    [4, 4, 22, 1, 0, 0, 1, hwnd, 1].forEach((v, i) => w(pp + i * 4, v));
    const ppBefore = bytes(ppBlock, 88);
    guarded(output, 4, p => { ok(parent, 16, 0, 1, hwnd, 0x40, pp, p); device = r(p); }); assert(device);
    assert.deepEqual(bytes(ppBlock, 16), ppBefore.subarray(0, 16), 'presentation parameters prefix');
    assert.deepEqual(bytes(pp + 56, 16), ppBefore.subarray(72), 'presentation parameters suffix');
    for (const [slot, name] of [[23, 'CreateTexture'], [44, 'SetTransform'], [45, 'GetTransform'], [60, 'BeginStateBlock'], [61, 'EndStateBlock'], [65, 'SetTexture'], [66, 'GetTextureStageState'], [67, 'SetTextureStageState'], [83, 'DrawPrimitiveUP']])
      assert.equal(r(r(r(device) + slot * 4) + 4), apis.find(a => a.name === 'IDirect3DDevice9_' + name).id,
        'published Device9 slot ' + slot);
    guarded(output, 4, p => { ok(device, 18, 0, 0, 0, p); back = r(p); }); assert(back);
    guarded(output, 4, p => { ok(device, 28, 4, 4, 21, 0, 0, 1, p, 0); target = r(p); }); assert(target);
    ok(device, 37, 0, target); ok(device, 39, 0);
    ok(device, 89, 0x102); // XYZ | TEX1, fixed function.
    for (const [key, value] of [[7, 0], [14, 0], [15, 0], [22, 1], [27, 0], [28, 0], [29, 0],
      [137, 0], [168, 15], [174, 0]]) ok(device, 57, key, value);
    const bits = n => new Uint32Array(new Float32Array([n]).buffer)[0];
    // Managed 2x2 A8R8G8B8; no game/media input or native layout reads.
    guarded(output, 4, p => { ok(device, 23, 2, 2, 1, 0, 21, 1, p, 0); texture = r(p); external = true; });
    assert(texture);
    guarded(lockOutput, 8, p => { ok(texture, 19, 0, p, 0, 0); textureLocked = true; });
    const texturePitch = r(lockOutput + 16), textureData = r(lockOutput + 20);
    assert(textureData); assert(texturePitch >= 8 && texturePitch <= 4096 && texturePitch % 4 === 0);
    [0xffe13219, 0xff27bd51, 0xff315fd9, 0xffe6c823].forEach((v, i) =>
      w(textureData + (i >> 1) * texturePitch + (i % 2) * 4, v));
    ok(texture, 20, 0); textureLocked = false;
    for (const [key, value] of [[1,2],[2,2],[3,3],[4,2],[5,2],[11,0],[24,2]]) ok(device, 67, 0, key, value);
    ok(device, 67, 1, 1, 1);
    for (const [key, value] of [[1,3],[2,3],[5,1],[6,1],[7,0],[11,0]]) ok(device, 69, 0, key, value);
    ok(device,57,60,0xff0000ff); // TFACTOR blue: exact channel mask for MODULATE.
    const matrix = alloc(96); fill(matrix, 96);
    [1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1].forEach((v,i) => w(matrix + 16 + i*4, bits(v)));
    const matrixBefore = bytes(matrix, 96);
    for (const t of [256,2,3]) ok(device,44,t,matrix + 16);
    const vertexBlock = alloc(152), vertices = vertexBlock + 16; fill(vertexBlock, 152);
    // Quad from (-.5,-.5) to (3.5,3.5); pixel centers are integer D3D9 coordinates.
    // UV centers .125,.375,.625,.875 give two columns/rows per texel, away from boundaries.
    const corners = [[-1.25,1.25,0,0],[.75,1.25,1,0],[.75,-.75,1,1],[-1.25,-.75,0,1]];
    [0,1,2,0,2,3].forEach((c, i) => {
      const [x,y,u,v] = corners[c];
      [x,y,.5,u,v].forEach((n,j) => w(vertices + i * 20 + j * 4, bits(n)));
    });
    const verticesBefore = bytes(vertexBlock, 152);
    const readPixels = () => {
      guarded(lockOutput, 8, p => { ok(target, 13, p, 0, 16); locked = true; });
      const pitch = r(lockOutput + 16), data = r(lockOutput + 20);
      assert(data); assert(pitch >= 16 && pitch <= 4096 && pitch % 4 === 0, 'bounded returned pitch');
      const result = [];
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) result.push(r(data + y * pitch + x * 4));
      ok(target, 14); locked = false; return result;
    };
    ok(device, 43, 0, 0, 1, 0xff0000ff, bits(1), 0);
    assert.deepEqual(readPixels(), [
      0xff0000ff, 0xff0000ff, 0xff0000ff, 0xff0000ff,
      0xff0000ff, 0xff0000ff, 0xff0000ff, 0xff0000ff,
      0xff0000ff, 0xff0000ff, 0xff0000ff, 0xff0000ff,
      0xff0000ff, 0xff0000ff, 0xff0000ff, 0xff0000ff,
    ], 'all 16 blue clear control pixels');
    ok(device, 65, 0, texture); bound = true;
    const matrixOutput = alloc(96);
    const identity = [1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
    // Row vector: u' = v, v' = .75*u. Distinct axes and unequal scales.
    const asymmetric = [0,.75,0,0,1,0,0,0,0,0,1,0,0,0,0,1];
    const setMatrix = values => {
      values.forEach((v,i) => w(matrix+16+i*4,bits(v)));
      const before = bytes(matrix,96); ok(device,44,16,matrix+16);
      assert.deepEqual(bytes(matrix,96),before,'whole SetTransform input/perimeter');
    };
    const getMatrix = values => {
      guarded(matrixOutput,64,p => ok(device,45,16,p));
      assert.deepEqual(Array.from({length:16},(_,i)=>r(matrixOutput+16+i*4)),values.map(bits),'all GetTransform words');
    };
    const getColorOp = value => {
      guarded(output,4,p => ok(device,66,0,1,p));
      assert.equal(r(output+16),value,'all COLOROP output words');
    };
    setMatrix(identity); getMatrix(identity); getColorOp(2);
    // Record A directly, without Capture. Recording must leave live identity B.
    ok(device,60); setMatrix(asymmetric); getMatrix(identity);
    guarded(output,4,p => {ok(device,61,p);block=r(p);}); assert(block);
    getMatrix(identity); getColorOp(2);
    for (const [slot,name] of [[5,'Apply'],[2,'Release']])
      assert.equal(r(r(r(block)+slot*4)+4),apis.find(a=>a.name==='IDirect3DStateBlock9_'+name).id);
    const expectedA = [
      0xff000019,0xff000019,0xff000019,0xff0000d9,
      0xff000019,0xff000019,0xff000019,0xff0000d9,
      0xff000051,0xff000051,0xff000051,0xff000023,
      0xff000051,0xff000051,0xff000051,0xff000023,
    ];
    const expectedTintedB = [
      0xff000019,0xff000019,0xff000051,0xff000051,
      0xff000019,0xff000019,0xff000051,0xff000051,
      0xff0000d9,0xff0000d9,0xff000023,0xff000023,
      0xff0000d9,0xff0000d9,0xff000023,0xff000023,
    ];
    const expectedB = [
      0xffe13219,0xffe13219,0xff27bd51,0xff27bd51,
      0xffe13219,0xffe13219,0xff27bd51,0xff27bd51,
      0xff315fd9,0xff315fd9,0xffe6c823,0xffe6c823,
      0xff315fd9,0xff315fd9,0xffe6c823,0xffe6c823,
    ];
    const draw = expected => {
      ok(device,43,0,0,1,0xff0000ff,bits(1),0);
      ok(device,41); scene=true; ok(device,83,4,2,vertices,20); ok(device,42); scene=false;
      pixels=readPixels(); frames.push(pixels);
      assert.deepEqual(pixels,expected,'all 16 independently literal point-sampled pixels');
    };
    draw(expectedB); // Identity B, SELECTARG1: original colored texture.
    ok(device,67,0,1,4); getColorOp(4); // Unrecorded COLOROP becomes MODULATE.
    getMatrix(identity); draw(expectedTintedB);
    ok(block,5); getMatrix(asymmetric); getColorOp(4); draw(expectedA);
    assert.equal(com(block,2),0,'stateblock final Release'); block=0;
    ok(device,65,0,0); bound=false;
    assert.equal(com(texture,2),0,'texture final Release'); external=false; texture=0;
    identity.forEach((v,i)=>w(matrix+16+i*4,bits(v)));
    assert.deepEqual(bytes(vertexBlock, 152), verticesBefore, 'whole vertices input and perimeter');
    assert.deepEqual(bytes(matrix,96),matrixBefore,'whole transform input and perimeter');
    stats = { draws: e.d3d9_gps_stat(0) >>> 0, clears: e.d3d9_gps_stat(2) >>> 0,
      declines: e.d3d9_gps_stat(12) >>> 0 };
    assert.deepEqual(stats, { draws: 3, clears: 4, declines: 0 });
  } finally {
    const errors = [], clean = fn => { try { fn(); } catch (error) { errors.push(error); } };
    if (textureLocked) clean(() => { ok(texture, 20, 0); textureLocked = false; });
    if (locked) clean(() => { ok(target, 14); locked = false; });
    if (scene) clean(() => { ok(device, 42); scene = false; });
    if (bound) clean(() => { ok(device, 65, 0, 0); bound = false; });
    if (block) clean(() => { assert.equal(com(block, 2), 0); block = 0; });
    if (external) clean(() => { assert.equal(com(texture, 2), 0); external = false; });
    if (device && back) clean(() => ok(device, 37, 0, back));
    if (target) clean(() => assert.equal(com(target, 2), 0, 'target final Release'));
    if (back) clean(() => { com(back, 2); });
    if (device) clean(() => assert.equal(com(device, 2), 0, 'device final Release'));
    if (parent) clean(() => assert.equal(com(parent, 2), 0, 'parent final Release'));
    if (hwnd) clean(() => assert.equal(api('DestroyWindow', hwnd), 1));
    for (const library of libraries.reverse()) clean(() => assert.equal(call(r(iat('FreeLibrary')), [library]), 1));
    for (const p of allocations.reverse()) clean(() => e.guest_free(p));
    if (errors.length) throw new AggregateError(errors, 'fixture cleanup');
    console.log('cleanup PASS texture/block/binding/target/backbuffer/device/parent/window/DLLs/guest allocations');
  }
  console.log('PASS D3D9 texture transform selective stateblock ' + JSON.stringify({ moduleSHA256: sha(wasm),
    fixturePESHA256: sha(pe), calls, stats, frames, resourcesClosed: true }));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
