#!/usr/bin/env node
'use strict';
// voice_set_fx (IDirectSoundBuffer8::SetFX on a DirectMusic audiopath buffer,
// GM8.1 sound_effect_set): the host splices one Web Audio stage per effect
// between the voice gain and its stereo panner, in chain order, rebuilds it on
// change, removes it on 0 or close, and rejects a kind it does not know.
const assert = require('assert');

globalThis.window = { addEventListener() {}, removeEventListener() {} };
const { createAudioHost } = require('../lib/host-audio');

function fakeAudioContext() {
  let nodeId = 0;
  const live = new Set();
  class Param { constructor(v) { this.value = v; } setValueAtTime(v) { this.value = v; } cancelScheduledValues() {} }
  class Node {
    constructor(kind) { this.kind = kind; this.id = ++nodeId; this.outputs = []; }
    connect(n) { this.outputs.push(n); live.add(this); return n; }
    disconnect() { this.outputs = []; live.delete(this); }
  }
  const make = (kind, params = {}) => Object.assign(new Node(kind),
    Object.fromEntries(Object.entries(params).map(([k, v]) => [k, new Param(v)])));
  return {
    live, currentTime: 0, state: 'running', sampleRate: 8000,
    addEventListener() {}, removeEventListener() {}, close() {},
    destination: new Node('destination'),
    createGain: () => make('gain', { gain: 1 }),
    createStereoPanner: () => make('pan', { pan: 0 }),
    createDelay: () => make('delay', { delayTime: 0 }),
    createBiquadFilter: () => make('biquad', { frequency: 350, Q: 1, gain: 0 }),
    createWaveShaper: () => make('shaper'),
    createDynamicsCompressor: () => make('compressor', { threshold: -24, ratio: 12, knee: 30, attack: 0.003, release: 0.25 }),
    createConvolver: () => make('convolver'),
    createOscillator: () => {
      const o = make('osc', { frequency: 440 });
      o.start = () => { o.started = true; }; o.stop = () => { o.stopped = true; };
      return o;
    },
    createBuffer(ch, len, rate) {
      const data = Array.from({ length: ch }, () => new Float32Array(len));
      return { numberOfChannels: ch, length: len, sampleRate: rate, getChannelData: c => data[c] };
    },
    createBufferSource: () => { const n = make('source', { playbackRate: 1 }); n.start = () => {}; n.stop = () => {}; return n; },
  };
}

const mem = new WebAssembly.Memory({ initial: 1 });
const ctx = { getMemory: () => mem.buffer, exports: { memory: mem }, sharedAudio: { audioClockMs: () => 0 },
  _audioOutCount: { max: 0, bytes: 0 } };
const audio = createAudioHost(ctx, { readStr: () => '', readStrW: () => '', readVfsFile: () => null,
  readVfsFileAsync: () => Promise.resolve(null), profileNow: () => 0, profileEvent: () => {}, getHost: () => null,
  timers: { setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {} } });
const ac = fakeAudioContext();
const host = audio.imports;
const id = host.voice_open(22050, 1, 16);
const v = ctx._voices._map[id];
if (!v.gain) { ctx._voices._ac = ac; ctx._audioCtx = ac; }
const id2 = v.gain ? id : host.voice_open(22050, 1, 16);
const voice = ctx._voices._map[id2];
assert.ok(voice.gain && voice.pan, 'voice has gain -> pan nodes');

// Follow the signal from the gain node to the panner, naming each stage.
const pathKinds = () => {
  const kinds = [];
  let n = voice.gain;
  for (let guard = 0; n && n !== voice.pan && guard < 50; guard++) {
    // Each fx stage's input fans out; take the edge that leads on (the last
    // connection of a stage's input/output gain ends at the next stage).
    const next = n.outputs[n.outputs.length - 1];
    if (next && next.kind !== 'gain' && next.kind !== 'pan') kinds.push(next.kind);
    n = next;
  }
  return { reached: n === voice.pan, kinds };
};

assert.deepStrictEqual(pathKinds(), { reached: true, kinds: [] }, 'no chain: gain feeds the panner');

host.voice_set_fx(id2, 0x42); // chorus, then echo
assert.strictEqual(voice.fxChain, 0x42);
assert.ok(voice.fxNodes, 'chain built');
assert.deepStrictEqual(voice.gain.outputs, [voice.fxNodes.input], 'gain feeds the chain');
assert.deepStrictEqual(voice.fxNodes.output.outputs, [voice.pan], 'chain feeds the panner');
const kinds = new Set(voice.fxNodes.all.map(n => n.kind));
assert.ok(kinds.has('delay') && kinds.has('osc'), 'chorus/echo use modulated delay lines');
const delays = voice.fxNodes.all.filter(n => n.kind === 'delay').map(n => n.delayTime.value);
assert.deepStrictEqual(delays, [0.016, 0.5], 'chorus 16 ms first, then echo 500 ms (DSFX defaults)');

const firstNodes = voice.fxNodes.all;
const oscs = voice.fxNodes.oscs;
host.voice_set_fx(id2, 0x42);
assert.strictEqual(voice.fxNodes.all, firstNodes, 'same chain is not rebuilt');

host.voice_set_fx(id2, 0x6); // compressor alone
assert.ok(oscs.every(o => o.stopped), 'old chain LFOs stopped');
assert.ok(firstNodes.every(n => n.outputs.length === 0), 'old chain fully disconnected');
const comp = voice.fxNodes.all.find(n => n.kind === 'compressor');
assert.ok(comp && comp.threshold.value === -20 && comp.ratio.value === 3, 'compressor -20 dB 3:1');

host.voice_set_fx(id2, 0x98); // I3DL2 then Waves reverb
assert.strictEqual(voice.fxNodes.all.filter(n => n.kind === 'convolver').length, 2, 'two reverbs');
assert.ok(voice.fxNodes.all.filter(n => n.kind === 'convolver').every(n => n.buffer && n.buffer.length > 0),
  'reverbs have impulse responses');

host.voice_set_fx(id2, 0);
assert.strictEqual(voice.fxNodes, null, 'chain 0 removes the stages');
assert.deepStrictEqual(voice.gain.outputs, [voice.pan], 'gain feeds the panner again');

assert.throws(() => host.voice_set_fx(id2, 0xA), /bad effect kind 10/, 'unknown kind is an error');

host.voice_set_fx(id2, 0x1);
const gargle = voice.fxNodes;
host.voice_close(id2);
assert.ok(gargle.oscs.every(o => o.stopped) && gargle.all.every(n => n.outputs.length === 0),
  'closing the voice tears its chain down');

console.log('PASS dsfx voice chain: SetFX stages spliced gain -> fx -> pan in order at DSFX defaults; ' +
  'rebuilt on change, removed on 0 and close; unknown kinds rejected');
