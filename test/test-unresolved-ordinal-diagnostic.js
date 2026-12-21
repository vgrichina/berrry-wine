#!/usr/bin/env node
'use strict';

// Real import loading and dispatch, using authored PE images only. The original
// fixture entry point never runs; authored callers execute the loaded IAT.
// Load several imports before invoking them so a shared "last DLL" buffer
// cannot accidentally pass the diagnostic assertions.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHostImports } = require('../lib/host-imports');
const { makeFixture } = require('../tools/kernel32-native-fixture');

const moduleObject = new WebAssembly.Module(fs.readFileSync(
  process.env.ORDINAL_TEST_WASM || path.join(__dirname, '../build/wine-assembly.wasm')));
const cases = [
  ['SHLWAPI.dll', 83], ['OLEAUT32.dll', 83],
  ['another-long-module.dll', 65535], ['KERNEL32.dll', 98],
  ['KERNEL32.dll', 99], ['KERNEL32.dll', 'GetCurrentProcess'],
  ['KERNEL32.dll', 'UnsupportedSyntheticName'],
];
const raw = r => r - 0x1000 + 0x200;
function image(dll, imports) {
  const b = makeFixture(), optional = 0x80 + 24;
  b.writeUInt32LE(0, optional + 16); // no fixture entry point
  b.writeUInt32LE(0, optional + 96); // no exports
  b.writeUInt32LE(0, optional + 100);
  if (dll) {
    b.writeUInt16LE(0x210e, 0x80 + 22);
    b.writeUInt32LE(0x600000, optional + 28);
  }
  b.fill(0, raw(0x1800), raw(0x2000));
  imports.forEach(([name, entry], i) => {
    const desc = raw(0x1800 + i * 20), names = 0x1a00 + i * 96;
    b.writeUInt32LE(0x1900 + i * 8, desc);
    b.writeUInt32LE(names, desc + 12);
    b.writeUInt32LE(0x1900 + i * 8, desc + 16);
    b.write(name + '\0', raw(names));
    if (typeof entry === 'number') {
      b.writeUInt32LE((0x80000000 | entry) >>> 0, raw(0x1900 + i * 8));
    } else {
      b.writeUInt32LE(names + 40, raw(0x1900 + i * 8));
      b.write(entry + '\0', raw(names + 42));
    }
    // push eax (ordinal99's refresh argument); call [IAT]; record return; ret.
    // The marker must remain untouched when an unresolved import traps.
    const code = [];
    if (i === 4) code.push(0x50);
    const dword = n => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, n >>> 24];
    const base = dll ? 0x600000 : 0x400000;
    code.push(0xff, 0x15, ...dword(base + 0x1900 + i * 8),
      0xc7, 0x05, ...dword(base + 0x1700), ...dword(0x13572468), 0xc3);
    b.set(code, raw(0x1200 + i * 32));
  });
  b.writeUInt32LE((imports.length + 1) * 20, optional + 108);
  return b;
}

