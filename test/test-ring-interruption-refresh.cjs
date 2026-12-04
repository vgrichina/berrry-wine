'use strict';
// Controlled Web Audio graph; actual host/router/processor, no browser or
// audibility claim. Source acquisition and the sample sink are independent of
// the host's cursor/voice records. No compiler, binaries, or run-file inputs.
const assert = require('node:assert/strict');
const { createAudioHost } = require('../lib/host-audio');
const { WineVoiceProcessor } = require('../lib/audio-voice-worklet');
const task = () => new Promise(resolve => setImmediate(resolve));
class Node {
  connect(node) { this.connected = true; return node; }
  disconnect() { this.connected = false; }
}
class Context {
  constructor() {
    this.state = 'running'; this.currentTime = 8; this.destination = new Node();
    this.started = []; this.listeners = new Set(); this.pending = [];
    this.modulePending = []; this.nodes = []; this.resumeCalls = 0;
  }
  addEventListener(name, fn) { assert.equal(name, 'statechange'); this.listeners.add(fn); }
  removeEventListener(name, fn) { assert.equal(name, 'statechange'); this.listeners.delete(fn); }
  event() { for (const fn of [...this.listeners]) fn(); }
  createGain() { const n = new Node(); n.gain = { value: 1 }; return n; }
  createStereoPanner() { const n = new Node(); n.pan = { value: 0 }; return n; }
  createBuffer(channels, length, sampleRate) {
    assert(sampleRate >= 8000 && sampleRate <= 96000, 'portable Web Audio buffer sample rate');
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { length, sampleRate, duration: length / sampleRate, getChannelData: c => data[c] };
  }
  createBufferSource() {
    const n = new Node(); n.playbackRate = { value: 1 }; n.stops = [];
    n.start = (at, offset = 0) => {
      assert.equal(n.at, undefined, 'a source starts only once');
      n.at = at; n.offset = offset;
      n.acquired = Array.from(n.buffer.getChannelData(0));
      this.started.push(n);
    };
    n.stop = (at = this.currentTime) => n.stops.push(at);
    return n;
  }
  samplesAt(t) {
    if (this.state !== 'running') return [];
    const out = [];
    for (const n of this.started) {
      if (!n.connected || t < n.at || n.stops.some(at => t >= at)) continue;
      let frame = Math.floor((n.offset + (t - n.at) * n.playbackRate.value) * n.buffer.sampleRate + 1e-8);
      if (n.loop) frame %= n.acquired.length;
      if (frame < n.acquired.length) out.push(n.acquired[frame]);
    }
    return out;
  }
  resume() {
    this.resumeCalls++;
    return new Promise((resolve, reject) => this.pending.push({ resolve, reject }));
  }
  async interrupt(state) {
    this.state = state;
    for (const p of this.pending.splice(0)) p.reject(new DOMException('Interrupted', 'InvalidStateError'));
    setImmediate(() => this.event());
    await task();
  }
  restore() {
    this.state = 'running';
    for (const p of this.pending.splice(0)) p.resolve();
    setImmediate(() => this.event());
  }
}
class WorkletNode extends Node {
  constructor(ac, name, options) {
    super(); assert.equal(name, 'wine-voice');
    this.processor = new WineVoiceProcessor({ processorOptions: { ...options.processorOptions, contextRate: 8192 } });
    ac.nodes.push(this);
  }
  render(frames = 4) {
    const left = new Float32Array(frames), right = new Float32Array(frames);
    const live = this.processor.process([], [[left, right]]);
    return { live, left: [...left], right: [...right] };
  }
}
const saved = { location: globalThis.location, AudioWorkletNode: globalThis.AudioWorkletNode, window: globalThis.window };
globalThis.AudioWorkletNode = WorkletNode;
function fixture({ queued = false, worklet = false } = {}) {
  globalThis.location = { search: queued ? '' : '?audio-delay=off' };
  const gestures = new Map();
  globalThis.window = {
    addEventListener: (name, fn) => gestures.set(name, fn),
    removeEventListener: (name, fn) => { if (gestures.get(name) === fn) gestures.delete(name); },
  };
  const memory = worklet ? new SharedArrayBuffer(32768) : new ArrayBuffer(32768);
  const ac = new Context();
  if (worklet) ac.audioWorklet = { addModule: () => new Promise((resolve, reject) => ac.modulePending.push({resolve, reject})) };
  const ctx = { getMemory: () => memory, _audioCtx: ac, liveAudioRing: worklet, audioClockMs: () => guestMs };
  let guestMs = 1000;
  const { imports: host } = createAudioHost(ctx, { profileNow: () => 0, profileEvent: () => {}, getHost: () => host });
  const id = host.voice_open(8192, 1, 8), ptr = 1024, len = queued ? 512 : 8192;
  const bytes = new Uint8Array(memory);
  const fill = value => bytes.fill(value, ptr, ptr + len);
  const refresh = () => host.voice_refresh_ring(id, ptr, len, 0, len);
  fill(160); host.voice_play_ring(id, ptr, len, 0, 1);
  return { ac, ctx, host, id, ptr, len, fill, refresh, gestures,
    advanceGuest: ms => { guestMs += ms; },
    close: () => { host.voice_close(id); if (ctx._voices._removeUnlock) ctx._voices._removeUnlock(); } };
}
async function queueCase(state, partial) {
  const x = fixture({queued:true});
  x.fill(192); x.refresh(); // acquired PCM at 8.010, before interruption
  const stale = x.ac.started[1];
  assert.deepEqual(stale.acquired, Array(512).fill(0.5));
  if (partial) {
    x.ac.currentTime = 8.03125;
    assert.deepEqual(x.ac.samplesAt(x.ac.currentTime), [0.5], 'old source has actually started');
  }
  const frozen = x.ac.currentTime;
  await x.ac.interrupt(state);
  for (const value of [224, 96, 64]) { x.fill(value); x.refresh(); }
  assert.equal(x.ac.started.length, 2, 'frozen writes cannot schedule more sources');
  assert.deepEqual([...x.ctx._voices._map[x.id].delayQ.snap], Array(512).fill(64), 'retained snapshot is newest ring');
  assert.deepEqual(x.ac.samplesAt(8.02), [], 'interruption renders no samples');
  x.ac.restore(); await task();
  assert.deepEqual(x.ac.samplesAt(frozen + 0.011), [], 'stale queue stays silent before fresh Unlock');
  // The queue intentionally waits for a new Unlock after recovery. Even an
  // identical write must be played; its explicit span is the production API.
  x.refresh();
  const fresh = x.ac.started.at(-1);
  assert.deepEqual(x.ac.samplesAt(frozen + 0.010 + 1 / 8192), [-0.5],
    'first recovery quantum contains newest PCM only, exactly one source');
  assert.equal(fresh.at, frozen + 0.010, 'recovery starts at slack, without the old queue lead');
  assert.deepEqual(stale.stops, [frozen], 'queued stale PCM stopped once at frozen time');
  assert.deepEqual(fresh.acquired, Array(512).fill(-0.5));
  assert.equal(x.host.voice_get_pos(x.id), partial ? 256 : 0);
  x.ac.currentTime = frozen + 0.03125;
  assert.equal(x.host.voice_get_pos(x.id), partial ? 0 : 256, 'ring cursor continues at hardware clock');
  x.ac.event(); assert.equal(x.ac.started.length, 3, 'duplicate running events cannot replay PCM');
  x.host.voice_stop(x.id);
  assert.deepEqual(x.ac.samplesAt(x.ac.currentTime + 0.001), [], 'Stop silences recovered queue');
  x.close();
}
async function spliceCase(state, order, cancel) {
  const x = fixture();
  x.ac.currentTime = 8.25; x.advanceGuest(250);
  assert.equal(x.host.voice_get_pos(x.id), 2048);
  await x.ac.interrupt(state);
  if (state === 'suspended') x.gestures.get('pointerdown')();
  for (const value of [192, 224, 64]) { x.fill(value); x.refresh(); }
  assert.equal(x.ac.started.length, 1, 'frozen refreshes coalesce');
  x.advanceGuest(500); // guest keeps mixing while audio time is frozen
  assert.equal(x.host.voice_get_pos(x.id), 6144);
  if (cancel) x.host[`voice_${cancel}`](x.id);
  x.ac.restore();
  if (order === 'unlock-first' && !cancel) x.refresh();
  await task();
  if (cancel) {
    assert.equal(x.ac.started.length, 1, `${cancel} prevents resurrection`);
    assert.deepEqual(x.ac.samplesAt(8.3), []);
  } else {
    assert.equal(x.ac.started.length, 2, 'promise, event and Unlock share one replacement');
    const [old, fresh] = x.ac.started;
    assert.equal(fresh.at, 8.255);
    assert(Math.abs(fresh.offset - 0.755) < 1e-10, 'cursor sampled at future splice');
    assert.deepEqual(old.stops, [8.255]);
    assert.deepEqual(fresh.acquired, Array(8192).fill(-0.5));
    assert.deepEqual(x.ac.samplesAt(8.256), [-0.5]);
    if (old.onended) old.onended(); // delayed retirement must not clear fresh owner
    x.ac.event(); assert.equal(x.ac.started.length, 2);
    assert.equal(x.host.voice_is_playing(x.id), 1);
    x.ac.currentTime = 8.5; x.advanceGuest(250);
    assert.equal(x.host.voice_get_pos(x.id), 0, 'cursor wraps without splice duplication');
    x.host.voice_stop(x.id); assert.deepEqual(x.ac.samplesAt(8.6), []);
  }
  x.close(); assert.equal(x.gestures.size, 0);
}
async function workletCase(state, moduleResult) {
  const x = fixture({worklet:true});
  assert.equal(x.ac.started.length, 1, 'lazy module initially falls back');
  if (moduleResult === 'ready') {
    x.ac.modulePending[0].resolve(); await task(); x.refresh();
    assert.equal(x.ac.nodes.length, 1, 'real router promotes fallback');
    assert.deepEqual(x.ac.nodes[0].render().left, Array(4).fill(0.25));
  }
  await x.ac.interrupt(state);
  if (moduleResult !== 'ready') {
    if (moduleResult === 'late') x.ac.modulePending[0].resolve();
    else x.ac.modulePending[0].reject(new Error('controlled module load failure'));
    await task();
  }
  for (const value of [192, 224, 64]) { x.fill(value); x.refresh(); }
  assert.equal(x.ac.started.length, 1, 'no buffer replacements while frozen');
  x.ac.restore(); await task();
  x.ac.event();
  if (moduleResult === 'failed') {
    assert.equal(x.ac.nodes.length, 0);
    assert.equal(x.ac.started.length, 2);
    assert.deepEqual(x.ac.samplesAt(8.006), [-0.5]);
  } else {
    assert.equal(x.ac.nodes.length, 1, 'exactly one processor after recovery');
    const n = x.ac.nodes[0];
    assert.deepEqual(n.render().left, Array(4).fill(-0.5), 'actual DSP reads newest shared bytes');
    assert.deepEqual(x.ac.samplesAt(8.006), [], 'fallback retired before processor output');
    assert.equal(x.host.voice_get_pos(x.id), moduleResult === 'ready' ? 8 : 4);
    x.host.voice_stop(x.id);
    assert.equal(n.render().live, false, 'retired processor cannot read reused descriptor');
  }
  x.close();
}
(async () => {
  let count = 0;
  for (const state of ['suspended', 'interrupted']) {
    for (const partial of [false, true]) {
      await queueCase(state, partial); console.log(`ok ${state}: ${partial ? 'partially played' : 'future'} queued stale PCM retired`); count++;
    }
    for (const order of ['event-first', 'unlock-first']) {
      await spliceCase(state, order); console.log(`ok ${state}: splice ${order}`); count++;
    }
    for (const cancel of ['stop', 'close']) {
      await spliceCase(state, 'event-first', cancel); console.log(`ok ${state}: ${cancel}`); count++;
    }
    for (const status of ['ready', 'late', 'failed']) {
      await workletCase(state, status); console.log(`ok ${state}: module ${status}`); count++;
    }
  }
  console.log(`PASS ${count} ring interruption cases (controlled Web Audio only)`);
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => Object.assign(globalThis, saved));
