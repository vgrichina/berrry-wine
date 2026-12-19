'use strict';

// Deterministic offline companion to WebAudioTinySynth. The browser synth
// builds an AudioNode graph, which does not exist in the direct Node CLI. This
// renderer reuses its quality-1 GM tables and mirrors that graph's oscillator,
// FM/AM routing, parameter glides, envelopes, pan, and short ambience in PCM.

let cachedTables = null;
const compiledTables = new Map();
const TAU = Math.PI * 2;
const WAVE_BITS = 13;
const WAVE_SIZE = 1 << WAVE_BITS;
const WAVE_MASK = WAVE_SIZE - 1;
const sineTable = new Float32Array(WAVE_SIZE);
const w9999Table = new Float32Array(WAVE_SIZE);
for (let i = 0; i < WAVE_SIZE; i++) {
  const phase = i / WAVE_SIZE * TAU;
  sineTable[i] = Math.sin(phase);
  w9999Table[i] = (Math.sin(phase) + Math.sin(phase * 2)
    + Math.sin(phase * 3) + Math.sin(phase * 4)) * 0.32;
}

function tableSample(table, turn) {
  const position = turn * WAVE_SIZE;
  const index = Math.floor(position);
  const fraction = position - index;
  const a = table[index & WAVE_MASK];
  return a + (table[(index + 1) & WAVE_MASK] - a) * fraction;
}

function tinySynthTables() {
  if (cachedTables) return cachedTables;
  const WebAudioTinySynth = require('./vendor/webaudio-tinysynth');
  const realSetInterval = global.setInterval;
  try {
    // The constructor installs a browser housekeeping interval even with no
    // AudioContext. No AudioNodes are needed to materialize its timbre tables.
    global.setInterval = () => ({ unref() {} });
    const synth = new WebAudioTinySynth({ quality: 1, internalcontext: 0, voices: 64 });
    const clone = list => list.map(entry => ({
      name: entry.name,
      p: (entry.p || []).map(op => ({ ...op })),
    }));
    cachedTables = { program: clone(synth.program), drums: clone(synth.drummap) };
  } finally {
    global.setInterval = realSetInterval;
  }
  return cachedTables;
}

function timbreKey(isDrum, number) {
  return `${isDrum ? 'd' : 'p'}${number}`;
}

function compileTimbre(definition, isDrum, number, rate) {
  const key = `${timbreKey(isDrum, number)}@${rate}`;
  if (compiledTables.has(key)) return compiledTables.get(key);
  const source = definition && definition.p && definition.p.length
    ? definition.p : tinySynthTables().program[0].p;
  const ops = source.map((raw, index) => {
    const op = {
      index, route: Number(raw.g) | 0, wave: raw.w || 'sine',
      ratio: Number(raw.t) || 0, offset: Number(raw.f) || 0,
      volume: Number.isFinite(Number(raw.v)) ? Number(raw.v) : 0.5,
      attack: Math.max(0, Number(raw.a) || 0),
      hold: Math.max(0, Number(raw.h) || 0),
      decay: Math.max(0, Number(raw.d) || 0),
      sustain: Number.isFinite(Number(raw.s)) ? Number(raw.s) : 0,
      release: Math.max(0, Number(raw.r) || 0),
      pitchTarget: Number.isFinite(Number(raw.p)) ? Number(raw.p) : 1,
      pitchTime: Math.max(0, Number(raw.q) || 0),
      keyScale: Number(raw.k) || 0,
    };
    op.decayMul = op.decay ? Math.exp(-1 / (op.decay * rate)) : 0;
    op.releaseMul = op.release ? Math.exp(-1 / (op.release * rate)) : 0;
    op.pitchMul = op.pitchTime ? Math.exp(-1 / (op.pitchTime * rate)) : 0;
    return op;
  });
  const compiled = { ops, drumLife: isDrum ? Math.max(0.005, ops[0].decay * 3.5) : 0 };
  compiledTables.set(key, compiled);
  return compiled;
}

