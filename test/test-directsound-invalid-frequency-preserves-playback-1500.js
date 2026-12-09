'use strict';

// One public x86 COM case: rejected live SetFrequency preserves playback.
// Authored mono16 PCM, real production worklet, manually bounded quanta.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { createHostImports } = require('../lib/host-imports');
const { WineVoiceProcessor } = require('../lib/audio-voice-worklet');
const apis = require('../src/api_table.json');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

class AudioNode {
  connect(node) { this.target = node; return node; }
  disconnect() { this.target = null; }
}
class Context {
  constructor() {
    this.currentTime = 0; this.state = 'running'; this.sampleRate = 8000;
    this.destination = new AudioNode();
    this.audioWorklet = { addModule: async () => {} };
  }
  createGain() { const n = new AudioNode(); n.gain = { value: 1 }; return n; }
  createStereoPanner() { const n = new AudioNode(); n.pan = { value: 0 }; return n; }
  resume() {}
  close() { this.state = 'closed'; }
}

(async () => {
  const saved = [globalThis.AudioContext, globalThis.AudioWorkletNode], nodes = [];
  globalThis.AudioContext = Context;
  globalThis.AudioWorkletNode = class extends AudioNode {
    constructor(ac, name, options) {
      super(); assert.equal(name, 'wine-voice');
      this.processor = new WineVoiceProcessor({ processorOptions: {
        ...options.processorOptions, contextRate: ac.sampleRate,
      } });
      nodes.push(this);
    }
  };
  let ctx, e, root = 0, buffer = 0, locked = false, pcm = 0, calls = 0;
  const allocations = [];
  try {
    const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
    console.log('module SHA256=' + sha(wasm));
    const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
    ctx = { getMemory: () => memory.buffer, renderer: null, resourceJson: {}, audioClockMs: () => 0 };
    const imports = createHostImports(ctx);
    Object.assign(imports.host, { memory, create_thread: () => 0, exit_thread: () => 0,
      terminate_thread: () => 0, create_event: () => 0, set_event: () => 0,
      reset_event: () => 0, wait_single: () => 0, wait_multiple: () => 0,
      com_create_instance: () => 0x80004002 });
    ({ instance: { exports: e } } = await WebAssembly.instantiate(wasm, imports)); ctx.exports = e;
    const pe = fs.readFileSync(path.join(__dirname, 'binaries/calc.exe'));
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)), 'fixture initializes process only; no calculator execution');
    e.init_dx_com_thunks();
    const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
    const read = p => e.guest_read32(p) >>> 0, write = (p, n) => e.guest_write32(p, n >>> 0);
    const raw = (p, n) => new Uint8Array(memory.buffer, e.guest_to_wasm(p) >>> 0, n);
    const guarded = n => { const p = alloc(n + 32) + 16; raw(p - 16, n + 32).fill(0xa5); return p; };
    function check(p, n, values) {
      const expected = new Uint8Array(n + 32).fill(0xa5), view = new DataView(expected.buffer);
      values.forEach((v, i) => view.setUint32(16 + i * 4, v, true));
      assert.deepEqual([...raw(p - 16, n + 32)], [...expected], 'full output and perimeter');
    }
    const stackBase = alloc(8192), stack = stackBase + 4096;
    const result = guarded(8), out = guarded(20), desc = guarded(20), fmt = guarded(20);
    function invoke(args, obj, slot, target) {
      const pc = guarded(256), code = [];
      const word = v => code.push(v & 255, v >>> 8 & 255, v >>> 16 & 255, v >>> 24);
      raw(stackBase, 8192).fill(0xa5); raw(result - 16, 40).fill(0xa5);
      for (const a of args.slice().reverse()) { code.push(0x68); word(a); }
      if (obj) {
        assert.equal(read(read(read(obj) + slot * 4)), 0xcaca0010, 'public COM thunk');
        code.push(0xb8); word(obj); code.push(0x8b, 0, 0xff, 0x90); word(slot * 4);
      } else { code.push(0xb8); word(target); code.push(0xff, 0xd0); }
      code.push(0xa3); word(result); code.push(0x89, 0x25); word(result + 4); code.push(0xc3);
      raw(pc, 256).fill(0x90); raw(pc, code.length).set(code);
      const before = [...raw(pc - 16, 288)];
      const registers = { ebx: 0x13572468, ebp: 0x24681357, esi: 0x35792468, edi: 0x46813579 };
      for (const [r, v] of Object.entries(registers)) e['set_' + r](v);
      e.set_esp(stack); e.call_func(pc, 0, 0, 0, 0);
      for (let n = 0; n < 100 && e.get_eip(); n++) e.run(10000);
      assert.equal(e.get_eip(), 0, 'bounded guest return');
      assert.equal(read(result + 4), stack - 20, 'stdcall cleanup');
      assert.equal(e.get_esp() >>> 0, stack - 16, 'caller RET');
      for (const [r, v] of Object.entries(registers)) assert.equal(e['get_' + r]() >>> 0, v, r);
      assert(raw(stackBase, 3840).every(v => v === 0xa5), 'lower stack guard');
      assert(raw(stack, 4096).every(v => v === 0xa5), 'upper stack guard');
      assert.deepEqual([...raw(pc - 16, 288)], before, 'code and guards unchanged');
      assert.equal(e.guest_span_cursor_bytes(), 0, 'no borrowed guest span');
      assert.equal(e.guest_span_overflow_count(), 0);
      const value = read(result); check(result, 8, [value, stack - 20]);
      calls++; return value;
    }
    const com = (obj, slot, ...args) => invoke([obj, ...args], obj, slot);
    const ok = (obj, slot, ...args) => assert.equal(com(obj, slot, ...args), 0, 'COM slot ' + slot);
    const api = (name, args) => {
      const thunk = e.get_thunk_base() >>> 0, original = read(thunk + 4);
      try { write(thunk + 4, apis.find(a => a.name === name).id); return invoke(args, 0, 0, thunk); }
      finally { write(thunk + 4, original); }
    };
    const output = (values, fn) => { raw(out - 16, 52).fill(0xa5); fn(out); check(out, 20, values); };
    const frequency = hz => output([hz], p => ok(buffer, 8, p));
    // Both output DWORDs are checked; the tiny buffer is shorter than the
    // emulator's write lead, so its established short-buffer policy gives zero lead.
    const cursor = n => output([n, n], p => ok(buffer, 4, p, p + 4));
    const status = n => output([n], p => ok(buffer, 9, p));
    raw(out - 16, 52).fill(0xa5);
    assert.equal(api('DirectSoundCreate', [0, out, 0]), 0);
    root = read(out); assert(root); check(out, 20, [root]);
    try {
      [0x00010001, 8000, 16000, 0x00100002, 0].forEach((v, i) => write(fmt + 4 * i, v));
      [20, 0x20, 32, 0, fmt].forEach((v, i) => write(desc + 4 * i, v));
      const inputs = [fmt, desc].map(p => [p, [...raw(p - 16, 52)]]);
      raw(out - 16, 52).fill(0xa5); ok(root, 3, desc, out, 0);
      buffer = read(out); assert(buffer); check(out, 20, [buffer]);
      raw(out - 16, 52).fill(0xa5);
      ok(buffer, 11, 0, 32, out, out + 4, out + 8, out + 12, 0);
      locked = true; pcm = read(out); assert(pcm); check(out, 20, [pcm, 32, 0, 0]);
      const perimeter = [...raw(pcm - 16, 16), ...raw(pcm + 32, 16)];
      // Sixteen exact values 0, 1/16, ... 15/16; no imported media.
      const samples = [0,2048,4096,6144,8192,10240,12288,14336,
        16384,18432,20480,22528,24576,26624,28672,30720];
      samples.forEach((v, i) => { e.guest_write8(pcm + 2 * i, v & 255); e.guest_write8(pcm + 2 * i + 1, v >>> 8); });
      const pcmBefore = [...raw(pcm, 32)];
      ok(buffer, 19, pcm, 32, 0, 0); locked = false;
      const router = ctx.voiceWorkletRouter, ac = ctx._voices._ensureCtx(8000);
      router.ensureModule(ac); await Promise.resolve(); await Promise.resolve();
      ok(buffer, 12, 0, 0, 1);
      const voice = Object.values(ctx._voices._map)[0], node = voice.workletNode;
      assert(node, 'public Play reaches production worklet');
      function quantum(expected, source = voice.workletNode, active = true) {
        // Web Audio supplies zeroed output arrays, including a retired node's last callback.
        const l = new Float32Array(expected.length), r = new Float32Array(expected.length);
        assert.equal(source.processor.process([], [[l, r]]), active, 'processor lifetime');
        assert.deepEqual([...l], expected, 'literal complete left PCM');
        assert.deepEqual([...r], expected, 'literal complete right PCM');
      }
      const descriptor = () => [...new Int32Array(router.controlBuffer,
        router.controlOffset + voice.workletSlot * router.DESC.STRIDE * 4, router.DESC.STRIDE)];
      frequency(8000); status(5); cursor(0);
      ok(buffer, 17, 16000); frequency(16000); cursor(0);
      quantum([0, .125]); cursor(8); status(5);
      const beforeRejected = descriptor();
      // 99 is below the documented legacy DSBFREQUENCY_MIN (100).
      // All setters/queries run without advancing either clock or worklet.
      assert.equal(com(buffer, 17, 99), 0x80070057, 'DSERR_INVALIDPARAM');
      assert.deepEqual(descriptor(), beforeRejected, 'rejection publishes no descriptor change');
      frequency(16000); cursor(8); status(5);
      assert.deepEqual([...raw(pcm, 32)], pcmBefore, 'rejection preserves entire PCM');
      assert.equal(voice.workletNode, node, 'rejection retains active processor');
      assert.equal(nodes.length, 1, 'rejection does not restart playback');
      quantum([.25, .375]); cursor(16); frequency(16000); status(5);
      // A later valid transition must continue at frame 8, not restart or
      // inherit a rejected rate. The default here is an explicit 8000 Hz.
      ok(buffer, 17, 8000); frequency(8000); cursor(16); status(5);
      assert.equal(voice.workletNode, node, 'valid transition retains processor');
      assert.equal(nodes.length, 1);
      quantum([.5, .5625]); cursor(20); frequency(8000); status(5);
      const written = guarded(4);
      raw(out - 16, 52).fill(0xa5); ok(buffer, 5, out, 18, written);
      const formatExpected = new Uint8Array(52).fill(0xa5);
      formatExpected.set(raw(fmt, 18), 16);
      assert.deepEqual([...raw(out - 16, 52)], [...formatExpected], 'full unchanged PCM format and guards');
      check(written, 4, [18]);
      assert.deepEqual([...raw(pcm, 32)], pcmBefore, 'PCM unchanged');
      assert.deepEqual([...raw(pcm - 16, 16), ...raw(pcm + 32, 16)], perimeter, 'PCM perimeter');
      for (const [p, before] of inputs) assert.deepEqual([...raw(p - 16, 52)], before, 'immutable full input');
      assert.equal(ac.currentTime, 0, 'only manual DSP quanta advance playback');
      ok(buffer, 18); quantum([0, 0], node, false);
      status(0); frequency(8000); cursor(20);
      console.log(JSON.stringify({ cases: 1, moduleSHA256: sha(wasm), loaderPESHA256: sha(pe),
        rejectedHz: 99, rejectedHRESULT: '0x80070057', frequencies: [16000,16000,8000],
        pcm: [[0,.125],[.25,.375],[.5,.5625]], cursors: [0,8,8,16,16,20],
        hardwareMixedPCM: false }));
    } finally {
      if (locked) ok(buffer, 19, pcm, 32, 0, 0);
      if (buffer) { assert.equal(com(buffer, 2), 0, 'buffer Release'); buffer = 0; }
      if (root) { assert.equal(com(root, 2), 0, 'DirectSound Release'); root = 0; }
      assert.equal(Object.keys(ctx._voices._map).length, 0, 'all voices released');
      assert.equal(ctx.voiceWorkletRouter.activeSlots(), 0, 'all worklet slots released');
      assert.equal(ctx._voices._notifyTimer, null, 'no notify timer');
      assert.equal(ctx._voices._notifyLive.size, 0, 'no notify registrations');
      assert(nodes.every(n => n.target === null), 'all processor nodes disconnected');
      for (const p of allocations.reverse()) e.guest_free(p);
    }
    console.log('PASS public DirectSound rejected live frequency preserves playback: ' + calls + ' calls, literal PCM, independent cursor/status, guards, ABI and cleanup');
  } finally {
    if (ctx && ctx.stopAudio) ctx.stopAudio();
    [globalThis.AudioContext, globalThis.AudioWorkletNode] = saved;
  }
})().catch(error => { console.error(error.stack); process.exitCode = 1; });
