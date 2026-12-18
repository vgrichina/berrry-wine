'use strict';
// Public, authored PE: a statically imported symbol identifies the same entry
// as GetProcAddress and the module's export address table. No guest assets.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHostImports } = require('../lib/host-imports');
const { makeFixture, API, iat } = require('../tools/kernel32-native-fixture');
const manifest = require('../src/kernel32-exports.json');
(async () => {
  const module = await WebAssembly.compile(fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm'));
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const ctx = { getMemory: () => memory.buffer, onExit() {} };
  const imports = createHostImports(ctx); imports.host.memory = memory;
  const e = new WebAssembly.Instance(module, imports).exports; ctx.exports = e;
  const bytes = new Uint8Array(memory.buffer), dv = new DataView(memory.buffer);
  const wa = p => e.guest_to_wasm(p) >>> 0;
  const read = p => dv.getUint32(wa(p), true);
  for (const ordinal of [false, true]) for (const stripped of [false, true]) {
    const fixture = makeFixture(), raw = rva => rva - 0x1000 + 0x200;
    if (stripped) fixture.writeUInt32LE(0, raw(0x1800));
    // Ordinal 99 is an existing, unnamed Win98 import supported by the host.
    if (ordinal) fixture.writeUInt32LE(0x80000063, raw(iat('GetModuleFileNameA') - 0x400000));
    bytes.set(fixture, e.get_staging()); assert(e.load_pe(fixture.length) >= 0);
    const scratch = e.guest_alloc(256) >>> 0, stack = e.guest_alloc(512) >>> 0;
    const put = text => { bytes.set(Buffer.from(text + '\0'), wa(scratch)); return scratch; };
    const call = (name, args) => {
      e.set_esp(stack + 496); e.call_func(read(iat(name)), ...args, ...Array(4 - args.length).fill(0));
      const before = e.get_esp() >>> 0;
      for (let n = 0; n < 1000 && e.get_eip(); n++) e.run(100);
      assert.equal(e.get_eip(), 0, name + ' bounded dispatch');
      assert.equal(e.get_yield_reason(), 0, name + ' no parked loader');
      assert.equal(e.get_esp() >>> 0, before + 4 * (args.length + 1), name + ' stdcall cleanup');
      return e.get_eax() >>> 0;
    };
    const h = call('GetModuleHandleA', [put('kernel32.dll')]); assert(h);
    const exp = h + read(h + read(h + 60) + 120), eat = h + read(exp + 28);
    for (const name of API) {
      const unnamed = ordinal && name === 'GetModuleFileNameA';
      const entry = manifest.exports.find(item => unnamed ? item.ordinal === 99 : item.name === name);
      const dynamic = call('GetProcAddress', [h, unnamed ? 99 : put(name)]);
      assert.equal(dynamic, h + read(eat + (entry.ordinal - 1) * 4), name + ' dynamic = EAT');
      assert.equal(read(iat(name)), dynamic, name + ' static IAT = dynamic export');
      assert.equal(call('GetProcAddress', [h, entry.ordinal]), dynamic, name + ' ordinal identity');
    }
    call('SetLastError', [0x12345678]); assert.equal(call('GetLastError', []), 0x12345678);
    assert.equal(call('GetProcAddress', [h, put('MissingExport')]), 0, 'missing stays failure');
    console.log('PASS KERNEL32 IAT/EAT/GetProcAddress + executable stdcall', { ordinal, stripped });
  }
  // Imports alone fit the remaining zone, but the native image's dispatch
  // records must also fit. Reject before allocating or overwriting the IAT.
  const capacity = require('../lib/region-map.generated').REGIONS.THUNK_BASE.size >>> 3;
  const before = e.get_num_thunks() >>> 0, count = capacity - before - 64;
  assert(count > manifest.exports.length);
  const sectionSize = Math.ceil((0x2000 + (count + 1) * 4) / 4096) * 4096;
  const large = Buffer.alloc(sectionSize + 512); makeFixture().copy(large);
  const opt = 0x80 + 24, section = opt + 224, raw = rva => rva - 4096 + 512;
  large.writeUInt32LE(sectionSize + 4096, opt + 56);
  large.writeUInt32LE(sectionSize, section + 8); large.writeUInt32LE(sectionSize, section + 16);
  large.writeUInt32LE(0x3000, raw(0x1800)); large.writeUInt32LE(0x3000, raw(0x1810));
  for (let n = 0; n < count; n++) large.writeUInt32LE(0x1a00, raw(0x3000 + n * 4));
  bytes.set(large, e.get_staging()); assert.equal(e.load_pe(large.length) | 0, -5);
  assert.equal(e.get_num_thunks() >>> 0, before, 'failed preflight reserves no records');
  assert.equal(read(0x403000), 0x1a00, 'failed preflight leaves lookup slot intact');
  // The same bounded import count still fits for a module without this image.
  large.fill(0, raw(0x1880), raw(0x1890)); large.write('user32.dll\0', raw(0x1880));
  large.fill(0, raw(0x1a02), raw(0x1a22)); large.write('MessageBoxA\0', raw(0x1a02));
  bytes.set(large, e.get_staging()); assert(e.load_pe(large.length) >= 0);
  console.log('PASS native-image thunk budget and unchanged non-KERNEL32 capacity');
})().catch(err => { console.error(err); process.exitCode = 1; });
