'use strict';
// Host retirement while module/recovery callbacks are pending. Complements the
// router-only slot-reuse and host interruption tests with their intersection.
// Controlled graph and literal PCM oracle; no browser/audibility claim.
const assert = require('node:assert/strict');
const { createAudioHost } = require('../lib/host-audio');
const { createWorkletRouter } = require('../lib/audio-worklet-host');
const { WineVoiceProcessor } = require('../lib/audio-voice-worklet');
const task = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
};
class Node {
  constructor() { this.connected = false; this.disconnects = 0; }
  connect(n) { this.connected = true; return n; }
  disconnect() { this.connected = false; this.disconnects++; }
}
class Context {
  constructor() {
    this.state = 'running'; this.currentTime = 8; this.destination = new Node();
    this.listeners = new Set(); this.started = []; this.nodes = [];
    this.module = deferred(); this.resumes = [];
    this.audioWorklet = { addModule: () => this.module.promise };
  }
  addEventListener(name, fn) { assert.equal(name, 'statechange'); this.listeners.add(fn); }
  removeEventListener(name, fn) { assert.equal(name, 'statechange'); this.listeners.delete(fn); }
  event() { for (const fn of [...this.listeners]) fn(); }
  createGain() { const n = new Node(); n.gain = { value: 1 }; return n; }
  createStereoPanner() { const n = new Node(); n.pan = { value: 0 }; return n; }
  createBuffer(channels, length, rate) {
    assert.equal(rate, 8192, 'supported Web Audio sample rate');
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { length, numberOfChannels: channels, duration: length / rate, sampleRate: rate, getChannelData: c => data[c] };
  }
  createBufferSource() {
    const n = new Node(); n.playbackRate = { value: 1 }; n.stops = [];
    n.start = (at, offset = 0) => {
      assert.equal(n.at, undefined); n.at = at; n.offset = offset;
      n.pcm = [...n.buffer.getChannelData(0)]; this.started.push(n);
    };
    n.stop = (at = this.currentTime) => n.stops.push(at);
    return n;
  }
  resume() { const p = deferred(); this.resumes.push(p); return p.promise; }
  samplesAt(t) {
    if (this.state !== 'running') return [];
    return this.started.filter(n => n.connected && t >= n.at && !n.stops.some(s => s <= t))
      .flatMap(n => {
        let frame = Math.floor((n.offset + t - n.at) * n.buffer.sampleRate + 1e-8);
        if (n.loop) frame %= n.pcm.length;
        return frame < n.pcm.length ? [n.pcm[frame]] : [];
      });
  }
}
class Worklet extends Node {
  constructor(ac, name, options) {
    super(); assert.equal(name, 'wine-voice');
    this.processor = new WineVoiceProcessor({ processorOptions: { ...options.processorOptions, contextRate: 8192 } });
    ac.nodes.push(this);
  }
  render() {
    const left = new Float32Array(4), right = new Float32Array(4);
    const live = this.processor.process([], [[left, right]]);
    return { live, left: [...left], right: [...right] };
  }
}
const saved = { AudioWorkletNode: globalThis.AudioWorkletNode, location: globalThis.location, window: globalThis.window };
globalThis.AudioWorkletNode = Worklet;
globalThis.location = { search: '?audio-delay=off' };
// No gesture listeners/timers are needed; context state is controlled directly.
globalThis.window = undefined;
function fixture() {
  const ac = new Context(), memory = new SharedArrayBuffer(32768);
  let guestMs = 1000;
  // Actual router, side control block: no guest RPC machinery required here.
  const router = createWorkletRouter({ rpc: null });
  const ctx = { _audioCtx: ac, getMemory: () => memory, liveAudioRing: true, audioClockMs: () => guestMs,
    sharedAudio: { voiceWorkletRouter: router } };
  const { imports: host } = createAudioHost(ctx, { profileNow: () => 0, profileEvent: () => {}, getHost: () => host });
  const id = host.voice_open(8192, 1, 8);
  new Uint8Array(memory).fill(160, 1024, 9216);
  new Uint8Array(memory).fill(64, 16384, 24576);
  new Uint8Array(memory).set([64, 96, 0, 32], 16384 + 256);
  return { ac, ctx, router, host, id, advanceGuest: ms => { guestMs += ms; } };
}
const silent = { live: false, left: [0, 0, 0, 0], right: [0, 0, 0, 0] };
function retire(x, kind) {
  x.host.voice_stop(x.id); x.host.voice_stop(x.id);
  if (kind === 'close-reuse') {
    x.host.voice_close(x.id); x.host.voice_close(x.id);
    // Production IDs are monotonic. Explicit allocator seam forces a stronger
    // identity collision; this is not a claim that normal open recycles IDs.
    x.ctx._voices._next = x.id;
    assert.equal(x.host.voice_open(8192, 1, 8), x.id);
  }
}
async function ringCase(kind, moduleOrder, recoveryOrder) {
  const x = fixture();
  try {
    const { host, ac, id, router } = x;
    host.voice_play_ring(id, 1024, 8192, 0, 1);
    const oldSource = ac.started[0], lateEnded = oldSource.onended;
    let oldNode, oldSlot;
    if (moduleOrder === 'ready') {
      ac.module.resolve(); await task(); host.voice_refresh_ring(id, 1024, 8192, 0, 8192);
      oldNode = ac.nodes[0];
      oldSlot = x.ctx._voices._map[id].workletSlot;
      assert.deepEqual(oldNode.render(), { live: true, left: [.25, .25, .25, .25], right: [.25, .25, .25, .25] });
    }
    ac.state = 'interrupted'; ac.event();
    host.voice_refresh_ring(id, 1024, 8192, 0, 8192);
    // Queue an actual event task before retirement. Delivery observes the
    // state/map at delivery time, as the persistent production listener does.
    setImmediate(() => ac.event());
    // Resolve/reject now without draining native Promise reactions until after
    // retirement, or leave module installation pending across replacement Play.
    if (moduleOrder === 'resolved-pending') ac.module.resolve();
    if (moduleOrder === 'rejected-pending') ac.module.reject(new Error('controlled module failure'));
    retire(x, kind);
    assert.deepEqual(oldSource.stops, [8], 'repeated retirement stops old fallback exactly once');
    assert.equal(router.activeSlots(), 0, 'repeated Stop/Close returns each slot once');
    if (oldNode) assert.equal(oldNode.disconnects, 1);
    host.voice_play_ring(id, 16384, 8192, 256, 1);
    if (ac.started.length > 1) {
      assert.equal(ac.started[1].offset, 256 / 8192);
      assert.deepEqual(ac.started[1].pcm.slice(256, 260), [-.5, -.25, -1, -.75]);
    }
    if (moduleOrder === 'late') ac.module.resolve();
    const recover = () => { ac.state = 'running'; ac.event(); };
    if (recoveryOrder === 'event-first') recover();
    await task();
    if (recoveryOrder === 'promise-first') recover();
    // A module completion alone never promotes/replays the retired ring.
    const starts = ac.started.length, nodes = ac.nodes.length;
    lateEnded(); ac.event(); await task();
    assert.equal(ac.started.length, starts, 'retired statechange cannot restart fallback');
    assert.equal(ac.nodes.length, nodes, 'module promise cannot promote retired ring');
    host.voice_refresh_ring(id, 16384, 8192, 0, 8192);
    const ctrl = router.controlBuffer && new Int32Array(router.controlBuffer);
    const descriptor = ctrl && [...ctrl];
    if (oldNode) {
      assert.deepEqual(oldNode.render(), silent, 'late old processor terminates after slot reuse');
      assert.deepEqual([...ctrl], descriptor, 'retired processor cannot publish replacement cursor');
    }
    // Native source onended closures may be delivered well after replacement.
    lateEnded(); ac.event(); await task();
    assert.equal(host.voice_is_playing(id), 1);
    if (moduleOrder === 'rejected-pending') {
      assert.equal(ac.nodes.length, 0);
      assert.deepEqual(ac.samplesAt(8.006), [-.5], 'exactly replacement PCM reaches buffer sink');
      assert.equal(host.voice_get_pos(id), 256);
      ac.currentTime = 8.03125; x.advanceGuest(31.25); assert.equal(host.voice_get_pos(id), 512);
      assert.deepEqual(ac.started.at(-1).stops, [], 'old retirement never stops replacement');
    } else {
      const fresh = ac.nodes.at(-1);
      assert.notEqual(fresh, oldNode);
      if (oldNode) assert.equal(x.ctx._voices._map[id].workletSlot, oldSlot, 'descriptor slot actually reused');
      assert.equal(fresh.disconnects, 0, 'retired voice cannot disconnect replacement');
      assert.deepEqual(fresh.render(), { live: true, left: [-.5, -.25, -1, -.75], right: [-.5, -.25, -1, -.75] });
      assert.deepEqual(ac.samplesAt(8.006), [], 'fallback cannot sound alongside replacement processor');
      assert.equal(host.voice_get_pos(id), 260, 'only replacement advances byte cursor');
      assert.equal(router.activeSlots(), 1);
    }
    const count = ac.started.length + ac.nodes.length;
    ac.event(); await task(); assert.equal(ac.started.length + ac.nodes.length, count);
    host.voice_stop(id); host.voice_stop(id);
    assert.equal(router.activeSlots(), 0);
    assert.deepEqual(ac.samplesAt(8.1), []);
    if (ac.nodes.length) assert.deepEqual(ac.nodes.at(-1).render(), silent);
    assert(oldSource.stops.length > 0, 'retired fallback explicitly stopped');
  } finally { x.host.voice_close(x.id); }
}
async function restartCase(kind, rejected) {
  const x = fixture();
  try {
    const { ac, host, id } = x;
    host.wave_out_write(id, 1024, 8192); host.wave_out_pause(id);
    ac.state = 'suspended'; host.wave_out_restart(id);
    assert.equal(ac.resumes.length, 1);
    ac.state = 'interrupted'; ac.event(); // queues settled()'s Promise reaction
    const resume = ac.resumes[0];
    if (rejected) resume.reject(new DOMException('Interrupted', 'InvalidStateError'));
    else resume.resolve();
    retire(x, kind);
    host.voice_play_ring(id, 16384, 8192, 256, 1);
    ac.module.reject(new Error('controlled fallback'));
    ac.state = 'running'; ac.event(); await task();
    assert.equal(ac.started.length, 2, 'stale stream restart cannot schedule replacement as old tail');
    assert.deepEqual(ac.samplesAt(8.01), [-.5]);
    assert.equal(host.voice_get_pos(id), 256);
    assert.deepEqual(ac.started[1].stops, []);
    assert.equal(ac.listeners.size, 0, 'cancelled pending restart releases listener');
    if (ac.started[0].onended) ac.started[0].onended();
    assert.equal(host.voice_is_playing(id), 1);
  } finally { x.host.voice_close(x.id); }
}
(async () => {
  let count = 0;
  for (const kind of ['stop-replay', 'close-reuse']) {
    for (const moduleOrder of ['ready', 'resolved-pending', 'rejected-pending', 'late']) {
      for (const recoveryOrder of ['event-first', 'promise-first']) {
        await ringCase(kind, moduleOrder, recoveryOrder);
        console.log(`ok ${kind} module=${moduleOrder} recovery=${recoveryOrder}`); count++;
      }
    }
    for (const rejected of [false, true]) {
      await restartCase(kind, rejected);
      console.log(`ok ${kind} pending stream restart ${rejected ? 'rejected' : 'resolved'}`); count++;
    }
  }
  console.log(`PASS ${count} retirement/reuse orderings (controlled Web Audio only)`);
})().catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => Object.assign(globalThis, saved));