function wave(kind, phase, rate) {
  const turn = phase - Math.floor(phase);
  switch (kind) {
    case 'square': return turn < 0.5 ? 1 : -1;
    case 'sawtooth': return turn * 2 - 1;
    case 'triangle': return 1 - 4 * Math.abs(turn - 0.5);
    case 'n0':
    case 'n1': {
      // TinySynth loops one shared half-second noise buffer. Hashing its source
      // sample index gives the same deterministic sharing and playback-rate
      // behaviour without allocating or interpolating a buffer for every note.
      let x = Math.floor(phase * rate / 440) % Math.max(1, rate >> 1);
      x ^= x >>> 16; x = Math.imul(x, 0x7feb352d);
      x ^= x >>> 15; x = Math.imul(x, 0x846ca68b); x ^= x >>> 16;
      const white = (x >>> 0) / 0x80000000 - 1;
      if (kind === 'n0') return white;
      // n1 is TinySynth's denser, resonant noise table. The stable partials
      // retain its metallic character while avoiding 64 oscillators/sample.
      return white * 0.55 + tableSample(sineTable, (turn * 7) % 1) * 0.25
        + tableSample(sineTable, (turn * 13.37) % 1) * 0.2;
    }
    case 'w9999':
      // createPeriodicWave("w9999") treats its four 9 digits as equal sine
      // harmonic coefficients; Web Audio normalizes the resulting wave.
      return tableSample(w9999Table, turn);
    default: return tableSample(sineTable, turn);
  }
}

function envelopeAt(op, age, releaseAt) {
  if (age < 0) return 0;
  if (op.attack && age < op.attack) return age / op.attack;
  if (age < op.attack + op.hold) return 1;
  const decayAge = Math.max(0, age - op.attack - op.hold);
  let level = op.decay
    ? op.sustain + (1 - op.sustain) * Math.exp(-decayAge / op.decay)
    : op.sustain;
  if (age <= releaseAt) return level;
  const releaseDecayAge = Math.max(0, releaseAt - op.attack - op.hold);
  level = op.decay
    ? op.sustain + (1 - op.sustain) * Math.exp(-releaseDecayAge / op.decay)
    : op.sustain;
  return op.release ? level * Math.exp(-(age - releaseAt) / op.release) : 0;
}

