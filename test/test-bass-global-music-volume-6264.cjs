'use strict';
// Authored guest compatibility fixtures; actual production voice graph/PCM.
const assert = require('node:assert/strict');
const prior = require('./test-bass-music-volume-6248.cjs');
const eight = require('./test-bass-music-8bit-6224.cjs');
const mono = require('./test-bass-music-mono-6236.cjs');
const player = require('../lib/it-bass-player');
const {createSnapshotRegistry} = require('../lib/snapshot/registry');
const {registerAudioPart} = require('../lib/snapshot/audio-part');
const literals = eight.load('./test-bass-music-volume-6248.cjs',
  ['module.exports = {bits,', 'module.exports = {formatLiteral, snapshotLiteral, bits,']);
const clone = x => structuredClone(x);
const globals = [0, 10000, 5000, 3333, 1, 9999];
const invalid = [-1, 10001, 0x7fffffff, 0x80000000, 0xffffffff];
const set = (a, v) => a.h.bass_music_control(0, 11, v);
function exact(a, s, g, volume = s.volume === undefined ? 1 : s.volume) {
  return prior.gain(a.ctx, s, volume * (g / 10000));
}
async function consumer(createHost) {
  for (const flag of prior.flags) {
    const a = prior.make(createHost, mono.moduleBytes(), flag);
    try {
      const {h, id, ctx, ac} = a, s = a.s(), original = clone(s);
      assert.equal(Object.hasOwn(ctx._bassMusicSnapshot.capture(), 'globalMusicVolume'), false);
      assert.equal(set(a, 10000), 1); assert.deepEqual(s, original);
      assert.equal(Object.hasOwn(ctx._bassMusicSnapshot.capture(), 'globalMusicVolume'), false);
      assert.equal(set(a, 3333), 1);
      assert.equal(h.bass_music_control(id, 9, prior.bits(Math.fround(1 / 3))), 1);
      assert.equal(h.bass_music_control(id, 0, 1), 1); exact(a, s, 3333);
      const pcm = prior.literal(4096, flag);
      assert.deepEqual(Buffer.concat(a.records), pcm); prior.planes(ac, 0, pcm, flag);
      for (const volume of [0, .5, Math.fround(1 / 3), 1]) {
        assert.equal(h.bass_music_control(id, 9, prior.bits(volume)), 1); exact(a, s, 3333, volume);
      }
      h.bass_music_control(id, 9, prior.bits(Math.fround(1 / 3)));
      const record = clone(s), state = clone(player.inspect(s)), n = a.records.length, voice = s.voice;
      for (const g of globals) {
        assert.equal(set(a, g), 1); exact(a, s, g);
        assert.deepEqual(s, record, 'config never mutates musical or channel record');
        assert.deepEqual(player.inspect(s), state); assert.equal(s.voice, voice); assert.equal(a.records.length, n);
      }
      const frozen = clone(ctx._bassMusicSnapshot.capture());
      for (const bad of [...invalid, NaN, Infinity, .5]) {
        assert.equal(set(a, bad), -20); assert.deepEqual(ctx._bassMusicSnapshot.capture(), frozen); exact(a, s, 9999);
      }
      h.bass_music_control(id, 1, 0); const pos = ctx._voices.getPos(s.voice);
      set(a, 5000); exact(a, s, 5000); a.tick(100); assert.equal(ctx._voices.getPos(s.voice), pos);
      h.bass_music_control(id, 0, 0); exact(a, s, 5000);
      h.bass_music_control(0, 5, 0); const frontier = s.frame; set(a, 1); exact(a, s, 1);
      a.tick(200); assert.equal(s.frame, frontier); h.bass_music_control(0, 4, 0); exact(a, s, 1);
      h.bass_music_control(id, 2, 0); assert.equal(s.voice, 0);
      set(a, 3333); h.bass_music_control(id, 0, 1); exact(a, s, 3333);
      const saved = a.registry.save(), ms = a.ms, before = clone(s);
      set(a, 0); exact(a, s, 0); await a.registry.restore(saved); a.ms = ms;
      const restored = a.s(); assert.deepEqual(restored, before); exact(a, restored, 3333);
      h.bass_music_control(0, 7, 0); assert.equal(ctx._bassMusicSnapshot.capture().records.size, 0);
      assert.equal(ctx._bassMusicSnapshot.capture().globalMusicVolume, 3333, 'Free preserves configuration');
      set(a, 10000); assert.equal(Object.hasOwn(ctx._bassMusicSnapshot.capture(), 'globalMusicVolume'), false);
    } finally { a.close(); }
  }
  console.log('PASS MUSIC global exact gain, all48 flags/literal PCM, lifecycle/snapshot/Free');
}
function shared(createHost = require('../lib/host-imports').createHostImports) {
  const a = prior.make(createHost), memory = new ArrayBuffer(1 << 20);
  const ctx = {getMemory: () => memory, sharedAudio: a.ctx.sharedAudio, _audioCtx: a.ac};
  const h = createHost(ctx).host, raw = mono.moduleBytes();
  new Uint8Array(memory, 32, raw.length).set(raw);
  try {
    const id = h.bass_music_load(32, raw.length, 0, 8000) >>> 0, s = a.s();
    assert.equal(id >>> 24, 0xb3);
    const s2 = ctx._bassMusicSnapshot.capture().records.get(id);
    const sample = a.ctx._voices.open(8000, 1, 16); a.ctx._voices.setGain(sample, .7);
    a.h.bass_music_control(a.id, 9, prior.bits(.5));
    h.bass_music_control(id, 9, prior.bits(Math.fround(1 / 3)));
    a.h.bass_music_control(a.id, 0, 1); h.bass_music_control(id, 0, 1);
    const bus = a.ctx._voices._map[s.voice].master;
    bus.gain.value = .375;
    for (const g of globals) {
      assert.equal(h.bass_music_control(0, 11, g), 1); exact(a, s, g); exact(a, s2, g);
      assert.equal(a.ctx._voices._map[sample].gainValue, .7); assert.equal(bus.gain.value, .375);
    }
    h.bass_music_control(id, 2, 0); set(a, 5000); h.bass_music_control(id, 0, 1); exact(a, s2, 5000);
    a.ctx._voices.close(sample);
  } finally { a.close(); ctx.stopAudio(); }
  console.log('PASS two distinct HMUSIC volumes/shared owner/new voice/sample+master independence');
}
async function formats(createHost) {
  for (const [kind, source] of [['q', require('./test-it-retrigger-6172.cjs')], ['sd', require('./test-it-note-delay-6184.cjs')]]) {
    for (const vector of source.formatVectors()) for (const flag of [0, 0x200, 1, 0x201, 0x100, 0x300, 2, 0x202, 3, 0x203, 0x102, 0x302]) {
      const a = prior.make(createHost, vector.bytes, flag);
      try {
        set(a, 3333); a.h.bass_music_control(a.id, 9, prior.bits(Math.fround(1 / 3)));
        a.h.bass_music_control(a.id, 0, 1); exact(a, a.s(), 3333);
        const expected = literals.formatLiteral(kind, vector, flag);
        assert.deepEqual(Buffer.concat(a.records), expected); prior.planes(a.ac, 0, expected, flag);
        const n = a.records.length; set(a, 0); a.tick(1000);
        assert.equal(a.s().state, 0); assert.equal(a.s().voice, 0); assert.equal(a.records.length, n);
        a.h.bass_music_control(a.id, 0, 1); exact(a, a.s(), 0);
        assert.deepEqual(Buffer.concat(a.records.slice(n)), expected);
      } finally { a.close(); }
    }
  }
  for (const flag of [0x10200, 0x10201, 0x10300, 0x10202, 0x10203, 0x10302]) {
    const a = prior.make(createHost, mono.snapshotSong(), flag);
    try {
      set(a, 3333); a.h.bass_music_control(a.id, 0, 1); exact(a, a.s(), 3333);
      const state = clone(player.inspect(a.s())), n = a.records.length;
      assert(state.voice.delayedNotes.some(d => !d.fired)); assert(state.voice.voices.filter(v => v && !v.ended).length >= 2);
      for (const g of globals) { set(a, g); exact(a, a.s(), g); assert.deepEqual(player.inspect(a.s()), state); assert.equal(a.records.length, n); }
      const save = a.registry.save(), ms = a.ms; a.tick(375);
      const output = a.records.slice(n), after = clone(player.inspect(a.s()));
      const bytesPerFrame = (flag & 2 ? 1 : 2) * (flag & 1 ? 1 : flag & 0x100 ? 4 : 2);
      const literal = literals.snapshotLiteral(flag);
      assert.deepEqual(Buffer.concat(a.records), literal.subarray(0, 7096 * bytesPerFrame));
      await a.registry.restore(save); a.ms = ms; exact(a, a.s(), 9999);
      const at = a.records.length; a.tick(375); assert.deepEqual(a.records.slice(at), output); assert.deepEqual(player.inspect(a.s()), after);
    } finally { a.close(); }
  }
  console.log('PASS all22 formats x all output formats/mono/ramp, literal PCM/C00 drain/pendingSD+NNA snapshot');
}
async function publicSuite(module, tid = 1) {
  const ac = prior.graph(), a = prior.fixture(module, ac), {call, alloc, put, ctx} = a;
  try {
    const t = a.thread(tid); assert.equal(call('GetCurrentThreadId', [], t), tid);
    call('SetLastError', [0x62640000 + tid], t);
    for (const cfg of [4, 5, 12345]) {
      assert.equal(call('BASS_SetConfig', [cfg, 0], t), 0); assert.equal(call('BASS_ErrorGetCode', [], t), 8);
    }
    for (const g of [0, 10000, 3333]) { assert.equal(call('BASS_SetConfig', [6, g], t), 1); assert.equal(call('BASS_ErrorGetCode', [], t), 0); }
    for (const g of invalid) { assert.equal(call('BASS_SetConfig', [6, g], t), 0); assert.equal(call('BASS_ErrorGetCode', [], t), 20); }
    assert.equal(call('BASS_Init', [-1, 8000, 0, 0, 0], t), 1);
    const bassBase = require('../lib/region-map.generated').BASE.BASS_STATE;
    const stored = () => new DataView(a.memory.buffer).getUint32(bassBase + 28, true);
    assert.equal(stored(), 3334, 'Init retains explicitly stored config6 (optional encoding)');
    const raw = mono.moduleBytes(), p = alloc(65536), path = alloc(64);
    for (const flag of prior.flags) for (const file of [false, true]) {
      put(p, raw, t); put(path, Buffer.from('C:\\global6264.it\0'), t);
      a.vfs.files.set('c:\\global6264.it', {data: Buffer.from(raw), attrs: 32});
      const id = call('BASS_MusicLoad', [file ? 0 : 1, file ? path : p, 0, 0, file ? 0 : raw.length, flag, 8000], t);
      assert.equal(id >>> 24, 0xb3); put(p, Buffer.alloc(raw.length, 0xcc), t); a.vfs.files.get('c:\\global6264.it').data.fill(0xcc);
      const s = a.music().records.get(id); assert.deepEqual(Buffer.from(s.bytes), raw);
      assert.equal(call('BASS_ChannelSetAttribute', [id, 2, 0x3eaaaaab], t), 1);
      const at = a.records.length, ab = ac.buffers.length;
      assert.equal(call('BASS_ChannelPlay', [id, 1], t), 1); exact(a, s, 3333);
      const expected = prior.literal(4096, flag); assert.deepEqual(Buffer.concat(a.records.slice(at).map(r => r.pcm)), expected); prior.planes(ac, ab, expected, flag);
      const before = clone(s), n = a.records.length;
      for (const g of globals) {
        assert.equal(call('BASS_SetConfig', [6, g], t), 1); exact(a, s, g); assert.deepEqual(s, before); assert.equal(a.records.length, n);
        assert.equal(stored(), g === 10000 ? 0 : g + 1);
      }
      const state = clone(a.music());
      for (const g of invalid) {
        assert.equal(call('BASS_SetConfig', [6, g], t), 0); assert.equal(call('BASS_ErrorGetCode', [], t), 20); assert.deepEqual(a.music(), state); exact(a, s, 9999);
        assert.equal(stored(), 10000, 'invalid request leaves config6 untouched');
      }
      for (const cfg of [0, 7, 0x80000006, 0xffffffff]) {
        assert.equal(call('BASS_SetConfig', [cfg, 5000], t), 0); assert.equal(call('BASS_ErrorGetCode', [], t), 20); assert.deepEqual(a.music(), state);
      }
      assert.equal(call('BASS_SetConfig', [4, 4321], t), 1); exact(a, s, 9999);
      assert.equal(call('BASS_SetConfig', [5, 0xffffffff], t), 1); exact(a, s, 9999);
      call('BASS_ChannelPause', [id], t); call('BASS_SetConfig', [6, 5000], t); exact(a, s, 5000);
      call('BASS_ChannelPlay', [id, 0], t); exact(a, s, 5000);
      call('BASS_Pause', [], t); call('BASS_SetConfig', [6, 1], t); exact(a, s, 1); call('BASS_Start', [], t); exact(a, s, 1);
      call('BASS_ChannelStop', [id], t); call('BASS_SetConfig', [6, 3333], t);
      const rn = a.records.length; call('BASS_ChannelPlay', [id, 1], t); exact(a, s, 3333);
      assert.deepEqual(Buffer.concat(a.records.slice(rn).map(r => r.pcm)), expected);
      call('BASS_MusicFree', [id], t); assert.equal(s.bytes, null);
      // Dispose graph fixtures between cases, while keeping production owners.
      ac.buffers.length = 0; ac.sources.length = 0; a.records.length = 0;
    }
    assert.equal(call('BASS_Free', [], t), 1); assert.equal(a.music().globalMusicVolume, 3333);
    assert.equal(stored(), 3334);
    assert.equal(call('BASS_Free', [], t), 0); assert.equal(call('BASS_ErrorGetCode', [], t), 8); assert.equal(a.music().globalMusicVolume, 3333);
    assert.equal(call('BASS_Init', [-1, 8000, 0, 0, 0], t), 1);
    put(p, raw, t); const id = call('BASS_MusicLoad', [1, p, 0, 0, raw.length, 0, 8000], t);
    call('BASS_ChannelPlay', [id, 1], t); const s = a.music().records.get(id); exact(a, s, 3333, 1);
    assert.equal(Object.hasOwn(s, 'volume'), false); call('BASS_SetConfig', [6, 10000], t); exact(a, s, 10000, 1);
    assert.equal(Object.hasOwn(a.music(), 'globalMusicVolume'), false);
    assert.equal(call('GetLastError', [], t), 0x62640000 + tid);
    console.log('PASS checked PE actualTID' + tid + ' config4/5/6/lifecycle/errors/PCM/gain');
  } finally { a.close(); }
}
async function publicFormats(module, kind) {
  const source = require(kind === 'q' ? './test-it-retrigger-6172.cjs' : './test-it-note-delay-6184.cjs');
  const ac = prior.graph(), a = prior.fixture(module, ac), {call, alloc, put, ctx} = a;
  try {
    call('BASS_Init', [-1, 8000, 0, 0, 0]); call('BASS_SetConfig', [6, 3333]);
    const p = alloc(65536), path = alloc(64);
    for (const vector of source.formatVectors()) for (const flag of [0, 0x200, 1, 0x201, 0x100, 0x300, 2, 0x202, 3, 0x203, 0x102, 0x302]) for (const file of [false, true]) {
      put(p, vector.bytes); put(path, Buffer.from('C:\\formats6264.it\0'));
      a.vfs.files.set('c:\\formats6264.it', {data: Buffer.from(vector.bytes), attrs: 32});
      const id = call('BASS_MusicLoad', [file ? 0 : 1, file ? path : p, 0, 0, file ? 0 : vector.bytes.length, flag, 8000]);
      assert.equal(id >>> 24, 0xb3); put(p, Buffer.alloc(vector.bytes.length, 0xcc)); a.vfs.files.get('c:\\formats6264.it').data.fill(0xcc);
      call('BASS_ChannelSetAttribute', [id, 2, 0x3eaaaaab]); call('BASS_ChannelPlay', [id, 1]);
      const s = a.music().records.get(id), expected = literals.formatLiteral(kind, vector, flag); exact(a, s, 3333);
      assert.deepEqual(Buffer.concat(a.records.map(r => r.pcm)), expected); prior.planes(ac, 0, expected, flag);
      const n = a.records.length; a.tick(1000); assert.equal(s.state, 0); assert.equal(s.voice, 0); assert.equal(a.records.length, n);
      call('BASS_ChannelPlay', [id, 1]); exact(a, s, 3333); assert.deepEqual(Buffer.concat(a.records.slice(n).map(r => r.pcm)), expected);
      call('BASS_ChannelStop', [id]); call('BASS_MusicFree', [id]); assert.equal(s.bytes, null);
      ac.buffers.length = 0; ac.sources.length = 0; a.records.length = 0;
    }
    console.log('PASS public all22 ' + kind + ' sample formats/all output/mono/ramp memory+file/private PCM/C00 drain');
  } finally { a.close(); }
}
async function publicPending(module) {
  const ac = prior.graph(), a = prior.fixture(module, ac), {call, alloc, put, ctx} = a;
  try {
    call('BASS_Init', [-1, 8000, 0, 0, 0]);
    const p = alloc(65536);
    for (const flag of [0x10200, 0x10201, 0x10300, 0x10202, 0x10203, 0x10302]) {
      ac.currentTime = Math.ceil(ac.currentTime); a.ms = ac.currentTime * 1000;
      const raw = mono.snapshotSong(); put(p, raw); const id = call('BASS_MusicLoad', [1, p, 0, 0, raw.length, flag, 8000]);
      assert.equal(id >>> 24, 0xb3); put(p, Buffer.alloc(raw.length, 0xcc)); call('BASS_ChannelSetAttribute', [id, 2, 0x3eaaaaab]); call('BASS_ChannelPlay', [id, 1]);
      const s = a.music().records.get(id), state = clone(player.inspect(s)), n = a.records.length;
      assert(state.voice.delayedNotes.some(d => !d.fired)); assert(state.voice.voices.filter(v => v && !v.ended).length >= 2);
      for (const g of globals) { call('BASS_SetConfig', [6, g]); exact(a, s, g); assert.deepEqual(player.inspect(s), state); assert.equal(a.records.length, n); }
      const registry = createSnapshotRegistry(); registerAudioPart(registry, ctx, {session: true});
      const saved = registry.save(), ms = a.ms; a.tick(375);
      const output = a.records.slice(n).map(r => r.pcm), after = clone(player.inspect(s));
      const frameBytes = (flag & 2 ? 1 : 2) * (flag & 1 ? 1 : flag & 0x100 ? 4 : 2);
      assert.deepEqual(Buffer.concat(a.records.map(r => r.pcm)), literals.snapshotLiteral(flag).subarray(0, 7096 * frameBytes));
      await registry.restore(saved); a.ms = ms; const restored = a.music().records.get(id); exact(a, restored, 9999);
      assert.deepEqual(player.inspect(restored), state); const at = a.records.length; a.tick(375);
      assert.deepEqual(a.records.slice(at).map(r => r.pcm), output); assert.deepEqual(player.inspect(restored), after);
      call('BASS_MusicFree', [id]); ac.buffers.length = 0; ac.sources.length = 0; a.records.length = 0;
    }
    console.log('PASS public pending SD/liveNNA snapshot all output/mono literal PCM/gain replay');
  } finally { a.close(); }
}
async function main() { await consumer(); shared(); await formats(); }
if (require.main === module) main().catch(e => { console.error(e); process.exitCode = 1; });
module.exports = {consumer, shared, formats, publicSuite, publicFormats, publicPending, globals, invalid, exact};
