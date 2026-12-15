/* IT D/E/F/G/H/J/K/L/M/N/O/P/Q/V/W/S tick effects. Independently implemented from ITTECH.TXT and
 * libxmp 5c63c2f playback semantics. No transport, allocation, PCM or audio.
 * This stage mutates ONLY its caller's private voice/channel/player state. Public
 * snapshots are copies. Volume-column A/B/C/D/E/F/G/H have bounded admission;
 * unqualified combinations and channel random waveforms refuse.
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ITVoiceEffects = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const LIMITS = Object.freeze({maxVoices: 256, maxTicks: 10000000, maxWork: 16777216});
  class ITEffectError extends Error {
    constructor(code, message, context = null) {
      super(message); this.name = 'ITEffectError'; this.code = code;
      this.context = context && {...context};
    }
  }
  function fail(code, message, context) { throw new ITEffectError(code, message, context); }
  function integer(n, lo, hi, label) {
    if (!Number.isSafeInteger(n) || n < lo || n > hi) fail('INVALID', label);
    return n;
  }
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const round = n => n < 0 ? -Math.round(-n) : Math.round(n);
  // Mathematical sine, not a copied song or player table. IT's 64 phases,
  // amplitude 255, truncated towards zero (including the negative half).
  const sine = Object.freeze(Array.from({length: 64}, (_, p) => Math.trunc(255 * Math.sin(p * Math.PI / 32))));
  // Sample vibrato is a separate 256-phase oscillator. ITTECH specifies its
  // rate accumulator and fine-linear units. it2play 4ff2781 (BSD-3-Clause),
  // UpdateAutoVibrato/FineSineData, resolves phase-before-lookup, signed floor,
  // the unipolar square, and fractional depth retention. Generate the sine
  // mathematically; no player table/song data is embedded here.
  const sampleSine = Object.freeze(Array.from({length: 256}, (_, p) => round(64 * Math.sin(p * Math.PI / 128)) || 0));
  function validateCommands(commands, specialMemory = new Map()) {
    if (!Array.isArray(commands) || commands.length > 64) fail('INVALID', 'bounded commands required');
    let last = -1;
    const resolved = [];
    for (const raw of commands) {
      let e = raw;
      if (!e) fail('INVALID', 'command required');
      integer(e.channel, last + 1, 63, 'sorted unique channel'); last = e.channel;
      if (typeof e.applied !== 'boolean') fail('INVALID', 'applied');
      if (e.applied && e.command === 19 && e.parameter === 0)
        e = {...e, parameter: specialMemory.get(e.channel) || 0};
      resolved.push(e);
      if (!e.applied) continue;
      if (e.volume !== null) {
        integer(e.volume, 0, 212, 'volume column');
        if (e.volume > 124 && (e.volume < 128 || e.volume > 212))
          fail('UNSUPPORTED', 'volume-column effect requires separate memory/ordering', e);
        if (e.volume >= 203 &&
            ![null, 0, 1, 2, 3, 4, 13, 14, 17, 19, 22, 23].includes(e.command))
          fail('UNSUPPORTED', 'volume vibrato combined pitch dispatch requires separate ordering proof', e);
        if (e.volume >= 203 && e.command === 19 && e.parameter !== 0 &&
            ![6, 11, 12, 13, 14].includes(e.parameter >> 4))
          fail('UNSUPPORTED', 'volume vibrato special combination requires lifecycle proof', e);
        if (e.volume >= 65 && e.volume <= 104 &&
            ![null, 0, 1, 2, 3, 4, 7, 11, 12, 13, 14, 17, 19, 22, 23].includes(e.command))
          fail('UNSUPPORTED', 'volume-column slide combination requires separate ordering proof', e);
        if (e.volume >= 105 && e.volume <= 124 &&
            ![null, 0, 1, 2, 3, 4, 5, 6, 8, 10, 11, 13, 14, 17, 19, 21, 22, 23].includes(e.command))
          fail('UNSUPPORTED', 'volume-column pitch combination requires separate ordering proof', e);
        if (e.volume >= 105 && e.volume <= 124 && e.command === 19 &&
            e.parameter !== 0 && ![6, 11, 12, 13, 14].includes(e.parameter >> 4))
          fail('UNSUPPORTED', 'volume-column pitch special combination requires lifecycle proof', e);
      }
      if (e.command === null && e.parameter === null) continue;
      integer(e.command, 0, 26, 'effect'); integer(e.parameter, 0, 255, 'parameter');
      // Transport operations are accepted by their actual opcode, never by
      // an untrusted disposition string. All other effects fail explicitly.
      const instrumentFunction = e.command === 19 && e.parameter >= 0x70 && e.parameter <= 0x76;
      if (instrumentFunction && e.volume !== null && e.volume > 64 && (e.volume < 128 || e.volume > 192))
        fail('UNSUPPORTED', 'S70..76 with volume-column effects requires separate initialization proof', e);
      const highOffset = e.command === 19 && e.parameter >= 0xa0 && e.parameter <= 0xaf;
      if (e.command === 19 && e.parameter >> 4 === 12 && e.volume >= 193 && e.volume <= 202)
        fail('UNSUPPORTED', 'SC with volume-column G requires separate lifecycle ordering', e);
      // SD defers the complete ordinary note/volume action in the row owner.
      // G's continuing volume-column state needs a separate timing contract.
      if (e.command === 19 && e.parameter >> 4 === 13 && e.volume >= 193 && e.volume <= 202)
        fail('UNSUPPORTED', 'SD with volume-column G requires separate lifecycle ordering', e);
      if (e.command === 17 && e.volume >= 193 && e.volume <= 202)
        fail('UNSUPPORTED', 'Q with volume-column G requires separate lifecycle ordering', e);
      if (e.command === 10 && e.volume >= 193 && e.volume <= 202)
        fail('UNSUPPORTED', 'J with volume-column G requires separate pitch ordering', e);
      if (e.command === 21 && e.volume >= 193 && e.volume <= 202)
        fail('UNSUPPORTED', 'U with volume-column G requires separate pitch ordering', e);
      if (e.command === 11 && e.volume >= 193 && e.volume <= 202)
        fail('UNSUPPORTED', 'K with volume-column G requires separate pitch ordering', e);
      if (e.command === 18 && e.volume >= 193 && e.volume <= 202)
        fail('UNSUPPORTED', 'R with volume-column G requires separate lifecycle ordering', e);
      if (e.command === 9 && e.volume >= 193 && e.volume <= 202)
        fail('UNSUPPORTED', 'I with volume-column G requires separate lifecycle ordering', e);
      if ((e.command === 25 || (e.command === 19 && e.parameter >= 0x50 && e.parameter <= 0x52)) && e.volume >= 193 && e.volume <= 202)
        fail('UNSUPPORTED', 'Y/S5 with volume-column G requires separate lifecycle ordering', e);
      if ((e.command === 15 || highOffset) && e.volume >= 193 && e.volume <= 202)
        fail('UNSUPPORTED', 'O/SA with volume-column G requires retained-cursor ordering', e);
      if ((e.command === 15 || highOffset) && e.instrument > 0 && (e.note === null || e.note >= 120))
        fail('UNSUPPORTED', 'O/SA instrument-only/special-note instrument combination', e);
      if ([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 21, 22, 23, 24, 25].includes(e.command)) continue;
      if (e.command === 19 && (e.parameter === 0 || [6, 11, 12, 13, 14].includes(e.parameter >> 4) ||
          (e.parameter >= 0x30 && e.parameter <= 0x32) ||
          (e.parameter >= 0x70 && e.parameter <= 0x76) ||
          (e.parameter >= 0x40 && e.parameter <= 0x42) ||
          (e.parameter >= 0x50 && e.parameter <= 0x52) ||
          (e.parameter >= 0x80 && e.parameter <= 0x91) || highOffset)) continue;
      fail('UNSUPPORTED', 'voice effect outside D/E/F/G/H/J/K/L/M/N/O/P/U/V/W/X and S30..32/S80..91/SAx subset', e);
    }
    return resolved;
  }
  function createVoiceEffects(flags, options = {}) {
    integer(flags, 0, 63, 'header flags');
    if (!options || typeof options !== 'object' || Array.isArray(options)) fail('INVALID', 'options');
    const cap = {};
    for (const k of Object.keys(LIMITS)) cap[k] = options[k] === undefined ? LIMITS[k] : integer(options[k], 0, LIMITS[k], k);
    const linear = !!(flags & 8), old = !!(flags & 16), compatibleG = !!(flags & 32);
    // Sample-only deterministic stream: low/high words are it2play 4ff2781
    // Random()'s RandSeed1/2. Keep separate from the existing pan policy.
    // Original IT shared this RNG with other effects and seeded at startup;
    // our isolated stream resets per renderer for reproducible replay/seek.
    const sampleVibratoSeed = options.sampleVibratoSeed === undefined ? 0x56781234 :
      integer(options.sampleVibratoSeed, 0, 0xffffffff, 'sampleVibratoSeed');
    let random1, random2, randomDraws;
    function sampleRandom() {
      const sum = (random1 + random2) & 65535, shift = random2 & 15;
      const rotated = ((sum << shift) | (sum >>> ((16 - shift) & 15))) & 65535;
      const swapped = ((random2 >>> 8) | (random2 << 8)) & 65535;
      const added = (random2 + swapped) & 65535;
      random1 = ((rotated ^ random2) - ((random2 + added) & 65535) - (added & 1)) & 65535;
      random2 = (random2 + added) & 65535;
      randomDraws++;
      return (random1 & 127) - 64;
    }
    let channels, ticks, status, specialMemory;
    function reset() {
      // it2play 4ff2781 InitCommandS: whole byte, zero recall, initial zero.
      // Private, lazy whole-byte host memory. Inspection remains byte-exact
      // for existing songs; saved frontiers reconstruct memory by replay.
      specialMemory = new Map();
      random1 = sampleVibratoSeed & 65535; random2 = sampleVibratoSeed >>> 16; randomDraws = 0;
      channels = Array.from({length: 64}, () => ({volumeMemory: 0, pitchMemory: 0, portamentoMemory: 0,
        toneActive: false, toneSpeed: 0, toneDirection: 0, lastToneSpeed: 0, toneRateSet: false,
        speed: 0, depth: 0, phase: 0, waveform: 0, voiceId: null,
        command: null, parameter: 0}));
      ticks = 0; status = 'ready';
    }
    function getState() { return {flags, ticks, status, channels: channels.map(c => ({
      ...(c.volumeColumnPitch ? {...c, volumeColumnPitch: {...c.volumeColumnPitch}} : c),
      ...(c.volumeColumnVibrato ? {volumeColumnVibrato: {...c.volumeColumnVibrato}} : {}),
      ...(c.volumeColumnSlide ? {volumeColumnSlide: {...c.volumeColumnSlide}} : {})})),
      sampleVibratoRng: {algorithm: 'it2play-4ff2781-random16-sample-only', seed: sampleVibratoSeed,
        word1: random1, word2: random2, draws: randomDraws}}; }
    function initial(v) {
      const note = integer(v.mappedNote, 0, 119, 'mapped note');
      const c5 = integer(v.pitchBase.c5Speed, 1, 0xffffffff, 'C5 speed');
      // The pinned reference's period representation quantizes sample tuning
      // to 1/128 semitone. Raw C5 remains source metadata; playback uses this
      // same tuning for both effect periods and the mixer rate.
      const tuning128 = Math.trunc(1536 * Math.log(c5 / 8363) / Math.LN2);
      const tunedNote = note + Math.trunc(tuning128 / 128), fine = tuning128 % 128;
      const basePeriod = linear ? (240 - tunedNote - fine / 128) * 16 :
        13696 / 2 ** ((tunedNote + fine / 128) / 12);
      return {basePeriod, period: basePeriod, targetPeriod: basePeriod, directionTarget: null, tunedNote, tuning128, vibratoPeriod: 0,
        phase: 0, waveform: 0, pitchBend128: 0, pitchCents: 0, frequencyHz: 0};
    }
    function initialSampleVibrato(sample, context) {
      const a = sample.vibrato;
      if (a.depth && (a.speed > 64 || a.depth > 64 || a.rate > 64 || a.waveform > 3))
        fail('UNSUPPORTED', 'automatic sample vibrato requires waveform 0..3 and ITTECH 0..64 controls', context);
      return {...a, c5Speed: sample.c5Speed, phase: 0, accumulator: 0, slide: 0};
    }
    function stepSampleVibrato(v) {
      const a = v.sampleVibrato;
      if (!a || !a.depth) return;
      const sum = a.accumulator + a.rate;
      // AH saturates at sample depth; AL keeps carrying even at saturation.
      a.accumulator = Math.min(sum >> 8, a.depth) * 256 + (sum & 255);
      if (!a.speed) return;
      // Random draws even while the integer sweep depth is zero. Nonzero
      // speed enables it; its magnitude is ignored and phase stays unchanged.
      if (a.waveform !== 3) a.phase = (a.phase + a.speed) & 255;
      const depth = a.accumulator >> 8;
      const wave = a.waveform === 3 ? sampleRandom() : a.waveform === 0 ? sampleSine[a.phase] :
        a.waveform === 1 ? (128 - a.phase) >> 1 : a.phase < 128 ? 64 : 0;
      a.slide = Math.floor(wave * depth / 64) || 0;
    }
    // Called only by the row-event owner, before the tick effects. Retaining
    // the voice retains its original pitch base, sample cursor and envelopes.
    function setTarget(v, mappedNote) {
      if (!v.effects) v.effects = initial(v);
      v.effects.targetPeriod = initial({mappedNote, pitchBase: v.pitchBase}).period;
    }
    function inheritPeriod(v, period, directionTarget = null) {
      if (!Number.isFinite(period) || Math.abs(period) > 3e9) fail('INVALID', 'inherited period');
      if (directionTarget !== null && !Number.isFinite(directionTarget)) fail('INVALID', 'direction target');
      v.effects = initial(v); v.effects.period = period; v.effects.directionTarget = directionTarget;
    }
    function sampleChangePeriod(v, note, c5Speed) {
      const tuning = initial({mappedNote: note, pitchBase: {c5Speed}}).tuning128;
      const pitch = note + Math.trunc(tuning / 128) + v.effects.tuning128 % 128 / 128;
      return linear ? (240 - pitch) * 16 : 13696 / 2 ** (pitch / 12);
    }
    function bend(p, e) {
      if (!e.tunedNote || p < 0.1) return 0;
      return linear ? Math.trunc(800 * ((240 - e.tunedNote) * 16 - p)) :
        round(153600 * Math.log((13696 / 2 ** (e.tunedNote / 12)) / p) / Math.LN2);
    }
    function finishVoice(v) {
      if (!v.effects || v.ended) return;
      const e = v.effects, p = Math.max(0.1, e.period) + e.vibratoPeriod;
      const a = v.sampleVibrato;
      // ITTECH: automatic sample vibrato ALWAYS uses a linear frequency
      // ratio 2^(slide/768), also with Amiga periods or Old Effects. One fine
      // slide is 200 units of 1/128 cent. Add AFTER period/channel modulation;
      // never change the base period, G target, H phase or raw sample tuning.
      // J is a transient semitone ratio on the current period, never on the
      // original note or the G target. Keep the existing mathematical/libxmp
      // pitch mapping and public Q12 clamp; do not clamp transposed IT keys
      // to 119 or import IT2's integer-frequency/table rounding here.
      const b = bend(p, e) + Math.trunc(v.pitchEnvelopeCents * 128) + (a ? a.slide * 200 : 0) +
        (e.arpeggioSemitones || 0) * 12800;
      e.pitchBend128 = b;
      // Public libxmp fields: signed arithmetic shift for cents, truncated
      // Q12 mixer period with a one-period lower clamp and INT_MAX upper cap.
      e.publicPitchbend = Math.floor(b / 128);
      e.mixPeriod = 13696 / 2 ** ((e.tunedNote + b / 12800) / 12);
      e.publicPeriod = clamp(Math.trunc(e.mixPeriod * 4096), 4096, 2147483647);
      e.pitchCents = (b - bend(e.basePeriod, e)) / 128;
      e.frequencyHz = 428 * 8363 / e.mixPeriod;
      e.pitchMuted = e.period < 0.25;
      if (!Number.isFinite(e.frequencyHz) || !Number.isFinite(e.mixPeriod)) fail('LIMIT', 'nonfinite pitch');
    }
    // it2play 4ff2781 InitCommandM2: write host memory and ONLY its current
    // slave. Older disowned NNA incarnations retain their captured ChnVol.
    // Allocation already captured the host volume before this row's effect;
    // update that new foreground too. No voice allocation or RNG draws here.
    function channelVolume(owned, voices, volume) {
      owned.volume = volume;
      const v = owned.foreground === null ? null : voices[owned.foreground];
      if (v && !v.ended) v.channelVolume = volume;
    }
    // ITTECH + it2play 4ff2781 InitCommandV/W, CommandW: one song gain,
    // independent host-channel W memory. Fine writes happen in row order;
    // coarse writes happen in host order on later ticks, clamping EACH write.
    // Low-F wins at WFF; ordinary two-nonzero operands are remembered no-ops.
    function globalVolume(player, value) {
      if (!player) fail('INVALID', 'private player gain required');
      player.globalVolume = clamp(value, 0, 128);
      player.globalVolumeActive = true;
    }
    // Read before this row's command pass; O00 recalls only this host's O
    // byte. The row owner attaches the result ONLY to a new incarnation.
    // InitCommandO combines SA's literal high nibble with that low byte in
    // decoded sample frames, not bytes or C5-scaled time. SA alone never seeks.
    function sampleOffset(channel, parameter, end) {
      integer(channel, 0, 63, 'offset channel'); integer(parameter, 0, 255, 'offset byte');
      integer(end, 1, 0xffffffff, 'offset endpoint');
      const offset = (channels[channel].highSampleOffsetMemory || 0) * 65536 +
        (parameter || channels[channel].sampleOffsetMemory || 0) * 256;
      return offset < end ? offset : old ? end - 1 : 0;
    }
    // it2play 4ff2781 InitVolumeEffect/VolumeCommandC/D: A..D share
    // one digit, independent of D/K/L. Fine init follows note/defaults and
    // precedes the main effect. UpdateData calls ordinary volume effects
    // BEFORE the main effect, only on nonzero ticks. SE masks volume bits:
    // neither fine init nor an exhausted ordinary slide is rearmed by SE.
    // The row owner steps before SD dispatch/SC retirement, then initializes
    // due SD cells after dispatch. SE can leave an older ordinary slide live.
    function advanceVolumeColumns(t, ownedChannels, voices, due = [], dueOnly = false) {
      function current(ch) {
        const slot = ownedChannels[ch].foreground;
        const v = slot === null || slot === undefined ? null : voices[slot];
        return v && !v.ended ? v : null;
      }
      function write(ch, v, value) {
        v.volume = clamp(value, 0, 64); ownedChannels[ch].noteVolume = v.volume;
      }
      function init(e) {
        if (e.applied && e.volume >= 203 && e.volume <= 212) {
          const c = channels[e.channel], digit = e.volume - 203;
          // it2play InitVolumeEffect: depth ONLY, shared with H/U; zero
          // retains the effective prior scale. Unlike H/U, the volume write
          // does NOT double depth in Old Effects. H units double at lookup,
          // so normalize that write here, never rescale a zero recall.
          if (digit) c.depth = digit / (old ? 2 : 1);
          c.volumeColumnVibrato = {voiceId: null, offset: 0, phase: 0, waveform: 0};
          vibrato(e.channel, true);
          return;
        }
        if (e.applied && e.volume >= 105 && e.volume <= 124) {
          const c = channels[e.channel], v = current(e.channel), digit = (e.volume - 105) % 10;
          // it2play InitVolumeEffect writes EFG BEFORE main E/F init. Zero
          // recalls the whole shared byte, not merely a volume-column digit.
          if (digit) c.pitchMemory = digit * 4;
          if (!compatibleG) c.portamentoMemory = c.pitchMemory;
          c.volumeColumnPitch = {direction: e.volume < 115 ? 1 : -1, active: !!v};
          return;
        }
        if (!e.applied || e.volume < 65 || e.volume > 104 || e.volume === null) return;
        const c = channels[e.channel], kind = Math.floor((e.volume - 65) / 10), digit = (e.volume - 65) % 10;
        if (digit || c.volumeColumnMemory === undefined) c.volumeColumnMemory = digit;
        const v = current(e.channel), amount = c.volumeColumnMemory * (kind & 1 ? -1 : 1);
        c.volumeColumnSlide = {kind, amount, active: !!v && kind >= 2, effectStopped: false};
        if (v && kind < 2) write(e.channel, v, v.volume + amount);
      }
      function advancePitch(ch) {
        const c = channels[ch], d = c.volumeColumnPitch, v = current(ch);
        if (!d || !d.active || !v) return;
        if (!v.effects) v.effects = initial(v);
        // VolumeCommandE/F always use EFG<<2, even after fine E/F recall.
        // Existing period units are one quarter of primary slide units.
        v.effects.period += d.direction * c.pitchMemory;
        if (linear) v.effects.period = clamp(v.effects.period, 0, 7680);
      }
      function vibrato(ch, first) {
        const c = channels[ch], d = c.volumeColumnVibrato, v = current(ch);
        if (!d || !v) return;
        if (!v.effects) v.effects = initial(v);
        // Retain the existing new-incarnation phase policy. Volume vibrato
        // steps here, before SD dispatch / SC retirement, exactly once; the
        // final pitch pass consumes this temporary offset without stepping.
        if (c.voiceId !== v.id) { c.voiceId = v.id; c.phase = 0; }
        const wave = c.waveform === 0 ? sine[c.phase] : c.waveform === 1 ? 255 - c.phase * 8 : c.phase < 32 ? 255 : 0;
        const offset = c.speed ? Math.trunc(wave * c.depth * 4 / (old ? 512 : 1024)) : 0;
        d.voiceId = v.id; d.offset = offset === 0 ? 0 : old ? offset : -offset;
        d.phase = c.phase; d.waveform = c.waveform;
        if (!first || !old) c.phase = (c.phase + c.speed) & 63;
      }
      if (!dueOnly) for (const c of channels) if (c.volumeColumnVibrato) c.volumeColumnVibrato.voiceId = null;
      if (!dueOnly && t.rowStart) {
        for (const c of channels) delete c.volumeColumnSlide;
        for (const c of channels) delete c.volumeColumnPitch;
        for (const c of channels) delete c.volumeColumnVibrato;
        for (const e of t.commands) if (!(e.command === 19 && e.parameter >> 4 === 13)) init(e);
      } else if (!dueOnly && t.tick > 0) {
        for (let ch = 0; ch < 64; ch++) {
          if (t.tick > 0) advancePitch(ch);
          vibrato(ch, false);
          const d = channels[ch].volumeColumnSlide, v = current(ch);
          if (!d || !d.active || !v) continue;
          const value = v.volume + d.amount;
          if (value < 0 || value > 64) d.active = false;
          write(ch, v, value);
        }
      }
      // SD executes InitNoCommand at dispatch: fine now, ordinary starting
      // on the following tick. It does not recall/write this memory early.
      for (const d of due) init(d.cell);
    }
    function validateRow(commands) {
      const resolved = validateCommands(commands, specialMemory);
      for (const e of resolved) {
        if (e.applied && e.volume >= 203 && e.command === 4) {
          const p = e.parameter || channels[e.channel].volumeMemory;
          if ((p >> 4) && (p & 15) && (p >> 4) !== 15 && (p & 15) !== 15)
            fail('UNSUPPORTED', 'two-nonzero D with volume vibrato requires delta-history proof', e);
        }
        if (!e.applied || e.volume === null || e.volume < 65 || e.volume > 124) continue;
        const c = channels[e.channel];
        if ([4, 11, 12].includes(e.command)) {
          const p = e.parameter || c.volumeMemory;
          if ((p >> 4) && (p & 15) && (p >> 4) !== 15 && (p & 15) !== 15)
            fail('UNSUPPORTED', 'two-nonzero D/K/L with volume-column slide requires delta-history proof', e);
        }
        if (e.command === 12 && c.portamentoMemory)
          fail('UNSUPPORTED', 'L pitch continuation with volume-column slide requires flag-lifetime proof', e);
      }
      return resolved;
    }
    function advance(t, ownedChannels, voices, player, volumeColumnsAdvanced = false) {
      if (status === 'error') fail('STATE', 'reset required after effect error');
      try {
        if (!t || typeof t.rowStart !== 'boolean') fail('INVALID', 'tick');
        // 255 base ticks + at most 64 additive S6F cells, ordinal starts at 0.
        integer(t.tick, 0, 1214, 'tick');
        if (t.rowStart && t.tick !== 0) fail('INVALID', 'rowStart outside tick zero');
        const commands = validateRow(t.commands);
        if (!t.rowStart && t.commands.length) fail('INVALID', 'commands outside row start');
        if (!Array.isArray(voices) || voices.length > cap.maxVoices || !Array.isArray(ownedChannels) || ownedChannels.length !== 64)
          fail('INVALID', 'private voice/channel arrays');
        if (ticks >= cap.maxTicks || 192 + voices.length * 16 > cap.maxWork) fail('LIMIT', 'effect tick/work cap');
        if (!volumeColumnsAdvanced) advanceVolumeColumns({...t, commands}, ownedChannels, voices);
        if (t.rowStart) {
          for (const c of channels) { c.command = null; c.parameter = 0; c.toneActive = false; c.toneSpeed = 0; c.toneRateSet = false; }
          for (const e of commands) {
            if (!e.applied) continue;
            const c = channels[e.channel], p = e.parameter;
            // Only after whole-row validation and lifecycle preflight. Sx0
            // is literal, S90 is remembered even though its action is ignored.
            if (e.command === 19 && p) specialMemory.set(e.channel, p);
            function tone(p) {
              if (p) c.portamentoMemory = p;
              if (!compatibleG && c.portamentoMemory) c.pitchMemory = c.portamentoMemory;
              c.toneRateSet = true;
              if (e.note !== null || c.toneDirection !== 0) c.toneActive = true;
              c.toneSpeed += c.portamentoMemory;
            }
            if (e.command === 4 || e.command === 12 || e.command === 11) {
              if (p) c.volumeMemory = p;
              // it2play InitCommandK: D/K/L share one whole slide byte.
              // K never writes H's independent speed/depth nibble memories.
              c.command = e.command === 11 ? 11 : 4; c.parameter = c.volumeMemory;
              if (e.command === 12) { c.toneActive = true; c.toneRateSet = true; c.toneSpeed += c.portamentoMemory; }
            } else if (e.command === 5 || e.command === 6) {
              if (p) c.pitchMemory = p; // E/F share memory, including E/F fine bytes.
              c.command = e.command; c.parameter = c.pitchMemory;
              // Fine and extra-fine E/F update E/F memory but bypass G memory.
              if (!compatibleG && c.pitchMemory && c.pitchMemory < 0xe0) c.portamentoMemory = c.pitchMemory;
              // Keep historical E/F-only schema/behavior exact. When the
              // new volume pitch is present, primary shares even fine bytes.
              if (!compatibleG && c.volumeColumnPitch) c.portamentoMemory = c.pitchMemory;
            } else if (e.command === 7) {
              tone(p);
            } else if (e.command === 8) {
              if (p >> 4) c.speed = p >> 4;
              if (p & 15) c.depth = p & 15;
              c.command = 8;
            } else if (e.command === 21) {
              // Primary InitCommandU shares H's EFFECTIVE depth and speed.
              // Store fine depth in existing H units: zero retains its prior
              // scale, including H00/K after U and U00 after coarse H.
              if (p >> 4) c.speed = p >> 4;
              if (p & 15) c.depth = (p & 15) / 4;
              if (e.note !== null) c.phase = 0;
              c.command = 21;
            } else if (e.command === 9) {
              // it2play 4ff2781 InitCommandI: independent whole-byte host
              // memory, also without a slave. Zero nibbles are literal.
              // Lazy fields preserve complete I-absent state and RNG.
              if (p || c.tremorMemory === undefined) c.tremorMemory = p;
              c.command = 9; c.parameter = c.tremorMemory;
            } else if (e.command === 10) {
              // it2play 4ff2781 InitCommandJ: whole-byte per-host memory,
              // including without a live slave. Jx0/J0y are literal nibbles.
              // Lazy fields preserve complete J-absent state and RNG exactly.
              if (p || c.arpeggioMemory === undefined) c.arpeggioMemory = p;
              c.command = 10; c.parameter = c.arpeggioMemory;
            } else if (e.command === 18) {
              // it2play 4ff2781 InitCommandR: independent nibble memories,
              // retained even without a slave. Lazy fields keep R-absent
              // complete state and all existing RNG streams unchanged.
              if (p >> 4 || c.tremoloSpeed === undefined) c.tremoloSpeed = (p >> 4) * 4;
              if (p & 15 || c.tremoloDepth === undefined) c.tremoloDepth = (p & 15) * 2;
              c.command = 18;
            } else if (e.command === 17) {
              // it2play 4ff2781 InitCommandQ: whole byte, NOT nibble
              // memory. An explicit key (including off/fade) initializes
              // the countdown; without a key tick zero runs CommandQ.
              if (p || c.retriggerMemory === undefined) c.retriggerMemory = p;
              c.command = 17; c.parameter = c.retriggerMemory;
              const slot = ownedChannels[e.channel].foreground;
              if (e.note !== null && slot !== null && voices[slot] && !voices[slot].ended)
                c.retriggerCount = c.parameter & 15;
            } else if (e.command === 25) {
              // it2play 4ff2781 InitCommandY: independent zero-nibble
              // memories; speed is NOT R's speed*4. No slave is required
              // for memory writes. Lazy fields preserve Y-absent state.
              if (p >> 4 || c.panbrelloSpeed === undefined) c.panbrelloSpeed = p >> 4;
              if (p & 15 || c.panbrelloDepth === undefined) c.panbrelloDepth = (p & 15) * 2;
              c.command = 25;
            } else if (e.command === 13) {
              // M00 is literal mute; M41..FF are source-defined ignored bytes.
              if (p <= 64) channelVolume(ownedChannels[e.channel], voices, p);
            } else if (e.command === 14) {
              // Independent host-channel N memory, also without a live slave.
              // Lazy storage keeps M/N-absent full state byte-exact.
              if (p || c.channelVolumeMemory === undefined) c.channelVolumeMemory = p;
              c.command = 14; c.parameter = c.channelVolumeMemory;
            } else if (e.command === 15) {
              // Remember even on a note-less row, never on a suppressed one.
              // Lazy storage preserves complete O-absent state and RNG.
              if (p || c.sampleOffsetMemory === undefined) c.sampleOffsetMemory = p;
            } else if (e.command === 16) {
              // it2play 4ff2781 InitCommandP: private host-channel memory,
              // updated even for surround/no voice. Keep it lazy so songs
              // without P retain their complete pre-P state exactly.
              if (p || c.panSlideMemory === undefined) c.panSlideMemory = p;
              c.command = 16; c.parameter = c.panSlideMemory;
            } else if (e.command === 22) {
              if (p <= 128) globalVolume(player, p); // oversized V is ignored
            } else if (e.command === 23) {
              if (p || c.globalVolumeMemory === undefined) c.globalVolumeMemory = p;
              c.command = 23; c.parameter = c.globalVolumeMemory;
              const high = c.parameter >> 4, low = c.parameter & 15;
              if (high && low) {
                if (low === 15) globalVolume(player, player.globalVolume + high);
                else if (high === 15) globalVolume(player, player.globalVolume - low);
              }
            } else if (e.command === 19 && p >= 0xa0 && p <= 0xaf) {
              // it2play 4ff2781 InitCommandS(A): literal nibble, including
              // SA0 clear, independent of O memory. InitNoCommand starts a
              // note normally; ONLY a later O applies the combined offset.
              // Lazy state preserves every SA-absent snapshot and RNG stream.
              c.highSampleOffsetMemory = p & 15;
            } else if (e.command === 19 && p >= 0x30 && p <= 0x32) c.waveform = p - 0x30;
            if (e.command === 19 && p >= 0x40 && p <= 0x42) c.tremoloWaveform = p - 0x40;
            // Unlike S3/S4, primary S5 resets the host phase, even when
            // selecting the same waveform. S53..5F refuse in validation.
            if (e.command === 19 && p >= 0x50 && p <= 0x52) {
              c.panbrelloWaveform = p - 0x50; c.panbrelloPhase = 0;
            }
            const current = ownedChannels[e.channel].foreground;
            const currentVoice = current === null ? null : voices[current];
            if (!(e.command === 19 && p >> 4 === 13) &&
                currentVoice && !currentVoice.ended && e.volume >= 128 && e.volume <= 192 &&
                currentVoice.effects && currentVoice.effects.temporaryPan !== undefined)
              currentVoice.effects.temporaryPan = currentVoice.pan;
            // it2play 4ff2781 InitCommandX/S: IT X is a full byte,
            // rounded to 0..64, NOT S3M's X00..80/XA4 convention. S8
            // expands the nibble before that same rounding. X00/S80
            // are literal left, never memory recall. S90 is a valid no-op;
            // S92..9F remain refused (some players assign extensions).
            // Notes/defaults/PPS/RV/RP and departing NNA copies have already
            // run in the row owner. Apply AFTER its volume-column pan, before
            // envelopes. Only the current foreground and channel default
            // change; no detached voice or generator is touched here.
            if (e.command === 24 || (e.command === 19 && p >= 0x80 && p <= 0x91 && p !== 0x90)) {
              const surround = e.command === 19 && p === 0x91;
              const byte = e.command === 24 ? p : (p & 15) * 17;
              const pan = surround ? 128 : Math.min(255, ((byte + 2) >> 2) * 4);
              const owned = ownedChannels[e.channel];
              owned.pan = pan; owned.surround = surround;
              const v = owned.foreground === null ? null : voices[owned.foreground];
              if (v && !v.ended) {
                v.pan = pan; v.randomPan = 0; v.surround = surround;
                if (v.effects && v.effects.temporaryPan !== undefined) v.effects.temporaryPan = pan;
              }
            }
            // IT processes the volume slot after the primary effect. Both G
            // rates add; zero recalls the memory after the primary update.
            if (e.volume >= 193 && e.volume <= 202)
              tone([0, 1, 4, 8, 16, 32, 64, 96, 128, 255][e.volume - 193]);
          }
          for (let ch = 0; ch < 64; ch++) {
            const c = channels[ch], slot = ownedChannels[ch].foreground;
            const v = slot === null || slot === undefined ? null : voices[slot];
            if (c.toneRateSet) {
              if (v && v.effects && v.effects.retainToneSpeed) c.toneSpeed += c.lastToneSpeed;
              c.lastToneSpeed = c.toneSpeed;
            }
            if (v && v.effects) v.effects.retainToneSpeed = false;
          }
        }
        if (t.tick > 0) for (const c of channels) {
          if (c.command !== 23 || !c.parameter) continue;
          const high = c.parameter >> 4, low = c.parameter & 15;
          if (!low) globalVolume(player, player.globalVolume + high);
          else if (!high) globalVolume(player, player.globalVolume - low);
        }
        // it2play InitCommandN/CommandN: coarse cases precede fine cases,
        // including N0F/NF0 (later ticks only). Low-F wins at NFF: fine UP15.
        // Other two-nonzero bytes are remembered no-ops. No flag changes this
        // arithmetic; unlike D, coarse magnitude15 never runs on tick zero.
        for (let ch = 0; ch < 64; ch++) {
          const c = channels[ch];
          if (c.command !== 14) continue;
          const hi = c.parameter >> 4, lo = c.parameter & 15;
          let delta;
          if (lo === 0 || hi === 0) {
            if (!t.tick) continue;
            delta = lo === 0 ? hi : -lo;
          } else {
            if (t.tick) continue;
            if (lo === 15) delta = hi;
            else if (hi === 15) delta = -lo;
            else continue;
          }
          const owned = ownedChannels[ch];
          channelVolume(owned, voices, clamp(owned.volume + delta, 0, 64));
        }
        // P runs even without a slave (HF_ALWAYS_UPDATE_EFX). With one,
        // PanSet is the current foreground base, not its envelope/RP output
        // or the channel default. InitNoCommand/volume pan ran above this
        // stage. InitCommandP/CommandP have no Old/Compat-G flag branches.
        for (let ch = 0; ch < 64; ch++) {
          const c = channels[ch];
          if (c.command !== 16) continue;
          const owned = ownedChannels[ch], slot = owned.foreground;
          const candidate = slot === null ? null : voices[slot];
          const v = candidate && !candidate.ended ? candidate : null;
          if (v ? v.surround : owned.surround) continue;
          const hi = c.parameter >> 4, lo = c.parameter & 15;
          let delta;
          // Zero-nibble coarse cases precede fine cases: P0F/PF0 do NOT
          // slide on tick0, even at speed1. PFF is fine LEFT, by lo==F
          // precedence. Other two-nonzero bytes are valid remembered no-ops.
          if (lo === 0 || hi === 0) {
            if (t.tick === 0) continue;
            delta = lo === 0 ? -hi : lo;
          } else {
            if (t.tick !== 0) continue;
            if (lo === 15) delta = -hi;
            else if (hi === 15) delta = lo;
            else continue;
          }
          const base = v ? v.pan : owned.pan;
          const pan = Math.min(255, clamp((base === 255 ? 64 : base / 4) + delta, 0, 64) * 4);
          owned.pan = pan;
          // Same positional setter policy as X: override this incarnation's
          // RP, retain envelope position/PPS descriptor and all older tails.
          if (v) {
            v.pan = pan; v.randomPan = 0;
            if (v.effects && v.effects.temporaryPan !== undefined) v.effects.temporaryPan = pan;
          }
        }
        for (const v of voices) {
          if (!v || v.ended) continue;
          integer(v.channel, 0, 63, 'voice channel'); integer(v.volume, 0, 64, 'voice volume');
          const c = channels[v.channel];
          if (!v.effects) v.effects = initial(v);
          const e = v.effects;
          stepSampleVibrato(v);
          e.vibratoPeriod = 0; // detached NNA voices retain base pitch, not row flags.
          if (e.arpeggioSemitones !== undefined) e.arpeggioSemitones = 0;
          // Update restores Vol from VolSet every tick, including detached
          // NNA slaves. Never accumulate modulation in raw/default volume.
          if (e.tremoloVolume !== undefined) e.tremoloVolume = v.volume;
          if (e.temporaryVolume !== undefined) e.temporaryVolume = v.volume;
          if (!v.foreground) continue;
          if (c.command === 17 && !(t.rowStart && commands.some(x => x.applied && x.channel === v.channel && x.note !== null))) {
            // CommandQ decrements before signed <=0, even on tick zero,
            // speed1, and delayed cycles. Only a live foreground steps it.
            c.retriggerCount = (c.retriggerCount || 0) - 1;
            if (c.retriggerCount <= 0) {
              c.retriggerCount = c.parameter & 15;
              // A DSP reset is not a new musical note: no NNA/allocation,
              // envelopes, fade, release, pitch bases or random draws.
              v.retriggerGeneration = (v.retriggerGeneration || 0) + 1;
              const kind = c.parameter >> 4;
              let volume = v.volume;
              if (kind >= 1 && kind <= 5) volume -= 2 ** (kind - 1);
              else if (kind === 6) volume = Math.trunc(volume * 2 / 3);
              else if (kind === 7) volume = Math.floor(volume / 2);
              else if (kind >= 9 && kind <= 13) volume += 2 ** (kind - 9);
              else if (kind === 14) volume = Math.floor(volume * 3 / 2);
              else if (kind === 15) volume *= 2;
              // Primary uint8 Vol then int8-negative test: QF at volume64
              // yields128 ->0. Keep this explicit, rather than silently
              // substituting OpenMPT/libxmp's wider saturating arithmetic.
              v.volume = volume >= 128 ? 0 : clamp(volume, 0, 64);
            }
          }
          if (c.command === 25) {
            // CommandY advances the uint8 host phase BEFORE lookup, on
            // tick0 too, in BOTH Old Effects modes. Normal keys do not
            // reset it. Surround bypasses only the pan write, not time.
            c.panbrelloPhase = ((c.panbrelloPhase || 0) + c.panbrelloSpeed) & 255;
            const phase = c.panbrelloPhase, waveform = c.panbrelloWaveform || 0;
            const wave = waveform === 0 ? sampleSine[phase] :
              waveform === 1 ? (128 - phase) >> 1 : phase < 128 ? 64 : 0;
            if (!v.surround) {
              const delta = Math.floor((wave * c.panbrelloDepth * 4 + 128) / 256);
              const base = v.pan === 255 ? 64 : v.pan / 4;
              e.temporaryPan = Math.min(255, clamp(base + delta, 0, 64) * 4);
            }
            // Primary Pan is distinct from PanSet: neutral rows retain
            // the last audible pan; positional setters replace both.
            // Detached tails keep their captured pan, never this host LFO.
          }
          if (c.command === 9) {
            // Primary CommandI decrements before the signed <=0 test,
            // including tick0 in BOTH flag modes. Initial off/count0
            // therefore enters ON immediately. Zero durations still occupy
            // one tick; old effects adds one to each nibble (up to16).
            // Host phase survives new keys, neutral rows and SE repeats;
            // only a live foreground steps it. Never gate a detached tail.
            if (c.tremorCount === undefined) { c.tremorCount = 0; c.tremorOn = false; }
            if (--c.tremorCount <= 0) {
              c.tremorOn = !c.tremorOn;
              c.tremorCount = (c.tremorOn ? c.parameter >> 4 : c.parameter & 15) + (old ? 1 : 0);
            }
            e.temporaryVolume = c.tremorOn ? v.volume : 0;
          }
          if (c.command === 18) {
            // Primary R carries host phase across every normal new key.
            // Old Effects tick0 reapplies the last wave with current depth;
            // otherwise advance BEFORE lookup, including speed1 tick0.
            if (c.tremoloPhase === undefined) c.tremoloPhase = 0;
            if (c.tremoloLastWave === undefined) c.tremoloLastWave = 0;
            if (t.tick > 0 || !old) {
              c.tremoloPhase = (c.tremoloPhase + c.tremoloSpeed) & 255;
              const phase = c.tremoloPhase, waveform = c.tremoloWaveform || 0;
              c.tremoloLastWave = waveform === 0 ? sampleSine[phase] :
                waveform === 1 ? (128 - phase) >> 1 : phase < 128 ? 64 : 0;
            }
            e.tremoloVolume = clamp(v.volume + Math.floor((c.tremoloLastWave * c.tremoloDepth * 4 + 128) / 256), 0, 64);
          }
          // Unlike InitCommandH, primary InitCommandK does not reset the
          // host oscillator on a key. A new slave inherits that host phase;
          // ordinary H/new-note behavior remains unchanged on every other row.
          if (c.voiceId !== v.id) { c.voiceId = v.id; if (c.command !== 11) c.phase = 0; }
          if (t.rowStart && c.toneActive)
            c.toneDirection = e.period < (e.directionTarget === null ? e.targetPeriod : e.directionTarget) ? 1 : -1;
          e.directionTarget = null;
          const p = c.parameter, hi = p >> 4, lo = p & 15, first = t.tick === 0;
          if (c.command === 4 || c.command === 11) {
            let delta = 0;
            if (lo === 15 && hi) { if (first) delta = hi; }
            else if (hi === 15 && lo) { if (first) delta = -lo; }
            else if (!first || hi === 15 || lo === 15) delta = hi ? hi : -lo;
            // With a simultaneous volume-column slide, primary CommandD
            // disables its ordinary update after crossing an endpoint. Keep
            // this lazy: D-only songs retain their entire historical state.
            const d = c.volumeColumnSlide;
            if (d && first) d.effectStopped = false;
            if (!d || !d.effectStopped || c.command === 11) {
              const value = v.volume + delta;
              if (d && !(lo && hi) && (value < 0 || value > 64)) d.effectStopped = true;
              v.volume = clamp(v.volume + delta, 0, 64);
            }
          } else if (c.command === 5 || c.command === 6) {
            const direction = c.command === 5 ? 1 : -1;
            let amount = 0;
            if (hi === 15) { if (first) amount = lo; }
            else if (hi === 14) { if (first) amount = lo / 4; }
            else if (!first) amount = p;
            e.period += direction * amount;
          } else if (c.command === 10) {
            // InitCommandJ resets phase on EVERY row cycle, including SE
            // repeats. Speed1 has only the base pitch; phase never follows
            // absolute ticks, PCM pulls, voice identity or allocation.
            e.arpeggioSemitones = [0, hi, lo][t.tick % 3];
          }
          // K is exactly one D tick plus one H continuation. Keep the existing
          // H waveform/Old Effects arithmetic and final pitch ordering; neither
          // component changes the base period, G target or sample oscillator.
          if (c.volumeColumnVibrato && c.volumeColumnVibrato.voiceId === v.id) {
            const d = c.volumeColumnVibrato;
            e.vibratoPeriod = d.offset; e.phase = d.phase; e.waveform = d.waveform;
          }
          if (c.command === 8 || c.command === 11 || c.command === 21) {
            const wave = c.waveform === 0 ? sine[c.phase] : c.waveform === 1 ? 255 - c.phase * 8 : c.phase < 32 ? 255 : 0;
            const offset = c.speed ? Math.trunc(wave * c.depth * 4 / (old ? 512 : 1024)) : 0;
            e.vibratoPeriod = offset === 0 ? 0 : old ? offset : -offset;
            e.phase = c.phase; e.waveform = c.waveform;
            if (!first || !old) c.phase = (c.phase + c.speed) & 63;
          }
          if (c.toneActive) {
            if (!Number.isFinite(e.targetPeriod) || Math.abs(e.targetPeriod) > 3e9)
              fail('INVALID', 'portamento target');
            if (!first && e.targetPeriod > 0) {
              e.period = c.toneDirection > 0 ? Math.min(e.period + c.toneSpeed, e.targetPeriod) :
                Math.max(e.period - c.toneSpeed, e.targetPeriod);
              if (e.period === e.targetPeriod) { c.toneDirection = 0; c.toneActive = false; }
            }
          }
          // Linear periods have the pinned player's 0..7680 ceiling. Amiga
          // periods deliberately retain negative underflow (muted), bounded
          // above by tick/step limits rather than wrapping integer arithmetic.
          if (linear) e.period = clamp(e.period, 0, 7680);
          if (e.tremoloVolume !== undefined && c.command !== 18) e.tremoloVolume = v.volume;
          // Reuse the pre-envelope temporary gain transport. I's mute never
          // enters base volume or R's oscillator state, and R/D/K restore
          // their current output immediately when leaving an I row.
          if (e.temporaryVolume !== undefined && c.command !== 9)
            e.temporaryVolume = e.tremoloVolume === undefined ? v.volume : e.tremoloVolume;
          ownedChannels[v.channel].noteVolume = v.volume;
        }
        ticks++;
      } catch (e) { status = 'error'; throw e; }
    }
    reset();
    return Object.freeze({advance, advanceVolumeColumns, finishVoice, initialSampleVibrato, setTarget, inheritPeriod, sampleChangePeriod, sampleOffset,
      validateCommands: validateRow, getState, reset});
  }
  return Object.freeze({createVoiceEffects, validateCommands, ITEffectError, LIMITS});
});
