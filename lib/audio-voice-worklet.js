// The guest's PCM ring, rendered on the audio thread.
//
// DirectSound is a PULL model over memory the guest mutates in place; an
// AudioWorklet is a PULL model over whatever memory you hand it. They are the
// same shape. AudioBufferSourceNode is not: it acquires its buffer at start(),
// so "the guest rewrote the ring under the play cursor" has to be faked by
// splicing two nodes at an audio-clock boundary, and every seam in that splice
// is audible (see the 5ms replay fixed in c9cc772d).
//
// Here there is no seam because there is no splice: process() reads whatever
// bytes are in the ring right now. Tearing is what real hardware does and is
// therefore correct, not a defect.
//
// This file runs in an AudioWorkletGlobalScope, where `require` does not exist
// and neither does any test runner. So the DSP is written as free functions
// and exported at the bottom when `module` happens to exist -- that is what
// makes test/test-audio-voice-worklet.js able to test the real code rather
// than a transcription of it. Both `AudioWorkletProcessor` and
// `registerProcessor` are guarded for the same reason.

'use strict';

// One descriptor per voice, 16 i32 words. Main thread writes every field
// except CURSOR/ACK_EPOCH. PROGRESS uses a node-owned side block with the same
// offsets: a retired node must never publish progress into a reused slot.
// The layout is
// passed to the processor in processorOptions rather than duplicated, so there
// is exactly one definition of it in the tree.
const DESC = {
  SEQ: 0,          // seqlock: odd = a write is in progress
  FLAGS: 1,
  PTR: 2,          // byte offset of the ring inside the wasm memory
  LEN: 3,          // ring length in bytes
  RATE: 4,         // the PCM's own sample rate
  CHANNELS: 5,
  BITS: 6,         // 8 or 16
  FREQ_RATIO: 7,   // f32 view: SetFrequency / nominal rate
  CURSOR: 8,       // WORKLET-WRITTEN: byte offset within the ring.
                   // one i32 so a single store is a consistent publish.
  START_BYTE: 9,
  EPOCH: 10,       // main bumps on Play / SetCurrentPosition
  ACK_EPOCH: 11,   // WORKLET-WRITTEN: the epoch it has re-seeked to
  PROGRESS_LO: 12, // unwrapped consumed bytes since EPOCH, unsigned 64 bits
  PROGRESS_HI: 13,
  PROGRESS_SEQ: 14, // worklet-owned seqlock covering progress and its epoch
  PROGRESS_EPOCH: 15,
  STRIDE: 16,
};

const FLAGS = {
  ACTIVE: 1,
  PLAYING: 2,
  LOOPING: 4,
  PAUSED: 8,
  // Node-owned lifetime word only (the progress block, never a descriptor):
  // set by the processor once it has dropped every view of the guest memory
  // and the control block. See WineVoiceProcessor#releaseViews.
  RELEASED: 16,
};

// Bounded, because the audio thread must never block. A torn read reuses the
// caller's previous good copy until a later quantum sees a stable publication.
const SEQLOCK_TRIES = 4;

function readDesc(i32, f32, base, out) {
  for (let attempt = 0; attempt < SEQLOCK_TRIES; attempt++) {
    const before = Atomics.load(i32, base + DESC.SEQ);
    if (before & 1) continue;
    // Keep the previous good descriptor intact until this read validates.
    // A writer can start after `before`; exhausted retries must not leave
    // its unpublished ring/format in the cache used by process().
    const flags = i32[base + DESC.FLAGS];
    const ptr = i32[base + DESC.PTR];
    const len = i32[base + DESC.LEN];
    const rate = i32[base + DESC.RATE];
    const channels = i32[base + DESC.CHANNELS];
    const bits = i32[base + DESC.BITS];
    const freqRatio = f32[base + DESC.FREQ_RATIO];
    const startByte = i32[base + DESC.START_BYTE];
    const epoch = i32[base + DESC.EPOCH];
    if (Atomics.load(i32, base + DESC.SEQ) === before) {
      out.flags = flags;
      out.ptr = ptr;
      out.len = len;
      out.rate = rate;
      out.channels = channels;
      out.bits = bits;
      out.freqRatio = freqRatio;
      out.startByte = startByte;
      out.epoch = epoch;
      out.valid = true;
      return true;
    }
  }
  return false;
}

