#!/usr/bin/env node
'use strict';
// Guest Windows 98 D3D9 compatibility: bind VS, release caller, DrawPrimitive, read, unbind.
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
    assert.deepEqual(bytes(stackBlock, 3072), stackBefore.subarray(0, 3072), 'lower stack guard');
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
  let shader = 0, external = false, bound = false, locked = false, scene = false;
  let pixels, stats;
  let vb = 0, declaration = 0, bufferLocked = false, streamBound = false, declarationBound = false;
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
    hwnd = api('CreateWindowExA', 0, string('STATIC'), string('Bound vertex shader draw'), 0x10000000,
      0, 0, 4, 4, 0, 0, 0, 0); assert(hwnd);
    parent = api('Direct3DCreate9', 32); assert(parent);
    const ppBlock = alloc(88), pp = ppBlock + 16; fill(ppBlock, 88);
    for (let i = 0; i < 56; i += 4) w(pp + i, 0);
    [4, 4, 22, 1, 0, 0, 1, hwnd, 1].forEach((v, i) => w(pp + i * 4, v));
    const ppBefore = bytes(ppBlock, 88);
    guarded(output, 4, p => { ok(parent, 16, 0, 1, hwnd, 0x40, pp, p); device = r(p); }); assert(device);
    assert.deepEqual(bytes(ppBlock, 16), ppBefore.subarray(0, 16), 'presentation parameters prefix');
    assert.deepEqual(bytes(pp + 56, 16), ppBefore.subarray(72), 'presentation parameters suffix');
    for (const [slot, name] of [[91, 'CreateVertexShader'], [92, 'SetVertexShader'],
      [93, 'GetVertexShader'], [81, 'DrawPrimitive'], [26, 'CreateVertexBuffer'], [100, 'SetStreamSource'],
      [86, 'CreateVertexDeclaration'], [87, 'SetVertexDeclaration']])
      assert.equal(r(r(r(device) + slot * 4) + 4), apis.find(a => a.name === 'IDirect3DDevice9_' + name).id,
        'published Device9 slot ' + slot);
    guarded(output, 4, p => { ok(device, 18, 0, 0, 0, p); back = r(p); }); assert(back);
    guarded(output, 4, p => { ok(device, 28, 4, 4, 21, 0, 0, 1, p, 0); target = r(p); }); assert(target);
    ok(device, 37, 0, target); ok(device, 39, 0);
    for (const [key, value] of [[7, 0], [14, 0], [15, 0], [22, 1], [27, 0], [28, 0], [29, 0],
      [137, 0], [168, 15], [174, 0]]) ok(device, 57, key, value);
    const codeBlock = alloc(76), code = codeBlock + 16;
    fill(codeBlock, 76);
    // Authored vs_1_1: dcl_position v0; mov oPos, v0; mov oD0, c0; end.
    // FLOAT3 supplies implicit w=1. Red output differs from green input diffuse.
    const words = [0xfffe0101, 0x1f, 0x80000000, 0x900f0000,
      1, 0xc00f0000, 0x90e40000, 1, 0xd00f0000, 0xa0e40000, 0xffff];
    words.forEach((v, i) => w(code + i * 4, v));
    const codeBefore = bytes(codeBlock, 76);
    const constants = alloc(48); fill(constants, 48);
    [0x3f800000, 0, 0, 0x3f800000].forEach((v, i) => w(constants + 16 + i * 4, v));
    const constantsBefore = bytes(constants, 48);
    ok(device, 94, 0, constants + 16, 1);
    const vertexBlock = alloc(80), vertices = vertexBlock + 16; fill(vertexBlock, 80);
    const bits = n => new Uint32Array(new Float32Array([n]).buffer)[0];
    // Clip-space oversized triangle strictly contains the whole viewport.
    [[-2, 2], [6, 2], [-2, -6]].forEach(([x, y], i) => {
      [x, y, .5].forEach((v, j) => w(vertices + i * 16 + j * 4, bits(v)));
      w(vertices + i * 16 + 12, 0xff00ff00);
    });
    const verticesBefore = bytes(vertexBlock, 80);
    const declBlock = alloc(56), decl = declBlock + 16; fill(declBlock, 56);
    // D3DVERTEXELEMENT9: POSITION FLOAT3, COLOR0 D3DCOLOR, D3DDECL_END.
    [0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 12, 0, 4, 0, 10, 0,
      255, 0, 0, 0, 17, 0, 0, 0].forEach((v, i) => e.guest_write8(decl + i, v));
    const declBefore = bytes(declBlock, 56);
    guarded(output, 4, p => { ok(device, 86, decl, p); declaration = r(p); }); assert(declaration);
    ok(device, 87, declaration); declarationBound = true;
    guarded(output, 4, p => { ok(device, 26, 48, 0, 0, 1, p, 0); vb = r(p); }); assert(vb);
    const bufferData = guarded(output, 4, p => { ok(vb, 11, 0, 48, p, 0); bufferLocked = true; });
    assert(bufferData);
    for (let i = 0; i < 48; i++) e.guest_write8(bufferData + i, e.guest_read8(vertices + i));
    assert.deepEqual(bytes(bufferData, 48), bytes(vertices, 48), 'entire vertex buffer upload');
    ok(vb, 12); bufferLocked = false;
    ok(device, 100, 0, vb, 0, 16); streamBound = true;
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
    guarded(output, 4, p => {
      const hr = com(device, 91, code, p);
      if (hr === 0) { shader = r(p); external = !!shader; }
      assert.equal(hr, 0, 'supported authored vertex shader CreateVertexShader D3D_OK');
    }); assert(shader);
    ok(device, 92, shader); bound = true;
    const refs = com(shader, 2); external = false;
    assert.equal(refs, 0, 'emulator external count reaches zero while internally bound');
    // No GetVertexShader/AddRef can resurrect a caller reference before the draw.
    ok(device, 41); scene = true;
    ok(device, 81, 4, 0, 1);
    ok(device, 42); scene = false;
    pixels = readPixels();
    assert.deepEqual(pixels, [
      0xffff0000, 0xffff0000, 0xffff0000, 0xffff0000,
      0xffff0000, 0xffff0000, 0xffff0000, 0xffff0000,
      0xffff0000, 0xffff0000, 0xffff0000, 0xffff0000,
      0xffff0000, 0xffff0000, 0xffff0000, 0xffff0000,
    ], 'binding-only vertex shader DrawPrimitive renders all 16 literal red pixels, not green diffuse or blue clear');
    ok(device, 92, 0); bound = false; shader = 0;
    guarded(output, 4, p => { ok(device, 93, p); assert.equal(r(p), 0, 'unbound shader output'); });
    assert.deepEqual(bytes(codeBlock, 76), codeBefore, 'whole shader input and perimeter');
    assert.deepEqual(bytes(constants, 48), constantsBefore, 'whole constants input and perimeter');
    assert.deepEqual(bytes(vertexBlock, 80), verticesBefore, 'whole vertices input and perimeter');
    assert.deepEqual(bytes(declBlock, 56), declBefore, 'whole declaration input and perimeter');
    stats = { draws: e.d3d9_gps_stat(74) >>> 0, clears: e.d3d9_gps_stat(2) >>> 0,
      declines: e.d3d9_gps_stat(12) >>> 0 };
    assert.deepEqual(stats, { draws: 1, clears: 1, declines: 0 });
  } finally {
    const errors = [], clean = fn => { try { fn(); } catch (error) { errors.push(error); } };
    if (locked) clean(() => { ok(target, 14); locked = false; });
    if (scene) clean(() => { ok(device, 42); scene = false; });
    if (bound) clean(() => { ok(device, 92, 0); bound = false; });
    if (external) clean(() => { assert.equal(com(shader, 2), 0); external = false; });
    if (bufferLocked) clean(() => { ok(vb, 12); bufferLocked = false; });
    if (streamBound) clean(() => { ok(device, 100, 0, 0, 0, 0); streamBound = false; });
    if (declarationBound) clean(() => { ok(device, 87, 0); declarationBound = false; });
    if (vb) clean(() => assert.equal(com(vb, 2), 0, 'vertex buffer final Release'));
    if (declaration) clean(() => assert.equal(com(declaration, 2), 0, 'declaration final Release'));
    if (device && back) clean(() => ok(device, 37, 0, back));
    if (target) clean(() => assert.equal(com(target, 2), 0, 'target final Release'));
    if (back) clean(() => { com(back, 2); });
    if (device) clean(() => assert.equal(com(device, 2), 0, 'device final Release'));
    if (parent) clean(() => assert.equal(com(parent, 2), 0, 'parent final Release'));
    if (hwnd) clean(() => assert.equal(api('DestroyWindow', hwnd), 1));
    for (const library of libraries.reverse()) clean(() => assert.equal(call(r(iat('FreeLibrary')), [library]), 1));
    for (const p of allocations.reverse()) clean(() => e.guest_free(p));
    if (errors.length) throw new AggregateError(errors, 'fixture cleanup');
    console.log('cleanup PASS shader binding/vertex buffer/declaration/target/backbuffer/device/parent/window/DLLs/guest allocations');
  }
  console.log('PASS D3D9 bound vertex shader DrawPrimitive lifetime ' + JSON.stringify({ moduleSHA256: sha(wasm),
    fixturePESHA256: sha(pe), calls, stats, pixels, resourcesClosed: true }));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
