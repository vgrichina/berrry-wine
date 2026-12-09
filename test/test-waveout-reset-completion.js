#!/usr/bin/env node
'use strict';

// Windows 98 emulator compatibility: public WinMM thunks execute as x86.
// No device: a deterministic AudioContext and manually dispatched late timers.
// Contract: https://learn.microsoft.com/en-us/windows/win32/api/mmeapi/nf-mmeapi-waveoutreset
// https://learn.microsoft.com/en-us/windows/win32/multimedia/wom-done
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

class Node {
  connect(n) { return n; }
  disconnect() {}
}
class ClockContext {
  constructor() {
    this.currentTime = 8;
    this.state = 'running';
    this.destination = new Node();
    this.started = [];
  }
  createGain() { const n = new Node(); n.gain = { value: 1 }; return n; }
  createStereoPanner() { const n = new Node(); n.pan = { value: 0 }; return n; }
  createDynamicsCompressor() { return new Node(); }
  createBuffer(channels, length, sampleRate) {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { length, sampleRate, duration: length / sampleRate, getChannelData: i => data[i] };
  }
  createBufferSource() {
    const n = new Node(); n.playbackRate = { value: 1 };
    n.start = (at, offset = 0) => { n.at = at; n.offset = offset; this.started.push(n); };
    n.stop = () => { n.stopped = true; };
    return n;
  }
}