// Read one sample as float in [-1, 1). `frame` is an integer frame index that
// the caller has already wrapped into range.
function sampleAt(u8, ptr, frame, channel, channels, bits) {
  if (bits === 16) {
    const off = ptr + (frame * channels + channel) * 2;
    const lo = u8[off];
    const hi = u8[off + 1];
    let v = (hi << 8) | lo;
    if (v & 0x8000) v -= 0x10000;
    return v / 32768;
  }
  // 8-bit PCM is UNSIGNED in both WAVE and DirectSound. Reading it as signed
  // is the classic way to get audible buzz on quiet material.
  return (u8[ptr + frame * channels + channel] - 128) / 128;
}

// Render `frames` output frames for one voice. Returns the new cursor in
// frames (fractional). `state.cursor` is kept by the caller across quanta so
// resampling does not accumulate rounding error through the descriptor.
//
// outL/outR are written ADDITIVELY? No -- a voice owns its node, so they are
// written, not mixed. One voice per node keeps the existing per-voice
// gain/pan/panner3d chain intact.
function renderVoice(state, u8, desc, outL, outR, frames, contextRate) {
  const frameBytes = desc.channels * (desc.bits >> 3);
  if (!frameBytes || !desc.len) return state.cursor;
  const totalFrames = Math.floor(desc.len / frameBytes);
  if (totalFrames <= 0) return state.cursor;

  const looping = !!(desc.flags & FLAGS.LOOPING);
  // Guest PCM rate against the graph's rate, times SetFrequency.
  // Keep phase in context-rate units. Dividing each rate segment before
  // adding its carry can lose a whole published byte at an integer boundary
  // (1/3 + 10/6 rounds below 2). The descriptor's float32 ratio is retained.
  const step = desc.rate * (desc.freqRatio > 0 ? desc.freqRatio : 1);
  const length = totalFrames * contextRate;
  const stereoOut = !!outR;
  let cursor = state.cursor;
  const consumedStart = state.consumed || 0;
  // Count integer output frames within a constant-rate segment. Adding a
  // fractional step per sample (or per quantum for consumption) can round
  // 6 * (1/3) down to 1.999..., publishing the previous frame/byte. Quantum
  // boundaries must not change either timeline. Start a new segment on a
  // rate/shape change or when the caller resets its cursor/consumption.
  let phase = state.phase;
  const continuing = phase && phase.contextRate === contextRate && phase.length === totalFrames &&
    phase.looping === looping && phase.cursor === cursor && phase.consumed === consumedStart;
  if (!continuing || phase.step !== step) {
    const origin = continuing ? phase.cursorUnits : cursor * contextRate;
    const consumedOrigin = continuing ? phase.consumedUnits : consumedStart * contextRate;
    phase = state.phase = { step, contextRate, length: totalFrames, looping, frames: 0,
      origin, consumedOrigin };
  }
  let wrapped = 0;

  for (let i = 0; i < frames; i++) {
    cursor = (phase.origin + (phase.frames + i) * step - wrapped) / contextRate;
    if (cursor >= totalFrames) {
      if (!looping) {
        // One-shot ran off the end: silence the remainder and report done.
        for (let j = i; j < frames; j++) { outL[j] = 0; if (stereoOut) outR[j] = 0; }
        state.ended = true;
        state.consumed = (phase.consumedOrigin + Math.max(0, length - phase.origin)) / contextRate;
        return totalFrames;
      }
      const lap = totalFrames * Math.floor(cursor / totalFrames);
      cursor -= lap;
      wrapped += lap * contextRate;
    }
    const i0 = Math.floor(cursor);
    const frac = cursor - i0;
    let i1 = i0 + 1;
    if (i1 >= totalFrames) i1 = looping ? 0 : i0;

    const l0 = sampleAt(u8, desc.ptr, i0, 0, desc.channels, desc.bits);
    const l1 = sampleAt(u8, desc.ptr, i1, 0, desc.channels, desc.bits);
    outL[i] = l0 + (l1 - l0) * frac;

    if (stereoOut) {
      if (desc.channels > 1) {
        const r0 = sampleAt(u8, desc.ptr, i0, 1, desc.channels, desc.bits);
        const r1 = sampleAt(u8, desc.ptr, i1, 1, desc.channels, desc.bits);
        outR[i] = r0 + (r1 - r0) * frac;
      } else {
        outR[i] = outL[i];
      }
    }
  }
  phase.frames += frames;
  if (frames) {
    // Preserve the existing end-of-quantum cursor convention: wrapping is
    // applied before a sample, so the final advance may reach/past ring end.
    cursor = (phase.origin + phase.frames * step - wrapped) / contextRate;
  }
  phase.cursorUnits = phase.origin + phase.frames * step - wrapped;
  phase.consumedUnits = phase.consumedOrigin + (looping ? phase.frames * step
    : Math.min(phase.frames * step, Math.max(0, length - phase.origin)));
  state.consumed = phase.consumedUnits / contextRate;
  phase.cursor = cursor;
  phase.consumed = state.consumed;
  return cursor;
}

