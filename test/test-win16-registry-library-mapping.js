'use strict';

// RAM-only authored NE images through the production CLI reader, browser
// method, Worker command and WAT loader. No original runtime or game executes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const loader = require('../lib/dll-loader');
const seed = require('../lib/vfs-seed');
const { neLifecycleImage } = require('./helpers/ne-lifecycle-image');
const root = path.resolve(__dirname, '..');
const BASELINE_COMMIT = 'aec78a900e4a098c8d1aff74d17742e124d7c2e9';
const source = p => fs.readFileSync(path.join(root, p), 'utf8');
const quiet = { log() {} };

function library(name, dependency, value = 0x1234) {
  const b = neLifecycleImage(dependency ? {
    importEntry: { module: dependency, symbol: 2 }, importInValue: true,
  } : {});
  const at = 0x80 + 0x70;
  b.fill(0, at, 0x80 + 0x90);
  b[at] = name.length; b.write(name, at + 1);
  if (!dependency) b.writeUInt16LE(value, 0x211);
  return b;
}
function executable(name = 'FIRST') {
  const b = neLifecycleImage({ importEntry: { module: name, symbol: 2 }, importInValue: true });
  b.writeUInt16LE(1, 0x80 + 0xc); // EXE, automatic data
  b.writeUInt16LE(16, 0x80 + 0x14); // main is the imported FAR call
  b.writeUInt16LE(0xff00, 0x80 + 0x18); b.writeUInt16LE(2, 0x80 + 0x1a);
  b.set([0xa3, 0x10, 0, 0xeb, 0xfe], 0x21a); // consume actual AX result
  return b;
}
const declaration = (name, bytes) => ({
  url: 'separate/' + name + '.DLL', vfsPath: 'C:\\WINDOWS\\SYSTEM\\' + name + '.DLL', size: bytes.length,
});

