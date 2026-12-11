#!/usr/bin/env node
'use strict';

// Windows98 guest USER callback compatibility; no real input capture.
// One visible child is destroyed synchronously by WM_SHOWWINDOW(SW_HIDE).
// No order is imposed on the nested destruction notifications.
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
  const hostShows = [];
  const { exports: e, memory, renderer } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(moduleBytes),
    extraHostOverrides: { show_window: (h, cmd) => {
      hostShows.push([h >>> 0, cmd]); return renderer.showWindow(h, cmd);
    } },
  });
  const fixture = makeFixture();
  new Uint8Array(memory.buffer).set(fixture, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(fixture.length))); e.set_api_log(0);
  const allocations = [], codeImages = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const raw = (p, n) => new Uint8Array(memory.buffer, e.guest_to_wasm(p) >>> 0, n);
  const wr = (p, v) => e.guest_write32(p, v >>> 0);
  const rd = p => e.guest_read32(p) >>> 0;
  function code(bytes) {
    const p = alloc(bytes.length); raw(p, bytes.length).set(bytes);
    codeImages.push([p, Buffer.from(bytes)]); return p;
  }
  function str(s) { const b = Buffer.from(s + '\0'), p = alloc(b.length); raw(p, b.length).set(b); return p; }
  const stackBase = alloc(16384), stack = stackBase + 12288;
  let calls = 0;
  function call(entry, args) {
    raw(stackBase, 16384).fill(0xa5);
    wr(stack, 0); args.forEach((v, i) => wr(stack + 4 + i * 4, v));
    const top = Buffer.from(raw(stack, 4096));
    const saved = [0x1329abcd, 0x23456789, 0x3456789a, 0x456789ab];
    ['ebx', 'ebp', 'esi', 'edi'].forEach((r, i) => e['set_' + r](saved[i]));
    e.set_esp(stack); e.clear_yield(); e.set_eip(entry);
    for (let i = 0; i < 128 && e.get_eip(); i++) e.run(2048);
    assert.equal(e.get_eip(), 0, 'finite public x86 return');
    assert.equal(e.get_esp() >>> 0, stack + 4 + args.length * 4, 'stdcall ESP');
    assert.equal(e.get_sync_msg_depth(), 0, 'nested callbacks unwound');
    ['ebx', 'ebp', 'esi', 'edi'].forEach((r, i) => assert.equal(e['get_' + r]() >>> 0, saved[i], r));
    assert.deepEqual(Buffer.from(raw(stack, 4096)), top, 'entire caller frame and upper guards');
    assert(raw(stackBase, 4096).every(b => b === 0xa5), 'lower stack perimeter');
    calls++; return e.get_eax() >>> 0;
  }
  // GetModuleHandle borrows USER; it does not incur FreeLibrary debt.
  const library = call(rd(iat('GetModuleHandleA')), [str('user32.dll')]); assert(library);
  const entries = {};
  for (const name of ['CreateWindowExA', 'SetWindowLongA', 'ShowWindow', 'DestroyWindow',
    'IsWindow', 'IsWindowVisible', 'IsWindowEnabled', 'GetWindowLongA', 'GetParent', 'SendMessageA']) {
    entries[name] = call(rd(iat('GetProcAddress')), [library, str(name)]); assert(entries[name], name);
  }
  const api = (name, ...args) => call(entries[name], args);
  const quiet = code([0x31, 0xc0, 0xc2, 16, 0]);
  const klass = str('STATIC'), title = str('show lifetime 1329');
  function window(style, parent = 0) {
    const h = api('CreateWindowExA', 0, klass, title, style, 0, 0, 16, 16, parent, 0, 0x400000, 0);
    assert(h); assert(api('SetWindowLongA', h, -4, quiet)); return h;
  }
  const parent = window(0x90000000), sibling = window(0x50000000, parent), target = window(0x50000000, parent);
  assert.equal(api('IsWindowVisible', target), 1);
  assert.equal(api('GetParent', target), parent);
  const siblingStyle = api('GetWindowLongA', sibling, -16), siblingProc = api('GetWindowLongA', sibling, -4);
  const recordBase = alloc(128), record = recordBase + 16;
  raw(recordBase, 128).fill(0xa5); raw(record, 40).fill(0);
  // Record all four message arguments. Count callbacks only AFTER the nested
  // DestroyWindow returned, allowing its legitimate nested notifications.
  const body = [0x55, 0x89, 0xe5, 0xff, 0x05, ...u32(record)];
  for (const [src, dst] of [[8, 4], [12, 8], [16, 12], [20, 16]])
    body.push(0x8b, 0x45, src, 0xa3, ...u32(record + dst));
  function invoke(address, args, output) {
    for (const a of args.slice().reverse()) body.push(0x68, ...u32(a));
    body.push(0xb8, ...u32(address), 0xff, 0xd0, 0xa3, ...u32(output));
  }
  invoke(entries.DestroyWindow, [target], record + 20);
  invoke(entries.IsWindow, [target], record + 24);
  invoke(entries.IsWindow, [sibling], record + 28);
  body.push(0xc7, 0x05, ...u32(record + 32), ...u32(1), 0x5d, 0x31, 0xc0, 0xc2, 16, 0);
  const proc = code([
    0x83, 0x3d, ...u32(record + 32), 0, 0x74, 6, 0xff, 0x05, ...u32(record + 36),
    0x83, 0x7c, 0x24, 8, 0x18, 0x74, 5, 0x31, 0xc0, 0xc2, 16, 0, ...body,
  ]);
  assert(api('SetWindowLongA', target, -4, proc));
  hostShows.length = 0;
  const result = api('ShowWindow', target, 0); // SW_HIDE, prior WS_VISIBLE.
  const observed = Array.from({ length: 10 }, (_, i) => rd(record + i * 4));
  const after = {
    target: api('IsWindow', target), sibling: api('IsWindow', sibling),
    visible: api('IsWindowVisible', sibling), enabled: api('IsWindowEnabled', sibling),
    style: api('GetWindowLongA', sibling, -16), proc: api('GetWindowLongA', sibling, -4),
    parent: api('GetParent', sibling), reply: api('SendMessageA', sibling, 0x400, 0, 0),
  };
  const staleHostShows = hostShows.filter(([h]) => h === target);
  const targetHostGone = !renderer.windows[target];
  // Collect behavior first and clean up before asserting the return value.
  if (after.target) assert(api('DestroyWindow', target));
  assert(api('DestroyWindow', sibling)); assert(api('DestroyWindow', parent));
  for (const h of [target, sibling, parent]) assert.equal(api('IsWindow', h), 0);
  assert.equal(Object.keys(renderer.windows).length, 0, 'host windows released');
  assert.equal(e.get_main_hwnd(), 0, 'main lifetime released');
  const guards = [...raw(recordBase, 16), ...raw(record + 40, 72)];
  const unchangedCode = codeImages.every(([p, b]) => Buffer.from(raw(p, b.length)).equals(b));
  for (const p of allocations.reverse()) e.guest_free(p);
  console.log(JSON.stringify({ result, observed, after, staleHostShows, targetHostGone,
    calls, cleanup: true, guards: guards.every(b => b === 0xa5), unchangedCode }));
  assert.notEqual(result, 0, 'prior visible BOOL survives zero callback LRESULT and target destruction');
  assert.deepEqual(observed, [1, target, 0x18, 0, 0, 1, 0, 1, 1, 0], 'entire callback record');
  assert.deepEqual(after, { target: 0, sibling: 1, visible: 1, enabled: 1,
    style: siblingStyle, proc: siblingProc, parent, reply: 0 });
  assert.deepEqual(staleHostShows, [], 'no host show/hide on destroyed target');
  assert(targetHostGone, 'destroyed target absent from renderer');
  assert(guards.every(b => b === 0xa5), 'entire 88-byte output perimeter');
  assert(unchangedCode, 'all authored x86 code unchanged');
  console.log('PASS one WM_SHOWWINDOW SW_HIDE self-destroy: prior visibility, sibling, no stale callbacks/host show, ABI, guards, cleanup');
})().catch(error => { console.error(error); process.exitCode = 1; });
