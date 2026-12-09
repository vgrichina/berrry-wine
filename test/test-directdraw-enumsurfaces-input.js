#!/usr/bin/env node
'use strict';

// Public factories, QI, EnumSurfaces and callbacks through guest x86. Sparse
// mapping rejection is emulator safety, not a claim about Windows faults.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const { REGIONS } = require('../lib/region-map.generated');

(async () => {
  const bytes = process.env.DDRAW_TEST_MODULE && fs.readFileSync(process.env.DDRAW_TEST_MODULE);
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none', width: 8, height: 8,
    ...(bytes ? { prebuiltModule: new WebAssembly.Module(bytes) } : {}) });
  const hash = b => crypto.createHash('sha256').update(b).digest('hex');
  if (bytes) console.log('module sha256', hash(bytes));
  const mem = new Uint8Array(memory.buffer), pe = makeFixture();
  mem.set(pe, e.get_staging()); assert(checkLoadPeEntry(e.load_pe(pe.length)));
  e.init_dx_com_thunks(); e.set_api_log(0);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const str = s => { const p = alloc(s.length + 1); put(p, Buffer.from(s + '\0')); return p; };
  const stackBase = alloc(8192), stack = stackBase + 4096;
  const codeBase = alloc(262144);
  let code = codeBase, calls = 0, validCases = 0, rejectedCases = 0;
  const saved = ['ebx', 'ebp', 'esi', 'edi'];
  function call(entry, args) {
    const regs = [0x13579bdf, 0x2468ace0, 0x3579bdf1, 0x468ace02];
    saved.forEach((k, i) => e['set_' + k](regs[i]));
    w(stack, 0); args.forEach((v, i) => w(stack + 4 + i * 4, v));
    w(stackBase, 0x5ac1d00d); w(stack + 4 + args.length * 4, 0x5ac1d00d);
    e.set_esp(stack); e.clear_yield(); e.set_eip(entry);
    for (let i = 0; i < 128 && e.get_eip(); i++) e.run(256);
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4 + args.length * 4, 'stdcall ESP');
    assert.deepEqual(saved.map(k => e['get_' + k]() >>> 0), regs, 'callee saved registers');
    assert.equal(r(stackBase), 0x5ac1d00d); assert.equal(r(stack + 4 + args.length * 4), 0x5ac1d00d);
    calls++; return e.get_eax() >>> 0;
  }
  function com(obj, slot, args = [], receiver = obj) {
    const b = Buffer.from([0xb8, 0, 0, 0, 0, 0x8b, 0x10, 0xff, 0xa2, 0, 0, 0, 0]);
    b.writeUInt32LE(obj >>> 0, 1); b.writeUInt32LE(slot * 4, 9);
    const pc = code; code += 32; assert(code <= codeBase + 262144, 'bounded call code'); put(pc, b);
    return call(pc, [receiver, ...args]);
  }
  const out = alloc(4), query = alloc(160) + 8, iid = alloc(16), ctx = alloc(1024);
  // Callback records surface and the whole native descriptor, then releases
  // the DOESEXIST reference. CANBECREATED has a separate borrowed callback.
  function callback(release) {
    const b = [0x55, 0x89, 0xe5, 0x60, 0x8b, 0x7d, 0x10, 0x8b, 0x07,
      0xff, 0x07, 0x69, 0xc0, 0x84, 0, 0, 0, 0x8d, 0x7c, 0x07, 0x10,
      0x8b, 0x45, 0x08, 0xab, 0x8b, 0x75, 0x0c, 0x8b, 0x0e, 0xf3, 0xa4];
    if (release) b.push(0x8b, 0x45, 0x08, 0x50, 0x8b, 0x00, 0xff, 0x50, 0x08);
    b.push(0x61, 0x8b, 0x45, 0x10, 0x8b, 0x40, 0x04, 0xc9, 0xc2, 0x0c, 0);
    const p = alloc(b.length); put(p, b); return p;
  }
  const cb = callback(true), tempCb = callback(false);
  const dll = call(r(iat('LoadLibraryA')), [str('ddraw.dll')]); assert(dll);
  const factory = call(r(iat('GetProcAddress')), [dll, str('DirectDrawCreate')]); assert(factory);
  assert.equal(call(factory, [0, out, 0]), 0); const dd = r(out);
  const views = [{ obj: dd, version: 1, size: 108 }];
  for (const [version, words] of [
    [2, [0xb3a6f3e0, 0x11cf2b43, 0xaa00dea2, 0x5633b900]],
    [4, [0x9c59509a, 0x11d139bd, 0xc0004a8c, 0xc530d94f]],
    [7, [0x15e65ec0, 0x11d23b9c, 0x60002fb9, 0x5bea9797]],
  ]) {
    words.forEach((v, i) => w(iid + i * 4, v));
    assert.equal(com(dd, 0, [iid, out]), 0, 'public QI DirectDraw' + version);
    views.push({ obj: r(out), version, size: version < 4 ? 108 : 124 });
  }
  function descriptor(size, width = 8) {
    const b = Buffer.alloc(size); b.writeUInt32LE(size);
    for (const [o, v] of [[4, 0x1007], [8, 8], [12, width], [72, 32], [76, 0x40],
      [84, 16], [88, 0xf800], [92, 0x7e0], [96, 0x1f], [104, 0x840]]) b.writeUInt32LE(v, o);
    return b;
  }
  const surfaces = [8, 16].map(width => {
    put(query, descriptor(108, width)); assert.equal(com(dd, 6, [query, out, 0]), 0); return r(out);
  });
  assert.equal(call(factory, [0, out, 0]), 0); const foreign = r(out);
  put(query, descriptor(108, 24)); assert.equal(com(foreign, 6, [query, out, 0]), 0); const foreignSurface = r(out);
  for (const p of [0x30000000, 0x31000000, 0x30001000]) assert(e.test_virtual_map_commit(p, 4096));
  const wa0 = e.guest_to_wasm(0x30000000) >>> 0, wa1 = e.guest_to_wasm(0x30001000) >>> 0;
  assert.notEqual(wa0 + 4096, wa1, 'discontiguous physical backing');
  console.log(JSON.stringify({ mapping: { guest: [0x30000000, 0x30001000], backing: [wa0, wa1] },
    strict: process.argv.includes('--fault-unmapped'), inputs: { flags: [0x11, 0x12, 0x14, 0x0a], optional: 0 } }));
  if (process.argv.includes('--fault-unmapped')) e.set_fault_unmapped(2);
  function enumerate(view, flags, p, cancel = false, callbackPc = cb, receiver = view.obj) {
    for (let i = 0; i < 1024; i += 4) w(ctx + i, 0xa5a5a5a5);
    w(ctx, 0); w(ctx + 4, cancel ? 0 : 1);
    const cursor = e.guest_span_cursor_bytes(), yieldBefore = e.get_yield_reason();
    const hr = com(view.obj, 9, [flags, p, ctx, callbackPc], receiver);
    assert.equal(e.guest_span_cursor_bytes(), cursor, 'scratch balanced at return');
    assert.equal(e.get_yield_reason(), yieldBefore, 'no translation fault/yield');
    const count = r(ctx); assert(count <= 2, 'bounded callback count / same owner');
    const rows = Array.from({ length: count }, (_, i) => ({ surface: r(ctx + 16 + i * 132),
      desc: read(ctx + 20 + i * 132, view.size) }));
    return { hr, rows };
  }
  function valid(view, flags, p, expectedWidths, cancel = false, callbackPc = cb) {
    const input = p ? read(p - 1, view.size + 2) : null;
    const neighbor = Buffer.from(mem.subarray(wa0 + 4096, wa0 + 8192));
    const result = enumerate(view, flags, p, cancel, callbackPc);
    assert.equal(result.hr, 0, 'EnumSurfaces HRESULT');
    assert.deepEqual(result.rows.map(row => row.desc.readUInt32LE(12)), expectedWidths,
      `DirectDraw${view.version} flags=${flags.toString(16)} desc=${p.toString(16)} callback widths`);
    for (const row of result.rows) assert.equal(row.desc.readUInt32LE(0), view.size, 'native callback ABI');
    if (input) assert.deepEqual(read(p - 1, view.size + 2), input, 'input/guards unchanged');
    assert.deepEqual(Buffer.from(mem.subarray(wa0 + 4096, wa0 + 8192)), neighbor, 'physical neighbor unchanged');
    validCases++; return result.rows.map(row => row.desc.toString('hex'));
  }
  if (!process.argv.includes('--malformed-only')) for (const view of views) {
    if (!process.argv.includes('--skip-null')) {
      valid(view, 0x11, 0, [8, 16]); valid(view, 0x11, 0, [8], true);
    }
    const input = descriptor(view.size);
    put(query, input);
    const controls = [valid(view, 0x12, query, [8]), valid(view, 0x14, query, [16]),
      valid(view, 0x11, query, [8, 16]), valid(view, 0x0a, query, [8], false, tempCb)];
    for (let split = 1; split < view.size; split++) {
      const p = 0x30001000 - split; put(p - 1, Buffer.alloc(view.size + 2, 0xa5)); put(p, input);
      for (const [j, flags] of [0x12, 0x14, 0x11, 0x0a].entries())
        assert.deepEqual(valid(view, flags, p, j === 1 ? [16] : j === 2 ? [8, 16] : [8], false,
          j === 3 ? tempCb : cb), controls[j], 'split descriptor equals contiguous control');
    }
    for (let repeat = 0; repeat < 20; repeat++) {
      const p = 0x30000fff; put(p - 1, Buffer.alloc(view.size + 2, 0xa5)); put(p, input);
      valid(view, 0x11, p, [8], true);
    }
    // Keep the existing >=native dwSize acceptance; copy only native bytes.
    for (const size of [view.size + 1, 0xffffffff]) {
      put(query, input); w(query, size); valid(view, 0x12, query, [8]);
    }
    const tail = 0x30002000 - view.size;
    put(tail, input); w(tail, 0xffffffff);
    const before = read(tail, view.size), result = enumerate(view, 0x12, tail);
    assert.equal(result.hr, 0, 'only native input span is required for oversized dwSize');
    assert.deepEqual(result.rows.map(row => row.desc.readUInt32LE(12)), [8]);
    assert.deepEqual(read(tail, view.size), before); validCases++;
  }
  const watched = Object.entries(REGIONS).filter(([n]) => /^DX_|^COM_|^HEAP_SHARED$|^HEAP_ARENAS$|^GUEST_SPAN_SCRATCH$/.test(n));
  const state = () => ({ regions: watched.map(([n, r]) => [n, hash(mem.subarray(r.base, r.base + r.size))]),
    sentinel: hash(mem.subarray(0, 512)), sparse: hash(mem.subarray(wa0, wa0 + 8192)),
    tail: hash(mem.subarray(wa1, wa1 + 4096)), query: read(query - 8, 140),
    cursor: e.guest_span_cursor_bytes(), yield: e.get_yield_reason() });
  function reject(view, flags, p, hr = 0x80070057, receiver = view.obj, callbackPc = cb) {
    const before = state(); const result = enumerate(view, flags, p, false, callbackPc, receiver);
    assert.equal(result.hr, hr, `rejected flags=${flags.toString(16)} desc=${p.toString(16)} receiver=${receiver.toString(16)}`);
    assert.deepEqual(result.rows, [], 'invalid input never calls callback');
    assert.deepEqual(state(), before, 'rejection preserves DX/COM/heap/scratch/input/sentinel'); rejectedCases++;
  }
  for (const view of views) {
    for (const p of [0x32000000, ...Array.from({ length: view.size - 1 }, (_, i) => 0x30002000 - i - 1),
      ...Array.from({ length: view.size - 1 }, (_, i) => 0x100000000 - i - 1)]) {
      for (let i = 0; i < 128; i++) e.guest_write8(0x30001f80 + i, 0xa5);
      if (p >= 0x30001f80 && p <= 0x30001ffc) w(p, view.size);
      reject(view, 0x11, p);
    }
    for (const size of [0, 1, 4, 32, view.size - 1]) for (const p of [query, 0x30000fff]) {
      put(p, descriptor(view.size)); w(p, size); reject(view, 0x12, p);
    }
    for (const flags of [0, 0x10, 0x18, 0x13, 0x15, 0x19, 0x21, 0x09, 0x0c]) reject(view, flags, 0);
    reject(view, 0x12, 0); reject(view, 0x14, 0); reject(view, 0x11, 0, 0x80070057, view.obj, 0);
  }
  assert.equal(call(factory, [0, out, 0]), 0); const stale = r(out); assert.equal(com(stale, 2), 0);
  const fake = alloc(8); w(fake, r(dd)); w(fake + 4, r(dd + 4));
  for (const receiver of [0, surfaces[0], stale, fake, dd + 1, 0x32000000, 0xffffffff]) {
    put(query, descriptor(108)); reject(views[0], 0x11, query, 0x88760082, receiver);
    reject(views[0], 0x11, 0x32000000, 0x88760082, receiver);
  }
  for (const view of views) valid(view, 0x11, 0, [8, 16]);
  // Every callback released exactly its new DOESEXIST reference.
  for (const surface of [...surfaces, foreignSurface]) assert.equal(com(surface, 2), 0, 'no callback reference leaks');
  com(foreign, 2); views.slice(1).forEach(view => com(view.obj, 2)); assert.equal(com(dd, 2), 0);
  console.log(JSON.stringify({ pass: true, calls, validCases, rejectedCases }));
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
