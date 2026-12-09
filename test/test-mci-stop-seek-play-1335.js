#!/usr/bin/env node
'use strict';
// One public MCI_COMMAND A waveaudio stop -> seek(250ms) -> play transition.
// MCI_PLAY without MCI_FROM starts at current position; no Windows/Wine oracle.
// https://learn.microsoft.com/en-us/windows/win32/multimedia/mci-play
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
  const allocations = [], entries = {};
  let dll = 0, winmm = 0, user = 0, hwnd = 0, id = 0, calls = 0, queries = 0, api, call;
  const vfs = hostCtx.vfs;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const str = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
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
    const file = vfs._resolvePath('transition1335.wav');
    assert(!vfs.files.has(file));
    const wave = Buffer.alloc(4044, 128);
    wave.write('RIFF', 0); wave.writeUInt32LE(4036, 4); wave.write('WAVEfmt ', 8);
    wave.writeUInt32LE(16, 16); wave.writeUInt16LE(1, 20); wave.writeUInt16LE(1, 22);
    wave.writeUInt32LE(8000, 24); wave.writeUInt32LE(8000, 28);
    wave.writeUInt16LE(1, 32); wave.writeUInt16LE(8, 34);
    wave.write('data', 36); wave.writeUInt32LE(4000, 40);
    const originalWave = Buffer.from(wave);
    vfs.files.set(file, { data: wave, attrs: 0x20 });
    const watched = [];
    function block(words) {
      const p = alloc(96), expected = Buffer.alloc(96, 0xa5);
      words.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 16 + 4 * i));
      put(p, expected); const b = { base: p, p: p + 16, expected };
      watched.push(b); return b;
    }
    function guards() {
      for (const b of watched) assert.deepEqual(bytes(b.base, 96), b.expected, 'full parameter/output guard allocation');
      assert.deepEqual(wave, originalWave, 'authored WAV unchanged');
    }
    const command = (op, flags, b, change) => {
      const rc = api('mciSendCommandA', id, op, flags, b ? b.p : 0);
      if (change) change();
      guards(); assert.equal(rc, 0, 'MCI command ' + op.toString(16));
    };
    hwnd = api('CreateWindowExA', 0, str('STATIC'), str('MCI transition'), 0,
      0, 0, 10, 10, 0, 0, 0, 0); assert(hwnd);
    const open = block([0, 0, str('waveaudio'), str('transition1335.wav'), 0]);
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
    const play = block([hwnd, 0x77777777, 0x66666666]);
    const stop = block([0]); const seek = block([0, 250]);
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
    command(0x806, 1, play); pump(125); status(2, 125); status(4, 526); notify(null);
    command(0x808, 0, stop); status(4, 525); notify(4); notify(null);
    command(0x807, 8, seek); status(2, 250); status(4, 525); status(1, 500);
    // Do not request another notify. Any late message now belongs to retired play.
    pump(37); status(2, 250); notify(null);
    command(0x806, 0, play);
    status(2, 250); status(4, 526); status(1, 500);
    pump(125); status(2, 375); status(4, 526); notify(null);
    pump(124); status(2, 499); status(4, 526); notify(null);
    // At exactly the remaining media duration the position reaches length.
    // Completion mode is checked well past the existing host clock grace;
    // this fixture makes no completion-latency claim.
    pump(1); status(2, 500); status(1, 500); notify(null);
    pump(1000); status(2, 500); status(4, 525); notify(null);
    command(0x804, 0, stop); id = 0;
    console.log('PASS one stop -> seek250 -> play without FROM: 250/375/499/500ms, old notify ABORTED once');
  } finally {
    const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
    if (id && api) clean(() => { assert.equal(api('mciSendCommandA', id, 0x804, 0, 0), 0); id = 0; });
    if (hwnd && api) clean(() => assert.equal(api('DestroyWindow', hwnd), 1));
    if (hostCtx._mci) {
      clean(() => assert.equal(hostCtx._mci.devices.size, 0));
      clean(() => assert.equal(hostCtx._mci.aliases.size, 0));
    }
    vfs.files.delete(vfs._resolvePath('transition1335.wav'));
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
// Small production-import control for boxes where a fresh compiled guest is
// unavailable. The default public x86 fixture above remains the ABI regression.
async function hostOnly() {
  const { createAudioHost } = require('../lib/host-audio');
  for (const webAudio of [false, true]) {
    let now = 1000, host, id = 0;
    const memory = new ArrayBuffer(4096), bytes = new Uint8Array(memory), dv = new DataView(memory);
    const write = (p, s) => { bytes.set(Buffer.from(s + '\0'), p); return p; };
    const read = p => { let s = ''; while (bytes[p]) s += String.fromCharCode(bytes[p++]); return s; };
    const wave = Buffer.alloc(4044, 128);
    wave.write('RIFF', 0); wave.writeUInt32LE(4036, 4); wave.write('WAVEfmt ', 8);
    wave.writeUInt32LE(16, 16); wave.writeUInt16LE(1, 20); wave.writeUInt16LE(1, 22);
    wave.writeUInt32LE(8000, 24); wave.writeUInt32LE(8000, 28);
    wave.writeUInt16LE(1, 32); wave.writeUInt16LE(8, 34);
    wave.write('data', 36); wave.writeUInt32LE(4000, 40);
    const waveHash = crypto.createHash('sha256').update(wave).digest('hex');
    const posted = [], sources = [], timers = new Map(); let nextTimer = 1;
    const timerDeps = {
      setTimeout(fn) { const key = nextTimer++; timers.set(key, fn); return key; },
      clearTimeout(key) { timers.delete(key); },
      setInterval(fn) { const key = nextTimer++; timers.set(key, fn); return key; },
      clearInterval(key) { timers.delete(key); },
    };
    const node = () => ({ connect(n) { return n; }, disconnect() {} });
    const ac = {
      state: 'running', sampleRate: 8000, destination: node(),
      get currentTime() { return now / 1000; },
      createGain() { return Object.assign(node(), { gain: { value: 1 } }); },
      createBuffer(channels, frames, rate) {
        assert.deepEqual([channels, frames, rate], [1, 4000, 8000]);
        return { duration: frames / rate, getChannelData: () => new Float32Array(frames) };
      },
      createBufferSource() {
        const source = Object.assign(node(), { starts: [], stops: [],
          start(...args) { this.starts.push(args); }, stop(...args) { this.stops.push(args); } });
        sources.push(source); return source;
      },
    };
    const ctx = { getMemory: () => memory, audioClockMs: () => now };
    const audio = createAudioHost(ctx, {
      readStr: read, readStrW: read,
      readVfsFile: name => name === 'transition1335.wav' ? wave : null,
      readVfsFileAsync: () => Promise.resolve(null), profileNow: () => 0, profileEvent() {},
      timers: timerDeps, getHost: () => host,
    });
    host = { ...audio.imports, post_window_message: (...args) => { posted.push(args); return 1; } };
    if (webAudio) { ctx._voices._ac = ac; ctx._audioCtx = ac; }
    const command = (op, flags = 0, p = 0) => assert.equal(host.mci_command(id, op, flags, p), 0);
    const status = (item, expected) => {
      bytes.fill(0xa5, 768, 864); dv.setUint32(792, item, true);
      const wanted = Buffer.from(bytes.slice(768, 864)); wanted.writeUInt32LE(expected, 20);
      command(0x814, 0x100, 784);
      assert.deepEqual(Buffer.from(bytes.slice(768, 864)), wanted, `host status ${item} expected ${expected}`);
    };
    const pump = delta => { now += delta; audio.pumpWaveOutCompletions(); };
    const string = s => assert.equal(host.mci_string(write(1024, s), 0, 0), 0, s);
    try {
      id = host.mci_open(write(256, 'waveaudio'), write(288, 'transition1335.wav'), 0x2000);
      assert(id > 0);
      bytes.fill(0x6d, 512, 608); dv.setUint32(528, 0x1234, true);
      const parameters = Buffer.from(bytes.slice(512, 608));
      command(0x806, 1, 528); pump(125); status(2, 125);
      const retired = webAudio ? sources.at(-1) : null;
      command(0x808); status(4, 525);
      assert.deepEqual(posted, [[0x1234, 0x3b9, 4, id]], 'old play aborted exactly once');
      if (retired) { assert.equal(retired.onended, null); assert.equal(retired.stops.length, 1); }
      dv.setUint32(644, 250, true); command(0x807, 8, 640);
      status(2, 250); status(4, 525); status(1, 500);
      pump(37); status(2, 250);
      command(0x806, 0, 528); status(2, 250); status(4, 526);
      if (webAudio) assert.deepEqual(sources.at(-1).starts, [[1.162, 0.25, 0.25]], 'decoded source starts at seek for remaining duration');
      pump(125); status(2, 375); pump(124); status(2, 499);
      pump(1); status(2, 500); status(1, 500);
      pump(1000); status(2, 500); status(4, 525);
      assert.deepEqual(posted, [[0x1234, 0x3b9, 4, id]], 'no late success or duplicate abort');
      assert.deepEqual(Buffer.from(bytes.slice(512, 608)), parameters, 'all play parameter guards unchanged');
      // Disjoint paused-seek and string endpoint/alias controls on the same host.
      command(0x808); command(0x806); pump(125); command(0x809);
      dv.setUint32(644, 250, true); command(0x807, 8, 640);
      pump(37); status(2, 250); status(4, 525);
      command(0x855); pump(125); status(2, 375);
      command(0x804); id = 0;
      string('open transition1335.wav type waveaudio alias Score1335');
      string('play sCoRe1335 from 125 to 375'); pump(125); // range and case-insensitive alias
      id = ctx._mci.aliases.get('Score1335'); status(2, 250); status(1, 500);
      string('pause SCORE1335'); pump(37); status(2, 250);
      string('resume score1335'); pump(125); status(2, 375); status(4, 525);
      string('close sCoRe1335'); id = 0;
      string('open transition1335.wav type waveaudio alias Score1335');
      string('close SCORE1335');
      assert.equal(crypto.createHash('sha256').update(wave).digest('hex'), waveHash, 'authored WAV unchanged');
      console.log(`PASS production host stopped seek250 -> play0; paused seek, range, alias controls; WebAudio=${webAudio}`);
    } finally {
      if (id) command(0x804);
      ctx.stopAudio();
      assert.equal(ctx._mci.devices.size, 0); assert.equal(ctx._mci.aliases.size, 0);
      assert.equal(timers.size, 0, 'all owned timers released');
    }
  }
}
(process.argv.includes('--host-only') ? hostOnly() : main())
  .catch(error => { console.error(error.stack || error); process.exitCode = 1; });
