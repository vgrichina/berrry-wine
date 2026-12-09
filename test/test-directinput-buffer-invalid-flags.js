'use strict';

// Public LoadLibrary/GetProcAddress factory and guest x86 COM vtable calls.
// https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee417894(v=vs.85)
// Only 0 and DIGDD_PEEK are valid. Rejected calls must not consume input or
// acknowledge overflow, including NULL-output and zero-count polling calls.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const RPC = require('../lib/guest-rpc');
const signatures = require('../lib/host-import-sigs.generated.json').sigs;

(async () => {
  let bytes = process.argv[2] ? fs.readFileSync(process.argv[2]) : require('./compile-src').compileSrcWasm();
  if (bytes[0] === 0x1f) bytes = zlib.gunzipSync(bytes);
  console.log('module SHA256=' + crypto.createHash('sha256').update(bytes).digest('hex'));
  if (process.env.DI_FLAGS_MODULE_OUT) fs.writeFileSync(process.env.DI_FLAGS_MODULE_OUT, zlib.gzipSync(bytes));
  const module = new WebAssembly.Module(bytes), failures = [];
  let checks = 0;
  const equal = (a, b, label) => {
    checks++;
    try { assert.deepEqual(a, b, label); }
    catch { failures.push({ label, actual: a, expected: b }); }
  };
  for (const rpc of [false, true]) {
    let rpcCalls = 0;
    const { exports: e, memory, renderer } = await bootRenderHarness({ fonts: 'none', prebuiltModule: module,
      beforeInstantiate(ctx, host) {
        host.get_ticks = () => 1000;
        ctx.renderer._guestNowMs = ctx.renderer._inputNowMs = () => 1000;
        if (!rpc) return;
        const sigs = Object.fromEntries(['get_mouse_buttons_live', 'di_mouse_receipt', 'queue_mouse_input',
          'di_keyboard_buffer', 'get_key_down_state', 'queue_keyboard_input'].map(n => [n, signatures[n]]));
        const broker = RPC.createMainBroker(host.memory, { ...host }, sigs);
        const worker = RPC.createWorkerImports(host.memory, sigs, m => { rpcCalls++; broker.serveRpc(m.slot); }, { slot: 2 });
        Object.assign(host, worker.imports.host);
      } });
    const pe = makeFixture();
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length))); e.init_dx_com_thunks(); e.set_api_log(0);
    const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); return p; };
    const wr = (p, v) => e.guest_write32(p, v >>> 0), rd = p => e.guest_read32(p) >>> 0;
    const raw = (p, n) => new Uint8Array(memory.buffer, e.guest_to_wasm(p) >>> 0, n);
    const str = s => { const p = alloc(s.length + 1); Buffer.from(s + '\0').forEach((v, i) => e.guest_write8(p + i, v)); return p; };
    const stackBase = alloc(512), stack = stackBase + 128;
    let code = alloc(65536), calls = 0;
    function call(entry, args) {
      raw(stackBase, 512).fill(165); wr(stack, 0);
      args.forEach((v, i) => wr(stack + 4 + i * 4, v));
      const before = Buffer.from(raw(stackBase, 512));
      e.set_esp(stack); e.clear_yield(); e.set_eip(entry);
      for (let i = 0; i < 32 && e.get_eip(); i++) e.run(64);
      assert.equal(e.get_eip(), 0, 'bounded guest return');
      equal(e.get_esp() >>> 0, stack + 4 + args.length * 4, 'stdcall ESP');
      equal(Buffer.from(raw(stackBase, 512)), before, 'caller stack guards');
      calls++; return e.get_eax() >>> 0;
    }
    function com(obj, slot, ...args) {
      const b = Buffer.from([0xb8, 0, 0, 0, 0, 0x8b, 0x10, 0xff, 0xa2, 0, 0, 0, 0]);
      b.writeUInt32LE(obj, 1); b.writeUInt32LE(slot * 4, 9);
      const pc = code; code += 32; b.forEach((v, i) => e.guest_write8(pc + i, v));
      return call(pc, [obj, ...args]);
    }
    const dll = call(rd(iat('LoadLibraryA')), [str('dinput.dll')]); assert(dll);
    const factory = call(rd(iat('GetProcAddress')), [dll, str('DirectInputCreateA')]); assert(factory);
    const out = alloc(4), guid = alloc(16);
    equal(call(factory, [0x400000, 0x700, out, 0]), 0, 'public factory');
    const root = rd(out);
    function device(keyboard, size) {
      [keyboard ? 0x6f1d2b61 : 0x6f1d2b60, 0x11cfd5a0, 0x4544c7bf, 0x00005453].forEach((v, i) => wr(guid + i * 4, v));
      equal(com(root, 3, guid, out, 0), 0, 'public CreateDevice');
      const obj = rd(out), fmt = alloc(24), list = keyboard ? [[30, 0x1e0c], [57, 0x390c]] : [[0, 3], [4, 0x103]];
      const objects = alloc(list.length * 16), prop = alloc(20);
      [24, 16, 2, keyboard ? 256 : 16, list.length, objects].forEach((v, i) => wr(fmt + i * 4, v));
      list.forEach(([ofs, type], i) => [0, ofs, type, 0].forEach((v, j) => wr(objects + i * 16 + j * 4, v)));
      equal(com(obj, 11, fmt), 0, 'SetDataFormat');
      [20, 16, 0, 0, size].forEach((v, i) => wr(prop + i * 4, v));
      equal(com(obj, 6, 1, prop), 0, 'small DIPROP_BUFFERSIZE');
      equal(com(obj, 7), 0, 'Acquire'); return obj;
    }
    const a = device(true, 3), b = device(true, 5), mouse = device(false, 3);
    assert.notEqual(a, b);
    const area = alloc(192), data = area + 16, countArea = alloc(36), count = countArea + 16;
    function poll(obj, flags, n, pointer = data, invalid = false) {
      raw(area, 192).fill(165); raw(countArea, 36).fill(165); wr(count, n);
      const hr = com(obj, 10, 20, pointer, count, flags), got = rd(count);
      assert(got <= 8 || invalid, 'bounded record count');
      const records = pointer && got <= 8 ? Array.from({ length: got }, (_, i) =>
        [rd(data + i * 20), rd(data + i * 20 + 4) | 0, rd(data + i * 20 + 8), rd(data + i * 20 + 12)]) : [];
      if (invalid) {
        equal(hr, 0x80070057, 'invalid flags HRESULT ' + flags.toString(16));
        equal(got, n >>> 0, 'rejected count untouched');
        equal([...raw(area, 192)], Array(192).fill(165), 'rejected output untouched');
      } else {
        const end = pointer ? got * 20 : 0;
        equal([...raw(area, 16), ...raw(data + end, 176 - end)], Array(192 - end).fill(165), 'output perimeter');
        for (let i = 0; i < got && pointer; i++) equal(rd(data + i * 20 + 16), 0xa5a5a5a5, 'record stride padding');
      }
      equal([...raw(countArea, 16), ...raw(count + 4, 16)], Array(32).fill(165), 'count perimeter');
      return { hr, count: got, records };
    }
    const pairs = p => p.records.map(r => r.slice(0, 2));
    equal(poll(mouse, 0, 8).count, 0, 'initialize mouse through public polling');
    // Four transitions overfill A (two slots), but fit B (four slots).
    for (let cycle = 0; cycle < 3; cycle++) {
      renderer.handleKeyDown(65); renderer.handleKeyUp(65);
      renderer.handleKeyDown(32); renderer.handleKeyUp(32);
      const peek = poll(a, 1, 8), other = poll(b, 1, 8);
      equal(peek.hr, 1, 'A overflow'); equal(pairs(peek), [[30, 128], [30, 0]], 'A arrival order');
      equal(other.hr, 0, 'B independent overflow');
      equal(pairs(other), [[30, 128], [30, 0], [57, 128], [57, 0]], 'B independent capacity/order');
      // Unknown bits both with and without PEEK, record output, count-only,
      // zero-count overflow query and NULL INFINITE flush must all reject.
      for (const [flags, n, pointer] of [[2, 1, data], [3, 1, data], [0x80000000, 0, 0],
        [0x80000001, 8, 0], [0xfffffffe, 0xffffffff, 0], [0xffffffff, 1, data]]) {
        poll(a, flags, n, pointer, true);
        equal(poll(a, 1, 8), peek, 'rejected call preserves records/metadata/overflow');
        equal(poll(b, 1, 8), other, 'other keyboard unaffected');
      }
      equal(poll(a, 1, 0xffffffff, 0), { hr: 1, count: 2, records: [] }, 'NULL PEEK overflow count');
      const first = poll(a, 0, 1);
      equal(first, { hr: 1, count: 1, records: peek.records.slice(0, 1) }, 'consume acknowledges overflow');
      equal(poll(a, 1, 8), { hr: 0, count: 1, records: peek.records.slice(1) }, 'overflow reset retains suffix');
      equal(poll(a, 0, 8).records, peek.records.slice(1), 'consume suffix');
      equal(poll(a, 0, 8), { hr: 0, count: 0, records: [] }, 'repeated empty read');
      equal(poll(b, 0, 8), other, 'A consumption cannot consume B');
      renderer.handleRelativeMouseMove(7, -3, { guestCounts: true });
      const motion = poll(mouse, 1, 8);
      equal(motion.hr, 0, 'mouse PEEK'); equal(pairs(motion), [[0, 7], [4, -3]], 'mouse event order');
      for (const flags of [2, 3, 0x80000000, 0xffffffff]) {
        poll(mouse, flags, flags === 2 ? 0xffffffff : 1, flags === 2 ? 0 : data, true);
        equal(poll(mouse, 1, 8), motion, 'invalid mouse flags preserve PEEK metadata');
      }
      equal(poll(mouse, 0, 8), motion, 'mouse valid consumption');
      equal(poll(mouse, 0, 8).count, 0, 'mouse drained');
    }
    for (const obj of [a, b, mouse]) { equal(com(obj, 8), 0, 'Unacquire'); equal(com(obj, 2), 0, 'Release'); }
    equal(com(root, 2), 0, 'root Release');
    if (rpc) assert(rpcCalls > 0);
    console.log(JSON.stringify({ rpc, rpcCalls, calls, checks, failures }));
  }
  assert.equal(failures.length, 0, JSON.stringify(failures));
  console.log('PASS invalid buffered input flags preserve FIFO, overflow and independent devices');
})().catch(error => { console.error(error.stack); process.exitCode = 1; });
