/* Bounded signed8/16 mono/raw stereo IT DSP, independent of transport/host audio.
 * Nearest neighbor: floor(cursor + .5), final physical guard repeats last
 * sample, as libxmp 5c63c2f nearest mode. IT bidirectional loops use period
 * 2*(end-start)-1 (upper endpoint repeated at integer step), end exclusive.
 * Opt-in linear uses floor/fraction and loop epilogue taps; see
 * docs/re-notes/it-linear-interpolation-6188-20261214.md. Default stays nearest.
 * Float64 cursors/gain sums, Float32 interleaved L,R output. No dither, DC
 * offset, limiter or hidden normalization. Optional 1ms gain ramps and release
 * tails are a compatibility policy, not proprietary BASS timing. See pocket-tanks.md API.
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ITPCMMixer = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const LIMITS = Object.freeze({maxSamples: 256, maxSampleFrames: 4194304,
    maxTotalSampleFrames: 16777216, maxVoices: 256, maxFrames: 16384,
    maxSampleBytes: 8388608, maxTotalSampleBytes: 33554432,
    maxWork: 8388608, maxTotalFrames: 1000000000});
  class ITPCMError extends Error {
    constructor(code, message) { super(message); this.name = 'ITPCMError'; this.code = code; }
  }
  function fail(code, message) { throw new ITPCMError(code, message); }
  function number(n, lo, hi, label) {
    if (!Number.isFinite(n) || n < lo || n > hi) fail('INVALID', label + ' out of range');
    return n;
  }
  function integer(n, lo, hi, label) {
    number(n, lo, hi, label);
    if (!Number.isSafeInteger(n)) fail('INVALID', label + ' must be a safe integer');
    return n;
  }
  function boolean(n, label) {
    if (typeof n !== 'boolean') fail('INVALID', label + ' must be boolean');
    return n;
  }
  function privateBuffer(a) {
    if (typeof SharedArrayBuffer !== 'undefined' && a.buffer instanceof SharedArrayBuffer)
      fail('UNSUPPORTED', 'shared PCM requires private copy');
  }
  const mod = (x, n) => ((x % n) + n) % n;
  function fields(p, allowed) {
    if (!p || typeof p !== 'object' || Array.isArray(p)) fail('INVALID', 'voice parameters required');
    for (const k of Object.keys(p)) if (!allowed.includes(k)) fail('UNSUPPORTED', 'unresolved/unknown voice field: ' + k);
  }
  function createMixer(table, options = {}) {
    const cap = {};
    for (const k of Object.keys(LIMITS)) cap[k] = options[k] === undefined ? LIMITS[k] : integer(options[k], 0, LIMITS[k], k);
    const sampleRate = options.sampleRate === undefined ? 44100 : integer(options.sampleRate, 8000, 192000, 'sampleRate');
    const ramp = options.ramp === undefined ? false : boolean(options.ramp, 'ramp');
    const rampFrames = ramp ? Math.max(1, Math.round(sampleRate / 1000)) : 0;
    const gain = options.gain === undefined ? 1 : number(options.gain, 0, 16, 'gain');
    const clip = options.clip === undefined ? 'none' : options.clip;
    if (clip !== 'none' && clip !== 'hard') fail('INVALID', 'clip must be none or hard');
    const interpolation = options.interpolation === undefined ? 'nearest' : options.interpolation;
    if (interpolation !== 'nearest' && interpolation !== 'linear') fail('UNSUPPORTED', 'nearest or linear interpolation only');
    if (!table || !Array.isArray(table.samples)) fail('INVALID', 'sample table required');
    if (table.samples.length > cap.maxSamples) fail('LIMIT', 'sample count cap');
    for (let i = 0; i < table.samples.length; i++) if (!Object.hasOwn(table.samples, i)) fail('INVALID', 'sparse sample table');
    let total = 0, totalBytes = 0;
    // Validate aggregate sizes before copying ANY PCM. Disabled raw loop
    // coordinates/direction survive, but do not participate in addressing.
    const samples = table.samples.map((s, i) => {
      if (!s || s.index !== i + 1) fail('INVALID', 'sample index');
      const length = integer(s.length, 0, cap.maxSampleFrames, 'sample length');
      if (s.bits !== 8 && s.bits !== 16 || s.channels !== 1 && s.channels !== 2) fail('UNSUPPORTED', 'signed8/16 samples only');
      const PCM = s.bits === 16 ? Int16Array : Int8Array;
      const stereo = s.channels === 2;
      if (stereo && (!Array.isArray(s.pcmChannels) || s.pcmChannels.length !== 2 || s.pcm !== undefined))
        fail('INVALID', 'stereo requires exactly two PCM planes');
      if (!stereo && s.pcmChannels !== undefined) fail('INVALID', 'mono PCM contract');
      const planes = stereo ? s.pcmChannels : [s.pcm];
      for (const pcm of planes) {
        if (!(pcm instanceof PCM) || pcm.length !== length) fail('INVALID', 'signed PCM type/length');
        privateBuffer(pcm);
      }
      if (stereo && planes[0].buffer === planes[1].buffer) fail('INVALID', 'PCM planes must own separate buffers');
      const present = boolean(s.present, 'present');
      if (!present && length) fail('INVALID', 'absent sample length');
      total += length;
      if (total > cap.maxTotalSampleFrames) fail('LIMIT', 'total sample frame cap');
      const bytes = planes.reduce((n, pcm) => n + pcm.byteLength, 0);
      if (bytes > cap.maxSampleBytes) fail('LIMIT', 'sample byte cap');
      totalBytes += bytes;
      if (totalBytes > cap.maxTotalSampleBytes) fail('LIMIT', 'total sample byte cap');
      const flags = integer(s.flags, 0, 255, 'sample flags');
      if (!!(flags & 1) !== present || !!(flags & 2) !== (s.bits === 16) || !!(flags & 4) !== stereo) fail('INVALID', 'sample format flags');
      if (present && s.conversion === 0) {
        // Cvt describes the original file, whereas planes are already signed.
        // Require coherent decoder metadata rather than treating an arbitrary
        // Cvt0 typed array (or a relabelled signed header) as decoded raw PCM.
        const h = s.rawHeader;
        if (!(h instanceof Uint8Array) || h.length !== 80) fail('INVALID', 'unsigned raw header required');
        privateBuffer(h);
        const v = new DataView(h.buffer, h.byteOffset, h.byteLength);
        if (v.getUint32(0, true) !== 0x53504d49 || h[18] !== flags || h[46] !== 0 ||
            (flags & 8) || s.compressed !== false || v.getUint32(48, true) !== length ||
            v.getUint32(72, true) !== s.dataOffset || s.frames !== length ||
            s.bytesRead !== bytes || s.endOffset !== s.dataOffset + bytes ||
            !Array.isArray(s.blocks) || s.blocks.length !== 0)
          fail('INVALID', 'inconsistent unsigned raw PCM metadata');
      }
      if (present && s.conversion === 5 && !(flags & 8)) {
        // RAW delta was integrated once by the decoder. Accept only coherent
        // original-file metadata, then copy its signed planes without decoding.
        const h = s.rawHeader;
        if (!(h instanceof Uint8Array) || h.length !== 80) fail('INVALID', 'raw delta header required');
        privateBuffer(h);
        const v = new DataView(h.buffer, h.byteOffset, h.byteLength);
        if (v.getUint32(0, true) !== 0x53504d49 || h[18] !== flags || h[46] !== 5 ||
            s.compressed !== false || v.getUint32(48, true) !== length ||
            v.getUint32(72, true) !== s.dataOffset || s.frames !== length ||
            s.bytesRead !== bytes || s.endOffset !== s.dataOffset + bytes ||
            !Array.isArray(s.blocks) || s.blocks.length !== 0)
          fail('INVALID', 'inconsistent raw delta PCM metadata');
      }
      if (present && s.conversion === 9) {
        // Byte integration has already happened exactly once in the decoder.
        const h = s.rawHeader;
        if (!(h instanceof Uint8Array) || h.length !== 80) fail('INVALID', 'byte-delta raw header required');
        privateBuffer(h);
        const v = new DataView(h.buffer, h.byteOffset, h.byteLength);
        if (s.bits !== 16 || stereo || (flags & 8) || v.getUint32(0, true) !== 0x53504d49 ||
            h[18] !== flags || h[46] !== 9 || s.compressed !== false ||
            v.getUint32(48, true) !== length || v.getUint32(72, true) !== s.dataOffset ||
            s.frames !== length || s.bytesRead !== bytes || s.endOffset !== s.dataOffset + bytes ||
            !Array.isArray(s.blocks) || s.blocks.length !== 0)
          fail('INVALID', 'inconsistent byte-delta raw PCM metadata');
      }
      if (present && (s.conversion === 2 || s.conversion === 3)) {
        // File endian/sign flags describe the input, never these normalized planes.
        const h = s.rawHeader;
        if (!(h instanceof Uint8Array) || h.length !== 80) fail('INVALID', 'big-endian raw header required');
        privateBuffer(h);
        const v = new DataView(h.buffer, h.byteOffset, h.byteLength);
        if (s.bits !== 16 || (flags & 8) || v.getUint32(0, true) !== 0x53504d49 ||
            h[18] !== flags || h[46] !== s.conversion || s.compressed !== false ||
            v.getUint32(48, true) !== length || v.getUint32(72, true) !== s.dataOffset ||
            s.frames !== length || s.bytesRead !== bytes || s.endOffset !== s.dataOffset + bytes ||
            !Array.isArray(s.blocks) || s.blocks.length !== 0)
          fail('INVALID', 'inconsistent big-endian raw PCM metadata');
      }
      if (present && s.conversion !== undefined && s.conversion !== 0 && s.conversion !== 1 &&
          s.conversion !== 5 && s.conversion !== 2 && s.conversion !== 3 && s.conversion !== 9) fail('UNSUPPORTED', 'signed PCM conversion only');
      if (s.compressed !== undefined && s.compressed !== !!(flags & 8)) fail('INVALID', 'sample compression flags');
      function loop(l, enable, ping) {
        if (!l) fail('INVALID', 'loop descriptor');
        const out = {enabled: boolean(l.enabled, 'loop enabled'), pingPong: boolean(l.pingPong, 'loop pingPong'),
          start: integer(l.start, 0, 0xffffffff, 'loop start'), end: integer(l.end, 0, 0xffffffff, 'loop end')};
        if (out.enabled !== !!(flags & enable) || out.pingPong !== !!(flags & ping)) fail('INVALID', 'loop flags disagree');
        if (out.enabled && (out.start >= out.end || out.end > length)) fail('INVALID', 'loop range');
        return out;
      }
      return {index: s.index, present, flags, length, c5Speed: integer(s.c5Speed, 0, 0xffffffff, 'C5 speed'),
        ...(s.bits === 16 ? {bits: 16} : {}),
        ...(stereo ? {channels: 2, pcmRight: planes[1]} : {}),
        loop: loop(s.loop, 16, 64), sustainLoop: loop(s.sustainLoop, 32, 128), pcm: planes[0]};
    });
    for (const s of samples) {
      s.pcm = s.bits === 16 ? new Int16Array(s.pcm) : new Int8Array(s.pcm);
      if (s.channels === 2) s.pcmRight = s.bits === 16 ? new Int16Array(s.pcmRight) : new Int8Array(s.pcmRight);
    }
    let voices, totalFrames, stopped, tails, tailHead;
    function gains(v) { return [v.volume * (v.surround ? 0.5 : (256 - v.pan) / 256),
      v.volume * (v.surround ? -(1 / 2) : v.pan / 256)]; }
    function target(v) {
      const [l, r] = gains(v);
      if (l === v.targetL && r === v.targetR) return;
      v.targetL = l; v.targetR = r; v.rampLeft = rampFrames;
    }
    // Fixed ring sums all retired voices: no growing list of detached tails.
    function releaseTail(v, delay = 0) {
      if (!ramp || v.tailReleased) return;
      v.tailReleased = true;
      for (let i = 0; i < rampFrames; i++) {
        const k = ((tailHead + delay + i) % rampFrames) * 2, a = 1 - (i + 1) / rampFrames;
        tails[k] += v.lastL * a; tails[k + 1] += v.lastR * a;
      }
    }
    function reset() { voices = Array(cap.maxVoices).fill(null); totalFrames = 0; stopped = false; tails = new Float64Array(rampFrames * 2); tailHead = 0; }
    function snapshot(v) { return v && {...v}; }
    function getState() {
      return {sampleRate, gain, clip, interpolation, totalFrames, stopped,
        ...(ramp ? {rampFrames, tails: Array.from(tails), tailHead} : {}),
        voices: voices.map(snapshot)};
    }
    function getSamples() { return samples.map(({pcm, pcmRight, ...s}) => ({...s, loop: {...s.loop}, sustainLoop: {...s.sustainLoop}})); }
    function lookup(id) {
      integer(id, 1, Number.MAX_SAFE_INTEGER, 'voice id');
      const v = voices.find(v => v && v.id === id);
      if (!v) fail('INVALID', 'unknown voice id');
      return v;
    }
    function parameters(p, old) {
      const note = p.note === undefined ? old.note : integer(p.note, 0, 119, 'note');
      const pitchCents = p.pitchCents === undefined ? old.pitchCents : number(p.pitchCents, -19200, 19200, 'pitchCents');
      const volume = p.volume === undefined ? old.volume : number(p.volume, 0, 1, 'volume');
      const pan = p.pan === undefined ? old.pan : number(p.pan, 0, 256, 'pan');
      const surround = p.surround === undefined ? old.surround : boolean(p.surround, 'surround');
      const released = p.released === undefined ? old.released : boolean(p.released, 'released');
      if (old.released && !released) fail('INVALID', 'release is irreversible; start a new voice');
      // Explicit IT adapter: effects already resolved sample tuning, slides,
      // vibrato and envelope pitch into this period. Reapplying raw C5 here
      // would discard tuning quantization and misbase inherited G periods.
      // Absent this field, the standalone note/cents/raw-C5 contract is exact.
      const itMixPeriod = p.itMixPeriod === undefined ? (old.itMixPeriod ?? null) :
        p.itMixPeriod === null ? null : number(p.itMixPeriod, Number.MIN_VALUE, Number.MAX_VALUE, 'IT mix period');
      let step = samples[old.sample - 1].c5Speed * 2 ** ((note - 60 + pitchCents / 100) / 12) / sampleRate;
      if (itMixPeriod !== null) step = 428 * 8363 / sampleRate / itMixPeriod;
      number(step, 1 / 65536, 32767, 'sample step');
      return {note, pitchCents, itMixPeriod, volume, pan, surround, released, step};
    }
    function activeLoop(v) {
      const s = samples[v.sample - 1];
      return !v.released && s.sustainLoop.enabled ? s.sustainLoop : s.loop.enabled ? s.loop : null;
    }
    function linearSample(s, v, plane) {
      // Same spatial coordinate as nearest, without its rounding bias. Reverse
      // playback changes advancement, not the order of the interpolation taps.
      const index = Math.floor(v.cursor), fraction = v.cursor - index;
      const l = activeLoop(v);
      let next = index + 1;
      // libxmp's interpolation epilogue: wrap a forward loop, repeat the
      // upper frame for IT ping-pong. Prefix and released loops stay physical.
      if (l && next >= l.end) next = l.pingPong ? l.end - 1 : l.start;
      next = Math.min(s.length - 1, next);
      const a = plane[index], b = plane[next];
      return (a + (b - a) * fraction) / (s.bits === 16 ? 32768 : 128);
    }
    // O(1), including many wraps per output frame. Prefix before the first
    // loop start is played once. Reverse positions use the same phase domain.
    function normalize(v) {
      const s = samples[v.sample - 1], l = activeLoop(v);
      if (!l) {
        if (v.cursor >= s.length) { v.cursor = s.length; v.ended = true; v.endReason = 'sample-end'; }
        return;
      }
      const length = l.end - l.start;
      if (length === 1) {
        if (v.cursor >= l.start || v.direction < 0) { v.cursor = l.start; v.direction = 1; }
      } else if (l.pingPong) {
        if ((v.direction > 0 && v.cursor >= l.end) || (v.direction < 0 && v.cursor <= l.start)) {
          const period = 2 * length - 1;
          const phase = mod(v.direction > 0 ? v.cursor - l.start : period - (v.cursor - l.start), period);
          v.direction = phase < length ? 1 : -1;
          v.cursor = l.start + (v.direction > 0 ? phase : period - phase);
        }
      } else if (v.cursor >= l.end) {
        v.cursor = l.start + mod(v.cursor - l.start, length); v.direction = 1;
      }
    }
    function startVoice(p) {
      if (stopped) fail('STOPPED', 'reset before starting');
      fields(p, ['id', 'sample', 'note', 'pitchCents', 'itMixPeriod', 'volume', 'pan', 'surround', 'released', 'cursor']);
      const id = integer(p.id, 1, Number.MAX_SAFE_INTEGER, 'voice id');
      if (voices.some(v => v && v.id === id)) fail('INVALID', 'duplicate voice id; stopVoice before reuse');
      const sample = integer(p.sample, 1, samples.length, 'sample id'), s = samples[sample - 1];
      if (!s.present || !s.length || !s.c5Speed) fail('INVALID', 'empty or untuned sample');
      // Parameters are explicit: absence is an error at voice creation.
      const base = {sample, note: p.note, pitchCents: p.pitchCents, volume: p.volume, pan: p.pan, surround: false, released: false};
      const values = parameters(p, base);
      integer(values.note, 0, 119, 'note'); number(values.pitchCents, -19200, 19200, 'pitchCents');
      number(values.volume, 0, 1, 'volume'); number(values.pan, 0, 256, 'pan');
      const cursor = p.cursor === undefined ? 0 : number(p.cursor, 0, s.length, 'cursor');
      const slot = voices.findIndex(v => !v || v.ended);
      if (slot < 0) fail('LIMIT', 'voice slot cap');
      const v = {id, sample, ...values, cursor, direction: 1, ended: false, endReason: null};
      if (ramp) { Object.assign(v, {gainL: 0, gainR: 0, targetL: null, targetR: null,
        rampLeft: 0, lastL: 0, lastR: 0, tailReleased: false}); target(v); }
      voices[slot] = v; return snapshot(v);
    }
    function updateVoice(id, p) {
      if (stopped) fail('STOPPED', 'reset before updating');
      fields(p, ['note', 'pitchCents', 'itMixPeriod', 'volume', 'pan', 'surround', 'released', 'retrigger']);
      const v = lookup(id);
      if (v.ended) fail('INVALID', 'voice already ended');
      const values = parameters(p, v);
      const retrigger = p.retrigger === undefined ? false : boolean(p.retrigger, 'retrigger');
      if (!v.released && values.released) {
        const s = samples[v.sample - 1];
        if (s.sustainLoop.enabled && !(s.loop.enabled && s.loop.pingPong)) v.direction = 1;
      }
      Object.assign(v, values);
      if (retrigger) {
        // Q resets the integer AND fractional sample position. Retain the
        // loop direction/release: CommandQ does not initialize a new note.
        // Existing endpoint normalization handles a backwards loop at zero.
        v.cursor = 0;
        if (ramp) {
          releaseTail(v);
          Object.assign(v, {gainL: 0, gainR: 0, targetL: null, targetR: null,
            rampLeft: 0, lastL: 0, lastR: 0, tailReleased: false});
        }
      }
      if (ramp) target(v);
      // Defer endpoint normalization to render so a release past the new
      // physical end still produces exactly one observable end event.
      return snapshot(v);
    }
    function stopVoice(id) {
      const v = lookup(id), slot = voices.indexOf(v); releaseTail(v); voices[slot] = null;
      return {id, reason: 'stopped', frame: totalFrames};
    }
    function stop() {
      const ended = voices.filter(v => v && !v.ended).map(v => ({id: v.id, reason: 'stopped', frame: totalFrames}));
      voices.fill(null); tails.fill(0); stopped = true; return ended;
    }
    function render(frames) {
      if (stopped) fail('STOPPED', 'reset before rendering');
      integer(frames, 0, cap.maxFrames, 'frames');
      if (frames > cap.maxTotalFrames - totalFrames) fail('LIMIT', 'total frame cap');
      if (frames * (cap.maxVoices + 1) > cap.maxWork) fail('LIMIT', 'render work cap');
      const pcm = new Float32Array(frames * 2), ended = [];
      function endEvent(v, frame, delay = 0) { releaseTail(v, delay); ended.push({id: v.id, reason: v.endReason, frame}); }
      for (let f = 0; f < frames; f++) {
        let left = 0, right = 0;
        for (const v of voices) {
          if (!v || v.ended) continue;
          normalize(v);
          if (v.ended) { endEvent(v, totalFrames + f); continue; }
          const s = samples[v.sample - 1];
          // libxmp nearest uses a repeated final physical sample as guard.
          const index = Math.min(s.length - 1, Math.floor(v.cursor + 0.5));
          const unit = interpolation === 'linear' ? linearSample(s, v, s.pcm) : s.pcm[index] / (s.bits === 16 ? 32768 : 128);
          const unitR = s.channels === 2 ? (interpolation === 'linear' ? linearSample(s, v, s.pcmRight) : s.pcmRight[index] / (s.bits === 16 ? 32768 : 128)) : unit;
          const amplitude = unit * v.volume;
          if (ramp) {
            if (v.rampLeft) {
              v.gainL += (v.targetL - v.gainL) / v.rampLeft;
              v.gainR += (v.targetR - v.gainR) / v.rampLeft; v.rampLeft--;
            }
            v.lastL = unit * v.gainL;
            v.lastR = unitR * v.gainR;
            left += v.lastL; right += v.lastR;
          } else {
            left += amplitude * (v.surround ? 0.5 : (256 - v.pan) / 256);
            right += (s.channels === 2 ? unitR * v.volume : amplitude) * (v.surround ? -0.5 : v.pan / 256);
          }
          v.cursor += v.direction * v.step;
          normalize(v);
          if (v.ended) endEvent(v, totalFrames + f + 1, 1);
        }
        if (ramp) {
          left += tails[tailHead * 2]; right += tails[tailHead * 2 + 1];
          tails[tailHead * 2] = tails[tailHead * 2 + 1] = 0;
          tailHead = (tailHead + 1) % rampFrames;
        }
        left *= gain; right *= gain;
        pcm[f * 2] = clip === 'hard' ? Math.max(-1, Math.min(1, left)) : left;
        pcm[f * 2 + 1] = clip === 'hard' ? Math.max(-1, Math.min(1, right)) : right;
      }
      totalFrames += frames;
      return {pcm, frames, ended, work: frames * (cap.maxVoices + 1), startFrame: totalFrames - frames, endFrame: totalFrames};
    }
    reset();
    return Object.freeze({startVoice, updateVoice, stopVoice, stop, reset, render, getState, getSamples});
  }
  return Object.freeze({createMixer, ITPCMError, LIMITS});
});
