'use strict';

// One public x86 COM sequence and three manually bounded production PCM
// quanta. The AudioContext is an inert adapter; no device or clock advances.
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
  const saved = [globalThis.AudioContext, globalThis.AudioWorkletNode];
  const nodes = [];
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
  let ctx, e, root = 0, buffer = 0, locked = false, pcm = 0;
  const allocations = [];
  let calls = 0;
  try {
    const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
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
    assert(checkLoadPeEntry(e.load_pe(pe.length)), 'initialize process only; never execute calculator');
    e.init_dx_com_thunks();
    const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
    const read = p => e.guest_read32(p) >>> 0, write = (p, n) => e.guest_write32(p, n >>> 0);
    const bytes = (p, n) => Array.from({ length: n }, (_, i) => e.guest_read8(p + i));
    const stack = alloc(8192) + 4096, result = alloc(8), out = alloc(32), desc = alloc(20), fmt = alloc(20);
    function invoke(args, obj, slot, target) {
      const code = [], word = n => code.push(n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24);
      for (const a of args.slice().reverse()) { code.push(0x68); word(a); }
      if (obj) {
        const thunk = read(read(obj) + slot * 4); assert(thunk);
        assert.equal(read(thunk), 0xcaca0010, 'published COM thunk');
        code.push(0xb8); word(obj); code.push(0x8b, 0x00, 0xff, 0x90); word(slot * 4);
      } else { code.push(0xb8); word(target); code.push(0xff, 0xd0); }
      code.push(0xa3); word(result); code.push(0x89, 0x25); word(result + 4); code.push(0xc3);
      const pc = alloc(code.length); code.forEach((v, i) => e.guest_write8(pc + i, v));
      const guards = { ebx: 0x13572468, ebp: 0x24681357, esi: 0x35792468, edi: 0x46813579 };
      for (const [r, v] of Object.entries(guards)) e['set_' + r](v);
      write(stack, 0xdeadbeef);
      e.set_esp(stack); e.call_func(pc, 0, 0, 0, 0);
      for (let n = 0; n < 100 && e.get_eip(); n++) e.run(10000);
      assert.equal(e.get_eip(), 0, 'bounded guest return');
      for (const [r, v] of Object.entries(guards)) assert.equal(e['get_' + r]() >>> 0, v, r);
      assert.equal(read(result + 4), stack - 20, 'stdcall cleanup');
      assert.equal(e.get_esp() >>> 0, stack - 16, 'caller RET');
      assert.equal(read(stack), 0xdeadbeef, 'stack guard');
      assert.equal(e.guest_span_cursor_bytes(), 0, 'no borrowed guest span');
      calls++; return read(result);
    }
    const com = (obj, slot, ...args) => invoke([obj, ...args], obj, slot);
    const ok = (obj, slot, ...args) => assert.equal(com(obj, slot, ...args), 0, 'COM slot ' + slot);
    const api = (name, args) => {
      const thunk = e.get_thunk_base() >>> 0, original = read(thunk + 4);
      try { write(thunk + 4, apis.find(a => a.name === name).id); return invoke(args, 0, 0, thunk); }
      finally { write(thunk + 4, original); }
    };
    function guarded(size, run) {
      for (let i = 0; i < 32; i++) e.guest_write8(out + i, (0x53 + 17 * i) & 255);
      const before = bytes(out, 32); run(out + 8);
      assert.deepEqual(bytes(out, 8), before.slice(0, 8), 'output prefix guard');
      assert.deepEqual(bytes(out + 8 + size, 24 - size), before.slice(8 + size), 'output suffix guard');
    }
    const frequency = hz => {
      guarded(4, p => ok(buffer, 8, p)); assert.equal(read(out + 8), hz, 'GetFrequency');
    };
    const cursor = expected => {
      guarded(8, p => ok(buffer, 4, p, p + 4)); assert.equal(read(out + 8), expected, 'public play cursor');
    };
    try {
      guarded(4, p => assert.equal(api('DirectSoundCreate', [0, p, 0]), 0)); root = read(out + 8);
      [0x00010001, 8000, 16000, 0x00100002, 0].forEach((v, i) => write(fmt + 4 * i, v));
      [20, 0x20, 16, 0, fmt].forEach((v, i) => write(desc + 4 * i, v)); // CTRLFREQUENCY, 8 mono16 frames
      guarded(4, p => ok(root, 3, desc, p, 0)); buffer = read(out + 8);
      frequency(8000);
      guarded(8, p => { ok(buffer, 11, 0, 16, p, p + 4, 0, 0, 0); locked = true; });
      pcm = read(out + 8); assert(pcm); assert.equal(read(out + 12), 16);
      // Exactly representable, distinct samples expose both stale rate and restart.
      for (let i = 0; i < 8; i++) {
        e.guest_write8(pcm + 2 * i, 0); e.guest_write8(pcm + 2 * i + 1, i * 16);
      }
      const originalPCM = bytes(pcm, 16);
      ok(buffer, 19, pcm, 16, 0, 0); locked = false;
      const router = ctx.voiceWorkletRouter, ac = ctx._voices._ensureCtx(8000);
      router.ensureModule(ac); await Promise.resolve(); await Promise.resolve();
      ok(buffer, 12, 0, 0, 1); // looping Play, once only
      const voice = Object.values(ctx._voices._map)[0], node = voice.workletNode;
      assert(node, 'public Play reaches production router and processor'); assert.equal(nodes.length, 1);
      const control = new Int32Array(router.controlBuffer,
        router.controlOffset + voice.workletSlot * router.DESC.STRIDE * 4, router.DESC.STRIDE);
      const epoch = control[router.DESC.EPOCH];
      const quantum = n => {
        const l = new Float32Array(n), r = new Float32Array(n);
        assert.equal(node.processor.process([], [[l, r]]), true);
        assert.deepEqual(l, r, 'mono feeds both output channels'); return Array.from(l);
      };
      assert.deepEqual(quantum(1), [0]); cursor(2);
      ok(buffer, 17, 16000); frequency(16000); cursor(2);
      assert.deepEqual(quantum(2), [.125, .375], 'live double rate skips source frames 2 and 4'); cursor(10);
      const beforeReset = Array.from(control), phase = node.processor._state.phase;
      ok(buffer, 17, 0); // DSBFREQUENCY_ORIGINAL
      frequency(8000); cursor(10);
      const afterReset = Array.from(control);
      assert.equal(afterReset[router.DESC.SEQ], beforeReset[router.DESC.SEQ] + 2, 'one complete publication');
      beforeReset[router.DESC.SEQ] = afterReset[router.DESC.SEQ];
      beforeReset[router.DESC.FREQ_RATIO] = afterReset[router.DESC.FREQ_RATIO];
      assert.deepEqual(afterReset, beforeReset, 'reset changes only frequency and publication sequence');
      assert.equal(control[router.DESC.EPOCH], epoch); assert.equal(node.processor._state.phase, phase);
      assert.equal(voice.workletNode, node); assert.equal(nodes.length, 1, 'no replacement playback node');
      assert.deepEqual(quantum(2), [.625, .75], 'original rate resumes at frame 5, then frame 6'); cursor(14);
      guarded(4, p => ok(buffer, 9, p)); assert.equal(read(out + 8), 5, 'still playing and looping');
      guarded(18, p => ok(buffer, 5, p, 18, 0));
      assert.deepEqual(bytes(out + 8, 18), bytes(fmt, 18), 'GetFormat retains original PCM format');
      assert.deepEqual(bytes(pcm, 16), originalPCM, 'rate changes preserve sample bytes');
      assert.equal(ac.currentTime, 0, 'no audio clock advancement');
      console.log(JSON.stringify({ moduleSHA256: sha(wasm), loaderPESHA256: sha(pe),
        pcm: [[0], [.125, .375], [.625, .75]], cursors: [2, 2, 10, 10, 14] }));
    } finally {
      if (locked) ok(buffer, 19, pcm, 16, 0, 0);
      if (buffer) { ok(buffer, 18); assert.equal(com(buffer, 2), 0, 'buffer Release'); }
      if (root) assert.equal(com(root, 2), 0, 'DirectSound Release');
      assert.equal(Object.keys(ctx._voices._map).length, 0, 'all voices released');
      assert.equal(ctx.voiceWorkletRouter.activeSlots(), 0, 'all worklet slots released');
      for (const p of allocations.reverse()) e.guest_free(p);
    }
    console.log('PASS public DirectSound DSBFREQUENCY_ORIGINAL: ' + calls + ' x86 calls, guarded HRESULT/ABI, live PCM rate and cursor continuity, cleanup');
  } finally {
    if (ctx && ctx.stopAudio) ctx.stopAudio();
    [globalThis.AudioContext, globalThis.AudioWorkletNode] = saved;
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
