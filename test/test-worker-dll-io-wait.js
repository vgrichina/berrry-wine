'use strict';
// A real Worker DLL initializer must finish its public ReadFile calls across
// provider waits, preserving the callback gate and each owning Win32 thread.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { GuestThreadHost } = require('../lib/guest-thread-host');
const { createHostImports } = require('../lib/host-imports');
const { VirtualFS } = require('../lib/filesystem');
const bp = require('../lib/byte-provider');
const { sigs } = require('../lib/host-import-sigs.generated.json');
const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const DATA = 0x403000;
function image(code, dll = false, names = []) {
  const b = Buffer.alloc(0x2400), p = 0x80, o = p + 24, s = o + 0xe0;
  b.writeUInt16LE(0x5a4d, 0); b.writeUInt32LE(p, 0x3c); b.writeUInt32LE(0x4550, p);
  b.writeUInt16LE(0x14c, p + 4); b.writeUInt16LE(1, p + 6); b.writeUInt16LE(0xe0, p + 20);
  b.writeUInt16LE(dll ? 0x210e : 0x010e, p + 22); b.writeUInt16LE(0x10b, o);
  b.writeUInt32LE(0x1000, o + 16); b.writeUInt32LE(dll ? 0x10000000 : 0x400000, o + 28);
  b.writeUInt32LE(0x1000, o + 32); b.writeUInt32LE(0x200, o + 36);
  b.writeUInt32LE(0x4000, o + 56); b.writeUInt32LE(0x200, o + 60);
  b.writeUInt16LE(3, o + 68); b.writeUInt32LE(0x100000, o + 72); b.writeUInt32LE(16, o + 92);
  b.write('.text', s); b.writeUInt32LE(0x3000, s + 8); b.writeUInt32LE(0x1000, s + 12);
  b.writeUInt32LE(0x2200, s + 16); b.writeUInt32LE(0x200, s + 20); b.writeUInt32LE(0xe0000060, s + 36);
  Buffer.from(code).copy(b, 0x200);
  if (names.length) {
    b.writeUInt32LE(0x2000, o + 104); b.writeUInt32LE(40, o + 108);
    b.writeUInt32LE(0x2100, 0x1200); b.writeUInt32LE(0x2200, 0x120c); b.writeUInt32LE(0x2100, 0x1210);
    b.write('kernel32.dll\0', 0x1400);
    names.forEach((name, i) => { const rva = 0x2240 + i * 64;
      b.writeUInt32LE(rva, 0x1300 + i * 4); b.write(name + '\0', rva - 0xe00 + 2); });
    b.write('c:\\lazy.bin\0', 0x1800);
  }
  return b;
}
function readerDll() {
  const code = [], emit = (...b) => code.push(...b), push = n => emit(0x68, ...u32(n));
  emit(0x53, 0x56, 0x8b, 0x5c, 0x24, 12); // preserve EBX/ESI, module base
  emit(0xff, 0x93, ...u32(0x2100), 0xa3, ...u32(DATA + 0x30));
  for (const n of [0, 0, 3, 0, 1, 0x80000000]) push(n);
  emit(0x8d, 0x83, ...u32(0x2600), 0x50, 0xff, 0x93, ...u32(0x2104), 0x89, 0xc6);
  for (let i = 0; i < 2; i++) {
    for (const n of [0, DATA + 0x20 + i * 4, 4, DATA + i * 4]) push(n);
    emit(0x56, 0xff, 0x93, ...u32(0x2108), 0xa3, ...u32(DATA + 0x28 + i * 4));
  }
  emit(0x56, 0xff, 0x93, ...u32(0x210c), 0xff, 0x05, ...u32(DATA + 0x38));
  emit(0x5e, 0x5b, 0xb8, 1, 0, 0, 0, 0xc2, 12, 0);
  return image(code, true, ['GetCurrentThreadId', 'CreateFileA', 'ReadFile', 'CloseHandle']);
}
async function exercise(module, tid, fault = false) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const vfs = new VirtualFS(), bytes = new Uint8Array([19, 27, 35, 43, 51, 69, 77, 85]);
  let fills = 0, reads = 0, host, entered, release;
  const ready = new Promise(resolve => { entered = resolve; });
  const held = new Promise(resolve => { release = resolve; });
  vfs.setProviderFile('c:\\lazy.bin', { provider: bp.cached({ size: 8, async readRange(offset, length) {
    reads++; if (reads === 1) { entered(); await held; }
    if (fault) throw Error('test provider unavailable');
    return bytes.slice(offset, offset + length);
  } }, { chunkSize: 4, maxChunks: 8, readAhead: 0, prefetch: 0 }) });
  const ctx = { getMemory: () => memory.buffer, vfs,
    resourceJson: { menus: {}, dialogs: {}, strings: {}, bitmaps: {} }, onExit() {} };
  const imports = createHostImports(ctx); imports.host.memory = memory;
  imports.host.io_fill_sync = async key => {
    assert.equal(key, tid, 'broker fills the actual owning Win32 thread');
    const pending = vfs.getPendingRead(key); assert(pending, 'real ReadFile published a pending provider range');
    fills++; await vfs.fillPendingRead(pending); return 1;
  };
  host = new GuestThreadHost({ memory, module, sigs, hostImports: imports.host,
    workerUrl: path.join(__dirname, '../lib/guest-worker.js'), clockIntervalMs: 0 });
  try {
    await host.start();
    const exe = image([0xc3]); await host.loadPe(exe, 'read-control.exe', 1);
    const imageBase = await host.callExport('get_image_base');
    ctx.exports = { get_image_base: () => imageBase };
    await host.callExport('set_current_thread_id', tid);
    const at = await host.callExport('guest_to_wasm', DATA);
    const gateAt = await host.callExport('get_dll_callback_lock');
    const view = new DataView(memory.buffer), read = off => view.getUint32(at + off, true);
    const before = [await host.callExport('get_eip'), await host.callExport('get_esp')];
    let settled = false;
    const loading = host.loadDlls([{ name: 'reader.dll', bytes: readerDll() }], exe)
      .then(rows => ({ rows }), error => ({ error })).then(result => { settled = true; return result; });
    // Baseline rejects immediately at yield 12; a fixed Worker starts the real
    // provider while retaining its initializer frame instead of restoring it.
    const outcome = await Promise.race([loading, ready.then(() => 'held')]);
    assert.equal(outcome, 'held', 'DLL ReadFile must enter the provider before initializer completion');
    assert.equal(settled, false); assert.equal(read(0x38), 0);
    assert.notEqual(Atomics.load(new Int32Array(memory.buffer, gateAt, 2), 0), 0, 'DLL gate stays owned across fill');
    await new Promise(resolve => setTimeout(resolve, 5));
    assert.equal(settled, false); assert.equal(fills, 1, 'held I/O does not spin or duplicate the callback');
    release(); const result = await loading;
    if (result.error) throw result.error;
    assert.equal(result.rows.length, 1); assert.equal(read(0x30), tid); assert.equal(read(0x38), 1);
    assert.deepEqual([read(0x20), read(0x24), read(0x28), read(0x2c)], fault ? [0, 0, 0, 0] : [4, 4, 1, 1]);
    if (!fault) assert.deepEqual([...new Uint8Array(memory.buffer, at, 8)], [...bytes]);
    assert.equal(fills, 2, 'both distinct ReadFile parks finish exactly once');
    assert.deepEqual([await host.callExport('get_eip'), await host.callExport('get_esp')], before);
    assert.deepEqual([...new Int32Array(memory.buffer, gateAt, 2)], [0, 0], 'completed callback releases gate');
    console.log(JSON.stringify({ tid, fault, fills, reads, completed: read(0x38) }));
  } finally { release(); await host.stop(); }
}

