#!/usr/bin/env node
'use strict';
// Waveaudio command-string endpoints, public compiled x86, authored 500ms PCM.
// https://learn.microsoft.com/en-us/windows/win32/multimedia/play
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

async function main() {
  const wasm = fs.readFileSync(require('node:path').join(__dirname,
    process.argv.includes('--compat') ? '../build/wine-assembly.compat.wasm' : '../build/wine-assembly.wasm'));
  const webAudio = process.argv.includes('--web-audio');
  let now = 1000;
  // Observe the real scheduler's Web Audio arguments without audio hardware.
  // Expected sample boundaries below are literal positions in the authored WAV.
  const starts = [];
  const node = () => ({ connect() {}, disconnect() {}, gain: { value: 1 } });
  const audio = {
    state: 'running', get currentTime() { return 10 + (now - 1000) / 1000; }, destination: node(),
    createGain: node,
    createBuffer(channels, length, sampleRate) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { length, sampleRate, numberOfChannels: channels, duration: length / sampleRate,
        getChannelData: channel => data[channel] };
    },
    createBufferSource() {
      return { ...node(), stop() {}, start(when, offset, duration) {
        starts.push({ when, offset, duration, buffer: this.buffer });
      } };
    },
    close() { this.state = 'closed'; },
  };
  const { exports: e, memory, hostCtx } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
    beforeInstantiate: ctx => {
      ctx.audioClockMs = () => now; ctx.guestNowMs = () => now;
      if (webAudio) ctx._audioCtx = audio;
    },
  });
  const allocations = [], entries = {}, watched = [];
  let kernel = 0, winmm = 0, opened = false, calls = 0, queries = 0, call, api;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const str = s => {
    const b = Buffer.from(s + '\0'), expected = Buffer.alloc(b.length + 32, 0xa5);
    b.copy(expected, 16); const p = alloc(expected.length); put(p, expected);
    watched.push({ p, expected }); return p + 16;
  };
  const vfs = hostCtx.vfs, file = vfs._resolvePath('endpoints1400.wav');
  const wave = Buffer.alloc(4044, 128);
  wave.write('RIFF', 0); wave.writeUInt32LE(4036, 4); wave.write('WAVEfmt ', 8);
  wave.writeUInt32LE(16, 16); wave.writeUInt16LE(1, 20); wave.writeUInt16LE(1, 22);
  wave.writeUInt32LE(8000, 24); wave.writeUInt32LE(8000, 28);
  wave.writeUInt16LE(1, 32); wave.writeUInt16LE(8, 34);
  wave.write('data', 36); wave.writeUInt32LE(4000, 40);
  const originalWave = Buffer.from(wave);
  const guards = () => {
    for (const b of watched) assert.deepEqual(bytes(b.p, b.expected.length), b.expected, 'full string/output allocation guards');
    assert.deepEqual(wave, originalWave, 'authored WAV unchanged');
  };
  try {
    const pe = makeFixture(); new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
    const stackBase = alloc(4096), stack = stackBase + 2048, pc = alloc(128);
    call = (entry, args) => {
      const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
      for (const v of args.slice().reverse()) { body.push(0x68); word(v); }
      body.push(0xba); word(entry); body.push(0xff, 0xd2, 0xc3); assert(body.length <= 128);
      const code = Buffer.alloc(128, 0x9b); Buffer.from(body).copy(code); put(pc, code);
      const expected = Buffer.alloc(4096, 0x6d); put(stackBase, expected);
      expected.writeUInt32LE(0, 2048); e.guest_write32(stack, 0);
      args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 2048 - args.length * 4 + i * 4));
      expected.writeUInt32LE(pc + body.length - 1, 2048 - args.length * 4 - 4);
      const saved = { ebx: 0x12345678, ebp: 0x456789ab, esi: 0x23456789, edi: 0x3456789a };
      for (const [reg, value] of Object.entries(saved)) e['set_' + reg](value);
      e.set_eax(0x81234567); e.set_esp(stack); e.clear_yield(); e.set_eip(pc);
      for (let n = 0; n < 64 && e.get_eip(); n++) {
        e.run(64);
        if (e.get_yield_reason()) {
          assert.equal(e.get_yield_reason(), 5, 'only DLL unload yield');
          const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
          assert(outcome && !outcome.terminal);
        }
      }
      assert.equal(e.get_eip(), 0, 'bounded compiled return');
      assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall argument cleanup');
      assert.deepEqual(bytes(stackBase, 4096), expected, 'complete stack guards');
      assert.deepEqual(bytes(pc, 128), code, 'complete code allocation');
      for (const [reg, value] of Object.entries(saved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
      assert.equal(e.guest_span_cursor_bytes(), 0); assert.equal(e.guest_span_overflow_count(), 0);
      calls++; return e.get_eax() >>> 0;
    };
    kernel = call(e.guest_read32(iat('LoadLibraryA')), [str('kernel32.dll')]); assert(kernel);
    winmm = call(e.guest_read32(iat('LoadLibraryA')), [str('winmm.dll')]); assert(winmm);
    api = (...args) => {
      if (!entries.string) entries.string = call(e.guest_read32(iat('GetProcAddress')), [winmm, str('mciSendStringA')]);
      assert(entries.string); return call(entries.string, args);
    };
    assert(!vfs.files.has(file)); vfs.files.set(file, { data: wave, attrs: 0x20 });
    const output = { p: alloc(64), expected: Buffer.alloc(64, 0xa5) }; watched.push(output);
    function command(text, wanted = null) {
      output.expected.fill(0xa5); put(output.p, output.expected);
      const rc = api(str(text), wanted === null ? 0 : output.p + 16, wanted === null ? 0 : 32, 0);
      if (text.startsWith('open ') && rc === 0) opened = true;
      if (text.startsWith('close ') && rc === 0) opened = false;
      if (wanted !== null) Buffer.from(wanted + '\0').copy(output.expected, 16);
      console.log(JSON.stringify({ command: text, rc, wanted, actual: bytes(output.p + 16, 32).toString('ascii').split('\0')[0], now }));
      guards(); assert.equal(rc, 0, 'MCIERR success');
    }
    function status(position, mode) {
      command('status endpoint1400 position', String(position)); queries++;
      command('status endpoint1400 mode', mode); queries++;
      command('status endpoint1400 length', '500'); queries++;
    }
    const pump = delta => { now += delta; hostCtx.pumpAudioCompletions(); guards(); };
    command('open endpoints1400.wav type waveaudio alias endpoint1400'); opened = true;
    command('set endpoint1400 time format milliseconds'); status(0, 'stopped');
    command('play endpoint1400 from 125 to 250'); status(125, 'playing');
    pump(124); status(249, 'playing');
    pump(1); status(250, 'stopped');
    pump(1000); status(250, 'stopped');
    // Omitted FROM uses the current stopped position.
    command('play endpoint1400 to 375'); status(250, 'playing');
    pump(62); command('pause endpoint1400'); status(312, 'paused');
    pump(1000); status(312, 'paused');
    command('resume endpoint1400'); pump(63); status(375, 'stopped');
    // Omitted TO resets the earlier stopping position to the full media end.
    command('play endpoint1400 from 400'); status(400, 'playing');
    pump(99); status(499, 'playing');
    pump(1001); status(500, 'stopped');
    command('play endpoint1400 from 500 to 500'); status(500, 'stopped');
    if (webAudio) {
      assert.deepEqual(starts.map(({ when, offset, duration }) => [when, offset, duration]), [
        [10, 0.125, 0.125], [11.125, 0.250, 0.125], [12.187, 0.312, 0.063], [12.250, 0.400, 0.100],
      ], 'exact source offsets and durations, including resume and no empty-range source');
      assert.deepEqual(starts.map(({ offset, duration, buffer }) =>
        [offset * buffer.sampleRate, duration * buffer.sampleRate, buffer.length]), [
        [1000, 1000, 4000], [2000, 1000, 4000], [2496, 504, 4000], [3200, 800, 4000],
      ], 'literal sample boundaries in the full decoded WAV');
    }
    command('close endpoint1400'); opened = false;
    console.log('PASS command-string FROM125/TO250, exact guest-clock stop250, omitted FROM250/TO375, omitted TO500');
  } finally {
    const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error); } };
    if (opened && api) clean(() => { assert.equal(api(str('close endpoint1400'), 0, 0, 0), 0); opened = false; });
    if (hostCtx._mci) {
      clean(() => assert.equal(hostCtx._mci.devices.size, 0));
      clean(() => assert.equal(hostCtx._mci.aliases.size, 0));
    }
    vfs.files.delete(file);
    for (const handle of [winmm, kernel]) if (handle) clean(() => assert.equal(call(e.guest_read32(iat('FreeLibrary')), [handle]), 1));
    for (const p of allocations.reverse()) clean(() => e.guest_free(p));
    vfs.closeAllDiskHandles(); if (hostCtx.stopAudio) hostCtx.stopAudio();
    assert.deepEqual(errors, [], 'all cleanup operations succeeded');
    console.log('cleanup PASS public close, maps, file, DLLs, guest allocations, spans');
  }
  console.log(JSON.stringify({ passed: true, calls, queries, fullGuards: true, stdcall: true,
    nonvolatiles: true, resourcesClosed: true, moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex') }));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
