'use strict';

// Guest audio scalar output compatibility. Public compiled-x86 COM calls only;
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
  const ctx = { getMemory: () => memory.buffer, renderer: null, resourceJson: {}, audioClockMs: () => 0 };
  const imports = createHostImports(ctx);
  Object.assign(imports.host, { memory, create_thread: () => 0, exit_thread: () => 0,
    terminate_thread: () => 0, create_event: () => 0, set_event: () => 0, reset_event: () => 0,
    wait_single: () => 0, wait_multiple: () => 0, com_create_instance: () => 0x80004002 });
  let e, root = 0, buffer = 0, heap = 0, shared = 0, calls = 0;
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
      const fmt = alloc(20), desc = alloc(20), linear = alloc(40);
      // PCM, mono, 8000 Hz, 16 bits, block alignment 2, cbSize 0.
      [0x00010001, 8000, 16000, 0x00100002, 0].forEach((v, i) => wr(fmt + i * 4, v));
      [20, 0xc0, 16, 0, fmt].forEach((v, i) => wr(desc + i * 4, v)); // CTRLVOLUME | CTRLPAN; secondary
      const inputs = [bytes(fmt, 20), bytes(desc, 20)];
      assert.equal(com(root, 3, desc, out, 0), 0); buffer = rd(out); assert(buffer);
      assert.equal(com(buffer, 15, -2400), 0, 'single ordinary SetVolume');
      assert.equal(com(buffer, 16, -870), 0, 'single ordinary SetPan');
      heap = api('HeapCreate', 0x04000000, 4096, 0); assert(heap); // HEAP_SHARED
      shared = api('HeapAlloc', heap, 8, 40); assert(shared);
      assert(shared >= 0x80000000 && shared < 0x81000000, 'actual shared authority address');
      assert(linear < 0x80000000, 'ordinary linear control');
      assert.equal(api('HeapSize', heap, 0, shared), 40);
      assert.equal(api('HeapValidate', heap, 0, shared), 1);
      for (const [label, p] of [['linear', linear], ['shared', shared]]) {
        for (let i = 0; i < 40; i++) e.guest_write8(p + i, (0x53 + 17 * i) & 255);
        const expected = bytes(p, 40);
        for (const [name, slot, offset, value, literal] of [
          ['GetVolume', 6, 8, -2400, [0xa0, 0xf6, 0xff, 0xff]],
          ['GetPan', 7, 24, -870, [0x9a, 0xfc, 0xff, 0xff]],
        ]) {
          assert.equal(com(buffer, slot, p + offset), 0, label + ' ' + name + ' HRESULT');
          expected.splice(offset, 4, ...literal);
          assert.deepEqual(bytes(p, 40), expected, label + ' ' + name + ' complete allocation guards');
          assert.equal(rd(p + offset) | 0, value, label + ' ' + name + ' literal signed LONG');
          console.log(label + ' ' + name + ' PASS ' + value);
        }
      }
      assert.deepEqual(bytes(fmt, 20), inputs[0], 'format unchanged');
      assert.deepEqual(bytes(desc, 20), inputs[1], 'descriptor unchanged');
      assert.equal(Object.keys(ctx._voices._map).length, 0, 'controls never open a voice');
      console.log(JSON.stringify({ moduleSHA256: sha(wasm), loaderPESHA256: sha(pe), shared }));
    } finally {
      if (shared) { assert.equal(api('HeapFree', heap, 0, shared), 1); shared = 0; }
      if (heap) { assert.equal(api('HeapDestroy', heap), 1); heap = 0; }
      if (buffer) { assert.equal(com(buffer, 2), 0); buffer = 0; }
      if (root) { assert.equal(com(root, 2), 0); root = 0; }
      assert.equal(Object.keys(ctx._voices._map).length, 0, 'voices released');
      assert.equal(ctx._voices._notifyTimer, null, 'no notification timer');
      for (const p of allocations.reverse()) e.guest_free(p);
      console.log('cleanup PASS shared heap, COM buffers/device and all guest allocations');
    }
    console.log('PASS public DirectSound volume/pan shared: ' + calls + ' x86 calls, guarded scalars/HRESULT/stdcall/nonvolatiles');
  } finally { if (ctx.stopAudio) ctx.stopAudio(); }
})().catch(error => { console.error(error.stack); process.exitCode = 1; });
