#!/usr/bin/env node
'use strict';

// Emulator guest resource-location compatibility. Tiny authored PE, public
// loader-patched Kernel32 IAT calls, allocated HEAP_SHARED and linear controls.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { MiniPe } = require('./helpers/mini-pe');
const { createHostImports } = require('../lib/host-imports');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const pe = new MiniPe({ imports: { 'KERNEL32.dll': [
    'GetModuleFileNameA', 'GetModuleFileNameW', 'HeapCreate', 'HeapAlloc',
    'HeapSize', 'HeapValidate', 'HeapFree', 'HeapDestroy',
  ] } });
  pe.label('entry'); pe.ret();
  const image = pe.build('entry');
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const ctx = { getMemory: () => memory.buffer };
  const imports = createHostImports(ctx); imports.host.memory = memory;
  const { instance: { exports: e } } = await WebAssembly.instantiate(wasm, imports);
  ctx.exports = e;
  new Uint8Array(memory.buffer).set(image, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(image.length))); e.set_api_log(0);
  // The host launch metadata names this authored fixture; no real file/mount.
  const name = Buffer.from('Fixture\\PathProbe.exe', 'latin1');
  new Uint8Array(memory.buffer).set(name, e.get_staging());
  e.set_exe_name(e.get_staging(), name.length); e.set_exe_drive(0x43);
  const allocations = [], sharedAllocations = [], rows = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const stackBase = alloc(4096), stack = stackBase + 2048;
  let heap = 0, calls = 0;
  function api(name, ...args) {
    const body = [], dword = v => {
      const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b);
    };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    body.push(0xff, 0x15); dword(pe.iat.get(name)); body.push(0xc3);
    const code = alloc(body.length); put(code, body);
    const expected = Buffer.alloc(4096, 0x6d); put(stackBase, expected);
    expected.writeUInt32LE(0, 2048);
    args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 2048 - args.length * 4 + i * 4));
    expected.writeUInt32LE(code + body.length - 1, 2048 - args.length * 4 - 4);
    e.guest_write32(stack, 0);
    const saved = { ebx: 0x12345678, esi: 0x23456789, edi: 0x3456789a, ebp: 0x456789ab };
    for (const [reg, value] of Object.entries(saved)) e[`set_${reg}`](value);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 32 && e.get_eip(); i++) {
      e.run(64); assert.equal(e.get_yield_reason(), 0, name + ' synchronous call');
    }
    assert.equal(e.get_eip(), 0, name + ' bounded x86 return');
    assert.equal(e.get_esp() >>> 0, stack + 4, name + ' stdcall cleanup');
    assert.deepEqual(bytes(stackBase, 4096), expected, name + ' complete stack guards/arguments/CALL return');
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value, name + '/' + reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, name + ' releases spans');
    assert.equal(e.guest_span_overflow_count(), 0);
    calls++; return e.get_eax() >>> 0;
  }
  try {
    heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap);
    const shared = api('HeapAlloc', heap, 8, 160); assert(shared); sharedAllocations.push(shared);
    assert(shared >= 0x80000000 && shared < 0x81000000, 'allocated HEAP_SHARED address');
    assert.equal(api('HeapSize', heap, 0, shared), 160);
    assert.equal(api('HeapValidate', heap, 0, shared), 1);
    const linear = alloc(160); assert(linear < 0x80000000, 'linear control');
    for (const [suffix, encoding] of [['A', 'latin1'], ['W', 'utf16le']]) {
      // Literal full path and independent literal TCHAR count. Capacity 64
      // exceeds the 24-character path plus NUL for both APIs (not byte count).
      const literal = Buffer.from('C:\\Fixture\\PathProbe.exe\0', encoding);
      for (const [kind, base] of [['linear', linear], ['shared', shared]]) {
        const label = suffix + '/' + kind;
        const expected = Buffer.alloc(160, 0xa7); put(base, expected);
        literal.copy(expected, 16);
        assert.equal(api('GetModuleFileName' + suffix, 0, base + 16, 64), 24, label + ' character count excludes NUL');
        assert.deepEqual(bytes(base, 160), expected, label + ' literal path/NUL, guards and unused capacity');
        rows.push({ label, characters: 24, capacity: 64 });
      }
    }
  } finally {
    try {
      for (const p of sharedAllocations.reverse()) assert.equal(api('HeapFree', heap, 0, p), 1);
      if (heap) assert.equal(api('HeapDestroy', heap), 1);
    } finally {
      for (const p of allocations.reverse()) e.guest_free(p);
      ctx.stopAudio?.();
    }
  }
  const sha = b => crypto.createHash('sha256').update(b).digest('hex');
  console.log(JSON.stringify({ passed: true, moduleSHA256: sha(wasm), fixtureSHA256: sha(image),
    calls, rows, guards: true, stdcall: true, nonvolatiles: true, resourcesClosed: true }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
