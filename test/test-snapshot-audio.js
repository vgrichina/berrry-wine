#!/usr/bin/env node
'use strict';
// The `audio` snapshot part with live audio state (docs/snapshot.md, S11).
//
//   tl;dr  boot a CLI-shaped audio host (guest clock, no AudioContext), start
//   a stream, save the part at "batch" N while it plays, boot a second host,
//   copy guest memory, restore, and run both to N+k: the same events must be
//   signalled / posted at the same batches and the part digests must agree.
//     1. DirectSound notify positions on a looping and a one-shot buffer: in a
//        session there is no wall-clock interval (the run without a snapshot
//        flag keeps it; met in a save it is an invariant error, not a refusal).
//     2. MCI sequencer play with MCI_NOTIFY: no wall timer, saved mid-track,
//        MM_MCINOTIFY posted at the same batch after restore.
//     3. A live AudioContext (browser only): saved, the voice data around the
//        nodes encodes and the graph rides as data (test-snapshot-audio-graph.js
//        rebuilds it).
//     4. --audio-out's byte count survives a restore (--audio-exit-bytes).
const assert = require('assert');
const { createAudioHost } = require('../lib/host-audio');
const { createSnapshotRegistry } = require('../lib/snapshot/registry');
const { registerAudioPart } = require('../lib/snapshot/audio-part');
const codec = require('../lib/snapshot/codec');

// Format 0, 96 ticks/quarter, 120 bpm: one note of 96 ticks = 0.5 s.
const midi = Uint8Array.from([
  0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 0x60,
  0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, 0x0d,
  0x00, 0x90, 0x3c, 0x64, 0x60, 0x80, 0x3c, 0x00, 0x00, 0xff, 0x2f, 0x00,
]);
const ARRAY = 0x1000, PCM = 0x2000, STR = 0x3000, PARMS = 0x3400;

function boot({ session }) {
  const mem = new WebAssembly.Memory({ initial: 2 });
  const u8 = () => new Uint8Array(mem.buffer);
  const readStr = (p, max = 260) => { let s = ''; const b = u8(); for (let i = 0; i < max && b[p + i]; i++) s += String.fromCharCode(b[p + i]); return s; };
  const st = { guestMs: 1000, signals: [], posted: [] };
  const ctx = {
    getMemory: () => mem.buffer,
    // guest == wasm address here; a waveOut header keeps these exports as its
    // memory authority (saved as an exports token, not as closures).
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
  });
  host = { ...audio.imports,
    set_event: h => { st.signals.push(h >>> 0); return 1; },
    post_window_message: (...a) => { st.posted.push(a); return 1; } };
  const registry = createSnapshotRegistry();
  registerAudioPart(registry, ctx, { session });
  const writeStr = (p, s) => { const b = u8(); for (let i = 0; i < s.length; i++) b[p + i] = s.charCodeAt(i); b[p + s.length] = 0; return p; };
  const notify = (id, entries, size) => {
    const dv = new DataView(mem.buffer);
    entries.forEach(([off, h], i) => { dv.setUint32(ARRAY + i * 8, off, true); dv.setUint32(ARRAY + i * 8 + 4, h, true); });
    return host.voice_notify_set(id, ARRAY, entries.length, size) >>> 0;
  };
  // One batch: the loop top (save point), then the per-batch completion pump
  // on the guest clock the batch advanced to.
  const batch = ms => { st.guestMs += ms; audio.pumpWaveOutCompletions(); };
  return { ctx, host, audio, registry, st, mem, writeStr, notify, batch };
}

// Save at the top of batch `at` of `script`, then compare a straight run with
// a restored one up to `end`. script(p, b) runs batch b's guest calls.
function verifyRound(name, setup, script, at, end) {
  const A = boot({ session: true });
  setup(A);
  const signalsA = [], postedA = [];
  let chunks = null, savedMs = 0, savedMem = null;
  for (let b = 0; b < end; b++) {
    if (b === at) {
      assert.strictEqual(A.registry.quiesce(), null, `${name}: quiet at the save point`);
      assert.strictEqual(A.ctx._voices._notifyTimer, null, `${name}: no wall-clock interval in a session`);
      chunks = A.registry.save();
      savedMs = A.st.guestMs;
      savedMem = new Uint8Array(A.mem.buffer).slice();
      // round trip: restore(save(S)) saves S again
    }
    A.st.signals.length = 0; A.st.posted.length = 0;
    script(A, b);
    signalsA.push(A.st.signals.slice()); postedA.push(A.st.posted.slice());
  }
  const digestA = A.registry.digests().audio;

  const C = boot({ session: true });
  new Uint8Array(C.mem.buffer).set(savedMem);
  C.st.guestMs = savedMs;
  return C.registry.restore(chunks).then(() => {
    const again = C.registry.save();
    assert.deepStrictEqual(again.map(c => JSON.stringify(c.json)), chunks.map(c => JSON.stringify(c.json)),
      `${name}: save(load(S)) == S`);
    for (let b = at; b < end; b++) {
      C.st.signals.length = 0; C.st.posted.length = 0;
      script(C, b);
      assert.deepStrictEqual(C.st.signals, signalsA[b], `${name}: batch ${b} signals`);
      assert.deepStrictEqual(C.st.posted, postedA[b], `${name}: batch ${b} posts`);
    }
    assert.strictEqual(C.registry.digests().audio, digestA, `${name}: part digest at the compare point`);
    assert(Buffer.from(C.mem.buffer).equals(Buffer.from(A.mem.buffer)), `${name}: guest memory at the compare point`);
    assert.strictEqual(C.ctx._voices._notifyTimer, null, `${name}: restored run arms no interval`);
    return { signalsA, postedA, at, A, C };
  });
}