function renderTinySynthNotes(smf, options = {}) {
  const notes = smf && smf.notes;
  if (!notes || (!notes.length && !options.liveState)) return null;
  const tables = tinySynthTables();
  const rate = Math.max(8000, options.sampleRate | 0 || 16000);
  const firstStart = Number(options.firstStart || 0);
  const maxDuration = Math.max(0.1, Number(options.maxDuration || 15 * 60));
  const duration = Math.max(0, Math.min(maxDuration, (smf.duration || 0) - firstStart));
  if (!(duration > 0)) return null;
  const frames = options.frameCount === undefined ? Math.ceil(duration * rate) : options.frameCount;
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  const programs = new Set();
  let renderedNotes = 0;

  for (const note of notes) {
    const relativeStart = note.start - firstStart;
    if (relativeStart >= duration || relativeStart + note.dur + 2 <= 0) continue;
    const drum = (note.drum === undefined ? note.ch === 9 : note.drum) && note.note >= 35 && note.note <= 81;
    const number = drum ? note.note : Math.max(0, Math.min(127, note.program | 0));
    const definition = drum ? tables.drums[number - 35] : tables.program[number];
    const timbre = compileTimbre(definition, drum, number, rate);
    const releaseAt = drum ? timbre.drumLife : Math.max(0.03, note.dur);
    // _releaseNote prunes the whole AudioNode voice after operator zero's
    // release constant times TinySynth's releaseRatio (3.5).
    const tail = drum ? 0 : Math.min(2, timbre.ops[0].release * 3.5);
    const from = Math.max(0, options.liveState
      ? Math.floor(note.start * rate) - options.startFrame : Math.floor(relativeStart * rate));
    const to = Math.min(frames, options.liveState
      ? Math.ceil((note.start + releaseAt + tail) * rate) - options.startFrame
      : Math.ceil((relativeStart + releaseAt + tail) * rate));
    if (to <= from) continue;
    const base = 440 * Math.pow(2, (note.note - 69 + (note.tuning || 0) + (note.bend || 0) / 100) / 12);
    const velocity = (note.vel * note.vel) / 16384;
    const pan = Math.max(-1, Math.min(1,
      ((Number.isFinite(note.pan) ? note.pan : 64) - 64) / 64));
    const theta = (pan + 1) * Math.PI / 4;
    const gainL = Math.cos(theta), gainR = Math.sin(theta);
    const channelGain = Math.max(0,
      Number.isFinite(note.channelGain) ? note.channelGain : 1);
    const count = timbre.ops.length;
    const live = options.liveState && note.render;
    const phases = live?.phases || new Float64Array(count);
    const frequencies = new Float64Array(count);
    const scales = new Float64Array(count);
    const env = live?.env || new Float64Array(count);
    const decayPart = live?.decayPart || new Float64Array(count);
    const pitchPart = live?.pitchPart || new Float64Array(count);
    const freqMod = new Float64Array(count);
    const gainMod = new Float64Array(count);
    const startAge = from / rate - relativeStart;

    for (let oi = 0; oi < count; oi++) {
      const op = timbre.ops[oi];
      const target = op.route ? (op.route > 10 ? op.route - 11 : op.route - 1) : -1;
      const parentFrequency = target >= 0 && target < oi ? frequencies[target] : base;
      frequencies[oi] = Math.max(0, parentFrequency * op.ratio + op.offset);
      scales[oi] = (op.route === 0 ? velocity : op.route > 10 ? 1 : parentFrequency)
        * op.volume * (op.keyScale ? Math.pow(2, (note.note - 60) / 12 * op.keyScale) : 1);
      if (!live?.initialized) env[oi] = envelopeAt(op, startAge, releaseAt);
      const decayAge = Math.max(0, startAge - op.attack - op.hold);
      if (!live?.initialized) {
        decayPart[oi] = Math.exp(-decayAge / Math.max(op.decay, 1e-9));
        pitchPart[oi] = Math.exp(-startAge / Math.max(op.pitchTime, 1e-9));
        phases[oi] = frequencies[oi] * startAge;
      }
    }
    programs.add(drum ? 128 + number : number);
    renderedNotes++;

    for (let i = from; i < to; i++) {
      // Integer sample frontier prevents pump boundaries changing envelope/LFO time.
      const age = options.liveState ? ((options.startFrame + i) / rate - note.start)
        : startAge + (i - from) / rate;
      freqMod.fill(0); gainMod.fill(0);
      let sample = 0;
      // Modulators always point to an earlier operator in TinySynth's tables,
      // so evaluating backwards supplies their AudioParam values first.
      for (let oi = count - 1; oi >= 0; oi--) {
        const op = timbre.ops[oi];
        if (age < op.attack) env[oi] = op.attack ? age / op.attack : 1;
        else if (age <= releaseAt) {
          if (age >= op.attack + op.hold) {
            env[oi] = op.sustain + (1 - op.sustain) * decayPart[oi];
            decayPart[oi] *= op.decayMul;
          }
        } else {
          env[oi] *= op.releaseMul;
        }
        let frequency = frequencies[oi];
        if (op.pitchTarget !== 1) {
          frequency *= op.pitchTarget + (1 - op.pitchTarget) * pitchPart[oi];
          pitchPart[oi] *= op.pitchMul;
        }
        frequency *= Math.pow(2, Math.sin(age * TAU * 5) * (note.modulation || 0) * 100 / 127 / 1200);
        frequency = Math.max(0, frequency + freqMod[oi]);
        const signal = wave(op.wave, phases[oi], rate)
          * Math.max(-4, Math.min(4, env[oi] * scales[oi] + gainMod[oi]));
        phases[oi] += frequency / rate;
        if (!op.route) sample += signal;
        else if (op.route > 10) {
          const target = op.route - 11;
          if (target >= 0 && target < count) gainMod[target] += signal;
        } else {
          const target = op.route - 1;
          if (target >= 0 && target < count) freqMod[target] += signal;
        }
      }
      // Browser TinySynth applies masterVol=.5 then a compressor. tanh is a
      // deterministic soft-knee approximation with similar peak containment.
      const value = sample * channelGain * 0.92;
      left[i] += value * gainL;
      right[i] += value * gainR;
    }
    if (live) {
      Object.assign(live, { initialized: true, phases: Array.from(phases),
        env: Array.from(env), decayPart: Array.from(decayPart), pitchPart: Array.from(pitchPart) });
    }
  }

  // TinySynth quality mode mixes a half-second stochastic convolution tail.
  // Three cross-channel combs retain comparable space at a tiny fixed cost.
  let stage = 0;
  for (const [delayLeftMs, delayRightMs, amount] of [
    [29, 37, 0.24], [71, 83, 0.14], [127, 149, 0.075],
  ]) {
    const delayLeft = Math.round(rate * delayLeftMs / 1000);
    const delayRight = Math.round(rate * delayRightMs / 1000);
    const delay = Math.max(delayLeft, delayRight);
    if (options.liveState) {
      // Each comb retains its own output history, including silence after the
      // last voice. This is real DSP state and belongs in the audio snapshot.
      const histories = options.liveState.ambience ||= [];
      const h = histories[stage] ||= { left: new Array(delay + 1).fill(0), right: new Array(delay + 1).fill(0) };
      const size = delay + 1;
      for (let i = 0; i < frames; i++) {
        const frame = options.startFrame + i, index = frame % size;
        const l = h.left[(frame - delayRight + size) % size];
        const r = h.right[(frame - delayLeft + size) % size];
        left[i] += r * amount; right[i] += l * amount;
        h.left[index] = left[i]; h.right[index] = right[i];
      }
    } else for (let i = delay; i < frames; i++) {
      const l = left[i - delayRight], r = right[i - delayLeft];
      left[i] += r * amount;
      right[i] += l * amount;
    }
    stage++;
  }

  const bytes = Buffer.allocUnsafe(frames * 4);
  let peak = 0;
  for (let i = 0; i < frames; i++) {
    // The browser graph's compressor sits after the channel sum. A second soft
    // knee here handles dense arrangements while preserving quiet articulation.
    const l = Math.tanh(left[i] * 0.88);
    const r = Math.tanh(right[i] * 0.88);
    peak = Math.max(peak, Math.abs(l), Math.abs(r));
    bytes.writeInt16LE(Math.round(l * 32767), i * 4);
    bytes.writeInt16LE(Math.round(r * 32767), i * 4 + 2);
  }
  return {
    bytes, sampleRate: rate, channels: 2, bits: 16,
    peak, renderedNotes, instruments: programs.size,
  };
}



