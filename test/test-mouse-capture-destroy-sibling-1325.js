#!/usr/bin/env node
'use strict';

// Emulated Windows input for guest games; never captures host user input.
// WM_ENABLE is synchronous. DestroyWindow finishes BEFORE the sibling captures.
// No assertions about capture/destroy notification ordering, and no SetCapture
// from WM_CAPTURECHANGED (Microsoft explicitly advises against that).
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
  assert(checkLoadPeEntry(e.load_pe(fixture.length))); // Initialize the ordinary public thunk dispatcher.
  e.set_api_log(0);
  const allocations = [], immutable = [], windows = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const raw = (p, n) => new Uint8Array(memory.buffer, e.guest_to_wasm(p) >>> 0, n);
  const wr = (p, v) => e.guest_write32(p, v >>> 0);
  const rd = p => e.guest_read32(p) >>> 0;
  function input(bytes) {
    const p = alloc(bytes.length);
    raw(p, bytes.length).set(bytes); immutable.push([p, Buffer.from(bytes)]); return p;
  }
  const str = s => input(Buffer.from(s + '\0'));
  const stackBase = alloc(16384), stack = stackBase + 12288;
  const decoy = alloc(256); raw(decoy, 256).fill(0x6d);
  let calls = 0;
  function call(entry, args) {
    raw(stackBase, 16384).fill(0xa5);
    wr(stack, 0); args.forEach((v, i) => wr(stack + 4 + i * 4, v));
    const top = Buffer.from(raw(stack, 4096));
    const saved = [0x1325abcd, 0x23456789, 0x3456789a, 0x456789ab];
    ['ebx', 'ebp', 'esi', 'edi'].forEach((r, i) => e['set_' + r](saved[i]));
    e.set_esp(stack); e.clear_yield(); e.set_eip(entry);
    for (let i = 0; i < 128 && e.get_eip(); i++) e.run(2048);
    assert.equal(e.get_eip(), 0, 'finite public x86 return');
    assert.equal(e.get_esp() >>> 0, stack + 4 + args.length * 4, 'stdcall ESP');
    assert.equal(e.get_sync_msg_depth(), 0, 'nested callbacks unwound');
    ['ebx', 'ebp', 'esi', 'edi'].forEach((r, i) => assert.equal(e['get_' + r]() >>> 0, saved[i], r));
    assert.deepEqual(Buffer.from(raw(stack, 4096)), top, 'entire caller frame and upper guards');
    assert(raw(stackBase, 4096).every(b => b === 0xa5), 'lower stack perimeter');
    calls++;
    return e.get_eax() >>> 0;
  }
  const library = call(rd(iat('GetModuleHandleA')), [str('user32.dll')]); assert(library);
  const entries = {};
  for (const name of ['CreateWindowExA', 'SetWindowLongA', 'EnableWindow', 'DestroyWindow',
    'IsWindow', 'IsWindowEnabled', 'SetCapture', 'GetCapture', 'ReleaseCapture',
    'GetWindowLongA', 'GetParent', 'SendMessageA']) {
    entries[name] = call(rd(iat('GetProcAddress')), [library, str(name)]); assert(entries[name], name);
  }
  const api = (name, ...args) => call(entries[name], args);
  const quiet = input([0x31, 0xc0, 0xc2, 16, 0]);
  const klass = str('STATIC'), title = str('capture destruction sibling 1325');
  function window(style, parent = 0) {
    const h = api('CreateWindowExA', 4, klass, title, style, 0, 0, 16, 16, parent, 0, 0x400000, 0);
    assert(h); windows.push(h); assert(api('SetWindowLongA', h, -4, quiet)); return h;
  }
  let result, observed, after, baseline, recordBase, record, cleanup;
  try {
    const parent = window(0x90000000), sibling = window(0x50000000, parent);
    const target = window(0x58000000, parent); // WS_CHILD | WS_VISIBLE | WS_DISABLED
    assert.equal(api('GetParent', target), parent);
    assert.equal(api('GetParent', sibling), parent);
    baseline = { parent, sibling, target, style: api('GetWindowLongA', sibling, -16),
      proc: api('GetWindowLongA', sibling, -4) };
    assert.equal(api('IsWindowEnabled', target), 0);
    assert.equal(api('GetCapture'), 0);
    assert.equal(api('SetCapture', target), 0);
    assert.equal(api('GetCapture'), target);
    recordBase = alloc(160); record = recordBase + 32;
    raw(recordBase, 160).fill(0xa5); raw(record, 40).fill(0);
    // Only WM_ENABLE enters this body. Every nested destruction notification
    // returns zero. EBP retains the callback's original stdcall frame.
    const body = [0x55, 0x89, 0xe5, 0xff, 0x05, ...u32(record)];
    for (const [off, dst] of [[8, 4], [16, 8], [20, 12]]) {
      body.push(0x8b, 0x45, off, 0xa3, ...u32(record + dst));
    }
    function invoke(address, args, output) {
      for (const a of args.slice().reverse()) body.push(0x68, ...u32(a));
      body.push(0xb8, ...u32(address), 0xff, 0xd0, 0xa3, ...u32(output));
    }
    invoke(entries.DestroyWindow, [target], record + 16);
    invoke(entries.IsWindow, [target], record + 20);
    invoke(entries.GetCapture, [], record + 24);
    invoke(entries.SetCapture, [sibling], record + 28);
    invoke(entries.GetCapture, [], record + 32);
    invoke(entries.IsWindow, [sibling], record + 36);
    body.push(0x5d, 0x31, 0xc0, 0xc2, 16, 0);
    const proc = input([0x83, 0x7c, 0x24, 8, 10, 0x74, 5, 0x31, 0xc0, 0xc2, 16, 0, ...body]);
    assert(api('SetWindowLongA', target, -4, proc));
    result = api('EnableWindow', target, 1);
    observed = Array.from({ length: 10 }, (_, i) => rd(record + i * 4));
    after = { target: api('IsWindow', target), parent: api('IsWindow', parent),
      sibling: api('IsWindow', sibling), enabled: api('IsWindowEnabled', sibling),
      style: api('GetWindowLongA', sibling, -16), proc: api('GetWindowLongA', sibling, -4),
      parentOfSibling: api('GetParent', sibling), capture: api('GetCapture'),
      siblingReply: api('SendMessageA', sibling, 0x400, 0, 0) };
  } finally {
    // No OS/library acquisition: GetModuleHandle borrowed USER. Guest windows,
    // capture and allocations are retired even on a behavior assertion failure.
    const released = api('ReleaseCapture');
    for (const h of windows.slice().reverse()) if (api('IsWindow', h)) assert(api('DestroyWindow', h));
    cleanup = { released, capture: api('GetCapture'),
      windows: windows.map(h => api('IsWindow', h)), hostWindows: Object.keys(renderer.windows).length,
      main: e.get_main_hwnd() >>> 0 };
    const guards = recordBase === undefined || [...raw(recordBase, 32), ...raw(record + 40, 88)]
      .every(b => b === 0xa5);
    const inputsUnchanged = immutable.every(([p, b]) => Buffer.from(raw(p, b.length)).equals(b));
    const decoyUnchanged = raw(decoy, 256).every(b => b === 0x6d);
    for (const p of allocations.reverse()) e.guest_free(p);
    console.log(JSON.stringify({ result, observed, after, baseline, cleanup, calls,
      guards, inputsUnchanged, decoyUnchanged, allocationsFreed: allocations.length }));
    assert(guards, 'complete 120-byte output perimeter');
    assert(inputsUnchanged, 'all authored x86 code and API strings unchanged');
    assert(decoyUnchanged, 'entire unrelated allocation unchanged');
    assert.deepEqual(cleanup, { released: 1, capture: 0, windows: [0, 0, 0], hostWindows: 0, main: 0 });
  }
  assert.equal(result, 1, 'EnableWindow retains prior-disabled BOOL across destroyed callback owner');
  assert.deepEqual(observed, [1, baseline.target, 1, 0, 1, 0, 0, 0, baseline.sibling, 1],
    'complete callback output: destroy succeeds, dead owner has no capture, sibling gains capture');
  assert.deepEqual(after, { target: 0, parent: 1, sibling: 1, enabled: 1,
    style: baseline.style, proc: baseline.proc, parentOfSibling: baseline.parent,
    capture: baseline.sibling, siblingReply: 0 });
  console.log('PASS one WM_ENABLE destroy-then-capture sibling transition: API results, full guards, callee ABI, cleanup');
})().catch(error => { console.error(error); process.exitCode = 1; });
