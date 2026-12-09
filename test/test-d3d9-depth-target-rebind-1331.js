#!/usr/bin/env node
'use strict';
// Guest Windows 98 D3D9 compatibility: independent retained depth across A/B rebinds.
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
  let depthA = 0, depthB = 0, locked = false, scene = false;
  const observations = []; let stats;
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
    hwnd = api('CreateWindowExA', 0, string('STATIC'), string('Retained depth rebind'), 0x10000000,
      0, 0, 4, 4, 0, 0, 0, 0); assert(hwnd);
    parent = api('Direct3DCreate9', 32); assert(parent);
    const ppBlock = alloc(88), pp = ppBlock + 16; fill(ppBlock, 88);
    for (let i = 0; i < 56; i += 4) w(pp + i, 0);
    [4, 4, 22, 1, 0, 0, 1, hwnd, 1].forEach((v, i) => w(pp + i * 4, v));
    const ppBefore = bytes(ppBlock, 88);
    guarded(output, 4, p => { ok(parent, 16, 0, 1, hwnd, 0x40, pp, p); device = r(p); }); assert(device);
    assert.deepEqual(bytes(ppBlock, 16), ppBefore.subarray(0, 16), 'presentation parameters prefix');
    assert.deepEqual(bytes(pp + 56, 16), ppBefore.subarray(72), 'presentation parameters suffix');
    for (const [slot, name] of [[29, 'CreateDepthStencilSurface'], [39, 'SetDepthStencilSurface'], [40, 'GetDepthStencilSurface'], [83, 'DrawPrimitiveUP']])
      assert.equal(r(r(r(device) + slot * 4) + 4), apis.find(a => a.name === 'IDirect3DDevice9_' + name).id,
        'published Device9 slot ' + slot);
    guarded(output, 4, p => { ok(device, 18, 0, 0, 0, p); back = r(p); }); assert(back);
    guarded(output, 4, p => { ok(device, 28, 4, 4, 21, 0, 0, 1, p, 0); target = r(p); }); assert(target);
    // X8R8G8B8 adapter, A8R8G8B8 color, D16 depth; no MSAA, quality 0.
    ok(parent, 12, 0, 1, 22, 21, 80); // CheckDepthStencilMatch.
    guarded(output, 4, p => { ok(device, 29, 4, 4, 80, 0, 0, 0, p, 0); depthA = r(p); }); assert(depthA);
    guarded(output, 4, p => { ok(device, 29, 4, 4, 80, 0, 0, 0, p, 0); depthB = r(p); }); assert(depthB);
    assert.notEqual(depthA, depthB);
    ok(device, 37, 0, target);
    ok(device, 89, 0x44); // XYZRHW | DIFFUSE.
    for (const [key, value] of [[7, 1], [14, 1], [23, 2], [15, 0], [22, 1], [27, 0], [28, 0], [29, 0],
      [137, 0], [168, 15], [174, 0]]) ok(device, 57, key, value);
    for (const [key, value] of [[1, 2], [2, 0], [4, 2], [5, 0]]) ok(device, 67, 0, key, value);
    ok(device, 67, 1, 1, 1);
    const bits = n => new Uint32Array(new Float32Array([n]).buffer)[0];
    const vertexBlock = alloc(92), vertices = vertexBlock + 16; fill(vertexBlock, 92);
    const perimeter = bytes(vertexBlock, 92);
    function bind(depth) {
      ok(device, 39, depth);
      guarded(output, 4, p => { ok(device, 40, p); assert.equal(r(p), depth, 'public depth identity'); });
      assert.equal(com(depth, 2), 1, 'release getter reference, retain caller');
    }
    function readPixels() {
      guarded(lockOutput, 8, p => { ok(target, 13, p, 0, 16); locked = true; });
      const pitch = r(lockOutput + 16), data = r(lockOutput + 20);
      assert(data); assert.equal(pitch, 16);
      try { return Array.from({length: 16}, (_, i) => r(data + Math.floor(i / 4) * pitch + i % 4 * 4)); }
      finally { ok(target, 14); locked = false; }
    }
    const grey = 0xff25496d, red = 0xffca3917, blue = 0xff176bce, green = 0xff39c517, yellow = 0xffe6c52a;
    function draw(z, color) {
      // Strictly contains all 16 integer pixel centers; no sample on an edge.
      [[-1, -1], [9, -1], [-1, 9]].forEach(([x, y], i) => {
        [x, y, z, 1].forEach((v, j) => w(vertices + i * 20 + j * 4, bits(v)));
        w(vertices + i * 20 + 16, color);
      });
      const before = bytes(vertexBlock, 92);
      ok(device, 41); scene = true;
      ok(device, 83, 4, 1, vertices, 20);
      ok(device, 42); scene = false;
      assert.deepEqual(bytes(vertexBlock, 92), before, 'entire vertex allocation unchanged by draw');
      assert.deepEqual(before.subarray(0, 16), perimeter.subarray(0, 16));
      assert.deepEqual(before.subarray(76), perimeter.subarray(76));
    }
    function check(label, color) {
      const actual = readPixels(); observations.push({label, actual});
      // Literal whole 4x4 target oracle, independent of the renderer.
      assert.deepEqual(actual, [color,color,color,color, color,color,color,color,
        color,color,color,color, color,color,color,color], label);
    }
    bind(depthA); ok(device, 43, 0, 0, 3, grey, bits(1), 0);
    check('A explicit first color/depth clear', grey);
    draw(.25, red); check('A writes near .25 depth', red);
    bind(depthB); ok(device, 43, 0, 0, 3, grey, bits(1), 0);
    check('B explicit first color/depth clear', grey);
    draw(.75, blue); check('B starts independently and writes .75', blue);
    bind(depthA); ok(device, 43, 0, 0, 1, grey, bits(1), 0);
    draw(.5, green); check('A retained .25 rejects .5 after B', grey);
    bind(depthB); ok(device, 43, 0, 0, 1, grey, bits(1), 0);
    draw(.5, green); check('B retained .75 accepts .5 after A', green);
    bind(depthA); ok(device, 43, 0, 0, 1, grey, bits(1), 0);
    draw(.125, yellow); check('A accepts nearer .125 after second rebind', yellow);
    bind(depthB); ok(device, 43, 0, 0, 1, grey, bits(1), 0);
    draw(.625, red); check('B retained written .5 rejects .625', grey);
    stats = {draws: e.d3d9_gps_stat(0) >>> 0, clears: e.d3d9_gps_stat(2) >>> 0,
      declines: e.d3d9_gps_stat(12) >>> 0};
    assert.deepEqual(stats, {draws: 6, clears: 6, declines: 0});
  } finally {
    const errors = [], clean = fn => { try { fn(); } catch (error) { errors.push(error); } };
    if (locked) clean(() => { ok(target, 14); locked = false; });
    if (scene) clean(() => { ok(device, 42); scene = false; });
    if (device) clean(() => ok(device, 39, 0));
    for (const depth of [depthA, depthB]) if (depth) clean(() => assert.equal(com(depth, 2), 0, 'depth final Release'));
    if (device && back) clean(() => ok(device, 37, 0, back));
    if (target) clean(() => assert.equal(com(target, 2), 0, 'target final Release'));
    if (back) clean(() => { assert.equal(com(back, 2), 1, 'device retains backbuffer'); });
    if (device) clean(() => assert.equal(com(device, 2), 0, 'device final Release'));
    if (parent) clean(() => assert.equal(com(parent, 2), 0, 'parent final Release'));
    if (hwnd) clean(() => assert.equal(api('DestroyWindow', hwnd), 1));
    for (const library of libraries.reverse()) clean(() => assert.equal(call(r(iat('FreeLibrary')), [library]), 1));
    for (const p of allocations.reverse()) clean(() => e.guest_free(p));
    if (errors.length) throw new AggregateError(errors, 'fixture cleanup');
    console.log('cleanup PASS depths/target/backbuffer/device/parent/window/DLLs/guest allocations');
  }
  console.log('PASS D3D9 depth target rebind ' + JSON.stringify({moduleSHA256: sha(wasm),
    fixturePESHA256: sha(pe), calls, stats, observations, resourcesClosed: true}));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
