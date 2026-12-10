#!/usr/bin/env node
'use strict';

// Real public factories/QI/slot11 through guest x86, including discontiguous
// sparse backing. Mapping rejection is an emulator safety contract; this test
// does not claim Windows fault behavior. No synthetic records/handlers.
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
    beforeInstantiate: ctx => { ctx.sharedHeapOperation = require('../lib/shared-heap').systemOperation; },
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
  let code = alloc(4194304), calls = 0, validCases = 0, rejectedCases = 0;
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
  const out = alloc(4), query = alloc(400) + 8, hel = alloc(400) + 8, iid = alloc(16);
  const dll = call(r(iat('LoadLibraryA')), [str('ddraw.dll')]); assert(dll);
  const factory = call(r(iat('GetProcAddress')), [dll, str('DirectDrawCreate')]); assert(factory);
  assert.equal(call(factory, [0, out, 0]), 0); const dd = r(out);
  const views = [{ obj: dd, version: 1 }];
  for (const [version, words] of [
    [2, [0xb3a6f3e0, 0x11cf2b43, 0xaa00dea2, 0x5633b900]],
    [4, [0x9c59509a, 0x11d139bd, 0xc0004a8c, 0xc530d94f]],
    [7, [0x15e65ec0, 0x11d23b9c, 0x60002fb9, 0x5bea9797]],
  ]) {
    words.forEach((v, i) => w(iid + i * 4, v));
    assert.equal(com(dd, 0, [iid, out]), 0);
    views.push({ obj: r(out), version });
  }
  // Two guest-adjacent pairs, each separated physically by an unrelated page.
  for (const p of [0x30000000, 0x31000000, 0x30001000, 0x33000000, 0x34000000, 0x33001000])
    assert(e.test_virtual_map_commit(p, 4096));
  const pairs = [0x30000000, 0x33000000].map(p => [e.guest_to_wasm(p) >>> 0, e.guest_to_wasm(p + 4096) >>> 0]);
  pairs.forEach(([a, b]) => assert.notEqual(a + 4096, b, 'nonadjacent physical backing'));
  const strict = process.argv.includes('--fault-unmapped');
  console.log(JSON.stringify({ strict, pairs, versions: views.map(v => v.version) }));
  if (strict) e.set_fault_unmapped(2); // actual stop/trap mode
  function prepare(p, size) {
    for (let i = -8; i < size + 8; i++) e.guest_write8(p + i, 0xa5);
    w(p, size);
  }
  function expected(size, software) {
    const b = Buffer.alloc(size); b.writeUInt32LE(size);
    const fields = software ? [[4, 0x80024041], [172, 0x40], [216, 0x40], [260, 0x40]]
      : [[4, 0x24041], [8, 0xa0001]];
    for (const [offset, value] of [...fields, [56, 0x400], [60, 0x02800000], [64, 0x02800000],
      [132, 0x20000], [364, 0x20000]]) if (offset + 4 <= size) b.writeUInt32LE(value, offset);
    return b;
  }
  function valid(view, p, a, q, b, label) {
    if (p) prepare(p, a); if (q) prepare(q, b);
    const neighbors = pairs.map(([wa]) => Buffer.from(mem.subarray(wa + 4096, wa + 8192)));
    const cursor = e.guest_span_cursor_bytes(), yieldBefore = e.get_yield_reason();
    assert.equal(com(view.obj, 11, [p, q]), 0, label + ' HRESULT');
    for (const [ptr, size, software] of [[p, a, false], [q, b, true]]) if (ptr) {
      const want = expected(size, software), actual = read(ptr, size);
      if (!actual.equals(want)) console.log(JSON.stringify({ label, ptr, size, software,
        expected: want.toString('hex'), actual: actual.toString('hex'),
        neighborBefore: neighbors.map(hash), neighborAfter: pairs.map(([wa]) => hash(mem.subarray(wa + 4096, wa + 8192))) }));
      assert.deepEqual(actual, want, label + ' complete caps');
      assert.deepEqual(Buffer.concat([read(ptr - 8, 8), read(ptr + size, 8)]), Buffer.alloc(16, 0xa5), label + ' guards');
    }
    pairs.forEach(([wa], i) => assert.deepEqual(Buffer.from(mem.subarray(wa + 4096, wa + 8192)), neighbors[i], label + ' physical neighbor'));
    assert.equal(e.guest_span_cursor_bytes(), cursor, 'scratch balanced');
    assert.equal(e.get_yield_reason(), yieldBefore, 'no translation fault/yield'); validCases++;
  }
  const watched = Object.entries(REGIONS).filter(([n]) => /^DX_|^COM_|^HEAP_SHARED$|^HEAP_ARENAS$|^GUEST_SPAN_SCRATCH$/.test(n));
  const state = () => ({ regions: watched.map(([n, r]) => [n, hash(mem.subarray(r.base, r.base + r.size))]),
    sentinel: hash(mem.subarray(0, 512)), sparse: pairs.map(([a, b]) => [hash(mem.subarray(a, a + 8192)), hash(mem.subarray(b, b + 4096))]),
    driver: read(query - 8, 396), hel: read(hel - 8, 396),
    cursor: e.guest_span_cursor_bytes(), yield: e.get_yield_reason() });
  function reject(view, p, q, label, receiver = view.obj, hr = 0x80070057) {
    const before = state();
    assert.equal(com(view.obj, 11, [p, q], receiver), hr, label + ' HRESULT');
    assert.deepEqual(state(), before, label + ' preserves outputs/DX/COM/heap/scratch/sentinel'); rejectedCases++;
  }
  const probe = process.argv.find(s => s.startsWith('--probe='))?.slice(8);
  if (probe) {
    if (probe === 'split') valid(views[0], 0x30000fff, 316, hel, 380, 'baseline split');
    else if (probe === 'unmapped') { prepare(query, 316); reject(views[0], query, 0x32000000, 'unmapped second'); }
    else if (probe === 'receiver') { prepare(query, 316); reject(views[0], query, 0, 'NULL receiver', 0, 0x88760082); }
    else if (probe === 'short-field') valid(views[0], query, 57, 0, 0, 'short field');
    else throw Error('unknown probe');
    return;
  }
  for (const view of views) {
    // Keep every formerly accepted size, including nonstandard odd sizes.
    for (let size = 16; size <= 380; size++) {
      valid(view, query, size, 0, 0, `DD${view.version}/${size}/driver`);
      valid(view, 0, 0, hel, size, `DD${view.version}/${size}/HEL`);
      valid(view, query, size, hel, 396 - size, `DD${view.version}/${size}/independent`);
    }
    for (const size of [16, 172, 316, 364, 380]) for (let n = 1; n < size; n++) {
      valid(view, 0x30001000 - n, size, 0, 0, `DD${view.version}/${size}/driver split${n}`);
      valid(view, 0, 0, 0x33001000 - n, size, `DD${view.version}/${size}/HEL split${n}`);
      valid(view, 0x30001000 - n, size, 0x33001000 - n, size, `DD${view.version}/${size}/both split${n}`);
    }
    for (let n = 0; n < 20; n++) valid(view, 0x30000fff, 316, 0x33000ffe, 380, 'repeat independent gathers');
    prepare(query, 316); prepare(hel, 380); reject(view, 0, 0, 'both NULL');
    const bad = [0x32000000, ...Array.from({ length: 379 }, (_, i) => 0x30002000 - i - 1),
      ...Array.from({ length: 379 }, (_, i) => 0x100000000 - i - 1)];
    for (const p of bad) {
      // Only write bytes known mapped, even for an incomplete dwSize.
      for (let i = 0; i < 384; i++) e.guest_write8(0x30001e80 + i, 0xa5);
      if (p >= 0x30001e80 && p <= 0x30001ffc) w(p, 380);
      prepare(query, 316); prepare(hel, 380);
      reject(view, p, hel, 'bad driver span'); reject(view, query, p, 'bad HEL span');
      reject(view, p, 0, 'bad driver alone'); reject(view, 0, p, 'bad HEL alone');
      reject(view, p, p, 'both bad spans');
    }
    for (const size of [0, 1, 4, 12, 15, 381, 512, 0xa5a5a5a5, 0xffffffff]) {
      for (const p of [query, 0x30000fff]) {
        prepare(p, 380); w(p, size); prepare(hel, 316);
        reject(view, p, hel, 'bad driver size'); reject(view, 0, p, 'bad HEL size');
        reject(view, hel, p, 'bad second size preserves first'); reject(view, p, p, 'both bad size');
        reject(view, p, 0x32000000, 'bad size + unmapped'); reject(view, 0x32000000, p, 'unmapped + bad size');
      }
    }
  }
  // Actual public HEAP_SHARED allocations: preserve the entire original
  // linear/split-page/rejection matrix above and add authority-backed outputs.
  const kernel = call(r(iat('LoadLibraryA')), [str('kernel32.dll')]); assert(kernel);
  const api = (name, args) => {
    const entry = call(r(iat('GetProcAddress')), [kernel, str(name)]); assert(entry);
    return call(entry, args);
  };
  const heap = api('HeapCreate', [0x04000000, 4096, 0]); assert(heap);
  const shared = [api('HeapAlloc', [heap, 8, 416]), api('HeapAlloc', [heap, 8, 416])];
  shared.forEach(p => assert(p >= 0x80000000 && p < 0x81000000));
  for (const view of views) for (let size = 16; size <= 380; size++) {
    valid(view, shared[0] + 9, size, shared[1] + 11, 396 - size, 'shared independent sizes');
    valid(view, shared[0] + 9, size, hel, 380, 'shared driver / linear HEL');
    valid(view, query, 380, shared[1] + 11, size, 'linear driver / shared HEL');
  }
  for (const view of views) for (const size of [0, 15, 381, 512, 0xffffffff]) {
    prepare(shared[0] + 9, 380); w(shared[0] + 9, size); prepare(hel, 316);
    const before = read(shared[0], 416);
    reject(view, shared[0] + 9, hel, 'shared invalid driver size');
    reject(view, hel, shared[0] + 9, 'shared invalid HEL size');
    assert.deepEqual(read(shared[0], 416), before, 'invalid shared output unchanged');
  }
  for (const view of views) {
    prepare(shared[0] + 9, 380); const before = read(shared[0], 416);
    reject(view, shared[0] + 9, 0x32000000, 'bad HEL preserves shared driver');
    assert.deepEqual(read(shared[0], 416), before, 'shared first output remains unchanged');
    reject(view, 0x800ffff0, 0x32000000, 'invalid receiver before shared authority', 0, 0x88760082);
  }
  for (const p of shared) {
    assert.equal(api('HeapValidate', [heap, 0, p]), 1);
    assert.equal(api('HeapFree', [heap, 0, p]), 1);
  }
  assert.equal(api('HeapDestroy', [heap]), 1);
  assert.equal(call(r(iat('FreeLibrary')), [kernel]), 1);
  assert.equal(call(factory, [0, out, 0]), 0); const stale = r(out); assert.equal(com(stale, 2), 0);
  const fake = alloc(8); w(fake, r(dd)); w(fake + 4, r(dd + 4));
  const desc = alloc(108); for (let i = 0; i < 108; i += 4) w(desc + i, 0);
  for (const [o, v] of [[0, 108], [4, 7], [8, 8], [12, 8], [104, 0x840]]) w(desc + o, v);
  assert.equal(com(dd, 6, [desc, out, 0]), 0); const surface = r(out);
  for (const view of views) for (const receiver of [0, stale, fake, dd + 1, surface, 0x32000000, 0xffffffff]) {
    prepare(query, 316); prepare(hel, 380);
    for (const [p, q] of [[query, hel], [0, hel], [query, 0], [0, 0], [0x32000000, 0x32000000]])
      reject(view, p, q, 'invalid receiver before output reads', receiver, 0x88760082);
  }
  for (const view of views) valid(view, 0x30000fff, 316, 0x33000ffe, 380, 'valid after rejects');
  assert.equal(com(surface, 2), 0); views.slice(1).forEach(v => com(v.obj, 2)); assert.equal(com(dd, 2), 0);
  console.log(JSON.stringify({ pass: true, calls, validCases, rejectedCases }));
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
