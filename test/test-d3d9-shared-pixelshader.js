#!/usr/bin/env node
'use strict';
// Emulator game shader compatibility: public compiled-x86 COM pointer output.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const apis = require('../src/api_table.json');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', sha(wasm));
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'none', width: 8, height: 8, prebuiltModule: new WebAssembly.Module(wasm),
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
  const string = s => {
    const b = Buffer.from(s + '\0', 'latin1'), p = alloc(b.length);
    b.forEach((v, i) => e.guest_write8(p + i, v)); return p;
  };
  const stack = alloc(8192) + 4096;
  let calls = 0, readbacks = 0;
  function call(entry, args, object = 0, slot = 0) {
    const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
    for (const arg of args.slice().reverse()) { body.push(0x68); word(arg); }
    if (object) {
      assert.equal(r(entry), 0xcaca0010, 'published COM thunk');
      body.push(0xb8); word(object); body.push(0x8b, 0x00, 0xff, 0x90); word(slot * 4);
    } else { body.push(0xb8); word(entry); body.push(0xff, 0xd0); }
    body.push(0xc3);
    const code = alloc(body.length);
    body.forEach((v, i) => e.guest_write8(code + i, v));
    const argBase = stack - args.length * 4, lowGuard = argBase - 8;
    w(lowGuard, 0x1234abcd); w(stack, 0); w(stack + 4, 0xabcd1234);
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
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall stack cleanup');
    assert.equal(r(lowGuard), 0x1234abcd); assert.equal(r(stack + 4), 0xabcd1234);
    assert.deepEqual(args.map((_, i) => r(argBase + i * 4)), args.map(v => v >>> 0), 'arguments preserved');
    for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'every public return releases spans');
    calls++; return e.get_eax() >>> 0;
  }
  const com = (object, slot, ...args) => call(r(r(object) + slot * 4), [object, ...args], object, slot);
  let dll = 0, user = 0, kernel = 0, hwnd = 0, parent = 0, device = 0, heap = 0, shared = 0;
  let shader = 0, externalRefs = 0, bound = false;
  const outputBytes = 4, capacity = 36;
  function api(name, ...args) {
    if (!entries[name]) {
      const module = /^Heap/.test(name) ? kernel : /Window/.test(name) ? user : dll;
      entries[name] = call(r(iat('GetProcAddress')), [module, string(name)]); assert(entries[name], name);
    }
    return call(entries[name], args);
  }
  function releaseShader(expected) {
    const count = com(shader, 2); externalRefs--;
    if (!externalRefs && !bound) shader = 0;
    assert.equal(count, expected, 'shader external reference count');
  }
  try {
    dll = call(r(iat('LoadLibraryA')), [string('d3d9.dll')]); assert(dll); libraries.push(dll);
    user = call(r(iat('LoadLibraryA')), [string('user32.dll')]); assert(user); libraries.push(user);
    kernel = call(r(iat('GetModuleHandleA')), [string('kernel32.dll')]); assert(kernel);
    hwnd = api('CreateWindowExA', 0, string('STATIC'), string('D3D9 pixel shader output'), 0x10000000,
      0, 0, 8, 8, 0, 0, 0, 0); assert(hwnd);
    parent = api('Direct3DCreate9', 32); assert(parent);
    const out = alloc(4), pp = alloc(56);
    for (let i = 0; i < 56; i += 4) w(pp + i, 0);
    [8, 8, 22, 1, 0, 0, 1, hwnd, 1].forEach((v, i) => w(pp + i * 4, v));
    assert.equal(com(parent, 16, 0, 1, hwnd, 0x40, pp, out), 0);
    device = r(out); assert(device);
    for (const [slot, name] of [[106, 'CreatePixelShader'], [107, 'SetPixelShader'], [108, 'GetPixelShader']])
      assert.equal(r(r(r(device) + slot * 4) + 4), apis.find(a => a.name === 'IDirect3DDevice9_' + name).id,
        'published Device9 slot ' + slot);
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    shared = api('HeapAlloc', heap, 8, capacity); assert(shared);
    assert(shared >= 0x80000000 && shared < 0x81000000, 'allocated HEAP_SHARED authority');
    assert.equal(api('HeapSize', heap, 0, shared), capacity);
    assert.equal(api('HeapValidate', heap, 0, shared), 1);
    const linear = alloc(capacity), all = [linear, shared];
    assert(linear < 0x80000000, 'independent linear allocation');
    const bytes = p => Buffer.from(Array.from({ length: capacity }, (_, i) => e.guest_read8(p + i)));
    all.forEach((p, index) => {
      for (let i = 0; i < capacity; i++) e.guest_write8(p + i, (0x53 + index * 71 + i * 17) & 255);
    });
    function query(p, expected, phase) {
      w(p + 16, 0xa5c3e17b);
      const before = all.map(bytes), hr = com(device, 108, p + 16);
      // Register returned ownership before assertions so finally can release it.
      if (hr === 0 && r(p + 16)) { assert.equal(r(p + 16), shader); externalRefs++; }
      assert.equal(hr, 0, 'GetPixelShader D3D_OK');
      const wanted = Buffer.from(before[all.indexOf(p)]); wanted.writeUInt32LE(expected, 16);
      assert.deepEqual(bytes(p), wanted, 'four output bytes and all 32 guard bytes');
      assert.deepEqual(bytes(all[1 - all.indexOf(p)]), before[1 - all.indexOf(p)], 'other allocation untouched');
      readbacks++;
      console.log(phase + ' ' + (p === shared ? 'allocated HEAP_SHARED' : 'linear control') +
        ' PASS pointer=' + expected.toString(16) + ', HRESULT/guards/ABI/span');
    }
    for (const p of all) query(p, 0, 'default');
    const beforeNull = all.map(bytes);
    assert.equal(com(device, 108, 0), 0x8876086c, 'NULL output is D3DERR_INVALIDCALL');
    assert.deepEqual(all.map(bytes), beforeNull, 'invalid output leaves allocations untouched');

    // Authored ps_1_1: mov r0, v0; end. No guest program or reference runtime.
    const words = [0xffff0101, 1, 0x800f0000, 0x90e40000, 0xffff];
    const code = alloc(words.length * 4), copy = alloc(words.length * 4), size = alloc(4);
    words.forEach((v, i) => w(code + i * 4, v));
    const createHR = com(device, 106, code, out);
    if (createHR === 0) { shader = r(out); if (shader) externalRefs = 1; }
    assert.equal(createHR, 0, 'configured software backend supports this valid minimal pixel shader');
    assert(shader, 'CreatePixelShader publishes a COM object');
    function functionStillValid() {
      w(size, words.length * 4);
      assert.equal(com(shader, 4, copy, size), 0, 'live shader GetFunction');
      assert.equal(r(size), words.length * 4);
      assert.deepEqual(words.map((_, i) => r(copy + i * 4)), words, 'immutable authored shader bytecode');
    }
    assert.equal(com(device, 107, shader), 0); bound = true;
    for (const p of all) { query(p, shader, 'bound'); releaseShader(1); }
    releaseShader(0); // Device binding alone now retains the shader.
    assert.equal(com(device, 1), 2, 'internal binding has no device reference cycle');
    assert.equal(com(device, 2), 1);
    for (const p of all) {
      query(p, shader, 'binding-only resurrection'); functionStillValid(); releaseShader(0);
    }
    query(shared, shader, 'held getter reference');
    assert.equal(com(device, 107, 0), 0); bound = false;
    for (const p of all) query(p, 0, 'unbound');
    functionStillValid(); // Getter's external reference survives unbinding.
    releaseShader(0);
    assert.deepEqual(words.map((_, i) => r(code + i * 4)), words, 'shader input unchanged');
    assert.equal(api('HeapValidate', heap, 0, shared), 1);
  } finally {
    const errors = [], clean = fn => { try { fn(); } catch (error) { errors.push(error); } };
    if (bound) clean(() => { assert.equal(com(device, 107, 0), 0); bound = false; });
    while (shader && externalRefs > 0) {
      const previous = externalRefs; clean(() => releaseShader(externalRefs - 1));
      if (externalRefs === previous) break;
    }
    if (device) clean(() => assert.equal(com(device, 2), 0, 'device final Release'));
    if (parent) clean(() => assert.equal(com(parent, 2), 0, 'parent final Release'));
    if (hwnd) clean(() => assert.equal(api('DestroyWindow', hwnd), 1));
    if (shared) clean(() => assert.equal(api('HeapFree', heap, 0, shared), 1));
    if (heap) clean(() => assert.equal(api('HeapDestroy', heap), 1));
    for (const library of libraries.reverse()) clean(() => assert.equal(call(r(iat('FreeLibrary')), [library]), 1));
    for (const p of allocations.reverse()) clean(() => e.guest_free(p));
    if (errors.length) throw new AggregateError(errors, 'fixture cleanup');
    console.log('cleanup PASS shaders/device/parent/window/shared allocation/heap/DLLs/guest allocations');
  }
  console.log('PASS D3D9 GetPixelShader ' + JSON.stringify({ moduleSHA256: sha(wasm), fixturePESHA256: sha(pe),
    calls, readbacks, outputBytes, guardBytes: 32, defaultNull: true, authoredPixelShader: true,
    getterAddRef: true, bindingOnlyResurrection: true, referenceSurvivesUnbind: true, resourcesClosed: true }));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
