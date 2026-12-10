#!/usr/bin/env node
// The two DLL yield pumps in lib/process-boot.js, on a fake guest.
//
// Both hosts used to carry their own transcription of these, and the failure
// paths are the halves that differed: a LoadLibrary that finds nothing has to
// return 0 *and* resume the parked caller, while a COM DLL that is missing has
// to report REGDB_E_CLASSNOTREG and drop CoCreateInstance's five stdcall args.
// Get either wrong and the guest keeps running with a corrupted stack, which is
// the kind of bug that surfaces thousands of instructions later.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { mountLoadedDllFiles, stageAndLoadPe, stageAndLoadPeOwned, readGuestCString,
  handleLoadLibraryYield, serviceLoadLibraryYieldSync, handleComDllYield } = require('../lib/process-boot');
const { hasPageScript, indexSource } = require('./browser-runtime-scripts');
const { GuestThreadHost } = require('../lib/guest-thread-host');

async function workerLoad(exports, buffer, bytes) {
  const calls = [];
  const entry = await GuestThreadHost.prototype.loadPe.call({
    memory: { buffer },
    async readExports(names) {
      const result = {};
      for (const name of names) result[name] = await this.callExport(name);
      return result;
    },
    async callExport(name, ...args) {
      calls.push(name);
      if (name === 'init_dx_com_thunks') return;
      assert.strictEqual(typeof exports[name], 'function', `owning export ${name}`);
      return exports[name](...args);
    },
  }, bytes);
  assert(calls.indexOf('get_guest_base') < calls.indexOf('load_pe'),
    'placement must come from the Worker before it loads the staged image');
  return entry;
}

function syntheticLargePe() {
  const bytes = Buffer.alloc(0x300);
  bytes.writeUInt16LE(0x5a4d, 0);
  bytes.writeUInt32LE(0x80, 0x3c);
  bytes.writeUInt32LE(0x00004550, 0x80);
  bytes.writeUInt16LE(1, 0x86);
  bytes.writeUInt16LE(0xe0, 0x94);
  bytes.writeUInt32LE(0x1000, 0x80 + 40);
  bytes.writeUInt32LE(0x400000, 0x80 + 52);
  // SizeOfImage: prehydration maps nothing past it (issue #43).
  bytes.writeUInt32LE(0x2000, 0x80 + 80);
  const section = 0x80 + 24 + 0xe0;
  bytes.write('.rsrc\0\0\0', section, 'ascii');
  bytes.writeUInt32LE(0x100, section + 8);
  bytes.writeUInt32LE(0x1000, section + 12);
  bytes.writeUInt32LE(0x100, section + 16);
  bytes.writeUInt32LE(0x200, section + 20);
  // Packer-style combined CODE/IDATA/UDATA flags. UDATA does not make the
  // section BSS when PointerToRawData and SizeOfRawData describe real bytes.
  bytes.writeUInt32LE(0xe00000e0, section + 36);
  for (let i = 0x200; i < bytes.length; i++) bytes[i] = i & 0xff;
  return bytes;
}

function syntheticOverlayPe() {
  const bytes = Buffer.alloc(0x4200);
  bytes.writeUInt16LE(0x5a4d, 0);
  bytes.writeUInt32LE(0x80, 0x3c);
  bytes.writeUInt32LE(0x00004550, 0x80);
  bytes.writeUInt16LE(2, 0x86);
  bytes.writeUInt16LE(0xe0, 0x94);
  bytes.writeUInt32LE(0x1000, 0x80 + 40);
  bytes.writeUInt32LE(0x400000, 0x80 + 52);
  bytes.writeUInt32LE(0x1000, 0x80 + 56); // SectionAlignment
  bytes.writeUInt32LE(0x6000, 0x80 + 80); // Original SizeOfImage
  const section = 0x80 + 24 + 0xe0;
  bytes.write('.text\0\0\0', section, 'ascii');
  bytes.writeUInt32LE(0x200, section + 8);
  bytes.writeUInt32LE(0x1000, section + 12);
  bytes.writeUInt32LE(0x200, section + 16);
  bytes.writeUInt32LE(0x200, section + 20);
  bytes.writeUInt32LE(0x60000020, section + 36);
  const overlay = section + 40;
  bytes.write('_zip_\0\0\0', overlay, 'ascii');
  bytes.writeUInt32LE(0x3e00, overlay + 8);
  bytes.writeUInt32LE(0x2000, overlay + 12);
  bytes.writeUInt32LE(0x3e00, overlay + 16);
  bytes.writeUInt32LE(0x400, overlay + 20);
  bytes.writeUInt32LE(0x42000040, overlay + 36);
  bytes.fill(0x5a, 0x200, 0x400);
  bytes.fill(0xa5, 0x400);
  return bytes;
}

