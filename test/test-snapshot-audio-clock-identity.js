#!/usr/bin/env node
'use strict';
// Windows 98 emulated audio/state compatibility. Silent authored PCM only;
// no original media, browser, native Worker, timer sleeps or generated music.
const assert = require('node:assert/strict');
const { createAudioHost } = require('../lib/host-audio');
const { createSnapshotRegistry } = require('../lib/snapshot/registry');
const { registerAudioPart } = require('../lib/snapshot/audio-part');
const { createWorkletRouter } = require('../lib/audio-worklet-host');
const codec = require('../lib/snapshot/codec');

const oldWindow = globalThis.window;
const oldNode = globalThis.AudioWorkletNode;
const oldProcessor = globalThis.AudioWorkletProcessor;
globalThis.window = { addEventListener() {}, removeEventListener() {} };
let processorPort;
globalThis.AudioWorkletProcessor = class { constructor() { this.port = processorPort; } };
const { WineVoiceProcessor } = require('../lib/audio-voice-worklet');
class Port {
  postMessage(data) { this.peer.onmessage?.({ data: structuredClone(data) }); }
  close() { this.onmessage = null; }
}
const node = () => ({ connect() {}, disconnect() {} });
const param = () => ({ value: 1, setValueAtTime(v) { this.value = v; } });
globalThis.AudioWorkletNode = class {
  constructor(ac, name, options) {
    assert.equal(name, 'wine-voice');
    this.port = new Port(); processorPort = new Port();
    this.port.peer = processorPort; processorPort.peer = this.port;
    this.processor = new WineVoiceProcessor({ processorOptions: { ...options.processorOptions, contextRate: ac.sampleRate } });
  }
  connect() {}
  disconnect() {}
  render(frames) { return this.processor.process([], [[new Float32Array(frames), new Float32Array(frames)]]); }
};

function audioContext(time) {
  return {
    ...node(), currentTime: time, sampleRate: 8000, state: 'suspended', destination: node(),
    sources: [], audioWorklet: { addModule: async () => {} },
    addEventListener() {}, removeEventListener() {},
    async suspend() { this.state = 'suspended'; },
    async resume() { this.state = 'running'; },
    async close() { this.state = 'closed'; },
    createGain: () => ({ ...node(), gain: param() }),
    createStereoPanner: () => ({ ...node(), pan: param() }),
    createBuffer(channels, length, rate) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { numberOfChannels: channels, length, sampleRate: rate, duration: length / rate, getChannelData: c => data[c] };
    },
    createBufferSource() {
      const source = { ...node(), playbackRate: param(), loop: false,
        start(when, offset) { this.started = { when, offset }; }, stop() { this.stopped = true; } };
      this.sources.push(source); return source;
    },
  };
}
function boot(time, { browser = true, guestClock = true } = {}) {
  const memory = new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true });
  const ac = audioContext(time), signals = [];
  const router = createWorkletRouter({ maxVoices: 4, rpc: null });
  const ctx = { getMemory: () => memory.buffer, exports: { memory },
    snapshotBrowserClock: browser, audioWorklet: true,
    sharedAudio: { voiceWorkletRouter: router, ...(guestClock ? { audioClockMs: () => 1000 } : {}) } };
  const timers = new Map(); let timerId = 0;
  const add = fn => { timers.set(++timerId, fn); return timerId; };
  let host;
  const audio = createAudioHost(ctx, {
    readStr: () => '', readStrW: () => '', readVfsFile: () => null, readVfsFileAsync: async () => null,
    profileNow: () => 0, profileEvent() {}, getHost: () => host,
    timers: { setTimeout: add, setInterval: add, clearTimeout: id => timers.delete(id), clearInterval: id => timers.delete(id) },
  });
  host = { ...audio.imports, set_event: handle => { signals.push(handle); return 1; } };
  ctx._voices._ac = ac; ctx._audioCtx = ac;
  const registry = createSnapshotRegistry();
  registerAudioPart(registry, ctx, { session: true });
  return { ctx, ac, memory, registry, router, signals, timers, vm: ctx._voices };
}
function voice(A, state) {
  const id = A.vm.open(8000, 1, 8), v = A.vm._map[id];
  Object.assign(v, { mode: 'snapshot', snapshotBytes: 8000, snapshotLoop: false,
    snapshotPlaying: false, snapshotStartMs: null, ringPtr: 0x2000, ringLen: 8000, lastDuration: 1,
    ...state });
  return v;
}
const graph = A => A.ctx._audioGraphSnapshot.capture().data;
const part = A => A.registry.save()[0];
const digest = A => A.registry.digests().audio;
async function restore(A, epoch, options) {
  const saved = A.registry.save(), B = boot(epoch, options);
  new Uint8Array(B.memory.buffer).set(new Uint8Array(A.memory.buffer));
  await B.registry.restore(saved);
  return B;
}
async function retire(A) { await A.ctx._audioGraphSnapshot.retire(); }
const cases = [];
function test(name, fn) { cases.push({ name, fn }); }

