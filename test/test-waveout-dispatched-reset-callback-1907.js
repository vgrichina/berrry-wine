#!/usr/bin/env node
'use strict';
// Invoke a host timeout already dispatched before Reset after the same guest
// header has been requeued. clearTimeout cannot recall a dispatched callback.
const assert = require('node:assert/strict');
const { createAudioHost } = require('../lib/host-audio');

const savedWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
const savedPerformance = Object.getOwnPropertyDescriptor(globalThis, 'performance');
let now = 0, nextTimer = 1;
const pending = new Map(), cleared = [];
const timers = {
  setTimeout(fn, ms) { const id = nextTimer++; pending.set(id, { fn, ms }); return id; },
  clearTimeout(id) { cleared.push(id); pending.delete(id); },
  setInterval() { throw new Error('waveOut needs no interval'); },
  clearInterval() {},
};
const node = () => ({ connect(n) { return n; }, disconnect() {},
  gain: { value: 1 }, pan: { value: 0 }, playbackRate: { value: 1 },
  start() {}, stop() {} });
const ac = { currentTime: 10, state: 'running', sampleRate: 1000,
  destination: node(), createGain: node, createStereoPanner: node,
  createBufferSource: node,
  createBuffer(channels, length, rate) {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { length, sampleRate: rate, duration: length / rate,
      getChannelData: ch => data[ch] };
  },
};
const memory = new ArrayBuffer(16384), dv = new DataView(memory), messages = [];
const ctx = { getMemory: () => memory, exports: {
  post_message_q(...args) { messages.push(args); return 1; },
} };
let host, handle;
try {
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { addEventListener() {} } });
  Object.defineProperty(globalThis, 'performance', { configurable: true, value: { now: () => now } });
  const audio = createAudioHost(ctx, { timers, getHost: () => host,
    readStr: () => '', readStrW: () => '', readVfsFile: () => null,
    readVfsFileAsync: async () => null, profileNow: () => 0, profileEvent() {} });
  host = audio.imports;
  ctx._voices._ac = ac; ctx._audioCtx = ac;
  handle = host.wave_out_open(1000, 1, 8, 1, 0x1234, 0);
  const voice = ctx._voices._map[handle];
  const submit = hdr => {
    dv.setUint32(hdr + 16, 0x12, true);
    assert.equal(host.wave_out_write(handle, 4096, 100), 0);
    assert.equal(host.wave_out_schedule_done(handle, hdr, hdr, 100), 0);
  };
  const dispatch = () => {
    assert.equal(pending.size, 1, 'one host poll ready to dispatch');
    const [id, timer] = pending.entries().next().value;
    pending.delete(id); // Event loop has dispatched it: cancellation is too late.
    return { id, invoke: timer.fn };
  };
  submit(512);
  const old = dispatch();
  now = 90;
  assert.equal(host.wave_out_reset(handle), 0);
  assert(cleared.includes(old.id), 'Reset attempted to cancel the dispatched timeout');
  assert.deepEqual(messages, [[0x1234, 0x3bd, handle, 512]], 'Reset returns old header exactly once');
  assert.equal(voice.streamChunks.length, 0);
  submit(512); // Reuse the exact guest header, with a new submission identity.
  submit(544);
  const chunks = voice.streamChunks.slice(), polls = voice.donePolls.slice();
  const newTimers = [...pending.keys()];

  // Old wall-clock deadline has passed, but the replacement is only 11ms old.
  // The suspended audio clock has played none of the replacement PCM.
  ac.state = 'suspended'; now = 101;
  old.invoke();
  assert.deepEqual(voice.streamChunks, chunks, 'stale completion must retain all replacement PCM');
  assert.deepEqual(voice.donePolls, polls, 'stale completion must preserve replacement polls');
  assert.deepEqual([...pending.keys()], newTimers, 'stale callback must not rearm or consume replacement timers');
  assert.equal(voice.timers.size, 2);
  assert.deepEqual(messages, [[0x1234, 0x3bd, handle, 512]], 'stale callback emits no replacement notification');
  for (const hdr of [512, 544]) assert.equal(dv.getUint32(hdr + 16, true), 0x12);

  // Repeated delivery of the retired callback also has no effects.
  old.invoke();
  assert.deepEqual([...pending.keys()], newTimers, 'retired callback cannot arm another timer');
  assert.equal(voice.timers.size, 2);

  const fire = id => { const timer = pending.get(id); assert(timer); pending.delete(id); timer.fn(); };
  ac.state = 'running'; ac.currentTime = 10.101; now = 191;
  fire(newTimers[0]);
  assert.equal(dv.getUint32(512 + 16, true), 3);
  assert.equal(dv.getUint32(544 + 16, true), 0x12, 'second header stays queued');
  assert.equal(voice.streamChunks.length, 1);
  ac.currentTime = 10.201; now = 291;
  fire(newTimers[1]);
  assert.equal(dv.getUint32(544 + 16, true), 3);
  assert.deepEqual(messages, [[0x1234, 0x3bd, handle, 512],
    [0x1234, 0x3bd, handle, 512], [0x1234, 0x3bd, handle, 544]],
  'replacement headers complete once in submission order');
  assert.equal(voice.streamChunks.length, 0);
  assert.equal(voice.donePolls.length, 0);
  assert.equal(voice.timers.size, 0);
  assert.equal(pending.size, 0);
  console.log('PASS production waveOut Reset/requeue ignores dispatched old completion and preserves new PCM, timers and notifications');
} finally {
  if (handle) host.wave_out_close(handle);
  if (ctx.stopAudio) ctx.stopAudio();
  pending.clear();
  if (savedWindow) Object.defineProperty(globalThis, 'window', savedWindow);
  else delete globalThis.window;
  if (savedPerformance) Object.defineProperty(globalThis, 'performance', savedPerformance);
  else delete globalThis.performance;
}
