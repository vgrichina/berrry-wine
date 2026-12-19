#!/usr/bin/env node
'use strict';

// Authored PE import callers and a real DLL initializer. No external game
// fixture, handler export, import-resolution mock, or scratch evidence input.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');
const { pe, BASE } = require('./test-dll-lifecycle-real-pe');
const { loadDlls } = require('../lib/dll-loader');
const names = ['_malloc_crt', 'malloc', 'free', 'calloc', 'realloc',
  'GetProcessHeap', 'HeapCreate', 'HeapSize', 'HeapFree', 'HeapDestroy'];
const raw = r => r - 0x1000 + 0x200;
const le = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
function fixture(dll = false) {
  const b = pe([], dll), o = 0x80 + 24;
  b.fill(0, raw(0x1800), raw(0x1e00));
  // Separate real import descriptors for CRT and kernel APIs.
  for (const [index, first, last, name] of [[0, 0, 5, 'MSVCR80.dll'], [1, 5, 10, 'KERNEL32.dll']]) {
    const d = raw(0x1800 + index * 20), t = 0x1900 + first * 4;
    b.writeUInt32LE(t, d); b.writeUInt32LE(0x1880 + index * 32, d + 12); b.writeUInt32LE(t, d + 16);
    b.write(name + '\0', raw(0x1880 + index * 32));
    // Reserve a terminating null thunk between the two import arrays.
    if (index) { b.writeUInt32LE(0x1940, d); b.writeUInt32LE(0x1940, d + 16); }
    for (let i = first; i < last; i++) {
      const at = index ? 0x1940 + (i - first) * 4 : 0x1900 + i * 4;
      b.writeUInt32LE(0x1a00 + i * 48, raw(at)); b.write(names[i] + '\0', raw(0x1a02 + i * 48));
    }
  }
  b.writeUInt32LE(60, o + 108);
  if (dll) {
    // DllMain: preserve EBX, use hinst-relative IAT/data (no relocations).
    const code = [0x53, 0x8b, 0x5c, 0x24, 8, 0x68, ...le(128),
      0xff, 0x93, ...le(0x1900), 0x83, 0xc4, 4,
      0x89, 0x83, ...le(0x1700), 0xb8, ...le(1), 0x5b, 0xc2, 12, 0];
    Buffer.from(code).copy(b, raw(0x1000));
  }
  return b;
}
(async () => {
  const bytes = process.argv.includes('--source') ? require('./compile-src').compileSrcWasm()
    : fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm');
  console.log('Module SHA-256: ' + require('node:crypto').createHash('sha256').update(bytes).digest('hex'));
  const prebuiltModule = new WebAssembly.Module(bytes);
  const { exports: e, memory } = await bootRenderHarness({ prebuiltModule, fonts: 'none' });
  const image = fixture(); new Uint8Array(memory.buffer).set(image, e.get_staging());
  assert.equal(e.load_pe(image.length) >>> 0, BASE + 0x2000);
  const guards = { ebx: 0x13572468, ebp: 0x24681357, esi: 0x31415926, edi: 0x27182818 };
  const stack = e.guest_alloc(0x10000) + 0xff00;
  let pc = BASE + 0x2000, calls = 0;
  function call(name, ...args) {
    const i = names.indexOf(name), iat = BASE + (i < 5 ? 0x1900 + i * 4 : 0x1940 + (i - 5) * 4);
    const code = [...args.toReversed().flatMap(n => [0x68, ...le(n)]), 0xff, 0x15, ...le(iat),
      ...(i < 5 && args.length ? [0x83, 0xc4, args.length * 4] : []), 0xc3];
    assert(pc + code.length < BASE + 0x3000);
    for (let j = 0; j < code.length; j++) e.guest_write8(pc + j, code[j]);
    for (const [r, value] of Object.entries(guards)) e['set_' + r](value);
    e.guest_write32(stack - 128, 0xa1b2c3d4); e.guest_write32(stack, 0); e.guest_write32(stack + 4, 0x5a6b7c8d);
    e.set_esp(stack); e.set_eip(pc); e.clear_yield();
    for (let n = 0; n < 100 && (e.get_eip() >>> 0) > 2; n++) e.run(1000);
    assert((e.get_eip() >>> 0) <= 2, name + ' returns');
    assert.equal(e.get_esp() >>> 0, stack + 4, name + ' ABI/caller stack cleanup');
    for (const [r, value] of Object.entries(guards)) assert.equal(e['get_' + r]() >>> 0, value, name + ' preserves ' + r);
    assert.equal(e.guest_read32(stack - 128) >>> 0, 0xa1b2c3d4); assert.equal(e.guest_read32(stack + 4) >>> 0, 0x5a6b7c8d);
    pc += 64; calls++; return e.get_eax() >>> 0;
  }
  const read = (p, n) => Array.from({ length: n }, (_, i) => e.guest_read8(p + i));
  const fill = (p, n, v) => { for (let i = 0; i < n; i++) e.guest_write8(p + i, v); };
  function initialize() {
    const [loaded] = loadDlls(e, memory.buffer, image, [{ name: 'crt-allocation.dll', bytes: fixture(true) }], null);
    return e.guest_read32(loaded.loadAddr + 0x1700) >>> 0;
  }
  const earlyInitial = process.argv.includes('--initializer-first') ? initialize() : 0;
  // Exact missing import is the first call, making the old module causal RED.
  const p = call('_malloc_crt', 128); assert(p);
  const header = e.guest_read32(p - 4) >>> 0;
  assert(header >= 132 && header % 8 === 0, 'established allocator block layout');
  assert.equal(p % 4, 0, 'established CRT word alignment');
  fill(p, 128, 0xa7); assert.deepEqual(read(p, 128), Array(128).fill(0xa7));
  call('free', p);
  const reused = call('_malloc_crt', 128); assert.equal(reused, p, 'free interoperates and reuses same heap block');
  assert.deepEqual(read(reused, 128), Array(128).fill(0), 'established allocator clears recycled payload');
  call('free', reused);
  const ordinary = call('malloc', 128); assert.equal(ordinary, p, 'ordinary malloc shares ownership');
  assert.equal(ordinary % 8, p % 8, 'alignment matches existing malloc'); call('free', ordinary);
  for (const size of [1, 7, 8, 127, 4097]) {
    const allocation = call('_malloc_crt', size); assert(allocation);
    assert.equal(allocation % 4, ordinary % 4);
    assert((e.guest_read32(allocation - 4) >>> 0) - 4 >= size);
    fill(allocation, size, 0x96); assert.deepEqual(read(allocation, size), Array(size).fill(0x96));
    call('free', allocation);
  }
  const zero = call('_malloc_crt', 0); assert(zero); call('free', zero); call('free', 0);
  assert.equal(call('_malloc_crt', 0xfffffff0), 0, 'oversized/OOM returns NULL');
  assert.equal(call('malloc', 0xfffffff0), 0, 'OOM matches existing CRT malloc');
  const c = call('calloc', 8, 16); assert(c); assert.deepEqual(read(c, 128), Array(128).fill(0));
  fill(c, 128, 0x5b); const grown = call('realloc', c, 512); assert(grown); assert.deepEqual(read(grown, 128), Array(128).fill(0x5b));
  assert.equal(call('realloc', grown, 0xfffffff0), 0); assert.deepEqual(read(grown, 128), Array(128).fill(0x5b));
  const processHeap = call('GetProcessHeap'), privateHeap = call('HeapCreate', 0, 0, 0);
  assert(processHeap && privateHeap && processHeap !== privateHeap);
  assert(call('HeapSize', processHeap, 0, grown) >= 512);
  // Legacy private handles share the underlying allocator; destroying the
  // handle does not own or retire an ordinary CRT allocation.
  assert.equal(call('HeapDestroy', privateHeap), 1);
  assert.equal(call('HeapFree', privateHeap, 0, grown), 0, 'destroyed heap cannot release CRT allocation');
  assert.deepEqual(read(grown, 128), Array(128).fill(0x5b));
  assert(call('HeapSize', processHeap, 0, grown) >= 512); call('free', grown);
  // Production loadDlls resolves MSVCR80 imports and executes real DllMain.
  const initial = earlyInitial || initialize(); assert(initial, 'initializer allocated through resolved export');
  fill(initial, 128, 0x63); assert.deepEqual(read(initial, 128), Array(128).fill(0x63)); call('free', initial);
  console.log(`PASS _malloc_crt: ${calls} resolved PE calls, usable/aligned/zero/OOM/reuse/heap ownership, cdecl/register guards and real DLL initializer`);
})().catch(error => { console.error(error); process.exitCode = 1; });