for (const state of ['inactive', 'ended', 'paused']) test(state + ' exact historical timestamp', async () => {
  const A = boot(81.885170068);
  const v = voice(A, { playStart: state === 'inactive' ? 0 : 7.128526077, paused: state === 'paused' });
  const saved = graph(A), hash = digest(A);
  for (const epoch of [0, 0.003, 2 ** 20 + 0.125]) {
    const B = await restore(A, epoch);
    assert.deepEqual(graph(B), saved);
    assert.equal(digest(B), hash, 'whole audio part, no field masks');
    assert.equal(B.vm._map[v.id].currentSrc, null, 'inactive/ended state stays silent');
    const C = await restore(B, 123.000000001);
    assert.deepEqual(graph(C), saved);
    assert.equal(digest(C), hash);
    await retire(B); await retire(C);
  }
  await retire(A);
});

test('all voices and the retained nanosecond offsets remain exact', async () => {
  const A = boot(81.885170068);
  // Scalar observations from the failed production summary, not media.
  const offsets = [-81.88517006800001, -74.756643991, -0.406349206,
    -1.683446712, -1.3583673470000002, -0.719818594, null];
  for (const offset of offsets) voice(A, { playStart: offset === null ? null : A.ac.currentTime + offset });
  const saved = graph(A);
  saved.voices.forEach((g, i) => { g.playStart = offsets[i]; });
  for (const epoch of [0.003, 2 ** 20 + 0.125]) {
    const B = boot(epoch);
    for (const g of saved.voices) voice(B, { id: g.id });
    await B.ctx._audioGraphSnapshot.rebuild(saved);
    assert.deepEqual(graph(B), saved, 'every saved scalar stays significant, including null');
    const C = await restore(B, 123.000000001);
    assert.deepEqual(graph(C), saved); assert.equal(digest(C), digest(B));
    const w = B.vm._map[saved.voices[0].id];
    const before = graph(B).voices[0].playStart;
    w.playStart += 0.000000002;
    assert.notEqual(graph(B).voices[0].playStart, before, 'a real 2ns write invalidates the offset anchor');
    await retire(B); await retire(C);
  }
  await retire(A);
});

for (const paused of [false, true]) test('waveOut stream paused=' + paused, async () => {
  const A = boot(81.885170068);
  const v = voice(A, { mode: 'stream', bytesWritten: 8000, playStart: 0,
    snapshotPlaying: false, paused, pausedPosition: 1000, freq: 12000,
    streamStartTime: A.ac.currentTime - 0.125, nextTime: A.ac.currentTime + 0.5 });
  v.streamChunks.push({ startByte: 0, endByte: 8000, byteLength: 8000, buffer: A.ac.createBuffer(1, 8000, 8000) });
  const saved = graph(A), B = await restore(A, 0), w = B.vm._map[v.id];
  assert.deepEqual(graph(B), saved); assert.equal(digest(B), digest(A));
  assert.equal(w.sources.size, paused ? 0 : 1);
  assert.equal(w.pausedPosition, 1000);
  if (!paused) {
    assert.equal(w.streamChunks[0].source.started.offset, Math.floor(saved.voices[0].streamPos) / 8000);
    assert.equal(w.streamChunks[0].source.playbackRate.value, 1.5);
  }
  const C = await restore(B, 10.25);
  assert.deepEqual(graph(C), saved); assert.equal(digest(C), digest(B));
  await retire(A); await retire(B); await retire(C);
});

for (const running of [false, true]) test('context running intent=' + running, async () => {
  const A = boot(81.885170068);
  A.ac.state = running ? 'running' : 'suspended';
  voice(A, { playStart: 0 });
  const B = await restore(A, 0.003);
  assert.equal(graph(B).context.running, running);
  assert.equal(B.ac.state, 'suspended', 'restore stays parked until owner releases it');
  await B.ctx._audioGraphSnapshot.releaseContext(true);
  assert.equal(B.ac.state, running ? 'running' : 'suspended');
  await retire(A); await retire(B);
});

