/* IT 2.14/2.15 incremental voice/envelope STATE, not a player or mixer.
 * Tick ordering: libxmp 5c63c2f player.c/read_event.c (IT mode).
 * Effects survive as pending raw commands. Sample cursors/end-of-PCM,
 * and filters belong to the renderer. Q carries a one-shot DSP reset
 * generation, distinct from musical voice identity.
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./it-voice-effects'));
  else root.ITVoiceState = factory(root.ITVoiceEffects);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (effectAPI) {
  'use strict';
  const LIMITS = Object.freeze({maxVoices: 256, maxTicks: 10000000,
    maxTicksPerAdvance: 4096, maxOutputs: 128, maxCommands: 262144,
    maxNodes: 7425, maxWork: 16777216});
  class ITVoiceError extends Error {
    constructor(code, message, context = null) {
      super(message); this.name = 'ITVoiceError'; this.code = code;
      this.context = context && {...context};
    }
  }
  function fail(code, message, context) { throw new ITVoiceError(code, message, context); }
  function int(n, lo, hi, label, ctx) {
    if (!Number.isSafeInteger(n) || n < lo || n > hi) fail('INVALID', label, ctx);
    return n;
  }
  function bool(b, label) { if (typeof b !== 'boolean') fail('INVALID', label); return b; }
  function array(a, max, label) {
    if (!Array.isArray(a)) fail('INVALID', label);
    if (a.length > max) fail('LIMIT', label + ' cap');
    return a;
  }
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const kinds = ['volume', 'pan', 'pitch'];
  function createVoiceState(header, sampleTable, options = {}) {
    if (!options || typeof options !== 'object' || Array.isArray(options)) fail('INVALID', 'options');
    const cap = {};
    for (const k of Object.keys(LIMITS)) cap[k] = options[k] === undefined ? LIMITS[k] : int(options[k], 0, LIMITS[k], k);
    // Per-player reproducible state, including seed zero. This deliberately
    // matches the pinned libxmp rng.c step (the last operation is a SHIFT,
    // not the XOR used by the usual xorshift32). No wall clock/global RNG.
    const rngSeed = options.rngSeed === undefined ? 1 : int(options.rngSeed, 0, 0xffffffff, 'rngSeed');
    const rngInitialState = options.rngState === undefined ? rngSeed : int(options.rngState, 0, 0xffffffff, 'rngState');
    let rngState, rngDraws;
    // Independent volume-only stream: preserve the established pan and sample
    // vibrato histories, including RV0. it2play 4ff2781 Random's uint16 steps.
    const volumeSwingSeed = options.volumeSwingSeed === undefined ? 0x56781234 :
      int(options.volumeSwingSeed, 0, 0xffffffff, 'volumeSwingSeed');
    let volume1, volume2, volumeDraws;
    function volumeSwing(amount, sampleVolume, instrumentVolume) {
      if (!amount) return null;
      const sum = (volume1 + volume2) & 65535, shift = volume2 & 15;
      const rotated = ((sum << shift) | (sum >>> ((16 - shift) & 15))) & 65535;
      const swapped = ((volume2 >>> 8) | (volume2 << 8)) & 65535;
      const added = (volume2 + swapped) & 65535;
      volume1 = ((rotated ^ volume2) - ((volume2 + added) & 65535) - (added & 1)) & 65535;
      volume2 = (volume2 + added) & 65535; volumeDraws++;
      const random = (volume1 & 255) < 128 ? volume1 & 255 : (volume1 & 255) - 256;
      // AllocateChannelInstrument SmpVol, then ApplyRandomValues: signed
      // shift floors, signed C division truncates. Note volume stays separate.
      const base = Math.floor(sampleVolume * instrumentVolume / 64);
      const step = Math.floor(amount * random / 64) + 1;
      const delta = Math.trunc(step * base / 199);
      return {random, base, step, delta, gain: clamp(base + delta, 0, 128)};
    }
    function randomPan(amount) {
      if (!amount) return 0;
      let n = rngState || 1;
      n ^= n << 13; n ^= n >>> 17;
      rngState = (n << 5) >>> 0; rngDraws++;
      return Math.floor((amount + 1) * rngState / 4294967296) - Math.floor(amount / 2);
    }
    if (!header || !sampleTable) fail('INVALID', 'decoded header and samples required');
    if (![0x214, 0x215].includes(header.compatibleVersion)) fail('UNSUPPORTED', 'IT compatible version');
    if (sampleTable.compatibleVersion !== header.compatibleVersion || sampleTable.flags !== header.flags)
      fail('INVALID', 'sample/header disagreement');
    const flags = int(header.flags, 0, 63, 'flags'), mode = flags & 4 ? 'instrument' : 'sample';
    // Explicit subset mode preserves the raw-state API for callers that still
    // inventory unresolved commands. In effects mode every unsupported command
    // refuses before note allocation; it cannot masquerade as played music.
    const withEffects = options.effects === undefined ? false : bool(options.effects, 'effects');
    if (withEffects && !effectAPI) fail('INVALID', 'load ITVoiceEffects before ITVoiceState');
    const effects = withEffects ? effectAPI.createVoiceEffects(flags, {
      maxVoices: cap.maxVoices, maxTicks: cap.maxTicks, maxWork: cap.maxWork,
      sampleVibratoSeed: options.sampleVibratoSeed}) : null;
    if (header.mode !== mode) fail('INVALID', 'mode/flags disagreement');
    const instrumentCount = int(header.instrumentCount, 0, 99, 'instrument count');
    const sampleCount = int(header.sampleCount, 0, 256, 'sample count');
    let nodes = 0, setupWork = 0;
    function charge(n) {
      if (n > cap.maxWork - setupWork) fail('LIMIT', 'descriptor work cap');
      setupWork += n;
    }
    function envelope(e, kind) {
      if (!e || e.kind !== kind) fail('INVALID', kind + ' envelope');
      const f = int(e.flags, 0, 255, 'envelope flags');
      if (f & ~(kind === 'pitch' ? 143 : 15)) fail('UNSUPPORTED', 'envelope flags');
      if (e.enabled !== !!(f & 1) || e.carry !== !!(f & 8) || e.filter !== !!(f & 128))
        fail('INVALID', 'envelope flags disagree');
      const ns = array(e.nodes, 25, 'envelope nodes');
      if (ns.length !== e.nodeCount || (e.enabled && !ns.length)) fail('INVALID', 'envelope node count');
      nodes += ns.length; if (nodes > cap.maxNodes) fail('LIMIT', 'envelope node cap');
      charge(ns.length + 1);
      let last = -1;
      const copy = ns.map(n => {
        if (!n) fail('INVALID', 'envelope node');
        const tick = int(n.tick, 0, 9999, 'node tick');
        if (tick < last) fail('INVALID', 'decreasing node tick'); last = tick;
        return {tick, value: int(n.value, kind === 'volume' ? 0 : -32, kind === 'volume' ? 64 : 32, 'node value')};
      });
      function span(l, bit) {
        if (!l || l.enabled !== !!(f & bit)) fail('INVALID', 'envelope loop flags');
        int(l.start, 0, 255, 'loop start'); int(l.end, 0, 255, 'loop end');
        if (l.enabled && (l.start > l.end || l.end >= copy.length)) fail('INVALID', 'envelope loop indices');
        return {enabled: l.enabled, start: l.start, end: l.end};
      }
      return {flags: f, enabled: e.enabled, carry: e.carry, filter: e.filter, nodes: copy,
        loop: span(e.loop, 2), sustainLoop: span(e.sustainLoop, 4)};
    }
    const channels = array(header.channels, 64, 'channels').map((c, i) => {
      if (!c || c.index !== i) fail('INVALID', 'channel index');
      charge(1);
      const pan = int(c.pan, 0, 100, 'channel pan');
      if (pan > 64 && pan !== 100) fail('INVALID', 'channel pan');
      if (c.surround !== (pan === 100)) fail('INVALID', 'channel surround');
      return {muted: bool(c.muted, 'channel mute'), surround: c.surround,
        pan: pan === 100 ? 128 : Math.min(255, pan * 4), volume: int(c.volume, 0, 64, 'channel volume')};
    });
    if (channels.length !== 64) fail('INVALID', '64 channels required');
    const samples = array(sampleTable.samples, 256, 'samples').map((s, i) => {
      if (!s || s.index !== i + 1) fail('INVALID', 'sample index'); charge(1);
      return {index: s.index, present: bool(s.present, 'sample presence'), length: int(s.length, 0, 0xffffffff, 'sample length'),
        // Private trigger bound: primary GetLoopInformation selects sustain
        // before normal loop before length. New notes are never released.
        offsetEnd: s.sustainLoop && s.sustainLoop.enabled ? s.sustainLoop.end :
          s.loop && s.loop.enabled ? s.loop.end : s.length,
        c5Speed: int(s.c5Speed, 0, 0xffffffff, 'sample C5 speed'),
        defaultVolume: int(s.defaultVolume, 0, 64, 'sample volume'), globalVolume: int(s.globalVolume, 0, 64, 'sample global volume'),
        defaultPan: int(s.defaultPan, 0, 255, 'sample pan'),
        vibrato: Object.fromEntries(['speed', 'depth', 'rate', 'waveform'].map(k =>
          [k, int(s.vibrato ? s.vibrato[k] : 0, 0, 255, 'sample vibrato ' + k)]))};
    });
    if (samples.length !== sampleCount) fail('INVALID', 'sample count mismatch');
    for (const s of samples) if ((s.defaultPan & 127) > 64) fail('INVALID', 'sample pan value');
    const instruments = array(header.instruments, 99, 'instruments').map((i, index) => {
      if (!i || i.index !== index + 1) fail('INVALID', 'instrument index'); charge(1);
      if (!bool(i.present, 'instrument presence')) return null;
      const maps = array(i.noteMap, 120, 'note map'); if (maps.length !== 120) fail('INVALID', '120 note map entries required');
      charge(120);
      const noteMap = maps.map((m, key) => {
        if (!m || m.key !== key) fail('INVALID', 'note map key');
        return {note: int(m.note, 0, 119, 'mapped note'), sample: int(m.sample, 0, Math.min(99, sampleCount), 'mapped sample')};
      });
      const env = {}; for (const k of kinds) env[k] = envelope(i.envelopes && i.envelopes[k], k);
      if (!i.defaultPan || !i.initialFilterCutoff || !i.initialFilterResonance || !i.midi) fail('INVALID', 'instrument defaults');
      return {index: i.index, nna: int(i.nna, 0, 3, 'NNA'), dct: int(i.dct, 0, 3, 'DCT'), dca: int(i.dca, 0, 2, 'DCA'),
        fadeout: int(i.fadeout, 0, 128, 'fadeout'), randomVolume: int(i.randomVolume, 0, 100, 'random volume'),
        randomPan: int(i.randomPan, 0, 64, 'random pan'), pitchPanSeparation: int(i.pitchPanSeparation, -32, 32, 'pitch pan separation'),
        pitchPanCenter: int(i.pitchPanCenter, 0, 119, 'pitch pan center'), globalVolume: int(i.globalVolume, 0, 128, 'instrument global volume'),
        defaultPan: {enabled: bool(i.defaultPan.enabled, 'instrument pan enabled'), value: int(i.defaultPan.value, 0, 64, 'instrument pan')},
        filterCutoff: bool(i.initialFilterCutoff.enabled, 'filter cutoff'), filterResonance: bool(i.initialFilterResonance.enabled, 'filter resonance'),
        midi: int(i.midi.channel, 0, 255, 'MIDI channel'), noteMap, envelopes: env};
    });
    if (instruments.length !== instrumentCount) fail('INVALID', 'instrument count mismatch');
    const duplicateWork = instruments.some(i => i && i.dct) ? cap.maxVoices : 0;
    const globalVolume = int(header.globalVolume, 0, 128, 'global volume');
    let s, player, delayedNotes, delayedRow, noteCuts, epoch = 0;
    function reset() {
      if (effects) effects.reset();
      delayedNotes = new Map();
      noteCuts = new Map();
      delayedRow = null;
      player = {globalVolume};
      rngState = rngInitialState; rngDraws = 0;
      volume1 = volumeSwingSeed & 65535; volume2 = volumeSwingSeed >>> 16; volumeDraws = 0;
      s = {status: 'ready', totalTicks: 0, serial: 0, work: 0,
        channels: channels.map((c, index) => ({...c, index, instrument: 0, foreground: null, noteVolume: 64, hasTriggered: false, cut: false})),
        voices: Array(cap.maxVoices).fill(null)};
      epoch++;
      return getState();
    }
    function voiceCopy(v) {
      return v && {...v, ...(v.effects ? {effects: {...v.effects}} : {}),
        ...(v.volumeSwing ? {volumeSwing: {...v.volumeSwing}} : {}),
        ...(v.sampleVibrato ? {sampleVibrato: {...v.sampleVibrato}} : {}),
        pitchBase: {...v.pitchBase}, envelopes: Object.fromEntries(kinds.map(k => [k, {...v.envelopes[k]}]))};
    }
    function getState() {
      return {epoch, mode, flags, oldEffects: !!(flags & 16), compatibleG: !!(flags & 32), linearSlides: !!(flags & 8),
        status: s.status, totalTicks: s.totalTicks, work: s.work, setupWork,
        rng: {algorithm: 'libxmp-5c63-shift32', seed: rngSeed, initialState: rngInitialState, state: rngState, draws: rngDraws},
        volumeSwingRng: {algorithm: 'it2play-4ff2781-random16-volume-only', seed: volumeSwingSeed,
          word1: volume1, word2: volume2, draws: volumeDraws},
        ...(effects ? {effects: effects.getState()} : {}),
        ...(player.globalVolumeActive ? {globalVolume: player.globalVolume} : {}),
        ...(delayedNotes.size ? {delayedNotes: [...delayedNotes.values()].map(d =>
          ({tick: d.tick, fired: d.fired, cell: {...d.cell}}))} : {}),
        ...(noteCuts.size ? {noteCuts: [...noteCuts].map(([channel, d]) => ({channel, ...d}))} : {}),
        channels: s.channels.map(c => ({...c})), voices: s.voices.map(voiceCopy)};
    }
    function end(v, reason) { v.ended = true; v.endReason = reason; }
    // The renderer owns the sample incarnation and supplies its epoch. A
    // reset advances the epoch; renderers also replace the whole closure.
    // Check BOTH serial and sample before touching the slot.
    function retireSampleEnd(event) {
      if (!event || !Number.isSafeInteger(event.slot) || event.slot < 0 || event.slot >= s.voices.length)
        fail('INVALID', 'sample end slot');
      const v = s.voices[event.slot];
      if (event.epoch !== epoch || !v || v.ended || v.id !== event.id || v.sample !== event.sample) return false;
      if (!Number.isSafeInteger(event.frame) || event.frame < 0 ||
          !Number.isFinite(event.cursor) || event.cursor < 0) fail('INVALID', 'sample end position');
      v.samplePosition = event.cursor; v.sampleEndKnown = true;
      v.sampleEndFrame = event.frame; end(v, 'sample-end');
      // Retain instrument/note-volume memory, but leave no foreground target
      // for G/H/D to modify after physical PCM exhaustion.
      if (s.channels[v.channel].foreground === v.slot) s.channels[v.channel].foreground = null;
      v.foreground = false;
      return true;
    }
    function off(v, keyOff) {
      const e = v.instrument ? instruments[v.instrument - 1].envelopes.volume : null;
      v.keyReleased = true; v.keyOff = keyOff;
      // read_event.c sustain_check postpones envelope release one tick only
      // at sustain START without a normal volume loop (sample release too).
      v.releasePending = !!(keyOff && e && e.enabled && e.sustainLoop.enabled && !e.loop.enabled &&
        v.envelopes.volume.position === e.nodes[e.sustainLoop.start].tick);
      v.envelopeReleased = !v.releasePending;
      // NNA OFF is a virtual envelope action in the pinned player, not a
      // NOTE_SAMPLE_RELEASE event. Keep that distinction for a future cursor.
      if (keyOff) v.sampleReleased = !v.releasePending;
    }
    function command(e, ctx, validateOnly = false) {
      const c = s.channels[e.channel], prev = c.foreground === null ? null : s.voices[c.foreground];
      if (!e.applied) return 'suppressed';
      // These effects change note allocation/envelope lifetime. Applying a
      // note first would manufacture an incorrect state; reject the whole tick.
      const tone = !!effects && (e.command === 7 || e.command === 12 || (e.volume >= 193 && e.volume <= 202));
      const delayed = e.command === 19 && e.parameter >> 4 === 13;
      const pastNote = e.command === 19 && e.parameter >= 0x70 && e.parameter <= 0x72;
      const nnaSelection = e.command === 19 && e.parameter >= 0x73 && e.parameter <= 0x76;
      const cutting = e.command === 19 && e.parameter >> 4 === 12;
      if ((!effects && [7, 12, 17].includes(e.command)) ||
          (!effects && e.volume >= 65 && e.volume <= 124) ||
          (!effects && e.volume !== null && e.volume >= 193) ||
          (e.command === 19 && ((e.parameter >> 4 === 7 && (!effects || (!pastNote && !nnaSelection))) || (!effects && (delayed || cutting)))))
        fail('UNSUPPORTED', 'lifecycle effect requires effect stage', ctx);
      const explicit = e.instrument !== null && e.instrument !== 0;
      if (e.command === 12 && e.volume >= 65 && e.volume <= 104 && (!prev || prev.ended))
        fail('UNSUPPORTED', 'L volume-column slide without a live foreground requires init proof', ctx);
      // DCT is supported only at ordinary NNA-continue sample incarnations.
      // G changes channel instruments without setpatch, so its duplicate
      // identity/action history remains outside this deliberately bounded stage.
      if (tone && prev && prev.dct)
        fail('UNSUPPORTED', 'DCT with tone portamento requires later stage', ctx);
      if (tone && prev && prev.pitchPanSeparation)
        fail('UNSUPPORTED', 'pitch-pan with tone portamento requires later stage', ctx);
      if (tone && mode === 'instrument' && ((prev && prev.randomVolume) ||
          (instruments[c.instrument - 1] && instruments[c.instrument - 1].randomVolume)))
        fail('UNSUPPORTED', 'volume swing with tone portamento requires later stage', ctx);
      if (tone && explicit && mode === 'instrument') {
        const proposed = instruments[e.instrument - 1];
        if (!proposed || proposed.dct || proposed.randomVolume || proposed.pitchPanSeparation ||
            proposed.filterCutoff || proposed.filterResonance || proposed.midi || proposed.envelopes.pitch.filter)
          fail('UNSUPPORTED', 'G instrument requires absent/DCT/random/pitch-pan/filter/MIDI stage', ctx);
      }
      let note = e.note;
      // An instrument-only G can select the previous key in a new instrument.
      // Special-note+instrument lifecycle combinations remain explicit errors.
      if (tone && explicit && note === null && prev && !prev.ended &&
          !(flags & 32) && e.instrument !== c.instrument) note = prev.note;
      const pitched = note !== null && note < 120;
      if (explicit && !pitched && !(tone && e.note === null))
        fail('UNSUPPORTED', 'instrument-only/special-note instrument combination', ctx);
      // Validate the proposed descriptor before changing channel memory or
      // detaching any voice. Invalid descriptor enums were checked at setup.
      const proposedInstrument = mode === 'instrument' ? instruments[(explicit ? e.instrument : c.instrument) - 1] : null;
      if ((pastNote || nnaSelection) && ((proposedInstrument && proposedInstrument.dct) ||
          s.voices.some(v => v && !v.ended && v.channel === e.channel && v.dct)))
        fail('UNSUPPORTED', 'S70..76 with DCT requires separate duplicate lifecycle ordering', ctx);
      if (delayed && ((prev && prev.dct) || (proposedInstrument && proposedInstrument.dct)))
        fail('UNSUPPORTED', 'SD with DCT requires separate duplicate lifecycle ordering', ctx);
      if (cutting && ((prev && prev.dct) || (proposedInstrument && proposedInstrument.dct)))
        fail('UNSUPPORTED', 'SC with DCT requires separate duplicate lifecycle ordering', ctx);
      if (effects && e.command === 17 && ((prev && prev.dct) || (proposedInstrument && proposedInstrument.dct)))
        fail('UNSUPPORTED', 'Q with DCT requires separate duplicate lifecycle ordering', ctx);
      if (tone && proposedInstrument && proposedInstrument.pitchPanSeparation)
        fail('UNSUPPORTED', 'pitch-pan with tone portamento requires later stage', ctx);
      if (tone && proposedInstrument && proposedInstrument.randomVolume)
        fail('UNSUPPORTED', 'volume swing with tone portamento requires later stage', ctx);
      if (proposedInstrument && proposedInstrument.dct && (tone || proposedInstrument.nna !== 1 ||
          proposedInstrument.randomVolume || proposedInstrument.pitchPanSeparation || proposedInstrument.filterCutoff ||
          proposedInstrument.filterResonance || proposedInstrument.midi || proposedInstrument.envelopes.pitch.filter))
        fail('UNSUPPORTED', 'DCT requires ordinary NNA continue trigger', ctx);
      // NOTE_END disables G targeting while its silent cursor can still run.
      // Share this decision between preflight and the applying pass.
      const activeTone = tone && prev && !prev.ended && !prev.noteEnded && (!prev.effects || prev.effects.period > 0);
      if (validateOnly) {
        // Check the whole canonical row before any channel allocates, changes
        // memory or draws RNG. Each row has at most one cell per host channel.
        if (pitched) {
          const instrument = explicit ? e.instrument : c.instrument;
          if (!instrument) fail('UNSUPPORTED', 'note without prior instrument/sample', ctx);
          const selected = activeTone && (flags & 32) ? (mode === 'instrument' ? prev.instrument : prev.sample) : instrument;
          const i = mode === 'instrument' ? instruments[selected - 1] : null;
          if (mode === 'instrument' && !i) fail('UNSUPPORTED', 'absent instrument', ctx);
          if (i && (i.filterCutoff || i.filterResonance || i.midi || i.envelopes.pitch.filter))
            fail('UNSUPPORTED', 'random/filter/MIDI requires later stage', ctx);
          const map = i ? i.noteMap[note] : {note, sample: selected};
          if ((pastNote || nnaSelection) && !map.sample)
            fail('UNSUPPORTED', 'S70..76 with unmapped note requires separate initializer ordering', ctx);
          const sample = samples[map.sample - 1];
          if (map.sample && (!sample || !sample.present || !sample.length || !sample.c5Speed))
            fail('UNSUPPORTED', 'empty/absent/zero-C5 sample', ctx);
          if (map.sample && effects && !(activeTone && (!explicit || map.sample === prev.sample || (flags & 32))))
            effects.initialSampleVibrato(sample, {...ctx, sample: sample.index});
        }
        return;
      }
      if (explicit) c.instrument = e.instrument;
      if (tone && explicit && !pitched && prev && !prev.ended) {
        const i = prev.instrument ? instruments[prev.instrument - 1] : null;
        // NOTE_SET distinguishes the first instrument-only command after a
        // key from later commands; only the former restarts a released fade.
        prev.volume = samples[prev.sample - 1].defaultVolume; c.noteVolume = prev.volume;
        if (((flags & 32) && !prev.noteEnded) ||
            ((prev.envelopeReleased || prev.fading) && (!activeTone || prev.noteSet || (flags & 32)))) for (const k of kinds)
          if (!i || !i.envelopes[k].carry) prev.envelopes[k].position = -1;
        if ((prev.envelopeReleased || prev.fading) && (!activeTone || prev.noteSet || (flags & 32))) {
          prev.fade = 65536;
          if (prev.effects) prev.effects.retainToneSpeed = true;
        }
        if (prev.envelopeEnded && (!i || !i.envelopes.volume.enabled ||
            !i.envelopes.volume.carry || !prev.fadeStep || prev.fade <= prev.fadeStep))
          prev.envelopes.volume.position = -1;
        prev.noteSet = false;
      }
      if (e.note !== null && e.note >= 120) {
        if (e.note === 254) c.cut = true;
        if (prev && !prev.ended) {
          prev.noteSet = true;
          if (e.note === 254) end(prev, 'note-cut');
          else if (e.note === 255) off(prev, true);
          else prev.fading = true;
        }
      } else if (pitched) {
        if (!c.instrument) fail('UNSUPPORTED', 'note without prior instrument/sample', ctx);
        const selected = activeTone && (flags & 32) ? (mode === 'instrument' ? prev.instrument : prev.sample) : c.instrument;
        const i = mode === 'instrument' ? instruments[selected - 1] : null;
        if (mode === 'instrument' && !i) fail('UNSUPPORTED', 'absent instrument', ctx);
        if (i && (i.filterCutoff || i.filterResonance || i.midi || i.envelopes.pitch.filter))
          fail('UNSUPPORTED', 'random/filter/MIDI requires later stage', ctx);
        const map = i ? i.noteMap[note] : {note, sample: selected};
        if (!map.sample) return 'unmapped-note'; // IT ignores unmapped note; old voice survives.
        const sample = samples[map.sample - 1];
        if (!sample || !sample.present || !sample.length || !sample.c5Speed)
          fail('UNSUPPORTED', 'empty/absent/zero-C5 sample', ctx);
        const sampleOffset = effects && e.command === 15 ?
          effects.sampleOffset(e.channel, e.parameter, int(sample.offsetEnd, 1, sample.length, 'offset endpoint', ctx)) : null;
        if (activeTone && (!explicit || map.sample === prev.sample || (flags & 32))) {
          if (e.note !== null) prev.noteSet = true;
          // A target note is not a new sample. Compatible G also ignores the
          // proposed sample/instrument while remembering it for a later note.
          effects.setTarget(prev, map.note);
          if (explicit) { prev.volume = samples[prev.sample - 1].defaultVolume; c.noteVolume = prev.volume; }
          const changedInstrument = i && prev.instrument !== i.index;
          if (changedInstrument) {
            // The virtual voice still owns its original NNA until setpatch;
            // changing channel instrument on the same sample does not setpatch.
            prev.instrument = i.index; prev.fadeStep = 64 * i.fadeout;
            prev.instrumentGlobalVolume = i.globalVolume;
            for (const k of kinds) { prev.envelopes[k].position = -1; prev.envelopes[k].flags = i.envelopes[k].flags; }
          } else if (explicit && (flags & 32)) {
            for (const k of kinds) if (!i || !i.envelopes[k].carry) prev.envelopes[k].position = -1;
          }
          if (explicit && ((flags & 32) || changedInstrument)) {
            prev.fade = 65536; prev.fading = false;
            prev.envelopeReleased = false; prev.releasePending = false; prev.keyReleased = false;
            // Sample sustain release survives G even when its envelope resets.
          }
          if (prev.envelopeEnded && explicit && (!i || !i.envelopes.volume.carry ||
              !prev.fadeStep || prev.fade <= prev.fadeStep)) prev.envelopes.volume.position = -1;
          if (e.volume !== null && e.volume <= 64) { prev.volume = e.volume; c.noteVolume = prev.volume; }
          if (e.volume >= 128 && e.volume <= 192) { prev.pan = Math.min(255, (e.volume - 128) * 4); c.pan = prev.pan; prev.randomPan = 0; prev.surround = c.surround = false; }
          return 'portamento-target';
        }
        const inheritedPeriod = activeTone && prev.effects ?
          (explicit && i && i.index === prev.instrument && i.nna === 1 ?
            effects.sampleChangePeriod(prev, note, sample.c5Speed) : prev.effects.period) : null;
        // IT obtains the new sample default before duplicating an NNA voice
        // on an incompatible instrument/sample change with G.
        if (activeTone && explicit && i && prev.instrument !== i.index) {
          prev.volume = sample.defaultVolume;
          prev.fading = false; prev.envelopeReleased = false; prev.releasePending = false; prev.keyReleased = false;
        }
        // read_event.c check_fadeout: an ended carry envelope with remaining
        // fade keeps its volume position AND fade; otherwise reset volume only.
        const endedCarry = prev && explicit && i && prev.instrument === i.index &&
          prev.envelopeEnded && i.envelopes.volume.carry && prev.fadeStep && prev.fade > prev.fadeStep;
        const resetEndedVolume = prev && explicit && i && prev.instrument === i.index &&
          prev.envelopeEnded && !endedCarry;
        const carry = i && prev && !prev.ended && prev.instrument === i.index;
        if (prev && !prev.ended) {
          if (mode === 'sample' || prev.nna === 0 || (activeTone && prev.instrument === (i ? i.index : 0))) end(prev, 'new-note-cut');
          else {
            // A real key clears NOTE_END before the virtual channel copy.
            prev.foreground = false; prev.noteEnded = false;
            if (prev.nna === 2) off(prev, false);
            if (prev.nna === 3) prev.fading = true;
          }
        }
        if (prev) prev.foreground = false;
        // ITTECH DCT enums; it2play 4ff2781 DuplicateCheck/AllocateChannel:
        // ordinary samples search disowned voices on THIS host channel AND
        // THIS instrument. Raw key (not map.note), but resolved sample index.
        // Our supported NNA-continue subset detaches above before this scan.
        // Release/fade use the existing pinned-libxmp virtual-envelope policy,
        // like NNA OFF: no NOTE_SAMPLE_RELEASE and no key-off sustain delay.
        if (i && i.dct) for (const duplicate of s.voices) {
          if (!duplicate || duplicate.ended || duplicate.foreground ||
              duplicate.channel !== e.channel || duplicate.instrument !== i.index) continue;
          const matches = i.dct === 3 || (i.dct === 1 ? duplicate.note === note : duplicate.sample === map.sample);
          if (!matches) continue;
          if (i.dca === 0) end(duplicate, 'duplicate-cut');
          else if (i.dca === 1) off(duplicate, false);
          else duplicate.fading = true;
        }
        const slot = s.voices.findIndex(v => v === null || v.ended);
        if (slot < 0) fail('LIMIT', 'voice slots exhausted; no implicit stealing', ctx);
        const replaced = s.voices[slot];
        if (replaced && s.channels[replaced.channel].foreground === slot) s.channels[replaced.channel].foreground = null;
        const envelopes = {};
        // Pinned player reset_channels zero-initializes counters. On the first
        // carry note reset_envelopes sees ins=-1 and returns; carry retains 0.
        // A preceding cut forces a full reset even without a previous voice.
        for (const k of kinds) envelopes[k] = {position: i && i.envelopes[k].carry && !c.cut ?
          (carry ? prev.envelopes[k].position : !c.hasTriggered ? 0 : -1) : -1,
          value: k === 'volume' ? 64 : 0, ended: false, flags: i ? i.envelopes[k].flags : 0};
        if (resetEndedVolume) envelopes.volume.position = -1;
        let pan = c.pan;
        if (i && i.defaultPan.enabled) { pan = Math.min(255, i.defaultPan.value * 4); c.surround = false; }
        if (sample.defaultPan & 128) { pan = Math.min(255, (sample.defaultPan & 127) * 4); c.surround = false; }
        c.pan = pan;
        // ITTECH PPS/PPC; it2play 4ff2781 InitPlayInstrument uses RawNote,
        // signed arithmetic shift by 3 in the 0..64 domain, THEN clamps.
        // The channel remembers the default, not this incarnation's offset.
        // Restore the right endpoint (64) before arithmetic: 255 represents
        // 64 in our existing pan adapter. Zero PPS bypasses this conversion.
        if (i && i.pitchPanSeparation && !c.surround) {
          const basePan64 = pan === 255 ? 64 : pan / 4;
          pan = Math.min(255, clamp(basePan64 + Math.floor((note - i.pitchPanCenter) * i.pitchPanSeparation / 8), 0, 64) * 4);
        }
        const v = {slot, id: ++s.serial, channel: e.channel, foreground: true, instrument: i ? i.index : 0,
          sample: sample.index, note, mappedNote: map.note, mappedNoteOffset: map.note - note,
          pitchBase: {note: map.note, semitonesFromC5: map.note - 60, c5Speed: sample.c5Speed},
          volume: explicit || c.cut ? sample.defaultVolume : c.noteVolume,
          sampleGlobalVolume: sample.globalVolume, instrumentGlobalVolume: i ? i.globalVolume : 128,
          randomVolume: i ? i.randomVolume : 0,
          volumeSwing: volumeSwing(i ? i.randomVolume : 0, sample.globalVolume, i ? i.globalVolume : 128),
          pan, pitchPanSeparation: i ? i.pitchPanSeparation : 0,
          randomPan: randomPan(i ? i.randomPan : 0), surround: c.surround, muted: c.muted, channelVolume: c.volume,
          nna: i ? i.nna : 0, dct: i ? i.dct : 0, dca: i ? i.dca : 0,
          fadeStep: i ? i.fadeout * 64 : 0, fade: endedCarry ? prev.fade : 65536, fading: !!(endedCarry && prev.fading),
          keyReleased: false, sampleReleased: false, envelopeReleased: false, releasePending: false, keyOff: false,
          envelopeEnded: false, noteEnded: false, noteSet: true, ended: false, endReason: null, envelopes, age: 0,
          samplePosition: null, sampleEndKnown: false, volumeQ16: 0, pan256: pan};
        // Immutable start metadata, not the live DSP position. Never copy to
        // the departing NNA voice, reset on an update, or apply per tick.
        if (sampleOffset !== null) v.sampleOffset = sampleOffset;
        // A real sample incarnation owns its oscillator. G targets return
        // above without resetting it; detached/released NNA voices keep theirs.
        if (effects) v.sampleVibrato = effects.initialSampleVibrato(sample, {...ctx, sample: sample.index});
        // Pinned read_event.c sets the new channel RPV after setpatch, then
        // copy_channel clones that channel into the departing NNA voice.
        // Only this foreground inherits the new swing (including zero).
        // Older backgrounds, base pan and envelope state remain untouched;
        // foreground defaults/explicit pan must not be included in this copy.
        if (prev && !prev.ended) prev.randomPan = v.randomPan;
        s.voices[slot] = v; c.foreground = slot; c.noteVolume = v.volume; c.hasTriggered = true; c.cut = false;
        // Instrument-only target replacement computes direction against the
        // old target before set_period installs the synthetic key's target.
        if (inheritedPeriod !== null) effects.inheritPeriod(v, inheritedPeriod,
          e.note === null ? prev.effects.targetPeriod : null);
      }
      const v = c.foreground === null ? null : s.voices[c.foreground];
      if (v && !v.ended && e.volume !== null) {
        if (e.volume <= 64) { v.volume = e.volume; c.noteVolume = v.volume; }
        // Pinned effects.c FX_SETPAN: explicit pan overrides the swing,
        // including a pan in the triggering row, without consuming a draw.
        else if (e.volume >= 128 && e.volume <= 192) { v.pan = Math.min(255, (e.volume - 128) * 4); c.pan = v.pan; v.randomPan = 0; v.surround = c.surround = false; }
      }
      // it2play 4ff2781 InitCommandS calls InitNoCommand BEFORE its past
      // slave scan: a just-displaced NNA voice belongs to this action, but
      // the new foreground does not. Dead slots have no musical incarnation.
      if (pastNote) for (const past of s.voices) {
        if (!past || past.ended || past.foreground || past.channel !== e.channel) continue;
        if (e.parameter === 0x70) end(past, 'past-note-cut');
        // S71 only sets NOTE_OFF, without GetLoopInformation or the explicit
        // keyoff sustain-start delay. Reuse virtual envelope release (NNA/DCA).
        else if (e.parameter === 0x71) off(past, false);
        else past.fading = true;
      }
      // it2play InitCommandS S73..76 runs InitNoCommand first, then writes
      // only the live foreground slave. This incarnation owns the override;
      // the next allocation starts from the instrument default again.
      if (nnaSelection && v && !v.ended) v.nna = e.parameter - 0x73;
      return 'state-applied';
    }
    function updateEnvelope(e, state, v, kind) {
      let x = Math.min(65535, state.position + 1);
      const ns = e && e.nodes;
      if (e && e.enabled) {
        const sus = e.sustainLoop, loop = e.loop;
        if (sus.enabled && v.keyOff && x === ns[sus.end].tick + 1) x = ns[sus.start].tick;
        else if (sus.enabled && !v.envelopeReleased) {
          if (x === ns[sus.end].tick + 1) x = ns[sus.start].tick;
        } else if (loop.enabled && x > ns[loop.end].tick) x = ns[loop.start].tick;
        // Pitch nodes are scaled BEFORE C integer interpolation in libxmp.
        const scale = kind === 'pitch' ? 50 : 1;
        let at = ns.length - 1;
        if (x < ns[at].tick && at) {
          do { at--; } while (at > 0 && ns[at].tick > x);
          const a = ns[at], b = ns[at + 1];
          state.value = x < a.tick ? a.value * scale : a.value * scale +
            (b.tick === a.tick ? (b.value - a.value) * scale : Math.trunc((b.value - a.value) * scale * (x - a.tick) / (b.tick - a.tick)));
        } else state.value = ns[at].value * scale;
        state.ended = !loop.enabled && x >= ns[ns.length - 1].tick;
      }
      state.position = x;
    }
    function tickVoice(v) {
      if (v.ended) return;
      const i = v.instrument ? instruments[v.instrument - 1] : null;
      for (const k of kinds) updateEnvelope(i && i.envelopes[k], v.envelopes[k], v, k);
      const e = i && i.envelopes.volume, ve = v.envelopes.volume;
      v.envelopeEnded = ve.ended;
      // Foregrounds retain their cursor/envelopes after logical end until a
      // key/cut/physical end/Stop. Backgrounds below are reclaimed normally.
      if (e && e.enabled) {
        if (ve.ended && ve.value === 0) v.noteEnded = true;
        if (ve.position > e.nodes[e.nodes.length - 1].tick) {
          if (ve.value === 0) v.noteEnded = true;
          else v.fading = true;
        }
      }
      if (v.fading || (v.envelopeReleased && (!e || !e.enabled || e.loop.enabled))) {
        v.fade = Math.max(0, v.fade - v.fadeStep);
        if (!v.fade) v.noteEnded = true;
      }
      // I/R temporary slave Vol precedes envelope/fade and all existing
      // independent gains; raw note volume remains the D/K/default base.
      const audibleVolume = v.effects && v.effects.temporaryVolume !== undefined ? v.effects.temporaryVolume :
        v.effects && v.effects.tremoloVolume !== undefined ? v.effects.tremoloVolume : v.volume;
      v.volumeQ16 = Math.trunc(audibleVolume * ve.value * v.fade / 64);
      // IT's integer volume stages, before the mixer pan/gain. virtual.c
      // setvol frees silent NNA backgrounds, while silent foregrounds remain
      // available to later channel commands. Preserve that distinction.
      const faded = Math.floor(v.volume * v.fade / 64);
      // A live song gain is temporary attenuation, not a reason to destroy
      // an NNA tail at V00. Preserve the old initial-header silence policy
      // exactly for modules without a V/W write; other silent stages still
      // retire backgrounds normally. PCM uses the current player gain once.
      const channelGain = Math.floor(ve.value * (player.globalVolumeActive ? 128 : globalVolume) * v.channelVolume / 128);
      const mixed = v.volumeSwing ? Math.floor(Math.floor(channelGain * faded / 262144) * v.volumeSwing.gain / 128) :
        Math.floor(Math.floor(channelGain * faded / 262144) *
          Math.floor(v.instrumentGlobalVolume / 2) * v.sampleGlobalVolume / 4096);
      if (!v.foreground && (v.noteEnded || mixed === 0)) end(v, 'silent-background');
      // Swing is a separate channel offset AFTER the envelope, copied to a
      // departing NNA background at its transition (see command above).
      // It never feeds channel/default pan memory or gets re-drawn by a G
      // target, snapshot, release, or background tick. Pitch-pan has already
      // adjusted the incarnation's base before this envelope/swing stage.
      // Y's slave Pan is temporary relative to base PanSet. Shape that
      // audible pan once, before the existing post-envelope RP offset and
      // renderer separation/surround. Never write it into channel defaults.
      const audiblePan = v.effects && v.effects.temporaryPan !== undefined ? v.effects.temporaryPan : v.pan;
      v.pan256 = clamp(audiblePan + Math.trunc(v.envelopes.pan.value * (128 - Math.abs(audiblePan - 128)) / 32) + v.randomPan * 4, 0, 255);
      v.pitchEnvelopeCents = v.envelopes.pitch.value;
      if (v.releasePending) { v.envelopeReleased = true; v.releasePending = false; }
      v.keyOff = false; v.age++;
    }
    function validateTick(t) {
      if (!t || t.type !== 'tick') fail('INVALID', 'sequencer tick required');
      const ctx = {};
      for (const k of ['order', 'pattern', 'row', 'tick']) ctx[k] = int(t[k], 0, k === 'tick' ? 1214 : 255, k);
      bool(t.rowStart, 'rowStart');
      if (t.rowStart && t.tick !== 0) fail('INVALID', 'rowStart outside tick zero', ctx);
      const es = array(t.commands, 64, 'tick commands');
      if (!t.rowStart && es.length) fail('INVALID', 'commands outside initial row tick', ctx);
      let last = -1;
      const commands = es.map(e => {
        if (!e) fail('INVALID', 'command cell', ctx);
        int(e.channel, last + 1, 63, 'sorted unique channel', ctx); last = e.channel;
        const copy = {channel: e.channel};
        for (const [k, hi] of [['note', 255], ['instrument', mode === 'instrument' ? instrumentCount : Math.min(99, sampleCount)],
          ['volume', 212], ['command', 26], ['parameter', 255]]) copy[k] = e[k] === null ? null : int(e[k], 0, hi, k, ctx);
        if ((copy.command === null) !== (copy.parameter === null)) fail('INVALID', 'command/parameter pair', ctx);
        if (copy.volume >= 125 && copy.volume <= 127) fail('UNSUPPORTED', 'undefined volume command', ctx);
        copy.applied = bool(e.applied, 'applied'); copy.muted = bool(e.muted, 'muted');
        copy.timingApplied = bool(e.timingApplied, 'timingApplied');
        if (!['transport', 'voice-pending'].includes(e.disposition)) fail('INVALID', 'command disposition', ctx);
        copy.disposition = e.disposition;
        return copy;
      });
      return {ctx, commands};
    }
    function advance(events, request = {}) {
      if (!request || typeof request !== 'object' || Array.isArray(request)) fail('INVALID', 'advance request');
      array(events, cap.maxTicksPerAdvance, 'input ticks');
      const maxTicks = request.maxTicks === undefined ? cap.maxTicksPerAdvance : int(request.maxTicks, 0, cap.maxTicksPerAdvance, 'maxTicks');
      const maxOutputs = request.maxOutputs === undefined ? cap.maxOutputs : int(request.maxOutputs, 0, cap.maxOutputs, 'maxOutputs');
      const maxCommands = request.maxCommands === undefined ? cap.maxCommands : int(request.maxCommands, 0, cap.maxCommands, 'maxCommands');
      const maxWork = request.maxWork === undefined ? cap.maxWork : int(request.maxWork, 0, cap.maxWork, 'maxWork');
      if (s.status === 'error') fail('STATE', 'reset required after voice error');
      const outputs = []; let consumed = 0, commandsUsed = 0, workUsed = 0, yieldReason = null;
      try {
        for (const t of events) {
          if (consumed >= maxTicks || outputs.length >= maxOutputs) { yieldReason = 'output-budget'; break; }
          const validated = validateTick(t), ctx = validated.ctx;
          let commands = validated.commands;
          // Reserve worst-case bounded scans, node interpolation, and copied
          // slot outputs BEFORE mutation. Caller can resume with this same tick.
          const work = (commands.length + (t.rowStart ? 0 : delayedNotes.size)) * (cap.maxVoices + duplicateWork + 8) + cap.maxVoices * (effects ? 96 : 80) + (effects ? 192 : 64) + noteCuts.size * 8;
          if (commands.length > maxCommands - commandsUsed) { yieldReason = 'command-budget'; break; }
          if (work > maxWork - workUsed) { yieldReason = 'work-budget'; break; }
          if (s.totalTicks >= cap.maxTicks) fail('LIMIT', 'total tick cap', ctx);
          if (effects) commands = effects.validateCommands(commands);
          for (const e of commands) command(e, {...ctx, channel: e.channel, note: e.note,
            instrument: e.instrument, command: e.command, parameter: e.parameter}, true);
          // it2play InitCommandS(D) never calls InitNoCommand at tick0.
          // CommandS decrements on subsequent ticks, including SD0 -> tick1.
          // SE reinitializes the countdown with note bits masked, restores
          // those bits, then CommandS dispatches the original action again.
          // New actual rows cancel even an out-of-range previous countdown.
          const rowIdentity = `${t.order}/${t.pattern}/${t.row}`;
          // it2play 4ff2781 InitCommandS(C)/CommandS/UpdateData: normal
          // tick0 action, then a host countdown ONLY while HF_CHAN_ON.
          // SE reinitializes the nibble with note/volume bits masked. An
          // actual new row cancels it, rather than carrying a cut forward.
          if (t.rowStart || rowIdentity !== delayedRow) noteCuts.clear();
          else if (t.tick === 0) for (const d of noteCuts.values()) d.counter = d.initial;
          for (const e of commands) if (e.applied && e.command === 19 && e.parameter >> 4 === 12)
            noteCuts.set(e.channel, {initial: e.parameter & 15, counter: e.parameter & 15});
          if (t.rowStart || rowIdentity !== delayedRow) delayedNotes.clear();
          else if (t.tick === 0) for (const d of delayedNotes.values()) d.fired = false;
          delayedRow = rowIdentity;
          const rawCommands = commands.map(e => {
            const delayed = e.applied && e.command === 19 && e.parameter >> 4 === 13;
            if (delayed) {
              delayedNotes.set(e.channel, {cell: {...e}, tick: Math.max(1, e.parameter & 15), fired: false});
              // The packed reader/PreInitCommand selects the host instrument
              // early, even if the delay never fires. No slave/default/RNG
              // or envelope is initialized by that host-memory write.
              if (e.instrument) s.channels[e.channel].instrument = e.instrument;
            }
            return {...e, stateDisposition: delayed ? 'note-delayed' : command(e, {...ctx, channel: e.channel, note: e.note,
            instrument: e.instrument, command: e.command, parameter: e.parameter}),
            effectsPending: e.applied && e.disposition === 'voice-pending' && (e.command !== null || (e.volume !== null && e.volume > 64 && (e.volume < 128 || e.volume > 192)))};
          });
          const due = [...delayedNotes.values()].filter(d => !d.fired && t.tick === d.tick);
          // Validate every due host before any dispatch, also when a preceding
          // physical sample end changed the foreground since row preflight.
          for (const d of due) command(d.cell, {...ctx, channel: d.cell.channel}, true);
          if (effects) effects.advanceVolumeColumns({...t, commands}, s.channels, s.voices);
          for (const d of due) {
            command(d.cell, {...ctx, channel: d.cell.channel}); d.fired = true;
            const c = s.channels[d.cell.channel], v = c.foreground === null ? null : s.voices[c.foreground];
            // NoOldEffect also writes host VolSet/ChnPan without a slave.
            // These defaults must wait for SD, just like a live voice write.
            if (!v || v.ended) {
              if (d.cell.volume !== null && d.cell.volume <= 64) c.noteVolume = d.cell.volume;
              else if (d.cell.volume >= 128 && d.cell.volume <= 192) {
                c.pan = Math.min(255, (d.cell.volume - 128) * 4); c.surround = false;
              }
            }
            if (v && v.effects && v.effects.temporaryPan !== undefined && d.cell.volume >= 128 && d.cell.volume <= 192)
              v.effects.temporaryPan = v.pan;
          }
          if (effects && due.length) effects.advanceVolumeColumns({...t, commands}, s.channels, s.voices, due, true);
          if (t.tick !== 0) for (const [channel, d] of noteCuts) {
            const c = s.channels[channel], v = c.foreground === null ? null : s.voices[c.foreground];
            if (!v || v.ended) continue;
            d.counter = (d.counter - 1) & 255;
            if (d.counter === 0 || d.counter >= 128) {
              // Musical stop, not keyoff/fade or a volume write. Host VolSet
              // and all disowned NNA tails survive. The renderer consumes the
              // ended id once and retains its existing bounded DSP ramp tail.
              end(v, 'note-cut-effect'); v.foreground = false; c.foreground = null;
            }
          }
          if (effects) {
            effects.advance({...t, commands}, s.channels, s.voices, player, true);
            for (const e of rawCommands) { e.effectsApplied = e.applied; e.effectsPending = false; }
          }
          for (const v of s.voices) if (v) {
            tickVoice(v);
            if (effects) effects.finishVoice(v);
          }
          s.totalTicks++; s.work += work; consumed++; commandsUsed += commands.length; workUsed += work;
          outputs.push({...ctx, totalTicks: s.totalTicks, rawCommands, globalVolume: player.globalVolume,
            voices: s.voices.filter(Boolean).map(voiceCopy), stateOnly: true});
        }
      } catch (e) { s.status = 'error'; throw e; }
      return {outputs, consumed, commandsUsed, workUsed, yieldReason, state: getState()};
    }
    reset(); return Object.freeze({advance, getState, reset, retireSampleEnd});
  }
  return Object.freeze({createVoiceState, ITVoiceError, LIMITS});
});
