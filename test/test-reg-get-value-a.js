#!/usr/bin/env node
'use strict';
// Authored guest imports: registry compatibility, including DLL startup.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');
const { pe, BASE } = require('./test-dll-lifecycle-real-pe');
const { loadDlls } = require('../lib/dll-loader');
const raw = r => r - 0x1000 + 0x200;
const le = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const subkey = 'Software\\WineAssemblyRegGetValueA';
function fixture(dll = false, native = false) {
  const b = pe([], dll), o = 0x80 + 24;
  b.fill(0, raw(0x1800), raw(0x1e00));
  b.writeUInt32LE(0x1900, raw(0x1800)); b.writeUInt32LE(0x1880, raw(0x180c)); b.writeUInt32LE(0x1900, raw(0x1810));
  b.write(native ? 'KERNEL32.dll\0' : 'ADVAPI32.dll\0', raw(0x1880));
  b.writeUInt32LE(0x1a00, raw(0x1900)); b.write('RegGetValueA\0', raw(0x1a02));
  b.writeUInt32LE(0x1920, raw(0x1814)); b.writeUInt32LE(0x18a0, raw(0x1820)); b.writeUInt32LE(0x1920, raw(0x1824));
  b.write('KERNEL32.dll\0', raw(0x18a0));
  b.writeUInt32LE(0x1a40, raw(0x1920)); b.write('GetModuleHandleA\0', raw(0x1a42));
  b.writeUInt32LE(0x1a80, raw(0x1924)); b.write('GetProcAddress\0', raw(0x1a82));
  b.writeUInt32LE(60, o + 108);
  if (dll) {
    b.write(subkey + '\0', raw(0x1600)); b.write('Text\0', raw(0x1680));
    // Relocated module data/IAT are addressed through hinst from DllMain.
    const code = [0x53, 0x8b, 0x5c, 0x24, 8,
      0x8d, 0x83, ...le(0x1704), 0x50, 0x6a, 0,
      0x8d, 0x83, ...le(0x1700), 0x50, 0x6a, 2,
      0x8d, 0x83, ...le(0x1680), 0x50,
      0x8d, 0x83, ...le(0x1600), 0x50,
      0x68, ...le(0x80000001), 0xff, 0x93, ...le(0x1900),
      0x89, 0x83, ...le(0x1708), 0xb8, ...le(1), 0x5b, 0xc2, 12, 0];
    Buffer.from(code).copy(b, raw(0x1000));
  }
  return b;
}
(async () => {
  const wasm = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm');
  console.log('Module SHA-256:', require('node:crypto').createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory, host } = await bootRenderHarness({ prebuiltModule: new WebAssembly.Module(wasm), fonts: 'none' });
  const image = fixture(); new Uint8Array(memory.buffer).set(image, e.get_staging());
  assert.equal(e.load_pe(image.length) >>> 0, BASE + 0x2000); e.set_api_log(0);
  const alloc = n => e.guest_alloc(n) >>> 0;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const str = text => { const b = Buffer.from(text + '\0', 'latin1'), p = alloc(b.length); put(p, b); return p; };
  const wa = p => (p - e.get_image_base() + e.get_guest_base()) >>> 0;
  const sub = str(subkey), name = str('Text'), missing = str('Missing'), expanded = str('Expanded');
  const outKey = alloc(4); assert.equal(host.reg_create_key(0x80000001, wa(sub), outKey, 0, 0), 0);
  const key = e.guest_read32(outKey) >>> 0;
  const text = str('Rival'); assert.equal(host.reg_set_value(key, wa(name), 1, text, 6, 0), 0);
  const envText = str('%windir%\\Test'); assert.equal(host.reg_set_value(key, wa(expanded), 2, envText, 14, 0), 0);
  const numberName = str('Number'), number = alloc(4); e.guest_write32(number, 0x12345678);
  assert.equal(host.reg_set_value(key, wa(numberName), 4, number, 4, 0), 0);
  const binaryName = str('Binary'), binary = alloc(4); put(binary, [7, 0, 9, 255]);
  assert.equal(host.reg_set_value(key, wa(binaryName), 3, binary, 4, 0), 0);
  const stackBase = alloc(512), stack = stackBase + 256, data = alloc(64), cells = alloc(64);
  const type = cells + 16, size = cells + 32;
  let calls = 0, apiEntry = e.guest_read32(BASE + 0x1900) >>> 0;
  function call(args, entry = apiEntry) {
    const code = [];
    for (const arg of args.slice().reverse()) code.push(0x68, ...le(arg));
    code.push(0xb8, ...le(entry), 0xff, 0xd0, 0x89, 0x25, ...le(BASE + 0x1740), 0xc3);
    const ip = alloc(code.length); put(ip, code); put(stackBase, Buffer.alloc(512, 0x6d)); e.guest_write32(stack, 0);
    const guards = { ebx: 0x12345678, ebp: 0x23456789, esi: 0x3456789a, edi: 0x456789ab };
    for (const [r,v] of Object.entries(guards)) e['set_' + r](v);
    e.set_esp(stack); e.set_eip(ip); e.clear_yield();
    for (let n = 0; n < 100 && (e.get_eip() >>> 0) > 2; n++) e.run(1000);
    assert((e.get_eip() >>> 0) <= 2, 'public RegGetValueA returns');
    assert.equal(e.guest_read32(BASE + 0x1740) >>> 0, stack, 'seven-argument stdcall cleanup');
    assert.equal(e.get_esp() >>> 0, stack + 4);
    assert.deepEqual(read(stackBase, 220), Buffer.alloc(220, 0x6d), 'lower stack guard');
    assert.deepEqual(read(stack + 4, 252), Buffer.alloc(252, 0x6d), 'upper stack guard');
    for (const [r,v] of Object.entries(guards)) assert.equal(e['get_' + r]() >>> 0, v, r);
    calls++; return e.get_eax() >>> 0;
  }
  function query({ h = key, subkey = 0, value = name, flags = 2, capacity = 32, output = data + 16, cb = size, tp = type } = {}) {
    put(data, Buffer.alloc(64, 0xc3)); put(cells, Buffer.alloc(64, 0x5b)); e.guest_write32(size, capacity);
    return call([h, subkey, value, flags, tp, output, cb]);
  }
  assert.equal(query(), 0); assert.equal(e.guest_read32(type), 1); assert.equal(e.guest_read32(size), 6);
  assert.deepEqual(read(cells, 16), Buffer.alloc(16, 0x5b));
  assert.deepEqual(read(cells + 20, 12), Buffer.alloc(12, 0x5b));
  assert.deepEqual(read(cells + 36, 28), Buffer.alloc(28, 0x5b), 'metadata neighbor bytes');
  assert.deepEqual(read(data, 64), Buffer.concat([Buffer.alloc(16, 0xc3), Buffer.from('Rival\0'), Buffer.alloc(42, 0xc3)]));
  const kernel = call([str('KERNEL32.dll')], e.guest_read32(BASE + 0x1920) >>> 0);
  assert(kernel);
  apiEntry = call([kernel, str('RegGetValueA')], e.guest_read32(BASE + 0x1924) >>> 0);
  assert(apiEntry, 'native GetProcAddress finds RegGetValueA');
  assert.equal(query({ h: 0x80000001, subkey: sub, output: 0, capacity: 0 }), 0);
  assert.equal(e.guest_read32(size), 6, 'root plus subkey size query');
  assert.equal(query({ capacity: 5 }), 234); assert.equal(e.guest_read32(size), 6);
  assert.equal(query({ flags: 4 | 0x10000000 }), 1630, 'type restriction');
  assert.equal(query({ flags: 0x20000010, capacity: 8 }), 1630);
  assert.deepEqual(read(data, 64), Buffer.concat([Buffer.alloc(16, 0xc3), Buffer.alloc(8), Buffer.alloc(40, 0xc3)]), 'zero only original capacity');
  assert.equal(query({ value: missing }), 2);
  assert.equal(query({ value: missing, flags: 0x20000002, capacity: 7 }), 2);
  assert.deepEqual(read(data + 16, 8), Buffer.from([0,0,0,0,0,0,0,0xc3]));
  assert.equal(query({ h: 0x1234 }), 6, 'invalid handle');
  assert.equal(query({ flags: 0x30002 }), 87, 'conflicting registry views');
  assert.equal(query({ cb: 0 }), 87, 'data requires byte count');
  assert.equal(query({ output: 0, cb: 0, tp: 0 }), 0, 'optional outputs');
  assert.equal(query({ value: numberName, flags: 0x10, capacity: 4 }), 0);
  assert.equal(e.guest_read32(data + 16) >>> 0, 0x12345678); assert.equal(e.guest_read32(type), 4);
  assert.equal(query({ value: binaryName, flags: 0x18, capacity: 4 }), 0);
  assert.deepEqual(read(data + 16, 4), Buffer.from([7,0,9,255]));
  assert.equal(query({ value: binaryName, flags: 0x48, capacity: 8 }), 1629, 'binary QWORD size restriction');
  assert.equal(query({ value: expanded, flags: 0x10000004 }), 0);
  assert.equal(e.guest_read32(type), 2); assert.equal(read(data + 16, 14).toString('latin1'), '%windir%\\Test\0');
  assert.equal(query({ value: expanded, flags: 2 }), 0);
  const n = e.guest_read32(size) >>> 0; assert.equal(e.guest_read32(type), 1);
  assert.equal(read(data + 16, n).toString('latin1').toLowerCase(), 'c:\\windows\\test\0');
  assert.equal(query({ value: expanded, flags: 2, output: 0, capacity: 0 }), 0);
  assert.equal(e.guest_read32(size), n, 'expanded size query');
  assert.equal(query({ value: expanded, flags: 0x20000002, capacity: 2 }), 234);
  assert.deepEqual(read(data + 16, 3), Buffer.from([0,0,0xc3]));
  const dlls = loadDlls(e, memory.buffer, image, [
    { name: 'reg-get-startup.dll', bytes: fixture(true) },
    { name: 'reg-get-native-startup.dll', bytes: fixture(true, true) },
  ], null);
  for (const dll of dlls) {
    assert.equal(e.guest_read32(dll.loadAddr + 0x1708), 0, 'real DLL initializer query');
    assert.equal(e.guest_read32(dll.loadAddr + 0x1700), 1);
    assert.equal(e.guest_read32(dll.loadAddr + 0x1704), 6);
  }
  assert.equal(host.reg_close_key(key), 0);
  console.log(`PASS RegGetValueA: ${calls} public x86 calls, data/type/size/flags/errors/expansion/guards/ABI and real DLL initializer`);
})().catch(error => { console.error(error); process.exitCode = 1; });
