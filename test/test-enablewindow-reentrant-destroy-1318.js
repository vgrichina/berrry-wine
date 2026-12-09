#!/usr/bin/env node
'use strict';

// Guest Windows 98 USER compatibility only; no host input is captured.
// EnableWindow returns the prior disabled state, independently of LRESULT:
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-enablewindow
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
  assert(checkLoadPeEntry(e.load_pe(fixture.length)));
  e.set_api_log(0);
  const allocations = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const raw = (p, n) => new Uint8Array(memory.buffer, e.guest_to_wasm(p) >>> 0, n);
  const wr = (p, v) => e.guest_write32(p, v >>> 0);
  const rd = p => e.guest_read32(p) >>> 0;
  const codeImages = [];
  function code(bytes) {
    const p = alloc(bytes.length);
    raw(p, bytes.length).set(bytes);
    codeImages.push([p, Buffer.from(bytes)]);
    return p;
  }
  function str(s) { const b = Buffer.from(s + '\0'); const p = alloc(b.length); raw(p, b.length).set(b); return p; }
  const stackBase = alloc(16384), stack = stackBase + 12288;
  let calls = 0;
  function call(entry, args) {
    raw(stackBase, 16384).fill(0xa5);
    wr(stack, 0); args.forEach((v, i) => wr(stack + 4 + i * 4, v));
    const top = Buffer.from(raw(stack, 4096));
    const saved = [0x1318abcd, 0x23456789, 0x3456789a, 0x456789ab];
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
  const libraryName = str('user32.dll');
  // Borrow the built-in USER module; GetModuleHandle creates no release debt.
  const library = call(rd(iat('GetModuleHandleA')), [libraryName]); assert(library);
  const entries = {};
  for (const name of ['CreateWindowExA', 'SetWindowLongA', 'EnableWindow', 'DestroyWindow',
    'IsWindow', 'IsWindowEnabled', 'SetFocus', 'GetFocus', 'SetCapture', 'GetCapture',
    'ReleaseCapture', 'GetWindowLongA', 'SendMessageA']) {
    entries[name] = call(rd(iat('GetProcAddress')), [library, str(name)]); assert(entries[name], name);
  }
  const api = (name, ...args) => call(entries[name], args);
  const quiet = code([0x31, 0xc0, 0xc2, 16, 0]);
  const klass = str('STATIC'), title = str('enable lifetime 1318');
  function window(style) {
    const h = api('CreateWindowExA', 0, klass, title, style, 0, 0, 16, 16, 0, 0, 0x400000, 0);
    assert(h); assert(api('SetWindowLongA', h, -4, quiet)); return h;
  }
  const sibling = window(0x90000000), target = window(0x98000000);
  const siblingStyle = api('GetWindowLongA', sibling, -16);
  const siblingProc = api('GetWindowLongA', sibling, -4);
  assert.equal(api('IsWindowEnabled', target), 0);
  api('SetFocus', target); // The disabled target is not required to gain focus.
  api('SetCapture', target);
  assert.equal(api('GetCapture'), target);
  const priorFocus = api('GetFocus');
  const recordBase = alloc(128), record = recordBase + 16;
  raw(recordBase, 128).fill(0xa5); raw(record, 32).fill(0);
  // Only WM_ENABLE enters this body. Nested destroy/focus/capture messages
  // return zero without recursion. Keep the original callback frame in EBP.
  const body = [0x55, 0x89, 0xe5,
    0xff, 0x05, ...u32(record),
    0x8b, 0x45, 16, 0xa3, ...u32(record + 4)]; // wParam
  function invoke(address, args, output) {
    for (const a of args.slice().reverse()) body.push(0x68, ...u32(a));
    body.push(0xb8, ...u32(address), 0xff, 0xd0, 0xa3, ...u32(output));
  }
  invoke(entries.SetFocus, [sibling], record + 8);
  invoke(entries.SetCapture, [sibling], record + 12);
  invoke(entries.DestroyWindow, [target], record + 16);
  invoke(entries.IsWindow, [target], record + 20);
  invoke(entries.GetFocus, [], record + 24);
  invoke(entries.GetCapture, [], record + 28);
  body.push(0x5d, 0x31, 0xc0, 0xc2, 16, 0);
  const proc = code([0x83, 0x7c, 0x24, 8, 10, 0x74, 5, 0x31, 0xc0, 0xc2, 16, 0, ...body]);
  assert(api('SetWindowLongA', target, -4, proc));
  const result = api('EnableWindow', target, 1);
  const observed = Array.from({ length: 8 }, (_, i) => rd(record + i * 4));
  // Collect before assertions so a behavior failure still performs cleanup.
  const after = {
    target: api('IsWindow', target), sibling: api('IsWindow', sibling),
    enabled: api('IsWindowEnabled', sibling), style: api('GetWindowLongA', sibling, -16),
    proc: api('GetWindowLongA', sibling, -4), focus: api('GetFocus'), capture: api('GetCapture'),
    siblingReply: api('SendMessageA', sibling, 0x400, 0, 0),
  };
  api('ReleaseCapture'); api('SetFocus', 0);
  if (after.target) assert(api('DestroyWindow', target));
  assert(api('DestroyWindow', sibling));
  assert.equal(api('IsWindow', target), 0); assert.equal(api('IsWindow', sibling), 0);
  assert.equal(api('GetFocus'), 0); assert.equal(api('GetCapture'), 0);
  assert.equal(Object.keys(renderer.windows).length, 0, 'host window cleanup');
  assert.equal(e.get_main_hwnd(), 0, 'main lifetime cleanup');
  const guards = [...raw(recordBase, 16), ...raw(record + 32, 80)];
  const unchangedCode = codeImages.every(([p, b]) => Buffer.from(raw(p, b.length)).equals(b));
  for (const p of allocations.reverse()) e.guest_free(p);
  console.log(JSON.stringify({ result, observed, after, calls, cleanup: true, guards: guards.every(b => b === 0xa5), unchangedCode }));
  assert.equal(result, 1, 'prior disabled BOOL survives zero callback LRESULT and target destruction');
  assert.deepEqual(observed, [1, 1, priorFocus, target, 1, 0, sibling, sibling],
    'complete callback output: one enable, previous owners, successful destroy, dead target and replacement owners');
  assert.deepEqual(after, { target: 0, sibling: 1, enabled: 1, style: siblingStyle, proc: siblingProc,
    focus: sibling, capture: sibling, siblingReply: 0 });
  assert(guards.every(b => b === 0xa5), 'complete 96-byte output perimeter');
  assert(unchangedCode, 'all authored x86 code unchanged');
  console.log('PASS one WM_ENABLE self-destroy transition: prior-state BOOL, sibling focus/capture, ABI, guards, cleanup');
})().catch(error => { console.error(error); process.exitCode = 1; });