const Base = (typeof AudioWorkletProcessor !== 'undefined')
  ? AudioWorkletProcessor
  : class {};

class WineVoiceProcessor extends Base {
  constructor(options) {
    super();
    const opts = (options && options.processorOptions) || {};
    // The control block may be a region of the guest's shared memory (worker
    // mode: lib/guest-rpc.js AUDIO_BASE, so a guest Worker can read CURSOR)
    // rather than a buffer of its own.
    const off = opts.controlOffset | 0;
    const ints = opts.controlInts | 0;
    this._i32 = ints ? new Int32Array(opts.control, off, ints) : new Int32Array(opts.control);
    this._f32 = ints ? new Float32Array(opts.control, off, ints) : new Float32Array(opts.control);
    this._u8 = new Uint8Array(opts.memory);
    this._base = (opts.slot | 0) * DESC.STRIDE;
    this._progress = opts.progress ? new Int32Array(opts.progress) : this._i32;
    this._progressBase = opts.progress ? 0 : this._base;
    this._nodeLifetime = !!opts.progress;
    // `sampleRate` is a global in AudioWorkletGlobalScope; tests pass it.
    this._rate = (typeof sampleRate !== 'undefined') ? sampleRate : (opts.contextRate || 44100);
    this._state = { cursor: 0, ended: false };
    this._desc = { valid: false, epoch: -1 };
    this._lastEpoch = -1;
    if (opts.snapshot) {
      this._state = opts.snapshot.state;
      this._desc = opts.snapshot.desc;
      this._lastEpoch = opts.snapshot.lastEpoch;
      if (opts.snapshot.rate !== this._rate) throw new Error('voice snapshot sample rate mismatch');
    }
    this._released = false;
    // The main thread cannot terminate an AudioWorkletGlobalScope, and the
    // processorOptions it cloned here share the guest's 512 MB memory. So
    // release is a message: on {t:'release'} the processor drops its views
    // and never renders again (audio-worklet-host.js release()).
    if (this.port) {
      this.port.onmessage = (event) => {
        const m = event && event.data;
        if (m?.t === 'snapshot') this.port.postMessage({ t: 'snapshot', id: m.id,
          snapshot: { state: this._state, desc: this._desc, lastEpoch: this._lastEpoch, rate: this._rate } });
        if (m?.t === 'release') {
          if (m.id === undefined) this.releaseViews();
          else {
            this.releaseViews(false);
            this.port.postMessage({ t: 'released', id: m.id });
            this.port.onmessage = null; this.port.close();
          }
        }
      };
    }
  }

