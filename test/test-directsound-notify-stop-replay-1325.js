'use strict';

// One public guest Stop/replay lifetime; real worklet DSP, authored mono8 PCM.
// No wall clock, hardware output, native Windows oracle, or test-only exports.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { WineVoiceProcessor, DESC } = require('../lib/audio-voice-worklet');
const regions = require('../lib/region-map.generated');
const apis = require('../src/api_table.json');

class Node {
  connect(n) { return n; }
  disconnect() { this.disconnected = true; }
}
class ClockContext {
  constructor() {
    this.currentTime = 0; this.state = 'running'; this.sampleRate = 1000;
    this.destination = new Node(); this.audioWorklet = { addModule: async () => {} };
  }
  createGain() { const n = new Node(); n.gain = { value: 1 }; return n; }
  createStereoPanner() { const n = new Node(); n.pan = { value: 0 }; return n; }
  createBuffer(ch, len, rate) {
    const data = Array.from({ length: ch }, () => new Float32Array(len));
    return { duration: len / rate, getChannelData: c => data[c] };
  }
  createBufferSource() {
    const n = new Node(); n.playbackRate = { value: 1 }; n.start = () => {}; n.stop = () => {};
    return n;
  }
}
const nodes = [];
class WorkletNode extends Node {
  constructor(ac, name, opts) {
    super(); assert.equal(name, 'wine-voice');
    this.options = opts.processorOptions;
    this.processor = new WineVoiceProcessor({ processorOptions: {
      ...this.options, contextRate: ac.sampleRate,
    } });
    nodes.push(this);
  }
  render(frames, expectedAlive, expectedSamples) {
    const left = new Float32Array(frames), right = new Float32Array(frames);
    assert.equal(this.processor.process([], [[left, right]]), expectedAlive);
    assert.deepEqual([...left], expectedSamples, 'literal DSP left samples');
    assert.deepEqual([...right], expectedSamples, 'literal DSP right samples');
  }
}

