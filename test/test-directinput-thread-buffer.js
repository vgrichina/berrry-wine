'use strict';

// A real public DirectInput keyboard is created on TID 1, then used through
// all sixteen WASM thread instances and the production process context copier.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { bootRenderHarness } = require('./render-helper');
const { createHostImports } = require('../lib/host-imports');
const { processSharedCtx } = require('../lib/worker-imports');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

(async () => {
  const bytes = process.argv[2] ? fs.readFileSync(process.argv[2]) : require('./compile-src').compileSrcWasm();
  console.log('module SHA256=' + crypto.createHash('sha256').update(bytes).digest('hex'));
  const module = new WebAssembly.Module(bytes), actors = [], failures = [];
  let checks = 0;
  function equal(actual, expected, label) {
    checks++;
    try { assert.deepEqual(actual, expected, label); }
    catch { failures.push({ label, actual, expected }); }
  }
  const main = await bootRenderHarness({ fonts: 'none', prebuiltModule: module });
  actors.push(main);
  // Instantiate before loading the process so active data initializers cannot
  // overwrite a live process's initialization. Each thread gets its own imports.
  for (let tid = 2; tid <= 16; tid++) {
    const ctx = { ...processSharedCtx(main.hostCtx), getMemory: () => main.memory.buffer,
      renderer: main.renderer, onExit() {} };
    const imports = createHostImports(ctx); imports.host.memory = main.memory;
    const instance = new WebAssembly.Instance(module, imports);
    ctx.exports = instance.exports;
    actors.push({ exports: instance.exports, hostCtx: ctx });
  }
  const m = main.exports, renderer = main.renderer, pe = makeFixture();
  new Uint8Array(main.memory.buffer).set(pe, m.get_staging());
  checkLoadPeEntry(m.load_pe(pe.length)); m.init_dx_com_thunks(); m.set_api_log(0);
  const alloc = n => { const p = m.guest_alloc(n) >>> 0; assert(p); return p; };
  const wr = (p, v) => m.guest_write32(p, v >>> 0), rd = p => m.guest_read32(p) >>> 0;
  const put = (p, b) => b.forEach((v, i) => m.guest_write8(p + i, v));
  const str = s => { const p = alloc(s.length + 1); put(p, Buffer.from(s + '\0')); return p; };
  const stackBase = alloc(512), stack = stackBase + 128;
  function call(e, entry, args) {
    put(stackBase, Buffer.alloc(512, 165)); wr(stack, 0); args.forEach((v, i) => wr(stack + 4 + i * 4, v));
    const before = Array.from({ length: 512 }, (_, i) => m.guest_read8(stackBase + i));
    e.set_esp(stack); e.clear_yield(); e.set_eip(entry);
    for (let i = 0; i < 32 && e.get_eip(); i++) e.run(64);
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    equal(e.get_esp() >>> 0, stack + 4 + args.length * 4, 'stdcall ESP');
    equal(Array.from({ length: 512 }, (_, i) => m.guest_read8(stackBase + i)), before, 'caller guards');
    return e.get_eax() >>> 0;
  }
  function com(e, obj, slot, ...args) {
    const code = alloc(32);
    const b = Buffer.from([0xb8, 0, 0, 0, 0, 0x8b, 0x10, 0xff, 0xa2, 0, 0, 0, 0]);
    b.writeUInt32LE(obj, 1); b.writeUInt32LE(slot * 4, 9);
    b.forEach((v, i) => e.guest_write8(code + i, v));
    return call(e, code, [obj, ...args]);
  }
  const dll = call(m, rd(iat('LoadLibraryA')), [str('dinput.dll')]); assert(dll);
  const factory = call(m, rd(iat('GetProcAddress')), [dll, str('DirectInputCreateA')]); assert(factory);
  const user = call(m, rd(iat('LoadLibraryA')), [str('user32.dll')]), entries = new Map();
  for (const name of ['CreateWindowExA', 'DestroyWindow', 'SetForegroundWindow', 'GetCurrentThreadId']) {
    const entry = call(m, rd(iat('GetProcAddress')), [user, str(name)]); assert(entry, name); entries.set(name, entry);
  }
  const api = (e, name, ...args) => call(e, entries.get(name), args);
  const out = alloc(4), guid = alloc(16), fmt = alloc(24), objects = alloc(16), prop = alloc(20);
  equal(call(m, factory, [0x400000, 0x500, out, 0]), 0, 'factory'); const root = rd(out);
  [0x6f1d2b61, 0x11cfd5a0, 0x4544c7bf, 0x00005453].forEach((v, i) => wr(guid + i * 4, v));
  equal(com(m, root, 3, guid, out, 0), 0, 'keyboard'); const device = rd(out);
  [24, 16, 2, 256, 1, objects].forEach((v, i) => wr(fmt + i * 4, v));
  [0, 28, 0x1c0c, 0].forEach((v, i) => wr(objects + i * 4, v));
  equal(com(m, device, 11, fmt), 0, 'format');
  [20, 16, 0, 0, 16].forEach((v, i) => wr(prop + i * 4, v)); equal(com(m, device, 6, 1, prop), 0, 'buffer');
  const create = parent => api(m, 'CreateWindowExA', 0, str('STATIC'), str('cross-thread input'),
    0x90000000, 0, 0, 320, 200, parent, 0, 0x400000, 0);
  const a = create(0), b = create(a); assert(a && b); api(m, 'SetForegroundWindow', a);
  equal(com(m, device, 13, a, 6), 0, 'foreground nonexclusive');
  const data = alloc(352), count = alloc(4), state = alloc(256);
  function pair() { renderer.handleKeyDown(13, { code: 'Enter', location: 0 }); renderer.handleKeyUp(13, { code: 'Enter', location: 0 }); }
  function poll(e) {
    put(data, Buffer.alloc(352, 165)); wr(count, 16);
    const hr = com(e, device, 10, 16, data + 16, count, 0), n = rd(count);
    assert(n <= 16, 'bounded FIFO');
    equal([...Array.from({ length: 16 }, (_, i) => m.guest_read8(data + i)), ...Array.from({ length: 16 }, (_, i) => m.guest_read8(data + 336 + i))], Array(32).fill(165), 'FIFO perimeter');
    return { hr, events: hr === 0 ? Array.from({ length: n }, (_, i) => [rd(data + 16 + i * 16), rd(data + 20 + i * 16)]) : [] };
  }
  m.seal_thunks();
  for (let tid = 1; tid <= 16; tid++) {
    const actor = actors[tid - 1], e = actor.exports;
    if (tid > 1) e.init_thread(tid - 1, m.get_image_base(), m.get_code_start(), m.get_code_end(),
      m.get_thunk_base(), m.get_thunk_end(), m.get_num_thunks(), m.get_rsrc_rva());
    e.set_api_log(0);
    equal(e.get_current_thread_id(), tid, 'real WASM TID ' + tid);
    equal(api(e, 'GetCurrentThreadId'), tid, 'real guest TID ' + tid);
    equal(actor.hostCtx.diKeyboardBuffers === main.hostCtx.diKeyboardBuffers, true, 'T' + tid + ' process FIFO identity');
    equal(com(m, device, 7), 0, 'main acquisition'); pair();
    equal(poll(e), { hr: 0, events: [[28, 128], [28, 0]] }, 'T' + tid + ' reads main acquisition');
    equal(poll(m), { hr: 0, events: [] }, 'main sees shared consumption');
    pair(); api(m, 'SetForegroundWindow', b);
    equal(com(e, device, 9, 256, state), 0x8007001e, 'T' + tid + ' sees foreground loss');
    api(m, 'SetForegroundWindow', a);
    equal(com(e, device, 7), 0, 'T' + tid + ' reacquires shared device');
    equal(poll(m), { hr: 0, events: [] }, 'new acquisition discards old FIFO'); pair();
    equal(poll(m), { hr: 0, events: [[28, 128], [28, 0]] }, 'main reads worker acquisition');
    equal(com(e, device, 8), 0, 'worker Unacquire');
    equal(com(m, device, 9, 256, state), 0x8007000c, 'main sees explicit release');
    console.log(JSON.stringify({ tid, checks, failures: failures.length }));
  }
  equal(com(m, device, 2), 0, 'release device'); equal(com(m, root, 2), 0, 'release factory');
  equal(api(m, 'DestroyWindow', b), 1, 'destroy modal'); equal(api(m, 'DestroyWindow', a), 1, 'destroy owner');
  console.log(JSON.stringify({ checks, failures }));
  assert.equal(failures.length, 0, 'all thread instances share process keyboard lifetime and FIFO');
})().catch(error => { console.error(error.stack); process.exitCode = 1; });
