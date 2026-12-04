'use strict';
const assert = require('assert');
const { bootRenderHarness } = require('./render-helper');
const apis = require('../src/api_table.json');

const extraWat = String.raw`
  (func (export "ds_call") (param $id i32) (param $a i32) (param $b i32)
      (param $c i32) (param $d i32) (param $stack i32) (result i32)
    (i32.store offset=16 (global.get $reg_base) (local.get $stack))
    (call $dispatch_api_table (local.get $id) (local.get $a) (local.get $b)
      (local.get $c) (local.get $d) (i32.const 0) (i32.const 0))
    (i32.load (global.get $reg_base)))
`;

(async () => {
  const events = [];
  let nextVoice = 0;
  const { exports: e } = await bootRenderHarness({ fonts: 'none', extraWat,
    extraHostOverrides: {
      voice_open: () => { events.push(['open', ++nextVoice]); return nextVoice; },
      voice_set_volume_db: (id, value) => events.push(['volume', id, value]),
      voice_set_pan: (id, value) => events.push(['pan', id, value]),
      voice_play_ring: id => { events.push(['play', id]); return 0; },
      voice_stop: () => 0,
      voice_close: () => 0,
      voice_get_pos: () => 0,
    },
  });
  e.init_dx_com_thunks();
  const stack = e.guest_alloc(64), out = e.guest_alloc(16);
  const desc = e.guest_alloc(36), format = e.guest_alloc(20);
  function call(name, args, pop) {
    e.guest_write32(stack + pop, 0xdeadbeef);
    const result = e.ds_call(apis.find(a => a.name === name).id,
      ...Array.from({length: 4}, (_, i) => args[i] || 0), stack) >>> 0;
    assert.strictEqual(e.get_esp() >>> 0, stack + pop, name + ' stack');
    assert.strictEqual(e.guest_read32(stack + pop) >>> 0, 0xdeadbeef);
    return result;
  }
  const bufferCall = (method, obj, value = 0) =>
    call('IDirectSoundBuffer_' + method, [obj, value], ['Stop', 'Release'].includes(method) ? 8 : 12);
  assert.strictEqual(call('DirectSoundCreate', [0, out, 0], 16), 0);
  const root = e.guest_read32(out);
  [0x00010001, 22050, 44100, 0x00100002, 0].forEach((v, i) => e.guest_write32(format + 4*i, v));
  function create(caps) {
    [20, caps, 64, 0, format].forEach((v, i) => e.guest_write32(desc + 4*i, v));
    assert.strictEqual(call('IDirectSound_CreateSoundBuffer', [root, desc, out, 0], 20), 0);
    return e.guest_read32(out);
  }
  function get(method, obj, expected) {
    e.guest_write32(out, 0x12345678);
    e.guest_write32(out + 4, 0xcafebabe);
    assert.strictEqual(bufferCall('Get' + method, obj, out), 0);
    assert.strictEqual(e.guest_read32(out) | 0, expected);
    assert.strictEqual(e.guest_read32(out + 4) >>> 0, 0xcafebabe);
  }
  const original = create(0xc0); // CTRLVOLUME | CTRLPAN
  get('Volume', original, 0); get('Pan', original, 0);
  assert.strictEqual(bufferCall('SetVolume', original, -2400), 0);
  assert.strictEqual(bufferCall('SetPan', original, 870), 0);
  get('Volume', original, -2400); get('Pan', original, 870);
  // DWORD output straddles non-adjacent physical pages: no translate-once store.
  const base = 0x30000000;
  for (const address of [base, base + 0x8000, base + 4096]) {
    assert.strictEqual(e.test_virtual_map_commit(address, 4096) >>> 0, address);
  }
  assert.notStrictEqual(e.guest_to_wasm(base + 4096), e.guest_to_wasm(base) + 4096);
  for (const [method, expected] of [['Volume', -2400], ['Pan', 870]]) {
    e.guest_write8(base + 4093, 0xa5); e.guest_write8(base + 4098, 0x5a);
    assert.strictEqual(bufferCall('Get' + method, original, base + 4094), 0);
    assert.strictEqual(e.guest_read32(base + 4094) | 0, expected);
    assert.strictEqual(e.guest_read8(base + 4093), 0xa5);
    assert.strictEqual(e.guest_read8(base + 4098), 0x5a);
  }
  assert.deepStrictEqual(events, [], 'controls do not allocate or play a voice');
  assert.strictEqual(call('IDirectSound_DuplicateSoundBuffer', [root, original, out], 16), 0);
  const duplicate = e.guest_read32(out);
  get('Volume', duplicate, -2400); get('Pan', duplicate, 870);
  assert.strictEqual(bufferCall('SetPan', duplicate, -600), 0);
  get('Pan', original, 870);
  for (const [obj, pan] of [[original, 870], [duplicate, -600]]) {
    assert.strictEqual(call('IDirectSoundBuffer_Play', [obj, 0, 0, 1], 20), 0);
    const id = nextVoice;
    assert.deepStrictEqual(events.splice(0), [
      ['open', id], ['volume', id, -2400], ['pan', id, pan], ['play', id],
    ], 'lazy voice inherits controls before playback');
  }
  for (const [method, values] of [['Volume', [-10000, -1, 0]], ['Pan', [-10000, 0, 10000]]]) {
    for (const value of values) {
      assert.strictEqual(bufferCall('Set' + method, original, value), 0);
      get(method, original, value);
      assert.deepStrictEqual(events.pop(), [method.toLowerCase(), 1, value]);
    }
    for (const value of (method === 'Volume' ? [-10001, 1, 0x80000000] : [-10001, 10001, 0x7fffffff])) {
      assert.strictEqual(bufferCall('Set' + method, original, value), 0x80070057);
      get(method, original, values.at(-1));
      assert.deepStrictEqual(events, [], 'rejection does not touch host');
    }
    assert.strictEqual(bufferCall('Get' + method, original, 0), 0x80070057);
  }
  const noControls = create(0);
  for (const method of ['Volume', 'Pan']) {
    e.guest_write32(out, 0x12345678);
    assert.strictEqual(bufferCall('Get' + method, noControls, out), 0x8878001e);
    assert.strictEqual(e.guest_read32(out), 0x12345678);
    assert.strictEqual(bufferCall('Set' + method, noControls, 0), 0x8878001e);
    assert.strictEqual(bufferCall('Set' + method, root, 0), 0x80070057);
  }
  for (const [caps, allowed, denied] of [[0x80, 'Volume', 'Pan'], [0x40, 'Pan', 'Volume']]) {
    const obj = create(caps);
    assert.strictEqual(bufferCall('Set' + allowed, obj, -600), 0);
    get(allowed, obj, -600);
    assert.strictEqual(bufferCall('Set' + denied, obj, 0), 0x8878001e);
    assert.strictEqual(bufferCall('Release', obj), 0);
  }
  const spatial = create(0x90); // CTRL3D | CTRLVOLUME
  assert.strictEqual(bufferCall('SetPan', spatial, 0), 0x8878001e);
  assert.strictEqual(bufferCall('SetVolume', spatial, -500), 0);
  get('Volume', spatial, -500);
  assert.strictEqual(bufferCall('Release', spatial), 0);
  assert.strictEqual(bufferCall('Stop', original), 0);
  get('Volume', original, 0); get('Pan', original, 10000);
  assert.strictEqual(call('IDirectSoundBuffer_Play', [original, 0, 0, 0], 20), 0);
  assert.deepStrictEqual(events.splice(0), [['play', 1]], 'restart retains the existing voice');
  for (const obj of [original, duplicate, noControls]) assert.strictEqual(bufferCall('Release', obj), 0);
  const fresh = create(0xc0);
  get('Volume', fresh, 0); get('Pan', fresh, 0);
  console.log('PASS DirectSound volume/pan state, lazy playback, duplication, validation, stack and slot reuse');
})().then(livePanRegression).catch(error => { console.error(error); process.exitCode = 1; });

