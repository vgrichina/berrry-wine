'use strict';
// Original Win32 compiler compatibility: real public x86 imports and VFS.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { MiniPe } = require('./helpers/mini-pe');
const { VirtualFS } = require('../lib/filesystem');
const { createHostImports } = require('../lib/host-imports');
const { checkLoadPeEntry } = require('../lib/process-boot');
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const pe = new MiniPe({ imports: { 'KERNEL32.dll': [
  'FindFirstFileExA', 'FindFirstFileExW', 'FindNextFileA', 'FindNextFileW',
  'FindClose', 'SetLastError', 'GetLastError', 'VirtualAlloc', 'GetModuleHandleA', 'GetProcAddress',
] } });
pe.label('entry'); pe.ret(); const image = pe.build('entry');
const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
const vfs = new VirtualFS(); vfs.cwd = 'c:\\work'; vfs.dirs.add(vfs.cwd);
vfs.fileClock = () => 0;
for (const name of ['hello.pas', 'other.pas', '芽.pas'])
  vfs.files.set('c:\\work\\' + name, { name, data: Uint8Array.of(7, 8, 9), attrs: 0x20 });
const ctx = { vfs, getMemory: () => memory.buffer };
const imports = createHostImports(ctx); imports.host.memory = memory;
const e = new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm')), imports).exports;
ctx.exports = e;
new Uint8Array(memory.buffer, e.get_staging(), image.length).set(image);
assert(checkLoadPeEntry(e.load_pe(image.length))); e.set_api_log(0);
const alloc = n => e.guest_alloc(n) >>> 0;
const code = alloc(256), stack = alloc(512) + 256, input = alloc(1024), output = alloc(1024);
const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
const get = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
function api(name, args = []) {
  const body = []; for (const a of [...args].reverse()) body.push(0x68, ...word(a));
  body.push(0xff, 0x15, ...word(pe.iat.get(name)), 0xc3);
  put(code, Buffer.from(body)); e.invalidate_code_range(code, body.length);
  put(stack, Buffer.alloc(4));
  e.set_ebx(0x12345678); e.set_esi(0x23456789); e.set_edi(0x3456789a); e.set_ebp(0x456789ab);
  e.clear_yield(); e.set_esp(stack); e.set_eip(code);
  for (let i = 0; i < 32 && e.get_eip(); i++) e.run(128);
  assert.equal(e.get_eip(), 0); assert.equal(e.get_yield_reason(), 0);
  assert.equal(e.get_esp(), stack + 4, 'six argument stdcall cleanup');
  assert.equal(e.get_ebx(), 0x12345678); assert.equal(e.get_esi(), 0x23456789);
  assert.equal(e.get_edi(), 0x3456789a); assert.equal(e.get_ebp(), 0x456789ab);
  assert.equal(e.guest_span_cursor_bytes(), 0); return e.get_eax() >>> 0;
}
const sparse = 0x30000000;
for (const p of [sparse, sparse + 0x800000, sparse + 65536])
  assert.equal(api('VirtualAlloc', [p, 65536, 0x3000, 4]), p);
assert.notEqual(e.guest_to_wasm(sparse + 65536), e.guest_to_wasm(sparse) + 65536);
let cases = 0;
for (const wide of [false, true]) for (const info of [0, 1]) for (const search of [0, 1]) for (const flags of [0, 2]) {
  const enc = s => Buffer.from(s + '\0', wide ? 'utf16le' : 'latin1');
  const size = wide ? 592 : 320;
  for (const split of [false, true]) {
    const p = split ? sparse + 65535 : input;
    put(p, enc(wide ? 'c:\\work\\芽.pas' : 'c:\\work\\hello.pas'));
    put(output, Buffer.alloc(size + 32, 0xa7)); api('SetLastError', [0x76543210]);
    const h = api('FindFirstFileEx' + (wide ? 'W' : 'A'), [p, info, output + 16, search, 0, flags]);
    assert.notEqual(h, 0xffffffff); assert(vfs.findHandles.has(h));
    assert.equal(api('GetLastError'), 0x76543210);
    const b = get(output, size + 32);
    assert(b.subarray(0, 16).equals(Buffer.alloc(16, 0xa7)));
    assert(b.subarray(size + 16).equals(Buffer.alloc(16, 0xa7)));
    assert.equal(b.readUInt32LE(16), 0x20); assert.equal(b.readUInt32LE(16 + 32), 3);
    assert(b.subarray(16 + 44, 16 + 44 + enc(wide ? '芽.pas' : 'hello.pas').length)
      .equals(enc(wide ? '芽.pas' : 'hello.pas')));
    assert(b.subarray(16 + (wide ? 564 : 304), 16 + size).equals(Buffer.alloc(wide ? 28 : 16)));
    assert.equal(api('FindClose', [h]), 1); cases++;
  }
  put(input, enc('c:\\work\\*.pas'));
  const h = api('FindFirstFileEx' + (wide ? 'W' : 'A'), [input, info, output, search, 0, flags]);
  let count = 1; while (api('FindNextFile' + (wide ? 'W' : 'A'), [h, output])) count++;
  assert.equal(count, 3); assert.equal(api('GetLastError'), 18); api('FindClose', [h]);
  put(input, enc('c:\\work\\absent'));
  assert.equal(api('FindFirstFileEx' + (wide ? 'W' : 'A'), [input, info, output, search, 0, flags]), 0xffffffff);
  assert.equal(api('GetLastError'), 2);
}
// Dynamic export lookup is needed by compiler RTLs as well as static imports.
put(input, Buffer.from('kernel32.dll\0')); const kernel = api('GetModuleHandleA', [input]); assert(kernel);
put(input, Buffer.from('FindFirstFileExW\0')); assert(api('GetProcAddress', [kernel, input]));
for (const name of ['FindFirstFileExA', 'FindFirstFileExW']) {
  for (const [info, search, filter, flags] of [[2, 0, 0, 0], [0, 2, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1], [0, 0, 0, 4], [0, 0, 0, 0x80000000]]) {
    assert.throws(() => api(name, [input, info, output, search, filter, flags]), WebAssembly.RuntimeError);
    assert.equal(vfs.findHandles.size, 0, 'unsupported options never start enumeration');
  }
}
vfs.closeAllDiskHandles(); ctx.stopAudio?.();
console.log(`PASS FindFirstFileEx A/W ${cases} mapped searches, enumeration, errors, exports and unsupported options`);
