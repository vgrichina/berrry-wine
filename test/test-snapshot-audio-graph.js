#!/usr/bin/env node
'use strict';
// The `audio` snapshot part with a live browser audio graph (docs/snapshot.md,
// audio part).
//
//   tl;dr  a fake AudioContext (nodes record connect/start/stop/param calls)
//   and fake wall timers stand in for the browser. Host A plays, saves at a
//   loop top; host B boots with NO context, restores through an injected
//   audioContextFactory into a fresh fake context whose clock starts
//   somewhere else, and must rebuild the graph at the saved positions:
//     1. DirectSound looping ring + waveOut stream: gain/pan chain rebuilt,
//        the ring's source restarted at the saved offset, the stream's
//        queued PCM rescheduled from the saved cursor; cursors agree with A
//        after the same advance; save(load(S)) == S.
//     2. MCI sequencer on the AudioContext clock: the end timer and the
//        look-ahead scheduler re-armed with the time each had left, notes
//        rescheduled from the saved song time, MM_MCINOTIFY when it ends.
//     3. Browser waveOut done poll (wall-clock poll timers): re-armed, the
//        WAVEHDR completes against the rebuilt stream after restore.
//     4. The part never refuses; a wall-clock notify interval in a session
//        is an invariant error.
const assert = require('assert');

// host-audio's browser waveOut path is gated on `window`.
globalThis.window = { addEventListener() {}, removeEventListener() {} };

const { createAudioHost } = require('../lib/host-audio');
const { createSnapshotRegistry } = require('../lib/snapshot/registry');
const { registerAudioPart } = require('../lib/snapshot/audio-part');

// ---- fakes ---------------------------------------------------------------
function fakeTimers() {
  let now = 0, next = 1;
  const items = new Map();
  const add = (fn, ms, period) => { const id = next++; items.set(id, { fn, due: now + Math.max(0, ms), period }); return id; };
  const t = {
    get now() { return now; },
    setTimeout: (fn, ms) => add(fn, ms, 0),
    setInterval: (fn, ms) => add(fn, ms, ms),
    clearTimeout: id => { items.delete(id); },
    clearInterval: id => { items.delete(id); },
    pending: () => [...items.values()].map(x => ({ in: x.due - now, period: x.period })),
    advance(ms, onTick) {
      const end = now + ms;
      for (;;) {
        let best = null, bestId = 0;
        for (const [id, x] of items) if (x.due <= end && (!best || x.due < best.due)) { best = x; bestId = id; }
        if (!best) break;
        now = best.due;
        if (onTick) onTick(now);
        if (best.period) best.due += best.period; else items.delete(bestId);
        best.fn();
      }
      now = end;
      if (onTick) onTick(now);
    },
  };
  return t;
}

function fakeAudioContext(startTime, sampleRate = 8000) {
  const log = [];
  const listeners = new Set();
  let nodeId = 0;
  class Param {
    constructor(v) { this.value = v; }
    setValueAtTime(v, t) { log.push(['param', 'set', v, t]); this.value = v; }
    exponentialRampToValueAtTime(v, t) { log.push(['param', 'ramp', v, t]); }
    cancelScheduledValues() {}
  }
  class Node {
    constructor(kind) { this.kind = kind; this.id = ++nodeId; this.outputs = []; }
    connect(n) { this.outputs.push(n); log.push(['connect', `${this.kind}#${this.id}`, `${n.kind}#${n.id}`]); return n; }
    disconnect() { this.outputs = []; }
  }
  const ac = {
    currentTime: startTime, state: 'running', sampleRate, log,
    listeners,
    addEventListener(name, fn) { assert.strictEqual(name, 'statechange'); listeners.add(fn); },
    removeEventListener(name, fn) { assert.strictEqual(name, 'statechange'); listeners.delete(fn); },
    statechange(state) { this.state = state; for (const fn of [...listeners]) fn(); },
    close() { this.statechange('closed'); },
    destination: new Node('destination'),
    createGain() { const n = new Node('gain'); n.gain = new Param(1); return n; },
    createStereoPanner() { const n = new Node('pan'); n.pan = new Param(0); return n; },
    createBuffer(ch, len, rate) {
      const data = Array.from({ length: ch }, () => new Float32Array(len));
      return { numberOfChannels: ch, length: len, sampleRate: rate, duration: len / rate, getChannelData: c => data[c] };
    },
    createBufferSource() {
      const n = new Node('source');
      n.playbackRate = new Param(1); n.loop = false; n.buffer = null;
      n.start = (when, offset = 0) => { n.started = { when, offset }; log.push(['start', `source#${n.id}`, when, offset, n.loop]); };
      n.stop = when => { n.stopped = when; log.push(['stop', `source#${n.id}`, when]); };
      return n;
    },
    createOscillator() {
      const n = new Node('osc');
      n.frequency = new Param(440);
      n.start = when => { n.started = { when }; log.push(['start', `osc#${n.id}`, when]); };
      n.stop = when => { n.stopped = when; };
      return n;
    },
  };
  return ac;
}