// Live Node output for the *same* vendored MIDI receiver. No Web Audio nodes,
// context stand-ins, alternate SysEx parser, timers, or borrowed guest bytes.
// Only state is retained by the host device; receiver methods are wiring and
// may be rebuilt around that state after the existing audio snapshot restores.
const MIDI_STATE = ['pg', 'vol', 'ex', 'bend', 'rpnidx', 'brange', 'sustain',
  'rhythm', 'masterTuningC', 'masterTuningF', 'tuningC', 'tuningF', 'scaleTuning'];
function createNodeMidiReceiver(saved, { now = 0, sampleRate = 16000 } = {}) {
  const TinySynth = require('./vendor/webaudio-tinysynth');
  const state = saved || { version: 1, sampleRate, frame: Math.floor(now * sampleRate),
    midi: {}, notes: [], pan: new Array(16).fill(64), modulation: new Array(16).fill(0) };
  if (state.version !== 1) throw new Error('Unsupported Node MIDI state version');
  const release = (note, time) => { if (note.release === null) note.release = Math.max(note.start, time); };
  const output = {
    get pan() { return state.pan; }, get modulation() { return state.modulation; },
    noteOn(synth, time, ch, note, vel) {
      // Same finite voice budget as the browser. Prefer released/old voices.
      if (state.notes.length >= synth.voices) {
        const index = state.notes.findIndex(n => n.release !== null);
        state.notes.splice(index < 0 ? 0 : index, 1);
      }
      state.notes.push({ start: time, ch, note, vel, program: synth.pg[ch],
        drum: !!synth.rhythm[ch], release: null,
        tuning: synth.masterTuningC + synth.tuningC[ch] + synth.masterTuningF +
          synth.tuningF[ch] / 8192 + synth.scaleTuning[ch][note % 12], keyUp: false });
    },
    noteOff(synth, time, ch, pitch) {
      for (const note of state.notes) if (note.ch === ch && note.note === pitch && !note.keyUp) {
        note.keyUp = true;
        if (synth.sustain[ch] < 64) release(note, time);
      }
    },
    sustain(synth, time, ch, value) {
      if (value < 64) for (const note of state.notes)
        if (note.ch === ch && note.keyUp) release(note, time);
    },
    allSoundOff(ch) { state.notes = state.notes.filter(note => note.ch !== ch); },
  };
  const synth = new TinySynth({ quality: 1, voices: 64, internalcontext: 0, pcmOutput: output });
  if (!saved) synth.reset();
  for (const key of MIDI_STATE) {
    if (!saved) state.midi[key] = synth[key];
    Object.defineProperty(synth, key, { configurable: true,
      get: () => state.midi[key], set: value => { state.midi[key] = value; } });
  }
  // reset() above initializes the new receiver, never the saved output state.
  // Preserve the saved notes/pan/modulation when rebuilding its wiring.
  return {
    state, synth,
    send(message, time = state.frame / state.sampleRate) { synth.send(message, time); },
    // pcm:false advances the clock and note lifetimes without synthesis, for a
    // run nobody is recording. The skipped voices drop their DSP state, so a
    // recording that starts mid-note derives it from the note's age instead.
    pump(until, { pcm: wantPcm = true } = {}) {
      const packets = [], rate = state.sampleRate;
      const endFrame = Math.max(state.frame, Math.floor(until * rate));
      while (state.frame < endFrame) {
        const start = state.frame / rate;
        const frames = Math.min(endFrame - state.frame, rate / 4);
        const end = (state.frame + frames) / rate;
        const notes = wantPcm && state.notes.map(note => ({ ...note,
          render: note.render ||= {},
          dur: (note.release === null ? end : note.release) - note.start,
          pan: state.pan[note.ch], channelGain: synth.vol[note.ch] * synth.ex[note.ch] / 3,
          bend: synth.bend[note.ch], modulation: state.modulation[note.ch] }));
        const pcm = wantPcm && renderTinySynthNotes({ notes, duration: end },
          { sampleRate: rate, firstStart: start, frameCount: frames, liveState: state, startFrame: state.frame });
        if (pcm) packets.push({ ...pcm, guestStartMs: start * 1000 });
        if (!wantPcm) {
          for (const note of state.notes) delete note.render;
          delete state.ambience;
        }
        state.frame += frames;
        state.notes = state.notes.filter(note => {
          const drum = note.drum && note.note >= 35 && note.note <= 81;
          const tables = tinySynthTables();
          const def = drum ? tables.drums[note.note - 35] : tables.program[note.program];
          const timbre = compileTimbre(def, drum, drum ? note.note : note.program, rate);
          const finish = drum ? note.start + timbre.drumLife : note.release === null ? Infinity
            : Math.max(note.start + 0.03, note.release) + Math.min(2, timbre.ops[0].release * 3.5);
          return end < finish;
        });
      }
      return packets;
    },
  };
}

module.exports = { renderTinySynthNotes, tinySynthTables, createNodeMidiReceiver };
