#!/usr/bin/env node
'use strict';

// Issue #43 (docs/lifecycle.md §5): the voice AudioWorklet is the one audio
// object that shares the guest's memory -- its processorOptions carry the
// 512 MB SharedArrayBuffer, and in worker mode the control block is a region
// of it too -- and an AudioWorkletGlobalScope is no agent terminate() can end.
// So every release path must, before the AudioContext closes:
//   1. post {t:'release'} to the processor (it nulls its views and returns
//      false from process() for good),
//   2. close the node's port and disconnect the node,
//   3. drop the router's own views of the control block / voice map,
// and then close the context. Paths covered here, with a stubbed
// AudioContext/AudioWorkletNode whose port is a real message pair:
//   processor   release message; natural end of a node lifetime
//   router      release() order; dispose() in worker mode; route() refused after
//   host-audio  stopAudio() order; a throwing voice close cannot skip it
//   host.js     stop() (guest exit / shell close), stop({releaseNow:true})
//               (pagehide, persisted or not: releaseForPageHide makes the same
//               call), a failed launch (no audio imports, a primed context;
//               stop() throwing so the shell falls back to _releaseGuestMemory),
//               and audio a Threads guest creates between stop() and release.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createWorkletRouter, DESC, FLAGS } = require('../lib/audio-worklet-host');
// The processor's base class, as AudioWorkletGlobalScope provides it: the
// port is there before the subclass constructor body runs.
let nextProcessorPort = null;
globalThis.AudioWorkletProcessor = class { constructor() { this.port = nextProcessorPort; nextProcessorPort = null; } };
const { WineVoiceProcessor } = require('../lib/audio-voice-worklet');
const { createAudioHost } = require('../lib/host-audio');

let log = [];
const rpc = { AUDIO_BASE: 256, AUDIO_BYTES: 2 * DESC.STRIDE * 4 + 64, AUDIO_MAP_BASE: 256 + 2 * DESC.STRIDE * 4,
  AUDIO_MAP_INTS: 2, AUDIO_VOICES: 2, AUDIO_DESC_INTS: DESC.STRIDE };

// One end of a message pair. The audio thread's end delivers synchronously:
// the browser test covers real delivery timing.
class Port {
  constructor(label) { this.label = label; this.peer = null; this.closed = false; this.onmessage = null; }
  postMessage(data) {
    assert(!this.closed, `${this.label}: post after close`);
    log.push(`${this.label}.post:${data && data.t}`);
    const peer = this.peer;
    if (peer && !peer.closed && typeof peer.onmessage === 'function') peer.onmessage({ data });
  }
  close() { if (!this.closed) log.push(`${this.label}.close`); this.closed = true; }
}

class GraphNode {
  constructor(ac) { this.context = ac; this.connected = false; }
  connect(target) { this.connected = true; return target; }
  disconnect() { this.connected = false; }
}

const processors = [];
class StubWorkletNode extends GraphNode {
  constructor(ac, name, options) {
    super(ac);
    assert.strictEqual(name, 'wine-voice');
    this.port = new Port('node.port');
    const audioPort = new Port('processor.port');
    this.port.peer = audioPort; audioPort.peer = this.port;
    // AudioWorkletProcessor's base constructor hands the processor its port;
    // the real constructor wires the release handler to it.
    nextProcessorPort = audioPort;
    this.processor = new WineVoiceProcessor({ processorOptions: { ...options.processorOptions, contextRate: 8192 } });
    processors.push(this.processor);
    ac.nodes.push(this);
  }
  disconnect() { log.push('node.disconnect'); super.disconnect(); }
  render() {
    const left = new Float32Array(4), right = new Float32Array(4);
    return this.processor.process([], [[left, right]]);
  }
}

class StubAudioContext {
  constructor() {
    this.state = 'running'; this.currentTime = 1; this.sampleRate = 8192; this.nodes = [];
    this.destination = new GraphNode(this);
    this.audioWorklet = { addModule: () => Promise.resolve() };
  }
  createGain() { const n = new GraphNode(this); n.gain = { value: 1 }; return n; }
  createStereoPanner() { const n = new GraphNode(this); n.pan = { value: 0 }; return n; }
  createBuffer(channels, length) {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { length, numberOfChannels: channels, getChannelData: c => data[c] };
  }
  createBufferSource() {
    const n = new GraphNode(this); n.playbackRate = { value: 1 };
    n.start = () => {}; n.stop = () => {}; return n;
  }
  addEventListener() {}
  close() { log.push('ac.close'); this.state = 'closed'; return Promise.resolve(); }
}