function cliCall(cli, h, exe, manifest, disk, libs = []) {
  const call = cli.indexOf('  loadWin16Dlls(instance.exports, memory, exeBytes, path.dirname(EXE_PATH),');
  assert(call >= 0, 'actual CLI loader call');
  const start = cli.lastIndexOf('  const win16Libraries = ', call);
  const end = cli.indexOf('\n  const requiredDlls =', call);
  assert(end > call);
  const ramFs = {
    existsSync: p => disk.has(p),
    readFileSync: p => { if (!disk.has(p)) throw Error('missing ' + p); return disk.get(p); },
  };
  vm.runInNewContext(cli.slice(start < 0 ? call : start, end), {
    instance: h.instance, memory: h.memory, exeBytes: exe, EXE_PATH: 'original/MAIN.EXE',
    path, fs: ramFs, readAssetBytes: ramFs.readFileSync, appAsset: p => p,
    ASSET_ENTRY: { files: manifest }, WIN16_LIBS: libs,
    win16FileCandidates: seed.win16FileCandidates, loadWin16Dlls: loader.loadWin16Dlls,
    require: p => { assert.equal(p, '../lib/dll-loader'); return loader; }, console: quiet,
  });
}
function browserMethod(host) {
  const start = host.indexOf('  async _loadWin16Dlls(');
  const end = host.indexOf('\n  // Answer a 16-bit LoadLibrary', start);
  assert(start >= 0 && end > start);
  return (disk, requested) => vm.runInNewContext('({' + host.slice(start, end) + '})', {
    DllLoader: loader, VfsSeed: seed, console: quiet,
    WineAssembly: { fetchAssetBytes: async p => {
      requested.push(p); if (!disk.has(p)) throw Error('missing ' + p); return disk.get(p);
    } },
  })._loadWin16Dlls;
}
function workerCommand(h) {
  const src = source('lib/guest-worker.js');
  const start = src.indexOf("    if (msg.t === 'loadWin16Dlls') {");
  const end = src.indexOf("    if (msg.t === 'serviceDllYield')", start);
  assert(start > 0 && end > start);
  return async (exeBytes, files, extraNames) => {
    let response;
    vm.runInNewContext('(function(){' + src.slice(start, end) + '})()', {
      msg: { t: 'loadWin16Dlls', seq: 1, exeBytes, files, extraNames },
      self: { DllLoader: loader }, instance: h.instance, memory: h.memory,
      send: r => { response = r; },
    });
    assert.equal(response.t, 'win16DllsLoaded');
    return response;
  };
}
async function instantiate(bytes) {
  const mod = await WebAssembly.compile(bytes);
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const imports = {};
  for (const imp of WebAssembly.Module.imports(mod)) {
    imports[imp.module] ||= {};
    imports[imp.module][imp.name] = imp.kind === 'memory' ? memory : () => {
      // Only loader diagnostics and its void process/thread notifications.
      // Guest API/service imports are forbidden in these authored images.
      if (imp.name.startsWith('log_') || ['beep_process_begin', 'beep_thread_begin'].includes(imp.name)) return 0;
      throw new Error('unexpected authored-fixture host import: ' + imp.name);
    };
  }
  return { instance: await WebAssembly.instantiate(mod, imports), memory, mod, imports };
}
function boot(h, exe) {
  // A new app has a new execution instance; keep the browser host object for
  // the source-map lifetime check, as loadExe does across host initialization.
  h.memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  for (const imp of WebAssembly.Module.imports(h.mod))
    if (imp.kind === 'memory') h.imports[imp.module][imp.name] = h.memory;
  h.instance = new WebAssembly.Instance(h.mod, h.imports);
  const e = h.instance.exports;
  new Uint8Array(h.memory.buffer).set(exe, e.get_staging());
  assert(e.load_pe(exe.length) > 0, 'actual EXE load');
  return e;
}
function result(h, expected) {
  const e = h.instance.exports;
  e.clear_yield();
  for (let i = 0; i < 8; i++) e.run(32);
  const data = e.win16_seg_base_of(e.get_sreg_ds() >>> 3);
  // The selector base export takes a selector index, as the real NE host does.
  const actual = e.guest_read8(data + 0x10) | e.guest_read8(data + 0x11) << 8;
  assert.equal(actual, expected, 'authored EXE called real dependent DLL export');
}
async function run({ baseline = false, wasm, cliSource, hostSource } = {}) {
  const cli = cliSource || (baseline ? execFileSync('git', ['show', BASELINE_COMMIT + ':test/run.js'], { cwd: root, encoding: 'utf8' }) : source('test/run.js'));
  const host = hostSource || (baseline ? execFileSync('git', ['show', BASELINE_COMMIT + ':host.js'], { cwd: root, encoding: 'utf8' }) : source('host.js'));
  const h = await instantiate(wasm || fs.readFileSync(path.join(root, 'build/wine-assembly.wasm')));
  const exe = executable('First'), first = library('FIRST', 'Second'), second = library('SECOND');
  const manifest = [declaration('FIRST', first), declaration('SECOND', second)];
  const disk = new Map(manifest.map((f, i) => [f.url, [first, second][i]]));
  let cases = 0;
  const browser = browserMethod(host);
  const browserState = { instance: h.instance, memory: h.memory, _win16ExtraModules: [], _helpCtx: { vfs: { files: new Map() } } };
  for (const mode of ['cli', 'browser', 'worker']) {
    const invoke = async (files, media, libs = []) => {
      if (mode === 'cli') return cliCall(cli, h, exe, files, media, libs);
      browserState.instance = h.instance; browserState.memory = h.memory;
      browserState.guestWorker = mode === 'worker' ? {
        readExports: async () => ({ is_win16: h.instance.exports.is_win16() }),
        loadWin16Dlls: workerCommand(h),
      } : null;
      return browser(media, []).call(browserState, 'original/MAIN.EXE', exe, files);
    };
    boot(h, exe); await invoke(manifest, disk);
    if (baseline) {
      assert.throws(() => result(h, 0x1234), WebAssembly.RuntimeError,
        mode + ' pre-change static import cannot use separate mapping');
      boot(h, exe);
      await invoke([], new Map([['original/FIRST.DLL', library('FIRST', null, 0x5678)]]));
      result(h, 0x5678);
      console.log('BEFORE ' + mode + ': separate initial import traps; original sibling executes');
      continue;
    }
    result(h, 0x1234); cases++;
    // Civ II mounts its optional movie codec for dynamic VFS loading. It is
    // not a required initial-import fallback and must not reject the EXE.
    boot(h, exe);
    const optionalCodec = { ...declaration('IR41', library('IR41')), optional: true };
    await invoke([...manifest, optionalCodec], disk);
    result(h, 0x1234); cases++;
    // An optional declaration still cannot satisfy a required static import.
    boot(h, exe);
    await invoke(manifest.map(file => ({ ...file, optional: true })), disk);
    assert.throws(() => result(h, 0x1234), WebAssembly.RuntimeError); cases++;
    // Reusing the same browser host must discard the previous app's source map.
    boot(h, exe); await invoke([], new Map());
    assert.throws(() => result(h, 0x1234), WebAssembly.RuntimeError); cases++;
    boot(h, exe);
    await assert.rejects(() => invoke([manifest[0]], new Map()), /missing/); cases++;
    boot(h, exe);
    await assert.rejects(() => invoke([manifest[0], { ...manifest[0], url: 'other/FIRST.DLL' }], disk), /Ambiguous/); cases++;
    boot(h, exe);
    await assert.rejects(() => invoke(manifest, new Map(disk).set(manifest[0].url, library('WRONG'))), /Invalid NE/); cases++;
    // Original sibling wins over a mapped source, even if mapped bytes are bad.
    boot(h, exe);
    const sibling = new Map(disk).set('original/FIRST.DLL', library('FIRST', null, 0x5678));
    await invoke(manifest, sibling); result(h, 0x5678); cases++;
    boot(h, exe);
    await invoke(manifest, new Map(sibling).set(manifest[0].url, library('WRONG')));
    result(h, 0x5678); cases++;
    if (mode === 'cli') {
      boot(h, exe);
      const explicit = new Map(disk).set('manual/FIRST.DLL', library('FIRST', null, 0x4321));
      await invoke(manifest, explicit, ['manual/FIRST.DLL']); result(h, 0x4321); cases++;
      boot(h, exe);
      await invoke(manifest, new Map(explicit).set(manifest[0].url, library('WRONG')), ['manual/FIRST.DLL']);
      result(h, 0x4321); cases++;
      boot(h, exe); await invoke(manifest, new Map(explicit).set('original/FIRST.DLL', library('FIRST', null, 0x5678)), ['manual/FIRST.DLL']);
      result(h, 0x5678); cases++;
    }
  }
  if (baseline) return;
  const dyn = seed.residentWin16Module({ files: new Map([['c:\\windows\\system\\second.dll', { data: second }]]) }, 'SECOND');
  assert(dyn && dyn.format === 'ne', 'unchanged dynamic VFS neighbor');
  assert.equal(loader.win16LibraryMappings([{ ...manifest[0], optional: true }]).size, 0);
  for (const change of [{ httpRange: true }, { loadMode: 'lazy' }])
    assert.throws(() => loader.win16LibraryMappings([{ ...manifest[0], ...change }]), /Invalid NE/);
  assert.equal(loader.win16LibraryMappings([{ ...manifest[0], vfsPath: 'C:\\unrelated\\FIRST.DLL' }]).size, 0);
  assert.throws(() => loader.win16LibraryMappings([manifest[0], { ...manifest[0], size: first.length + 1 }]), /Ambiguous/);
  for (const bad of [Buffer.from('not NE'), executable(), library('WRONG')])
    assert.throws(() => loader.validateWin16Library('FIRST', bad, manifest[0]), /Invalid NE/);
  assert.throws(() => loader.validateWin16Library('FIRST', first, { size: first.length + 1 }), /Invalid NE/);
  // PE paths neither fetch nor validate NE source declarations.
  const requests = [];
  await browser(new Map(), requests).call({ instance: { exports: { is_win16: () => 0 } }, _win16Modules: new Map([['STALE', first]]) }, 'pe/MAIN.EXE', Buffer.from('PE'), [{ ...manifest[0], optional: true }]);
  assert.equal(requests.length, 0);
  const { makeFixture } = require('../tools/kernel32-native-fixture');
  const pe = makeFixture();
  // Ordinary PE32 code writes an independent result, then stays in its loop.
  pe.set([0xb8, 0x78, 0x56, 0x34, 0x12, 0xa3, 0, 0x27, 0x40, 0, 0xeb, 0xfe], 0x1200);
  for (const mode of ['cli', 'browser']) {
    const e = boot(h, pe);
    assert.equal(e.is_win16(), 0);
    const invalid = [{ ...manifest[0], optional: true }];
    if (mode === 'cli') cliCall(cli, h, pe, invalid, new Map());
    else await browser(new Map(), []).call({ instance: h.instance, memory: h.memory }, 'pe/MAIN.EXE', pe, invalid);
    e.clear_yield(); for (let i = 0; i < 4; i++) e.run(16);
    assert.equal(e.guest_read32(0x402700) >>> 0, 0x12345678, 'normal PE32 execution survives NE mapping declarations');
  }
  const shell = source('lib/browser-shell.js');
  assert.match(shell, /win16Modules: app\.win16Modules,\s+files: app\.files,/);
  assert.match(source('host.js'), /_loadWin16Dlls\(url, exeBytes, opts\.files\)/);
  console.log('PASS actual NE registry library mapping: ' + cases + ' CLI/browser/Worker cases; recursive imports, precedence, no-map trap, missing/ambiguous/wrong-name, relaunch, PE and dynamic neighbors');
}
async function faults() {
  const cli = source('test/run.js'), host = source('host.js');
  const at = cli.indexOf('  loadWin16Dlls(instance.exports, memory, exeBytes, path.dirname(EXE_PATH),');
  const end = cli.indexOf('\n  const requiredDlls =', at);
  const body = cli.slice(at, end), a = body.indexOf('      const declared = win16Libraries.get(');
  const b = body.indexOf('      return null;', a), fallback = body.slice(a, b);
  assert(a > 0 && b > a);
  const earlyBody = body.replace(fallback, '').replace('(dir, name) => {',
    '(dir, name) => {\n      const wantedEarly = name.replace(/\\.[^.]*$/, "").toLowerCase();\n' +
    fallback.replaceAll('wanted', 'wantedEarly'));
  const explicitBody = body.replace(fallback, '').replace('      for (const lib of WIN16_LIBS) {',
    fallback + '      for (const lib of WIN16_LIBS) {');
  for (const [name, options, diagnostic] of [
    ['missinginitiallibrary CLI', { cliSource: cli.replace('const declared = win16Libraries.get(wanted.toUpperCase());', 'const declared = null;') }, /unreachable/],
    ['missinginitiallibrary browser', { hostSource: host.replace('if (!files.has(name) && libraries.has(key))', 'if (false && libraries.has(key))') }, /unreachable/],
    ['stale cross-app mapping', { hostSource: host.replace('const files = new Map();', 'const files = this._staleWin16Files || new Map(); this._staleWin16Files = files;') }, /Missing expected exception/],
    ['CLI sibling precedence', { cliSource: cli.slice(0, at) + earlyBody + cli.slice(end) }, /authored EXE called/],
    ['explicit CLI library precedence', { cliSource: cli.slice(0, at) + explicitBody + cli.slice(end) }, /authored EXE called/],
    ['browser sibling precedence', { hostSource: host.replace('if (!files.has(name) && libraries.has(key))', 'if (libraries.has(key))') }, /authored EXE called/],
  ]) {
    let error;
    try { await run(options); } catch (e) { error = e; }
    assert(error, name + ' mutation must fail');
    assert.match(String(error), diagnostic, name + ' intended diagnostic');
    console.log('FAULT REPRODUCED ' + name + ': ' + String(error).split('\n')[0]);
  }
}
module.exports = { run, faults, library, executable };
if (require.main === module) (process.argv.includes('--faults') ? faults() :
  run({ baseline: process.argv.includes('--baseline') })).catch(e => { console.error(e); process.exitCode = 1; });
