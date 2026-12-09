#!/usr/bin/env node
'use strict';
// Windows 98 emulator compatibility: one authored VFS file through public x86 IAT.
// Contract: SetFileAttributes replaces flags; preserve ARCHIVE explicitly while
// toggling READONLY/HIDDEN. NORMAL (0x80) is used only alone.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { MiniPe } = require('./helpers/mini-pe');
const { VirtualFS } = require('../lib/filesystem');
const { createHostImports } = require('../lib/host-imports');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

(async () => {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const pe = new MiniPe({ imports: { 'KERNEL32.dll': [
    'CreateFileA', 'WriteFile', 'ReadFile', 'CloseHandle', 'DeleteFileA',
    'SetFileAttributesA', 'GetFileAttributesA', 'GetFileSize',
  ] } });
  pe.label('entry'); pe.ret();
  const image = pe.build('entry');
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const vfs = new VirtualFS(), ctx = { vfs, getMemory: () => memory.buffer };
  const imports = createHostImports(ctx); imports.host.memory = memory;
  const { instance: { exports: e } } = await WebAssembly.instantiate(wasm, imports);
  ctx.exports = e;
  new Uint8Array(memory.buffer, e.get_staging(), image.length).set(image);
  assert(checkLoadPeEntry(e.load_pe(image.length)), 'authored PE load');
  const allocations = [], inputs = [];
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const input = b => {
    const p = alloc(96), expected = Buffer.alloc(96, 0x95);
    b.copy(expected, 16); put(p, expected); inputs.push([p, expected]); return p + 16;
  };
  const filename = 'c:\\attributes-roundtrip-1244.dat';
  const file = input(Buffer.from(filename + '\0')), payload = input(Buffer.from([0x57]));
  const stackBase = alloc(4096), stack = stackBase + 2048, pc = alloc(128);
  const decoy = alloc(73), decoyBytes = Buffer.alloc(73, 0x69); put(decoy, decoyBytes);
  const count = alloc(36), output = alloc(33);
  const countBefore = Buffer.alloc(36, 0x6a), outputBefore = Buffer.alloc(33, 0xb7);
  put(count, countBefore); put(output, outputBefore);
  let calls = 0, handle = 0, created = false, original;
  const observed = [];
  function api(name, args) {
    const countSnapshot = bytes(count, 36), outputSnapshot = bytes(output, 33);
    const body = [], word = n => body.push(n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255);
    for (const arg of args.slice().reverse()) { body.push(0x68); word(arg); }
    body.push(0xff, 0x15); word(pe.iat.get(name)); body.push(0xc3);
    assert(body.length <= 128);
    const codeBytes = Buffer.alloc(128, 0xcc); Buffer.from(body).copy(codeBytes); put(pc, codeBytes);
    e.invalidate_code_range(pc, 128);
    const expected = Buffer.alloc(4096, 0x7d); expected.writeUInt32LE(0, 2048); put(stackBase, expected);
    args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 2048 - args.length * 4 + i * 4));
    expected.writeUInt32LE(pc + body.length - 1, 2048 - args.length * 4 - 4);
    const saved = { ebx: 0x13572468, ebp: 0x24681357, esi: 0x35792468, edi: 0x46813579 };
    for (const [r, v] of Object.entries(saved)) e['set_' + r](v);
    e.clear_yield(); e.set_esp(stack); e.set_eip(pc);
    for (let n = 0; n < 64 && e.get_eip(); n++) e.run(128);
    assert.equal(e.get_eip(), 0, name + ' finite return');
    assert.equal(e.get_yield_reason(), 0, name + ' synchronous return');
    assert.equal(e.get_esp() >>> 0, stack + 4, name + ' exact stdcall cleanup');
    assert.deepEqual(bytes(stackBase, 4096), expected, name + ' entire stack');
    for (const [r, v] of Object.entries(saved)) assert.equal(e['get_' + r]() >>> 0, v, name + ' nonvolatile ' + r);
    assert.deepEqual(bytes(pc, 128), codeBytes, name + ' complete code guard');
    assert.deepEqual(bytes(decoy, 73), decoyBytes, name + ' independent allocation');
    for (const [p, b] of inputs) assert.deepEqual(bytes(p, 96), b, name + ' entire input');
    for (const [p, b, size] of [[count, countBefore, 4], [output, outputBefore, 1]]) {
      assert.deepEqual(bytes(p, 16), b.subarray(0, 16), name + ' output prefix');
      assert.deepEqual(bytes(p + 16 + size, 16), b.subarray(16 + size), name + ' output suffix');
    }
    if (name !== 'ReadFile' && name !== 'WriteFile') {
      assert.deepEqual(bytes(count, 36), countSnapshot, name + ' complete count allocation unchanged');
      assert.deepEqual(bytes(output, 33), outputSnapshot, name + ' complete read allocation unchanged');
    }
    assert.equal(e.guest_span_cursor_bytes(), 0, name + ' spans released');
    assert.equal(e.guest_span_overflow_count(), 0, name + ' no span overflow');
    calls++; return e.get_eax() >>> 0;
  }
  const attributes = expected => {
    const value = api('GetFileAttributesA', [file]);
    assert.notEqual(value, 0xffffffff, 'public file existence');
    assert.equal(value, expected, 'complete literal attribute mask');
    assert.equal(value & ~3, expected & ~3, 'all unrelated flags');
    observed.push(value);
  };
  let failure;
  try {
    assert.equal(api('GetFileAttributesA', [file]), 0xffffffff, 'owned name initially absent');
    handle = api('CreateFileA', [file, 0xc0000000, 0, 0, 1, 0x80, 0]);
    assert(handle && handle !== 0xffffffff); created = true;
    assert.notEqual(api('WriteFile', [handle, payload, 1, count + 16, 0]), 0);
    const written = Buffer.from(countBefore); written.writeUInt32LE(1, 16);
    assert.deepEqual(bytes(count, 36), written, 'one byte written and complete output');
    assert.equal(api('CloseHandle', [handle]), 1); handle = 0;
    original = api('GetFileAttributesA', [file]);
    assert.notEqual(original, 0xffffffff);
    // Explicit ARCHIVE baseline avoids inferring defaults from an implementation.
    assert.notEqual(api('SetFileAttributesA', [file, 0x20]), 0); attributes(0x20);
    for (const value of [0x21, 0x23, 0x22, 0x20]) {
      assert.notEqual(api('SetFileAttributesA', [file, value]), 0);
      attributes(value);
      assert.equal(value & ~3, 0x20, 'explicit ARCHIVE survives each toggle');
      assert.deepEqual(bytes(count, 36), written, 'attribute APIs have no count output');
      assert.deepEqual(bytes(output, 33), outputBefore, 'attribute APIs have no buffer output');
    }
    assert.notEqual(api('SetFileAttributesA', [file, original]), 0); attributes(original);
    handle = api('CreateFileA', [file, 0x80000000, 0, 0, 3, 0x80, 0]);
    assert(handle && handle !== 0xffffffff, 'public read open after restoration');
    assert.equal(api('GetFileSize', [handle, 0]), 1, 'tiny file size unchanged');
    put(count, countBefore);
    assert.notEqual(api('ReadFile', [handle, output + 16, 1, count + 16, 0]), 0);
    const read = Buffer.from(outputBefore); read[16] = 0x57;
    assert.deepEqual(bytes(output, 33), read, 'literal content and full read buffer');
    assert.deepEqual(bytes(count, 36), written, 'one byte read and full count buffer');
    assert.equal(api('CloseHandle', [handle]), 1); handle = 0;
  } catch (error) { failure = error; }
  finally {
    try {
      if (handle && handle !== 0xffffffff) assert.equal(api('CloseHandle', [handle]), 1);
      if (created) {
        assert.notEqual(api('SetFileAttributesA', [file, original ?? 0x80]), 0, 'restore before deletion');
        if (original !== undefined) attributes(original);
        assert.equal(api('DeleteFileA', [file]), 1);
        assert.equal(api('GetFileAttributesA', [file]), 0xffffffff, 'public cleanup existence check');
      }
      assert.equal([...vfs.handles.values()].filter(h => !h.closed).length, 0, 'no live file handles');
      assert.equal(vfs.files.has(filename), false, 'owned VFS entry removed');
    } catch (cleanupError) { if (failure) console.error('original failure:', failure); throw cleanupError; }
    finally { vfs.closeAllDiskHandles(); ctx.stopAudio?.(); for (const p of allocations.reverse()) e.guest_free(p); }
  }
  if (failure) throw failure;
  console.log(JSON.stringify({ passed: true, calls, observed, guards: true, stdcall: true,
    nonvolatiles: true, resourcesClosed: true, moduleSHA256: sha(wasm), fixtureSHA256: sha(image) }));
})().catch(error => { console.error(error); process.exitCode = 1; });
