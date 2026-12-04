'use strict';
// Production waveOut and wake lifecycle with a controlled Web Audio clock.
// Literal PCM and source schedules are the oracle; no audibility claim.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createAudioHost } = require('../lib/host-audio');
const source = fs.readFileSync(path.join(__dirname, '../host.js'), 'utf8');
const wake = source.match(/\n  wakeAudio\(\)\s*\{[\s\S]*?\n  \}/);
assert(wake);
const lifecycle = new Function('return {' + wake[0] + '}')();
class Node {
  connect(n) { return n; }
  disconnect() {}
}
class Context {
  constructor() {
    this.state = 'running'; this.currentTime = 8; this.destination = new Node();
    this.listeners = new Set(); this.started = []; this.pending = [];
  }
  addEventListener(name, fn) { assert.equal(name, 'statechange'); this.listeners.add(fn); }
  removeEventListener(name, fn) { assert.equal(name, 'statechange'); this.listeners.delete(fn); }
  event() { for (const fn of [...this.listeners]) fn(); }
  transition(state) { this.state = state; this.event(); }
  resume() { return new Promise((resolve, reject) => this.pending.push({ resolve, reject })); }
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
}
function fixture() {
  const ac = new Context(), memory = new ArrayBuffer(8192);
  const bytes = new Uint8Array(memory);
  bytes.fill(160, 1024, 2048); bytes.fill(192, 2048, 3072); bytes.fill(64, 3072, 4096);
  const owner = { ...lifecycle, _audioCtx: ac };
  const ctx = { getMemory: () => memory, _audioCtx: ac, sharedAudio: {}, wakeAudio: () => owner.wakeAudio() };
  owner.hostCtx = ctx;
  const { imports: host } = createAudioHost(ctx, { profileNow: () => 0, profileEvent: () => {}, getHost: () => host });
  const id = host.wave_out_open(1024, 1, 8, 0);
  host.wave_out_write(id, 1024, 1024); host.wave_out_write(id, 2048, 1024);
  assert.deepEqual(ac.started.map(n => [n.at, n.buffer.getChannelData(0)[0]]), [[8, .25], [9, .5]]);
  return { ac, ctx, owner, host, id };
}
const task = () => new Promise(resolve => setImmediate(resolve));
(async () => {
  const x = fixture();
  try {
    x.ac.currentTime = 8.25;
    x.ac.transition('interrupted');
    x.host.wave_out_write(x.id, 3072, 1024);
    assert.equal(x.ac.started.length, 2, 'interrupted PCM is not scheduled');
    x.ac.transition('running'); await task();
    assert.deepEqual(x.ac.started.map(n => n.stops), [[0], [0]],
      'automatic interrupted -> running retires both scheduled stale sources');
    x.host.wave_out_write(x.id, 3072, 1024);
    const fresh = x.ac.started[2];
    assert.equal(fresh.at, 8.25, 'fresh PCM starts at recovered now');
    assert.deepEqual([...new Set(fresh.buffer.getChannelData(0))], [-.5]);
    assert.equal(x.host.wave_out_get_pos(x.id), 3072, 'fresh byte clock skips stale submissions');
    x.ac.event(); x.ac.event(); await task();
    assert.deepEqual(fresh.stops, [], 'repeated running events preserve fresh audio');
    assert.equal(x.ac.started.length, 3);
    console.log('PASS automatic unpaused interruption recovery and repeated running');
  } finally { x.ctx.stopAudio(); }
  {
    const x = fixture();
    try {
      x.ac.transition('interrupted'); x.ac.transition('running');
      assert.deepEqual(x.ac.started.map(n => n.stops), [[0], [0]],
        'automatic recovery retires stale sources without another guest write');
      console.log('PASS recovery without interrupted PCM submission');
    } finally { x.ctx.stopAudio(); }
  }
  for (const order of ['event-first', 'promise-first']) {
    const x = fixture();
    try {
      x.ac.currentTime = 8.25;
      x.ac.transition('suspended');
      x.owner.wakeAudio();
      assert.equal(x.ac.pending.length, 1);
      x.ac.state = 'running';
      if (order === 'event-first') x.ac.event();
      else { x.ac.pending.shift().resolve(); await task(); }
      assert.deepEqual(x.ac.started.map(n => n.stops), [[0], [0]]);
      x.host.wave_out_write(x.id, 3072, 1024);
      const fresh = x.ac.started[2];
      if (order === 'event-first') x.ac.pending.shift().resolve();
      else x.ac.event();
      await task();
      assert.deepEqual(fresh.stops, [], 'resume plus statechange does not resync twice');
      assert.equal(fresh.at, 8.25);
      assert.deepEqual([...new Set(fresh.buffer.getChannelData(0))], [-.5]);
      console.log('PASS explicit resume and statechange ' + order);
    } finally { x.ctx.stopAudio(); }
  }
  for (const retire of ['closed', 'replaced']) {
    const x = fixture();
    try {
      x.ac.transition('suspended'); x.owner.wakeAudio();
      // A successful resume reaction is queued before the old host is retired.
      const queuedListeners = [...x.ac.listeners];
      x.ac.state = 'running'; x.ac.pending.shift().resolve();
      if (retire === 'closed') x.ac.transition('closed');
      x.ctx.stopAudio();
      const replacement = new Context();
      x.ctx._audioCtx = replacement; x.owner._audioCtx = replacement;
      const id = x.host.wave_out_open(1024, 1, 8, 0);
      x.host.wave_out_write(id, 3072, 1024);
      const fresh = replacement.started[0];
      const oldStops = x.ac.started.map(n => [...n.stops]);
      for (const listener of queuedListeners) listener();
      x.ac.event(); await task(); x.ac.event();
      assert.deepEqual(fresh.stops, [], 'old listeners and resume callbacks cannot retire replacement audio');
      assert.equal(replacement.started.length, 1);
      assert.deepEqual(x.ac.started.map(n => n.stops), oldStops, 'retired context events are inert');
      assert.equal(x.ac.listeners.size, 0, 'old lifecycle listener released');
      console.log('PASS ' + retire + ' context ignores stale callbacks');
    } finally { x.ctx.stopAudio(); }
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
