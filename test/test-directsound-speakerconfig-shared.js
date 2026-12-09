'use strict';

// Emulator game audio compatibility: public compiled-x86 COM calls only.
// GetSpeakerConfig's documented packed DWORD, explicitly configured stereo/WIDE.
// https://learn.microsoft.com/en-us/previous-versions/windows/desktop/mt708946(v=vs.85)
// https://learn.microsoft.com/en-us/previous-versions/windows/desktop/mt708949(v=vs.85)
// No playback, timing, physical hardware or mixing capability oracle.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { createHostImports } = require('../lib/host-imports');
const apis = require('../src/api_table.json');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

(async () => {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const ctx = { getMemory: () => memory.buffer, renderer: null, resourceJson: {}, audioClockMs: () => 0 };
  const imports = createHostImports(ctx);
  Object.assign(imports.host, { memory, create_thread: () => 0, exit_thread: () => 0,
    terminate_thread: () => 0, create_event: () => 0, set_event: () => 0, reset_event: () => 0,
    wait_single: () => 0, wait_multiple: () => 0, com_create_instance: () => 0x80004002 });
  let e, root = 0, heap = 0, shared = 0, other = 0, calls = 0;
  const allocations = [];
  try {
    ({ instance: { exports: e } } = await WebAssembly.instantiate(wasm, imports)); ctx.exports = e;
    const pe = fs.readFileSync(path.join(__dirname, 'binaries/calc.exe'));
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)), 'initialize process; never run calculator'); e.init_dx_com_thunks();
    const rd = p => e.guest_read32(p) >>> 0, wr = (p, n) => e.guest_write32(p, n >>> 0);
    const bytes = (p, n) => Array.from({ length: n }, (_, i) => e.guest_read8(p + i));
    const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
    const stack = alloc(8192) + 4096, result = alloc(8), out = alloc(8);
    // Reuse the code allocation, including during cleanup.
    const pc = alloc(128);
    function invoke(args, obj, slot, target) {
      const code = [], word = n => code.push(n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24);
      for (const a of args.slice().reverse()) { code.push(0x68); word(a); }
      if (obj) {
        assert.equal(rd(rd(rd(obj) + slot * 4)), 0xcaca0010, 'public COM thunk');
        code.push(0xb8); word(obj); code.push(0x8b, 0x00, 0xff, 0x90); word(slot * 4);
      } else { code.push(0xb8); word(target); code.push(0xff, 0xd0); }
      code.push(0xa3); word(result); code.push(0x89, 0x25); word(result + 4); code.push(0xc3);
      assert(code.length <= 128); code.forEach((v, i) => e.guest_write8(pc + i, v));
      const saved = { ebx: 0x13572468, ebp: 0x24681357, esi: 0x35792468, edi: 0x46813579 };
      for (const [r, v] of Object.entries(saved)) e['set_' + r](v);
      wr(stack, 0xdeadbeef); e.set_esp(stack); e.call_func(pc, 0, 0, 0, 0);
      for (let n = 0; n < 100 && e.get_eip(); n++) e.run(10000);
      assert.equal(e.get_eip(), 0, 'bounded x86 return');
      assert.equal(rd(result + 4), stack - 20, 'stdcall removes every argument');
      assert.equal(e.get_esp() >>> 0, stack - 16, 'caller RET');
      assert.equal(rd(stack), 0xdeadbeef, 'stack guard');
      for (const [r, v] of Object.entries(saved)) assert.equal(e['get_' + r]() >>> 0, v, r);
      assert.equal(e.guest_span_cursor_bytes(), 0, 'no borrowed span');
      assert.equal(e.guest_span_overflow_count(), 0); calls++; return rd(result);
    }
    const com = (obj, slot, ...args) => invoke([obj, ...args], obj, slot);
    function api(name, ...args) {
      const thunk = e.get_thunk_base() >>> 0, saved = rd(thunk + 4);
      try { wr(thunk + 4, apis.find(a => a.name === name).id); return invoke(args, 0, 0, thunk); }
      finally { wr(thunk + 4, saved); }
    }
    try {
      assert.equal(api('DirectSoundCreate', 0, out, 0), 0); root = rd(out); assert(root);
      const linear = alloc(36);
      // DSound.h: STEREO=4, WIDE=20, combined=(geometry<<16)|configuration.
      // This supported configuration is set independently of either query result.
      const expected = 0x00140004;
      assert.equal(com(root, 9, expected), 0, 'SetSpeakerConfig DS_OK');
      heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap); // HEAP_SHARED
      shared = api('HeapAlloc', heap, 8, 36); assert(shared);
      other = api('HeapAlloc', heap, 8, 36); assert(other && other !== shared);
      assert(shared >= 0x80000000 && shared < 0x81000000, 'allocated shared authority address');
      assert(linear < 0x80000000, 'ordinary linear control');
      for (const p of [shared, other]) {
        assert.equal(api('HeapSize', heap, 0, p), 36);
        assert.equal(api('HeapValidate', heap, 0, p), 1);
      }
      for (let i = 0; i < 36; i++) e.guest_write8(other + i, (0xe3 - 3 * i) & 255);
      const unrelated = bytes(other, 36);
      let control;
      for (const [label, p] of [['linear', linear], ['shared', shared]]) {
        for (let i = 0; i < 36; i++) e.guest_write8(p + i, (0x53 + 17 * i) & 255);
        const before = bytes(p, 36);
        assert.equal(com(root, 8, p + 16), 0, label + ' GetSpeakerConfig DS_OK');
        const wanted = before.slice(); wanted.splice(16, 4, 4, 0, 20, 0);
        assert.deepEqual(bytes(p, 36), wanted, label + ' exact DWORD and all 32 guard bytes');
        assert.equal(rd(p + 16), expected, label + ' independently configured literal');
        assert.deepEqual(bytes(other, 36), unrelated, label + ' unrelated allocation unchanged');
        const output = bytes(p + 16, 4);
        if (control) assert.deepEqual(output, control, 'identical output across authorities');
        else control = output;
        console.log(label + ' GetSpeakerConfig PASS ' + JSON.stringify(output));
      }
      const linearAfter = bytes(linear, 36), sharedAfter = bytes(shared, 36);
      assert.equal(com(root, 8, 0), 0x80070057, 'null output remains DSERR_INVALIDPARAM');
      assert.deepEqual(bytes(linear, 36), linearAfter, 'null failure leaves linear output unchanged');
      assert.deepEqual(bytes(shared, 36), sharedAfter, 'null failure leaves shared output unchanged');
      assert.deepEqual(bytes(other, 36), unrelated, 'null failure leaves other allocation unchanged');
      console.log(JSON.stringify({ moduleSHA256: sha(wasm), loaderPESHA256: sha(pe), shared }));
    } finally {
      if (other) { assert.equal(api('HeapFree', heap, 0, other), 1); other = 0; }
      if (shared) { assert.equal(api('HeapFree', heap, 0, shared), 1); shared = 0; }
      if (heap) { assert.equal(api('HeapDestroy', heap), 1); heap = 0; }
      if (root) { assert.equal(com(root, 2), 0); root = 0; }
      assert.equal(Object.keys(ctx._voices._map).length, 0, 'voices released');
      assert.equal(ctx._voices._notifyTimer, null, 'no notification timer');
      for (const p of allocations.reverse()) e.guest_free(p);
      console.log('cleanup PASS shared heap, COM device and all guest allocations');
    }
    console.log('PASS public DirectSound GetSpeakerConfig shared: ' + calls + ' x86 calls, guarded DWORD/HRESULT/stdcall/nonvolatiles');
  } finally { if (ctx.stopAudio) ctx.stopAudio(); }
})().catch(error => { console.error(error.stack); process.exitCode = 1; });