for (const loop of [false, true]) for (const scale of [0.5, 1, 1.5]) test(`playing loop=${loop} rate=${scale}`, async () => {
  const A = boot(81.885170068, { guestClock: false });
  const v = voice(A, { snapshotPlaying: true, snapshotLoop: loop, freq: 8000 * scale,
    playStart: loop ? 0 : A.ac.currentTime - 0.406349206 / scale });
  v.currentSrc = A.ac.createBufferSource(); v.currentSrc.buffer = A.ac.createBuffer(1, 8000, 8000);
  const saved = graph(A), hash = digest(A), elapsed = saved.voices[0].ringSec;
  const B = await restore(A, 2 ** 20 + 0.125, { guestClock: false }), w = B.vm._map[v.id];
  assert.deepEqual(graph(B), saved);
  assert.equal(digest(B), hash);
  assert.equal(w.currentSrc.loop, loop);
  assert.equal(w.currentSrc.playbackRate.value, scale);
  assert.equal(w.currentSrc.started.offset, elapsed % 1, 'audible phase is independent of historical timestamp');
  // An exact binary clock advance avoids conflating test arithmetic with
  // host quantization. Compare the canonical ring phase and real getPos.
  B.ac.currentTime += 1 / 64;
  const expected = (elapsed + scale / 64) % (loop ? 1 : Infinity);
  assert.equal(graph(B).voices[0].ringSec, Math.round(expected / 1e-9) * 1e-9);
  assert.equal(B.vm.getPos(v.id), Math.floor(expected * 8000));
  B.vm.setFreq(v.id, 4000);
  B.ac.currentTime += 1 / 64;
  const after = (expected + 0.5 / 64) % (loop ? 1 : Infinity);
  assert.equal(graph(B).voices[0].ringSec, Math.round(after / 1e-9) * 1e-9, 'rate edit keeps restored phase');
  const C = await restore(B, 0, { guestClock: false });
  assert.deepEqual(graph(C), graph(B));
  assert.equal(digest(C), digest(B));
  if (!loop) { w.currentSrc.onended(); assert.equal(w.snapshotPlaying, false); assert.equal(w.currentSrc, null); }
  await retire(A); await retire(B); await retire(C);
});

test('notify offsets, exact roundtrip and real event crossing', async () => {
  const A = boot(81.885170068), v = voice(A, { playStart: 0 });
  const view = new DataView(A.memory.buffer);
  view.setUint32(128, 100, true); view.setUint32(132, 77, true);
  assert.equal(A.vm.notifySet(v.id, 128, 1, 8000), 0);
  A.vm.notifyStart(v, 8000, 0, true);
  const saved = graph(A), B = await restore(A, 2 ** 20 + 0.125), w = B.vm._map[v.id];
  assert.deepEqual(graph(B), saved); assert.equal(digest(B), digest(A));
  assert(B.vm._notifyLive.has(w), 'notify membership follows restored live voice');
  B.ac.currentTime += 1 / 64; B.vm.notifyPump();
  assert.deepEqual(B.signals, [77]); B.vm.notifyPump(); assert.deepEqual(B.signals, [77]);
  assert.notEqual(digest(B), digest(A), 'advanced notify state is significant');
  await retire(A); await retire(B);
});

test('relative instant precision survives rebasing without masking writes', async () => {
  const A = boot(81.885170068), v = voice(A, { playStart: 0 });
  v.notify = { clockSource: A.ac, clock: A.ac.currentTime * 1000, segments: [] };
  const saved = graph(A);
  saved.voices[0].nextTime = 0.000000001;
  saved.voices[0].notify.clock = -1358.3673470000002;
  saved.voices[0].notify.segments = [{ at: -719.818594, raw: 0.125, rate: 8000 }];
  const B = boot(2 ** 20 + 0.125), w = voice(B, { playStart: 0 });
  w.notify = { clockSource: B.ac, clock: 0, segments: [] };
  await B.ctx._audioGraphSnapshot.rebuild(saved);
  assert.deepEqual(graph(B), saved);
  const before = graph(B);
  w.notify.segments[0].at += 0.0001;
  assert.notDeepEqual(graph(B), before, 'a real notify-segment write remains significant');
  const C = await restore(B, 0.003);
  assert.deepEqual(graph(C), graph(B)); assert.equal(digest(C), digest(B));
  await retire(A); await retire(B); await retire(C);
});