for (const dll of [false, true]) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const ctx = { getMemory: () => memory.buffer, renderer: null, resourceJson: {},
    apiTable: require('../src/api_table.json') };
  const imports = createHostImports(ctx);
  imports.host.memory = memory;
  // These thread/RPC facilities are unused by the synthetic single-thread calls.
  for (const name of ['create_thread', 'exit_thread', 'terminate_thread', 'create_event',
    'set_event', 'reset_event', 'wait_single', 'wait_multiple', 'com_create_instance'])
    imports.host[name] = () => 0;
  const read = p => {
    const bytes = new Uint8Array(memory.buffer); let end = p;
    while (bytes[end]) end++;
    return Buffer.from(bytes.subarray(p, end)).toString('ascii');
  };
  let crash = null;
  const logs = [];
  imports.host.crash_unimplemented = p => { crash = read(p); };
  imports.host.log = (p, n) => { logs.push(Buffer.from(new Uint8Array(memory.buffer, p, n)).toString('ascii')); };
  const e = new WebAssembly.Instance(moduleObject, imports).exports;
  ctx.exports = e;
  const stage = b => new Uint8Array(memory.buffer).set(b, e.get_staging());
  const exe = image(false, dll ? [] : cases);
  stage(exe); assert(checkLoadPeEntry(e.load_pe(exe.length)));
  if (dll) { const b = image(true, cases); stage(b); e.load_dll(b.length, 0x600000); }
  const base = dll ? 0x600000 : 0x400000;
  const thunks = cases.map((_, i) => e.guest_read32(base + 0x1900 + i * 8) >>> 0);
  assert.equal(new Set(thunks).size, cases.length, 'distinct imports do not alias');
  // A diagnostic must own its name rather than depend on the image's string.
  cases.forEach(([name], i) => {
    for (let j = 0; j <= name.length; j++) e.guest_write8(base + 0x1a00 + i * 96 + j, 88);
  });
  const sp = 0x074ff000, marker = base + 0x1700;
  const start = (i, argument = 0) => {
    e.set_esp(sp); e.guest_write32(sp, 0);
    e.guest_write32(sp - 12, 0x2468ace0); e.guest_write32(sp + 4, 0x76543210);
    e.guest_write32(marker, 0); e.set_eax(argument); e.set_eip(base + 0x1200 + i * 32);
    crash = null;
  };
  const run = () => {
    for (let n = 0; n < 20 && e.get_eip(); n++) e.run(100);
    assert.equal(e.get_eip(), 0, 'authored caller returns within bound');
    assert.equal(e.get_yield_reason(), 0, 'call does not park');
  };
  const failFast = (i, expected) => {
    start(i);
    const before = logs.length;
    assert.throws(run, WebAssembly.RuntimeError, 'real fail-fast trap');
    assert.equal(crash, expected, 'host receives this import identity');
    assert(logs.slice(before).includes(expected), 'this call logs its own diagnostic');
    assert.equal(e.guest_read32(marker), 0, 'unresolved call never returns to guest');
  };
  const records = new Set();
  for (let i = 0; i < 4; i++) {
    const [name, ordinal] = cases[i], thunk = thunks[i];
    assert.equal(e.guest_read32(thunk) >>> 0, 0x4f524400);
    const record = e.guest_read32(thunk + 4) >>> 0;
    assert(!records.has(record), 'distinct ordinals own distinct diagnostic records');
    records.add(record);
    assert.equal(e.guest_read32(record), ordinal, 'record retains numeric ordinal');
    const expected = `${name}.#${String(ordinal).padStart(5, '0')}`;
    assert.equal(read(e.guest_to_wasm(record + 4) >>> 0), expected);
    failFast(i, expected);
  }
  // load_pe binds KERNEL32 imports to executable EAT JMP stubs targeting
  // ordinary dispatch records (kernel32_emit_export/kernel32_import_entry).
  // In the DLL case this EXE has no imports, so KERNEL32 has not been loaded:
  // resolve_dll_imports uses its system fallback and returns dispatch records
  // directly. Assert each route's design, never accept either form blindly.
  for (const [i, name, id] of [[4, 'KERNEL32_Ordinal99', 2600],
    [5, 'GetCurrentProcess', ctx.apiTable.find(a => a.name === 'GetCurrentProcess').id]]) {
    let target = thunks[i];
    if (dll) {
      assert.equal(e.guest_read32(thunks[i]) >>> 0,
        i === 4 ? 0x80000063 : base - e.get_image_base() + 0x1a00 + i * 96 + 40,
        'DLL fallback retains ordinal tag or image-relative named import');
    } else {
      assert.equal(e.guest_read8(thunks[i]), 0xe9, 'native KERNEL32 executable JMP entry');
      target = (thunks[i] + 5 + e.guest_read32(thunks[i] + 1)) >>> 0;
    }
    assert(target >= (e.get_thunk_base() >>> 0) && target + 8 <= (e.get_thunk_end() >>> 0));
    assert.equal((target - (e.get_thunk_base() >>> 0)) % 8, 0, 'dispatch record alignment');
    assert.equal(e.guest_read32(target + 4), id, 'resolved dispatch API binding');
    if (!dll || i === 5) {
      const nameAddress = (e.get_image_base() + e.guest_read32(target) + 2) >>> 0;
      assert.equal(read(e.guest_to_wasm(nameAddress) >>> 0), name, 'binding name');
    }
  }
  const output = e.guest_alloc(192) >>> 0;
  for (let j = 0; j < 192; j++) e.guest_write8(output + j, 0xa5);
  // Ordinal99 classifies standard time; its refresh argument is NOT a
  // TIME_ZONE_INFORMATION output pointer. Catch misbinding to that public API.
  for (const argument of [0, 1, output, 0xffffffff]) {
    start(4, argument); run(); assert.equal(crash, null);
    assert.equal(e.get_eax(), 1, 'resolved ordinal99 handler returns standard time');
    assert.equal(e.get_esp() >>> 0, sp + 4, 'ordinal99 ret 4 plus caller ret');
    assert.equal(e.guest_read32(sp - 4) >>> 0, argument, 'refresh argument retained');
    assert.equal(e.guest_read32(sp - 12) >>> 0, 0x2468ace0, 'lower stack guard');
    assert.equal(e.guest_read32(sp + 4) >>> 0, 0x76543210, 'upper stack guard');
    assert.equal(e.guest_read32(marker), 0x13572468, 'resolved call returns to guest');
    for (let j = 0; j < 192; j++) assert.equal(e.guest_read8(output + j), 0xa5, 'no output write');
  }
  start(5); run();
  assert.equal(e.get_eax() >>> 0, 0xffffffff, 'named GetCurrentProcess result unchanged');
  assert.equal(e.get_esp() >>> 0, sp + 4, 'existing named handler executes');
  assert.equal(e.guest_read32(marker), 0x13572468, 'named call returns to guest');
  assert.equal(crash, null);
  failFast(6, 'UnsupportedSyntheticName');
  console.log(`PASS ${dll ? 'DLL' : 'EXE'}: distinct unresolved DLLs/ordinals, copied names, traps, resolved ordinal and named dispatch`);
}