  // Drop every reference to shared memory this processor holds. Marks the
  // node-owned progress block RELEASED first (a small side buffer, not guest
  // memory), so the main thread can observe that the drop happened.
  releaseViews(closePort = true) {
    if (this._released) return;
    this._released = true;
    if (this._nodeLifetime && this._progress) {
      try { Atomics.or(this._progress, DESC.FLAGS, FLAGS.RELEASED); } catch (_) {}
    }
    this._u8 = null;
    this._i32 = null;
    this._f32 = null;
    this._progress = null;
    if (this.port && closePort) {
      try { this.port.onmessage = null; this.port.close(); } catch (_) {}
    }
  }

  // Test and diagnostic seam: how many views still reach shared memory.
  get liveViews() {
    return (this._u8 ? 1 : 0) + (this._i32 ? 1 : 0) + (this._f32 ? 1 : 0) + (this._progress ? 1 : 0);
  }

  process(inputs, outputs) {
    if (this._released) return false;
    // This flag belongs to this node, unlike the reusable descriptor slot.
    // Retired sources must terminate even if that slot already plays again.
    // Returning false ends the processor, so its views go with it.
    if (this._nodeLifetime &&
        !(Atomics.load(this._progress, DESC.FLAGS) & FLAGS.ACTIVE)) {
      this.releaseViews();
      return false;
    }
    const out = outputs[0];
    if (!out || !out.length) return true;
    const outL = out[0];
    const outR = out.length > 1 ? out[1] : null;
    const frames = outL.length;

    readDesc(this._i32, this._f32, this._base, this._desc);
    const d = this._desc;
    if (!d.valid) return true;

    if (!(d.flags & FLAGS.PLAYING) || (d.flags & FLAGS.PAUSED)) {
      // Outputs arrive zeroed; leaving them alone IS silence and costs nothing.
      // Staying alive here is deliberate -- a paused voice resumes.
      return true;
    }

    // A Play or SetCurrentPosition re-seeks the ring.
    if (d.epoch !== this._lastEpoch) {
      const frameBytes = d.channels * (d.bits >> 3);
      this._state.cursor = frameBytes ? (d.startByte / frameBytes) : 0;
      this._state.ended = false;
      this._state.consumed = 0;
      this._state.phase = null;
      this._lastEpoch = d.epoch;
      Atomics.store(this._i32, this._base + DESC.ACK_EPOCH, d.epoch | 0);
    }

    this._state.cursor = renderVoice(
      this._state, this._u8, d, outL, outR, frames, this._rate);

    // Publish the cursor so GetCurrentPosition reads a REAL play position
    // instead of deriving one from a wall clock.
    const frameBytes = d.channels * (d.bits >> 3);
    Atomics.store(this._i32, this._base + DESC.CURSOR,
      (Math.floor(this._state.cursor) * frameBytes) | 0);
    // A modulo cursor loses complete laps when the page is delayed. Publish
    // consumption independently of wrapping, with one coherent epoch.
    const bytes = Math.floor((this._state.consumed || 0) * frameBytes);
    Atomics.add(this._progress, this._progressBase + DESC.PROGRESS_SEQ, 1);
    Atomics.store(this._progress, this._progressBase + DESC.PROGRESS_LO, bytes >>> 0);
    Atomics.store(this._progress, this._progressBase + DESC.PROGRESS_HI, Math.floor(bytes / 4294967296));
    Atomics.store(this._progress, this._progressBase + DESC.PROGRESS_EPOCH, d.epoch);
    Atomics.add(this._progress, this._progressBase + DESC.PROGRESS_SEQ, 1);

    if (this._state.ended) {
      // A finished one-shot returns false so the node is released for good and
      // process() is never called again. This is the whole reason an idle app
      // pays nothing: node lifetime tracks PLAYBACK, not the voice record.
      this.releaseViews();
      return false;
    }
    return true;
  }
}

if (typeof registerProcessor === 'function') {
  registerProcessor('wine-voice', WineVoiceProcessor);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { DESC, FLAGS, readDesc, renderVoice, sampleAt, WineVoiceProcessor };
}
