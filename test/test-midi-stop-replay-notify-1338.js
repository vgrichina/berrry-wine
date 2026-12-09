#!/usr/bin/env node
'use strict';
// One public sequencer MCI_STOP -> replay notification lifetime transition.
// Guest clock fixture from test-mci-sequencer-notify.js; no AudioContext/timers.
// https://learn.microsoft.com/en-us/windows/win32/multimedia/mm-mcinotify
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  let now = 1000;
  const { exports: e, memory, hostCtx } = await bootRenderHarness({
    beforeInstantiate: ctx => { ctx.audioClockMs = () => now; ctx.guestNowMs = () => now; },
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
  });
  const allocations = [], entries = {}, strings = [];
  let dll = 0, winmm = 0, user = 0, hwnd = 0, id = 0, calls = 0, queries = 0, api, call;
  const vfs = hostCtx.vfs;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const str = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); strings.push([p, b]); return p; };
  try {
    const pe = makeFixture();
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)), 'authored PE process'); e.set_api_log(0);
    const stackBase = alloc(4096), stack = stackBase + 2048, pc = alloc(128);
    call = (entry, args) => {
      const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
      for (const v of args.slice().reverse()) { body.push(0x68); word(v); }
      body.push(0xba); word(entry); body.push(0xff, 0xd2, 0xc3);
      assert(body.length <= 128);
      const codeExpected = Buffer.alloc(128, 0x9b); Buffer.from(body).copy(codeExpected); put(pc, codeExpected);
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
      assert.equal(e.get_eip(), 0, 'finite compiled x86 return');
      assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall removes exactly all arguments');
      assert.deepEqual(bytes(stackBase, 4096), expected, 'complete call stack guards');
      for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
      assert.equal(e.guest_span_cursor_bytes(), 0, 'no retained spans');
      assert.equal(e.guest_span_overflow_count(), 0, 'no span overflow');
      assert.deepEqual(bytes(pc, 128), codeExpected, 'entire compiled call allocation unchanged');
      calls++; return e.get_eax() >>> 0;
    };
    dll = call(e.guest_read32(iat('LoadLibraryA')), [str('kernel32.dll')]); assert(dll);
    winmm = call(e.guest_read32(iat('LoadLibraryA')), [str('winmm.dll')]); assert(winmm);
    user = call(e.guest_read32(iat('LoadLibraryA')), [str('user32.dll')]); assert(user);
    api = (name, ...args) => {
      if (!entries[name]) {
        entries[name] = call(e.guest_read32(iat('GetProcAddress')),
          [name.startsWith('mci') ? winmm : user, str(name)]);
        assert(entries[name], name + ' public export');
      }
      return call(entries[name], args);
    };
    const file = vfs._resolvePath('replay1338.mid');
    assert(!vfs.files.has(file));
    // Format 0, 96 ticks/quarter, default 500000 us/quarter: 500 ms.
    // MTrk length is the actual twelve event bytes, including end-of-track.
    const score = Buffer.from([
      0x4d,0x54,0x68,0x64,0,0,0,6,0,0,0,1,0,96,
      0x4d,0x54,0x72,0x6b,0,0,0,12,
      0,0x90,60,100,96,0x80,60,0,0,0xff,0x2f,0,
    ]);
    const originalScore = Buffer.from(score);
    vfs.files.set(file, { data: score, attrs: 0x20 });
    const watched = [];
    function block(words) {
      const p = alloc(96), expected = Buffer.alloc(96, 0xa5);
      words.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 16 + 4 * i));
      put(p, expected); const b = { base: p, p: p + 16, expected };
      watched.push(b); return b;
    }
    function guards() {
      for (const b of watched) assert.deepEqual(bytes(b.base, 96), b.expected, 'full parameter/output guard allocation');
      for (const [p, b] of strings) assert.deepEqual(bytes(p, b.length), b, 'complete string input');
      assert.deepEqual(score, originalScore, 'authored SMF unchanged');
    }
    const command = (op, flags, b, change) => {
      const rc = api('mciSendCommandA', id, op, flags, b ? b.p : 0);
      if (change) change();
      guards(); assert.equal(rc, 0, 'MCI command ' + op.toString(16));
    };
    hwnd = api('CreateWindowExA', 0, str('STATIC'), str('MCI transition'), 0,
      0, 0, 10, 10, 0, 0, 0, 0); assert(hwnd);
    const open = block([0, 0, str('sequencer'), str('replay1338.mid'), 0]);
    command(0x803, 0x2200, open, () => {
      id = e.guest_read32(open.p + 4) >>> 0; assert(id);
      open.expected.writeUInt32LE(id, 20);
    });
    const set = block([0, 0, 0]); command(0x80d, 0x400, set);
    const statusBlock = block([0, 0xdeadbeef, 0, 0]);
    function status(item, wanted) {
      e.guest_write32(statusBlock.p + 8, item); statusBlock.expected.writeUInt32LE(item, 24);
      command(0x814, 0x100, statusBlock, () => {
        const actual = e.guest_read32(statusBlock.p + 4) >>> 0;
        console.log(JSON.stringify({ status: item, wanted, actual, guestClockMs: now }));
        statusBlock.expected.writeUInt32LE(wanted, 20);
      });
      queries++;
    }
    const play = block([hwnd, 0, 0]);
    const stop = block([0]);
    const message = block([]);
    const pump = delta => { now += delta; hostCtx.pumpAudioCompletions(); guards(); };
    function notify(reason) {
      const expected = Buffer.alloc(96, 0xa5); put(message.base, expected);
      const rc = api('PeekMessageA', message.p, hwnd, 0x3b9, 0x3b9, 1);
      if (reason !== null) [hwnd, 0x3b9, reason, id].forEach((v, i) => expected.writeUInt32LE(v, 16 + i * 4));
      if (reason !== null) [now, 0, 0].forEach((v, i) => expected.writeUInt32LE(v, 32 + i * 4));
      message.expected = expected; guards();
      assert.equal(rc, reason === null ? 0 : 1, 'exact notification availability');
    }
    status(1, 500); status(6, 0);
    command(0x806, 1, play); pump(250); status(2, 250); status(4, 526); notify(null);
    command(0x808, 0, stop); status(4, 525); notify(4); notify(null);
    // Replay the same open device immediately, with a new notify obligation.
    command(0x806, 1, play); status(2, 0); status(4, 526); notify(null);
    const device = [...hostCtx._mci.devices.values()][0];
    assert(device.smf && device.smf.duration === 0.5, 'valid authored score parsed');
    assert(!device.timer && !device.scheduler, 'existing guest-clock route has no wall timers');
    // 1650 is past the OLD play's 500ms score and existing 100ms grace,
    // but only 400ms into the replacement. No exact native deadline claim.
    pump(400); status(2, 400); status(4, 526); notify(null);
    pump(25); status(2, 425); status(4, 526); notify(null);
    // Deliberately pass the new end; positive control proves notify still works.
    pump(2000); status(2, 500); status(4, 525); notify(1); notify(null);
    pump(2000); status(2, 500); status(4, 525); notify(null);
    command(0x804, 0, stop); id = 0;
    console.log('PASS public MIDI stop250 -> replay: old horizon cannot stop/notify new play; ABORTED then SUCCESSFUL once');
  } finally {
    const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
    if (id && api) clean(() => { assert.equal(api('mciSendCommandA', id, 0x804, 0, 0), 0); id = 0; });
    if (hwnd && api) clean(() => assert.equal(api('DestroyWindow', hwnd), 1));
    if (hostCtx._mci) {
      clean(() => assert.equal(hostCtx._mci.devices.size, 0));
      clean(() => assert.equal(hostCtx._mci.aliases.size, 0));
    }
    vfs.files.delete(vfs._resolvePath('replay1338.mid'));
    for (const handle of [user, winmm, dll]) if (handle)
      clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')), [handle]), 1));
    for (const p of allocations.reverse()) clean(() => e.guest_free(p));
    vfs.closeAllDiskHandles(); if (hostCtx.stopAudio) hostCtx.stopAudio();
    assert.deepEqual(errors, [], 'all cleanup operations succeeded');
    assert.equal(e.guest_span_cursor_bytes(), 0);
    console.log('cleanup PASS public close, DestroyWindow, maps, file, DLLs, guest allocations, spans');
  }
  console.log(JSON.stringify({ passed: true, calls, queries, fullGuards: true,
    stdcall: true, nonvolatiles: true, resourcesClosed: true,
    moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