(async () => {
  const bytes = process.argv[2] ? fs.readFileSync(process.argv[2]) : require('./compile-src').compileSrcWasm();
  const moduleHash = crypto.createHash('sha256').update(bytes).digest('hex');
  console.log('module SHA256=' + moduleHash);
  let h, calls = 0;
  const signals = [], voices = [];
  const savedNode = globalThis.AudioWorkletNode;
  globalThis.AudioWorkletNode = WorkletNode;
  try {
    h = await bootRenderHarness({ prebuiltModule: await WebAssembly.compile(bytes), fonts: 'none',
      beforeInstantiate(ctx, host) {
        ctx.audioClockMs = () => 1000; // frozen: progress comes only from rendered PCM
        ctx.liveAudioRing = true;
        const real = require('../lib/host-imports').createHostImports(ctx).host;
        const set = real.set_event;
        real.set_event = handle => { signals.push(handle >>> 0); return set(handle); };
        const open = real.voice_open;
        real.voice_open = (...args) => { const id = open(...args); voices.push(id); return id; };
        for (const name of Object.keys(real).filter(n => n.startsWith('voice_'))
          .concat(['create_event', 'set_event', 'reset_event', 'wait_single', 'close_event']))
          host[name] = (...args) => real[name](...args);
      } });
    const { exports: e, memory, hostCtx: ctx } = h;
    const pe = fs.readFileSync(require('node:path').join(__dirname, 'binaries/calc.exe'));
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)), 'fixture initializes process only');
    e.init_dx_com_thunks();
    // Platform plumbing only; all buffer operations use guest COM vtables.
    ctx._voices._ac = new ClockContext();
    ctx._voices.notifyOnGuestClock(); // disables autonomous timer, explicit pumps only
    const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); return p; };
    const raw = (p, n) => new Uint8Array(memory.buffer, e.guest_to_wasm(p) >>> 0, n);
    const wr = (p, v) => e.guest_write32(p, v >>> 0), rd = p => e.guest_read32(p) >>> 0;
    const guarded = n => { const p = alloc(n + 32) + 16; raw(p - 16, n + 32).fill(0xa5); return p; };
    const check = (p, n, expected) => {
      const all = new Uint8Array(n + 32).fill(0xa5), view = new DataView(all.buffer);
      expected.forEach((v, i) => view.setUint32(16 + i * 4, v, true));
      assert.deepEqual([...raw(p - 16, n + 32)], [...all], 'full output and perimeter');
    };
    const stackBase = alloc(8192), stack = stackBase + 4096;
    const result = guarded(8);
    function invoke(args, obj, slot, target) {
      calls++;
      const pc = guarded(256); // distinct code address: no stale decoded x86 cache
      raw(stackBase, 8192).fill(0xa5);
      raw(result - 16, 40).fill(0xa5);
      const code = [], word = v => code.push(v & 255, v >>> 8 & 255, v >>> 16 & 255, v >>> 24);
      for (const a of args.slice().reverse()) { code.push(0x68); word(a); }
      if (obj) { assert(rd(rd(obj) + slot * 4)); code.push(0xb8); word(obj); code.push(0x8b, 0, 0xff, 0x90); word(slot * 4); }
      else { code.push(0xb8); word(target); code.push(0xff, 0xd0); }
      code.push(0xa3); word(result); code.push(0x89, 0x25); word(result + 4); code.push(0xc3);
      raw(pc, 256).fill(0x90); raw(pc, code.length).set(code);
      const codeBefore = [...raw(pc - 16, 288)];
      const nonvolatiles = { ebx: 0x31415926, ebp: 0x27182818, esi: 0x12345678, edi: 0x76543210 };
      e.set_esp(stack);
      for (const [r, value] of Object.entries(nonvolatiles)) e['set_' + r](value);
      e.call_func(pc, 0, 0, 0, 0);
      for (let i = 0; i < 100 && e.get_eip(); i++) e.run(10000);
      assert.equal(e.get_eip(), 0, 'finite x86 return');
      assert.equal(rd(result + 4), stack - 20, 'stdcall cleanup');
      assert.equal(e.get_esp() >>> 0, stack - 16, 'caller RET');
      for (const [r, value] of Object.entries(nonvolatiles)) assert.equal(e['get_' + r]() >>> 0, value, r);
      assert(raw(stackBase, 3840).every(v => v === 0xa5), 'lower stack guard');
      assert(raw(stack, 4096).every(v => v === 0xa5), 'upper stack guard');
      assert.deepEqual([...raw(pc - 16, 288)], codeBefore, 'code unchanged');
      const value = rd(result); check(result, 8, [value, stack - 20]);
      return value;
    }
    const com = (obj, slot, ...args) => invoke([obj, ...args], obj, slot);
    function api(name, ...args) {
      const view = new DataView(memory.buffer), wa = regions.BASE.THUNK_BASE;
      const saved = view.getUint32(wa + 4, true);
      try {
        view.setUint32(wa + 4, apis.find(a => a.name === name).id, true);
        return invoke(args, 0, 0, (wa - e.get_guest_base() + e.get_image_base()) >>> 0);
      } finally { view.setUint32(wa + 4, saved, true); }
    }
    const out = guarded(16), desc = guarded(20), fmt = guarded(20), iid = guarded(16), entries = guarded(16);
    const output = (expected, fn) => { raw(out - 16, 48).fill(0xa5); assert.equal(fn(), 0); check(out, 16, expected); };
    assert.equal(api('DirectSoundCreate', 0, out, 0), 0);
    const root = rd(out); assert(root); check(out, 16, [root]);
    [0x00010001, 1000, 1000, 0x00080001, 0].forEach((v, i) => wr(fmt + 4 * i, v));
    [20, 0x100, 64, 0, fmt].forEach((v, i) => wr(desc + 4 * i, v));
    raw(out - 16, 48).fill(0xa5); assert.equal(com(root, 3, desc, out, 0), 0);
    const buffer = rd(out); assert(buffer); check(out, 16, [buffer]);
    raw(out - 16, 48).fill(0xa5);
    assert.equal(com(buffer, 11, 0, 64, out, out + 4, out + 8, out + 12, 0), 0);
    const pcm = rd(out); check(out, 16, [pcm, 64, 0, 0]);
    const pcmGuard = [...raw(pcm - 16, 16), ...raw(pcm + 64, 16)];
    raw(pcm, 64).set(Array.from({ length: 64 }, (_, i) => 128 + i));
    const unlock = () => assert.equal(com(buffer, 19, pcm, 64, 0, 0), 0);
    unlock();
    [0xb0210783, 0x11d089cd, 0xa00008af, 0x16cd25c9].forEach((v, i) => wr(iid + 4 * i, v));
    raw(out - 16, 48).fill(0xa5); assert.equal(com(buffer, 0, iid, out), 0);
    const notify = rd(out); assert(notify); check(out, 16, [notify]);
    const positionEvent = api('CreateEventA', 0, 0, 0, 0), stopEvent = api('CreateEventA', 0, 0, 0, 0);
    assert(positionEvent && stopEvent && positionEvent !== stopEvent);
    [24, positionEvent, 0xffffffff, stopEvent].forEach((v, i) => wr(entries + i * 4, v));
    assert.equal(com(notify, 3, 2, entries), 0);
    const inputs = [desc, fmt, iid, entries].map((p, i) => [p, [20, 20, 16, 16][i],
      [...raw(p - 16, [20, 20, 16, 16][i] + 32)]]);
    const wait = event => api('WaitForSingleObject', event, 0);
    const pump = () => ctx.pumpAudioCompletions();
    const status = expected => output([expected], () => com(buffer, 9, out));
    const position = expected => output([expected, (expected + 15) % 64], () => com(buffer, 4, out, out + 4));
    assert.equal(wait(stopEvent), 0x102);
    assert.equal(com(buffer, 12, 0, 0, 1), 0);
    await Promise.resolve(); await Promise.resolve();
    unlock(); // ordinary public refresh promotes after module loading
    assert.equal(nodes.length, 1, 'first playback uses real processor');
    const old = nodes[0];
    const oldControl = new Int32Array(old.options.control, old.options.controlOffset || 0);
    const oldEpoch = oldControl[old.options.slot * DESC.STRIDE + DESC.EPOCH];
    old.render(8, true, [0, 1, 2, 3, 4, 5, 6, 7].map(x => x / 128));
    pump(); status(5); position(8);
    assert.equal(wait(stopEvent), 0x102);
    assert.equal(com(buffer, 18), 0);
    assert.deepEqual(signals, [stopEvent], 'old Stop delivers one event');
    assert.equal(wait(stopEvent), 0); assert.equal(wait(stopEvent), 0x102);
    status(0); position(8);
    assert.equal(com(buffer, 12, 0, 0, 1), 0, 'replay same guest buffer without replacing registration');
    assert.equal(nodes.length, 2); const fresh = nodes[1];
    assert.equal(voices.length, 1, 'same host voice survives Stop/replay');
    assert.equal(fresh.options.slot, old.options.slot, 'descriptor slot reused');
    assert.notEqual(fresh.options.progress, old.options.progress, 'node progress lifetime replaced');
    const control = new Int32Array(fresh.options.control, fresh.options.controlOffset || 0);
    assert.notEqual(control[fresh.options.slot * DESC.STRIDE + DESC.EPOCH], oldEpoch, 'new playback epoch');
    const descriptorBefore = [...control.slice(fresh.options.slot * DESC.STRIDE, (fresh.options.slot + 1) * DESC.STRIDE)];
    old.render(128, false, Array(128).fill(0)); pump();
    assert.deepEqual([...control.slice(fresh.options.slot * DESC.STRIDE, (fresh.options.slot + 1) * DESC.STRIDE)],
      descriptorBefore, 'retired processor leaves new epoch descriptor unchanged');
    assert.equal(wait(stopEvent), 0x102); assert.equal(wait(positionEvent), 0x102);
    assert.deepEqual(signals, [stopEvent], 'old playback cannot signal new epoch');
    status(5); position(8);
    fresh.render(16, true, [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23].map(x => x / 128));
    pump(); assert.equal(wait(positionEvent), 0); assert.equal(wait(positionEvent), 0x102);
    assert.equal(wait(stopEvent), 0x102); status(5); position(24);
    assert.equal(com(buffer, 18), 0); assert.equal(wait(stopEvent), 0); assert.equal(wait(stopEvent), 0x102);
    assert.deepEqual(signals, [stopEvent, positionEvent, stopEvent], 'only current playback Stop signals again');
    for (const [p, n, expected] of inputs) assert.deepEqual([...raw(p - 16, n + 32)], expected, 'full immutable input');
    assert.deepEqual([...raw(pcm, 64)], Array.from({ length: 64 }, (_, i) => 128 + i));
    assert.deepEqual([...raw(pcm - 16, 16), ...raw(pcm + 64, 16)], pcmGuard);
    assert.equal(com(notify, 2), 1); assert.equal(com(buffer, 2), 0); assert.equal(com(root, 2), 0);
    fresh.render(64, false, Array(64).fill(0)); old.render(64, false, Array(64).fill(0)); pump();
    assert.equal(wait(stopEvent), 0x102); assert.equal(wait(positionEvent), 0x102);
    assert.equal(api('CloseHandle', stopEvent), 1); assert.equal(api('CloseHandle', positionEvent), 1);
    assert.equal(Object.keys(ctx._voices._map).length, 0);
    assert.equal(ctx._voices._notifyTimer, null);
    assert(nodes.every(n => n.disconnected), 'every processor disconnected');
    console.log(JSON.stringify({ cases: 1, calls, signals, moduleHash, processorExecuted: true,
      authoredFrames: 24, retiredFrames: 256, voices: voices.length, cleanup: true }));
    console.log('PASS public DirectSound Stop/replay notification lifetime');
  } finally {
    if (h) h.hostCtx.stopAudio();
    if (savedNode === undefined) delete globalThis.AudioWorkletNode;
    else globalThis.AudioWorkletNode = savedNode;
  }
})().catch(error => { console.error(error.stack); process.exitCode = 1; });
