#!/usr/bin/env node
'use strict';
// Original-game compatibility: public x86 surface output into an allocated shared heap.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const apis = require('../src/api_table.json');

(async () => {
  const wasm = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm');
  const hash = b => crypto.createHash('sha256').update(b).digest('hex');
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none', width: 8, height: 8,
    prebuiltModule: new WebAssembly.Module(wasm) });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.init_dx_com_thunks(); e.set_api_log(0);
  const allocations = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const str = s => { const p = alloc(s.length + 1);
    Buffer.from(s + '\0').forEach((v, i) => e.guest_write8(p + i, v)); return p; };
  const stackBase = alloc(512), stack = stackBase + 128, code = alloc(64);
  let calls = 0;
  function call(entry, args) {
    const saved = { ebx: 0x13579bdf, ebp: 0x2468ace0, esi: 0x3579bdf1, edi: 0x468ace02 };
    for (const [k, v] of Object.entries(saved)) e['set_' + k](v);
    for (let i = 0; i < 512; i += 4) w(stackBase + i, 0x5ac1d00d);
    w(stack, 0); args.forEach((v, i) => w(stack + 4 + i * 4, v));
    const frame = bytes(stackBase, 512);
    e.set_esp(stack); e.clear_yield(); e.set_eip(entry);
    for (let i = 0; i < 32 && e.get_eip(); i++) e.run(64);
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4 + args.length * 4, 'stdcall ESP');
    for (const [k, v] of Object.entries(saved)) assert.equal(e['get_' + k]() >>> 0, v, k);
    assert.deepEqual(bytes(stackBase, 512), frame, 'stack frame and guards');
    assert.equal(e.guest_span_cursor_bytes(), 0, 'balanced guest spans');
    calls++; return e.get_eax() >>> 0;
  }
  function com(obj, slot, ...args) {
    const b = Buffer.from([0xb8, 0, 0, 0, 0, 0x8b, 0x10, 0xff, 0xa2, 0, 0, 0, 0]);
    b.writeUInt32LE(obj, 1); b.writeUInt32LE(slot * 4, 9);
    b.forEach((v, i) => e.guest_write8(code + i, v));
    return call(code, [obj, ...args]);
  }
  const thunk = e.get_thunk_base() >>> 0;
  function api(name, args) {
    const old = r(thunk + 4);
    try { w(thunk + 4, apis.find(a => a.name === name).id); return call(thunk, args); }
    finally { w(thunk + 4, old); }
  }
  const out = alloc(4), desc = alloc(108), linear = alloc(48);
  let dll = 0, dd = 0, surface = 0, heap = 0, shared = 0;
  try {
    dll = call(r(iat('LoadLibraryA')), [str('ddraw.dll')]); assert(dll);
    const factory = call(r(iat('GetProcAddress')), [dll, str('DirectDrawCreate')]); assert(factory);
    assert.equal(call(factory, [0, out, 0]), 0); dd = r(out); assert(dd);
    for (let i = 0; i < 108; i += 4) w(desc + i, 0);
    const format = [32, 0x40, 0, 16, 0xf800, 0x7e0, 0x1f, 0];
    for (const [offset, value] of [[0, 108], [4, 0x1007], [8, 8], [12, 8], [104, 0x840]]) w(desc + offset, value);
    format.forEach((v, i) => w(desc + 72 + 4 * i, v));
    assert.equal(com(dd, 6, desc, out, 0), 0); surface = r(out); assert(surface);
    heap = api('HeapCreate', [0x04000000, 4096, 0]); assert(heap);
    shared = api('HeapAlloc', [heap, 8, 48]); assert(shared);
    assert(shared >= 0x80000000 && shared + 48 <= 0x81000000, 'authority-owned shared address');
    assert.equal(api('HeapSize', [heap, 0, shared]), 48);
    assert.equal(api('HeapValidate', [heap, 0, shared]), 1);
    assert.notEqual(shared, linear);
    const expected = Buffer.alloc(32); format.forEach((v, i) => expected.writeUInt32LE(v, i * 4));
    const prepare = p => { for (let i = 0; i < 48; i++) e.guest_write8(p + i, (i * 17 + 0x53) & 255); w(p + 8, 32); };
    prepare(linear); prepare(shared);
    for (const [base, other, label] of [[linear, shared, 'linear control'], [shared, linear, 'allocated shared output']]) {
      const before = bytes(base, 48), independent = bytes(other, 48);
      assert.equal(com(surface, 21, base + 8), 0, label + ' HRESULT');
      assert.deepEqual(bytes(base + 8, 32), expected, label + ' all eight exact RGB565 fields');
      assert.deepEqual(bytes(base, 8), before.subarray(0, 8), label + ' prefix guards');
      assert.deepEqual(bytes(base + 40, 8), before.subarray(40), label + ' suffix guards');
      assert.deepEqual(bytes(other, 48), independent, label + ' independent buffer unchanged');
      console.log(label + ' PASS exact RGB565, guards, HRESULT, ABI');
    }
    for (const base of [linear, shared]) {
      w(base + 8, 31); const before = bytes(base, 48);
      assert.equal(com(surface, 21, base + 8), 0x80070057, 'caller dwSize rejected');
      assert.deepEqual(bytes(base, 48), before, 'invalid size leaves output and guards unchanged');
    }
    assert.equal(com(surface, 21, 0), 0x80070057, 'NULL output');
    console.log(JSON.stringify({ pass: true, moduleSHA256: hash(wasm), fixtureSHA256: hash(pe), linear, shared, callsBeforeCleanup: calls }));
  } catch (error) {
    console.error('fixture failure before cleanup:', error.stack || error);
    throw error;
  } finally {
    if (shared) assert.equal(api('HeapFree', [heap, 0, shared]), 1);
    if (heap) assert.equal(api('HeapDestroy', [heap]), 1);
    if (surface) assert.equal(com(surface, 2), 0);
    if (dd) assert.equal(com(dd, 2), 0);
    if (dll) console.log('FreeLibrary synthetic ddraw handle result=' + call(r(iat('FreeLibrary')), [dll]));
    for (const p of allocations.reverse()) e.guest_free(p);
    console.log('public cleanup complete; calls=' + calls);
  }
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
