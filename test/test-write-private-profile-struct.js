'use strict';
// Win98 emulator compatibility. The WRITE values come from the retained real
// Windows 98 serial oracle and its C probe, never from this writer/decoder.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { MiniPe } = require('./helpers/mini-pe');
const { VirtualFS } = require('../lib/filesystem');
const { createHostImports } = require('../lib/host-imports');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { systemOperation } = require('../lib/shared-heap');
const { clearStore, exportStore, importStore } = require('../lib/storage');
const names = ['WritePrivateProfileStructA', 'WritePrivateProfileStructW',
  'GetPrivateProfileStructA', 'GetPrivateProfileStructW', 'SetLastError', 'GetLastError',
  'HeapCreate', 'HeapAlloc', 'HeapFree', 'HeapDestroy', 'VirtualAlloc', 'VirtualFree',
  'CreateFileA', 'WriteFile', 'CloseHandle', 'SetFileAttributesA', 'GetModuleHandleA', 'GetProcAddress'];
const pe = new MiniPe({ imports: { 'KERNEL32.dll': names } });
pe.label('entry'); pe.ret(); const image = pe.build('entry');
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
const vfs = new VirtualFS();
const ctx = { vfs, getMemory: () => memory.buffer, sharedHeapOperation: systemOperation };
const imports = createHostImports(ctx); imports.host.memory = memory;
const e = new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm')), imports).exports;
ctx.exports = e;
new Uint8Array(memory.buffer).set(image, e.get_staging());
assert(checkLoadPeEntry(e.load_pe(image.length))); e.set_api_log(0);
const allocations = [], alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
const put = (p, b) => { for (let i = 0; i < b.length; i++) e.guest_write8(p + i, b[i]); };
const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
const enc = (s, w) => Buffer.from(s + '\0', w ? 'utf16le' : 'latin1');
const text = (s, w = false) => { const b = enc(s, w), p = alloc(b.length + 16); put(p, b); return p; };
const pc = alloc(256), stack = alloc(512), out = alloc(32), scratch = alloc(2048);
let calls = 0;
function api(name, args = []) {
  const body = []; for (const arg of [...args].reverse()) body.push(0x68, ...word(arg));
  body.push(0xff, 0x15, ...word(pe.iat.get(name)), 0xc3);
  const code = Buffer.alloc(256, 0xcc); Buffer.from(body).copy(code); put(pc, code); e.invalidate_code_range(pc, 256);
  const frame = Buffer.alloc(512, 0x6d); frame.writeUInt32LE(0, 256); put(stack, frame);
  args.forEach((v, i) => frame.writeUInt32LE(v >>> 0, 256 - args.length * 4 + i * 4));
  frame.writeUInt32LE(pc + body.length - 1, 252 - args.length * 4);
  const saved = { ebx: 0x12345678, ebp: 0x3456789a, esi: 0x456789ab, edi: 0x56789abc };
  for (const [r, value] of Object.entries(saved)) e['set_' + r](value);
  e.clear_yield(); e.set_esp(stack + 256); e.set_eip(pc);
  for (let n = 0; n < 32 && e.get_eip(); n++) e.run(128);
  assert.equal(e.get_eip(), 0, name + ' finite x86 return');
  assert.equal(e.get_yield_reason(), 0, name + ' synchronous transport');
  assert.equal(e.get_esp() >>> 0, stack + 260, name + ' stdcall');
  assert.deepEqual(read(stack, 512), frame, name + ' whole stack');
  assert.deepEqual(read(pc, 256), code, name + ' whole code');
  for (const [r, value] of Object.entries(saved)) assert.equal(e['get_' + r]() >>> 0, value);
  assert.equal(e.guest_span_cursor_bytes(), 0); assert.equal(e.guest_span_overflow_count(), 0);
  calls++; return e.get_eax() | 0;
}
function file(name, bytes) {
  put(scratch, enc(name)); put(scratch + 512, bytes);
  const h = api('CreateFileA', [scratch, 0x40000000, 3, 0, 2, 0x80, 0]); assert.notEqual(h, -1);
  assert.equal(api('WriteFile', [h, scratch + 512, bytes.length, scratch + 400, 0]), 1);
  assert.equal(e.guest_read32(scratch + 400), bytes.length);
  assert.equal(api('CloseHandle', [h]), 1);
}
const disk = name => Buffer.from(vfs.files.get(name.toLowerCase()).data);
const native = fs.readFileSync(__dirname + '/fixtures/win98-profile-struct/native.serial.txt', 'utf8');
const rows = [...native.matchAll(/^WRITE size=(\d+) ok=(\d+) error=(\d+) value=([A-F0-9]+)$/gm)];
assert.equal(rows.length, 5);
const original = Buffer.from('[section]\r\nkey=OLD\r\n[other]\r\nkeep=untouched\r\n');
const heap = api('HeapCreate', [0x04000000, 4096, 0]); assert(heap);
const shared = api('HeapAlloc', [heap, 8, 256]) >>> 0; assert.equal(shared >>> 24, 0x80);
const ranges = [0x30000000, 0x30800000, 0x30010000];
for (const p of ranges) assert.equal(api('VirtualAlloc', [p, 65536, 0x3000, 4]) >>> 0, p);
assert.notEqual(e.guest_to_wasm(ranges[0] + 65536), e.guest_to_wasm(ranges[0]) + 65536);
let serial = 0, cases = 0;
for (const wide of [false, true]) for (const layout of ['linear', 'sparse', 'shared', 'strings-sparse', 'strings-shared']) {
  const data = layout === 'sparse' ? ranges[0] + 65534 : layout === 'shared' ? shared + 64 : alloc(32) + 8;
  put(data - 8, Buffer.alloc(24, 0xa5)); put(data, Buffer.from([1, 128, 254, 255]));
  const dataBefore = read(data - 8, 24);
  for (const row of rows) {
    const [, n, ok, error, value] = row, size = +n;
    const name = 'C:\\wstruct' + (++serial) + '.ini'; file(name, original);
    const ptrs = ['section', 'key', name].map(s => text(s, wide));
    if (layout.startsWith('strings-')) {
      const p = layout === 'strings-sparse' ? ranges[0] + 65535 : shared + 1;
      put(p, enc('sEcTiOn', wide)); ptrs[0] = p;
    }
    const inputBefore = ptrs.map((p, i) => read(p, enc(i === 0 && layout.startsWith('strings-') ? 'sEcTiOn' : ['section', 'key', name][i], wide).length));
    api('SetLastError', [4660]);
    assert.equal(api('WritePrivateProfileStruct' + (wide ? 'W' : 'A'), [ptrs[0], ptrs[1], data, size, ptrs[2]]), +ok);
    assert.equal(api('GetLastError'), +error);
    // Exact oracle value in actual VFS file bytes, not just a roundtrip.
    assert.deepEqual(disk(name), Buffer.from('[section]\r\nkey=' + value + '\r\n[other]\r\nkeep=untouched\r\n'));
    assert.deepEqual(read(data - 8, 24), dataBefore);
    ptrs.forEach((p, i) => assert.deepEqual(read(p, inputBefore[i].length), inputBefore[i]));
    put(out, Buffer.alloc(32, 0xcc));
    assert.equal(api('GetPrivateProfileStruct' + (wide ? 'W' : 'A'), [ptrs[0], ptrs[1], out + 8, size, ptrs[2]]), 1);
    const expected = Buffer.alloc(32, 0xcc); Buffer.from([1, 128, 254, 255]).copy(expected, 8, 0, size);
    assert.deepEqual(read(out, 32), expected, 'unchanged independent decoder + canaries');
    cases++;
  }
}
// Every possible binary byte, beyond the ordinary string setter's 260-char
// value bound. Authored extension of the native-observed encoding; expected
// checksum 0x80 is the low byte of 0+1+...+255 = 32640.
for (const wide of [false, true]) {
  const name = 'C:\\struct-long' + wide + '.ini', p = text(name, wide), a = text('Section', wide), k = text('Key', wide);
  const src = alloc(272), dest = alloc(272), payload = Buffer.from(Array.from({length:256}, (_,i)=>i));
  put(src, Buffer.alloc(272, 0xa5)); put(src + 8, payload); file(name, original);
  assert.equal(api('WritePrivateProfileStruct' + (wide ? 'W' : 'A'), [a, k, src + 8, 256, p]), 1);
  assert.deepEqual(disk(name), Buffer.from('[section]\r\nkey=' + payload.toString('hex').toUpperCase() + '80\r\n[other]\r\nkeep=untouched\r\n'));
  assert.deepEqual(read(src, 272), Buffer.concat([Buffer.alloc(8,0xa5),payload,Buffer.alloc(8,0xa5)]));
  put(dest, Buffer.alloc(272, 0xcc));
  assert.equal(api('GetPrivateProfileStruct' + (wide ? 'W' : 'A'), [a, k, dest + 8, 256, p]), 1);
  assert.deepEqual(read(dest,272),Buffer.concat([Buffer.alloc(8,0xcc),payload,Buffer.alloc(8,0xcc)]));
}
const app = text('Section'), key = text('Key'), data = text('unused'), name = 'C:\\struct-policy.ini', path = text(name);
put(data, Buffer.from([1, 0, 0, 0]));
file(name, original);
assert.equal(api('WritePrivateProfileStructA', [app, key, data, 4, path]), 1);
assert.deepEqual(disk(name), Buffer.from('[section]\r\nkey=0100000001\r\n[other]\r\nkeep=untouched\r\n'));
// Reload persisted storage; the unchanged public GetStruct must decode.
const snapshot = exportStore(); clearStore(); importStore(snapshot);
put(out, Buffer.alloc(32, 0xcc));
assert.equal(api('GetPrivateProfileStructA', [app, key, out + 8, 4, path]), 1);
assert.deepEqual(read(out + 8, 4), Buffer.from([1, 0, 0, 0]));
assert.equal(api('WritePrivateProfileStructA', [app, key, 0, 0xffffffff, path]), 1);
assert.deepEqual(disk(name), Buffer.from('[section]\r\n[other]\r\nkeep=untouched\r\n'));
assert.equal(api('WritePrivateProfileStructA', [app, 0, 0xffffffff, 0xffffffff, path]), 1);
assert.deepEqual(disk(name), Buffer.from('[other]\r\nkeep=untouched\r\n'));
const beforeFlush = exportStore(), beforeBytes = disk(name);
assert.equal(api('WritePrivateProfileStructA', [0, 0, 0, 0, 0]), 0);
assert.equal(api('WritePrivateProfileStructA', [0, 0, 0, 0, path]), 0);
assert.deepEqual(exportStore(), beforeFlush); assert.deepEqual(disk(name), beforeBytes);
for (const size of [0x3ffffffe, 0x7ffffffe, 0xffffffff]) {
  assert.equal(api('WritePrivateProfileStructA', [app, key, data, size, path]), 0);
  assert.deepEqual(disk(name), beforeBytes);
}
assert.equal(api('WritePrivateProfileStructA', [app, key, 0xfffffffe, 4, path]), 0);
assert.deepEqual(disk(name), beforeBytes);
// Basename -> Windows, NULL filename -> win.ini. Same basename explicit files
// stay isolated. These are existing INI path policies, not new native oracles.
for (const wide of [false, true]) {
  const a = text('Section', wide), k = text('Key', wide), suffix = wide ? 'W' : 'A';
  const bare = 'ws' + wide + '.ini', win = 'C:\\Windows\\' + bare, decoy = 'C:\\' + bare;
  file(win, original); file(decoy, Buffer.from('[section]\r\nkey=decoy\r\n'));
  assert.equal(api('WritePrivateProfileStruct' + suffix, [a, k, data, 4, text(bare, wide)]), 1);
  assert.deepEqual(disk(win), Buffer.from('[section]\r\nkey=0100000001\r\n[other]\r\nkeep=untouched\r\n'));
  assert.deepEqual(disk(decoy), Buffer.from('[section]\r\nkey=decoy\r\n'));
  file('C:\\Windows\\win.ini', original);
  assert.equal(api('WritePrivateProfileStruct' + suffix, [a, k, data, 4, 0]), 1);
  assert.match(disk('C:\\Windows\\win.ini').toString('latin1'), /key=0100000001/);
  const unicode = 'C:\\unicode' + wide + '.ini'; file(unicode, Buffer.from('\ufeff' + original, 'utf16le'));
  assert.equal(api('WritePrivateProfileStruct' + suffix, [a, k, data, 4, text(unicode, wide)]), 1);
  assert.deepEqual(disk(unicode), Buffer.from('\ufeff[section]\r\nkey=0100000001\r\n[other]\r\nkeep=untouched\r\n', 'utf16le'));
  const missing = text('C:\\missing-struct-parent\\file.ini', wide), snap = exportStore();
  assert.equal(api('WritePrivateProfileStruct' + suffix, [a, k, data, 4, missing]), 0);
  assert.deepEqual(exportStore(), snap);
  assert.equal(api('GetLastError'), 3, 'missing parent Win32 error');
  const ro = 'C:\\struct-readonly' + wide + '.ini'; file(ro, original);
  assert.equal(api('SetFileAttributesA', [text(ro), 1]), 1);
  assert.equal(api('WritePrivateProfileStruct' + suffix, [a, k, data, 4, text(ro, wide)]), 0);
  assert.equal(api('GetLastError'), 5); assert.deepEqual(disk(ro), original);
  const created = 'C:\\struct-create' + wide + '.ini';
  assert.equal(api('WritePrivateProfileStruct' + suffix, [a, k, data, 4, text('.\\STRUCT-CREATE' + wide + '.INI', wide)]), 1);
  assert.deepEqual(disk(created), Buffer.from('\r\n[Section]\r\nKey=0100000001'));
  assert.equal(api('WritePrivateProfileStruct' + suffix, [a, k, 0, 0xffffffff, text(created, wide)]), 1);
  assert.deepEqual(disk(created), Buffer.from('\r\n[Section]'));
  assert.equal(api('WritePrivateProfileStruct' + suffix, [a, 0, 0xffffffff, 0xffffffff, text(created, wide)]), 1);
  assert.deepEqual(disk(created), Buffer.alloc(0));
}
const kernel = api('GetModuleHandleA', [text('kernel32.dll')]); assert(kernel);
for (const suffix of ['A','W']) assert.notEqual(api('GetProcAddress', [kernel,text('WritePrivateProfileStruct'+suffix)]),0,'public KERNEL32 export');
assert.equal(api('HeapFree', [heap, 0, shared]), 1); assert.equal(api('HeapDestroy', [heap]), 1);
for (const p of ranges.reverse()) assert.equal(api('VirtualFree', [p, 0, 0x8000]), 1);
for (const p of allocations.reverse()) assert.equal(e.guest_free(p), 1);
vfs.closeAllDiskHandles(); for (const [tid] of vfs._threadIo) vfs.releaseIoState(tid); ctx.stopAudio?.();
console.log(`PASS ${cases} native-literal structure writes A/W, ${calls} public x86 calls, file bytes/Get interop/mappings/deletion/paths/ABI/canaries`);
