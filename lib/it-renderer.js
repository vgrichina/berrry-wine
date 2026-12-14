/* Bounded IT module -> incremental stereo Float32 PCM. No host audio/BASS.
 * Tick lengths come ONLY from ITSequencer. PCM ends are reconciled before
 * any later tick command. Each renderer owns its decoder/transport/voice/DSP
 * closures; reset and stop discard them, dispose also releases module bytes.
 * Nearest interpolation, double sample cursors, optional compatible gain ramp/release tail; no limiter.
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(
    require('./it-instrument-decoder'), require('./it-pattern-decoder'), require('./it-sample-decoder'),
    require('./it-sequencer'), require('./it-voice-state'), require('./it-pcm-mixer'));
  else root.ITRenderer = factory(root.ITInstrumentDecoder, root.ITPatternDecoder, root.ITSampleDecoder,
    root.ITSequencer, root.ITVoiceState, root.ITPCMMixer);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (instruments, patterns, samples, transport, voices, pcmAPI) {
  'use strict';
  const LIMITS = Object.freeze({maxInputBytes: 33554432, maxDecodedBytes: 33554432,
    maxVoices: 256, maxFrames: 16384, maxTotalFrames: 1000000000,
    maxTicks: 10000000, maxTicksPerCall: 256, maxWork: 16777216, repeat: 100});
  class ITRenderError extends Error {
    constructor(code, message, context = null) {
      super(message); this.name = 'ITRenderError'; this.code = code; this.context = context && {...context};
    }
  }
  function fail(code, message, ctx) { throw new ITRenderError(code, message, ctx); }
  function integer(n, lo, hi, label) {
    if (!Number.isSafeInteger(n) || n < lo || n > hi) fail('INVALID', label + ' out of range');
    return n;
  }
  function createRenderer(input, sampleRate = 44100, options = {}) {
    if (!options || typeof options !== 'object' || Array.isArray(options)) fail('INVALID', 'options');
    for (const k of Object.keys(options)) if (!Object.hasOwn(LIMITS, k) && !['gain', 'interpolation', 'rngSeed', 'rngState', 'sampleVibratoSeed', 'volumeSwingSeed', 'ramp'].includes(k))
      fail('UNSUPPORTED', 'unknown renderer option: ' + k);
    const cap = {};
    for (const [k, hi] of Object.entries(LIMITS)) cap[k] = options[k] === undefined ?
      (k === 'repeat' ? 0 : hi) : integer(options[k], 0, hi, k);
    integer(sampleRate, 8000, 192000, 'sample rate');
    const ramp = options.ramp === undefined ? false : options.ramp;
    if (typeof ramp !== 'boolean') fail('INVALID', 'ramp');
    const rngSeed = options.rngSeed === undefined ? 1 : integer(options.rngSeed, 0, 0xffffffff, 'rngSeed');
    const rngState = options.rngState === undefined ? rngSeed : integer(options.rngState, 0, 0xffffffff, 'rngState');
    const sampleVibratoSeed = options.sampleVibratoSeed === undefined ? 0x56781234 :
      integer(options.sampleVibratoSeed, 0, 0xffffffff, 'sampleVibratoSeed');
    const volumeSwingSeed = options.volumeSwingSeed === undefined ? 0x56781234 :
      integer(options.volumeSwingSeed, 0, 0xffffffff, 'volumeSwingSeed');
    const gain = options.gain === undefined ? 1 : options.gain;
    if (!Number.isFinite(gain) || gain < 0 || gain > 16) fail('INVALID', 'gain');
    const interpolation = options.interpolation === undefined ? 'nearest' : options.interpolation;
    if (interpolation !== 'nearest' && interpolation !== 'linear')
      fail('UNSUPPORTED', 'nearest or linear interpolation only');
    if (!(input instanceof Uint8Array)) fail('INVALID', 'module bytes must be Uint8Array');
    if (input.length > cap.maxInputBytes) fail('LIMIT', 'module byte cap');
    if (typeof SharedArrayBuffer !== 'undefined' && input.buffer instanceof SharedArrayBuffer)
      fail('UNSUPPORTED', 'shared module requires private copy');
    for (const api of [instruments, patterns, samples, transport, voices, pcmAPI])
      if (!api) fail('STATE', 'load all IT engines before renderer');
    let bytes = new Uint8Array(input), seq = null, core = null, mixer = null, defaults = null;
    let epoch = 0, status, frame, ticks, remaining, tick, bindings, repeats, restarts, jump, draining;
    function clearEngines() {
      if (mixer) mixer.stop();
      seq = core = mixer = defaults = null;
      bindings = new Map(); remaining = 0; tick = null; jump = null;
    }
    function reset() {
      if (!bytes) fail('DISPOSED', 'renderer disposed');
      clearEngines(); epoch++; status = 'error'; frame = ticks = repeats = restarts = 0; draining = null;
      try {
      // PCM is copied by the mixer. Reserve the peak pair of decoded sample
      // buffers BEFORE the sample loader allocates either one.
      const h = instruments.loadITInstrumentTable(bytes, {maxInputBytes: cap.maxInputBytes});
      const p = patterns.loadITPatternTable(bytes, {maxInputBytes: cap.maxInputBytes});
      const s = samples.loadITSampleTable(bytes, {maxInputBytes: cap.maxInputBytes,
        maxDecodedBytes: Math.floor(cap.maxDecodedBytes / 2)});
      defaults = {globalVolume: h.globalVolume, mixVolume: h.mixVolume,
        stereo: h.stereo, panSeparation: h.panSeparation};
      seq = transport.createSequencer(h, p, {sampleRate, loop: cap.repeat > 0, maxTicks: cap.maxTicks});
      core = voices.createVoiceState(h, s, {effects: true, maxVoices: cap.maxVoices, maxTicks: cap.maxTicks, rngSeed, rngState, sampleVibratoSeed, volumeSwingSeed});
      mixer = pcmAPI.createMixer(s, {sampleRate, maxVoices: cap.maxVoices,
        maxTotalFrames: cap.maxTotalFrames, gain: h.mixVolume / 48, ramp, interpolation});
      status = 'running'; return getState();
      } catch (e) { clearEngines(); throw e; }
    }
    function stop() {
      if (status === 'disposed') return;
      clearEngines(); epoch++; status = 'stopped';
    }
    function dispose() { stop(); bytes = null; status = 'disposed'; }
    function getState() {
      const ms = mixer && mixer.getState(), vs = core && core.getState();
      if (vs && ms) for (const v of vs.voices) if (v) {
        const m = ms.voices.find(m => m && m.id === v.id);
        if (m) { v.samplePosition = m.cursor; v.sampleDirection = m.direction; v.sampleEndKnown = true; }
      }
      return {status, epoch, sampleRate, frame, totalTicks: ticks, remainingTickFrames: remaining,
        repeats, tick: tick && {...tick, commands: tick.commands.map(e => ({...e}))},
        voice: vs, mixer: ms, transport: seq && seq.getState()};
    }
    function finish(reason) {
      if (ramp && !draining) {
        for (const id of bindings.keys()) mixer.stopVoice(id);
        bindings.clear(); draining = reason; remaining = Math.max(1, Math.round(sampleRate / 1000));
        return null;
      }
      clearEngines(); status = 'ended'; return reason;
    }
    function parameters(v) {
      // Preserve the independent volume stages. No per-voice saturation or
      // silent pitch clamp; the PCM core checks its supported stepping range.
      const instrumentGain = v.volumeSwing ? v.volumeSwing.gain / 128 :
        v.sampleGlobalVolume / 64 * v.instrumentGlobalVolume / 128;
      const volume = v.muted || v.effects.pitchMuted ? 0 : v.volumeQ16 / (64 * 65536) * instrumentGain *
        v.channelVolume / 64 * defaults.globalVolume / 128;
      const pan = defaults.stereo ? 128 + (v.pan256 - 128) * defaults.panSeparation / 128 : 128;
      return {note: v.mappedNote, pitchCents: v.effects.pitchCents, itMixPeriod: v.effects.mixPeriod, volume, pan,
        surround: defaults.stereo && v.surround, released: v.sampleReleased};
    }
    function beginTick(events, ended) {
      const next = seq.advance({maxTicks: 1}).events[0];
      if (!next) return finish('order-end');
      const newRestarts = seq.getState().restarts;
      const boundary = newRestarts > restarts || (next.flowBoundary === undefined ?
        (jump !== null && next.rowStart && next.order === jump) : next.flowBoundary);
      if (boundary) {
        if (repeats >= cap.repeat) return finish('repeat-end');
        repeats++;
      }
      restarts = newRestarts;
      // A backward Bxx is a song traversal boundary. SBx pattern loops and
      // SEx delayed cycles stay inside the traversal; no visited-row heuristic.
      if (next.rowStart) jump = null;
      for (const e of next.commands) if (e.applied && e.command === 2 && e.parameter <= next.order) jump = e.parameter;
      tick = next;
      const a = core.advance([tick]);
      if (a.consumed !== 1) fail('LIMIT', 'voice tick work budget', next);
      // Replace the initial header gain, never multiply it a second time.
      // All live incarnations, including disowned NNA tails, share this stage.
      defaults.globalVolume = a.outputs[0].globalVolume;
      const active = a.outputs[0].voices.filter(v => !v.ended), ids = new Set(active.map(v => v.id));
      for (const [id, b] of bindings) if (!ids.has(id)) {
        mixer.stopVoice(id); bindings.delete(id);
        ended.push({epoch, id, slot: b.slot, sample: b.sample, frame, reason: 'voice-end'});
      }
      for (const v of active) {
        const p = parameters(v);
        if (bindings.has(v.id)) {
          const b = bindings.get(v.id), generation = v.retriggerGeneration || 0;
          // Consume each Q DSP reset once. Immutable O starting metadata
          // never seeks an existing binding; generations survive inspection
          // and deterministic saved-frontier replay without a new voice id.
          mixer.updateVoice(v.id, {...p, ...(generation !== (b.retriggerGeneration || 0) ? {retrigger: true} : {})});
          if (generation) b.retriggerGeneration = generation;
        }
        else {
          mixer.startVoice({id: v.id, sample: v.sample, ...p,
            ...(v.sampleOffset === undefined ? {} : {cursor: v.sampleOffset})});
          bindings.set(v.id, {epoch, coreEpoch: a.state.epoch, id: v.id, slot: v.slot, sample: v.sample,
            ...(v.retriggerGeneration ? {retriggerGeneration: v.retriggerGeneration} : {})});
        }
      }
      remaining = tick.frames; ticks++;
      events.push({epoch, ...tick, voices: a.outputs[0].voices});
      return null;
    }
    function render(frameCount) {
      integer(frameCount, 0, cap.maxFrames, 'frame count');
      if (!['running', 'ended'].includes(status)) fail(status === 'disposed' ? 'DISPOSED' : 'STATE', 'reset before rendering');
      if (frameCount > cap.maxTotalFrames - frame) fail('LIMIT', 'total output frame cap');
      // Reserve worst-case ticks/work/output before allocating or changing any
      // engine. Tick length is >= floor(rate*2.5/255), including tempo slides.
      const tickBudget = frameCount <= remaining ? 0 : Math.ceil((frameCount - remaining) / Math.floor(sampleRate * 5 / 510));
      const work = frameCount * (cap.maxVoices + 1) + tickBudget * (cap.maxVoices * 168 + 8192);
      if (tickBudget > cap.maxTicksPerCall || work > cap.maxWork) fail('LIMIT', 'render tick/work cap');
      const pcm = new Float32Array(frameCount * 2), events = [], ended = [], startFrame = frame;
      let written = 0, endReason = null;
      try {
        while (written < frameCount && status === 'running') {
          if (!remaining && draining) { endReason = finish(draining); break; }
          if (!remaining) { endReason = beginTick(events, ended); if (status === 'ended') break; }
          const n = Math.min(remaining, frameCount - written), out = mixer.render(n);
          if (gain !== 1) for (let i = 0; i < out.pcm.length; i++) out.pcm[i] *= gain;
          pcm.set(out.pcm, written * 2);
          // All DSP ends are reconciled in this epoch, BEFORE fetching the
          // next tick. A recycled voice slot never inherits an old sample end.
          for (const e of out.ended) {
            const b = bindings.get(e.id);
            if (!b || b.epoch !== epoch) continue;
            const m = mixer.getState().voices.find(v => v && v.id === e.id);
            if (core.retireSampleEnd({...b, epoch: b.coreEpoch, frame: e.frame, cursor: m.cursor}))
              ended.push({...e, epoch, slot: b.slot, sample: b.sample});
            mixer.stopVoice(e.id); bindings.delete(e.id);
          }
          remaining -= n; written += n; frame += n;
        }
      } catch (e) {
        const ctx = {order: tick && tick.order, pattern: tick && tick.pattern, row: tick && tick.row,
          tick: tick && tick.tick, frame, ...(e.context || {})};
        clearEngines(); status = 'error';
        throw new ITRenderError(e.code || 'STATE', e.message, ctx);
      }
      // Terminal calls return requested silence, with an explicit count of
      // music frames. Timeline accounting includes that deterministic silence.
      frame += frameCount - written;
      return {pcm, frames: frameCount, musicFrames: written, startFrame, endFrame: frame,
        events, ended, status, endReason, work};
    }
    reset();
    return Object.freeze({render, reset, stop, dispose, getState});
  }
  return Object.freeze({createRenderer, ITRenderError, LIMITS});
});