globalThis.AudioWorkletNode = StubWorkletNode;
globalThis.location = { search: '' };

const checks = [];
const check = (name, fn) => checks.push([name, fn]);

// The ordering contract: every node's release message and port close and
// disconnect come before the context closes.
function assertReleaseOrder(entries, nodes) {
  const close = entries.indexOf('ac.close');
  assert(close >= 0, `context never closed: ${entries.join(' ')}`);
  const posts = entries.filter(e => e === 'node.port.post:release').length;
  const closes = entries.filter(e => e === 'node.port.close').length;
  const disconnects = entries.filter(e => e === 'node.disconnect').length;
  assert.strictEqual(posts, nodes, `one release message per node: ${entries.join(' ')}`);
  assert.strictEqual(closes, nodes, `one port close per node: ${entries.join(' ')}`);
  assert.strictEqual(disconnects, nodes, `one disconnect per node: ${entries.join(' ')}`);
  assert(entries.lastIndexOf('node.disconnect') < close, `node disconnected before the context closes: ${entries.join(' ')}`);
  for (let i = 0; i < entries.length; i++) {
    if (entries[i] !== 'node.port.post:release') continue;
    assert.strictEqual(entries[i + 1], 'processor.port.close', 'the processor closes its end when it releases');
    assert.strictEqual(entries[i + 2], 'node.port.close', 'main closes its end after posting');
    assert.strictEqual(entries[i + 3], 'node.disconnect', 'then disconnects');
  }
}

function assertDropped(processor) {
  assert.strictEqual(processor.liveViews, 0, 'processor dropped every shared view');
  assert.strictEqual(processor._u8, null);
  assert.strictEqual(processor._i32, null);
  assert.strictEqual(processor.process([], [[new Float32Array(4), new Float32Array(4)]]), false,
    'a released processor never renders again');
}

// An audio host over a fake guest memory, routed through the real router.
async function audioFixture({ workerMode = true, ac = new StubAudioContext() } = {}) {
  const memory = new SharedArrayBuffer(65536);
  new Uint8Array(memory).fill(160, 4096, 4096 + 8192);
  const router = createWorkletRouter(workerMode ? { maxVoices: 2, rpc } : { maxVoices: 2, rpc: null });
  const sharedAudio = { voiceWorkletRouter: router };
  const ctx = { _audioCtx: ac, getMemory: () => memory, audioClockMs: () => 1000, sharedAudio };
  const { imports: host } = createAudioHost(ctx, { profileNow: () => 0, profileEvent: () => {}, getHost: () => host });
  router.ensureModule(ac); await Promise.resolve();
  const play = () => {
    const id = host.voice_open(8192, 1, 8);
    host.voice_play_ring(id, 4096, 8192, 0, 1);
    return id;
  };
  return { memory, router, sharedAudio, ctx, host, ac, play };
}

check('processor: release message drops views, closes its port, ends process()', () => {
  log = [];
  const memory = new SharedArrayBuffer(4096), progress = new SharedArrayBuffer(DESC.STRIDE * 4);
  Atomics.store(new Int32Array(progress), DESC.FLAGS, FLAGS.ACTIVE);
  const p = new WineVoiceProcessor({ processorOptions: { control: new SharedArrayBuffer(DESC.STRIDE * 4),
    memory, slot: 0, progress, contextRate: 8192 } });
  assert.strictEqual(p.liveViews, 4);
  const port = new Port('processor.port'); p.port = port;
  p.releaseViews(); p.releaseViews();
  assertDropped(p);
  assert(Atomics.load(new Int32Array(progress), DESC.FLAGS) & FLAGS.RELEASED, 'RELEASED reported in the node-owned block');
  assert.deepStrictEqual(log, ['processor.port.close'], 'idempotent');
});

check('processor: a node lifetime ended by the main thread also drops the views', () => {
  const memory = new SharedArrayBuffer(4096), progress = new SharedArrayBuffer(DESC.STRIDE * 4);
  const p = new WineVoiceProcessor({ processorOptions: { control: new SharedArrayBuffer(DESC.STRIDE * 4),
    memory, slot: 0, progress, contextRate: 8192 } });
  // ACTIVE was never set: the next quantum is the last.
  assert.strictEqual(p.process([], [[new Float32Array(4), new Float32Array(4)]]), false);
  assertDropped(p);
});

