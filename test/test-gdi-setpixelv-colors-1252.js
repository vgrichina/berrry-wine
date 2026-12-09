#!/usr/bin/env node
'use strict';

// Windows 98 emulator compatibility: authored colors, CPU DIB bytes only.
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setpixelv
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm');
  const moduleSha256 = crypto.createHash('sha256').update(wasm).digest('hex');
  const { exports: e, memory, hostCtx } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  assert.equal(memory.buffer.byteLength, 512 * 1024 * 1024);
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const allocations = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const string = s => { const b = Buffer.from(s + '\0'), p = alloc(b.length); put(p, b); return p; };
  const stackBlock = alloc(4096), stack = stackBlock + 2048, code = alloc(128), entries = {};
  let calls = 0;
  function call(entry, args) {
    const body = [], dword = v => {
      const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b);
    };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    body.push(0xb8); dword(entry); body.push(0xff, 0xd0, 0xc3);
    assert(body.length <= 128); put(code, body);
    const expectedStack = Buffer.alloc(4096, 0xa5), argBase = 2048 - args.length * 4;
    expectedStack.writeUInt32LE(0, 2048);
    args.forEach((v, i) => expectedStack.writeUInt32LE(v >>> 0, argBase + i * 4));
    expectedStack.writeUInt32LE(code + body.length - 1, argBase - 4);
    put(stackBlock, Buffer.alloc(4096, 0xa5)); w(stack, 0);
    const saved = { ebx: 0x12345678, esi: 0x23456789, edi: 0x3456789a, ebp: 0x456789ab };
    for (const [reg, value] of Object.entries(saved)) e[`set_${reg}`](value);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 64 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(), 5, 'only expected DLL unload yield');
        const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
        assert(outcome && !outcome.terminal);
      }
    }
    assert.equal(e.get_eip(), 0, 'public x86 call returns within fixed budget');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall ESP');
    assert.deepEqual(bytes(stackBlock, 4096), expectedStack, 'whole stack, arguments and call return address');
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'no retained guest spans');
    calls++; return e.get_eax() >>> 0;
  }
  const dll = call(r(iat('LoadLibraryA')), [string('gdi32.dll')]); assert(dll);
  function api(name, ...args) {
    if (!entries[name]) {
      entries[name] = call(r(iat('GetProcAddress')), [dll, string(name)]); assert(entries[name], name);
    }
    return call(entries[name], args);
  }
  entries.SetPixelV = call(r(iat('GetProcAddress')), [dll, string('SetPixelV')]);
  assert(entries.SetPixelV, 'public SetPixelV export');
  const dc = api('CreateCompatibleDC', 0); assert(dc);
  const bmi = alloc(48), out = alloc(12);
  const bmiWords = [0x1234abcd, 40, 3, (-2) >>> 0, 1 | (24 << 16), 0, 0, 0, 0, 0, 0, 0xabcd1234];
  bmiWords.forEach((v, i) => w(bmi + i * 4, v));
  [0x1234abcd, 0xcccccccc, 0xabcd1234].forEach((v, i) => w(out + i * 4, v));
  const bitmap = api('CreateDIBSection', dc, bmi + 4, 0, out + 4, 0, 0); assert(bitmap);
  const bits = r(out + 4); assert(bits);
  const oldBitmap = api('SelectObject', dc, bitmap); assert(oldBitmap);
  assert.equal(api('SetViewportOrgEx', dc, 4, -2, 0), 1);
  assert.equal(api('SetWindowOrgEx', dc, -3, 5, 0), 1);
  // SelectClipRgn uses device coordinates. Logical (-6,8) maps to (1,1);
  // logical (-5,8) maps to (2,1), exactly on the excluded right clip edge.
  const clip = api('CreateRectRgn', 1, 1, 2, 2); assert(clip);
  assert.equal(api('SelectClipRgn', dc, clip), 2);
  assert.equal(api('DeleteObject', clip), 1);
  const initial = Buffer.from([
    0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0xa6,0xb7,0xc8,
    0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0xd9,0xea,0xfb,
  ]);
  const expected = Buffer.from([
    0x31,0x52,0x73, 0x31,0x52,0x73, 0x31,0x52,0x73, 0xa6,0xb7,0xc8,
    0x31,0x52,0x73, 0x93,0x4b,0x17, 0x31,0x52,0x73, 0xd9,0xea,0xfb,
  ]);
  put(bits, initial);
  const net = e.heap_stat(0) - e.heap_stat(1);
  assert.notEqual(api('SetPixelV', dc, -6, 8, 0x00934b17), 0, 'successful BOOL for asymmetric COLORREF');
  assert.deepEqual(bytes(bits, 24), expected, 'literal BGR triplet and all other bytes including row padding');
  assert.equal(api('SetPixelV', dc, -5, 8, 0x0026d85c), 0, 'FALSE at excluded clip edge');
  assert.deepEqual(bytes(bits, 24), expected, 'clipped write preserves the entire DIB');
  assert.equal(e.heap_stat(0) - e.heap_stat(1), net, 'pixel calls allocate no retained heap');
  assert.deepEqual(bmiWords.map((_, i) => r(bmi + i * 4)), bmiWords, 'complete BITMAPINFO and guards');
  assert.deepEqual([r(out), r(out + 4), r(out + 8)], [0x1234abcd, bits, 0xabcd1234], 'complete output pointer and guards');
  assert.equal(api('SelectClipRgn', dc, 0), 1);
  assert.equal(api('SelectObject', dc, oldBitmap), bitmap);
  assert.equal(api('DeleteObject', bitmap), 1);
  assert.equal(api('DeleteDC', dc), 1);
  assert.equal(call(r(iat('FreeLibrary')), [dll]), 1);
  for (const p of allocations.reverse()) e.guest_free(p);
  hostCtx.vfs?.closeAllDiskHandles(); hostCtx.stopAudio?.();
  console.log(JSON.stringify({ passed: true, moduleSha256, calls, pixelCalls: 2,
    dibBytes: 24, bpp: 24, changedBytes: 3, paddingBytes: 6, stdcall: true,
    fullStack: true, nonvolatileRegisters: true, resourcesClosed: true }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