// One public live control, without a browser or a copied audio renderer.
// The worklet emits pre-gain PCM; WebAudio adapter values and the actual CLI
// recording mix are deliberately asserted as separate output boundaries.
async function livePanRegression() {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const Module = require('node:module');
  const { WineVoiceProcessor } = require('../lib/audio-voice-worklet');
  class Node {
    connect(node) { this.target = node; }
    disconnect() { this.disconnected = true; }
  }
  class Context {
    constructor() {
      this.currentTime = 0; this.state = 'running'; this.sampleRate = 44100;
      this.destination = new Node();
      this.audioWorklet = { addModule: () => Promise.resolve() };
    }
    createGain() { const n = new Node(); n.gain = { value: 1 }; return n; }
    createStereoPanner() { const n = new Node(); n.pan = { value: 0 }; return n; }
    resume() {}
  }
  let nodeCount = 0;
  class WorkletNode extends Node {
    constructor(ac, name, options) {
      super(); assert.strictEqual(name, 'wine-voice'); nodeCount++;
      this.processor = new WineVoiceProcessor({ processorOptions: {
        ...options.processorOptions, contextRate: ac.sampleRate,
      } });
    }
  }
  const saved = [globalThis.AudioContext, globalThis.AudioWorkletNode];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ds-live-pan-'));
  let h;
  try {
    globalThis.AudioContext = Context; globalThis.AudioWorkletNode = WorkletNode;
    let now = 0;
    const chunks = [], pumps = [];
    h = await bootRenderHarness({ fonts: 'none', extraWat: extraWat.replace(
      '(i32.const 0) (i32.const 0))',
      '(call $gl32 (i32.add (local.get $stack) (i32.const 20))) (i32.const 0))'),
      beforeInstantiate(ctx, host) {
        ctx.audioClockMs = () => now;
        ctx.audioTap = () => ({ active: true, pcm: c => chunks.push(c) });
        ctx.registerAudioTapPump = p => pumps.push(p);
        const real = require('../lib/host-imports').createHostImports(ctx).host;
        for (const name of Object.keys(real).filter(n => n.startsWith('voice_')))
          host[name] = real[name];
      } });
    const e = h.exports;
    e.init_dx_com_thunks();
    const stack = e.guest_alloc(64), out = e.guest_alloc(16);
    const desc = e.guest_alloc(20), fmt = e.guest_alloc(20);
    function call(name, args) {
      args.forEach((v, i) => e.guest_write32(stack + 4 + 4*i, v));
      assert.strictEqual(e.ds_call(apis.find(a => a.name === name).id,
        ...Array.from({ length: 4 }, (_, i) => args[i] || 0), stack) >>> 0, 0, name);
    }
    call('DirectSoundCreate', [0, out, 0]); const root = e.guest_read32(out);
    [0x00020001, 22050, 88200, 0x00100004, 0].forEach((v,i) => e.guest_write32(fmt+4*i,v));
    [20, 0xc0, 16, 0, fmt].forEach((v,i) => e.guest_write32(desc+4*i,v));
    call('IDirectSound_CreateSoundBuffer', [root, desc, out, 0]);
    const b = e.guest_read32(out);
    call('IDirectSoundBuffer_Lock', [b, 0, 16, out, out+4, 0, 0, 0]);
    const pcm = e.guest_read32(out);
    // Four stereo16 frames, independent signs and amplitudes in both channels.
    [8192,-16384,16384,-8192,24576,8192,-16384,16384].forEach((v,i) => {
      e.guest_write8(pcm+2*i,v&255); e.guest_write8(pcm+2*i+1,(v>>8)&255);
    });
    call('IDirectSoundBuffer_Unlock', [b, pcm, 16, 0, 0]);
    // Load the real router module before the first Play, avoiding fallback or
    // a second Play solely to promote it. No voice/descriptor is fabricated.
    const router = h.hostCtx.voiceWorkletRouter;
    call('IDirectSoundBuffer_SetVolume', [b, 0]);
    // Voice creation is lazy; opening the context does not create playback.
    const ac = h.hostCtx._voices._ensureCtx(22050);
    router.ensureModule(ac); await Promise.resolve(); await Promise.resolve();
    call('IDirectSoundBuffer_Play', [b, 0, 0, 1]);
    const v = Object.values(h.hostCtx._voices._map)[0], node = v.workletNode;
    assert(node, 'public Play reaches real router');
    const quantum = () => {
      const l = new Float32Array(4), r = new Float32Array(4);
      assert.strictEqual(node.processor.process([], [[l,r]]), true);
      now += 2000 / 22050; pumps.forEach(p => p());
      return [Array.from(l), Array.from(r)];
    };
    assert.deepStrictEqual(quantum(), [[.25,.375,.5,.625],[-.5,-.375,-.25,0]]);
    assert.strictEqual(router.cursorOf(v), 8);
    const control = new Int32Array(router.controlBuffer,
      router.controlOffset + v.workletSlot * router.DESC.STRIDE * 4, router.DESC.STRIDE);
    const descriptor = Array.from(control);
    const phase = node.processor._state.phase;
    assert(phase, 'processor has a continuing resampling phase');
    call('IDirectSoundBuffer_SetPan', [b, 10000]);
    assert.strictEqual(v.pan.pan.value, 1, 'real host updates adapter');
    assert.strictEqual(v.gain.gain.value, 1);
    assert.strictEqual(node.target, v.gain); assert.strictEqual(v.gain.target, v.pan);
    assert.deepStrictEqual(Array.from(control), descriptor,
      'pan changes neither epoch nor cursor nor playing descriptor');
    assert.deepStrictEqual(quantum(), [[.75,.125,-.5,-.125],[.25,.375,.5,0]]);
    assert.strictEqual(v.workletNode, node); assert.strictEqual(nodeCount, 1);
    assert.strictEqual(router.cursorOf(v), 16); // exact ring end; host normalizes to 0
    assert.strictEqual(node.processor._state.phase, phase);
    call('IDirectSoundBuffer_GetStatus', [b,out]); assert.strictEqual(e.guest_read32(out),5);
    call('IDirectSoundBuffer_GetCurrentPosition', [b,out,out+4]);
    assert.strictEqual(e.guest_read32(out),0);
    assert.strictEqual(chunks.length,2);
    // Expose the shipped file's private WAV writer solely for this test.
    // Its decoding/resampling/mixing code is evaluated unchanged.
    const filename = require.resolve('../lib/cli-recorder');
    const recorder = new Module(filename, module); recorder.filename = filename;
    recorder.paths = Module._nodeModulePaths(path.dirname(filename));
    recorder._compile(fs.readFileSync(filename,'utf8') + '\nmodule.exports.testMix = writeMixedWav;\n', filename);
    const wav = path.join(dir,'mixed.wav');
    recorder.exports.testMix(wav,chunks,0,0);
    const bytes = fs.readFileSync(wav), samples = [];
    for(let i=44;i<bytes.length;i+=2) samples.push(bytes.readInt16LE(i));
    assert.deepStrictEqual(samples, [5792,-11585,8689,-8689,11585,-5792,11585,-5792,
      0,8192,0,12288,0,16384,0,16384], 'production recording PCM changes at boundary');
    call('IDirectSoundBuffer_Stop',[b]); call('IDirectSoundBuffer_Release',[b]);
    assert.strictEqual(router.activeSlots(),0);
    console.log('PASS public live pan: real host/router/pre-gain PCM continuity, adapter update, recording mixed PCM');
  } finally {
    if (h && h.hostCtx.stopAudio) h.hostCtx.stopAudio();
    [globalThis.AudioContext,globalThis.AudioWorkletNode] = saved;
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