check('router: release() posts, closes the port, disconnects; dispose() drops guest-memory views', async () => {
  log = [];
  const f = await audioFixture();
  const a = f.play(), b = f.play();
  assert.strictEqual(f.router.liveNodes, 2);
  assert(f.router.sharesGuestMemory, 'worker mode: the control block is a region of the guest memory');
  assert.strictEqual(f.router.controlBuffer, f.memory);
  log = [];
  f.host.voice_stop(a);
  assert.deepStrictEqual(log, ['node.port.post:release', 'processor.port.close', 'node.port.close', 'node.disconnect']);
  assertDropped(processors.at(-2));
  assert.deepStrictEqual(f.router.releaseReports(), { retired: 1, released: 1 });
  // A node whose voice record is lost is still reached by dispose().
  const v = f.ctx._voices._map[b];
  delete f.ctx._voices._map[b];
  log = [];
  f.router.dispose();
  assert.deepStrictEqual(log, ['node.port.post:release', 'processor.port.close', 'node.port.close', 'node.disconnect']);
  assert.strictEqual(v.workletNode, null);
  assertDropped(processors.at(-1));
  assert.strictEqual(f.router.controlBuffer, null, 'router dropped its control-block view');
  assert(!f.router.sharesGuestMemory, 'router dropped its voice-map view');
  assert.strictEqual(f.router.liveNodes, 0);
  assert.deepStrictEqual(f.router.releaseReports(), { retired: 2, released: 2 });
  // Disposed for good: a late Play falls back to a BufferSource copy.
  const late = f.host.voice_open(8192, 1, 8);
  f.host.voice_play_ring(late, 4096, 8192, 0, 1);
  assert(!f.ctx._voices._map[late].workletNode, 'a disposed router never hands the audio thread memory again');
  assert.strictEqual(f.router.controlBuffer, null);
  f.ctx.stopAudio();
});

check('host-audio stopAudio: every node released before the context closes; router dropped', async () => {
  const f = await audioFixture();
  f.play(); f.play();
  const made = processors.slice(-2);
  log = [];
  f.ctx.stopAudio();
  assertReleaseOrder(log, 2);
  made.forEach(assertDropped);
  assert(f.sharedAudio.voiceWorkletRouter.disposed, 'the router sharedAudio keeps is disposed (inert, no views)');
  assert.strictEqual(f.sharedAudio.voiceWorkletRouter.activeSlots(), 0);
  assert.strictEqual(f.sharedAudio.voiceWorkletWatched, null, 'nor the closed context');
  assert.strictEqual(f.router.controlBuffer, null);
  assert.strictEqual(f.ctx._audioCtx, null);
  log = [];
  f.ctx.stopAudio();
  assert.deepStrictEqual(log, [], 'idempotent');
  // A new audio host on the same state builds a fresh router.
  const again = { _audioCtx: new StubAudioContext(), getMemory: () => f.memory, audioClockMs: () => 1000, sharedAudio: f.sharedAudio };
  createAudioHost(again, { profileNow: () => 0, profileEvent: () => {}, getHost: () => null });
  assert.notStrictEqual(f.sharedAudio.voiceWorkletRouter, f.router);
  assert(!f.sharedAudio.voiceWorkletRouter.disposed);
  again.stopAudio();
});

check('host-audio stopAudio: a throwing voice close cannot skip the release or the close', async () => {
  const f = await audioFixture({ workerMode: false });
  f.play();
  const made = processors.at(-1);
  f.ctx._voices.close = () => { throw new Error('controlled voice close failure'); };
  log = [];
  f.ctx.stopAudio();
  assertReleaseOrder(log, 1);
  assertDropped(made);
});

check('host-audio stopAudio: a running waveIn capture and a primed stream stop their microphone tracks', async () => {
  const f = await audioFixture({ workerMode: false });
  const tracks = [];
  const stream = () => { const t = { stopped: false, stop() { this.stopped = true; } }; tracks.push(t); return { getTracks: () => [t] }; };
  const waveIn = f.sharedAudio.waveIn;
  assert(waveIn && waveIn.devices, 'waveIn state lives on sharedAudio');
  let disconnects = 0;
  const node = () => ({ disconnect() { disconnects++; } });
  waveIn.devices.set(7, { handle: 7, running: true, stream: stream(), source: node(), processor: node(), silentGain: node(), queue: [] });
  waveIn.primedCapture = { claimed: false, stream: stream(), timer: 0, promise: null };
  let pendingResolve;
  f.ctx.stopAudio();
  assert(tracks.every(t => t.stopped), 'every capture track stopped');
  assert.strictEqual(disconnects, 3);
  assert.strictEqual(waveIn.devices.size, 0);
  assert.strictEqual(waveIn.primedCapture, null);
  // A capture still being granted is stopped when it arrives.
  const late = stream();
  waveIn.primedCapture = { claimed: false, stream: null, timer: 0,
    promise: new Promise(r => { pendingResolve = r; }) };
  f.ctx.stopAudio();
  pendingResolve(late);
  await new Promise(r => setImmediate(r));
  assert(tracks.every(t => t.stopped), 'a late-granted capture is stopped too');
});

