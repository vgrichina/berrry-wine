/* IT D/E/F/H tick effects. Independently implemented from ITTECH.TXT and
 * libxmp 5c63c2f playback semantics. No transport, allocation, PCM or audio.
 * This stage mutates ONLY its caller's private voice/channel state. Public
 * snapshots are copies. Volume-column effects and random waveforms refuse.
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
  function validateCommands(commands) {
    if (!Array.isArray(commands) || commands.length > 64) fail('INVALID', 'bounded commands required');
    let last = -1;
    for (const e of commands) {
      if (!e) fail('INVALID', 'command required');
      integer(e.channel, last + 1, 63, 'sorted unique channel'); last = e.channel;
      if (typeof e.applied !== 'boolean') fail('INVALID', 'applied');
      if (!e.applied) continue;
      if (e.volume !== null) {
        integer(e.volume, 0, 212, 'volume column');
        if (e.volume > 64 && (e.volume < 128 || e.volume > 192))
          fail('UNSUPPORTED', 'volume-column effect requires separate memory/ordering', e);
      }
      if (e.command === null && e.parameter === null) continue;
      integer(e.command, 0, 26, 'effect'); integer(e.parameter, 0, 255, 'parameter');
      // Transport operations are accepted by their actual opcode, never by
      // an untrusted disposition string. All other effects fail explicitly.
      if ([0, 1, 2, 3, 4, 5, 6, 8, 20].includes(e.command)) continue;
      if (e.command === 19 && ([11, 14].includes(e.parameter >> 4) ||
          (e.parameter >= 0x30 && e.parameter <= 0x32))) continue;
      fail('UNSUPPORTED', 'voice effect outside D/E/F/H and S30..32 subset', e);
    }
  }
  function createVoiceEffects(flags, options = {}) {
    integer(flags, 0, 63, 'header flags');
    if (!options || typeof options !== 'object' || Array.isArray(options)) fail('INVALID', 'options');
    const cap = {};
    for (const k of Object.keys(LIMITS)) cap[k] = options[k] === undefined ? LIMITS[k] : integer(options[k], 0, LIMITS[k], k);
    const linear = !!(flags & 8), old = !!(flags & 16);
    let channels, ticks, status;
    function reset() {
      channels = Array.from({length: 64}, () => ({volumeMemory: 0, pitchMemory: 0,
        speed: 0, depth: 0, phase: 0, waveform: 0, voiceId: null,
        command: null, parameter: 0}));
      ticks = 0; status = 'ready';
    }
    function getState() { return {flags, ticks, status, channels: channels.map(c => ({...c}))}; }
    function initial(v) {
      const note = integer(v.mappedNote, 0, 119, 'mapped note');
      const c5 = integer(v.pitchBase.c5Speed, 1, 0xffffffff, 'C5 speed');
      // The pinned reference's period representation quantizes sample tuning
      // to 1/128 semitone. Retain the raw C5 separately for actual frequency.
      const tuning128 = Math.trunc(1536 * Math.log(c5 / 8363) / Math.LN2);
      const tunedNote = note + Math.trunc(tuning128 / 128), fine = tuning128 % 128;
      const basePeriod = linear ? (240 - tunedNote - fine / 128) * 16 :
        13696 / 2 ** ((tunedNote + fine / 128) / 12);
      return {basePeriod, period: basePeriod, tunedNote, tuning128, vibratoPeriod: 0,
        phase: 0, waveform: 0, pitchBend128: 0, pitchCents: 0, frequencyHz: 0};
    }
    function bend(p, e) {
      if (!e.tunedNote || p < 0.1) return 0;
      return linear ? Math.trunc(800 * ((240 - e.tunedNote) * 16 - p)) :
        round(153600 * Math.log((13696 / 2 ** (e.tunedNote / 12)) / p) / Math.LN2);
    }
    function finishVoice(v) {
      if (!v.effects || v.ended) return;
      const e = v.effects, p = Math.max(0.1, e.period) + e.vibratoPeriod;
      const b = bend(p, e) + Math.trunc(v.pitchEnvelopeCents * 128);
      e.pitchBend128 = b;
      // Public libxmp fields: signed arithmetic shift for cents, truncated
      // Q12 mixer period with a one-period lower clamp and INT_MAX upper cap.
      e.publicPitchbend = Math.floor(b / 128);
      e.mixPeriod = 13696 / 2 ** ((e.tunedNote + b / 12800) / 12);
      e.publicPeriod = clamp(Math.trunc(e.mixPeriod * 4096), 4096, 2147483647);
      e.pitchCents = (b - bend(e.basePeriod, e)) / 128;
      e.frequencyHz = v.pitchBase.c5Speed * 2 ** ((v.mappedNote - 60 + e.pitchCents / 100) / 12);
      e.pitchMuted = e.period < 0.25;
      if (!Number.isFinite(e.frequencyHz) || !Number.isFinite(e.mixPeriod)) fail('LIMIT', 'nonfinite pitch');
    }
    function advance(t, ownedChannels, voices) {
      if (status === 'error') fail('STATE', 'reset required after effect error');
      try {
        if (!t || typeof t.rowStart !== 'boolean') fail('INVALID', 'tick');
        integer(t.tick, 0, 254, 'tick');
        if (t.rowStart && t.tick !== 0) fail('INVALID', 'rowStart outside tick zero');
        validateCommands(t.commands);
        if (!t.rowStart && t.commands.length) fail('INVALID', 'commands outside row start');
        if (!Array.isArray(voices) || voices.length > cap.maxVoices || !Array.isArray(ownedChannels) || ownedChannels.length !== 64)
          fail('INVALID', 'private voice/channel arrays');
        if (ticks >= cap.maxTicks || 64 + voices.length * 16 > cap.maxWork) fail('LIMIT', 'effect tick/work cap');
        if (t.rowStart) {
          for (const c of channels) { c.command = null; c.parameter = 0; }
          for (const e of t.commands) {
            if (!e.applied) continue;
            const c = channels[e.channel], p = e.parameter;
            if (e.command === 4) {
              if (p) c.volumeMemory = p;
              c.command = 4; c.parameter = c.volumeMemory;
            } else if (e.command === 5 || e.command === 6) {
              if (p) c.pitchMemory = p; // E/F share memory, including E/F fine bytes.
              c.command = e.command; c.parameter = c.pitchMemory;
            } else if (e.command === 8) {
              if (p >> 4) c.speed = p >> 4;
              if (p & 15) c.depth = p & 15;
              c.command = 8;
            } else if (e.command === 19 && p >= 0x30 && p <= 0x32) c.waveform = p - 0x30;
          }
        }
        for (const v of voices) {
          if (!v || v.ended) continue;
          integer(v.channel, 0, 63, 'voice channel'); integer(v.volume, 0, 64, 'voice volume');
          const c = channels[v.channel];
          if (!v.effects) v.effects = initial(v);
          const e = v.effects;
          e.vibratoPeriod = 0; // detached NNA voices retain base pitch, not row flags.
          if (!v.foreground) continue;
          if (c.voiceId !== v.id) { c.voiceId = v.id; c.phase = 0; }
          const p = c.parameter, hi = p >> 4, lo = p & 15, first = t.tick === 0;
          if (c.command === 4) {
            let delta = 0;
            if (lo === 15 && hi) { if (first) delta = hi; }
            else if (hi === 15 && lo) { if (first) delta = -lo; }
            else if (!first || hi === 15 || lo === 15) delta = hi ? hi : -lo;
            v.volume = clamp(v.volume + delta, 0, 64);
          } else if (c.command === 5 || c.command === 6) {
            const direction = c.command === 5 ? 1 : -1;
            let amount = 0;
            if (hi === 15) { if (first) amount = lo; }
            else if (hi === 14) { if (first) amount = lo / 4; }
            else if (!first) amount = p;
            e.period += direction * amount;
          } else if (c.command === 8) {
            const wave = c.waveform === 0 ? sine[c.phase] : c.waveform === 1 ? 255 - c.phase * 8 : c.phase < 32 ? 255 : 0;
            const offset = c.speed ? Math.trunc(wave * c.depth * 4 / (old ? 512 : 1024)) : 0;
            e.vibratoPeriod = offset === 0 ? 0 : old ? offset : -offset;
            e.phase = c.phase; e.waveform = c.waveform;
            if (!first || !old) c.phase = (c.phase + c.speed) & 63;
          }
          // Linear periods have the pinned player's 0..7680 ceiling. Amiga
          // periods deliberately retain negative underflow (muted), bounded
          // above by tick/step limits rather than wrapping integer arithmetic.
          if (linear) e.period = clamp(e.period, 0, 7680);
          ownedChannels[v.channel].noteVolume = v.volume;
        }
        ticks++;
      } catch (e) { status = 'error'; throw e; }
    }
    reset();
    return Object.freeze({advance, finishVoice, validateCommands, getState, reset});
  }
  return Object.freeze({createVoiceEffects, validateCommands, ITEffectError, LIMITS});
});
