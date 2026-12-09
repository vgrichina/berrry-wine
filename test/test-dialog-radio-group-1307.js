#!/usr/bin/env node
'use strict';
// Guest dialog radio-group compatibility for Windows 98 games.
// Authored compiled x86 calls public exports; no test-only handler wrappers.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const { exports: e, memory, hostCtx } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const allocations = [], windows = [], entries = {};
  let dll = 0, registered = false, calls = 0, queries = 0;
  let api, cls, call, guard = 0;
  const guardBytes = Buffer.from(Array.from({ length: 83 }, (_, i) => (0x39 + i * 19) & 255));
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const str = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
  try {
    const pe = makeFixture();
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)), 'authored PE process'); e.set_api_log(0);
    const stackBase = alloc(4096), stack = stackBase + 2048, pc = alloc(128);
    call = (entry, args, callback = false) => {
      const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
      for (const v of args.slice().reverse()) { body.push(0x68); word(v); }
      body.push(0xba); word(entry); body.push(0xff, 0xd2, 0xc3);
      assert(body.length <= 128); put(pc, body);
      const expected = Buffer.alloc(4096, 0x6d);
      put(stackBase, expected); expected.writeUInt32LE(0, 2048);
      args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 2048 - args.length * 4 + i * 4));
      expected.writeUInt32LE(pc + body.length - 1, 2048 - args.length * 4 - 4);
      e.guest_write32(stack, 0);
      const saved = { ebx: 0x12345678, ebp: 0x456789ab, esi: 0x23456789, edi: 0x3456789a };
      for (const [reg, value] of Object.entries(saved)) e['set_' + reg](value);
      e.set_eax(0x81234567); e.set_esp(stack); e.clear_yield(); e.set_eip(pc);
      for (let n = 0; n < 64 && e.get_eip(); n++) {
        e.run(64);
        if (e.get_yield_reason()) {
          assert.equal(e.get_yield_reason(), 5, 'only DLL unload yield');
          const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
          assert(outcome && !outcome.terminal, 'DLL unload serviced');
        }
      }
      assert.equal(e.get_eip(), 0, 'finite x86 return');
      assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall removes exactly all arguments');
      // Window callbacks legitimately use the stack below the original frame.
      if (callback) assert.deepEqual(bytes(stack, 2048), expected.subarray(2048), 'upper stack guards');
      else assert.deepEqual(bytes(stackBase, 4096), expected, 'complete call stack guards');
      for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
      assert.equal(e.guest_span_cursor_bytes(), 0, 'no retained spans');
      assert.equal(e.guest_span_overflow_count(), 0, 'no span overflow');
      if (guard) assert.deepEqual(bytes(guard, 83), guardBytes, 'entire unrelated allocation unchanged');
      calls++; return e.get_eax() >>> 0;
    };

    dll = call(e.guest_read32(iat('LoadLibraryA')), [str('user32.dll')]); assert(dll);
    api = (name, ...args) => {
      if (!entries[name]) {
        entries[name] = call(e.guest_read32(iat('GetProcAddress')),
          [dll, str(name)]);
        assert(entries[name], name + ' public export');
      }
      return call(entries[name], args, /^(CreateWindowExA|DestroyWindow)$/.test(name));
    };
    cls = str('DialogRadioGroup_1307'); const wc = alloc(40), wndproc = alloc(7);
    entries.DefWindowProcA = call(e.guest_read32(iat('GetProcAddress')), [dll, str('DefWindowProcA')]);
    assert(entries.DefWindowProcA);
    const jump = Buffer.from([0xb8, 0, 0, 0, 0, 0xff, 0xe0]);
    jump.writeUInt32LE(entries.DefWindowProcA, 1); put(wndproc, jump);
    put(wc, Buffer.alloc(40)); e.guest_write32(wc + 4, wndproc);
    e.guest_write32(wc + 16, 0x400000); e.guest_write32(wc + 36, cls);
    assert(api('RegisterClassA', wc)); registered = true;
    guard = alloc(83); put(guard, guardBytes);
    // BS_RADIOBUTTON (manual state) isolates CheckRadioButton's ID range
    // from automatic mouse/group selection behavior. All controls are authored.
    const parent = api('CreateWindowExA', 0, cls, str('radio parent'), 0x80000000,
      0, 0, 240, 160, 0, 0, 0x400000, 0);
    assert(parent); windows.push(parent);
    const ids = [13071, 13072, 13073, 13079];
    const controls = [];
    for (let i = 0; i < ids.length; i++) {
      const hwnd = api('CreateWindowExA', 0, str('BUTTON'), str('control ' + i),
        0x40000000 | (i === 3 ? 2 : 4), 8, 8 + i * 28, 140, 24,
        parent, ids[i], 0x400000, 0);
      assert(hwnd); windows.push(hwnd); controls.push(hwnd);
      assert.equal(api('GetParent', hwnd), parent, 'sibling parent');
      assert.equal(api('GetDlgItem', parent, ids[i]), hwnd, 'public authored ID lookup');
    }
    assert.equal(new Set(controls).size, 4, 'four distinct public HWNDs');
    const state = expected => {
      const actual = ids.map(id => api('IsDlgButtonChecked', parent, id));
      queries += ids.length;
      assert.deepEqual(actual, expected, 'all sibling check states through public API');
      // Independent public message readback also agrees with the dialog API.
      assert.deepEqual(controls.map(hwnd => api('SendMessageA', hwnd, 0xf0, 0, 0)), expected);
      console.log(JSON.stringify({ ids, checked: actual }));
    };
    state([0, 0, 0, 0]);
    for (const id of [ids[0], ids[2], ids[3]]) assert(api('CheckDlgButton', parent, id, 1));
    state([1, 0, 1, 1]);
    assert(api('CheckRadioButton', parent, ids[0], ids[2], ids[1]), 'public range selection succeeds');
    state([0, 1, 0, 1]);
    assert.deepEqual(bytes(guard, 83), guardBytes, 'all unrelated guards after selection');
    assert.equal(queries, 12);

  } finally {
    try {
      const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
      for (const hwnd of windows.reverse()) clean(() => {
        assert.equal(api('DestroyWindow', hwnd), 1); assert.equal(api('IsWindow', hwnd), 0);
      });
      if (registered) clean(() => assert.equal(api('UnregisterClassA', cls, 0x400000), 1));
      if (dll) clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')), [dll]), 1));
      guard = 0;
      for (const p of allocations.reverse()) clean(() => e.guest_free(p));
      assert.deepEqual(errors, [], 'all cleanup operations succeeded');
      assert.equal(e.guest_span_cursor_bytes(), 0, 'final spans closed');
      console.log('cleanup PASS windows/class/DLL/guest allocations');
    } finally { if (hostCtx.stopAudio) hostCtx.stopAudio(); }
  }
  console.log(JSON.stringify({ passed: true, calls, queries, fullQueryStackGuards: true,
    callbackUpperStackGuards: true, unrelatedGuardBytes: 83,
    stdcall: true, nonvolatiles: true, resourcesClosed: true,
    moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
