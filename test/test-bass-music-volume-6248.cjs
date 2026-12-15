'use strict';
// Authored guest API/audio fixtures. No reference DLL, browser or original game.
const assert = require('node:assert/strict');
const mono = require('./test-bass-music-mono-6236.cjs');
const eight = require('./test-bass-music-8bit-6224.cjs');
const floats = require('./test-bass-music-float-6216.cjs');
const nearest = require('./test-bass-music-noninter-6204.cjs');
const player = require('../lib/it-bass-player');
const {createSnapshotRegistry} = require('../lib/snapshot/registry');
const {registerAudioPart} = require('../lib/snapshot/audio-part');
const clone = x => structuredClone(x);
const flags = [...nearest.flags.map(x => x[0]), ...eight.flags, ...floats.flags, ...mono.flags];
const values = [0, .5, Math.fround(1 / 3), 1, -0, 2 ** -149, 1 - 2 ** -24];
const invalidBits = [0x7fc00000, 0x7f800001, 0xffc00001, 0x7f800000, 0xff800000,
  0xbf800000, 0x80000001, 0x3f800001, 0x40000000, 0x7f7fffff];
function bits(value) { const b = Buffer.alloc(4); b.writeFloatLE(value); return b.readUInt32LE(); }
function graph() {
  // Keep the maintained production consumer harness, adding observable edges
  // and AudioParam writes. PCM still passes through real VoiceManager code.
  const ac = eight.fakeAudioContext();
  for (const name of ['createGain', 'createStereoPanner', 'createBufferSource']) {
    const make = ac[name].bind(ac);
    ac[name] = (...args) => {
      const n = make(...args); n.edges = []; n.connect = other => { n.edges.push(other); };
      if (n.gain) {
        let value = n.gain.value; n.gain.writes = [];
        Object.defineProperty(n.gain, 'value', {enumerable: true, get: () => value,
          set: x => { value = x; n.gain.writes.push(x); }});
      }
      return n;
    };
  }
  return ac;
}
function gain(ctx, s, value) {
  const v = ctx._voices._map[s.voice]; assert(v, 'existing production voice');
  assert.equal(v.gainValue, value, 'linear voice parameter, exact binary32 argument');
  assert.equal(v.gain.gain.value, value, 'ACTUAL production GainNode AudioParam');
  if (!v.paused) assert(v.sources.size > 0, 'running voice has actual scheduled sources');
  for (const src of v.sources) assert(src.edges.includes(v.gain), 'actual submitted source connected to this gain');
  assert(v.gain.edges.includes(v.pan || v.master));
  if (v.pan) assert(v.pan.edges.includes(v.master));
  assert.equal(v.master, v.audioContext._wineWaveBus);
  return v;
}
function encode(values, flag) {
  const width = flag & 1 ? 1 : flag & 0x100 ? 4 : 2, b = Buffer.alloc(values.length * width);
  values.forEach((v, i) => { if (flag & 1) b[i] = 128 + Math.max(-128, Math.min(127, Math.trunc(v * 128)));
    else if (flag & 0x100) b.writeFloatLE(v, i * 4);
    else b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.trunc(v * 32768))), i * 2); });
  return b;
}
function literal(count, flag, c5 = 8363) {
  const wave = [.25, .125, -.125, -.25], attack = [.03125, .03125, -.046875, -.125, .15625, .09375, -.109375, -.25];
  const out = []; let cursor = 0;
  for (let i = 0; i < count; i++) {
    const v = flag & 0x200 && i < 8 ? attack[i] : wave[Math.min(3, Math.floor(cursor + .5))];
    if (flag & 2) out.push(v / 2); else out.push(v, 0);
    cursor = (cursor + c5 / 8000) % 4;
  }
  return encode(out, flag);
}
function planes(ac, from, expected, flag) {
  const channels = flag & 2 ? 1 : 2, width = flag & 1 ? 1 : flag & 0x100 ? 4 : 2;
  let at = 0;
  for (const b of ac.buffers.slice(from)) {
    assert.equal(b.numberOfChannels, channels);
    for (let i = 0; i < b.length; i++) for (let ch = 0; ch < channels; ch++) {
      const offset = (at + i * channels + ch) * width;
      const v = flag & 1 ? (expected[offset] - 128) / 128 : flag & 0x100 ? expected.readFloatLE(offset) : expected.readInt16LE(offset) / 32768;
      assert.equal(b.getChannelData(ch)[i], v, 'ALL production PCM planes unchanged by output gain');
    }
    at += b.length * channels;
  }
  assert.equal(at * width, expected.length);
}
function make(createHost = require('../lib/host-imports').createHostImports, bytes = mono.moduleBytes(), flag = 0) {
  const ac = graph(), memory = new ArrayBuffer(1 << 20); let ms = 0;
  const ctx = {getMemory: () => memory, _audioCtx: ac, sharedAudio: {audioClockMs: () => ms}}, h = createHost(ctx).host;
  new Uint8Array(memory, 32, bytes.length).set(bytes);
  const id = h.bass_music_load(32, bytes.length, flag, 8000) >>> 0; assert.equal(id >>> 24, 0xb3);
  new Uint8Array(memory, 32, bytes.length).fill(0xcc);
  const s = () => ctx._bassMusicSnapshot.capture().records.get(id), records = [], write = ctx._voices.writeStream;
  ctx._voices.writeStream = function(id, p, n, data) { records.push(Buffer.from(data.subarray(p, p + n))); return write.call(this, id, p, n, data); };
  const registry = createSnapshotRegistry(); registerAudioPart(registry, ctx, {session: true});
  return {ac, ctx, h, id, s, records, registry, tick(dt) { ms += dt; ac.advance(dt / 1000); h.bass_music_control(id, 3, 0); },
    get ms() { return ms; }, set ms(value) { ms = value; }, close() { ctx.stopAudio(); }};
}
async function consumer(createHost) {
  for (const flag of flags) {
    const a = make(createHost, mono.moduleBytes(), flag), {h, id, ctx, ac, records} = a;
    try {
      const s = a.s(); assert.equal(Object.hasOwn(s, 'volume'), false, 'no absent default field');
      const before = clone(s);
      for (const value of values) {
        assert.equal(h.bass_music_control(id, 9, bits(value)), 1);
        assert.equal(s.voice, 0); assert.equal(s.frame, 0); assert.equal(records.length, 0);
      }
      assert.deepEqual(s, {...before, volume: values.at(-1)});
      assert.equal(h.bass_music_control(id, 9, bits(Math.fround(1 / 3))), 1);
      assert.equal(h.bass_music_control(id, 0, 1), 1); gain(ctx, s, Math.fround(1 / 3));
      assert.deepEqual(ctx._voices._map[s.voice].gain.gain.writes, [Math.fround(1 / 3)], 'new voice gain applied once before submission');
      assert.deepEqual(Buffer.concat(records), literal(4096, flag)); planes(ac, 0, literal(4096, flag), flag);
      const state = clone(player.inspect(s)), frame = s.frame, n = records.length;
      const v = ctx._voices._map[s.voice], voice = s.voice, pos = ctx._voices.getPos(voice), bytesWritten = v.bytesWritten;
      const meter = h.audio_mixer_get_peak(1), sources = [...v.sources];
      for (const value of values) {
        const writes = v.gain.gain.writes.length;
        assert.equal(h.bass_music_control(id, 9, bits(value)), 1); gain(ctx, s, value);
        assert.equal(v.gain.gain.writes.length, writes + 1, 'one gain application');
        assert.equal(s.voice, voice); assert.deepEqual([...v.sources], sources);
        assert.equal(ctx._voices.getPos(voice), pos); assert.equal(v.bytesWritten, bytesWritten);
        assert.equal(s.frame, frame); assert.equal(records.length, n); assert.deepEqual(player.inspect(s), state);
        assert.equal(h.audio_mixer_get_peak(1), meter, 'existing raw fallback meter policy retained');
      }
      const frozen = clone(s), audio = a.registry.save();
      const frozenWrites = v.gain.gain.writes.length;
      for (const word of invalidBits) {
        assert.equal(h.bass_music_control(id, 9, word), -20);
        assert.deepEqual(s, frozen); assert.deepEqual(a.registry.save(), audio, 'invalid volume fully atomic');
        assert.equal(v.gain.gain.writes.length, frozenWrites, 'invalid calls never touch AudioParam');
      }
      for (const bad of [0, 1, 0xb300ffff, id + 1, 0xb1000001, 0xb2000001]) {
        assert.equal(h.bass_music_control(bad, 9, bits(.5)), -5);
        assert.equal(h.bass_music_control(bad, 10, 0), -5);
        assert.deepEqual(a.registry.save(), audio);
      }
      assert.equal(h.bass_music_control(id, 10, 0), -19);
      assert.deepEqual(a.registry.save(), audio);
      assert.equal(v.gain.gain.writes.length, frozenWrites);
      h.bass_music_control(id, 1, 0);
      assert.equal(h.bass_music_control(id, 9, bits(Math.fround(1 / 3))), 1); gain(ctx, s, Math.fround(1 / 3));
      a.tick(125); assert.equal(ctx._voices.getPos(voice), pos); assert.equal(s.frame, frame);
      h.bass_music_control(id, 0, 0); gain(ctx, s, Math.fround(1 / 3));
      h.bass_music_control(0, 5, 0); h.bass_music_control(id, 9, bits(.5));
      gain(ctx, s, .5); a.tick(125); assert.equal(s.frame, frame);
      h.bass_music_control(0, 4, 0); gain(ctx, s, .5);
      // The IT global/sample/channel volumes already live in the PCM; apply
      // this channel gain once, then retain independent WAVE/master gains.
      h.audio_mixer_set_volume(1, 0x55555555); h.audio_mixer_set_volume(0, 0x99999999);
      assert.equal(ac._wineWaveBus.gain.value, 1 / 3); assert.equal(ac._wineMaster.gain.value, .6);
      assert.equal(v.gain.gain.value * ac._wineWaveBus.gain.value * ac._wineMaster.gain.value, 0.09999999999999999);
      h.audio_mixer_set_mute(1, 1); assert.equal(ac._wineWaveBus.gain.value, 0); gain(ctx, s, .5);
      h.audio_mixer_set_mute(1, 0);
      const save = a.registry.save(), ms = a.ms, at = records.length;
      a.tick(125); const expected = records.slice(at).map(Buffer.from), expectedState = clone(player.inspect(s));
      await a.registry.restore(save); a.ms = ms; const restored = a.s(); gain(ctx, restored, .5);
      const next = records.length; a.tick(125);
      assert.deepEqual(records.slice(next), expected); assert.deepEqual(player.inspect(restored), expectedState);
      const restart = records.length, buffers = ac.buffers.length;
      h.bass_music_control(id, 0, 1); gain(ctx, restored, .5);
      assert.deepEqual(ctx._voices._map[restored.voice].gain.gain.writes, [.5]);
      assert.deepEqual(Buffer.concat(records.slice(restart)), literal(4096, flag)); planes(ac, buffers, literal(4096, flag), flag);
      const stopVoice = restored.voice, close = ctx._voices.close; let closes = 0;
      ctx._voices.close = function(id) { if (id === stopVoice) closes++; return close.call(this, id); };
      h.bass_music_control(id, 2, 0); h.bass_music_control(id, 2, 0); assert.equal(closes, 1);
      assert.equal(restored.volume, .5); assert.equal(restored.voice, 0);
      h.bass_music_control(id, 9, bits(0)); h.bass_music_control(id, 0, 0); gain(ctx, restored, 0);
      h.bass_music_control(id, 8, 0); assert.equal(h.bass_music_control(id, 9, bits(1)), -5);
      assert.equal(Object.keys(ctx._voices._map).length, 0); assert.equal(a.s(), undefined);
      assert.equal(records.length > 0, true);
    } finally { a.close(); }
  }
  console.log('PASS HMUSIC volume production GainNode, precise bits/atomicity/composition/persistence: ' + flags.length + ' flag combinations');
}
function formatLiteral(kind, vector, flag) {
  if (flag & 2) return mono.literalFormat(kind, vector, flag);
  const {left, right, bits, channels} = vector.literal, total = kind === 'q' ? 2880 : 1920;
  const ramp = !!(flag & 0x200), out = Array((total + (ramp ? 8 : 0)) * 2).fill(0);
  const volumes = [63,63,42,42,28,28,29,30,31,32,33,34,34,34,34,34,34,34];
  let cursor = 0, last = [0,0], tail = [0,0], since = 0, volume = 63;
  for (let f = kind === 'q' ? 0 : 320; f < total; f++) {
    const tick = Math.floor(f / 160), reset = kind === 'q' ? f % 160 === 0 && (tick === 2 || tick === 4 || tick >= 6 && tick <= 11) : f === 640;
    if (reset) { cursor = 0; since = 0; tail = last; if (kind === 'sd') volume = 31; }
    const gain = ramp ? Math.min(1, (since + 1) / 8) : 1, index = Math.min(127, Math.floor(cursor + .5));
    const unit = bits === 16 ? 32768 : 128, v = kind === 'q' ? volumes[tick] : volume;
    last = [left[index] / unit * v / 64 * .75 * gain, (channels === 2 ? right : left)[index] / unit * v / 64 * .25 * gain];
    for (let ch = 0; ch < 2; ch++) out[f * 2 + ch] = (0 + Math.fround(last[ch] + (ramp ? tail[ch] * Math.max(0, (7 - since) / 8) : 0))) / 2;
    cursor = (cursor + 8363 / 8000) % 128; since++;
  }
  if (ramp) for (let f = 0; f < 8; f++) for (let ch = 0; ch < 2; ch++) out[(total + f) * 2 + ch] = (0 + Math.fround(last[ch] * (7 - f) / 8)) / 2;
  return encode(out, flag);
}
function snapshotLiteral(flag) {
  if (flag & 2) return mono.snapshotLiteral(flag);
  // The song is hard left. Its independent FLOAT mono literal is half of
  // left; retain its precision before the requested output quantization.
  const b = mono.snapshotLiteral(0x102), values = [];
  for (let i = 0; i < b.length / 4; i++) values.push(b.readFloatLE(i * 4) * 2, 0);
  return encode(values, flag);
}
async function formats(createHost) {
  let cases = 0;
  for (const [kind, source] of [['q', require('./test-it-retrigger-6172.cjs')], ['sd', require('./test-it-note-delay-6184.cjs')]]) {
    for (const vector of source.formatVectors()) for (const flag of [0, 0x200, 1, 0x201, 0x100, 0x300, 2, 0x202, 3, 0x203, 0x102, 0x302]) {
      const a = make(createHost, vector.bytes, flag);
      try {
        const s = a.s(), expected = formatLiteral(kind, vector, flag);
        a.h.bass_music_control(a.id, 9, bits(Math.fround(1 / 3)));
        assert.equal(a.h.bass_music_control(a.id, 0, 1), 1); gain(a.ctx, s, Math.fround(1 / 3));
        assert.deepEqual(Buffer.concat(a.records), expected, 'ALL22 formats Q/SD/ramp literal raw PCM');
        planes(a.ac, 0, expected, flag);
        const r = require('../lib/it-renderer').createRenderer(vector.bytes, 8000, {ramp: !!(flag & 0x200)});
        try { r.render(s.frame); assert.deepEqual(player.inspect(s), r.getState(), 'whole state/events/RNG'); } finally { r.dispose(); }
        const n = a.records.length; a.tick(1000);
        assert.equal(s.state, 0); assert.equal(s.voice, 0); assert.equal(a.records.length, n, 'C00 zero-drain submits no extra PCM');
        const at = a.records.length; a.h.bass_music_control(a.id, 0, 1); gain(a.ctx, s, Math.fround(1 / 3));
        assert.deepEqual(Buffer.concat(a.records.slice(at)), expected, 'restart ALL byte PCM');
        a.h.bass_music_control(a.id, 8, 0); assert.equal(s.bytes, null); cases++;
      } finally { a.close(); }
    }
  }
  for (const flag of [0x10200, 0x10201, 0x10300, 0x10202, 0x10203, 0x10302]) {
    const a = make(createHost, mono.snapshotSong(), flag);
    try {
      a.h.bass_music_control(a.id, 9, bits(.5)); a.h.bass_music_control(a.id, 0, 1);
      const s = a.s(), state = clone(player.inspect(s));
      assert.equal(s.frame, 4096);
      assert(state.voice.delayedNotes.some(d => !d.fired));
      assert(state.voice.voices.filter(v => v && !v.ended).length >= 2);
      const submittedBefore = a.records.length;
      for (const value of [0, Math.fround(1 / 3), 1, .5]) {
        assert.equal(a.h.bass_music_control(a.id, 9, bits(value)), 1); gain(a.ctx, s, value);
        assert.deepEqual(player.inspect(s), state, 'live NNA/pending SD gain change preserves entire state');
        assert.equal(s.frame, 4096); assert.equal(a.records.length, submittedBefore);
      }
      const save = a.registry.save(), ms = a.ms, n = a.records.length;
      a.tick(375); const expected = a.records.slice(n).map(Buffer.from), after = clone(player.inspect(s));
      await a.registry.restore(save); a.ms = ms;
      assert.deepEqual(player.inspect(a.s()), state, 'pending SD/live NNA full state restored'); gain(a.ctx, a.s(), .5);
      const rn = a.records.length; a.tick(375);
      assert.deepEqual(a.records.slice(rn), expected); assert.deepEqual(player.inspect(a.s()), after);
      const all = snapshotLiteral(flag);
      // The exact independent mono tail literal is also checked after replay.
      const submitted = Buffer.concat(a.records.slice(0, n).concat(a.records.slice(rn)));
      assert.deepEqual(submitted, all.subarray(0, submitted.length));
    } finally { a.close(); }
  }
  console.log('PASS volume ' + cases + ' all22 Q/SD format/ramp literal/planes/state/C00/restart and6 pending-SD/live-NNA snapshots');
}
function isolation(createHost) {
  for (const flag of [0, 1, 0x100, 2, 3, 0x102]) {
    const raw = mono.moduleBytes(), a = make(createHost, raw, flag), {h, ctx, id} = a;
    try {
      const s = a.s(); h.bass_music_control(id, 0, 1); gain(ctx, s, 1);
      assert.equal(Object.hasOwn(s, 'volume'), false, 'default play adds no volume field');
      new Uint8Array(ctx.getMemory(), 32, raw.length).set(raw);
      const other = h.bass_music_load(32, raw.length, flag, 8000) >>> 0; assert.notEqual(other, id);
      new Uint8Array(ctx.getMemory(), 32, raw.length).fill(0xcc);
      const second = ctx._bassMusicSnapshot.capture().records.get(other);
      h.bass_music_control(other, 9, 0x3eaaaaab); h.bass_music_control(other, 0, 1);
      gain(ctx, second, 0.3333333432674408);
      const sample = ctx._voices.open(8000, 1, 16); ctx._voices.setGain(sample, .75);
      const close = ctx._voices.close, firstVoice = s.voice, secondVoice = second.voice, counts = new Map();
      ctx._voices.close = function(id) { counts.set(id, (counts.get(id) || 0) + 1); return close.call(this, id); };
      const output = a.records.length;
      h.bass_music_control(id, 9, bits(0)); gain(ctx, s, 0); gain(ctx, second, 0.3333333432674408);
      assert.equal(ctx._voices._map[sample].gain.gain.value, .75, 'unrelated sample voice gain unchanged');
      assert.equal(a.records.length, output);
      h.bass_music_control(id, 8, 0); assert.equal(h.bass_music_control(id, 9, bits(1)), -5);
      gain(ctx, second, 0.3333333432674408);
      h.bass_music_control(other, 9, bits(.5)); gain(ctx, second, .5);
      h.bass_music_control(0, 7, 0); h.bass_music_control(0, 7, 0);
      assert.equal(counts.get(firstVoice), 1); assert.equal(counts.get(secondVoice), 1);
      assert.equal(ctx._voices._map[sample].gain.gain.value, .75);
      assert.equal(ctx._bassMusicSnapshot.capture().records.size, 0);
      for (const source of a.ac.sources) source.onended?.();
      assert.equal(a.records.length, output, 'late callbacks cannot submit new PCM');
      ctx._voices.close(sample); assert.equal(Object.keys(ctx._voices._map).length, 0);
    } finally { a.close(); }
  }
  console.log('PASS multiple HMUSIC/sample gain isolation, absent default, repeated free and exact voice retirement');
}
// Reuse the maintained checked-PE fixture with a fresh import table. Its new
// MiniPe is checked by checkLoadPeEntry before any public x86 execution.
function fixture(module, ac, createHost) {
  return eight.load('./test-bass-it-music', ["const names = ['BASS_Init'", "const names = ['BASS_ChannelSetAttribute','BASS_SetConfig','BASS_Init'"],
    createHost ? {'../lib/host-imports': {createHostImports: createHost}} : {}).fixture(module, ac);
}
async function publicSuite(module) {
  const ac = graph(), a = fixture(module, ac), {call, alloc, put, ctx} = a;
  try {
    const raw = mono.moduleBytes(), p = alloc(65536), path = alloc(64);
    const threads = [];
    assert.equal(call('BASS_ChannelSetAttribute', [0xb3000001, 2, bits(.5)]), 0);
    assert.equal(call('BASS_ErrorGetCode'), 8); assert.equal(a.records.length, 0);
    assert.equal(call('BASS_Init', [-1, 8000, 0, 0, 0]), 1);
    for (let tid = 1; tid <= 16; tid++) {
      const t = a.thread(tid); assert.equal(call('GetCurrentThreadId', [], t), tid);
      threads.push(t);
      call('SetLastError', [0x62480000 + tid], t);
      for (const flag of flags) for (const file of [false, true]) {
        put(p, raw, t); put(path, Buffer.from('C:\\volume.it\0'), t);
        a.vfs.files.set('c:\\volume.it', {data: Buffer.from(raw), attrs: 32});
        const h = call('BASS_MusicLoad', [file ? 0 : 1, file ? path : p, 0, 0, file ? 0 : raw.length, flag, 8000], t);
        assert.equal(h >>> 24, 0xb3);
        put(p, Buffer.alloc(raw.length, 0xcc), t); a.vfs.files.get('c:\\volume.it').data.fill(0xcc);
        const s = a.music().records.get(h); assert.deepEqual(Buffer.from(s.bytes), raw); assert.equal(Object.hasOwn(s, 'volume'), false);
        assert.equal(call('BASS_ChannelSetAttribute', [h, 2, bits(.5)], t), 1);
        assert.equal(call('BASS_ErrorGetCode', [], t), 0);
        const n = a.records.length, ab = ac.buffers.length;
        assert.equal(call('BASS_ChannelPlay', [h, 1], t), 1); gain(ctx, s, .5);
        assert.deepEqual(Buffer.concat(a.records.slice(n).map(r => r.pcm)), literal(4096, flag)); planes(ac, ab, literal(4096, flag), flag);
        const before = clone(s), state = clone(player.inspect(s)), output = a.records.length, voice = s.voice;
        for (const [word, value] of [[0, 0], [0x3f000000, .5], [0x3eaaaaab, 0.3333333432674408], [0x3f800000, 1]]) {
          assert.equal(call('BASS_ChannelSetAttribute', [h, 2, word], t), 1); gain(ctx, s, value);
          assert.equal(s.voice, voice); assert.equal(s.frame, before.frame); assert.equal(a.records.length, output);
          assert.deepEqual(player.inspect(s), state);
        }
        const frozen = clone(a.music());
        for (const word of invalidBits) {
          assert.equal(call('BASS_ChannelSetAttribute', [h, 2, word], t), 0);
          assert.equal(call('BASS_ErrorGetCode', [], t), 20);
          assert.deepEqual(a.music(), frozen); gain(ctx, s, 1); assert.equal(a.records.length, output);
        }
        for (const attrib of [0, 1, 3, 19, 0x100, 0xffffffff]) {
          assert.equal(call('BASS_ChannelSetAttribute', [h, attrib, bits(.5)], t), 0);
          assert.equal(call('BASS_ErrorGetCode', [], t), 19); assert.deepEqual(a.music(), frozen);
        }
        for (const bad of [0, 0xb1000001, 0xb2000001, 0xb3ffffff, h + 1]) {
          assert.equal(call('BASS_ChannelSetAttribute', [bad, 2, bits(.5)], t), 0);
          assert.equal(call('BASS_ErrorGetCode', [], t), 5); assert.deepEqual(a.music(), frozen);
        }
        assert.equal(call('BASS_ChannelPause', [h], t), 1);
        assert.equal(call('BASS_ChannelSetAttribute', [h, 2, 0x3eaaaaab], t), 1); gain(ctx, s, 0.3333333432674408);
        const paused = ctx._voices.getPos(s.voice); a.tick(1); assert.equal(ctx._voices.getPos(s.voice), paused);
        assert.equal(call('BASS_ChannelPlay', [h, 0], t), 1); gain(ctx, s, 0.3333333432674408);
        // Existing sample-global config must not become an HMUSIC multiplier.
        assert.equal(call('BASS_SetConfig', [4, 4321], t), 1); gain(ctx, s, 0.3333333432674408);
        call('BASS_Pause', [], t); call('BASS_ChannelSetAttribute', [h, 2, bits(.5)], t);
        call('BASS_Start', [], t); gain(ctx, s, .5);
        const rn = a.records.length;
        assert.equal(call('BASS_ChannelPlay', [h, 1], t), 1); gain(ctx, s, .5);
        assert.deepEqual(Buffer.concat(a.records.slice(rn).map(r => r.pcm)), literal(4096, flag));
        call('BASS_ChannelStop', [h], t); call('BASS_ChannelStop', [h], t);
        assert.equal(s.voice, 0); assert.equal(s.volume, .5);
        assert.equal(call('BASS_ChannelSetAttribute', [h, 2, bits(0)], t), 1);
        assert.equal(call('BASS_ChannelPlay', [h, 0], t), 1); gain(ctx, s, 0);
        assert.equal(call('BASS_MusicFree', [h], t), 1);
        assert.equal(call('BASS_ChannelSetAttribute', [h, 2, bits(1)], t), 0); assert.equal(call('BASS_ErrorGetCode', [], t), 5);
        assert.equal(Object.keys(ctx._voices._map).length, 0); assert.equal(s.bytes, null);
        assert.equal(call('GetLastError', [], t), 0x62480000 + tid);
      }
      // BASS errors are thread-local. Last error survives successes/refusals.
      assert.equal(call('BASS_ErrorGetCode', [], t), 5);
      put(p, raw, t);
      const eh = call('BASS_MusicLoad', [1, p, 0, 0, raw.length, 0, 8000], t);
      call('BASS_MusicFree', [eh], t);
      // Stale precedence remains handle5 even with invalid attribute/value.
      assert.equal(call('BASS_ChannelSetAttribute', [eh, 0xffffffff, 0x7fc00000], t), 0);
      assert.equal(call('BASS_ErrorGetCode', [], t), 5);
      put(p, raw, t);
      const x = call('BASS_MusicLoad', [1, p, 0, 0, raw.length, 0, 8000], t);
      call('BASS_ChannelSetAttribute', [x, tid % 2 ? 19 : 2, 0x7fc00000], t);
      assert.equal(call('BASS_ErrorGetCode', [], t), tid % 2 ? 19 : 20);
      // Free from TID1 leaves this thread's diagnostic intact (except TID1).
      if (tid !== 1) call('BASS_MusicFree', [x], threads[0]);
      else call('BASS_MusicFree', [x], t);
    }
    for (let tid = 2; tid <= 16; tid++) {
      assert.equal(call('BASS_ErrorGetCode', [], threads[tid - 1]), tid % 2 ? 19 : 20, 'independent real TID error cells');
      assert.equal(call('GetLastError', [], threads[tid - 1]), 0x62480000 + tid);
    }
    for (const [kind, source] of [['q', require('./test-it-retrigger-6172.cjs')], ['sd', require('./test-it-note-delay-6184.cjs')]]) {
      for (const vector of source.formatVectors()) for (const flag of [0, 0x200, 1, 0x201, 0x100, 0x300, 2, 0x202, 3, 0x203, 0x102, 0x302]) for (const file of [false, true]) {
        put(p, vector.bytes); put(path, Buffer.from('C:\\volume.it\0'));
        a.vfs.files.set('c:\\volume.it', {data: Buffer.from(vector.bytes), attrs: 32});
        const h = call('BASS_MusicLoad', [file ? 0 : 1, file ? path : p, 0, 0, file ? 0 : vector.bytes.length, flag, 8000]);
        assert.equal(h >>> 24, 0xb3); put(p, Buffer.alloc(vector.bytes.length, 0xcc)); a.vfs.files.get('c:\\volume.it').data.fill(0xcc);
        call('BASS_ChannelSetAttribute', [h, 2, 0x3eaaaaab]);
        const n = a.records.length, ab = ac.buffers.length, expected = formatLiteral(kind, vector, flag);
        assert.equal(call('BASS_ChannelPlay', [h, 1]), 1);
        const s = a.music().records.get(h); gain(ctx, s, 0.3333333432674408);
        assert.deepEqual(Buffer.concat(a.records.slice(n).map(r => r.pcm)), expected, 'public all22 formats literal PCM'); planes(ac, ab, expected, flag);
        a.tick(1000); assert.equal(call('BASS_ChannelIsActive', [h]), 0);
        assert.equal(a.records.length - n, expected.length > 2048 * (flag & 2 ? 1 : 2) * (flag & 1 ? 1 : flag & 0x100 ? 4 : 2) ? 2 : 1);
        const restart = a.records.length; call('BASS_ChannelPlay', [h, 1]); gain(ctx, s, 0.3333333432674408);
        assert.deepEqual(Buffer.concat(a.records.slice(restart).map(r => r.pcm)), expected);
        call('BASS_ChannelStop', [h]); call('BASS_MusicFree', [h]); assert.equal(s.bytes, null);
      }
    }
    for (const flag of [0x10200, 0x10201, 0x10300, 0x10202, 0x10203, 0x10302]) {
      // Start this independent transport on an exact binary-second boundary;
      // no live voices remain from the preceding cases.
      ac.currentTime = Math.ceil(ac.currentTime); a.ms = ac.currentTime * 1000;
      const bytes = mono.snapshotSong(); put(p, bytes);
      const h = call('BASS_MusicLoad', [1, p, 0, 0, bytes.length, flag, 8000]); assert.equal(h >>> 24, 0xb3);
      put(p, Buffer.alloc(bytes.length, 0xcc)); call('BASS_ChannelSetAttribute', [h, 2, 0x3eaaaaab]); call('BASS_ChannelPlay', [h, 1]);
      const s = a.music().records.get(h), state = clone(player.inspect(s)); gain(ctx, s, 0.3333333432674408);
      assert(state.voice.delayedNotes.some(d => !d.fired), 'snapshot really contains pending SD');
      assert(state.voice.voices.filter(v => v && !v.ended).length >= 2, 'snapshot really contains live NNA voices');
      const submittedBefore = a.records.length;
      for (const word of [0, 0x3f000000, 0x3f800000, 0x3eaaaaab]) {
        assert.equal(call('BASS_ChannelSetAttribute', [h, 2, word]), 1);
        gain(ctx, s, word === 0 ? 0 : word === 0x3f000000 ? .5 : word === 0x3f800000 ? 1 : 0.3333333432674408);
        assert.deepEqual(player.inspect(s), state); assert.equal(s.frame, 4096);
        assert.equal(a.records.length, submittedBefore, 'live pending SD/NNA setter never advances PCM frontier');
      }
      const frameBytes = (flag & 2 ? 1 : 2) * (flag & 1 ? 1 : flag & 0x100 ? 4 : 2), literalPCM = snapshotLiteral(flag);
      assert.deepEqual(Buffer.concat(a.records.slice(-2).map(r => r.pcm)), literalPCM.subarray(0, 4096 * frameBytes));
      const registry = createSnapshotRegistry(); registerAudioPart(registry, ctx, {session: true});
      const save = registry.save(), ms = a.ms, n = a.records.length;
      a.tick(375); const expected = a.records.slice(n).map(r => r.pcm), after = clone(player.inspect(s));
      assert.deepEqual(Buffer.concat(expected), literalPCM.subarray(4096 * frameBytes, 7096 * frameBytes));
      await registry.restore(save); a.ms = ms;
      const restored = a.music().records.get(h); assert.deepEqual(player.inspect(restored), state); gain(ctx, restored, 0.3333333432674408);
      const rn = a.records.length; a.tick(375); assert.deepEqual(a.records.slice(rn).map(r => r.pcm), expected); assert.deepEqual(player.inspect(restored), after);
      call('BASS_ChannelStop', [h]); call('BASS_MusicFree', [h]); assert.equal(restored.bytes, null);
    }
    console.log('PASS public stdcall HMUSIC volume all48 flags memory/file destroyed BEFOREplay TIDs1..16/return/stack/errors/last_error/ALLPCM');
  } finally { a.close(); }
}
async function main() { await consumer(); await formats(); isolation(); }
if (require.main === module) main().catch(e => { console.error(e); process.exitCode = 1; });
module.exports = {bits, flags, invalidBits, graph, gain, literal, encode, planes, make, consumer, formats, isolation, fixture, publicSuite};