function fakeGuest(name, { nameGetter }) {
  const memory = new ArrayBuffer(0x20000);
  const mem = new Uint8Array(memory);
  const at = 0x1000;
  for (let i = 0; i < name.length; i++) mem[at + i] = name.charCodeAt(i);
  const state = { eax: 0xdeadbeef, esp: 0x2000, eip: 0x401000, yield: 5, cleared: 0 };
  const exports = {
    get_dll_count: () => 0,
    get_dll_table: () => 0,
    get_image_base: () => 0x400000,
    get_eip: () => state.eip,
    set_eip: (v) => { state.eip = v; },
    get_esp: () => state.esp,
    set_esp: (v) => { state.esp = v; },
    set_eax: (v) => { state.eax = v >>> 0; },
    get_yield_reason: () => state.yield,
    clear_yield: () => { state.yield = 0; state.cleared++; },
    // Guest addresses are linear offsets into this small memory.
    guest_read32: (ga) => new DataView(memory).getUint32(ga, true),
    guest_write32: (ga, v) => new DataView(memory).setUint32(ga, v >>> 0, true),
  };
  exports[nameGetter] = () => at;
  return { memory, exports, state, mem, at };
}

(async () => {
  const hostSource = fs.readFileSync(path.join(__dirname, '..', 'host.js'), 'utf8');
  assert(hasPageScript('lib/process-boot.js'),
    'the centrally versioned browser graph must include the shared loader');
  assert(indexSource.includes("window.WINE_SOURCE_VERSION = String(window.WINE_BUILD || 'dev')") &&
    hostSource.includes("static SOURCE_VERSION = String(globalThis.WINE_SOURCE_VERSION || 'dev')"),
    'the page and browser host must consume the same build-info source version');

  // Exercise the actual browser lookup method: an unavailable built-in system
  // dependency must finish synchronously inside a nested dialog callback.
  const vm = require('vm');
  const lookupStart = hostSource.indexOf('  _findDllBytesSync(fileName, fullName) {');
  const lookupEnd = hostSource.indexOf('\n  async _findDllBytes(', lookupStart);
  assert(lookupStart >= 0 && lookupEnd > lookupStart);
  const BrowserLookup = vm.runInNewContext(
    'class BrowserLookup {' + hostSource.slice(lookupStart, lookupEnd) + '}; BrowserLookup',
    { DllLoader: require('../lib/dll-loader'), Promise });
  const lookup = new BrowserLookup();
  const entries = new Map();
  lookup._helpCtx = { vfs: { files: entries, _resolvePath: name => name.toLowerCase() },
    availableDllFiles: new Set(['comctl32.dll']) };
  const find = name => lookup._findDllBytesSync(name, 'C:\\Plugins\\' + name);
  assert.strictEqual(find('shell32.dll'), null, 'catalogued system miss is synchronous');
  assert(find('comctl32.dll') instanceof Promise, 'available system DLL still needs async fetch');
  assert(find('vendor.dll') instanceof Promise, 'unknown vendor DLL is not silently skipped');
  const resident = new Uint8Array([77, 90]);
  entries.set('c:\\plugins\\shell32.dll', { data: resident });
  assert.strictEqual(find('shell32.dll'), resident, 'resident app-local system DLL wins');
  entries.set('c:\\plugins\\shell32.dll', { _provider: async () => resident });
  assert(find('shell32.dll') instanceof Promise, 'lazy app-local system DLL must be materialized');
  entries.clear();
  lookup._loadedDllBytesByName = { 'shell32.dll': resident };
  assert.strictEqual(find('shell32.dll'), resident, 'previously fetched bytes win');
  lookup._loadedDllBytesByName = null;
  lookup._helpCtx.availableDllFiles = null;
  assert(find('shell32.dll') instanceof Promise, 'without a catalog availability is unknown');
  lookup._helpCtx.availableDllFiles = { 'shell32.dll': true };
  assert(find('shell32.dll') instanceof Promise, 'object catalog preserves available DLLs');
  lookup._helpCtx.availableDllFiles = { 'c:\\plugins\\shell32.dll': true };
  assert(find('shell32.dll') instanceof Promise, 'exact catalog path preserves available DLLs');
  console.log('PASS  browser sync DLL lookup distinguishes known system misses from lazy inputs');

  // Child launch copies only the selected image into Wasm memory before
  // calling the owning loader. These bytes test staging, not PE validity;
  // neither a module nor a guest is instantiated.
  const tinyImage = Buffer.from([0xaa, 0x4d, 0x5a, 0, 9, 0xff, 0xbb]).subarray(1, 6);
  for (const owned of [false, true]) {
    const memory = new WebAssembly.Memory({ initial: 1 });
    new Uint8Array(memory.buffer).fill(0xa5);
    const expected = Buffer.alloc(memory.buffer.byteLength, 0xa5);
    tinyImage.copy(expected, 128);
    let loads = 0;
    const load = size => {
      loads++;
      assert.strictEqual(size, tinyImage.length);
      assert.deepStrictEqual(Buffer.from(memory.buffer), expected,
        'exact image bytes are visible before load_pe, with all surrounding memory untouched');
      return 1234;
    };
    const placement = { get_staging: 128, get_staging_size: 32, get_guest_base: 0 };
    const result = owned
      ? await stageAndLoadPeOwned({
        async read(names) { assert.deepStrictEqual(names, Object.keys(placement)); return placement; },
        async call(name, size) { assert.strictEqual(name, 'load_pe'); return load(size); },
      }, memory.buffer, tinyImage, () => {})
      : stageAndLoadPe({ get_staging: () => 128, get_staging_size: () => 32, load_pe: load },
        memory.buffer, tinyImage, () => {});
    assert.deepStrictEqual(result, { entry: 1234, staged: 5 });
    assert.strictEqual(loads, 1);
    assert.deepStrictEqual(Buffer.from(memory.buffer), expected);
  }
  console.log('PASS  tiny child image stages exact bytes into Wasm memory for local and owned loaders');

  const peBytes = syntheticLargePe();
  const peMemory = new ArrayBuffer(0x5000);
  const peMem = new Uint8Array(peMemory);
  const peExports = {
    get_staging: () => 0x100,
    get_staging_size: () => 0x240,
    get_guest_base: () => 0x2000,
    load_pe: size => {
      assert.strictEqual(size, 0x240);
      assert.deepStrictEqual([...peMem.subarray(0x3040, 0x3080)], [...peBytes.subarray(0x240, 0x280)],
        'mixed UDATA section bytes beyond staging must exist before WAT processes imports/resources');
      return 0x401000;
    },
  };
  const stagedPe = stageAndLoadPe(peExports, peMemory, peBytes, () => {});
  assert.strictEqual(stagedPe.entry, 0x401000);
  assert.deepStrictEqual([...peMem.subarray(0x100, 0x140)], [...peBytes.subarray(0, 0x40)],
    'the bounded staging prefix is still copied normally');
  console.log('PASS  oversized PE section tails are prehydrated before WAT loading');
  peMem.fill(0);
  assert.strictEqual(await workerLoad(peExports, peMemory, peBytes), 0x401000);
  console.log('PASS  Worker boot prehydrates oversized PE section tails');

  const overlayBytes = syntheticOverlayPe();
  const overlayMemory = new ArrayBuffer(0x7000);
  const overlayMem = new Uint8Array(overlayMemory);
  const overlayLog = [];
  const overlayExports = {
    get_staging: () => 0x3000,
    get_staging_size: () => 0x240,
    get_guest_base: () => 0x100,
    load_pe: size => {
      assert.strictEqual(size, 0x240);
      assert.strictEqual(overlayMem[0x3000], 0x4d,
        'the discardable overlay must not overwrite the staged MZ header');
      const stagedView = new DataView(overlayMemory, 0x3000, 0x240);
      const sectionTable = 0x80 + 24 + 0xe0;
      assert.strictEqual(stagedView.getUint32(sectionTable + 40 + 8, true), 0,
        'the WAT loader must not map the SFX overlay VirtualSize');
      assert.strictEqual(stagedView.getUint32(sectionTable + 40 + 16, true), 0,
        'the WAT loader must not copy the SFX overlay raw bytes');
      assert.strictEqual(stagedView.getUint32(0x80 + 80, true), 0x2000,
        'launcher SizeOfImage ends after the retained text section');
      assert.strictEqual(overlayMem[0x1140], 0x5a,
        'ordinary launcher section tails must still be prehydrated');
      return 0x401000;
    },
  };
  const stagedOverlay = stageAndLoadPe(overlayExports,
    overlayMemory, overlayBytes, message => overlayLog.push(message));
  assert.strictEqual(stagedOverlay.entry, 0x401000);
  assert.strictEqual(overlayMem[0x2100], 0,
    'the final discardable overlay remains available only through the VFS');
  assert(overlayLog.some(message => message.includes('discardable SFX overlay bytes in the VFS')),
    'the overlay-only launch path should identify itself');
  console.log('PASS  oversized discardable PE self-extractor overlay stays in the VFS');
  overlayMem.fill(0);
  assert.strictEqual(await workerLoad(overlayExports, overlayMemory, overlayBytes), 0x401000);
  assert.strictEqual(overlayMem[0x2100], 0);
  console.log('PASS  Worker boot preserves the discardable SFX overlay policy');

  const neBytes = Buffer.alloc(0x300, 0xa5);
  neBytes.writeUInt16LE(0x5a4d, 0);
  neBytes.writeUInt32LE(0x80, 0x3c);
  neBytes.writeUInt16LE(0x454e, 0x80);
  const neMemory = new ArrayBuffer(0x1000);
  const neMem = new Uint8Array(neMemory);
  const neLog = [];
  const neExports = {
    get_staging: () => 0x100,
    get_staging_size: () => 0x240,
    get_guest_base: () => 0x2000,
    load_pe: size => {
      assert.strictEqual(size, 0x240);
      assert.deepStrictEqual([...neMem.subarray(0x100, 0x340)], [...neBytes.subarray(0, 0x240)]);
      assert.strictEqual(neMem[0x340], 0, 'the appended self-extractor archive must not overflow staging');
      return 0x87000123;
    },
  };
  const stagedNe = stageAndLoadPe(neExports, neMemory, neBytes, message => neLog.push(message));
  assert.strictEqual(stagedNe.entry, 0x87000123);
  assert(neLog.some(message => message.includes('appended self-extractor data stays in the VFS')),
    'an oversized NE should take the Win16 overlay path instead of the PE parser');
  console.log('PASS  oversized NE self-extractor stages safely without PE parsing');
  neMem.fill(0);
  assert.strictEqual(await workerLoad(neExports, neMemory, neBytes), 0x87000123);
  console.log('PASS  Worker boot preserves bounded NE staging');

  const dllVfs = { files: new Map() };
  const stockShell = Uint8Array.of(0x4d, 0x5a, 0x90, 0);
  assert.strictEqual(mountLoadedDllFiles(dllVfs, [
    { name: 'SHELL32.DLL', bytes: stockShell },
  ]), 1);
  assert.strictEqual(dllVfs.files.get('c:\\shell32.dll').data, stockShell);
  assert.strictEqual(dllVfs.files.get('c:\\windows\\system\\shell32.dll').data, stockShell,
    'the file reopened by stock shell code must be the exact loaded PE bytes');
  console.log('PASS  loaded DLL bytes remain visible in the Win98 system directory');

  const g = fakeGuest('C:\\Plugins\\in_mp3.dll', { nameGetter: 'get_loadlib_name' });
  assert.strictEqual(readGuestCString(g.memory, g.at), 'C:\\Plugins\\in_mp3.dll');

  let asked = null;
  const missing = await handleLoadLibraryYield({
    exports: g.exports,
    memoryBuffer: g.memory,
    findDll: (fileName, fullName) => { asked = [fileName, fullName]; return null; },
  });
  assert.strictEqual(missing, null, 'a DLL that is not there loads nothing');
  assert.deepStrictEqual(asked, ['in_mp3.dll', 'C:\\Plugins\\in_mp3.dll'],
    'the lookup gets both the bare filename and the path the guest asked for');
  assert.strictEqual(g.state.eax, 0, 'LoadLibraryA returns NULL');
  assert.strictEqual(g.state.esp, 0x2000, 'the WAT handler already adjusted ESP; the pump must not touch it');
  assert.ok(g.state.cleared > 0 && g.state.yield === 0, 'the yield is cleared or the run loop spins');
  console.log('PASS  LoadLibrary yield: a missing DLL returns NULL and clears the yield');

  const empty = fakeGuest('', { nameGetter: 'get_loadlib_name' });
  empty.exports.get_loadlib_name = () => 0;
  await handleLoadLibraryYield({ exports: empty.exports, memoryBuffer: empty.memory, findDll: () => { throw new Error('should not be asked'); } });
  assert.strictEqual(empty.state.eax, 0, 'a nameless LoadLibrary still answers');
  assert.strictEqual(empty.state.yield, 0);
  console.log('PASS  LoadLibrary yield: a nameless request answers instead of hanging');

  // A LoadLibraryA inside a DllMain is serviced synchronously by callDllMain
  // (UBER.DLL loading Myth's modules\TCPIP.DLL). Resident bytes / a definite
  // miss answer in place; a lookup needing I/O leaves the yield untouched.
  const s = fakeGuest('c:\\modules\\tcpip.dll', { nameGetter: 'get_loadlib_name' });
  s.exports.get_yield_reason = () => s.state.yield;
  assert.strictEqual(serviceLoadLibraryYieldSync({ exports: s.exports, memoryBuffer: s.memory,
    findDllSync: () => Promise.resolve(new Uint8Array(4)) }), false, 'async lookup defers');
  assert.strictEqual(s.state.yield, 5, 'a deferred yield stays pending for the async path');
  assert.strictEqual(s.state.eax, 0xdeadbeef, 'a deferred yield does not touch EAX');
  let syncAsked = null;
  assert.strictEqual(serviceLoadLibraryYieldSync({ exports: s.exports, memoryBuffer: s.memory,
    findDllSync: (fileName, fullName) => { syncAsked = [fileName, fullName]; return null; } }), true);
  assert.deepStrictEqual(syncAsked, ['tcpip.dll', 'c:\\modules\\tcpip.dll']);
  assert.strictEqual(s.state.eax, 0, 'a definite miss answers NULL in place');
  assert.strictEqual(s.state.yield, 0, 'and clears the yield so DllMain can continue');
  assert.strictEqual(serviceLoadLibraryYieldSync({ exports: s.exports, memoryBuffer: s.memory,
    findDllSync: () => { throw new Error('no yield pending'); } }), false, 'no pending yield, nothing to do');
  console.log('PASS  LoadLibrary yield inside DllMain: serviced synchronously or left for the async path');

  // A LoadLibrary maps the target's static imports first, as Windows does.
  // Blood 2's Client.exe LoadLibrary's ima.dll, which imports IMUSIC25.DLL
  // (and it AM18.DLL) and MSYNTH25.DLL; mapping ima.dll alone left those
  // imports on WAT stubs and the game trapped on _AllocAAEngine2@8. Only
  // registry-loadable names are followed, and a module already mapped is not
  // mapped again. The loader's guest-facing steps are recorded, not run.
  const loader = require('../lib/dll-loader');
  const saved = {};
  const calls = [];
  const bases = { 'am18.dll': 0x30000000, 'imusic25.dll': 0x31000000,
    'msynth25.dll': 0x32000000, 'ima.dll': 0x33000000 };
  for (const name of ['loadDll', 'patchDllImports', 'callDllMain', 'callDllMainAsync', 'beginDllLoad', 'endDllLoad', 'loadedModuleNames',
    'resumeAfterLoadLibraryYield']) saved[name] = loader[name];
  const imageOf = new Map();
  loader.loadDll = (_e, _m, bytes, modulePath) => {
    const name = imageOf.get(bytes);
    calls.push(['map', name, modulePath]);
    return { loadAddr: bases[name], dllMain: bases[name] + 0x10 };
  };
  loader.patchDllImports = (_e, _m, dlls) => { for (const dll of dlls) calls.push(['patch', dll.name]); };
  loader.callDllMain = (_e, base) => calls.push(['init', base]);
  loader.callDllMainAsync = async (_e, base) => calls.push(['init', base]);
  loader.loadedModuleNames = () => new Set(['msynth25.dll']);
  loader.beginDllLoad = () => ({ names: new Set(['msynth25.dll']), pins: [] });
  loader.endDllLoad = () => {};
  loader.resumeAfterLoadLibraryYield = () => {};
  const withImports = (name, imports) => {
    // One section at RVA 0x1000 holding the import descriptors and the names.
    const bytes = Buffer.alloc(0x400);
    bytes.writeUInt16LE(0x5a4d, 0);
    bytes.writeUInt32LE(0x80, 0x3c);
    bytes.writeUInt32LE(0x00004550, 0x80);
    bytes.writeUInt16LE(1, 0x86);
    bytes.writeUInt16LE(0xe0, 0x94);
    bytes.writeUInt32LE(0x1000, 0x80 + 128);
    const section = 0x80 + 24 + 0xe0;
    bytes.writeUInt32LE(0x1000, section + 12);
    bytes.writeUInt32LE(0x200, section + 16);
    bytes.writeUInt32LE(0x200, section + 20);
    let text = 0x1000 + 20 * (imports.length + 1);
    imports.forEach((dll, i) => {
      bytes.writeUInt32LE(text, 0x200 + i * 20 + 12);
      bytes.write(dll + '\0', 0x200 + (text - 0x1000), 'ascii');
      text += dll.length + 1;
    });
    const image = new Uint8Array(bytes);
    imageOf.set(image, name);
    return image;
  };
  const files = {
    'ima.dll': withImports('ima.dll', ['IMUSIC25.DLL', 'MSYNTH25.DLL', 'KERNEL32.dll']),
    'imusic25.dll': withImports('imusic25.dll', ['AM18.dll', 'KERNEL32.dll']),
    'am18.dll': withImports('am18.dll', ['KERNEL32.dll']),
  };
  try {
    const d = fakeGuest('C:\\GAME\\ima.dll', { nameGetter: 'get_loadlib_name' });
    const looked = [];
    await handleLoadLibraryYield({ exports: d.exports, memoryBuffer: d.memory,
      findDll: (fileName, fullName) => { looked.push(fullName); return files[fileName] || null; } });
    assert.deepStrictEqual(looked, ['C:\\GAME\\ima.dll', 'C:\\GAME\\imusic25.dll', 'C:\\GAME\\am18.dll'],
      'dependencies are looked up beside the importing module; kernel32 and the mapped msynth25 are not');
    assert.deepStrictEqual(calls, [
      ['map', 'am18.dll', 'C:\\GAME\\am18.dll'],
      ['map', 'imusic25.dll', 'C:\\GAME\\imusic25.dll'],
      ['map', 'ima.dll', 'C:\\GAME\\ima.dll'],
      ['patch', 'am18.dll'], ['patch', 'imusic25.dll'], ['patch', 'ima.dll'],
      ['init', 0x30000000], ['init', 0x31000000], ['init', 0x33000000],
    ], 'the dependency closure is mapped before patching, and dependencies initialize first');
    assert.strictEqual(d.state.eax, 0x33000000, 'LoadLibraryA returns the module it was asked for');
    assert.strictEqual(d.state.yield, 0);

    calls.length = 0;
    const s2 = fakeGuest('C:\\GAME\\ima.dll', { nameGetter: 'get_loadlib_name' });
    s2.exports.get_yield_reason = () => s2.state.yield;
    assert.strictEqual(serviceLoadLibraryYieldSync({ exports: s2.exports, memoryBuffer: s2.memory,
      findDllSync: fileName => (fileName === 'ima.dll' ? files[fileName] : Promise.resolve(files[fileName])) }),
    false, 'a dependency that needs I/O defers the whole load to the async path');
    assert.strictEqual(s2.state.yield, 5);
    assert.deepStrictEqual(calls, [], 'and nothing was mapped');
    assert.strictEqual(serviceLoadLibraryYieldSync({ exports: s2.exports, memoryBuffer: s2.memory,
      findDllSync: fileName => files[fileName] || null }), true);
    assert.strictEqual(calls.filter(c => c[0] === 'map').length, 3,
      'the synchronous pump maps the same dependency closure');

    // A dependency that is not beside the importing module is found by the
    // standard search (bare name: the application directory, system, cwd).
    // Anachronox: ANOXDATA\PLUGINS\anoxsnd.dll imports the game directory's
    // mss32.dll; beside-only lookup left Miles on the stubs.
    bases['anoxsnd.dll'] = 0x34000000; bases['mss32.dll'] = 0x35000000;
    const plugin = { 'anoxsnd.dll': withImports('anoxsnd.dll', ['mss32.dll', 'KERNEL32.dll']) };
    const gameDir = { 'mss32.dll': withImports('mss32.dll', ['KERNEL32.dll']) };
    const pluginPath = 'C:\\ANOXDEMO\\ANOXDATA\\PLUGINS\\anoxsnd.dll';
    // Answers only for a module's actual location (beside it) or a bare name.
    const lookup = (fileName, fullName) => fullName === pluginPath ? plugin[fileName]
      : fullName === fileName ? gameDir[fileName] || null : null;
    for (const sync of [false, true]) {
      calls.length = 0;
      const a = fakeGuest(pluginPath, { nameGetter: 'get_loadlib_name' });
      a.exports.get_yield_reason = () => a.state.yield;
      const asked = [];
      const find = (fileName, fullName) => { asked.push(fullName); return lookup(fileName, fullName); };
      if (sync) assert.strictEqual(serviceLoadLibraryYieldSync({ exports: a.exports, memoryBuffer: a.memory, findDllSync: find }), true);
      else await handleLoadLibraryYield({ exports: a.exports, memoryBuffer: a.memory, findDll: find });
      assert.deepStrictEqual(asked, [pluginPath, 'C:\\ANOXDEMO\\ANOXDATA\\PLUGINS\\mss32.dll', 'mss32.dll'],
        'beside the importer first, then the standard search by bare name');
      assert.deepStrictEqual(calls.filter(c => c[0] === 'map').map(c => c[1]), ['mss32.dll', 'anoxsnd.dll'],
        `the real Miles PE is mapped before its importer (${sync ? 'sync' : 'async'} pump)`);
      assert.strictEqual(a.state.eax, 0x34000000);
    }
  } finally {
    Object.assign(loader, saved);
  }
  console.log('PASS  LoadLibrary yield maps the static imports of the requested DLL first');

  const c = fakeGuest('shdocvw.dll', { nameGetter: 'get_com_dll_name' });
  // The parked CoCreateInstance frame: return address, then rclsid,
  // pUnkOuter, dwClsContext, riid, ppv -- and *ppv holding stale garbage.
  const comFrame = new DataView(c.memory);
  comFrame.setUint32(0x2000, 0x00401234, true);
  comFrame.setUint32(0x2000 + 20, 0x3000, true);
  comFrame.setUint32(0x3000, 0xdeadbeef, true);
  const comMissing = await handleComDllYield({
    exports: c.exports,
    memoryBuffer: c.memory,
    findDll: () => null,
  });
  assert.strictEqual(comMissing, null);
  assert.strictEqual(c.state.eax, 0x80040154, 'CoCreateInstance reports REGDB_E_CLASSNOTREG');
  assert.strictEqual(c.state.esp, 0x2000 + 24, 'the failure path drops the return address and five stdcall args');
  assert.strictEqual(c.state.eip, 0x00401234,
    'and resumes the caller: left on the thunk, it re-ran CoCreateInstance on the caller stack');
  assert.strictEqual(comFrame.getUint32(0x3000, true), 0, 'CoCreateInstance clears *ppv on failure');
  assert.strictEqual(c.state.yield, 0);
  console.log('PASS  COM DLL yield: a missing in-proc server fails the call and unwinds its args');

  const throwing = fakeGuest('shdocvw.dll', { nameGetter: 'get_com_dll_name' });
  await handleComDllYield({
    exports: throwing.exports,
    memoryBuffer: throwing.memory,
    findDll: () => { throw new Error('network is down'); },
  });
  assert.strictEqual(throwing.state.eax, 0x80040154, 'a lookup that throws is a lookup that found nothing');
  assert.strictEqual(throwing.state.esp, 0x2000 + 24);
  console.log('PASS  COM DLL yield: a lookup that throws still leaves the guest runnable');
})();
