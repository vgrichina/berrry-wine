(function() {
'use strict';
// snapshot/audio-part.js -- the `audio` snapshot part (docs/snapshot.md, S11).
//
//   tl;dr
//   Headless audio already runs on the guest clock (ctx.sharedAudio.audioClockMs
//   = the batch clock), so every waveOut/DirectSound/MIDI/MCI queue is plain
//   data on the host ctx: save it whole, restore it in place.
//     ctx.sharedAudio  wave done queues, open handles, scheduled headers,
//                      registrations, looping voices, mixer volumes/peaks
//     ctx._voices      the voice manager's own fields (voices, streams, and
//                      each voice's DirectSound notify state: positions,
//                      last signalled byte, clock segments, the live set)
//     ctx._mci / ctx._midiOut   MCI aliases/devices, MIDI headers/pending
//     ctx._audioOutCount        --audio-out byte count (--audio-exit-bytes)
//   In a session the DirectSound notify pump has no wall-clock interval: it
//   runs from the per-batch completion pump and the guest's own calls, on the
//   guest clock (notifyOnGuestClock). MCI sequencer, waveaudio and CD plays
//   end on the MCI clock, which headless is the guest clock pumped once per
//   batch, so they hold no timer there either.
//   Refuses nothing. A browser host's live graph is saved as data too:
//   host-audio's ctx._audioGraphSnapshot.capture() describes what the
//   AudioContext is doing (ring offsets, stream cursors and their PCM,
//   context instants relative to the save, the time each MCI wall timer had
//   left) and names the live fields that data stands for, which the encoder
//   skips; liveAudioToken() turns any other AudioNode/AudioParam/AudioBuffer/
//   AudioContext/MediaStream into a token that revives as null. restore()
//   then rebuilds the graph in a context from `audioContextFactory` (option,
//   or ctx.audioContextFactory; default the voice manager's own) and re-arms
//   the timers. A wall-clock notify interval in a session is an invariant
//   violation (thrown), never a refusal.
const codec = (typeof require === 'function' ? require('./codec') : globalThis.SnapshotCodec);

// Wall-clock "audio is hot" hints (performance.now based) steer only the
// browser host's interpreter quantum (host.js); the CLI never reads them and a
// restored process recomputes them on its next submit.
const SHARED_SKIP = new Set(['audioClockMs', 'lastWaveActivityAt', 'waveOutHotUntilMs', 'midiHotUntilMs',
  'cdAudioHotUntilMs']);
const VOICE_SKIP = new Set(['_ac']);
// Wall-time fields wherever they sit (a CD device's keep-awake deadline).
const ANY_SKIP = new Set(['cdHotUntilMs']);

// Browser audio graph objects, duck-typed (node has none of these globals).
function liveAudioKind(v) {
  if (typeof v.createGain === 'function' && 'currentTime' in v) return 'AudioContext';
  if (typeof v.connect === 'function' && typeof v.disconnect === 'function') return 'AudioNode';
  if (typeof v.setValueAtTime === 'function') return 'AudioParam';
  if (typeof v.getChannelData === 'function') return 'AudioBuffer';
  if (typeof v.getTracks === 'function') return 'MediaStream';
  return null;
}
function liveAudioToken(v) {
  const kind = v && typeof v === 'object' ? liveAudioKind(v) : null;
  return kind ? { audioLive: kind } : undefined;
}

function registerAudioPart(registry, ctx, { session = false, audioContextFactory = null } = {}) {
  // A snapshot session drives the notify pump from the guest clock only.
  if (session && ctx._voices && typeof ctx._voices.notifyOnGuestClock === 'function')
    ctx._voices.notifyOnGuestClock();
  // The voice manager is ctx.sharedAudio.voices when audio is shared.
  const voicesShared = () => !!(ctx.sharedAudio && ctx._voices && ctx.sharedAudio.voices === ctx._voices);
  const pick = () => ({
    shared: ctx.sharedAudio || null,
    bass: ctx._bassMusicSnapshot ? ctx._bassMusicSnapshot.capture() : null,
    voices: voicesShared() ? null : ctx._voices || null,
    mci: ctx._mci || null,
    midi: ctx._midiOut || null,
    out: ctx._audioOutCount || null,
  });
  // The live graph as data, or null (the CLI: no AudioContext, no MCI timer).
  const graphOf = () => (ctx._audioGraphSnapshot ? ctx._audioGraphSnapshot.capture() : null);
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
      if (!v || typeof v !== 'object') return undefined;
      if (ctx.snapshotBrowserClock && v === ctx.sharedAudio?.voiceWorkletRouter) return { audioWorkletRouter: true };
      if (!(v.memory instanceof WebAssembly.Memory)) return liveAudioToken(v);
      if (v === mainExports()) return { exports: 'main' };
      const tid = threadOf(v);
      if (tid != null) return { exports: tid };
      throw new Error(`snapshot audio: wasm exports of an unknown instance at ${path}`);
    },
    revive: t => {
      if (t.audioWorkletRouter) return ctx.sharedAudio.voiceWorkletRouter;
      if (t.audioLive) return null;
      if (t.exports === 'main') return mainExports();
      const th = ctx.threadManager && ctx.threadManager.threads.get(t.exports);
      if (!th || !th.instance) throw new Error(`snapshot audio: no thread instance ${t.exports}`);
      return th.instance.exports;
    },
    skip: (k, v, path) => typeof v === 'function' || ANY_SKIP.has(k) ||
      (path === '$.shared' && k === 'guestTickState' && ctx.snapshotBrowserClock) ||
      (path === '$.shared' && SHARED_SKIP.has(k)) || (path === '$.voices' && VOICE_SKIP.has(k)) ||
      (path === '$.shared.voices' && VOICE_SKIP.has(k)),
  };
  // With a live graph the root gains `graph`, and the fields it stands for
  // (named per owning object) are skipped.
  const encodeArgs = () => {
    const g = graphOf();
    if (!g) return [pick(), copts];
    const opts = Object.create(copts);
    opts.skip = (k, v, path, parent) => copts.skip(k, v, path) ||
      (!!parent && g.skip.has(parent) && g.skip.get(parent).has(k));
    return [{ ...pick(), graph: g.data }, opts];
  };
  registry.register({
    id: 'audio', version: 2, stage: 'C', owner: 'lib/host-audio.js', after: ['clock', 'threads'],
    claims: ['_audioDoneState', '_voices', '_mci', '_midiOut', '_audioOutCount'],
    quiesce: () => {
      // A session pumps DirectSound notify on the guest clock
      // (notifyOnGuestClock); only a run without a snapshot flag arms the
      // interval, and such a run never reaches a save.
      if (ctx._voices && ctx._voices._notifyTimer)
        throw new Error('snapshot invariant: DirectSound notify pump armed a wall-clock interval in a snapshot session');
      return null;
    },
    save: () => codec.encode(...encodeArgs()),
    digest: () => codec.digest(...encodeArgs()),
    settle: () => ctx._audioGraphSnapshot?.settleWorklets?.(),
    restore: async ({ json, blobs }) => {
      const s = codec.decode(json, blobs, copts);
      await ctx._audioGraphSnapshot?.retire?.();
      const plain = o => o && typeof o === 'object' && Object.getPrototypeOf(o) === Object.prototype;
      const done = new Set();
      // `path` is the encoder's path, so a key the save skipped (the voice
      // manager's _ac, the wall-time hints) is kept live, never deleted: a
      // deleted _ac reads as a clock-source change and rebases every notify.
      const deepInto = (live, saved, path) => {
        if (done.has(live)) return live;
        done.add(live);
        for (const k of Object.keys(live))
          if (!(k in saved) && typeof live[k] !== 'function' && !copts.skip(k, live[k], path) &&
              !(path === '$.midi' && k === 'synthPool' && s.graph?.context)) delete live[k];
        for (const k of Object.keys(saved)) {
          const d = Object.getOwnPropertyDescriptor(live, k);
          if (d && d.get && !d.set) continue;   // derived (audio-worklet host state)
          if (plain(live[k]) && plain(saved[k])) deepInto(live[k], saved[k], `${path}.${k}`);
          else codec.assignInPlace(live, saved, [k]);
        }
        // A live before-state can have created these lazy owners in a
        // different order. Restore their actual enumeration order as well
        // as their values, retaining the objects captured by audio closures.
        // The codec's graph reference numbering follows that order.
        if (ctx.snapshotBrowserClock && path === '$.shared') {
          const ordered = Object.keys(saved).map(k => [k, Object.getOwnPropertyDescriptor(live, k)])
            .filter(([, d]) => d?.configurable && 'value' in d);
          for (const [k] of ordered) delete live[k];
          for (const [k, d] of ordered) Object.defineProperty(live, k, d);
        }
        return live;
      };
      const into = (live, saved, name, path) => {
        if (!saved) return;
        if (!live) throw new Error(`snapshot audio: ${name} missing after boot`);
        deepInto(live, saved, path);
      };
      // Dispose old render engines before replacing plain snapshot records.
      if (s.bass && ctx._bassMusicSnapshot) ctx._bassMusicSnapshot.restore(s.bass);
      into(ctx.sharedAudio, s.shared, 'sharedAudio', '$.shared');
      into(ctx._voices, s.voices, '_voices', '$.voices');
      into(ctx._mci, s.mci, '_mci', '$.mci');
      into(ctx._midiOut, s.midi, '_midiOut', '$.midi');
      into(ctx._audioOutCount, s.out, '_audioOutCount', '$.out');
      // The notify pump walks _notifyLive; its members must be the voices in
      // _map (a voice the boot already made is merged in place above, so the
      // saved set's decoded copies are mapped back to the live objects).
      const vm = ctx._voices;
      if (vm && vm._notifyLive instanceof Set) {
        const members = [...vm._notifyLive];
        vm._notifyLive.clear();
        for (const v of members) {
          const live = vm._map[v.id];
          if (!live) throw new Error(`snapshot audio: notify voice ${v.id} not in the voice map`);
          vm._notifyLive.add(live);
        }
      }
      // The saved graph: rebuild the nodes in a context and re-arm timers.
      if (s.graph) {
        if (!ctx._audioGraphSnapshot) throw new Error('snapshot audio: saved audio graph but no host to rebuild it');
        await ctx._audioGraphSnapshot.rebuild(s.graph,
          { audioContextFactory: audioContextFactory || ctx.audioContextFactory || null });
      }
    },
  });
}

if (typeof module !== 'undefined' && module.exports) module.exports = { registerAudioPart, liveAudioToken };
else globalThis.SnapshotAudioPart = { registerAudioPart, liveAudioToken };

})();
