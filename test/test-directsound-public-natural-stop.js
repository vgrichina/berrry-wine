'use strict';

// One public x86 COM one-shot, linking STOP notification, status and cursor.
// The established deterministic headless PCM-tap route uses no audio device
// or DSP processor; it proves emulator completion, not audible output.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { bootRenderHarness } = require('./render-helper');
const regions = require('../lib/region-map.generated');
const apis = require('../src/api_table.json');

(async () => {
  const input = process.argv[2] ? fs.readFileSync(process.argv[2]) : require('./compile-src').compileSrcWasm();
  const bytes = input[0] === 31 ? zlib.gunzipSync(input) : input;
  console.log('module SHA256=' + crypto.createHash('sha256').update(bytes).digest('hex'));
  if (process.env.DS_NATURAL_MODULE_OUT) fs.writeFileSync(process.env.DS_NATURAL_MODULE_OUT, zlib.gzipSync(bytes));
  let clock = 1000, calls = 0;
  const chunks = [], pumps = [], signals = [], effects = [];
  let h;
  try {
    h = await bootRenderHarness({ prebuiltModule: await WebAssembly.compile(bytes), fonts: 'none',
      beforeInstantiate(ctx, host) {
        ctx.audioClockMs = () => clock;
        ctx.audioTap = () => ({ active: true, pcm: c => chunks.push(...c.bytes) });
        ctx.registerAudioTapPump = p => pumps.push(p);
        // Restore the production single-thread event table (the render helper
        // otherwise stubs events). Voice imports and event delivery share this
        // same real host; wrappers observe calls and always forward unchanged.
        const real = require('../lib/host-imports').createHostImports(ctx).host;
        for (const name of Object.keys(real).filter(n => n.startsWith('voice_'))
          .concat(['create_event', 'set_event', 'reset_event', 'wait_single', 'close_event'])) {
          host[name] = (...args) => {
            if (name === 'set_event') signals.push(args[0] >>> 0);
            if (name === 'voice_stop') effects.push(name);
            return real[name](...args);
          };
        }
        // Notification delivery calls this host's own set_event closure.
        const set = real.set_event;
        real.set_event = handle => { signals.push(handle >>> 0); return set(handle); };
      } });
    const { exports: e, memory, hostCtx } = h;
    const pe = fs.readFileSync(require('node:path').join(__dirname, 'binaries/calc.exe'));
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)), 'fixture initializes process only; no application execution');
    e.init_dx_com_thunks();
    const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); return p; };
    const wr = (p, v) => e.guest_write32(p, v >>> 0), rd = p => e.guest_read32(p) >>> 0;
    const stack = alloc(8192) + 4096;
    function invoke(args, obj, slot, target) {
      calls++;
      const code = [], word = v => code.push(v & 255, v >>> 8 & 255, v >>> 16 & 255, v >>> 24);
      for (const a of args.slice().reverse()) { code.push(0x68); word(a); }
      if (obj) {
        assert(rd(rd(obj) + slot * 4));
        code.push(0xb8); word(obj); code.push(0x8b, 0, 0xff, 0x90); word(slot * 4);
      } else { code.push(0xb8); word(target); code.push(0xff, 0xd0); }
      const result = alloc(8);
      code.push(0xa3); word(result); code.push(0x89, 0x25); word(result + 4); code.push(0xc3);
      const pc = alloc(code.length);
      code.forEach((v, i) => e.guest_write8(pc + i, v));
      e.set_esp(stack); e.call_func(pc, 0, 0, 0, 0);
      for (let i = 0; i < 100 && e.get_eip(); i++) e.run(10000);
      assert.equal(e.get_eip(), 0, 'finite x86 return');
      assert.equal(rd(result + 4), stack - 20, 'stdcall cleanup');
      assert.equal(e.get_esp() >>> 0, stack - 16, 'caller RET');
      return rd(result);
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
    const out = alloc(16), desc = alloc(20), fmt = alloc(20), iid = alloc(16), entry = alloc(8);
    assert.equal(api('DirectSoundCreate', 0, out, 0), 0);
    const root = rd(out);
    // PCM, mono8, 1000 frames/sec, exactly 64 bytes/frames.
    [0x00010001, 1000, 1000, 0x00080001, 0].forEach((v, i) => wr(fmt + 4 * i, v));
    [20, 0x100, 64, 0, fmt].forEach((v, i) => wr(desc + 4 * i, v));
    assert.equal(com(root, 3, desc, out, 0), 0);
    const buffer = rd(out);
    assert.equal(com(buffer, 11, 0, 64, out, out + 4, out + 8, out + 12, 0), 0);
    assert.deepEqual([rd(out + 4), rd(out + 8), rd(out + 12)], [64, 0, 0]);
    const pcm = rd(out);
    for (let i = 0; i < 64; i++) e.guest_write8(pcm + i, 128 + i);
    assert.equal(com(buffer, 19, pcm, 64, 0, 0), 0);
    [0xb0210783, 0x11d089cd, 0xa00008af, 0x16cd25c9].forEach((v, i) => wr(iid + 4 * i, v));
    assert.equal(com(buffer, 0, iid, out), 0, 'public QueryInterface IDirectSoundNotify');
    const notify = rd(out);
    const event = api('CreateEventA', 0, 0, 0, 0); // auto reset, initially unsignaled
    assert(event);
    wr(entry, 0xffffffff); wr(entry + 4, event);
    assert.equal(com(notify, 3, 1, entry), 0, 'register DSBPN_OFFSETSTOP');
    const wait = () => api('WaitForSingleObject', event, 0);
    const pump = () => { pumps.forEach(p => p()); hostCtx.pumpAudioCompletions(); };
    const status = expected => {
      assert.equal(com(buffer, 9, out), 0, 'public GetStatus HRESULT');
      assert.equal(rd(out), expected, 'public status literal');
    };
    function position() {
      assert.equal(com(buffer, 4, out, out + 4), 0, 'public GetCurrentPosition HRESULT');
      assert.deepEqual([rd(out), rd(out + 4)], [0, 15], 'established completed play/write cursor contract');
    }
    assert.equal(wait(), 0x102, 'registered stop event initially unsignaled');
    assert.equal(com(buffer, 12, 0, 0, 0), 0, 'one non-looping Play');
    status(1);
    pump();
    assert.equal(wait(), 0x102, 'Play and pump without consumption cannot signal stop');
    clock += 32; pump();
    assert.deepEqual(chunks, Array.from({ length: 32 }, (_, i) => 128 + i), 'first finite PCM half consumed');
    assert.equal(wait(), 0x102, 'partial consumption cannot signal stop');
    status(1);
    clock += 32; pump();
    assert.deepEqual(chunks, Array.from({ length: 64 }, (_, i) => 128 + i), 'exact finite PCM consumed');
    assert.deepEqual(signals, [event], 'natural completion delivers exactly one stop signal before public queries');
    assert.equal(wait(), 0, 'natural completion signals real auto-reset event');
    assert.equal(wait(), 0x102, 'wait consumes the stop event');
    status(0); position();
    clock += 128;
    for (let i = 0; i < 3; i++) {
      pump();
      assert.equal(wait(), 0x102, 'repeated post-completion pump stays unsignaled');
    }
    status(0); position();
    assert.deepEqual(signals, [event], 'completion remains delivered once after status/cursor queries');
    assert.equal(chunks.length, 64, 'no PCM after natural completion');
    assert.deepEqual(effects, [], 'no explicit host Stop manufactured completion');
    assert.equal(com(notify, 2), 1); assert.equal(com(buffer, 2), 0); assert.equal(com(root, 2), 0);
    assert.equal(api('CloseHandle', event), 1);
    assert.equal(Object.keys(hostCtx._voices._map).length, 0, 'all voices released');
    assert.equal(hostCtx._voices._notifyTimer, null, 'no notification timer remains');
    console.log(JSON.stringify({ cases: 1, calls, stopSignals: signals.length, pcmBytes: chunks.length,
      finalStatus: 0, finalPlayCursor: 0, finalWriteCursor: 15, processorExecuted: false }));
    console.log('PASS public x86 natural STOP event, GetStatus and final GetCurrentPosition');
  } finally { if (h) h.hostCtx.stopAudio(); }
})().catch(error => { console.error(error.stack); process.exitCode = 1; });
