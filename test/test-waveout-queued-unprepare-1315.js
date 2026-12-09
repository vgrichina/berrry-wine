#!/usr/bin/env node
'use strict';

// Windows 98 emulator WinMM compatibility; authored PCM and a frozen audio
// clock. No sound device, real timers, game media, or wall-clock oracle.
// https://learn.microsoft.com/en-us/windows/win32/api/mmeapi/nf-mmeapi-waveoutunprepareheader
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

class AudioNode {
  connect(n) { return n; }
  disconnect() {}
}
class FrozenAudioContext {
  constructor() {
    this.currentTime = 8; this.state = 'running';
    this.destination = new AudioNode(); this.started = [];
  }
  createGain() { const n = new AudioNode(); n.gain = { value: 1 }; return n; }
  createStereoPanner() { const n = new AudioNode(); n.pan = { value: 0 }; return n; }
  createDynamicsCompressor() { return new AudioNode(); }
  createBuffer(channels, length, sampleRate) {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { length, sampleRate, duration: length / sampleRate, getChannelData: i => data[i] };
  }
  createBufferSource() {
    const n = new AudioNode(); n.playbackRate = { value: 1 };
    n.start = () => this.started.push(n);
    n.stop = () => { n.stopped = true; };
    return n;
  }
}

async function run() {
  const saved = { AudioContext: globalThis.AudioContext, window: globalThis.window,
    setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout };
  const timers = new Map(); let serial = 0, calls = 0, cleanup;
  globalThis.AudioContext = FrozenAudioContext;
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
  try {
    const { exports: e, memory, hostCtx: ctx } = await bootRenderHarness({ fonts: 'none', width: 8, height: 8 });
    globalThis.setTimeout = fn => { timers.set(++serial, fn); return serial; };
    globalThis.clearTimeout = id => timers.delete(id);
    const mem = new Uint8Array(memory.buffer), dv = new DataView(memory.buffer);
    const fixture = makeFixture(); mem.set(fixture, e.get_staging());
    assert.ok(checkLoadPeEntry(e.load_pe(fixture.length))); e.set_api_log(0);
    const wa = p => e.guest_to_wasm(p) >>> 0;
    const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert.ok(p); return p; };
    const bytes = (p, n) => Buffer.from(mem.slice(wa(p), wa(p) + n));
    const text = s => { const b = Buffer.from(s + '\0'), p = alloc(b.length); mem.set(b, wa(p)); return p; };
    const stack = alloc(4096) + 4000;
    function call(p, args) {
      e.set_esp(stack); e.call_func(p, ...Array.from({ length: 4 }, (_, i) => args[i] || 0));
      const sp = e.get_esp() >>> 0;
      const preserved = [e.get_ebx(), e.get_ebp(), e.get_esi(), e.get_edi()];
      for (let i = 4; i < args.length; i++) dv.setUint32(wa(sp + 4 * (i + 1)), args[i] >>> 0, true);
      const frame = bytes(sp, 4 * (args.length + 1));
      for (let n = 0; n < 1000 && e.get_eip(); n++) { e.run(100); assert.equal(e.get_yield_reason(), 0); }
      assert.equal(e.get_eip(), 0, 'finite public x86 call');
      assert.equal(e.get_esp() >>> 0, sp + frame.length, 'stdcall stack cleanup');
      assert.deepEqual(bytes(sp, frame.length), frame, 'call frame unchanged');
      assert.deepEqual([e.get_ebx(), e.get_ebp(), e.get_esi(), e.get_edi()], preserved, 'callee-saved registers');
      calls++; return e.get_eax() >>> 0;
    }
    const winmm = call(dv.getUint32(wa(iat('LoadLibraryA')), true), [text('winmm.dll')]);
    const apis = {};
    for (const name of ['waveOutOpen', 'waveOutPrepareHeader', 'waveOutWrite',
      'waveOutUnprepareHeader', 'waveOutReset', 'waveOutClose']) {
      apis[name] = call(dv.getUint32(wa(iat('GetProcAddress')), true), [winmm, text(name)]);
      assert.ok(apis[name], name);
    }
    const api = (name, args) => call(apis[name], args);
    const fmt = alloc(32), outGuard = alloc(20), out = outGuard + 8;
    const guard = alloc(64), hdr = guard + 16, pcmGuard = alloc(32), pcm = pcmGuard + 8;
    mem.set(Buffer.from('010001000020000000200000010008000000', 'hex'), wa(fmt));
    const format = bytes(fmt, 32);
    mem.fill(0xa6, wa(outGuard), wa(outGuard) + 20);
    mem.fill(0xc7, wa(guard), wa(guard) + 64);
    mem.fill(0xd8, wa(pcmGuard), wa(pcmGuard) + 32);
    mem.set([0, 32, 64, 96, 128, 160, 192, 255], wa(pcm));
    mem.fill(0, wa(hdr), wa(hdr) + 32);
    e.guest_write32(hdr, pcm); e.guest_write32(hdr + 4, 8);
    e.guest_write32(hdr + 12, 0x13572468);
    const pcmExpected = bytes(pcmGuard, 32);
    const hwnd = 0x1234; e.test_wnd_table_set(hwnd, 0xffff0001);
    const messages = () => Array.from({ length: e.get_post_queue_count() }, (_, i) =>
      [0, 1, 2, 3].map(j => e.post_queue_peek(i, j) >>> 0));
    assert.equal(api('waveOutOpen', [out, 0xffffffff, fmt, hwnd, 0, 0x10000]), 0);
    const handle = e.guest_read32(out) >>> 0, ac = ctx._voices._ac;
    cleanup = () => { api('waveOutReset', [handle]); api('waveOutClose', [handle]); };
    ctx.audioClockMs = () => ac.currentTime * 1000;
    const outExpected = Buffer.alloc(20, 0xa6); outExpected.writeUInt32LE(handle, 8);
    assert.deepEqual(bytes(outGuard, 20), outExpected, 'open output guards');
    assert.equal(api('waveOutPrepareHeader', [handle, hdr, 32]), 0);
    assert.equal(e.guest_read32(hdr + 16), 2);
    e.set_post_queue_count(0);
    assert.equal(api('waveOutWrite', [handle, hdr, 32]), 0);
    assert.equal(e.guest_read32(hdr + 16), 18, 'prepared and genuinely queued');
    const queued = bytes(guard, 64), voice = ctx._voices._map[handle];
    const source = ac.started[0], buffer = source.buffer;
    assert.equal(ac.started.length, 1); assert.equal(voice.sources.size, 1);
    assert.equal(timers.size, 1);
    assert.deepEqual(Array.from(buffer.getChannelData(0)), [-1, -.75, -.5, -.25, 0, .25, .5, 127 / 128]);
    const submissions = Array.from(ctx.waveScheduledHeaders.get(handle).entries());
    const pending = Array.from(timers.entries()), voiceTimers = Array.from(voice.timers);
    const chunks = voice.streamChunks.slice();
    const result = api('waveOutUnprepareHeader', [handle, hdr, 32]);
    // Keep diagnostics together so the parent records both the return defect
    // and the destructive header change before cleanup, without skipping it.
    const observed = { result, flags: e.guest_read32(hdr + 16) >>> 0,
      headerUnchanged: bytes(guard, 64).equals(queued) };
    console.log(JSON.stringify({ queuedUnprepare: observed }));
    assert.deepEqual(observed, { result: 33, flags: 18, headerUnchanged: true }, 'WAVERR_STILLPLAYING preserves the entire queued header and guards');
    assert.deepEqual(bytes(pcmGuard, 32), pcmExpected);
    assert.deepEqual(bytes(fmt, 32), format); assert.deepEqual(bytes(outGuard, 20), outExpected);
    assert.equal(ctx._voices._map[handle], voice); assert.equal(source.buffer, buffer);
    assert.deepEqual(voice.streamChunks, chunks, 'queued decoded PCM retained');
    assert.equal(source.stopped, undefined); assert.equal(voice.sources.size, 1);
    assert.deepEqual(Array.from(voice.timers), voiceTimers);
    assert.deepEqual(Array.from(timers.entries()), pending);
    assert.deepEqual(Array.from(ctx.waveScheduledHeaders.get(handle).entries()), submissions);
    assert.deepEqual(messages(), [], 'failed unprepare posts no completion');
    assert.equal(api('waveOutReset', [handle]), 0);
    const reset = Buffer.from(queued); reset.writeUInt32LE(3, 32);
    assert.deepEqual(bytes(guard, 64), reset, 'reset changes only dwFlags to PREPARED|DONE');
    assert.deepEqual(messages(), [[hwnd, 0x3bd, handle, hdr]], 'reset returns the same header exactly once');
    assert.equal(source.stopped, true); assert.equal(voice.streamChunks.length, 0);
    assert.equal(voice.sources.size, 0); assert.equal(voice.timers.size, 0);
    assert.equal(timers.size, 0); assert.equal(ctx.waveScheduledHeaders.has(handle), false);
    assert.equal(api('waveOutUnprepareHeader', [handle, hdr, 32]), 0);
    const unprepared = Buffer.from(reset); unprepared.writeUInt32LE(1, 32);
    assert.deepEqual(bytes(guard, 64), unprepared, 'unprepare changes only dwFlags after reset');
    assert.deepEqual(bytes(pcmGuard, 32), pcmExpected);
    assert.deepEqual(bytes(fmt, 32), format); assert.deepEqual(bytes(outGuard, 20), outExpected);
    assert.deepEqual(messages(), [[hwnd, 0x3bd, handle, hdr]]);
    assert.equal(api('waveOutClose', [handle]), 0); cleanup = null;
    assert.equal(ctx._voices._map[handle], undefined); assert.equal(timers.size, 0);
    console.log(JSON.stringify({ passed: true, publicCalls: calls, queuedBuffers: 1, deviceRequired: false }));
  } finally {
    try { if (cleanup) cleanup(); } finally { timers.clear(); Object.assign(globalThis, saved); }
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
