'use strict';

// SetEventNotification selects an event; only device changes signal it.
// https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee417927(v=vs.85)
// Authored PE, public factories/COM/Win32 calls and production renderer input.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHostImports } = require('../lib/host-imports');
const { Win98Renderer } = require('../lib/renderer');
const { createCanvas } = require('../lib/raster-canvas');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const { checkLoadPeEntry } = require('../lib/process-boot');
const RPC = require('../lib/guest-rpc');
const signatures = require('../lib/host-import-sigs.generated.json').sigs;

(async () => {
  const wasmArg = process.argv.find(a => a.startsWith('--wasm='));
  const module = new WebAssembly.Module(wasmArg
    ? fs.readFileSync(wasmArg.slice(7)) : require('./compile-src').compileSrcWasm());
  let checks = 0;
  const failures = [];
  function equal(got, expected, label) {
    checks++;
    try { assert.deepEqual(got, expected, label); }
    catch { failures.push({ label, got, expected }); }
  }
  for (const rpc of [false, true]) {
    let publish = () => {}, rpcCalls = 0;
    const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
    const renderer = new Win98Renderer(createCanvas(640, 480));
    const ctx = { getMemory: () => memory.buffer, renderer, onExit() {}, resourceJson: {} };
    const imports = createHostImports(ctx);
    imports.host.memory = memory;
    if (rpc) {
      const host = imports.host;
      const names = ['di_set_event_notification', 'di_keyboard_buffer',
        'get_mouse_buttons_live', 'di_mouse_receipt', 'queue_mouse_input',
        'get_key_down_state', 'queue_keyboard_input'];
      const sigs = Object.fromEntries(names.map(n => [n, signatures[n]]));
      const broker = RPC.createMainBroker(host.memory, { ...host }, sigs);
      publish = () => broker.publish({});
      const worker = RPC.createWorkerImports(host.memory, sigs,
        m => { rpcCalls++; broker.serveRpc(m.slot); }, { slot: 2 });
      Object.assign(host, worker.imports.host);
    }
    const instance = new WebAssembly.Instance(module, imports), e = instance.exports;
    ctx.exports = e; renderer.wasm = instance; renderer.wasmMemory = memory;
    const pe = makeFixture();
    new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)));
    e.init_dx_com_thunks(); e.set_api_log(0);
    const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); return p; };
    const wr = (p, v) => e.guest_write32(p, v >>> 0), rd = p => e.guest_read32(p) >>> 0;
    const raw = (p, n) => new Uint8Array(memory.buffer, e.guest_to_wasm(p) >>> 0, n);
    const words = a => { const p = alloc(a.length * 4); a.forEach((v, i) => wr(p + i * 4, v)); return p; };
    const str = s => { const p = alloc(s.length + 1); raw(p, s.length + 1).set(Buffer.from(s + '\0')); return p; };
    const stackBase = alloc(1024), stack = stackBase + 128;
    function call(entry, args) {
      raw(stackBase, 1024).fill(165); wr(stack, 0);
      args.forEach((v, i) => wr(stack + 4 + i * 4, v));
      const before = Buffer.from(raw(stackBase, 1024));
      e.set_esp(stack); e.clear_yield(); e.set_eip(entry);
      for (let i = 0; i < 32 && e.get_eip(); i++) e.run(64);
      assert.equal(e.get_eip(), 0, 'bounded guest return');
      equal(e.get_esp() >>> 0, stack + 4 + args.length * 4, 'stdcall ESP');
      equal(Buffer.from(raw(stackBase, 1024)), before, 'caller guards');
      return e.get_eax() >>> 0;
    }
    function com(obj, slot, ...args) {
      const b = Buffer.from([0xb8, 0, 0, 0, 0, 0x8b, 0x10, 0xff, 0xa2, 0, 0, 0, 0]);
      b.writeUInt32LE(obj, 1); b.writeUInt32LE(slot * 4, 9);
      const pc = alloc(b.length); raw(pc, b.length).set(b);
      return call(pc, [obj, ...args]);
    }
    const apiTable = require('../src/api_table.json');
    const thunkWa = require('../lib/region-map.generated').BASE.THUNK_BASE;
    const dv = new DataView(memory.buffer);
    const thunk = (thunkWa - e.get_guest_base() + e.get_image_base()) >>> 0;
    function api(name, ...args) {
      const saved = dv.getUint32(thunkWa + 4, true);
      try {
        dv.setUint32(thunkWa + 4, apiTable.find(a => a.name === name).id, true);
        return call(thunk, args);
      } finally { dv.setUint32(thunkWa + 4, saved, true); }
    }
    const dll = call(rd(iat('LoadLibraryA')), [str('dinput.dll')]); assert(dll);
    const factory = call(rd(iat('GetProcAddress')), [dll, str('DirectInputCreateA')]); assert(factory);
    const out = alloc(4);
    equal(call(factory, [0x400000, 0x700, out, 0]), 0, 'DirectInputCreateA');
    const root = rd(out);
    for (const keyboard of [false, true]) for (const manual of [0, 1]) {
      const label = JSON.stringify({ rpc, keyboard, manual });
      const guid = words([keyboard ? 0x6f1d2b61 : 0x6f1d2b60, 0x11cfd5a0, 0x4544c7bf, 0x5453]);
      equal(com(root, 3, guid, out, 0), 0, label + ' CreateDevice');
      const obj = rd(out), size = keyboard ? 256 : 16;
      const objects = words(keyboard ? [0, 0x11, 0x8000110c, 0] : [0, 0, 3, 0]);
      const format = words([24, 16, keyboard ? 2 : 1, size, 1, objects]);
      equal(com(obj, 11, format), 0, label + ' format');
      equal(com(obj, 13, 0, 10), 0, label + ' background cooperation');
      equal(com(obj, 6, 1, words([20, 16, 0, 0, 32])), 0, label + ' buffer');
      if (!keyboard) renderer.handleMouseMove(10, 10);
      const event = api('CreateEventA', 0, manual, 0, 0);
      const preset = api('CreateEventA', 0, manual, 1, 0); assert(event && preset);
      equal(com(obj, 12, event), 0, label + ' select unsignaled event');
      equal(api('WaitForSingleObject', event, 0), 258, label + ' registration remains idle');
      const count = words([32]), data = alloc(32 * 16);
      raw(data, 32 * 16).fill(165);
      equal(com(obj, 10, 16, data, count, 0), 0x8007000c, label + ' early read still NOTACQUIRED');
      equal(rd(count), 32, label + ' failed read preserves count');
      equal([...raw(data, 32 * 16)], Array(32 * 16).fill(165), label + ' failed read preserves records');
      equal(com(obj, 12, preset), 0, label + ' replace with signaled event');
      equal(api('WaitForSingleObject', preset, 0), 0, label + ' registration preserves existing signal');
      equal(api('ResetEvent', preset), 1, label + ' explicit reset');
      equal(com(obj, 12, event), 0, label + ' select again');
      equal(api('WaitForSingleObject', event, 0), 258, label + ' replacement remains idle');
      equal(com(obj, 7), 0, label + ' Acquire');
      equal(com(obj, 12, preset), 0x800700aa, label + ' acquired replacement denied');
      equal(api('WaitForSingleObject', event, 0), 258, label + ' no input yet');
      wr(count, 32);
      equal(com(obj, 10, 16, data, count, 0), 0, label + ' initial input baseline');
      if (keyboard) { renderer.handleKeyDown(87); renderer.handleKeyUp(87); }
      else renderer.handleMouseMove(30 + manual * 10, 40 + manual * 10);
      publish();
      equal(api('WaitForSingleObject', event, 0), 0, label + ' real input signals');
      equal(api('WaitForSingleObject', preset, 0), 258, label + ' replaced handle stays idle');
      equal(api('WaitForSingleObject', event, 0), manual ? 0 : 258, label + ' reset semantics');
      equal(api('ResetEvent', event), 1, label + ' reset notification');
      wr(count, 32); equal(com(obj, 10, 16, data, count, 0), 0, label + ' input read');
      equal(rd(count) > 0, true, label + ' records delivered');
      equal(com(obj, 8), 0, label + ' Unacquire');
      equal(com(obj, 12, 0), 0, label + ' disable');
      if (keyboard) { renderer.handleKeyDown(87); renderer.handleKeyUp(87); }
      else renderer.handleMouseMove(80 + manual * 10, 90 + manual * 10);
      equal(api('WaitForSingleObject', event, 0), 258, label + ' disabled handle stays idle');
      equal(com(obj, 2), 0, label + ' Release');
      equal(api('CloseHandle', event), 1, label + ' close event');
      equal(api('CloseHandle', preset), 1, label + ' close preset');
    }
    equal(com(root, 2), 0, 'release root');
    if (rpc) equal(rpcCalls > 0, true, 'RPC path exercised');
  }
  console.log(JSON.stringify({ checks, failures }));
  if (failures.length) process.exitCode = 1;
})().catch(error => { console.error(error); process.exitCode = 1; });
