#!/usr/bin/env node
'use strict';

// Windows98 guest USER compatibility: one public move-only SetWindowPos
// calls a size-only SetWindowPos on a same-parent sibling from CHANGING.
// Consume CHANGED; no extra WM_MOVE/WM_SIZE notification order is assumed.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const u32 = v => [v, v >>> 8, v >>> 16, v >>> 24].map(b => b & 255);

(async () => {
  const moduleBytes = process.argv[2] ? fs.readFileSync(process.argv[2])
    : require('./compile-src').compileSrcWasm();
  console.log('module SHA256=' + crypto.createHash('sha256').update(moduleBytes).digest('hex'));
  const { exports: e, memory, renderer } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(moduleBytes),
  });
  const fixture = makeFixture();
  new Uint8Array(memory.buffer).set(fixture, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(fixture.length))); e.set_api_log(0);
  const allocations = [], codeImages = [], guarded = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const raw = (p, n) => new Uint8Array(memory.buffer, e.guest_to_wasm(p) >>> 0, n);
  const wr = (p, v) => e.guest_write32(p, v >>> 0);
  const rd = p => e.guest_read32(p) >>> 0;
  const words = (p, n) => Array.from({ length: n }, (_, i) => rd(p + i * 4));
  function output(n) {
    const base = alloc(n + 64), p = base + 32;
    raw(base, n + 64).fill(0xa5); raw(p, n).fill(0);
    guarded.push([base, n]); return p;
  }
  function code(b) {
    const p = alloc(b.length); raw(p, b.length).set(b);
    codeImages.push([p, Buffer.from(b)]); return p;
  }
  function str(s) { const b = Buffer.from(s + '\0'), p = alloc(b.length); raw(p, b.length).set(b); return p; }
  const stackBase = alloc(16384), stack = stackBase + 12288;
  let calls = 0;
  function call(entry, args) {
    raw(stackBase, 16384).fill(0xa5);
    wr(stack, 0); args.forEach((v, i) => wr(stack + 4 + i * 4, v));
    const upper = Buffer.from(raw(stack, 4096));
    const saved = [0x1337abcd, 0x23456789, 0x3456789a, 0x456789ab];
    ['ebx', 'ebp', 'esi', 'edi'].forEach((r, i) => e['set_' + r](saved[i]));
    e.set_esp(stack); e.clear_yield(); e.set_eip(entry);
    for (let i = 0; i < 128 && e.get_eip(); i++) e.run(2048);
    assert.equal(e.get_eip(), 0, 'finite public x86 return');
    assert.equal(e.get_esp() >>> 0, stack + 4 + args.length * 4, 'stdcall ESP');
    assert.equal(e.get_sync_msg_depth(), 0, 'callback depth released');
    ['ebx', 'ebp', 'esi', 'edi'].forEach((r, i) => assert.equal(e['get_' + r]() >>> 0, saved[i], r));
    assert.deepEqual(Buffer.from(raw(stack, 4096)), upper, 'entire caller frame and upper guards');
    assert(raw(stackBase, 4096).every(b => b === 0xa5), 'lower stack perimeter');
    calls++; return e.get_eax() >>> 0;
  }
  const library = call(rd(iat('GetModuleHandleA')), [str('user32.dll')]); assert(library);
  const entries = {};
  for (const name of ['CreateWindowExA', 'SetWindowLongA', 'SetWindowPos', 'DestroyWindow',
    'IsWindow', 'IsWindowVisible', 'IsWindowEnabled', 'GetWindowLongA', 'GetParent',
    'GetWindow', 'SendMessageA', 'GetWindowRect', 'GetClientRect', 'SetFocus', 'GetFocus',
    'SetCapture', 'GetCapture', 'ReleaseCapture']) {
    entries[name] = call(rd(iat('GetProcAddress')), [library, str(name)]); assert(entries[name], name);
  }
  const api = (name, ...args) => call(entries[name], args);
  const quiet = code([0x31, 0xc0, 0xc2, 16, 0]);
  const klass = str('STATIC'), title = str('windowpos sibling 1337');
  const windows = [];
  function window(style, parent, x, y, w, h) {
    const hwnd = api('CreateWindowExA', 0, klass, title, style, x, y, w, h, parent, 0, 0x400000, 0);
    assert(hwnd); windows.push(hwnd); assert(api('SetWindowLongA', hwnd, -4, quiet)); return hwnd;
  }
  const parent = window(0x90000000, 0, 100, 80, 320, 240);
  const sibling = window(0x50000000, parent, 70, 20, 50, 25);
  const target = window(0x50000000, parent, 10, 12, 40, 30);
  const spectator = window(0x50000000, parent, 5, 100, 19, 17);
  api('SetWindowLongA', sibling, -21, 0x13572468);
  api('SetFocus', sibling); api('SetCapture', sibling);
  function state(h) {
    return [api('IsWindow', h), api('IsWindowVisible', h), api('IsWindowEnabled', h),
      api('GetWindowLongA', h, -16), api('GetWindowLongA', h, -4),
      api('GetWindowLongA', h, -21), api('GetParent', h), api('GetWindow', h, 2),
      api('GetWindow', h, 3)];
  }
  function rect(h, name) {
    const p = output(16); assert.notEqual(api(name, h, p), 0, name); return words(p, 4);
  }
  const stable = [parent, sibling, spectator].map(state);
  const targetInitial = rect(target, 'GetWindowRect');
  assert.deepEqual(targetInitial, [110, 92, 150, 122]);
  assert.deepEqual(rect(sibling, 'GetWindowRect'), [170, 100, 220, 125]);
  const record = output(176), duringOuter = output(16), duringSibling = output(16);
  // EBP anchors the callback frame across nested public stdcall dispatch.
  // Record all arguments, all 28 WINDOWPOS bytes before/after nesting, and
  // nested ESP/nonvolatiles plus all four guard words above the nested args.
  const body = [0x55, 0x89, 0xe5, 0xff, 0x05, ...u32(record)];
  const store = (opcode, p) => body.push(...opcode, ...u32(p));
  for (const [src, dst] of [[8, 4], [12, 8], [16, 12], [20, 16]]) {
    body.push(0x8b, 0x45, src); store([0xa3], record + dst);
  }
  function snapshot(dst) {
    body.push(0x8b, 0x4d, 20);
    for (let i = 0; i < 7; i++) { body.push(0x8b, 0x41, i * 4); store([0xa3], record + dst + i * 4); }
  }
  function invoke(address, args, result) {
    for (const a of args.slice().reverse()) body.push(0x68, ...u32(a));
    body.push(0xb8, ...u32(address), 0xff, 0xd0); store([0xa3], result);
  }
  snapshot(20);
  for (let i = 0; i < 4; i++) body.push(0x68, ...u32(0x6a5b4c3d));
  const registers = [[0x89, 0x25], [0x89, 0x1d], [0x89, 0x2d], [0x89, 0x35], [0x89, 0x3d]];
  registers.forEach((op, i) => store(op, record + 76 + i * 4));
  invoke(entries.SetWindowPos, [sibling, 0, 0, 0, 83, 47, 0x1e], record + 116);
  registers.forEach((op, i) => store(op, record + 96 + i * 4));
  for (let i = 0; i < 4; i++) { body.push(0x8b, 0x44, 0x24, i * 4); store([0xa3], record + 120 + i * 4); }
  body.push(0x83, 0xc4, 16);
  snapshot(48);
  invoke(entries.GetWindowRect, [target, duringOuter], record + 136);
  invoke(entries.GetWindowRect, [sibling, duringSibling], record + 140);
  for (const [src, dst] of [[8, 144], [12, 148], [16, 152], [20, 156]]) {
    body.push(0x8b, 0x45, src); store([0xa3], record + dst);
  }
  body.push(0x5d, 0x31, 0xc0, 0xc2, 16, 0);
  const proc = code([0x83, 0x7c, 0x24, 8, 0x46, 0x74, 5, 0x31, 0xc0, 0xc2, 16, 0, ...body]);
  assert(api('SetWindowLongA', target, -4, proc));
  const result = api('SetWindowPos', target, 0, 31, 37, 0, 0, 0x1d);
  const observed = words(record, 44);
  const finalRects = windows.map(h => [rect(h, 'GetWindowRect'), rect(h, 'GetClientRect')]);
  const after = [parent, sibling, spectator].map(state);
  const focus = api('GetFocus'), capture = api('GetCapture');
  assert.equal(api('SendMessageA', sibling, 0x400, 0, 0), 0, 'sibling procedure remains callable');
  // Cleanup before checking the transition oracle, including restored subclass.
  assert.equal(api('SetWindowLongA', target, -4, quiet), proc);
  assert(api('ReleaseCapture')); api('SetFocus', 0);
  for (const h of windows.slice().reverse()) assert(api('DestroyWindow', h));
  for (const h of windows) assert.equal(api('IsWindow', h), 0);
  assert.equal(Object.keys(renderer.windows).length, 0, 'renderer window resources released');
  assert.equal(e.get_main_hwnd(), 0); assert.equal(api('GetCapture'), 0); assert.equal(api('GetFocus'), 0);
  for (const [base, n] of guarded) {
    assert(raw(base, 32).every(b => b === 0xa5), 'full output prefix');
    assert(raw(base + 32 + n, 32).every(b => b === 0xa5), 'full output suffix');
  }
  for (const [p, b] of codeImages) assert.deepEqual(Buffer.from(raw(p, b.length)), b, 'all authored code unchanged');
  const during = [words(duringOuter, 4), words(duringSibling, 4)];
  for (const p of allocations.reverse()) e.guest_free(p);
  console.log(JSON.stringify({ result, observed, during, finalRects, stable, after, focus, capture,
    calls, cleanup: true, guards: true, unchangedCode: true }));
  assert.notEqual(result, 0, 'SetWindowPos documented success BOOL (not callback zero)');
  assert.equal(observed[0], 1, 'one outer changing callback');
  assert.deepEqual(observed.slice(1, 4), [target, 0x46, 0], 'callback hwnd/message/unused wParam');
  assert(observed[4], 'WINDOWPOS pointer');
  assert.deepEqual(observed.slice(5, 12), [target, 0, 31, 37, 0, 0, 0x1d]);
  assert.deepEqual(observed.slice(12, 19), observed.slice(5, 12), 'all outer proposal fields survive nesting');
  assert.deepEqual(observed.slice(24, 29), observed.slice(19, 24), 'nested ESP/EBX/EBP/ESI/EDI');
  assert.notEqual(observed[29], 0, 'nested SetWindowPos documented success BOOL');
  assert.deepEqual(observed.slice(30, 34), Array(4).fill(0x6a5b4c3d), 'entire nested upper guard');
  assert(observed[34] && observed[35], 'nested rectangle calls succeed');
  assert.deepEqual(observed.slice(36, 40), observed.slice(1, 5), 'entire callback frame unchanged');
  assert.deepEqual(observed.slice(40), [0, 0, 0, 0], 'unused record tail unchanged');
  assert.deepEqual(during, [[110, 92, 150, 122], [170, 100, 253, 147]],
    'nested resize completes while outer move remains pending');
  assert.deepEqual(finalRects, [
    [[100, 80, 420, 320], [0, 0, 320, 240]],
    [[170, 100, 253, 147], [0, 0, 83, 47]],
    [[131, 117, 171, 147], [0, 0, 40, 30]],
    [[105, 180, 124, 197], [0, 0, 19, 17]],
  ], 'literal final window screen/client rectangles for every window');
  assert.deepEqual(after, stable, 'parent/sibling/spectator lifetime, visibility, enabled, style, proc, userdata, parent, z-order');
  assert.equal(focus, sibling); assert.equal(capture, sibling);
  console.log('PASS one public SetWindowPos CHANGING sibling resize: literal rectangles, preserved state, BOOL, guarded ABI, cleanup');
})().catch(error => { console.error(error); process.exitCode = 1; });
