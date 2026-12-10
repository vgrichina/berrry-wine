'use strict';
// A cooperative guest thread's LoadLibrary whose bytes only an async lookup
// can produce (a lazy VFS entry: msiexec /i's engine thread loading a DLL its
// parent process wrote) parks the thread with its yield intact; the host's
// post-slice pump (handleCooperativeThreadLoadLibraries) then loads it. The
// scheduler used to throw "Cooperative DLL yield requires unavailable bytes",
// which killed Windows Installer's msiexec /i in the browser.
// Actual host.js methods, production ThreadManager/loader, interpreted PEs.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..');
const boot = require(path.join(root, 'lib/process-boot'));
const { ThreadManager } = require(path.join(root, 'lib/thread-manager'));
const { createHostImports } = require(path.join(root, 'lib/host-imports'));
const { browserClass, image, assembler } = require('./test-browser-dll-gate-admission');
const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const M = 0x403000;

(async () => {
  // Main: CreateThread(0x401200), spin until the thread reports, then idle.
  const a = assembler(), emit = (...b) => a.emit(...b);
  for (const n of [0, 0, 0, 0x401200, 0, 0]) emit(0x68, ...u32(n));
  emit(0xff, 0x15, ...u32(0x402104));
  a.label('wait'); emit(0x83, 0x3d, ...u32(M), 0); a.branch([0x0f, 0x84], 'wait');
  emit(0xeb, 0xfe);
  const exe = image(a.done(), false, ['LoadLibraryA', 'CreateThread', 'FreeLibrary', 'ExitThread'], { 0x2600: 'late.dll' });
  // Thread: [M+4] = LoadLibraryA("late.dll"); [M] = 1; ExitThread(0).
  Buffer.from([0x68, ...u32(0x402600), 0xff, 0x15, ...u32(0x402100), 0xa3, ...u32(M + 4),
    0xc7, 0x05, ...u32(M), 1, 0, 0, 0, 0x6a, 0, 0xff, 0x15, ...u32(0x40210c)]).copy(exe, 0x400);
  const late = image([0xb8, 1, 0, 0, 0, 0xc2, 12, 0], true, []);

  const module = await WebAssembly.compile(fs.readFileSync(process.env.WA_TEST_WASM || path.join(root, 'build/wine-assembly.wasm')));
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  let manager;
  const makeImports = () => {
    const ctx = { getMemory: () => memory.buffer, resourceJson: { menus: {}, dialogs: {}, strings: {}, bitmaps: {} }, onExit() {} };
    const imports = createHostImports(ctx); imports.host.memory = memory;
    imports.host.has_dll_file = () => 1;
    imports.host.create_thread = (...args) => manager.createThread(...args);
    imports.host.exit_thread = code => manager.exitThread(code);
    imports.__setInstance = instance => { ctx.exports = instance.exports; };
    return imports;
  };
  const imports = makeImports(), instance = await WebAssembly.instantiate(module, imports);
  imports.__setInstance(instance);
  const e = instance.exports;
  new Uint8Array(memory.buffer, e.get_staging(), exe.length).set(exe); boot.checkLoadPeEntry(e.load_pe(exe.length));
  manager = new ThreadManager(module, memory, instance, makeImports);
  manager._log = () => {};
  let syncMisses = 0, asyncLoads = 0;
  // The sync lookup can only promise these bytes, as for a lazy VFS entry.
  const findSync = name => {
    if (name.toLowerCase() === 'late.dll') { syncMisses++; return Promise.resolve(null); }
    return null;
  };
  manager._serviceDllYield = exports => boot.serviceLoadLibraryYieldSync({ exports, memoryBuffer: memory.buffer, findDllSync: findSync });
  const Host = browserClass(), host = Object.create(Host.prototype);
  Object.assign(host, { instance, memory, threadManager: manager, running: true, stepsPerSlice: 1000, moduleMap: [],
    _findDllBytes: async name => {
      if (name.toLowerCase() !== 'late.dll') return null;
      asyncLoads++; await new Promise(r => setTimeout(r, 5)); return late;
    },
    _findDllBytesSync: findSync,
    _advanceGuestTickMs() {},
  });
  const read = i => e.guest_read32(M + i * 4) >>> 0;
  let turns = 0;
  for (; turns < 200 && !read(0); turns++) {
    e.run(1000);
    manager.spawnPending();
    // Several quanta in one slice, as the browser's runBudgeted does: the
    // thread's next quantum meets its own LoadLibrary yield before any pump.
    manager.runSlice(100000, { quantumSteps: 1000 });   // threw before the fix
    await host.handleCooperativeThreadLoadLibraries();
  }
  assert.equal(read(0), 1, 'thread finished its LoadLibrary');
  assert.notEqual(read(1), 0, 'LoadLibraryA returned a module handle');
  assert(syncMisses > 0, 'the slice met bytes it could not read synchronously');
  assert.equal(asyncLoads, 1, 'the host pump loaded them once, asynchronously');
  console.log('PASS cooperative thread LoadLibrary with async-only bytes ' + JSON.stringify({ turns, syncMisses, asyncLoads, hmodule: '0x' + read(1).toString(16) }));
})().catch(error => { console.error(error); process.exit(1); });
