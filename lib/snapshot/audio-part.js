'use strict';
// snapshot/audio-part.js -- the `audio` snapshot part (docs/snapshot.md, S11).
//
//   tl;dr
//   Headless audio already runs on the guest clock (ctx.sharedAudio.audioClockMs
//   = the batch clock), so every waveOut/DirectSound/MIDI/MCI queue is plain
//   data on the host ctx: save it whole, restore it in place.
//     ctx.sharedAudio  wave done queues, open handles, scheduled headers,
//                      registrations, looping voices, mixer volumes/peaks
//     ctx._voices      the voice manager's own fields (voices, streams)
//     ctx._mci / ctx._midiOut   MCI aliases/devices, MIDI headers/pending
//   MCI sequencer, waveaudio and CD plays end on the MCI clock, which headless
//   is the guest clock pumped once per batch, so they hold no timer there.
//   Refuses (stage C): a real AudioContext (browser: nodes are not data), a
//   wall-clock timer on an MCI device (only a host without a guest clock).
const codec = require('./codec');

// Wall-clock "audio is hot" hints (performance.now based) steer only the
// browser host's interpreter quantum (host.js); the CLI never reads them and a
// restored process recomputes them on its next submit.
const SHARED_SKIP = new Set(['audioClockMs', 'lastWaveActivityAt', 'waveOutHotUntilMs', 'midiHotUntilMs']);
const VOICE_SKIP = new Set(['_ac']);

function registerAudioPart(registry, ctx) {
  // The voice manager is ctx.sharedAudio.voices when audio is shared.
  const voicesShared = () => !!(ctx.sharedAudio && ctx._voices && ctx.sharedAudio.voices === ctx._voices);
  const pick = () => ({
    shared: ctx.sharedAudio || null,
    voices: voicesShared() ? null : ctx._voices || null,
    mci: ctx._mci || null,
    midi: ctx._midiOut || null,
  });
  const liveTimer = () => {
    const mci = ctx._mci;
    if (!mci) return null;
    const devs = mci.devices instanceof Map ? mci.devices : new Map(Object.entries(mci.devices || {}));
    for (const [k, dev] of devs)
      if (dev && (dev.timer || dev.scheduler || dev.cdTimer)) return `MCI device ${k} has a wall-clock playback timer`;
    return null;
  };
  const mainExports = () => ctx.exports || (ctx.instance && ctx.instance.exports);
  const threadOf = v => {
    const tm = ctx.threadManager;
    if (!tm) return null;
    for (const t of tm.threads.values()) if (t.instance && t.instance.exports === v) return t.tid;
    return null;
  };
  const copts = {
    // Views of guest memory (pendingPcmPeaks[].mem, which audio_mixer_get_peak
    // measures later) are references to the one shared memory, not bytes.
    get memory() { const e = mainExports(); return e && e.memory; },
    replace: (v, path) => {
      if (!v || typeof v !== 'object' || !(v.memory instanceof WebAssembly.Memory)) return undefined;
      if (v === mainExports()) return { exports: 'main' };
      const tid = threadOf(v);
      if (tid != null) return { exports: tid };
      throw new Error(`snapshot audio: wasm exports of an unknown instance at ${path}`);
    },
    revive: t => {
      if (t.exports === 'main') return mainExports();
      const th = ctx.threadManager && ctx.threadManager.threads.get(t.exports);
      if (!th || !th.instance) throw new Error(`snapshot audio: no thread instance ${t.exports}`);
      return th.instance.exports;
    },
    skip: (k, v, path) => typeof v === 'function' ||
      (path === '$.shared' && SHARED_SKIP.has(k)) || (path === '$.voices' && VOICE_SKIP.has(k)),
  };
  registry.register({
    id: 'audio', version: 1, stage: 'C', owner: 'lib/host-audio.js', after: ['clock', 'threads'],
    claims: ['_audioDoneState', '_voices', '_mci', '_midiOut'],
    quiesce: () => {
      if (ctx._audioCtx || (ctx._voices && ctx._voices._ac)) return 'a live AudioContext (browser audio nodes are not data)';
      if (ctx._voices && ctx._voices._notifyTimer) return 'DirectSound notify pump timer running';
      return liveTimer();
    },
    save: () => codec.encode(pick(), copts),
    digest: () => codec.digest(pick(), copts),
    restore: ({ json, blobs }) => {
      const s = codec.decode(json, blobs, copts);
      const plain = o => o && typeof o === 'object' && Object.getPrototypeOf(o) === Object.prototype;
      const done = new Set();
      const deepInto = (live, saved) => {
        if (done.has(live)) return live;
        done.add(live);
        for (const k of Object.keys(live))
          if (!(k in saved) && typeof live[k] !== 'function' && !copts.skip(k, live[k], '')) delete live[k];
        for (const k of Object.keys(saved)) {
          const d = Object.getOwnPropertyDescriptor(live, k);
          if (d && d.get && !d.set) continue;   // derived (audio-worklet host state)
          if (plain(live[k]) && plain(saved[k])) deepInto(live[k], saved[k]);
          else codec.assignInPlace(live, saved, [k]);
        }
        return live;
      };
      const into = (live, saved, name) => {
        if (!saved) return;
        if (!live) throw new Error(`snapshot audio: ${name} missing after boot`);
        deepInto(live, saved);
      };
      into(ctx.sharedAudio, s.shared, 'sharedAudio');
      into(ctx._voices, s.voices, '_voices');
      into(ctx._mci, s.mci, '_mci');
      into(ctx._midiOut, s.midi, '_midiOut');
    },
  });
}

module.exports = { registerAudioPart };
