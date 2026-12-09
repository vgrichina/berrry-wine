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
  let locked = false, scene = false, streamBound = false;
  const buffers = [], frames = [];
  let stats;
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
    hwnd = api('CreateWindowExA', 0, string('STATIC'), string('Stream identity rebind'), 0x10000000,
      0, 0, 4, 4, 0, 0, 0, 0); assert(hwnd);
    parent = api('Direct3DCreate9', 32); assert(parent);
    const ppBlock = alloc(88), pp = ppBlock + 16; fill(ppBlock, 88);
    for (let i = 0; i < 56; i += 4) w(pp + i, 0);
    [4, 4, 22, 1, 0, 0, 1, hwnd, 1].forEach((v, i) => w(pp + i * 4, v));
    const ppBefore = bytes(ppBlock, 88);
    guarded(output, 4, p => { ok(parent, 16, 0, 1, hwnd, 0x40, pp, p); device = r(p); }); assert(device);
    assert.deepEqual(bytes(ppBlock, 16), ppBefore.subarray(0, 16), 'presentation prefix');
    assert.deepEqual(bytes(pp + 56, 16), ppBefore.subarray(72), 'presentation suffix');
    for (const [slot, name] of [[26, 'CreateVertexBuffer'], [100, 'SetStreamSource'],
      [101, 'GetStreamSource'], [89, 'SetFVF'], [81, 'DrawPrimitive']])
      assert.equal(r(r(r(device) + slot * 4) + 4), apis.find(a => a.name === 'IDirect3DDevice9_' + name).id,
        'published Device9 slot ' + slot);
    guarded(output, 4, p => { ok(device, 18, 0, 0, 0, p); back = r(p); }); assert(back);
    guarded(output, 4, p => { ok(device, 28, 4, 4, 21, 0, 0, 1, p, 0); target = r(p); }); assert(target);
    ok(device, 37, 0, target); ok(device, 39, 0);
    for (const [key, value] of [[7, 0], [14, 0], [15, 0], [22, 1], [27, 0], [28, 0], [29, 0],
      [137, 0], [168, 15], [174, 0]]) ok(device, 57, key, value);
    ok(device, 89, 0x44); // XYZRHW | DIFFUSE: exactly 20-byte stride.
    const bits = n => new Uint32Array(new Float32Array([n]).buffer)[0];
    const R = 0xffff4020, G = 0xff20d060, B = 0xff102080;
    // Same size, prefix, offset and stride; only buffer identity changes.
    // A covers x+y<4, B covers x>=y. Neither mask is rotationally symmetric.
    for (const [points, color] of [
      [[[0, 0], [4, 0], [0, 4]], R],
      [[[0, 0], [4, 0], [4, 4]], G],
    ]) {
      const rec = { object: 0, locked: false, data: 0, original: null };
      buffers.push(rec);
      guarded(output, 4, p => { ok(device, 26, 80, 0, 0x44, 1, p, 0); rec.object = r(p); });
      assert(rec.object);
      guarded(output, 4, p => { ok(rec.object, 11, 0, 80, p, 0); rec.locked = true; rec.data = r(p); });
      assert(rec.data); fill(rec.data, 80);
      points.forEach(([x, y], i) => {
        [x, y, .5, 1].forEach((v, j) => w(rec.data + 20 + i * 20 + j * 4, bits(v)));
        w(rec.data + 36 + i * 20, color);
      });
      rec.original = bytes(rec.data, 80);
      ok(rec.object, 12); rec.locked = false;
    }
    assert.notEqual(buffers[0].object, buffers[1].object, 'distinct live buffer identities');
    const getterBlocks = [alloc(48), alloc(48), alloc(48)];
    const readStream = expected => {
      getterBlocks.forEach(p => fill(p, 48)); const before = getterBlocks.map(p => bytes(p, 48));
      let returned = 0;
      try {
        ok(device, 101, 0, ...getterBlocks.map(p => p + 16));
        returned = r(getterBlocks[0] + 16);
        assert.deepEqual(getterBlocks.map(p => r(p + 16)), expected, 'public exact stream identity/offset/stride');
        getterBlocks.forEach((p, i) => {
          const wanted = Buffer.from(before[i]); wanted.writeUInt32LE(expected[i], 16);
          assert.deepEqual(bytes(p, 48), wanted, 'entire getter allocation and guards');
        });
      } finally { if (returned) assert.equal(com(returned, 2), 1, 'release getter-owned buffer reference'); }
    };
    const readPixels = () => {
      guarded(lockOutput, 8, p => { ok(target, 13, p, 0, 16); locked = true; });
      const pitch = r(lockOutput + 16), data = r(lockOutput + 20);
      assert(data); assert(pitch >= 16 && pitch <= 4096 && pitch % 4 === 0, 'bounded returned pitch');
      const result = [];
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) result.push(r(data + y * pitch + x * 4));
      ok(target, 14); locked = false; return result;
    };
    const expected = [
      [R,R,R,R, R,R,R,B, R,R,B,B, R,B,B,B],
      [G,G,G,G, B,G,G,G, B,B,G,G, B,B,B,G],
    ];
    for (let i = 0; i < 2; i++) {
      ok(device, 100, 0, buffers[i].object, 20, 20); streamBound = true;
      readStream([buffers[i].object, 20, 20]);
      ok(device, 43, 0, 0, 1, B, bits(1), 0);
      assert.deepEqual(readPixels(), Array(16).fill(B), 'all clear control pixels');
      ok(device, 41); scene = true;
      ok(device, 81, 4, 0, 1);
      ok(device, 42); scene = false;
      frames.push(readPixels());
      assert.deepEqual(frames[i], expected[i], 'literal asymmetric frame ' + i);
    }
    for (const rec of buffers) {
      guarded(output, 4, p => { ok(rec.object, 11, 0, 80, p, 16); rec.locked = true; rec.data = r(p); });
      assert.deepEqual(bytes(rec.data, 80), rec.original, 'whole buffer including unused offset prefix unchanged');
      ok(rec.object, 12); rec.locked = false;
    }
    ok(device, 100, 0, 0, 0, 0); streamBound = false;
    readStream([0, 0, 0]);
    stats = { draws: e.d3d9_gps_stat(74) >>> 0, clears: e.d3d9_gps_stat(2) >>> 0,
      declines: e.d3d9_gps_stat(12) >>> 0 };
    assert.deepEqual(stats, { draws: 2, clears: 2, declines: 0 });
  } finally {
    const errors = [], clean = fn => { try { fn(); } catch (error) { errors.push(error); } };
    if (locked) clean(() => { ok(target, 14); locked = false; });
    if (scene) clean(() => { ok(device, 42); scene = false; });
    for (const rec of buffers) if (rec.locked) clean(() => { ok(rec.object, 12); rec.locked = false; });
    if (streamBound) clean(() => { ok(device, 100, 0, 0, 0, 0); streamBound = false; });
    for (const rec of buffers) if (rec.object) clean(() => assert.equal(com(rec.object, 2), 0, 'buffer final Release'));
    if (device && back) clean(() => ok(device, 37, 0, back));
    if (target) clean(() => assert.equal(com(target, 2), 0, 'target final Release'));
    if (back) clean(() => assert.equal(com(back, 2), 1, 'backbuffer returned reference Release'));
    if (device) clean(() => assert.equal(com(device, 2), 0, 'device final Release'));
    if (parent) clean(() => assert.equal(com(parent, 2), 0, 'parent final Release'));
    if (hwnd) clean(() => assert.equal(api('DestroyWindow', hwnd), 1));
    for (const library of libraries.reverse()) clean(() => assert.equal(call(r(iat('FreeLibrary')), [library]), 1));
    for (const p of allocations.reverse()) clean(() => e.guest_free(p));
    if (errors.length) throw new AggregateError(errors, 'fixture cleanup');
    console.log('cleanup PASS buffers/stream/target/backbuffer/device/parent/window/DLLs/guest allocations');
  }
  console.log('PASS D3D9 stream identity rebind ' + JSON.stringify({ moduleSHA256: sha(wasm),
    fixturePESHA256: sha(pe), calls, stats, frames, resourcesClosed: true }));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
