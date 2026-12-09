'use strict';

// Guest positional audio DS3DLISTENER output compatibility. Public compiled-x86 COM calls only;
// No Play, physical audio or timing oracle.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { createHostImports } = require('../lib/host-imports');
const apis = require('../src/api_table.json');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

(async () => {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const ctx = { getMemory: () => memory.buffer, renderer: null, relistenerJson: {}, audioClockMs: () => 0 };
  const imports = createHostImports(ctx);
  Object.assign(imports.host, { memory, create_thread: () => 0, exit_thread: () => 0,
    terminate_thread: () => 0, create_event: () => 0, set_event: () => 0, reset_event: () => 0,
    wait_single: () => 0, wait_multiple: () => 0, com_create_instance: () => 0x80004002 });
  let e, root = 0, buffer = 0, listener = 0, heap = 0, shared = 0, calls = 0;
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
      const desc = alloc(20), iid = alloc(16), linear = alloc(96);
      // One primary CTRL3D buffer and its listener; no secondary or playback.
      [20, 0x11, 0, 0, 0].forEach((v, i) => wr(desc + i * 4, v));
      [0x279afa84, 0x11ce4981, 0x200021a5, 0x60e50baf].forEach((v, i) => wr(iid + i * 4, v));
      const inputs = [bytes(desc, 20), bytes(iid, 16)];
      assert.equal(com(root, 3, desc, out, 0), 0); buffer = rd(out); assert(buffer);
      assert.equal(com(buffer, 0, iid, out), 0); listener = rd(out); assert(listener);
      // Literal IEEE-754 arguments: position (1.25,-2.5,3.75), velocity (-4.5,6.25,-8.75).
      assert.equal(com(listener, 14, 0x3fa00000, 0xc0200000, 0x40700000, 0), 0, 'single immediate SetPosition');
      assert.equal(com(listener, 16, 0xc0900000, 0x40c80000, 0xc10c0000, 0), 0, 'single immediate SetVelocity');
      heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap); // HEAP_SHARED
      shared = api('HeapAlloc', heap, 8, 96); assert(shared);
      assert(shared >= 0x80000000 && shared < 0x81000000, 'actual shared authority address');
      assert(linear < 0x80000000, 'ordinary linear control');
      assert.equal(api('HeapSize', heap, 0, shared), 96);
      assert.equal(api('HeapValidate', heap, 0, shared), 1);
      // Complete documented 64-byte layout, independent of production host state.
      // Untouched fields pin emulator defaults, not a native initial-state oracle.
      const fields = [
        ['dwSize', 64],
        ['vPosition.x', 0x3fa00000], ['vPosition.y', 0xc0200000], ['vPosition.z', 0x40700000],
        ['vVelocity.x', 0xc0900000], ['vVelocity.y', 0x40c80000], ['vVelocity.z', 0xc10c0000],
        ['vOrientFront.x', 0], ['vOrientFront.y', 0], ['vOrientFront.z', 0x3f800000],
        ['vOrientTop.x', 0], ['vOrientTop.y', 0x3f800000], ['vOrientTop.z', 0],
        ['flDistanceFactor', 0x3f800000], ['flRolloffFactor', 0x3f800000], ['flDopplerFactor', 0x3f800000],
      ];
      const expectedStructure = fields.flatMap(([, v]) => [v & 255, v >>> 8 & 255, v >>> 16 & 255, v >>> 24]);
      assert.equal(expectedStructure.length, 64, 'complete DS3DLISTENER layout');
      let control, controlAllocation;
      for (const [label, p] of [['linear', linear], ['shared', shared]]) {
        for (let i = 0; i < 96; i++) e.guest_write8(p + i, (0x53 + 17 * i) & 255);
        const expected = bytes(p, 96);
        wr(p + 16, 64); // caller initializes dwSize; sixteen guard bytes on each side.
        expected.splice(16, 64, ...expectedStructure);
        assert.equal(com(listener, 3, p + 16), 0, label + ' GetAllParameters HRESULT');
        assert.deepEqual(bytes(p, 96), expected, label + ' full structure and both guards');
        for (const [i, [name, value]] of fields.entries())
          assert.equal(rd(p + 16 + i * 4), value, label + ' ' + name);
        const actual = bytes(p + 16, 64);
        if (control) {
          assert.deepEqual(actual, control, 'shared matches linear byte for byte');
          assert.deepEqual(bytes(linear, 96), controlAllocation, 'linear allocation and guards remain unchanged');
        } else { control = actual; controlAllocation = bytes(linear, 96); }
        const f32 = new DataView(Uint8Array.from(actual).buffer);
        assert.deepEqual([4, 8, 12, 16, 20, 24].map(offset => f32.getFloat32(offset, true)),
          [1.25, -2.5, 3.75, -4.5, 6.25, -8.75], label + ' literal asymmetric floats');
        console.log(label + ' GetAllParameters PASS ' + Buffer.from(actual).toString('hex'));
      }
      assert.deepEqual(bytes(desc, 20), inputs[0], 'descriptor unchanged');
      assert.deepEqual(bytes(iid, 16), inputs[1], 'IID unchanged');
      console.log('no physical audio, playback, native initial-state or deferred-setting oracle');
      console.log(JSON.stringify({ moduleSHA256: sha(wasm), loaderPESHA256: sha(pe), shared }));
    } finally {
      if (shared) { assert.equal(api('HeapFree', heap, 0, shared), 1); shared = 0; }
      if (heap) { assert.equal(api('HeapDestroy', heap), 1); heap = 0; }
      if (listener) { assert.equal(com(listener, 2), 1); listener = 0; }
      if (buffer) { assert.equal(com(buffer, 2), 0); buffer = 0; }
      if (root) { assert.equal(com(root, 2), 0); root = 0; }
      assert.equal(Object.keys(ctx._voices._map).length, 0, 'voices released');
      assert.equal(ctx._voices._notifyTimer, null, 'no notification timer');
      for (const p of allocations.reverse()) e.guest_free(p);
      console.log('cleanup PASS shared heap, COM buffers/device and all guest allocations');
    }
    console.log('PASS public DirectSound3D listener GetAllParameters shared: ' + calls + ' x86 calls, guarded 64-byte DS3DLISTENER/HRESULT/stdcall/nonvolatiles');
  } finally { if (ctx.stopAudio) ctx.stopAudio(); }
})().catch(error => { console.error(error.stack); process.exitCode = 1; });
