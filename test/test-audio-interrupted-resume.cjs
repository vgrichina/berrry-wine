'use strict';
// Controlled platform interruption: resume may reject while interrupted, then
// statechange announces running. See AudioContext resume / interruption rules:
// https://webaudio.github.io/web-audio-api/#dom-audiocontext-resume
// https://chromium.googlesource.com/chromium/src/+/refs/heads/main/third_party/blink/renderer/modules/webaudio/audio_context.cc
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createAudioHost } = require('../lib/host-audio');
const source = fs.readFileSync(path.join(__dirname, '../host.js'), 'utf8');
const names = ['wakeAudio', '_startAudioIdleWatch', '_isAudioHot', '_audioNeedsContext'];
const methods = names.map(name => {
  const found = source.match(new RegExp(`\\n  ${name}\\(\\)\\s*\\{[\\s\\S]*?\\n  \\}`));
  assert(found, name); return found[0];
});
const lifecycle = new Function('WineAssembly', `return {${methods.join(',')}}`)(
  { AUDIO_IDLE_SUSPEND_MS: Number(source.match(/static AUDIO_IDLE_SUSPEND_MS = (\d+);/)[1]) });
const task = () => new Promise(resolve => setImmediate(resolve));
class Node {
  connect(n) { return n; }
  disconnect() {}
}
class Context {
  constructor() {
    this.state = 'running'; this.currentTime = 8; this.destination = new Node();
    this.started = []; this.listeners = new Set(); this.pending = [];
    this.calls = []; this.interruption = false;
  }
  addEventListener(name, fn) { assert.equal(name, 'statechange'); this.listeners.add(fn); }
  removeEventListener(name, fn) { assert.equal(name, 'statechange'); this.listeners.delete(fn); }
  event() { for (const fn of [...this.listeners]) fn(); }
  createGain() { const n = new Node(); n.gain = { value: 1 }; return n; }
  createStereoPanner() { const n = new Node(); n.pan = { value: 0 }; return n; }
  createBuffer(channels, length, sampleRate) {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { length, sampleRate, getChannelData: c => data[c] };
  }
  createBufferSource() {
    const n = new Node(); n.playbackRate = { value: 1 }; n.stops = [];
    n.start = (at, offset) => { n.at = at; n.offset = offset; this.started.push(n); };
    n.stop = at => n.stops.push(at);
    return n;
  }
  suspend() { this.calls.push('suspend'); this.state = 'suspended'; return Promise.resolve(); }
  resume() {
    this.calls.push('resume');
    if (this.interruption) {
      if (!this.deferredState) this.state = 'interrupted';
      setImmediate(() => { if (this.state !== 'closed') this.state = 'interrupted'; this.event(); });
      return Promise.reject(new DOMException('Cannot resume an interrupted AudioContext', 'InvalidStateError'));
    }
    return new Promise((resolve, reject) => this.pending.push({ resolve, reject }));
  }
  interruptPending() {
    this.interruption = true; this.state = 'interrupted';
    for (const p of this.pending.splice(0)) p.reject(new DOMException('Interrupted', 'InvalidStateError'));
    setImmediate(() => this.event());
  }
  restore() {
    this.interruption = false; this.state = 'running';
    // Promise reactions precede the separately queued statechange event.
    for (const p of this.pending.splice(0)) p.resolve();
    setImmediate(() => this.event());
  }
}
let now, tick;
const saved = { performance: globalThis.performance, setInterval: globalThis.setInterval };
globalThis.performance = { now: () => now };
globalThis.setInterval = fn => { tick = fn; return 1; };
function fixture(mode) {
  now = 100;
  const ac = new Context(), memory = new ArrayBuffer(8192), sharedAudio = {};
  const bytes = new Uint8Array(memory);
  bytes.fill(160, 1024, 2048); bytes.fill(192, 2048, 3072); bytes.fill(64, 3072, 4096);
  const owner = { ...lifecycle, _audioCtx: ac, _sharedAudio: sharedAudio, _audioSchedulerNow: () => now };
  const ctx = { getMemory: () => memory, _audioCtx: ac, sharedAudio, wakeAudio: () => owner.wakeAudio() };
  owner.hostCtx = ctx;
  const { imports: host } = createAudioHost(ctx, { profileNow: () => 0, profileEvent: () => {}, getHost: () => host });
  const id = host.wave_out_open(1024, 1, 8, 0);
  host.wave_out_write(id, 1024, 1024); host.wave_out_write(id, 2048, 1024);
  ac.currentTime = 8.25; host.wave_out_pause(id);
  assert.equal(host.wave_out_get_pos(id), 256);
  owner._startAudioIdleWatch(); now = 20000; tick(); now = 30000; tick();
  assert.equal(ac.state, 'suspended', 'actual idle watcher suspends');
  if (mode === 'hidden' || mode === 'deferred-state') ac.interruption = true;
  if (mode === 'deferred-state') ac.deferredState = true;
  if (mode === 'interrupted') { ac.interruption = true; ac.state = 'interrupted'; ac.event(); }
  return { ac, ctx, host, id };
}
function tail(x, extra) {
  const nodes = x.ac.started.slice(2);
  assert.deepEqual(nodes.map(n => [n.at, n.offset, n.stops]), extra
    ? [[8.25, 0.25, []], [9, 0, []], [10, 0, []]] : [[8.25, 0.25, []], [9, 0, []]],
  'restored running schedules exactly the retained partial tail and queued PCM');
  assert.deepEqual(nodes.map(n => [...new Set(n.buffer.getChannelData(0))]), extra
    ? [[0.25], [0.5], [-0.5]] : [[0.25], [0.5]], 'literal decoded PCM');
  assert.equal(x.host.wave_out_get_pos(x.id), 256);
  x.ac.currentTime = 8.5; assert.equal(x.host.wave_out_get_pos(x.id), 512);
}
(async () => {
  let checks = 0;
  for (const mode of ['hidden', 'pending', 'interrupted', 'deferred-state']) {
    const x = fixture(mode);
    x.host.wave_out_restart(x.id);
    if (mode === 'pending') x.ac.interruptPending();
    await task();
    const calls = x.ac.calls.length;
    x.host.wave_out_write(x.id, 3072, 1024);
    await task();
    if (mode !== 'deferred-state') x.host.wave_out_restart(x.id);
    assert.equal(x.ac.calls.length, calls, 'PCM/repeated restart never try to resume interrupted context');
    assert.equal(x.ac.started.length, 2, 'no source scheduled into interrupted clock');
    assert.equal(x.host.wave_out_get_pos(x.id), 256);
    x.ac.restore(); await task(); tail(x, true);
    x.ac.event(); await task(); assert.equal(x.ac.started.length, 5, 'duplicate event cannot replay tail');
    x.host.wave_out_close(x.id); assert.equal(x.ac.listeners.size, 0, 'pending recovery listener released');
    console.log(`ok ${mode}: rejected or interrupted restart recovers retained PCM`); checks++;
  }
  for (const mode of ['hidden', 'pending', 'deferred-state']) for (const cancel of ['pause', 'stop', 'close', 'context-close']) {
    const x = fixture(mode); x.host.wave_out_restart(x.id);
    // Cancellation before rejected promise reactions/statechange are delivered.
    if (cancel === 'pause') x.host.wave_out_pause(x.id);
    else if (cancel === 'context-close') { x.ac.state = 'closed'; x.ac.event(); }
    else x.host[`voice_${cancel}`](x.id);
    if (mode === 'pending') {
      if (cancel === 'context-close') {
        for (const p of x.ac.pending.splice(0)) p.reject(new DOMException('Closed', 'InvalidStateError'));
      } else x.ac.interruptPending();
    }
    await task();
    assert.equal(x.ac.listeners.size, 0, 'cancellation releases pending recovery listener');
    if (cancel !== 'context-close') x.ac.restore();
    await task(); assert.equal(x.ac.started.length, 2, `${cancel} prevents late resurrection`);
    if (cancel === 'pause') { x.host.wave_out_restart(x.id); tail(x, false); }
    x.host.wave_out_close(x.id);
    console.log(`ok ${mode}: ${cancel} cancels recovery`); checks++;
  }
  {
    const x = fixture('pending'); x.host.wave_out_restart(x.id);
    // Permission/activation failure does not imply an interruption. A fresh
    // explicit Restart must still be able to retry a suspended context.
    for (const p of x.ac.pending.splice(0)) p.reject(new DOMException('Denied', 'NotAllowedError'));
    await task();
    assert.equal(x.ac.state, 'suspended'); assert.equal(x.ac.started.length, 2);
    const calls = x.ac.calls.length;
    x.host.wave_out_restart(x.id); assert(x.ac.calls.length > calls);
    x.ac.restore(); await task(); tail(x, false);
    x.host.wave_out_close(x.id); assert.equal(x.ac.listeners.size, 0);
    console.log('ok ordinary suspended rejection permits explicit retry'); checks++;
  }
  console.log(`PASS ${checks} interrupted recovery cases (controlled Web Audio, no audibility claim)`);
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => Object.assign(globalThis, saved));
