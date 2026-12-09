#!/usr/bin/env node
'use strict';

// Real public factories/QI/slot22 through guest x86, including discontiguous
// sparse backing. Mapping rejection is an emulator safety contract; this test
// does not claim Windows fault behavior. No synthetic surface records/handlers.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const { REGIONS } = require('../lib/region-map.generated');

(async () => {
  const moduleBytes = process.env.DDRAW_TEST_MODULE && fs.readFileSync(process.env.DDRAW_TEST_MODULE);
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none', width: 8, height: 8,
    ...(moduleBytes ? { prebuiltModule: new WebAssembly.Module(moduleBytes) } : {}) });
  const hash = b => crypto.createHash('sha256').update(b).digest('hex');
  if (moduleBytes) console.log('module sha256', hash(moduleBytes));
  const pe = makeFixture(), mem = new Uint8Array(memory.buffer);
  mem.set(pe, e.get_staging()); assert(checkLoadPeEntry(e.load_pe(pe.length)));
  e.init_dx_com_thunks(); e.set_api_log(0);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const str = s => { const p = alloc(s.length + 1);
    Buffer.from(s + '\0').forEach((v, i) => e.guest_write8(p + i, v)); return p; };
  const stackBase = alloc(512), stack = stackBase + 128;
  let code = alloc(524288), calls = 0, validCases = 0, rejectedCases = 0;
  const saved = ['ebx', 'ebp', 'esi', 'edi'];
  function call(entry, args) {
    [0x13579bdf, 0x2468ace0, 0x3579bdf1, 0x468ace02].forEach((v, i) => e['set_' + saved[i]](v));
    for (let i = 0; i < 512; i += 4) w(stackBase + i, 0x5ac1d00d);
    w(stack, 0); args.forEach((v, i) => w(stack + 4 + i * 4, v));
    const frame = read(stackBase, 512), regs = saved.map(k => e['get_' + k]());
    e.set_esp(stack); e.clear_yield(); e.set_eip(entry);
    for (let i = 0; i < 16 && e.get_eip(); i++) e.run(32);
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4 + args.length * 4, 'stdcall ESP');
    assert.deepEqual(saved.map(k => e['get_' + k]()), regs, 'callee saved registers');
    assert.deepEqual(read(stackBase, 512), frame, 'complete stack frame and guards');
    calls++; return e.get_eax() >>> 0;
  }
  function com(obj, slot, args = [], receiver = obj) {
    // Load the registered object's slot, but pass receiver on the stack to
    // exercise invalid-this through that same actual handler entrypoint.
    const b = Buffer.from([0xb8, 0, 0, 0, 0, 0x8b, 0x10, 0xff, 0xa2, 0, 0, 0, 0]);
    b.writeUInt32LE(obj >>> 0, 1); b.writeUInt32LE(slot * 4, 9);
    const pc = code; code += 32; b.forEach((v, i) => e.guest_write8(pc + i, v));
    return call(pc, [receiver, ...args]);
  }
  const out = alloc(4), desc = alloc(124), query = alloc(160) + 8, iid = alloc(16);
  const dll = call(r(iat('LoadLibraryA')), [str('ddraw.dll')]); assert(dll);
  const factory = call(r(iat('GetProcAddress')), [dll, str('DirectDrawCreate')]); assert(factory);
  assert.equal(call(factory, [0, out, 0]), 0); const dd = r(out);
  [0x15e65ec0, 0x11d23b9c, 0x60002fb9, 0x5bea9797].forEach((v, i) => w(iid + i * 4, v));
  assert.equal(com(dd, 0, [iid, out]), 0); const dd7 = r(out);
  const iids = [
    [1, [0x6c14db81, 0x11cea733, 0x200021a5, 0x60e50baf]],
    [2, [0x57805885, 0x11cf6eec, 0x23a84194, 0x270ec103]],
    [3, [0xda044e00, 0x11d069b2, 0xaa00d5a1, 0xbbdfb800]],
    [4, [0x0b2b8630, 0x11d0ad35, 0x6000a68e, 0x5bea9797]],
    [7, [0x06675a80, 0x11d23b9b, 0x60002fb9, 0x5bea9797]],
  ];
  const formats = [
    ['indexed8', [32, 0x60, 0, 8, 0, 0, 0, 0]],
    ['rgb565', [32, 0x40, 0, 16, 0xf800, 0x7e0, 0x1f, 0]],
    ['argb1555', [32, 0x41, 0, 16, 0x7c00, 0x3e0, 0x1f, 0x8000]],
    ['argb32', [32, 0x41, 0, 32, 0xff0000, 0xff00, 0xff, 0xff000000]],
    ...Array.from({ length: 5 }, (_, i) => [`DXT${i + 1}`, [32, 4, 0x31545844 + i * 0x1000000, 0, 0, 0, 0, 0]]),
    ['managed-rgb565', [32, 0x40, 0, 16, 0xf800, 0x7e0, 0x1f, 0], 0x14],
  ];
  const surfaces = formats.map(([name, words, caps2 = 0]) => {
    for (let i = 0; i < 124; i += 4) w(desc + i, 0);
    for (const [o, v] of [[0, caps2 ? 124 : 108], [4, 0x1007], [8, 8], [12, 8],
      [104, caps2 ? 0x1000 : 0x840], [108, caps2]]) w(desc + o, v);
    words.forEach((v, i) => w(desc + 72 + i * 4, v));
    assert.equal(com(caps2 ? dd7 : dd, 6, [desc, out, 0]), 0, name + ' public CreateSurface');
    const obj = r(out);
    const views = iids.map(([version, words]) => {
      words.forEach((v, i) => w(iid + i * 4, v));
      assert.equal(com(obj, 0, [iid, out]), 0, 'QueryInterface');
      return { obj: r(out), version, size: version < 4 ? 108 : 124 };
    });
    return { name, obj, views, words, caps2 };
  });
  for (const p of [0x30000000, 0x31000000, 0x30001000]) assert(e.test_virtual_map_commit(p, 4096));
  const wa0 = e.guest_to_wasm(0x30000000) >>> 0, wa1 = e.guest_to_wasm(0x30001000) >>> 0;
  assert.notEqual(wa0 + 4096, wa1, 'neighboring guest pages have noncontiguous backing');
  console.log(JSON.stringify({ mapping: { guest: [0x30000000, 0x30001000], backing: [wa0, wa1] },
    strict: process.argv.includes('--fault-unmapped'), formats: formats.map(f => f[0]) }));
  if (process.argv.includes('--fault-unmapped')) e.set_fault_unmapped(2); // stop/trap, not log-only
  function prepare(p, size) {
    for (let i = -8; i < size + 8; i++) e.guest_write8(p + i, 0xa5);
    w(p, size);
  }
  function valid(view, p, expected, label) {
    prepare(p, view.size);
    const neighbor = Buffer.from(mem.subarray(wa0 + 4096, wa0 + 8192));
    const cursor = e.guest_span_cursor_bytes(), yieldBefore = e.get_yield_reason();
    assert.equal(com(view.obj, 22, [p]), 0, label + ' HRESULT');
    if (!read(p, view.size).equals(expected)) console.log(JSON.stringify({ label, pointer: p,
      expected: expected.toString('hex'), actual: read(p, view.size).toString('hex'),
      guards: Buffer.concat([read(p - 8, 8), read(p + view.size, 8)]).toString('hex'),
      physicalNeighborBefore: hash(neighbor), physicalNeighborAfter: hash(mem.subarray(wa0 + 4096, wa0 + 8192)) }));
    assert.deepEqual(read(p, view.size), expected, label + ' complete descriptor');
    assert.deepEqual(Buffer.concat([read(p - 8, 8), read(p + view.size, 8)]), Buffer.alloc(16, 0xa5), label + ' canaries');
    assert.deepEqual(Buffer.from(mem.subarray(wa0 + 4096, wa0 + 8192)), neighbor, label + ' physical neighbor');
    assert.equal(e.guest_span_cursor_bytes(), cursor, label + ' scratch balanced');
    assert.equal(e.get_yield_reason(), yieldBefore, label + ' no fault/yield');
    validCases++;
  }
  if (!process.argv.includes('--malformed-only')) for (const s of surfaces) for (const view of s.views) {
    prepare(query, view.size); assert.equal(com(view.obj, 22, [query]), 0);
    const expected = read(query, view.size);
    assert.equal(expected.readUInt32LE(0), view.size, 'native ABI size');
    assert.equal(expected.readUInt32LE(8), 8); assert.equal(expected.readUInt32LE(12), 8);
    assert.equal(expected.readUInt32LE(36), 0, 'GetSurfaceDesc does not expose a Lock pointer');
    if (!s.caps2) assert.equal(expected.readUInt32LE(104), 0x840, 'system-memory offscreen caps');
    assert.equal(expected.readUInt32LE(72), 32);
    assert.equal(expected.readUInt32LE(76), s.words[1]);
    assert.equal(expected.readUInt32LE(80), s.words[2]);
    if (view.size === 124) {
      assert.equal(expected.readUInt32LE(108), s.caps2, 'extended caps retained');
      assert.deepEqual(expected.subarray(112), Buffer.alloc(12), 'extended reserved words');
    }
    valid(view, query, expected, s.name + '/' + view.version + '/contiguous');
    // Every possible descriptor split, including dwSize and caps2/reserved.
    for (let n = 1; n < view.size; n++) valid(view, 0x30001000 - n, expected, `${s.name}/${view.version}/split${n}`);
    for (let i = 0; i < 20; i++) valid(view, 0x30000fff, expected, `${s.name}/${view.version}/repeat${i}`);
  }
  const regions = Object.entries(REGIONS).filter(([n]) => /^DX_|^COM_|^HEAP_SHARED$|^HEAP_ARENAS$|^GUEST_SPAN_SCRATCH$/.test(n));
  const state = () => ({ regions: regions.map(([n, r]) => [n, hash(mem.subarray(r.base, r.base + r.size))]),
    sentinel: hash(mem.subarray(0, 512)), sparse: hash(mem.subarray(wa0, wa0 + 8192)),
    tail: hash(mem.subarray(wa1, wa1 + 4096)), output: read(query - 8, 140),
    cursor: e.guest_span_cursor_bytes(), yield: e.get_yield_reason() });
  const s = surfaces[1];
  function reject(view, p, hr, label, receiver = view.obj) {
    const before = state();
    assert.equal(com(view.obj, 22, [p], receiver), hr, label + ' HRESULT');
    assert.deepEqual(state(), before, label + ' no mutation/fault/scratch leak');
    rejectedCases++;
  }
  for (const view of s.views) {
    for (const p of [0x32000000, 0,
      ...Array.from({ length: view.size - 1 }, (_, i) => 0x30002000 - i - 1),
      ...Array.from({ length: view.size - 1 }, (_, i) => 0x100000000 - i - 1)]) {
      for (let i = 0; i < 128; i++) e.guest_write8(0x30001f80 + i, 0xa5);
      if (p >= 0x30001f80 && p <= 0x30001ffc) w(p, view.size);
      reject(view, p, 0x80070057, `${view.version}/invalid-span/${p.toString(16)}`);
    }
    for (const size of [0, 1, 4, 32, 107, 108, 109, 123, 124, 125, 0xffffffff].filter(n => n !== view.size)) {
      for (const p of [query, 0x30000fff]) {
        prepare(p, view.size); w(p, size);
        reject(view, p, 0x80070057, `${view.version}/bad-size/${size}`);
      }
    }
  }
  const stale = surfaces[0];
  stale.views.forEach(v => com(v.obj, 2)); assert.equal(com(stale.obj, 2), 0);
  const fake = alloc(8); w(fake, r(s.obj)); w(fake + 4, r(s.obj + 4));
  for (const receiver of [0, dd, stale.obj, stale.views[4].obj, s.obj + 1, fake, 0x32000000, 0xffffffff]) {
    prepare(query, 108);
    reject(s.views[0], query, 0x88760082, 'invalid receiver ' + receiver, receiver);
    // Receiver validation must also precede any access to a bad output.
    reject(s.views[0], 0x32000000, 0x88760082, 'invalid receiver/output ' + receiver, receiver);
  }
  for (const view of s.views) {
    prepare(query, view.size); assert.equal(com(view.obj, 22, [query]), 0);
    valid(view, 0x30000fff, read(query, view.size), 'valid after rejection');
  }
  for (const surface of surfaces.slice(1)) {
    surface.views.forEach(v => com(v.obj, 2)); assert.equal(com(surface.obj, 2), 0);
  }
  com(dd7, 2); assert.equal(com(dd, 2), 0);
  console.log(JSON.stringify({ pass: true, calls, validCases, rejectedCases }));
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
