'use strict';
// Authored PE32 calls the public imports; no game binary or retained run needed.
// Win98 free operations are exactly DECOMMIT or RELEASE. Unsupported flags
// must fail before either operation changes allocation metadata or contents.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { isDeepStrictEqual } = require('node:util');
const { MiniPe } = require('./helpers/mini-pe');
const { createHostImports } = require('../lib/host-imports');
const { BASE, SIZE } = require('../lib/region-map.generated');
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];

async function main() {
  const module = await WebAssembly.compile(fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm'));
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const ctx = { getMemory: () => memory.buffer, onExit() {} };
  const imports = createHostImports(ctx); imports.host.memory = memory;
  const e = new WebAssembly.Instance(module, imports).exports; ctx.exports = e;
  const pe = new MiniPe({ imports: { 'KERNEL32.dll':
    ['VirtualAlloc', 'VirtualFree', 'VirtualQuery', 'SetLastError', 'GetLastError'] } });
  pe.label('entry'); pe.ret();
  const image = pe.build('entry'), mem = new Uint8Array(memory.buffer);
  mem.set(image, e.get_staging()); assert(e.load_pe(image.length) >= 0);
  const pc = e.guest_alloc(256) >>> 0, stack = e.guest_alloc(512) >>> 0;
  const info = e.guest_alloc(64) >>> 0;
  assert(pc && stack && info);
  let checks = 0, scenarios = 0;
  const failures = [];
  function eq(actual, expected, label) {
    checks++;
    if (!isDeepStrictEqual(actual, expected)) {
      failures.push(label);
      if (failures.length <= 8) console.error('FAIL', label,
        Buffer.isBuffer(actual) ? 'bytes changed' : { actual, expected });
    }
  }
  function api(name, args = []) {
    const code = [];
    for (const arg of [...args].reverse()) code.push(0x68, ...word(arg));
    code.push(0xff, 0x15, ...word(pe.iat.get(name)), 0xc3);
    for (let i = 0; i < code.length; i++) e.guest_write8(pc + i, code[i]);
    e.invalidate_code_range(pc, 256);
    const frame = Buffer.alloc(512, 0x6d); frame.writeUInt32LE(0, 256);
    for (let i = 0; i < 512; i++) e.guest_write8(stack + i, frame[i]);
    e.set_esp(stack + 256); e.set_eip(pc); e.clear_yield();
    const saved = { ebx: 0x12345678, ebp: 0x23456789, esi: 0x3456789a, edi: 0x456789ab };
    for (const [r, v] of Object.entries(saved)) e['set_' + r](v);
    let n = 0;
    while (e.get_eip() && n++ < 32) e.run(128);
    assert.equal(e.get_eip(), 0, 'bounded public API return');
    assert.equal(e.get_yield_reason(), 0);
    eq(e.get_esp() >>> 0, stack + 260, name + ' stdcall cleanup');
    for (const [r, v] of Object.entries(saved)) eq(e['get_' + r]() >>> 0, v, name + ' nonvolatile ' + r);
    for (const offset of [0, 64, 128, 384, 508])
      eq(e.guest_read32(stack + offset) >>> 0, 0x6d6d6d6d, name + ' stack guard');
    return e.get_eax() >>> 0;
  }
  const regions = ['VIRTUAL_MAP_STATE', 'VIRTUAL_MAP_TABLE', 'VIRTUAL_RESERVE_TABLE',
    'VIRTUAL_HOLE_TABLE', 'GUEST_PAGE_TABLE', 'MAPPED_VIEW_TABLE', 'WIN16_PROCESS_ARENA'];
  const metadata = () => regions.map(k => Buffer.from(mem.subarray(BASE[k], BASE[k] + SIZE[k])));
  const bytes = (a, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(a + i)));
  const query = a => {
    assert.equal(api('VirtualQuery', [a, info, 28]), 28);
    return bytes(info, 28);
  };
  const flags = [0, 2, 1, 0x1000, 0x2000, 0x10000, 0x40000000, 0xffffffff,
    0xc000, 0x4001, 0x4002, 0x8001, 0x8002, 0xc002];
  for (const type of flags) for (const size of [0, 0x2000]) {
    const a = api('VirtualAlloc', [0, 0x10000, 0x3000, 4]); assert(a);
    const physical = e.guest_to_wasm(a) >>> 0;
    mem.fill(0xa7, physical, physical + 0x10000);
    const state = metadata(), content = Buffer.from(mem.subarray(physical, physical + 0x10000));
    const beforeQuery = query(a);
    api('SetLastError', [0x1234]);
    eq(api('VirtualFree', [a, size, type]), 0, `flags ${type.toString(16)} size ${size}: BOOL`);
    eq(api('GetLastError'), 87, 'invalid operation: ERROR_INVALID_PARAMETER');
    eq(e.guest_to_wasm(a) >>> 0, physical, 'rejection preserves translation');
    const after = metadata();
    regions.forEach((k, i) => eq(after[i], state[i], 'rejection preserves ' + k));
    eq(Buffer.from(mem.subarray(physical, physical + 0x10000)), content, 'rejection preserves all backing bytes');
    eq(query(a), beforeQuery, 'rejection preserves VirtualQuery');
    // In a red baseline mixed flags can already have released this record.
    if ((e.guest_to_wasm(a) >>> 0) === physical) api('VirtualFree', [a, 0, 0x8000]);
    scenarios++;
  }
  // Valid operation controls exercise the same IAT and ABI as rejected calls.
  const a = api('VirtualAlloc', [0, 0x10000, 0x3000, 4]); assert(a);
  const b = api('VirtualAlloc', [0, 0x10000, 0x3000, 4]); assert(b);
  const physical = e.guest_to_wasm(a) >>> 0;
  mem.fill(0x93, physical, physical + 0x10000); e.guest_write32(b, 0x1234abcd);
  api('SetLastError', [0x1357]);
  eq(api('VirtualFree', [a, 0x2000, 0x4000]), 1, 'valid decommit succeeds');
  eq(api('GetLastError'), 0x1357, 'successful decommit preserves last error');
  eq(e.guest_to_wasm(a) >>> 0, 0xf0, 'decommit unmaps');
  eq(api('VirtualAlloc', [a, 0x2000, 0x1000, 4]), a, 'recommit returns same guest address');
  eq(bytes(a, 0x2000), Buffer.alloc(0x2000), 'recommit is zero filled');
  eq(bytes(a + 0x2000, 0xe000), Buffer.alloc(0xe000, 0x93), 'neighbor pages preserved');
  eq(e.guest_read32(b) >>> 0, 0x1234abcd, 'other allocation preserved');
  api('SetLastError', [0x2468]);
  eq(api('VirtualFree', [a, 0, 0x8000]), 1, 'valid release succeeds');
  eq(api('GetLastError'), 0x2468, 'successful release preserves last error');
  eq(e.guest_to_wasm(a) >>> 0, 0xf0, 'release unmaps entire allocation');
  const released = query(a);
  eq(released.readUInt32LE(16), 0x10000, 'released address is MEM_FREE');
  eq(e.guest_read32(b) >>> 0, 0x1234abcd, 'release preserves other allocation');
  eq(api('VirtualFree', [b, 0, 0x8000]), 1, 'control release');
  console.log(JSON.stringify({ scenarios, checks, failures: failures.length, firstFailures: failures.slice(0, 16) }));
  assert.equal(failures.length, 0, 'public VirtualFree operation validation');
  console.log('PASS VirtualFree unsupported operations reject without mutation; valid decommit/recommit/release and ABI');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