async function run() {
  const saved = { AudioContext: globalThis.AudioContext, window: globalThis.window,
    setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout };
  const timers = new Map(); let nextTimer = 1, publicCalls = 0;
  globalThis.AudioContext = ClockContext;
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
  let close;
  try {
    const { exports: e, memory, hostCtx: ctx } = await bootRenderHarness({ fonts: 'none', width: 8, height: 8 });
    globalThis.setTimeout = fn => { const id = nextTimer++; timers.set(id, fn); return id; };
    globalThis.clearTimeout = id => timers.delete(id);
    const mem = new Uint8Array(memory.buffer), dv = new DataView(memory.buffer);
    const fixture = makeFixture(); mem.set(fixture, e.get_staging());
    assert.ok(checkLoadPeEntry(e.load_pe(fixture.length))); e.set_api_log(0);
    const wa = p => e.guest_to_wasm(p) >>> 0;
    const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert.ok(p); return p; };
    const text = s => { const b = Buffer.from(s + '\0'), p = alloc(b.length); mem.set(b, wa(p)); return p; };
    const stack = alloc(65536) + 65520;
    function call(p, args) {
      e.set_esp(stack); e.call_func(p, ...Array.from({ length: 4 }, (_, i) => args[i] || 0));
      const sp = e.get_esp() >>> 0;
      for (let i = 4; i < args.length; i++) dv.setUint32(wa(sp + 4 * (i + 1)), args[i] >>> 0, true);
      for (let n = 0; n < 1000 && e.get_eip(); n++) { e.run(100); assert.equal(e.get_yield_reason(), 0); }
      assert.equal(e.get_eip(), 0, 'finite public x86 call');
      assert.equal(e.get_esp() >>> 0, sp + 4 * (args.length + 1), 'stdcall cleanup');
      publicCalls++;
      return e.get_eax() >>> 0;
    }
    const winmm = call(dv.getUint32(wa(iat('LoadLibraryA')), true), [text('winmm.dll')]);
    const apis = {};
    for (const name of ['waveOutOpen', 'waveOutPrepareHeader', 'waveOutWrite', 'waveOutReset',
      'waveOutGetPosition', 'waveOutUnprepareHeader', 'waveOutClose']) {
      apis[name] = call(dv.getUint32(wa(iat('GetProcAddress')), true), [winmm, text(name)]);
      assert.ok(apis[name], name);
    }
    const api = (name, args) => assert.equal(call(apis[name], args), 0, name);
    const fmt = alloc(32), out = alloc(4), info = alloc(12), pcm = alloc(32);
    // PCM mono8, 8192 Hz: binary-exact sample deadlines, 32 literal bytes.
    mem.set(Buffer.from('010001000020000000200000010008000000', 'hex'), wa(fmt));
    const samples = [0, 32, 64, 96, 128, 160, 192, 224, 255, 224, 192, 160, 128, 96, 64, 32,
      16, 48, 80, 112, 144, 176, 208, 240, 240, 208, 176, 144, 112, 80, 48, 16];
    mem.set(samples, wa(pcm));
    const headers = [alloc(32), alloc(32)], hwnd = 0x1234;
    e.test_wnd_table_set(hwnd, 0xffff0001);
    const messages = () => Array.from({ length: e.get_post_queue_count() }, (_, i) =>
      [0, 1, 2, 3].map(j => e.post_queue_peek(i, j) >>> 0));
    const flags = () => headers.map(p => e.guest_read32(p + 16) >>> 0);
    const pump = () => {
      const pending = Array.from(timers.values()); timers.clear();
      for (const fn of pending) fn();
      ctx.pumpAudioCompletions();
    };
    api('waveOutOpen', [out, 0xffffffff, fmt, hwnd, 0, 0x10000]);
    const handle = e.guest_read32(out) >>> 0, ac = ctx._voices._ac;
    close = () => api('waveOutClose', [handle]);
    ctx.audioClockMs = () => ac.currentTime * 1000;
    const position = () => {
      e.guest_write32(info, 4); // TIME_BYTES
      api('waveOutGetPosition', [handle, info, 12]);
      assert.equal(e.guest_read32(info), 4);
      return e.guest_read32(info + 4) >>> 0;
    };
    for (let i = 0; i < 2; i++) {
      e.guest_write32(headers[i], pcm + i * 16);
      e.guest_write32(headers[i] + 4, 8);
      api('waveOutPrepareHeader', [handle, headers[i], 32]);
    }
    assert.deepEqual(flags(), [2, 2], 'both headers genuinely prepared by the API');
    e.set_post_queue_count(0); // discard WOM_OPEN
    for (const p of headers) api('waveOutWrite', [handle, p, 32]);
    ac.currentTime += 2 / 8192; pump();
    assert.equal(position(), 2, 'active playback has consumed part of the first buffer');
    assert.deepEqual(flags(), [18, 18], 'both buffers remain queued, neither is DONE');
    assert.deepEqual(messages(), []);
    assert.equal(ac.started.length, 2, 'two PCM sources scheduled');
    assert.deepEqual(Array.from(ac.started[0].buffer.getChannelData(0)), samples.slice(0, 8).map(x => (x - 128) / 128));
    assert.deepEqual(Array.from(ac.started[1].buffer.getChannelData(0)), samples.slice(16, 24).map(x => (x - 128) / 128));
    const staleTimers = Array.from(timers.values()), oldSources = ac.started.slice();
    assert.equal(staleTimers.length, 2, 'both submissions have live completion polls');
    assert.ok(oldSources.every(s => typeof s.onended === 'function'), 'both source endings can be delivered late');
    api('waveOutReset', [handle]);
    const done = headers.map(p => [hwnd, 0x3bd, handle, p]);
    assert.deepEqual(flags(), [3, 3], 'reset returns both prepared buffers DONE and out of queue');
    assert.deepEqual(messages(), done, 'exactly one WOM_DONE for each reset buffer');
    assert.equal(position(), 0);
    assert.ok(oldSources.every(s => s.stopped), 'reset stops both old sources');
    assert.equal(timers.size, 0, 'reset cancels old polls');
    // Reuse both prepared WAVEHDRs, with longer lengths to expose early old deadlines.
    e.set_post_queue_count(0);
    for (const p of headers) {
      e.guest_write32(p + 4, 16);
      api('waveOutWrite', [handle, p, 32]);
    }
    const stale = () => {
      for (const s of oldSources) s.onended();
      for (const fn of staleTimers) fn();
      pump();
    };
    ac.currentTime += 12 / 8192; stale();
    assert.deepEqual(flags(), [18, 18]); assert.deepEqual(messages(), [], 'old completion cannot return reused buffers early');
    ac.currentTime += 4 / 8192; stale();
    assert.deepEqual(flags(), [3, 18]); assert.deepEqual(messages(), done.slice(0, 1));
    ac.currentTime += 8 / 8192; stale();
    assert.deepEqual(flags(), [3, 18]); assert.deepEqual(messages(), done.slice(0, 1), 'old second completion cannot finish reused second header');
    ac.currentTime += 8 / 8192; stale();
    assert.deepEqual(flags(), [3, 3]); assert.deepEqual(messages(), done);
    ac.currentTime += 1; stale();
    assert.deepEqual(messages(), done, 'late timers and source endings cannot duplicate WOM_DONE');
    for (const p of headers) api('waveOutUnprepareHeader', [handle, p, 32]);
    assert.deepEqual(flags(), [1, 1]);
    close(); close = null;
    assert.equal(timers.size, 0, 'closed stream leaves no timer');
    console.log(JSON.stringify({ passed: true, publicCalls, resetBuffers: 2, reusedBuffers: 2,
      staleTimers: staleTimers.length, deviceRequired: false }));
  } finally {
    try { if (close) close(); } finally { timers.clear(); Object.assign(globalThis, saved); }
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
