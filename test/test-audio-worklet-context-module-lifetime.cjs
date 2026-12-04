'use strict';
// Finite native-Promise fixtures against the production host/router/processor.
// Context-local registration is enforced by the mock, as in Web Audio.
const assert = require('node:assert/strict');
const { createWorkletRouter } = require('../lib/audio-worklet-host');
const { createAudioHost } = require('../lib/host-audio');
const { WineVoiceProcessor } = require('../lib/audio-voice-worklet');
const settle = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
const contexts = new Set();
class Context {
  constructor() {
    contexts.add(this);
    this.state = 'running'; this.currentTime = 0; this.sampleRate = 8192;
    this.destination = { context: this }; this.calls = 0; this.installed = false;
    this.gate = new Promise((resolve, reject) => { this.resolve = resolve; this.reject = reject; });
    this.audioWorklet = { addModule: () => {
      this.calls++;
      if (this.throwError) throw this.throwError;
      return this.gate.then(() => { this.installed = true; });
    } };
  }
  createGain() { return { context: this, gain: { value: 1 }, connect() {}, disconnect() {} }; }
  createStereoPanner() { return { context: this, pan: { value: 0 }, connect() {}, disconnect() {} }; }
  createBuffer(channels, length, rate) {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { duration: length / rate, getChannelData: c => data[c] };
  }
  createBufferSource() { return { playbackRate: { value: 1 }, connect() {}, disconnect() {}, start() {}, stop() {} }; }
}
const nodes = new Set();
class Worklet {
  constructor(ac, name, options) {
    assert.equal(name, 'wine-voice');
    assert(ac.installed, 'processor must be registered in this exact context');
    this.context = ac;
    this.processor = new WineVoiceProcessor({ processorOptions: { ...options.processorOptions, contextRate: 8192 } });
    nodes.add(this);
  }
  connect(target) { assert.equal(target.context, this.context); }
  disconnect() { nodes.delete(this); }
  render() {
    const left = new Float32Array(4), right = new Float32Array(4);
    return { live: this.processor.process([], [[left, right]]), left: [...left] };
  }
}
const saved = Object.getOwnPropertyDescriptor(globalThis, 'AudioWorkletNode');
globalThis.AudioWorkletNode = Worklet;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);
function fixture() {
  const router = createWorkletRouter({ maxVoices: 1, rpc: null });
  const memory = new SharedArrayBuffer(32768);
  new Uint8Array(memory).fill(160, 1024, 9216);
  const voices = [];
  const voice = () => { const v = { rate: 8192, channels: 1, bits: 8 }; voices.push(v); return v; };
  const route = (ac, v, loop = 1, mem = memory) => router.route({}, ac, v, mem, 1024, 8192, 0, loop);
  return { router, voice, route, cleanup() { for (const v of voices) router.release(v); } };
}
test('lazy gates and same-context deduplication', async f => {
  const ac = new Context(), v = f.voice();
  assert.equal(f.route(ac, v, 0), false);
  assert.equal(f.route(ac, v, 1, new ArrayBuffer(32768)), false);
  assert.equal(ac.calls, 0); assert.equal(f.router.controlBuffer, null);
  assert.equal(f.route(ac, v), false); assert.equal(f.route(ac, v), false);
  assert.equal(ac.calls, 1); assert.equal(f.router.activeSlots(), 0);
  ac.resolve(); await settle();
  assert.equal(f.route(ac, v), true); assert.equal(ac.calls, 1);
});
test('ready A cannot authorize unregistered B; release reuses slot and retires processor', async f => {
  const a = new Context(), b = new Context(), v = f.voice();
  f.route(a, v); a.resolve(); await settle(); assert.equal(f.route(a, v), true);
  const old = v.workletNode;
  assert.deepEqual(old.render(), { live: true, left: [.25, .25, .25, .25] });
  assert.equal(f.router.cursorOf(v), 4);
  f.router.release(v);
  const next = f.voice();
  assert.equal(f.route(b, next), false); assert.equal(b.calls, 1);
  assert.equal(f.router.moduleState, 'loading'); assert.equal(f.router.loadError, null);
  b.resolve(); await settle(); assert.equal(f.route(b, next), true);
  assert.equal(next.workletSlot, 0);
  assert.deepEqual(old.render(), { live: false, left: [0, 0, 0, 0] });
  assert.deepEqual(next.workletNode.render(), { live: true, left: [.25, .25, .25, .25] });
  assert.equal(f.router.cursorOf(next), 4);
  f.router.release(next); assert.equal(f.route(a, next), true); assert.equal(a.calls, 1);
});
for (const order of ['a-first', 'b-first']) {
  for (const aFails of [false, true]) for (const bFails of [false, true]) {
    test(`independent pending loads ${order} A=${aFails ? 'failed' : 'ready'} B=${bFails ? 'failed' : 'ready'}`, async f => {
      const a = new Context(), b = new Context(), ea = new Error('A'), eb = new Error('B');
      f.route(a, f.voice()); f.route(b, f.voice());
      assert.equal(a.calls, 1); assert.equal(b.calls, 1);
      const finishA = () => aFails ? a.reject(ea) : a.resolve();
      const finishB = () => bFails ? b.reject(eb) : b.resolve();
      if (order === 'a-first') {
        finishA(); await settle();
        assert.equal(f.router.moduleState, 'loading'); assert.equal(f.router.loadError, null);
        finishB();
      } else {
        finishB(); await settle(); finishA();
      }
      await settle();
      assert.equal(f.router.moduleState, bFails ? 'failed' : 'ready');
      assert.equal(f.router.loadError, bFails ? eb : null);
      // Selecting ready A again reuses its registration, without another load.
      if (!aFails) {
        assert.equal(f.router.ensureModule(a), 'ready'); assert.equal(a.calls, 1);
        assert.equal(f.router.loadError, null);
      }
    });
  }
}
test('synchronous throw stays local; same-context retry policy retained', async f => {
  const a = new Context(), b = new Context(), error = new Error('sync');
  a.throwError = error;
  assert.equal(f.route(a, f.voice()), false);
  assert.equal(f.router.moduleState, 'failed'); assert.equal(f.router.loadError, error);
  assert.equal(f.route(b, f.voice()), false);
  assert.equal(b.calls, 1); assert.equal(f.router.loadError, null);
  b.resolve(); await settle(); assert.equal(f.route(b, f.voice()), true);
  delete a.throwError;
  assert.equal(f.router.ensureModule(a), 'loading'); assert.equal(a.calls, 2);
  assert.equal(f.router.loadError, null);
  a.resolve(); await settle(); assert.equal(f.router.moduleState, 'ready');
});
test('actual host retains router across closed-context adoption for new voice', async f => {
  const a = new Context(), b = new Context(), memory = new SharedArrayBuffer(32768);
  const ctx = { _audioCtx: a, sharedAudio: {}, getMemory: () => memory, audioClockMs: () => 0 };
  const { imports: host } = createAudioHost(ctx, { profileNow: () => 0, profileEvent() {}, getHost: () => host });
  try {
    const first = host.voice_open(8192, 1, 8);
    host.voice_play_ring(first, 1024, 8192, 0, 1);
    const router = ctx.sharedAudio.voiceWorkletRouter;
    a.resolve(); await settle(); host.voice_play_ring(first, 1024, 8192, 0, 1);
    assert(ctx._voices._map[first].workletNode);
    host.voice_close(first); a.state = 'closed'; ctx._audioCtx = b;
    const second = host.voice_open(8192, 1, 8);
    assert.equal(ctx._voices._ac, b); assert.equal(ctx.sharedAudio.voiceWorkletRouter, router);
    host.voice_play_ring(second, 1024, 8192, 0, 1);
    assert.equal(b.calls, 1); assert(ctx._voices._map[second].currentSrc);
    b.resolve(); await settle(); host.voice_play_ring(second, 1024, 8192, 0, 1);
    assert.equal(ctx._voices._map[second].workletNode.context, b);
    host.voice_close(second); assert.equal(router.activeSlots(), 0);
  } finally { ctx.stopAudio(); }
});
(async () => {
  let failures = 0;
  try {
    for (const [name, fn] of tests) {
      const f = fixture();
      try { await fn(f); console.log(`PASS ${name}`); }
      catch (error) { failures++; console.error(`FAIL ${name}: ${error.stack}`); }
      finally {
        f.cleanup();
        for (const ac of contexts) ac.resolve();
        await settle(); contexts.clear();
      }
    }
    assert.equal(nodes.size, 0, 'all constructed worklets disconnected');
    console.log(`${tests.length - failures}/${tests.length} passed`);
    if (failures) process.exitCode = 1;
  } finally {
    if (saved) Object.defineProperty(globalThis, 'AudioWorkletNode', saved);
    else delete globalThis.AudioWorkletNode;
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
