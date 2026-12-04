'use strict';
// One authored ordinary keyboard pair: production renderer -> host -> RPC ->
// Worker USER thunks. No input import override, posted key or state setter.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const { createHostImports } = require('../lib/host-imports');
const { inputEventHwnd } = require('../lib/host-window');
const { installInputHandlers } = require('../lib/renderer-input');
const RPC = require('../lib/guest-rpc');
const allSigs = require('../lib/host-import-sigs.generated.json').sigs;
const sigs = Object.fromEntries(['check_input', 'check_input_token', 'check_input_hwnd',
  'check_input_lparam', 'input_validate', 'input_consumed', 'get_keyboard_state',
  'get_key_down_state'].map(n => [n, allSigs[n]]));

async function guest() {
  const { memory, module } = workerData;
  let e;
  const rpc = RPC.createWorkerImports(memory, sigs, m => parentPort.postMessage(m),
    { slot: 0, getExports: () => e, guestToWasm: p => e.guest_to_wasm(p) });
  const imports = createHostImports({ getMemory: () => memory.buffer,
    resourceJson: { menus: {}, dialogs: {}, strings: {}, bitmaps: {} } });
  Object.assign(imports.host, { memory, log() {}, log_i32() {} }, rpc.imports.host);
  e = (await WebAssembly.instantiate(module, imports)).exports;
  const dv = new DataView(memory.buffer), wa = p => e.guest_to_wasm(p) >>> 0;
  const names = ['RegisterClassA', 'CreateWindowExA', 'PeekMessageA', 'GetMessageA',
    'GetKeyState', 'GetKeyboardState', 'GetTickCount', 'GetMessageTime', 'GetMessagePos'];
  const api = require('../src/api_table.json'), regions = require('../lib/region-map.generated');
  const thunk = 0x7500000, stack = 0x510000, msg = 0x520000, out = 0x530000;
  // load_pe normally publishes these markers before init_thread scans them.
  // A null continuation halts after WM_NCCREATE with saved_ret/HWND unpopped.
  const continuations = [0xCACA0029, 0xCACA0001, 0xCACA0022, 0xCACA0023,
    0xCACA0024, 0xCACA0031, 0xCACA003D];
  names.forEach((name, i) => dv.setUint32(regions.BASE.THUNK_BASE + i * 8 + 4,
    api.find(a => a.name === name).id, true));
  continuations.forEach((marker, i) => dv.setUint32(
    regions.BASE.THUNK_BASE + (names.length + i) * 8, marker, true));
  const count = names.length + continuations.length;
  e.init_thread(0, 0x400000, 0x400000, 0x600000, thunk, thunk + count * 8, count, 0);
  e.set_process_id(7);
  const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
  let caller = 0x402000;
  function call(name, args = []) {
    // Like public render-helper callers: call_func adds four args + sentinel
    // (20 bytes). Our x86 caller pushes the API args and CALL return address;
    // stdcall must restore its entry ESP before the caller's final RET.
    const code = [];
    for (const arg of args.slice().reverse()) code.push(0x68, ...u32(arg));
    code.push(0xb8, ...u32(thunk + names.indexOf(name) * 8), 0xff, 0xd0,
      0xa3, ...u32(0x550000), 0x89, 0x25, ...u32(0x550004), 0xc3);
    new Uint8Array(memory.buffer).set(code, wa(caller));
    e.clear_yield(); e.set_esp(stack); e.call_func(caller, 0, 0, 0, 0);
    caller += 128; // Distinct code avoids reusing decoded blocks after writes.
    for (let i = 0; i < 64 && e.get_eip(); i++) e.run(10000);
    assert.equal(e.get_eip(), 0, name + ' returned to sentinel');
    assert.equal(dv.getUint32(wa(0x550004), true), stack - 20, name + ' stdcall stack');
    assert.equal(e.get_esp(), stack - 16, name + ' caller RET stack');
    return dv.getUint32(wa(0x550000), true);
  }
  // Record actual callback messages, then return TRUE with stdcall RET 16.
  new Uint8Array(memory.buffer).set([0xa1, ...u32(0x560000),
    0x8b, 0x4c, 0x24, 8, 0x89, 0x0c, 0x85, ...u32(0x560004),
    0xff, 0x05, ...u32(0x560000), 0xb8, 1, 0, 0, 0, 0xc2, 16, 0], wa(0x401000));
  new Uint8Array(memory.buffer).set(Buffer.from('KeyboardRemoval\0'), wa(0x540000));
  dv.setUint32(wa(0x540100) + 4, 0x401000, true);
  dv.setUint32(wa(0x540100) + 36, 0x540000, true);
  assert(call('RegisterClassA', [0x540100]));
  const hwnd = call('CreateWindowExA', [0, 0x540000, 0x540000, 0x10000000,
    0, 0, 320, 200, 0, 0, 0x400000, 0]);
  assert.equal(hwnd, 0x10001, 'first authored HWND');
  const startupMessages = Array.from({ length: dv.getUint32(wa(0x560000), true) },
    (_, i) => dv.getUint32(wa(0x560004) + i * 4, true));
  assert.deepEqual(startupMessages.slice(0, 2), [0x81, 1], 'both creation callbacks completed');
  e.set_focus_hwnd(hwnd);
  let drained = false;
  for (let i = 0; i < 32; i++) {
    if (!call('PeekMessageA', [msg, 0, 0, 0, 1])) { drained = true; break; }
  }
  assert(drained, 'bounded startup queue drain');
  function state(label, down) {
    const scalar = call('GetKeyState', [0x41]);
    assert.equal(scalar & 0x8001, down ? 0x8000 : 0, label + ' GetKeyState');
    const bool = call('GetKeyboardState', [out]);
    assert.equal(bool, 1, label + ' GetKeyboardState BOOL');
    const a = dv.getUint8(wa(out) + 0x41);
    assert.equal(a, down ? 0x80 : 0, label + ' snapshot A');
    return { label, scalar, bool, a };
  }
  parentPort.postMessage({ type: 'ready', hwnd });
  parentPort.once('message', () => {
    try {
      const rows = [], states = [state('both physical edges queued', false)];
      for (const [message, lparam, down] of [[0x100, 0x001e0001, true], [0x101, 0xc01e0001, false]]) {
        states.push(state('before peek ' + message, !down));
        for (const remove of [false, true]) {
          const before = call('GetTickCount');
          const bool = remove ? call('GetMessageA', [msg, 0, 0x100, 0x101])
            : call('PeekMessageA', [msg, 0, 0x100, 0x101, 0]);
          const words = Array.from({ length: 7 }, (_, i) => dv.getUint32(wa(msg) + i * 4, true));
          const after = call('GetTickCount');
          assert.equal(bool, 1, 'retrieval BOOL');
          assert.deepEqual(words.slice(0, 4), [0x10001, message, 0x41, lparam]);
          // msg_store_input_tail obtains current host ticks on each retrieval,
          // and retains last_msg_pos for keys. Read the actual public sources.
          assert((words[4] - before >>> 0) <= (after - before >>> 0), 'time bracket');
          assert.equal(call('GetMessageTime'), words[4]);
          const pos = call('GetMessagePos');
          assert.equal(pos, ((words[6] & 0xffff) << 16 | (words[5] & 0xffff)) >>> 0);
          rows.push({ remove, bool, words, before, after, pos });
          states.push(state((remove ? 'after GetMessage ' : 'after PM_NOREMOVE ') + message,
            remove ? down : !down));
        }
      }
      assert.equal(call('PeekMessageA', [msg, 0, 0x100, 0x101, 0]), 0, 'pair exhausted');
      parentPort.postMessage({ type: 'result', startupMessages, rows, states });
    } catch (error) { parentPort.postMessage({ type: 'error', error: error.stack }); }
    parentPort.close();
  });
}

