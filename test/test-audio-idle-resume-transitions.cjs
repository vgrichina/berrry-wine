'use strict';
// Exercise the real idle watcher/wake bridge, rather than reproducing its policy.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createAudioHost } = require('../lib/host-audio');
const source = fs.readFileSync(path.join(__dirname, '../host.js'), 'utf8');
const names = ['wakeAudio', '_startAudioIdleWatch', '_isAudioHot', '_audioNeedsContext'];
const methods = names.map(name => {
  const found = source.match(new RegExp(`\\n  ${name}\\(\\)\\s*\\{[\\s\\S]*?\\n  \\}`));
  assert(found, `production method ${name}`);
  return found[0];
});
const idleMs = source.match(/static AUDIO_IDLE_SUSPEND_MS = (\d+);/);
assert(idleMs);
const lifecycle = new Function('WineAssembly', `return {${methods.join(',')}}`)(
  { AUDIO_IDLE_SUSPEND_MS: Number(idleMs[1]) });

class Node {
  connect(node) { return node; }
  disconnect() {}
}
class Context {
  constructor(deferred) {
    this.deferred = deferred;
    this.state = 'running'; this.currentTime = 8; this.destination = new Node();
    this.calls = []; this.started = []; this.pending = [];
  }
  createGain() { const n = new Node(); n.gain = { value: 1 }; return n; }
  createStereoPanner() { const n = new Node(); n.pan = { value: 0 }; return n; }
  createBuffer(channels, length, sampleRate) {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { length, sampleRate, duration: length / sampleRate, getChannelData: c => data[c] };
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
    if (this.deferred === 'running-promise') { this.state = 'running'; return Promise.resolve(); }
    if (!this.deferred) { this.state = 'running'; return; }
    return new Promise(resolve => this.pending.push(resolve));
  }
  finishResume() {
    this.state = 'running';
    for (const resolve of this.pending.splice(0)) resolve();
  }
}

let now = 100, tick;
const saved = { performance: globalThis.performance, setInterval: globalThis.setInterval };
globalThis.performance = { now: () => now };
globalThis.setInterval = fn => { tick = fn; return 1; };

function fixture(deferred) {
  now = 100;
  const ac = new Context(deferred), memory = new ArrayBuffer(8192), sharedAudio = {};
  new Uint8Array(memory).fill(192, 1024, 3072);
  const owner = { ...lifecycle, _audioCtx: ac, _sharedAudio: sharedAudio,
    _audioSchedulerNow: () => now };
  const ctx = { getMemory: () => memory, _audioCtx: ac, sharedAudio,
    wakeAudio: () => owner.wakeAudio() };
  owner.hostCtx = ctx;
  const { imports: host } = createAudioHost(ctx, {
    profileNow: () => 0, profileEvent: () => {}, getHost: () => host,
  });
  const id = host.voice_open(1024, 1, 8);
  host.voice_write_stream(id, 1024, 1024);
  host.voice_write_stream(id, 2048, 1024);
  ac.currentTime = 8.25;
  assert.equal(host.wave_out_pause(id), 0);
  assert.equal(host.voice_get_pos(id), 256);
  owner._startAudioIdleWatch();
  now = 20000; tick(); // all submission leases expired; idle begins
  now = 30000; tick();
  assert.deepEqual(ac.calls, ['suspend'], 'real idle watcher suspended the paused stream');
  assert.equal(ac.state, 'suspended');
  return { ac, ctx, host, id };
}
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
function assertTail(x) {
  const fresh = x.ac.started.slice(2);
  assert.equal(fresh.length, 2, 'restart schedules exactly the partial tail and second buffer');
  assert.deepEqual(fresh.map(n => [n.at, n.offset, n.stops]),
    [[8.25, 0.25, []], [9, 0, []]], 'literal starts/offsets survive resume resync');
  for (const n of fresh) assert.deepEqual(Array.from(n.buffer.getChannelData(0)), Array(1024).fill(0.5));
  assert.equal(x.host.voice_get_pos(x.id), 256, 'paused quarter second is not replayed');
  x.ac.currentTime = 8.5;
  assert.equal(x.host.voice_get_pos(x.id), 512, 'resumed byte cursor advances');
}

(async () => {
  let checks = 0;
  for (const deferred of [false, true, 'running-promise']) {
    const x = fixture(deferred);
    assert.equal(x.host.wave_out_restart(x.id), 0);
    assert(x.ac.calls.includes('resume'), 'restart must request context resume without a new PCM write');
    if (deferred === true) x.ac.finishResume();
    await flush();
    assert.equal(x.ac.state, 'running');
    assertTail(x);
    x.host.voice_close(x.id);
    console.log(`ok restart after idle (${deferred || 'synchronous'} resume)`); checks++;
  }
  for (const cancel of ['pause', 'stop', 'close']) {
    const x = fixture(true);
    x.host.wave_out_restart(x.id);
    if (cancel === 'pause') x.host.wave_out_pause(x.id);
    else x.host[`voice_${cancel}`](x.id);
    x.ac.finishResume(); await flush();
    assert.equal(x.ac.started.length, 2, `${cancel} cancels pending restart; no source resurrected`);
    if (cancel === 'pause') {
      assert.equal(x.host.voice_get_pos(x.id), 256);
      x.host.wave_out_restart(x.id); assertTail(x);
    }
    x.host.voice_close(x.id);
    console.log(`ok ${cancel} during pending resume`); checks++;
  }
  {
    const x = fixture(true);
    x.host.wave_out_restart(x.id);
    x.host.wave_out_restart(x.id);
    // A guest can queue more PCM while the context's resume is still pending.
    x.host.voice_write_stream(x.id, 1024, 1024);
    x.ac.finishResume(); await flush();
    assert.deepEqual(x.ac.started.slice(2).map(n => [n.at, n.offset, n.stops]),
      [[8.25, 0.25, []], [9, 0, []], [10, 0, []]],
      'repeated restart and a later submit preserve exactly one queued playback');
    x.host.voice_close(x.id);
    console.log('ok repeated restart plus PCM submit during pending resume'); checks++;
  }
  console.log(`PASS ${checks} idle/restart transitions (fake Web Audio only)`);
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => {
  globalThis.performance = saved.performance;
  globalThis.setInterval = saved.setInterval;
});
