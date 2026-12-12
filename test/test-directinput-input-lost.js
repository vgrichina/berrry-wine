'use strict';

// A foreground keyboard must distinguish involuntary loss from Unacquire.
// This is the documented GetDeviceData/GetDeviceState recovery contract:
// https://learn.microsoft.com/previous-versions/windows/desktop/ee416312(v=vs.85)
// Public PE imports and x86 COM calls, on every real USER thread ID 1..16.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

(async () => {
  const bytes = process.argv[2] ? fs.readFileSync(process.argv[2]) : require('./compile-src').compileSrcWasm();
  console.log('module SHA256=' + crypto.createHash('sha256').update(bytes).digest('hex'));
  const module = new WebAssembly.Module(bytes), failures = [];
  let checks = 0;
  const equal = (actual, expected, label) => {
    checks++;
    try { assert.deepEqual(actual, expected, label); }
    catch { failures.push({ label, actual, expected }); }
  };
  const { exports: e, memory, renderer } = await bootRenderHarness({ fonts: 'none', prebuiltModule: module });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  checkLoadPeEntry(e.load_pe(pe.length));
  e.init_dx_com_thunks();
  const boot = [e.get_image_base(), e.get_code_start(), e.get_code_end(),
    e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()];
  // Run each real thread arena sequentially over the loaded process memory.
  for (let tid = 1; tid <= 16; tid++) {
    if (tid > 1) e.init_thread(tid - 1, ...boot);
    assert.equal(e.get_current_thread_id(), tid, 'real executing TID');
    e.set_api_log(0);
    const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); return p; };
    const wr = (p, v) => e.guest_write32(p, v >>> 0), rd = p => e.guest_read32(p) >>> 0;
    const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
    const read = (p, n) => Array.from({ length: n }, (_, i) => e.guest_read8(p + i));
    const str = s => { const p = alloc(s.length + 1); put(p, Buffer.from(s + '\0')); return p; };
    const stackBase = alloc(512), stack = stackBase + 128, code = alloc(32);
    let calls = 0;
    function call(entry, args) {
      put(stackBase, Buffer.alloc(512, 165)); wr(stack, 0);
      args.forEach((v, i) => wr(stack + 4 + i * 4, v));
      const before = read(stackBase, 512);
      e.set_esp(stack); e.clear_yield(); e.set_eip(entry);
      for (let i = 0; i < 32 && e.get_eip(); i++) e.run(64);
      assert.equal(e.get_eip(), 0, 'bounded guest return');
      equal(e.get_esp() >>> 0, stack + 4 + args.length * 4, 'T' + tid + ' stdcall ESP');
      equal(read(stackBase, 512), before, 'T' + tid + ' caller stack guards');
      calls++; return e.get_eax() >>> 0;
    }
    function com(obj, slot, ...args) {
      const b = Buffer.from([0xb8, 0, 0, 0, 0, 0x8b, 0x10, 0xff, 0xa2, 0, 0, 0, 0]);
      b.writeUInt32LE(obj, 1); b.writeUInt32LE(slot * 4, 9); put(code, b);
      return call(code, [obj, ...args]);
    }
    const dll = call(rd(iat('LoadLibraryA')), [str('dinput.dll')]); assert(dll);
    const factory = call(rd(iat('GetProcAddress')), [dll, str('DirectInputCreateA')]); assert(factory);
    const user = call(rd(iat('LoadLibraryA')), [str('user32.dll')]), entries = new Map();
    function api(name, ...args) {
      if (!entries.has(name)) entries.set(name, call(rd(iat('GetProcAddress')), [user, str(name)]));
      assert(entries.get(name), name); return call(entries.get(name), args);
    }
    const out = alloc(4), guid = alloc(16), fmt = alloc(24), objects = alloc(32), prop = alloc(20);
    equal(call(factory, [0x400000, 0x700, out, 0]), 0, 'factory'); const root = rd(out);
    [0x6f1d2b61, 0x11cfd5a0, 0x4544c7bf, 0x00005453].forEach((v, i) => wr(guid + i * 4, v));
    equal(com(root, 3, guid, out, 0), 0, 'keyboard'); const baseDevice = rd(out);
    [0x5944e682, 0x11cfc92e, 0x4544c7bf, 0x00005453].forEach((v, i) => wr(guid + i * 4, v));
    equal(com(baseDevice, 0, guid, out), 0, 'public Device2 interface'); const device = rd(out);
    [24, 16, 2, 256, 2, objects].forEach((v, i) => wr(fmt + i * 4, v));
    [0, 17, 0x110c, 0, 0, 28, 0x1c0c, 0].forEach((v, i) => wr(objects + i * 4, v));
    equal(com(device, 11, fmt), 0, 'format');
    [20, 16, 0, 0, 16].forEach((v, i) => wr(prop + i * 4, v));
    equal(com(device, 6, 1, prop), 0, 'buffer');
    const create = parent => api('CreateWindowExA', 0, str('STATIC'), str('loss T' + tid), 0x90000000,
      0, 0, 320, 200, parent, 0, 0x400000, 0);
    const a = create(0), b = create(a); assert(a && b);
    equal(api('GetWindowThreadProcessId', a, 0), tid, 'real window owner TID');
    api('SetForegroundWindow', a);
    equal(com(device, 13, a, 6), 0, 'foreground nonexclusive cooperation');
    const state = alloc(288), data = alloc(352), count = alloc(4);
    function denied(hr, label) {
      put(state, Buffer.alloc(288, 165)); put(data, Buffer.alloc(352, 165)); wr(count, 16);
      equal(com(device, 9, 256, state + 16), hr, 'T' + tid + ' ' + label + ' immediate HRESULT');
      equal(read(state, 288), Array(288).fill(165), label + ' immediate untouched');
      equal(com(device, 10, 20, data + 16, count, 0), hr, 'T' + tid + ' ' + label + ' buffered HRESULT');
      equal(rd(count), 16, label + ' count untouched');
      equal(read(data, 352), Array(352).fill(165), label + ' buffered untouched');
      equal(com(device, 25), hr, 'T' + tid + ' ' + label + ' Poll HRESULT');
    }
    denied(0x8007000c, 'never acquired');
    equal(com(device, 7), 0, 'initial Acquire');
    renderer.handleKeyDown(87); renderer.handleKeyUp(87);
    api('SetForegroundWindow', b);
    denied(0x8007001e, 'lost to owned modal');
    equal(com(device, 7), 0x80070005, 'background reacquire refused');
    denied(0x8007001e, 'failed reacquire retains loss');
    renderer.handleKeyDown(87); renderer.handleKeyUp(87);
    api('SetForegroundWindow', a);
    denied(0x8007001e, 'return alone cannot reacquire');
    // The usual application recovery branch must actually execute Acquire.
    const hr = com(device, 10, 20, data + 16, count, 0);
    let recovered = false;
    if (hr === 0x8007001e) { equal(com(device, 7), 0, 'application recovery Acquire'); recovered = true; }
    equal(recovered, true, 'T' + tid + ' INPUTLOST recovery branch');
    // Keep the remaining controls independent on the intentionally RED module.
    if (!recovered) equal(com(device, 7), 0, 'baseline control reacquire');
    wr(count, 16); equal(com(device, 10, 20, data + 16, count, 0), 0, 'fresh FIFO');
    equal(rd(count), 0, 'old and lost-interval events discarded');
    renderer.handleKeyDown(13, { code: 'Enter', location: 0 });
    renderer.handleKeyUp(13, { code: 'Enter', location: 0 });
    wr(count, 16); equal(com(device, 10, 20, data + 16, count, 0), 0, 'new input after recovery');
    equal(rd(count), 2, 'one press/release pair');
    equal([rd(data + 16), rd(data + 20), rd(data + 36), rd(data + 40)], [28, 128, 28, 0], 'physical Enter events');
    equal(com(device, 7), 1, 'already acquired S_FALSE');
    api('SetForegroundWindow', b); api('SetForegroundWindow', a);
    denied(0x8007001e, 'unpolled away/back loss');
    com(device, 8);
    denied(0x8007000c, 'explicit Unacquire clears loss');
    equal(com(device, 8), 1, 'repeat Unacquire S_FALSE');
    equal(com(device, 7), 0, 'Acquire after explicit release');
    equal(com(device, 8), 0, 'release active acquisition');
    denied(0x8007000c, 'ordinary Unacquire');
    equal(com(device, 2), 1, 'release Device2 reference'); equal(com(baseDevice, 2), 0, 'release base device'); equal(com(root, 2), 0, 'release factory');
    equal(api('DestroyWindow', b), 1, 'destroy modal'); equal(api('DestroyWindow', a), 1, 'destroy owner');
    console.log(JSON.stringify({ tid, calls, checks, failures: failures.length }));
  }
  console.log(JSON.stringify({ checks, failureCount: failures.length, failures: failures.map(f => ({...f, actual: Array.isArray(f.actual) ? {length:f.actual.length,sha256:crypto.createHash('sha256').update(JSON.stringify(f.actual)).digest('hex')} : f.actual, expected: Array.isArray(f.expected) ? {length:f.expected.length,sha256:crypto.createHash('sha256').update(JSON.stringify(f.expected)).digest('hex')} : f.expected})) }));
  assert.equal(failures.length, 0, 'lost acquisition must permit the documented recovery branch');
})().catch(error => { console.error(error.stack); process.exitCode = 1; });