test('worklet processor phase/progress and historical timestamp', async () => {
  const A = boot(81.885170068), v = voice(A, { playStart: 0, snapshotLoop: true, freq: 12000 });
  const view = new DataView(A.memory.buffer);
  view.setUint32(128, 100, true); view.setUint32(132, 77, true);
  assert.equal(A.vm.notifySet(v.id, 128, 1, 8000), 0);
  A.vm.notifyStart(v, 8000, 0, true); v.snapshotPlaying = true;
  await A.router.awaitModule(A.ac);
  assert(A.router.route(A.ctx, A.ac, v, A.memory.buffer, v.ringPtr, v.ringLen, 31, true));
  A.vm.notifyWorklet(v);
  v.workletNode.render(7);
  await A.ctx._audioGraphSnapshot.settleWorklets();
  const saved = graph(A), hash = digest(A), cursor = A.router.cursorOf(v), progress = A.router.progressOf(v);
  const B = await restore(A, 2 ** 20 + 0.125), w = B.vm._map[v.id];
  assert.deepEqual(graph(B), saved); assert.equal(digest(B), hash);
  assert.equal(w.currentSrc, null, 'worklet remains the sole renderer');
  assert.equal(B.router.cursorOf(w), cursor); assert.deepEqual(B.router.progressOf(w), progress);
  assert.equal(w.notify.workletBase, v.notify.workletBase);
  w.workletNode.render(7); v.workletNode.render(7);
  assert.equal(B.router.cursorOf(w), A.router.cursorOf(v));
  assert.deepEqual(B.router.progressOf(w), A.router.progressOf(v));
  await A.ctx._audioGraphSnapshot.settleWorklets(); await B.ctx._audioGraphSnapshot.settleWorklets();
  assert.notEqual(digest(B), hash, 'actual processor cursor/progress changes the complete digest');
  assert.deepEqual(graph(B), graph(A));
  await retire(A); await retire(B);
});

test('changed timestamp, rate, cursor, activity and notify are significant', async () => {
  const A = boot(81.885170068), v = voice(A, { playStart: 0 });
  const B = await restore(A, 2 ** 20 + 0.125), w = B.vm._map[v.id], hash = digest(B);
  for (const [key, changed] of [['playStart', w.playStart + 0.000001], ['freq', 12000], ['snapshotStartByte', 17], ['snapshotPlaying', true]]) {
    const before = w[key]; w[key] = changed; assert.notEqual(digest(B), hash, key + ' must not be masked');
    if (before === undefined) delete w[key]; else w[key] = before;
    assert.equal(digest(B), hash);
  }
  const chunk = part(B), tampered = { ...chunk, version: chunk.version + 1 };
  await assert.rejects(B.registry.restore([tampered]), /version/);
  assert.equal(codec.digestEncoded(part(B)), codec.digestEncoded(part(A)));
  await retire(A); await retire(B);
});

test('ordinary Stop and new Play invalidate the derived render clock', async () => {
  const A = boot(81.885170068, { guestClock: false });
  const v = voice(A, { playStart: A.ac.currentTime, snapshotPlaying: true });
  v.currentSrc = A.ac.createBufferSource(); v.currentSrc.buffer = A.ac.createBuffer(1, 8000, 8000);
  const B = await restore(A, 16, { guestClock: false }), w = B.vm._map[v.id];
  B.vm.stop(v.id); B.vm.setFreq(v.id, 4000);
  // Frozen clock, same numeric playStart, different source and rate.
  B.vm.playRing(v.id, w.ringPtr, w.ringLen, 0, 0, 0);
  assert.equal(w.playStart, 16);
  B.ac.currentTime += 1 / 64;
  assert.equal(graph(B).voices[0].ringSec, 0.0078125);
  assert.equal(B.vm.getPos(v.id), 62);
  await retire(A); await retire(B);
});

(async () => {
  let failures = 0;
  try {
    for (const c of cases) {
      try { await c.fn(); console.log('PASS ' + c.name); }
      catch (error) { failures++; console.error('FAIL ' + c.name + ': ' + error.message.slice(0, 1200)); }
    }
    console.log(JSON.stringify({ cases: cases.length, passed: cases.length - failures, failed: failures }));
    if (failures) process.exitCode = 1;
  } finally {
    globalThis.window = oldWindow; globalThis.AudioWorkletNode = oldNode; globalThis.AudioWorkletProcessor = oldProcessor;
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