async function guards() {
  const vm = require('node:vm');
  const context = { URL, performance, setTimeout, clearTimeout, importScripts() {},
    location: { href: 'https://example.invalid/guest-worker.js' }, postMessage() {},
    ThreadSendWaits: require('../lib/thread-send-waits'),
    RenderWorker: require('../lib/render-worker'), GuestRpc: require('../lib/guest-rpc') };
  context.self = context; vm.createContext(context);
  vm.runInContext(fs.readFileSync(require.resolve('../lib/guest-worker'), 'utf8'), context);
  const wait = vm.runInContext('waitForDllCriticalSection', context);
  for (const mode of ['success', 'refused', 'throw', 'eip', 'esp', 'thread', 'yield', 'halt', 'memory', 'instance', 'transport', 'retired', 'tid0', 'tid17', 'missing']) {
    const state = { tid: 1, eip: 100, esp: 200, yield: 12, halt: 4, clears: 0, retired: false };
    const ex = { memory: { buffer: new SharedArrayBuffer(4096) },
      get_current_thread_id: () => state.tid, get_eip: () => state.eip,
      get_esp: () => state.esp, get_yield_reason: () => state.yield,
      get_last_run_halt: () => state.halt, clear_yield: () => { state.clears++; } };
    let release, calls = 0;
    const held = new Promise(resolve => { release = resolve; });
    const transport = { imports: { host: { io_fill_sync: async tid => {
      calls++; assert.equal(tid, 1); await held;
      if (mode === 'throw') throw Error('broker failed');
      return mode === 'refused' ? 0 : 1;
    } } } };
    context.fixture = { exports: ex }; context.transport = transport;
    context.owner = { check() { if (state.retired) throw Error('owner retired'); } };
    vm.runInContext('instance=fixture;namedWaitTransport=transport;dllCallbackOwner=owner', context);
    if (mode === 'tid0') state.tid = 0;
    if (mode === 'tid17') state.tid = 17;
    if (mode === 'missing') delete transport.imports.host.io_fill_sync;
    const pending = wait(ex);
    assert.equal(state.clears, 0, 'fill never clears a suspended frame early');
    if (['eip', 'esp', 'yield', 'halt'].includes(mode)) state[mode]++;
    if (mode === 'thread') state.tid = 2;
    if (mode === 'memory') ex.memory.buffer = new SharedArrayBuffer(4096);
    if (mode === 'instance') vm.runInContext('instance={exports:{}}', context);
    if (mode === 'transport') vm.runInContext('namedWaitTransport={}', context);
    if (mode === 'retired') state.retired = true;
    release();
    if (mode === 'throw' || mode === 'retired') await assert.rejects(pending, /broker failed|owner retired/);
    else assert.equal(await pending, mode === 'success', mode);
    assert.equal(state.clears, mode === 'success' ? 1 : 0, mode + ' cannot clear a successor wait');
    assert.equal(calls, ['tid0', 'tid17', 'missing'].includes(mode) ? 0 : 1);
  }
  console.log('PASS DLL I/O owner retirement, transport refusal/failure, stale frame/memory/instance/thread and unsupported TID guards');
}

(async () => {
  const module = await WebAssembly.compile(fs.readFileSync(process.env.WA_TEST_WASM || path.join(__dirname, '../build/wine-assembly.wasm')));
  for (let tid = 1; tid <= 16; tid++) await exercise(module, tid);
  await exercise(module, 1, true);
  await guards();
  console.log('PASS real Worker DLL ReadFile waits: TIDs 1..16, two reads, held gate, provider faults and exact continuation');
})().catch(error => { console.error(error); process.exitCode = 1; });
