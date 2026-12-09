#!/usr/bin/env node
'use strict';

// Exercise public factories and COM slots, with initialized DDSURFACEDESC
// (108 bytes) and DDSURFACEDESC2 (124 bytes). No synthetic surface records.
// DDSCAPS_FLIP assigns FRONTBUFFER to the root and BACKBUFFER to its neighbor:
// https://learn.microsoft.com/en-us/windows/win32/api/ddraw/ns-ddraw-ddscaps
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

(async () => {
  const moduleBytes = process.env.DDRAW_TEST_MODULE && fs.readFileSync(process.env.DDRAW_TEST_MODULE);
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none', width: 8, height: 8,
    extraHostOverrides: { get_screen_size: () => 640 | 480 << 16, move_window: () => {} },
    ...(moduleBytes ? { prebuiltModule: new WebAssembly.Module(moduleBytes) } : {}) });
  if (moduleBytes) console.log('module sha256', crypto.createHash('sha256').update(moduleBytes).digest('hex'));
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.init_dx_com_thunks(); e.set_api_log(0);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const str = s => { const p = alloc(s.length + 1);
    Buffer.from(s + '\0').forEach((v, i) => e.guest_write8(p + i, v)); return p; };
  const guid = words => { const p = alloc(16); words.forEach((v, i) => w(p + i * 4, v)); return p; };
  const stackBase = alloc(512), stack = stackBase + 128;
  const calleeSaved = ['get_ebx', 'get_ebp', 'get_esi', 'get_edi'];
  let code = alloc(262144), calls = 0, cases = 0;
  function call(entry, args) {
    [0x13579bdf, 0x2468ace0, 0x3579bdf1, 0x468ace02].forEach((v, i) =>
      e[calleeSaved[i].replace('get_', 'set_')](v));
    for (let off = 0; off < 512; off += 4) w(stackBase + off, 0x5ac1d00d);
    w(stack, 0); args.forEach((v, i) => w(stack + 4 + i * 4, v));
    const frame = bytes(stackBase, 512), regs = calleeSaved.map(k => e[k]());
    e.set_esp(stack); e.clear_yield(); e.set_eip(entry);
    for (let i = 0; i < 16 && e.get_eip(); i++) e.run(32);
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4 + args.length * 4, 'stdcall ESP');
    assert.deepEqual(calleeSaved.map(k => e[k]()), regs, 'callee-saved registers');
    assert.deepEqual(bytes(stackBase, 512), frame, 'complete stack frame/guards');
    calls++; return e.get_eax() >>> 0;
  }
  function com(obj, slot, args = []) {
    const b = Buffer.from([0xb8, 0, 0, 0, 0, 0x8b, 0x10, 0xff, 0xa2, 0, 0, 0, 0]);
    b.writeUInt32LE(obj >>> 0, 1); b.writeUInt32LE(slot * 4, 9);
    const pc = code; code += 32;
    b.forEach((v, i) => e.guest_write8(pc + i, v));
    return call(pc, [obj, ...args]);
  }
  const ok = hr => assert.equal(hr, 0);
  function guarded(size) {
    const base = alloc(size + 16), p = base + 8;
    for (let i = 0; i < size + 16; i++) e.guest_write8(base + i, 0xa5);
    w(p, size);
    return { p, check() {
      assert.deepEqual(bytes(base, 8), Buffer.alloc(8, 0xa5), 'leading descriptor guard');
      assert.deepEqual(bytes(p + size, 8), Buffer.alloc(8, 0xa5), 'trailing descriptor guard');
    } };
  }
  const out = alloc(4), caps = alloc(16), rect = alloc(16);
  const dll = call(r(iat('LoadLibraryA')), [str('ddraw.dll')]); assert(dll);
  const factory = call(r(iat('GetProcAddress')), [dll, str('DirectDrawCreate')]); assert(factory);
  ok(call(factory, [0, out, 0])); const dd = r(out); assert(dd);
  const surfaceIids = [
    [1, [0x6c14db81, 0x11cea733, 0x200021a5, 0x60e50baf]],
    [2, [0x57805885, 0x11cf6eec, 0x23a84194, 0x270ec103]],
    [3, [0xda044e00, 0x11d069b2, 0xaa00d5a1, 0xbbdfb800]],
    [4, [0x0b2b8630, 0x11d0ad35, 0x6000a68e, 0x5bea9797]],
    [7, [0x06675a80, 0x11d23b9b, 0x60002fb9, 0x5bea9797]],
  ].map(([v, words]) => [v, guid(words)]);
  const ddIids = [
    [1, [0x6c14db80, 0x11cea733, 0x200021a5, 0x60e50baf]],
    [4, [0x9c59509a, 0x11d139bd, 0xc0004a8c, 0xc530d94f]],
    [7, [0x15e65ec0, 0x11d23b9c, 0x60002fb9, 0x5bea9797]],
  ].map(([v, words]) => [v, guid(words)]);
  const failures = [];
  for (const [ddVersion, iid] of ddIids) {
    ok(com(dd, 0, [iid, out])); const creator = r(out);
    for (const backCount of [0, 1, 2]) {
      const size = ddVersion < 4 ? 108 : 124, create = guarded(size);
      for (let i = 0; i < size; i += 4) w(create.p + i, 0);
      w(create.p, size); w(create.p + 4, backCount ? 0x21 : 1);
      w(create.p + 20, backCount); w(create.p + 104, backCount ? 0x218 : 0x200);
      const input = bytes(create.p, size);
      ok(com(creator, 6, [create.p, out, 0])); create.check();
      assert.deepEqual(bytes(create.p, size), input, 'CreateSurface preserves input');
      const primary = r(out); assert(primary);
      const chain = [primary];
      for (let i = 0; i < backCount; i++) {
        for (let k = 0; k < 16; k += 4) w(caps + k, 0);
        w(caps, i ? 0x10 : 4);
        ok(com(chain[i], 12, [caps, out])); chain.push(r(out));
      }
      const storage = [];
      for (const [member, surface] of chain.entries()) {
        for (const [version, surfaceIid] of surfaceIids) {
          ok(com(surface, 0, [surfaceIid, out])); const obj = r(out);
          const descSize = version < 4 ? 108 : 124;
          const query = guarded(descSize);
          ok(com(obj, 22, [query.p])); query.check();
          const expectedCaps = 0x10004000 | (member === 0 ? (backCount ? 0x238 : 0x200)
            : (member === 1 ? 0x1c : 0x18));
          assert.equal(r(query.p + 104), expectedCaps, 'public descriptor has the correct front/back role');
          const capQuery = guarded(version < 4 ? 4 : 16);
          ok(com(obj, 14, [capQuery.p])); capQuery.check();
          assert.equal(r(capQuery.p), expectedCaps, 'GetCaps agrees with GetSurfaceDesc');
          assert.equal(r(query.p + 20), member === 0 ? backCount : 0, 'created chain count');
          let base;
          for (const subrect of [false, true]) {
            [3, 2, 7, 5].forEach((v, i) => w(rect + i * 4, v));
            const lock = guarded(descSize);
            ok(com(obj, 25, [subrect ? rect : 0, lock.p, 1, 0])); lock.check();
            const pointer = r(lock.p + 36); assert(pointer);
            if (!subrect) base = pointer;
            else assert.equal(pointer, base + 2 * r(query.p + 16) + 3 * r(query.p + 84) / 8,
              'subrectangle pointer retains full-surface pitch');
            // Pointer is the sole expected difference for an uncompressed full Lock.
            const actual = bytes(lock.p, descSize), expected = bytes(query.p, descSize);
            actual.writeUInt32LE(0, 36);
            if (!actual.equals(expected)) failures.push({ ddVersion, backCount, member, version, subrect,
              getFlags: r(query.p + 4), lockFlags: r(lock.p + 4),
              getBackCount: r(query.p + 20), lockBackCount: r(lock.p + 20) });
            ok(com(obj, 32, [version < 4 ? pointer : subrect ? rect : 0]));
            cases++;
          }
          if (version === 1) storage.push(base);
          // Bad/zero dwSize must remain rejected without modifying output.
          for (const badSize of [0, descSize === 108 ? 124 : 108]) {
            const bad = guarded(descSize); w(bad.p, badSize); const before = bytes(bad.p, descSize);
            assert.equal(com(obj, 22, [bad.p]), 0x80070057);
            assert.equal(com(obj, 25, [0, bad.p, 1, 0]), 0x80070057);
            bad.check(); assert.deepEqual(bytes(bad.p, descSize), before, 'invalid size untouched');
          }
          com(obj, 2);
        }
      }
      assert.equal(new Set(storage).size, chain.length, 'chain members have distinct storage');
      chain.slice().reverse().forEach(obj => com(obj, 2));
    }
    com(creator, 2);
  }
  com(dd, 2);
  console.log(JSON.stringify({ calls, cases, failures }, null, 2));
  assert.equal(failures.length, 0, 'Lock and GetSurfaceDesc must describe the same created chain');
  console.log('PASS public COM primary/backbuffer descriptor consistency across DirectDraw1/4/7 and Surface1/2/3/4/7');
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