// ---- host -----------------------------------------------------------------
const PCM = 0x2000, STR = 0x3000, PARMS = 0x3400, HDR = 0x3800, EVT = 0x77;
// Format 0, 96 ticks/quarter, 120 bpm: eight notes of 96 ticks = 4 s.
const midi = (() => {
  const ev = [];
  for (let i = 0; i < 8; i++) ev.push(0x00, 0x90, 60 + i, 0x64, 0x60, 0x80, 60 + i, 0x00);
  ev.push(0x00, 0xff, 0x2f, 0x00);
  return Uint8Array.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 0x60,
    0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, ev.length, ...ev]);
})();

function boot({ ac = null, factory = null } = {}) {
  const mem = new WebAssembly.Memory({ initial: 2 });
  const u8 = () => new Uint8Array(mem.buffer);
  const readStr = (p, max = 260) => { let s = ''; const b = u8(); for (let i = 0; i < max && b[p + i]; i++) s += String.fromCharCode(b[p + i]); return s; };
  const st = { guestMs: 1000, signals: [], posted: [] };
  const timers = fakeTimers();
  const ctx = {
    getMemory: () => mem.buffer,
    exports: { memory: mem,
      guest_read32: p => new DataView(mem.buffer).getUint32(p, true),
      guest_write32: (p, v) => new DataView(mem.buffer).setUint32(p, v >>> 0, true) },
    sharedAudio: { audioClockMs: () => st.guestMs },
    _audioOutCount: { max: 0, bytes: 0 },
  };
  let host;
  const audio = createAudioHost(ctx, {
    readStr, readStrW: readStr,
    readVfsFile: p => (/\.mid$/i.test(p) ? midi : null),
    readVfsFileAsync: () => Promise.resolve(null),
    profileNow: () => 0, profileEvent: () => {},
    getHost: () => host,
    timers,
  });
  host = { ...audio.imports,
    set_event: h => { st.signals.push(h >>> 0); return 1; },
    post_window_message: (...a) => { st.posted.push(a); return 1; } };
  if (ac) { ctx._voices._ac = ac; ctx._audioCtx = ac; }
  const registry = createSnapshotRegistry();
  const factoryCalls = [];
  registerAudioPart(registry, ctx, { session: true,
    audioContextFactory: factory && (rate => { factoryCalls.push(rate); return factory(rate); }) });
  const writeStr = (p, s) => { const b = u8(); for (let i = 0; i < s.length; i++) b[p + i] = s.charCodeAt(i); b[p + s.length] = 0; return p; };
  return { ctx, host, audio, registry, st, mem, timers, writeStr, factoryCalls };
}

function restoreInto(A, chunks, acB) {
  const B = boot({ factory: () => acB });
  new Uint8Array(B.mem.buffer).set(new Uint8Array(A.mem.buffer));
  B.st.guestMs = A.st.guestMs;
  return B.registry.restore(chunks).then(() => B);
}

const near = (a, b, eps, what) => assert(Math.abs(a - b) <= eps, `${what}: ${a} vs ${b}`);

