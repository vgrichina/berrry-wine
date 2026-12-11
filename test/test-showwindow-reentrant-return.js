#!/usr/bin/env node
'use strict';

// Windows98 guest USER callback compatibility; no real input capture.
// Whole-module public API and authored stdcall guest callbacks. Each invocation
// owns its previous-visibility result across nested shows and destruction.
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
  const failures = [];
  let cases = 0;
  for (const visible of [false, true]) for (const reply of [0, 0x13572468])
    for (const mode of ['destroy', 'nested', 'mutate', 'survive']) {
      const name = JSON.stringify({ visible, reply, mode });
      const parent = window(0x90000000);
      const sibling = window(0x50000000, parent);
      const target = window((visible ? 0x50000000 : 0x40000000), parent);
      const inner = window((visible ? 0x40000000 : 0x50000000), parent);
      const originalSiblingStyle = api('GetWindowLongA', sibling, -16);
      const recordBase = alloc(128), record = recordBase + 16;
      raw(recordBase, 128).fill(0xa5); raw(record, 64).fill(0);
      function procedure(h, actions, countOffset, result) {
        const body = [0x55, 0x89, 0xe5, 0xff, 0x05, ...u32(record + countOffset)];
        for (const [entry, args, offset] of actions) {
          for (const a of args.slice().reverse()) body.push(0x68, ...u32(a));
          body.push(0xb8, ...u32(entries[entry]), 0xff, 0xd0, 0xa3, ...u32(record + offset));
        }
        body.push(0x5d, 0xb8, ...u32(result), 0xc2, 16, 0);
        // Ignore legitimate nested destruction/activation messages. Filter only
        // WM_SHOWWINDOW, with no change to dispatch or the destruction path.
        const p = code([0x83, 0x7c, 0x24, 8, 0x18, 0x74, 5,
          0x31, 0xc0, 0xc2, 16, 0, ...body]);
        assert(api('SetWindowLongA', h, -4, p));
      }
      if (mode === 'nested') procedure(inner, [
        ['DestroyWindow', [inner], 16], ['DestroyWindow', [target], 20],
      ], 4, reply);
      const actions = mode === 'nested' ? [['ShowWindow', [inner, visible ? 5 : 0], 8]]
        : mode === 'survive' ? [['IsWindow', [target], 12]]
        : mode === 'mutate' ? [['ShowWindow', [sibling, 0], 24], ['DestroyWindow', [target], 20]]
        : [['DestroyWindow', [target], 20]];
      procedure(target, actions, 0, reply);
      hostShows.length = 0;
      const result = api('ShowWindow', target, visible ? 0 : 5);
      const shows = hostShows.slice();
      const targetAlive = api('IsWindow', target);
      const innerAlive = api('IsWindow', inner);
      const siblingStyle = api('GetWindowLongA', sibling, -16);
      const siblingAlive = api('IsWindow', sibling);
      const siblingParent = api('GetParent', sibling);
      const siblingProc = api('GetWindowLongA', sibling, -4);
      const rec = Array.from({ length: 16 }, (_, i) => rd(record + i * 4));
      const targetHostGone = !renderer.windows[target];
      const guards = [...raw(recordBase, 16), ...raw(record + 64, 48)];
      // An independent subsequent call must use its own entry visibility.
      // Do this before assertions/cleanup even in FAIL-before runs.
      const next = window(0x50000000, parent);
      const nextResults = [api('ShowWindow', next, 0), api('ShowWindow', next, 5)];
      for (const h of [next, inner, target, sibling, parent])
        if (api('IsWindow', h)) assert(api('DestroyWindow', h));
      assert.equal(Object.keys(renderer.windows).length, 0, 'host lifetimes released');
      assert.equal(e.get_main_hwnd(), 0, 'main lifetime released');
      try {
        assert.equal(!!result, visible, 'outer entry visibility');
        assert.equal(rec[0], 1, 'one real outer WM_SHOWWINDOW');
        if (mode === 'nested') {
          assert.equal(rec[1], 1, 'one nested WM_SHOWWINDOW');
          assert.equal(!!rec[2], !visible, 'nested caller owns opposite entry visibility');
          assert.equal(rec[4], 1, 'inner destruction succeeded');
          assert.equal(innerAlive, 0);
        }
        if (mode === 'mutate') assert.notEqual(rec[6], 0, 'independent sibling prior visibility');
        if (mode !== 'survive') {
          assert.equal(rec[5], 1, 'target destruction succeeded');
          assert.equal(targetAlive, 0); assert(targetHostGone);
          assert.deepEqual(shows.filter(([h]) => h === target), [], 'no stale target host publication');
        } else {
          assert.equal(rec[3], 1); assert.equal(targetAlive, 1);
          assert.equal(shows.filter(([h]) => h === target).length, 1, 'normal host transition');
        }
        assert.equal(siblingAlive, 1); assert.equal(siblingParent, parent);
        assert.equal(siblingProc, quiet);
        assert.equal(siblingStyle, mode === 'mutate' ? (originalSiblingStyle & ~0x10000000) >>> 0 : originalSiblingStyle);
        assert.equal(!!nextResults[0], true); assert.equal(nextResults[1], 0);
        assert(guards.every(b => b === 0xa5), 'output perimeter');
        console.log('PASS ' + name);
      } catch (error) {
        failures.push(name + ': ' + error.message);
        console.log('FAIL ' + name + ': ' + error.message);
      }
      cases++;
    }
  assert(codeImages.every(([p, b]) => Buffer.from(raw(p, b.length)).equals(b)), 'all guest code unchanged');
  for (const p of allocations.reverse()) e.guest_free(p);
  console.log(JSON.stringify({ cases, failures, calls, cleanup: true }));
  assert.deepEqual(failures, []);
})().catch(error => { console.error(error); process.exitCode = 1; });
