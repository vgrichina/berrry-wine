'use strict';
// Real DirectSound host/router/processor, finite controlled Web Audio graph.
// No AudioContext device, timers, guest execution or browser audibility claim.
const assert = require('node:assert/strict');
const { createWorkletRouter, DESC, FLAGS } = require('../lib/audio-worklet-host');
const { WineVoiceProcessor } = require('../lib/audio-voice-worklet');
const { createAudioHost } = require('../lib/host-audio');
const saved = new Map(['AudioWorkletNode', 'window', 'location'].map(k =>
  [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
const rpc = { AUDIO_BASE: 256, AUDIO_BYTES: 128, AUDIO_MAP_BASE: 512,
  AUDIO_MAP_INTS: 2, AUDIO_VOICES: 2, AUDIO_DESC_INTS: DESC.STRIDE };
const silent = { live: false, left: [0, 0, 0, 0], right: [0, 0, 0, 0] };
class GraphNode {
  constructor(ac) { this.context = ac; this.connected = false; this.disconnects = 0; ac.graph.push(this); }
  connect(target) { assert.equal(target.context, this.context); this.connected = true; return target; }
  disconnect() { this.disconnects++; this.connected = false; }
}
class Context {
  constructor() {
    this.graph = []; this.nodes = []; this.attempts = []; this.calls = 0;
    this.mode = 'ok'; this.state = 'running'; this.currentTime = 8; this.sampleRate = 8192;
    this.destination = new GraphNode(this);
    this.audioWorklet = { addModule: () => { this.calls++; return Promise.resolve(); } };
    this.error = new Error('controlled setup failure');
  }
  createGain() { const n = new GraphNode(this); n.gain = { value: 1 }; return n; }
  createStereoPanner() { const n = new GraphNode(this); n.pan = { value: 0 }; return n; }
  createBuffer(channels, length, rate) {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { length, numberOfChannels: channels, duration: length / rate, getChannelData: c => data[c] };
  }
  createBufferSource() {
    const n = new GraphNode(this); n.playbackRate = { value: 1 }; n.stopped = false;
    n.start = (time, offset) => { n.started = { time, offset }; };
    n.stop = () => { n.stopped = true; };
    return n;
  }
}
class Worklet extends GraphNode {
  constructor(ac, name, options) {
    assert.equal(name, 'wine-voice');
    ac.attempts.push(options.processorOptions);
    if (ac.mode === 'constructor') throw ac.error;
    super(ac);
    this.mode = ac.mode; this.options = options.processorOptions;
    this.processor = new WineVoiceProcessor({ processorOptions: { ...this.options, contextRate: 8192 } });
    ac.nodes.push(this);
  }
  connect(target) {
    super.connect(target);
    // Fail after making a partial connection: cleanup must still attempt disconnect.
    if (this.mode !== 'ok') throw this.context.error;
    return target;
  }
  disconnect() {
    this.disconnects++;
    // A throwing disconnect deliberately retains the simulated graph edge.
    if (this.mode === 'disconnect') throw new Error('controlled disconnect failure');
    this.connected = false;
  }
  render() {
    const left = new Float32Array(4), right = new Float32Array(4);
    return { live: this.processor.process([], [[left, right]]), left: [...left], right: [...right] };
  }
}
function fixture() {
  const ac = new Context(), memory = new SharedArrayBuffer(32768);
  new Uint8Array(memory).fill(160, 1024, 9216);
  new Uint8Array(memory).fill(64, 16384, 24576);
  const router = createWorkletRouter({ maxVoices: 2, rpc });
  const voices = [];
  const voice = id => { const v = { id, rate: 8192, channels: 1, bits: 8 }; voices.push(v); return v; };
  const route = (v, ptr = 1024, start = 0, refresh = false) =>
    router.route({}, ac, v, memory, ptr, 8192, start, 1, refresh);
  const ctx = { _audioCtx: ac, getMemory: () => memory, audioClockMs: () => 1000,
    sharedAudio: { voiceWorkletRouter: router } };
  const { imports: host } = createAudioHost(ctx, { profileNow: () => 0,
    profileEvent: () => {}, getHost: () => host });
  const control = () => new Int32Array(memory, rpc.AUDIO_BASE, 2 * DESC.STRIDE);
  const map = () => new Int32Array(memory, rpc.AUDIO_MAP_BASE, 4);
  return { ac, memory, router, ctx, host, voice, route, control, map,
    async ready() { router.ensureModule(ac); await Promise.resolve(); },
    cleanup() {
      if (ctx._voices) for (const id of Object.keys(ctx._voices._map)) host.voice_close(+id);
      ctx.stopAudio();
      for (const v of voices) router.release(v);
      assert.equal(router.activeSlots(), 0);
      // Retire baseline leaks too, even when an assertion fails. This is test
      // teardown, never part of the production behavior being asserted.
      for (const opts of ac.attempts) Atomics.store(new Int32Array(opts.progress), DESC.FLAGS, 0);
      for (const node of ac.nodes) assert.deepEqual(node.render(), silent);
      for (const node of ac.graph) { node.connected = false; if (node.stop) node.stop(); }
      assert(ac.graph.every(n => !n.connected && (!n.stop || n.stopped)));
      ac.nodes.length = 0; ac.graph.length = 0; ac.attempts.length = 0;
    } };
}
const tests = [];
const test = (name, fn) => tests.push([name, fn]);
for (const mode of ['constructor', 'connect', 'disconnect']) {
  for (const check of ['descriptor', 'lifetime', 'reuse', 'policy']) {
    test(`${mode} failure: ${check}`, async f => {
      await f.ready();
      const live = f.voice(11); assert.equal(f.route(live), true);
      const liveNode = live.workletNode;
      assert.equal(liveNode.render().live, true);
      const liveDesc = [...f.control().slice(0, DESC.STRIDE)];
      const failed = f.voice(22); f.ac.mode = mode;
      assert.equal(f.route(failed), false, 'setup errors select existing fallback');
      assert.equal(failed.workletNode, undefined); assert.equal(failed.workletSlot, undefined);
      assert.equal(failed.workletProgress, undefined);
      assert.equal(f.router.activeSlots(), 1);
      const opts = f.ac.attempts.at(-1), base = opts.slot * DESC.STRIDE;
      const old = mode === 'constructor' ? null : f.ac.nodes.at(-1);
      assert.deepEqual([...f.map()], [11, 1, 0, 0], 'failed voice was never published');
      assert.deepEqual([...f.control().slice(0, DESC.STRIDE)], liveDesc);
      assert.equal(liveNode.disconnects, 0);
      if (check === 'descriptor') {
        for (const field of [DESC.FLAGS, DESC.PTR, DESC.LEN]) assert.equal(f.control()[base + field], 0);
      } else if (check === 'lifetime') {
        assert.equal(new Int32Array(opts.progress)[DESC.FLAGS], 0);
        if (old) { assert.equal(old.disconnects, 1); assert.deepEqual(old.render(), silent); }
      } else if (check === 'reuse') {
        f.ac.mode = 'ok'; const next = f.voice(33);
        assert.equal(f.route(next, 16384, 256), true);
        assert.equal(next.workletSlot, opts.slot);
        const fresh = next.workletNode;
        assert.deepEqual(fresh.render(), { live: true, left: [-.5, -.5, -.5, -.5], right: [-.5, -.5, -.5, -.5] });
        const descriptor = [...f.control()], progress = [...next.workletProgress], map = [...f.map()];
        if (old) for (let i = 0; i < 3; i++) assert.deepEqual(old.render(), silent);
        assert.deepEqual([...f.control()], descriptor, 'late old processor cannot write cursor/ACK');
        assert.deepEqual([...next.workletProgress], progress);
        assert.deepEqual([...f.map()], map);
        assert.equal(f.router.cursorOf(next), 260);
        assert.equal(f.router.progressOf(next).bytes, 4);
        assert.equal(fresh.disconnects, 0);
        f.router.release(failed); assert.equal(fresh.disconnects, 0);
        f.router.release(next); f.router.release(next);
        assert.equal(fresh.disconnects, 1); assert.deepEqual(fresh.render(), silent);
        assert.equal(f.router.activeSlots(), 1);
      } else {
        assert.equal(f.router.moduleState, 'ready');
        assert.equal(f.router.loadError, mode === 'constructor' ? f.ac.error : null);
        f.ac.mode = 'ok'; assert.equal(f.route(failed), true, 'same-context setup retries');
        assert.equal(f.ac.calls, 1, 'no module reload on setup error');
      }
      assert.deepEqual(liveNode.render(), { live: true, left: [.25, .25, .25, .25], right: [.25, .25, .25, .25] },
        'unrelated live voice keeps rendering its own PCM');
    });
  }
}
test('successful route, refresh and seek retain cursor epochs; release is idempotent', async f => {
  await f.ready(); const v = f.voice(44); assert.equal(f.route(v), true);
  const node = v.workletNode, epoch = f.control()[DESC.EPOCH];
  assert.equal(node.render().live, true);
  assert.equal(f.route(v, 1024, 0, true), true);
  assert.equal(f.control()[DESC.EPOCH], epoch); assert.equal(v.workletNode, node);
  assert.equal(f.route(v, 16384, 256), true); assert.equal(f.control()[DESC.EPOCH], epoch + 1);
  assert.equal(node.render().left[0], -.5); assert.equal(f.router.cursorOf(v), 260);
  f.router.release(v); f.router.release(v);
  assert.equal(node.disconnects, 1); assert.deepEqual(node.render(), silent);
  assert.equal(f.router.activeSlots(), 0); assert.equal(f.map()[1], 0);
});
for (const mode of ['constructor', 'connect', 'disconnect']) {
  test(`real host ${mode} error starts BufferSource fallback then promotes safely`, async f => {
    const id = f.host.voice_open(8192, 1, 8);
    f.host.voice_play_ring(id, 1024, 8192, 0, 1);
    await Promise.resolve(); f.ac.mode = mode;
    f.host.voice_play_ring(id, 1024, 8192, 256, 1);
    const v = f.ctx._voices._map[id], fallback = v.currentSrc;
    assert(fallback.started); assert.equal(fallback.loop, true);
    assert.equal(fallback.started.offset, 256 / 8192);
    assert.equal(fallback.buffer.getChannelData(0)[256], .25);
    assert(!v.workletNode); assert.equal(f.router.activeSlots(), 0);
    const old = mode === 'constructor' ? null : f.ac.nodes.at(-1);
    f.ac.mode = 'ok'; f.host.voice_play_ring(id, 16384, 8192, 256, 1);
    assert(v.workletNode); assert.equal(v.currentSrc, null); assert.equal(fallback.stopped, true);
    const desc = [...f.control()];
    if (old) assert.deepEqual(old.render(), silent);
    assert.deepEqual([...f.control()], desc);
    assert.equal(v.workletNode.render().left[0], -.5);
    assert.equal(f.host.voice_get_pos(id), 260);
    f.host.voice_stop(id); assert.equal(f.router.activeSlots(), 0);
  });
}
test('one-shot and nonshared gates retain lazy fallback', async f => {
  const v = f.voice(55);
  assert.equal(f.router.route({}, f.ac, v, f.memory, 1024, 8192, 0, 0), false);
  assert.equal(f.router.route({}, f.ac, v, new ArrayBuffer(32768), 1024, 8192, 0, 1), false);
  assert.equal(f.ac.calls, 0); assert.equal(f.ac.attempts.length, 0);
  assert.equal(f.router.controlBuffer, null);
});
(async () => {
  globalThis.AudioWorkletNode = Worklet; globalThis.window = undefined;
  globalThis.location = { search: '?audio-delay=off' };
  let failures = 0;
  try {
    for (const [name, fn] of tests) {
      const f = fixture();
      try { await fn(f); console.log(`ok ${name}`); }
      catch (err) { failures++; console.error(`FAIL ${name}\n${err.stack}`); }
      finally { f.cleanup(); }
    }
    console.log(`${tests.length - failures}/${tests.length} passed; all controlled graph resources retired`);
    if (failures) process.exitCode = 1;
  } finally {
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key];
    }
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