(async () => {
  // 0. Without a snapshot flag the pump keeps its 10 ms interval; the part
  //    treats it as an invariant violation (only such a run can hold one).
  {
    const P = boot({ session: false });
    const id = P.host.voice_open(1000, 1, 8);
    assert.strictEqual(P.notify(id, [[25, 10], [0xffffffff, 11]], 100), 0);
    P.host.voice_play_ring(id, PCM, 100, 0, 1);
    assert.notStrictEqual(P.ctx._voices._notifyTimer, null, 'no-snapshot run keeps the wall-clock interval');
    assert.throws(() => P.registry.quiesce(), /snapshot invariant: DirectSound notify pump/);
    P.host.voice_stop(id);
    assert.strictEqual(P.ctx._voices._notifyTimer, null);
    console.log('PASS no snapshot flag: notify pump keeps its wall-clock interval (invariant error in a save)');
  }

  // 1. DirectSound notify, saved while two buffers stream through positions.
  let loopId = 0, shotId = 0;
  const r1 = await verifyRound('dsnotify', p => {
    new Uint8Array(p.mem.buffer, PCM, 400).fill(128);
    loopId = p.host.voice_open(1000, 1, 8);
    shotId = p.host.voice_open(2000, 1, 8);
  }, (p, b) => {
    if (b === 1) {
      assert.strictEqual(p.notify(loopId, [[0, 10], [25, 11], [50, 12], [75, 13], [0xffffffff, 14]], 100), 0);
      p.host.voice_play_ring(loopId, PCM, 100, 0, 1);
    }
    if (b === 2) {
      assert.strictEqual(p.notify(shotId, [[100, 20], [300, 21], [0xffffffff, 22]], 400), 0);
      p.host.voice_play_ring(shotId, PCM, 400, 0, 0);
    }
    if (b === 4) p.host.voice_set_freq(loopId, 1500);   // a rate segment across the save
    if (b === 9) p.host.voice_set_freq(loopId, 1000);
    if (b === 11) p.host.voice_stop(loopId);
    p.batch(37);
  }, 6, 14);
  const after = r1.signalsA.slice(r1.at).flat();
  assert(after.includes(11) && after.includes(13), 'looping positions fire after the save point');
  assert(after.includes(21) && after.includes(22), 'one-shot position and its natural STOP fire after the save point');
  assert(after.includes(14), 'explicit stop sentinel after the save point');
  console.log(`PASS DirectSound notify saved mid-stream at batch ${r1.at}: ${after.length} signals after restore identical, digests equal`);

  // 2. MCI sequencer play with MCI_NOTIFY, saved mid-track.
  const HWND = 0x10042, MM_MCINOTIFY = 0x3B9;
  let mciId = 0;
  const r2 = await verifyRound('mci', p => {
    p.writeStr(STR, 'sequencer');
    mciId = p.host.mci_open(STR, p.writeStr(STR + 0x20, 'music1.mid'), 0x2000);
    new DataView(p.mem.buffer).setUint32(PARMS, HWND, true);
  }, (p, b) => {
    if (b === 1) {
      assert.strictEqual(p.host.mci_command(mciId, 0x0806, 0x1 /* MCI_PLAY, MCI_NOTIFY */, PARMS), 0);
      const dev = p.ctx._mci.devices.get(mciId);
      assert(!dev.timer && !dev.scheduler && !dev.cdTimer, 'guest-clocked MCI play holds no wall timer');
    }
    p.batch(60);
  }, 5, 14);
  const notifyBatch = r2.postedA.findIndex(x => x.length);
  assert(notifyBatch > r2.at, `MM_MCINOTIFY after the save point (batch ${notifyBatch})`);
  assert.deepStrictEqual(r2.postedA[notifyBatch], [[HWND, MM_MCINOTIFY, 1, mciId]]);
  console.log(`PASS MCI sequencer saved mid-track at batch ${r2.at}: MM_MCINOTIFY at batch ${notifyBatch} in both runs`);

  // 2b. waveOut (CALLBACK_EVENT) with WAVEHDRs queued on the guest clock at
  //     the save: WHDR_DONE is written into guest memory and the event set at
  //     the same batches after restore (the header's memory authority is data).
  const HDR = 0x3800, EVT = 0x77;
  let waveId = 0;
  const r2b = await verifyRound('waveout', p => {
    new Uint8Array(p.mem.buffer, PCM, 300).fill(128);
    waveId = p.host.wave_out_open(1000, 1, 8, 5 /* CALLBACK_EVENT */, EVT, 0);
  }, (p, b) => {
    if (b === 1 || b === 2 || b === 3) {
      const hdr = HDR + b * 32, dv = new DataView(p.mem.buffer);
      dv.setUint32(hdr, PCM, true); dv.setUint32(hdr + 4, 100, true); dv.setUint32(hdr + 16, 0x12, true);
      p.host.wave_out_write(waveId, PCM, 100);
      p.host.wave_out_schedule_done(waveId, hdr, hdr, 100);
    }
    p.batch(37);
  }, 4, 14);
  const doneAfter = r2b.signalsA.slice(r2b.at).flat().filter(h => h === EVT).length;
  assert(doneAfter >= 2, `queued headers complete after the save point (${doneAfter})`);
  for (const b of [1, 2, 3])
    assert.strictEqual(new DataView(r2b.C.mem.buffer).getUint32(HDR + b * 32 + 16, true) & 0x11, 1, `header ${b} WHDR_DONE`);
  console.log(`PASS waveOut saved with headers queued at batch ${r2b.at}: ${doneAfter} WHDR_DONE events after restore identical`);

  // 3. A live AudioContext (browser only). Saved: the data encodes, the graph
  //    is data, node fields come back null or are left to the rebuild.
  {
    class Node { connect(n) { return n; } disconnect() {} }
    class AC {
      constructor() { this.currentTime = 0; this.state = 'running'; this.sampleRate = 1000; this.destination = new Node(); }
      createGain() { const n = new Node(); n.gain = { value: 1 }; return n; }
      createStereoPanner() { const n = new Node(); n.pan = { value: 0 }; return n; }
      createBuffer(ch, len, rate) {
        const data = Array.from({ length: ch }, () => new Float32Array(len));
        return { duration: len / rate, getChannelData: c => data[c] };
      }
      createBufferSource() { const n = new Node(); n.playbackRate = { value: 1 }; n.start = () => {}; n.stop = () => {}; return n; }
    }
    const B = boot({ session: true });
    new Uint8Array(B.mem.buffer, PCM, 100).fill(128);
    B.ctx._voices._ac = new AC();
    const id = B.host.voice_open(1000, 1, 8);
    B.host.voice_play_ring(id, PCM, 100, 0, 1);
    assert.strictEqual(B.registry.quiesce(), null, 'a live AudioContext is not refused');
    const [chunk] = B.registry.save();
    const live = B.ctx._voices._map[id];
    const s = codec.decode(chunk.json, chunk.blobs,
      { memory: B.mem, revive: t => (t.audioLive ? null : { exports: t.exports }) });
    const saved = s.shared.voices._map[id];
    let nodes = 0;
    for (const k of Object.keys(live)) {
      const v = live[k];
      if (v && typeof v === 'object' && typeof v.connect === 'function') {
        assert(saved[k] === null || !(k in saved), `node field ${k} not saved`); nodes++;
      }
      else if (k in saved && typeof v !== 'function' && (v === null || typeof v !== 'object'))
        assert.deepStrictEqual(saved[k], v, `voice field ${k} saved as data`);
    }
    assert(nodes > 0, 'the voice held browser nodes');
    const g = s.graph.voices.find(x => x.id === id);
    assert(g && g.ringSec === 0, 'the ring position is saved in the graph');
    B.ctx._voices._ac = null;
    console.log(`PASS live AudioContext saved; voice data around ${nodes} node field(s), ring position in the graph`);
  }

  // 4. --audio-out byte count.
  {
    const D = boot({ session: true });
    D.ctx._audioOutCount.bytes = 12345;
    const chunks = D.registry.save();
    const E = boot({ session: true });
    await E.registry.restore(chunks);
    assert.strictEqual(E.ctx._audioOutCount.bytes, 12345);
    console.log('PASS --audio-out byte count restored');
  }
})().catch(e => { console.error(e); process.exit(1); });
