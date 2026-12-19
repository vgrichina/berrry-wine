#!/usr/bin/env node
'use strict';
// Public USER32 calls from authored x86; no game inputs are required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const { checkLoadPeEntry } = require('../lib/process-boot');

async function main() {
  const module = new WebAssembly.Module(fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm')));
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none', prebuiltModule: module });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length)));
  e.set_api_log(0);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); return p; };
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const text = (s, wide = false) => { const b = Buffer.from(s + '\0', wide ? 'utf16le' : 'latin1'), p = alloc(b.length); put(p, b); return p; };
  const stack = alloc(4096) + 2048, pc = alloc(128), entries = {};
  let calls = 0;
  function call(entry, args) {
    const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
    for (const v of args.slice().reverse()) { body.push(0x68); word(v); }
    body.push(0xba); word(entry); body.push(0xff, 0xd2, 0xc3); put(pc, body);
    const saved = { ebx: 0x12345678, ebp: 0x456789ab, esi: 0x23456789, edi: 0x3456789a };
    for (const [r, v] of Object.entries(saved)) e['set_' + r](v);
    e.guest_write32(stack, 0); e.set_esp(stack); e.clear_yield(); e.set_eip(pc);
    for (let n = 0; n < 64 && e.get_eip(); n++) e.run(64);
    assert.equal(e.get_eip(), 0, 'bounded ordinary x86 return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall stack');
    for (const [r, v] of Object.entries(saved)) assert.equal(e['get_' + r]() >>> 0, v, r);
    calls++; return e.get_eax() >>> 0;
  }
  const user32 = call(e.guest_read32(iat('GetModuleHandleA')), [text('USER32.DLL')]);
  assert(user32);
  function api(name, ...args) {
    if (!entries[name]) entries[name] = call(e.guest_read32(iat('GetProcAddress')), [user32, text(name)]);
    assert(entries[name], name); return call(entries[name], args);
  }
  // Microsoft documents #32770 as the system dialog class, DefDlgProc as
  // its window procedure, and DLGWINDOWEXTRA (30) as its extra bytes.
  // https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-defdlgproca
  // https://learn.microsoft.com/en-us/windows/win32/winmsg/about-window-classes
  let dialogProc;
  for (const name of ['GetClassInfoA', 'GetClassInfoW', 'GetClassInfoExA', 'GetClassInfoExW']) {
    const ex = name.includes('Ex'), wide = name.endsWith('W'), size = ex ? 48 : 40, shift = ex ? 4 : 0;
    for (const cls of [0x8002, text('#32770', wide)]) {
      const area = alloc(size + 16), out = area + 8;
      put(area, Buffer.alloc(size + 16, 0xa5));
      assert.equal(api(name, 0, cls, out), 1, name + ' system dialog query');
      assert.deepEqual(read(area, 8), Buffer.alloc(8, 0xa5));
      assert.deepEqual(read(out + size, 8), Buffer.alloc(8, 0xa5));
      const result = read(out, size), proc = result.readUInt32LE(shift + 4);
      assert(proc, 'callable default dialog procedure');
      if (dialogProc === undefined) dialogProc = proc; else assert.equal(proc, dialogProc);
      assert.equal(result.readUInt32LE(shift + 12), 30, 'DLGWINDOWEXTRA');
      assert.equal(result.readUInt32LE(shift + 36), cls, 'caller class spelling');
      if (ex) assert.equal(result.readUInt32LE(0), 48);
    }
    for (const cls of [0x8003, text('#327700', wide), text('MissingDialogClass', wide)]) {
      const out = alloc(size); put(out, Buffer.alloc(size, 0xa5));
      assert.equal(api(name, 0, cls, out), 0, 'unknown class remains absent');
      assert.deepEqual(read(out, size), Buffer.alloc(size, 0xa5));
    }
  }
  // Superclass registration keeps the actual copied procedure and extra
  // bytes. Neither the system class nor the application's result is a stub.
  const wc = alloc(40), custom = text('AuthoredDialogSuperclass');
  assert.equal(api('GetClassInfoA', 0, 0x8002, wc), 1);
  e.guest_write32(wc + 36, custom);
  const atom = api('RegisterClassA', wc); assert(atom);
  const out = alloc(40); assert.equal(api('GetClassInfoA', 0, atom, out), 1);
  assert.equal(e.guest_read32(out + 4) >>> 0, dialogProc);
  assert.equal(e.guest_read32(out + 12), 30);
  const hwnd = api('CreateWindowExA', 0, custom, 0, 0, 0, 0, 40, 40, 0, 0, 0, 0);
  assert(hwnd, 'superclass creates a real window');
  const title = text('Default dialog processing'), buffer = alloc(64);
  assert.equal(api('CallWindowProcA', dialogProc, hwnd, 0x000c, 0, title), 1);
  assert.equal(api('GetWindowTextA', hwnd, buffer, 64), 25);
  assert.equal(read(buffer, 26).toString('latin1'), 'Default dialog processing\0');
  assert.equal(api('DestroyWindow', hwnd), 1);
  console.log(JSON.stringify({ result: 'PASS', calls, publicUSER32: true, atomAndNameAWEx: true, registration: true, defaultDialogProcessing: true }));
}
main().catch(e => { console.error(e); process.exitCode = 1; });