async function main() {
  const scope = { console, createHostImports, inputEventHwnd,
    require: require('node:module').createRequire(path.join(__dirname, '../host.js')) };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../host.js'), 'utf8') +
    '\nglobalThis.WineAssembly = WineAssembly;', scope);
  class Renderer { constructor() { this.inputQueue = []; this.windows = {}; } }
  installInputHandlers(Renderer);
  const renderer = new Renderer(), wine = new scope.WineAssembly();
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const bytes = fs.readFileSync(process.env.WA_TEST_WASM || path.join(__dirname, '../build/wine-assembly.wasm'));
  const module = await WebAssembly.compile(bytes);
  // Browser-side instance is an ownership token; all guest API execution is
  // in the actual Worker. The producer's Worker branch must queue ordinary keys.
  wine.memory = memory; wine.instance = { exports: {} }; wine.renderer = renderer;
  wine.processId = 7; wine.guestWorker = {}; wine.logToUI = () => {};
  renderer._guestWorkerWasms = new WeakSet([wine.instance]);
  const table = wine.getImports().host;
  const broker = RPC.createMainBroker(memory, table, sigs);
  const worker = new Worker(__filename, { workerData: { memory, module } });
  let result;
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('bounded Worker deadline 15s')), 15000);
      worker.on('error', reject);
      worker.on('exit', code => { clearTimeout(timer); result ? resolve() : reject(Error('Worker exit ' + code)); });
      worker.on('message', m => {
        try {
          if (m.t === 'rpc') broker.serveRpc(m.slot);
          else if (m.type === 'ready') {
            const win = { hwnd: m.hwnd, wasm: wine.instance, visible: true,
              processId: 7, _lookupProcess: wine._processObject };
            renderer.windows[m.hwnd] = win; renderer._foregroundWindow = win;
            renderer.handleKeyDown(0x41, { code: 'KeyA' });
            renderer.handleKeyUp(0x41, { code: 'KeyA' });
            assert.equal(renderer.inputQueue.length, 2);
            assert(renderer.inputQueue.every(e => e.type === 'key' && !('keyStateSnapshot' in e)));
            broker.publish({ inputPending: 2 }); worker.postMessage({ type: 'go' });
          } else if (m.type === 'result') result = m;
          else if (m.type === 'error') reject(Error(m.error));
        } catch (error) { reject(error); }
      });
    });
    assert.equal(renderer.inputQueue.length, 0);
    console.log(JSON.stringify({ pass: true, actualWorker: true, productionHostInput: true,
      productionRenderer: true, productionRpc: true,
      moduleSHA256: require('node:crypto').createHash('sha256').update(bytes).digest('hex'), ...result }));
  } finally { await worker.terminate(); }
}
if (isMainThread) main().catch(e => { console.error(e.stack); process.exitCode = 1; });
else guest().catch(e => { parentPort.postMessage({ type: 'error', error: e.stack }); parentPort.close(); });