// ---- host.js release paths ----
const timers = [];
const sandbox = {
  console, URLSearchParams,
  setTimeout: (fn) => { timers.push(fn); return timers.length; },
  clearTimeout(id) { timers[id - 1] = null; },
  setInterval: () => 1, clearInterval() {},
  window: { WINE_THREADS: false }, location: { search: '' }, crossOriginIsolated: true,
};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'host.js'), 'utf8') +
  '\nglobalThis.WineAssembly = WineAssembly;', sandbox);
const fireTimers = () => { for (const fn of timers.splice(0)) if (fn) fn(); };

async function wineWithAudio() {
  const f = await audioFixture();
  const wine = new sandbox.WineAssembly();
  Object.assign(wine, { running: true, renderer: null, hostCtx: f.ctx, instance: { exports: {} },
    memory: { buffer: f.memory }, guestWorker: null, threadManager: null, _hostImports: { memory: {} },
    logToUI: () => {}, _deleteOwnSurfacePresentations: () => {} });
  // host.js owns the context (ctx._audioCtx is a getter over it in production).
  wine._audioCtx = f.ac;
  f.play(); f.play();
  return { f, wine, made: processors.slice(-2) };
}

for (const [label, stopArgs, deferred] of [
  ['stop() (guest exit, shell close)', { repaint: false }, true],
  ['stop({releaseNow:true}) (pagehide persisted or not)', { repaint: false, releaseNow: true }, false],
]) {
  check(`host.js ${label}: audio released before the memory goes`, async () => {
    const { f, wine, made } = await wineWithAudio();
    log = [];
    wine.stop(stopArgs);
    assertReleaseOrder(log, 2);
    made.forEach(assertDropped);
    assert.strictEqual(f.router.controlBuffer, null);
    if (deferred) { assert(wine.memory, 'ordinary stop releases a turn later'); fireTimers(); }
    assert.strictEqual(wine.memory, null, 'memory released');
    assert.strictEqual(wine._audioCtx, null);
  });
}

check('host.js failed launch: no audio imports, a primed context is still closed', async () => {
  const wine = new sandbox.WineAssembly();
  const ac = new StubAudioContext();
  Object.assign(wine, { running: false, renderer: null, hostCtx: null, instance: null, memory: { buffer: 1 },
    guestWorker: null, threadManager: null, logToUI: () => {}, _deleteOwnSurfacePresentations: () => {} });
  wine._audioCtx = ac;
  log = [];
  wine.stop({ repaint: false, releaseNow: true });
  assert.deepStrictEqual(log, ['ac.close']);
  assert.strictEqual(wine._audioCtx, null);
  assert.strictEqual(wine.memory, null);
});

check('host.js shell fallback: _releaseGuestMemory alone (stop() threw) still releases audio', async () => {
  const { f, wine, made } = await wineWithAudio();
  wine._stopped = true;
  log = [];
  wine._releaseGuestMemory();
  assertReleaseOrder(log, 2);
  made.forEach(assertDropped);
  assert.strictEqual(f.router.controlBuffer, null);
  assert.strictEqual(wine.memory, null);
});

check('host.js: audio a Threads guest creates between stop() and release is released too', async () => {
  const { f, wine } = await wineWithAudio();
  wine.stop({ repaint: false });
  // A brokered DirectSound call lands after stop(): new context, new voice.
  const late = new StubAudioContext();
  wine._audioCtx = late;
  const id = f.host.voice_open(8192, 1, 8);
  f.host.voice_play_ring(id, 4096, 8192, 0, 1);
  assert(!f.ctx._voices._map[id].workletNode, 'the disposed router refuses the late ring');
  log = [];
  fireTimers();
  assert(log.includes('ac.close'), `late context closed at release: ${log.join(' ')}`);
  assert.strictEqual(late.state, 'closed');
  assert.strictEqual(wine.memory, null);
});

(async () => {
  let failures = 0;
  for (const [name, fn] of checks) {
    try { await fn(); console.log(`PASS ${name}`); }
    catch (error) { failures++; console.error(`FAIL ${name}\n${error.stack}`); }
  }
  console.log(`${checks.length - failures}/${checks.length} passed`);
  process.exit(failures ? 1 : 0);
})();