(async () => {
  // Runtime listener ownership survives restore over an already live host.
  {
    const acA = fakeAudioContext(1), acB = fakeAudioContext(20), acC = fakeAudioContext(30);
    const contexts = [acB, acC];
    const A = boot({ ac: acA, factory: () => contexts.shift() });
    const wave = A.host.wave_out_open(1000, 1, 8, 0, 0, 0);
    A.host.wave_out_write(wave, PCM, 100);
    const chunks = A.registry.save();
    const oldListener = [...acA.listeners][0];
    assert.strictEqual(acA.listeners.size, 1);
    await A.registry.restore(chunks);
    assert.strictEqual(acA.listeners.size, 1, 'restore over live graph keeps one listener');
    await A.registry.restore(chunks);
    assert.strictEqual(acA.listeners.size, 1, 'repeated restore does not accumulate listeners');
    acA.state = 'closed'; // Its statechange task has not been delivered yet.
    await A.registry.restore(chunks);
    assert.strictEqual(acA.listeners.size, 0, 'replacement detaches the old listener');
    assert.strictEqual(A.ctx._voices._ac, acB);
    assert.strictEqual(acB.listeners.size, 1, 'replacement context has one listener');
    const sources = A.ctx._voices._map[wave].sources;
    const before = [...sources];
    oldListener(); // A browser may already have queued the retired callback.
    assert.deepStrictEqual([...sources], before, 'stale listener leaves replacement sources alone');
    assert.strictEqual(acB.listeners.size, 1, 'stale cleanup leaves replacement listener alone');
    const retiredListener = [...acB.listeners][0];
    acB.close();
    assert.strictEqual(acB.listeners.size, 0, 'closed context releases its listener');
    await A.registry.restore(chunks);
    assert.strictEqual(acC.listeners.size, 1);
    retiredListener();
    assert.strictEqual(acC.listeners.size, 1, 'closed listener cannot remove the latest watch');
    const liveListener = [...acC.listeners][0];
    A.ctx.stopAudio();
    assert.strictEqual(acC.listeners.size, 0, 'stopped host releases listener synchronously');
    liveListener(); oldListener();
    assert.strictEqual(A.ctx._voices._snapshotResumeWatch, null);
    assert.strictEqual(A.ctx._voices._ac, null, 'queued callbacks cannot revive stopped host');
    assert.deepStrictEqual(A.timers.pending(), []);
    console.log('PASS repeated snapshot restore, context replacement, stale listeners and stopped host');
  }
  // A transition is consumed once across both statechange and resume promises.
  // Retiring one consumer must retain the other, then release the last one.
  {
    const ac = fakeAudioContext(4), stale = fakeAudioContext(1);
    const A = boot({ ac });
    const first = A.host.wave_out_open(1000, 1, 8, 0, 0, 0);
    const second = A.host.wave_out_open(1000, 1, 8, 0, 0, 0);
    A.host.wave_out_write(first, PCM, 100);
    A.host.wave_out_write(second, PCM, 100);
    const voices = A.ctx._voices;
    assert.strictEqual(Object.getOwnPropertyDescriptor(voices, '_snapshotResumeWatch').enumerable, false);
    assert.strictEqual(ac.listeners.size, 1, 'two voices share one listener');
    const initial = [...voices._map[first].sources];
    voices._resyncAfterResume(stale);
    assert.deepStrictEqual([...voices._map[first].sources], initial, 'stale resume promise preserves live sources');
    ac.statechange('suspended');
    ac.statechange('running');
    assert.strictEqual(voices._map[first].sources.size, 0, 'resume retires stale queued sources');
    A.host.wave_out_write(first, PCM, 100);
    const fresh = [...voices._map[first].sources];
    voices._resyncAfterResume(ac); // The explicit resume promise settles later.
    ac.statechange('running');
    assert.deepStrictEqual([...voices._map[first].sources], fresh, 'duplicate resume preserves fresh audio');
    ac.statechange('interrupted');
    ac.statechange('running');
    assert.strictEqual(voices._map[first].sources.size, 0, 'a later transition recovers again');
    A.host.wave_out_write(first, PCM, 100);
    A.host.wave_out_write(second, PCM, 100);
    voices.stop(first);
    assert.strictEqual(ac.listeners.size, 1, 'retiring one voice preserves the other consumer');
    voices.pauseStream(second);
    assert.strictEqual(ac.listeners.size, 0, 'last active voice pause releases listener');
    voices.pauseStream(second);
    assert.strictEqual(ac.listeners.size, 0, 'repeated pause is idempotent');
    voices.restartStream(second);
    assert.strictEqual(ac.listeners.size, 1, 'restart registers one listener');
    voices.releaseStreamThrough(second, voices._map[second].bytesWritten);
    assert.strictEqual(ac.listeners.size, 0, 'last queued chunk retirement releases listener');
    voices._watchSnapshotResume(ac);
    voices.stop(second);
    assert.strictEqual(ac.listeners.size, 0, 'last voice stop releases listener');
    ac.state = 'closed';
    voices._watchSnapshotResume(ac);
    assert.strictEqual(ac.listeners.size, 0, 'closed contexts cannot acquire a listener');
    A.ctx.stopAudio();
    console.log('PASS resume identity, repeated transitions, pause/restart and last consumer retirement');
  }
  // 1. Looping DirectSound ring + waveOut stream, saved mid-play.
  {
    const acA = fakeAudioContext(10);
    const A = boot({ ac: acA });
    const pcm = new Uint8Array(A.mem.buffer, PCM, 400);
    for (let i = 0; i < 400; i++) pcm[i] = (i * 7) & 0xff;
    const ring = A.host.voice_open(1000, 1, 8);
    A.host.voice_set_volume_linear(ring, 0x8000);
    A.host.voice_set_pan(ring, -2000);
    A.host.voice_play_ring(ring, PCM, 100, 0, 1);
    const wave = A.host.wave_out_open(1000, 1, 8, 0, 0, 0);
    for (let k = 0; k < 3; k++) A.host.wave_out_write(wave, PCM + 100 + k * 100, 100);
    // 1/32 s and 1/8 s on the context clock: exact binary fractions.
    acA.currentTime = 10.03125;
    A.st.guestMs += 31.25;
    const ringPosA = A.host.voice_get_pos(ring), streamPosA = A.host.wave_out_get_pos(wave);
    assert.strictEqual(A.registry.quiesce(), null, 'a live AudioContext is saved, not refused');
    const chunks = A.registry.save();
    const graph = JSON.stringify(chunks[0].json);
    assert(graph.includes('"graph"'), 'the save carries the graph');

    const acB = fakeAudioContext(500);
    const B = await restoreInto(A, chunks, acB);
    assert.deepStrictEqual(B.factoryCalls, [8000], 'factory called once with the saved sample rate');
    assert.strictEqual(B.ctx._voices._ac, acB, 'restored host adopts the new context');
    assert.strictEqual(B.ctx._audioCtx, acB);
    const vB = B.ctx._voices._map[ring], vA = A.ctx._voices._map[ring];
    // Gain -> pan -> wave bus, with the saved control values.
    assert.strictEqual(vB.audioContext, acB);
    near(vB.gain.gain.value, vA.gainValue, 1e-12, 'ring gain');
    near(vB.pan.pan.value, vA.panValue, 1e-12, 'ring pan');
    assert(vB.gain.outputs.includes(vB.pan) && vB.pan.outputs.includes(vB.master), 'gain -> pan -> bus');
    // The ring's source restarts at the saved offset on the new clock.
    const src = vB.currentSrc;
    assert(src && src.loop, 'looping ring source rebuilt');
    assert.deepStrictEqual(src.started, { when: 500, offset: 0.03125 }, 'ring resumes at the saved offset');
    assert(src.outputs.includes(vB.gain), 'ring source -> voice gain');
    const ringPcm = src.buffer.getChannelData(0);
    assert.strictEqual(ringPcm.length, 100);
    assert.strictEqual(ringPcm[5], vA.currentSrc.buffer.getChannelData(0)[5], 'ring PCM decoded from guest memory');
    assert.strictEqual(vB.playStart, 500 - 0.03125, 'playStart re-based on the new clock');
    // The stream's queued chunks: from byte 31 of the first, then the rest.
    const sB = B.ctx._voices._map[wave];
    const starts = acB.log.filter(e => e[0] === 'start').map(e => e.slice(2, 4));
    // The stream cursor is whole bytes: byte 31 of 300.
    const want = [[500, 0.03125], [500, 0.031], [500.069, 0], [500.169, 0]];
    assert.strictEqual(starts.length, want.length, 'ring + three stream chunks rescheduled');
    starts.forEach((s, i) => { near(s[0], want[i][0], 1e-9, `source ${i} when`); near(s[1], want[i][1], 1e-12, `source ${i} offset`); });
    assert.strictEqual(sB.streamChunks[2].buffer.getChannelData(0)[3],
      A.ctx._voices._map[wave].streamChunks[2].buffer.getChannelData(0)[3], 'stream PCM saved as data');
    // Cursors agree at the save point and after the same advance.
    assert.strictEqual(B.host.voice_get_pos(ring), ringPosA);
    assert.strictEqual(B.host.wave_out_get_pos(wave), streamPosA);
    acA.currentTime += 0.125; acB.currentTime += 0.125; A.st.guestMs += 125; B.st.guestMs += 125;
    assert.strictEqual(B.host.voice_get_pos(ring), A.host.voice_get_pos(ring), 'ring cursor after 125 ms');
    assert.strictEqual(B.host.wave_out_get_pos(wave), A.host.wave_out_get_pos(wave), 'stream cursor after 125 ms');
    acB.currentTime -= 0.125; B.st.guestMs -= 125;
    const again = JSON.stringify(B.registry.save()[0].json);
    if (again !== graph) {
      let i = 0; while (again[i] === graph[i]) i++;
      assert.fail(`save(load(S)) != S at ${i}: ...${graph.slice(i - 120, i + 80)} vs ...${again.slice(i - 120, i + 80)}`);
    }
    console.log(`PASS ring + stream rebuilt in a fresh context: ring at ${ringPosA}, stream at ${streamPosA}, ${starts.length} sources restarted`);
  }

  // 2. MCI sequencer on the AudioContext clock (browser): wall timers.
  {
    const HWND = 0x10042, MM_MCINOTIFY = 0x3B9;
    const acA = fakeAudioContext(20);
    const A = boot({ ac: acA });
    A.writeStr(STR, 'sequencer');
    const id = A.host.mci_open(STR, A.writeStr(STR + 0x20, 'music1.mid'), 0x2000);
    new DataView(A.mem.buffer).setUint32(PARMS, HWND, true);
    assert.strictEqual(A.host.mci_command(id, 0x0806, 0x1, PARMS), 0);
    const devA = A.ctx._mci.devices.get(id);
    assert(devA.timer && devA.scheduler, 'AudioContext-clocked play arms the wall timers');
    const runMs = devA.playRunMs;
    A.timers.advance(1250, t => { acA.currentTime = 20 + t / 1000; });
    assert.strictEqual(A.registry.quiesce(), null, 'an MCI wall timer is saved, not refused');
    const chunks = A.registry.save();
    const acB = fakeAudioContext(3);
    const B = await restoreInto(A, chunks, acB);
    const devB = B.ctx._mci.devices.get(id);
    const pend = B.timers.pending().sort((a, b) => a.in - b.in);
    assert.deepStrictEqual(pend, [{ in: 50, period: 0 }, { in: runMs + 100 - 1250, period: 0 }],
      'scheduler phase (50 ms left) and end timer (remaining) re-armed');
    assert.strictEqual(devB.playStartMs, 3000 - 1250, 'play start re-based on the new MCI clock');
    assert.strictEqual(devB.playEndMs, 3000 + runMs + 100 - 1250);
    // Song time 1.17 s: notes at 1.5 s and 2.0 s fall in the 0.85 s look-ahead.
    const oscs = acB.log.filter(e => e[0] === 'start' && e[1].startsWith('osc')).map(e => e[2]);
    assert.strictEqual(oscs.length, 2, `two notes rescheduled (${oscs})`);
    near(oscs[0], 3 + 1.5 - 1.17, 1e-9, 'first note on the new clock');
    near(oscs[1], 3 + 2.0 - 1.17, 1e-9, 'second note on the new clock');
    assert(devB.master && devB.master.outputs.length, 'sequencer master gain reconnected');
    // Run both to the end on their own wall timers.
    const remaining = runMs + 100 - 1250;
    A.timers.advance(remaining, t => { acA.currentTime = 20 + t / 1000; });
    B.timers.advance(remaining, t => { acB.currentTime = 3 + t / 1000; });
    assert.deepStrictEqual(A.st.posted, [[HWND, MM_MCINOTIFY, 1, id]]);
    assert.deepStrictEqual(B.st.posted, A.st.posted, 'MM_MCINOTIFY after restore');
    assert.strictEqual(devB.state, 'stopped');
    assert.deepStrictEqual(B.timers.pending(), [], 'no timer left behind');
    const notesA = acA.log.filter(e => e[0] === 'start' && e[1].startsWith('osc')).length;
    const notesB = acB.log.filter(e => e[0] === 'start' && e[1].startsWith('osc')).length;
    // Notes every 0.5 s; song time 1.17 s at the save leaves 1.5 .. 3.5 s.
    assert.strictEqual(notesA, 8, 'A played the whole song');
    assert.strictEqual(notesB, 5, 'every note after the save point played after restore');
    console.log(`PASS MCI sequencer timers re-armed (${remaining} ms end, 50 ms scheduler); ${notesB}/${notesA} notes, MM_MCINOTIFY once`);
  }

  // 3. Browser waveOut done poll re-armed from data.
  {
    const acA = fakeAudioContext(40);
    const A = boot({ ac: acA });
    new Uint8Array(A.mem.buffer, PCM, 200).fill(128);
    const wave = A.host.wave_out_open(1000, 1, 8, 5 /* CALLBACK_EVENT */, EVT, 0);
    const dv = new DataView(A.mem.buffer);
    dv.setUint32(HDR, PCM, true); dv.setUint32(HDR + 4, 200, true); dv.setUint32(HDR + 16, 0x12, true);
    A.host.wave_out_write(wave, PCM, 200);
    A.host.wave_out_schedule_done(wave, HDR, HDR, 200);
    const v = A.ctx._voices._map[wave];
    assert.strictEqual(v.donePolls.length, 1, 'the poll is data on the voice');
    acA.currentTime = 40.0625;
    A.timers.advance(50);
    const chunks = A.registry.save();
    const acB = fakeAudioContext(7);
    const B = await restoreInto(A, chunks, acB);
    const vB = B.ctx._voices._map[wave];
    assert.strictEqual(vB.donePolls.length, 1);
    assert.strictEqual(vB.timers.size, 1, 'poll re-armed');
    assert.strictEqual(new DataView(B.mem.buffer).getUint32(HDR + 16, true) & 1, 0, 'not done at the save point');
    for (let t = 0; t < 10 && !B.st.signals.length; t++) {
      acB.currentTime += 0.05;
      B.timers.advance(50);
    }
    assert.deepStrictEqual(B.st.signals, [EVT], 'CALLBACK_EVENT after restore');
    assert.strictEqual(new DataView(B.mem.buffer).getUint32(HDR + 16, true) & 0x11, 1, 'WHDR_DONE, not INQUEUE');
    near(acB.currentTime, 7.15, 1e-9, 'done once the remaining 137.5 ms of PCM played');
    assert.strictEqual(vB.donePolls.length, 0);
    console.log('PASS browser waveOut done poll re-armed: WHDR_DONE after the remaining PCM');
  }

  // 4. Never a refusal; the wall-clock notify interval is an invariant.
  {
    const A = boot();
    assert.strictEqual(A.registry.quiesce(), null);
    A.ctx._voices._notifyTimer = 1;
    assert.throws(() => A.registry.quiesce(), /snapshot invariant: DirectSound notify pump/);
    A.ctx._voices._notifyTimer = null;
    assert.strictEqual(A.ctx._audioGraphSnapshot.capture(), null, 'no context, no MCI timer: no graph (the CLI)');
    console.log('PASS no refusal; notify interval in a session is an invariant error; CLI saves no graph');
  }
})().catch(e => { console.error(e); process.exit(1); });
