'use strict';

// Original preparation contract retained independently of registry acceptance.
// Initial NE files[] mapping is covered by the actual two-host loader test.
// No media, retained-run, network, guest execution or output-file dependency.
const assert = require('assert');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const vm = require('vm');
const zip = require('../lib/zip-mount');
const { normalizeLazyFiles } = require('../lib/app-files');
const { win16FileCandidates, residentWin16Module } = require('../lib/vfs-seed');
const { APPS, DESKTOP_APPS } = require('../lib/apps');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const ID = 'dare_dream_part1_original_setup';
const ROOT = 'binaries/candidates/dare-dream-part1-original/';
const GUEST = 'C:\\DARE';
const RUNTIME = {
  url: 'binaries/dlls/vbrun100/VBRUN100.DLL',
  vfsPath: 'C:\\WINDOWS\\SYSTEM\\VBRUN100.DLL',
  size: 271264,
  sha256: '3a21ff56823e69714d1e8af5ea21b50543f8b5709f7c8b4a2ab3cad3f4f7ae36',
};
const ZIP_SIZE = 542408;
const ZIP_SHA256 = '752136ed7aecb4efc7528418c032f03d098fe6b58e0c7b348cee039e4188fd43';
const RUNTIME_PACKAGE_SIZE = 172991;
const RUNTIME_PACKAGE_SHA256 = 'ab8066a35f273edea1e09abb163a02848e7c78a476116babba6b91e10568d985';
// Exact original archive order: name, length, CRC32, SHA256. Runtime excluded.
const INVENTORY = [
  [
    "MUSDAT03.MID",
    14569,
    1949271508,
    "2de8e9fcc64ca6a4c7ad6630c99a853835f0ca11b77c65d182203e6ac9c84420"
  ],
  [
    "MUSDAT01.MID",
    13259,
    1917666928,
    "1a071a977689598fb73e0f67fb3e5f03df6122f52b703ded956c6a503e9bdcb8"
  ],
  [
    "MUSDAT02.MID",
    8539,
    400261410,
    "7f630d456cb68f955d5c84e2957bf0b34c7312d5d291730abc8286418f5aa799"
  ],
  [
    "MUSDAT06.MID",
    19542,
    2559903944,
    "22ac7ca05af3cca7a157a931dc773574c82c209fa6a7e055cdadec7faf185bd8"
  ],
  [
    "MUSDAT07.MID",
    9610,
    138744317,
    "b7dca83ad5b224c143c66f2661fdf7191730537b0d0568fa4a23010838b375a7"
  ],
  [
    "MUSDAT04.MID",
    6283,
    1162857655,
    "8f791ba1121bd78af7afbef1d413971e3afdafe17c19746105107ec3cc59b21b"
  ],
  [
    "MUSDAT05.MID",
    6217,
    1107921607,
    "3fd3dd2c2bdffe29c24202dd47268d792b7fd2b6fb980d1a37f7d3e5c0bcf5e0"
  ],
  [
    "CFIL10.DAT",
    326,
    4090991921,
    "4e565bf3eee063fab96c910c65661434c37b75792161dff1e675b9b5e01f4411"
  ],
  [
    "CFIL11.DAT",
    326,
    82874890,
    "a77cc4f1d88b1f0eaa83bcf33781741410ab9b4ecd8a3e61415ecb5ac3a3dd0d"
  ],
  [
    "CFIL9.DAT",
    326,
    1597367909,
    "39c369bdd966f6edb07ec4e41b6567dabfe1daa8acee1ed695a4a91df449b3ae"
  ],
  [
    "CFIL5.DAT",
    326,
    679898245,
    "f769450956a989981bc6f61e47656954466442fa77a2ae5e0218e70896b09dec"
  ],
  [
    "CFIL6.DAT",
    326,
    1357031912,
    "e6d6995b927ae712374f777e3c5e5e679e66daa41b7e87009ebe93f24113ccba"
  ],
  [
    "CFIL4.DAT",
    326,
    3291147943,
    "2efec5975706da3a541895077629e518f4ce3c063a2d468ba8aa628689a3e1b7"
  ],
  [
    "CFIL7.DAT",
    326,
    4193863821,
    "86c9a1df7fae2a2b29be0df937e51c362acdd4c5e31b64b5251bef9e922b3769"
  ],
  [
    "CFIL3.DAT",
    326,
    451252741,
    "0b2130437ad81240e0ecf82bff9daa454d4410cb31a34537623db612c3eb518c"
  ],
  [
    "CFIL1.DAT",
    326,
    1296590387,
    "159f9213b8cf5708bb40c98e3017be76f54f02150ae3bbff2572df02085e3756"
  ],
  [
    "CFIL8.DAT",
    326,
    2369024332,
    "b1e2d49d2fa7ae717c5d9464bafa1d54cb514b95dc7053a4d3ddb5083c435355"
  ],
  [
    "CFIL2.DAT",
    326,
    2538096400,
    "4062e293724dded2feffc0fd97fe75dc1b4300a4126fba339a38f7dae615c33d"
  ],
  [
    "CCFCURS.DLL",
    64992,
    2771852209,
    "dfcf90df31515f8b1b292b63c2a204848dbc462bb6d46a2943a97837e64c0cff"
  ],
  [
    "MMSYSTEM.DLL",
    61648,
    979456700,
    "4ba0b19b64b3de4e8c86a4412a8829741f25367d235f363e57508d9579094c86"
  ],
  [
    "CCMOUSE.VBX",
    8336,
    2216480367,
    "0bc278fbab5f1872d615447ab62151f8a4344dd1f81d810c54efddc711953e59"
  ],
  [
    "D2D.EXE",
    1786155,
    1906034475,
    "1ba243a76765872073577b3e74b884ee6c6598b90f94ec06699679521f693ceb"
  ],
  [
    "MIDSETUP.BMP",
    81514,
    3452002756,
    "ea0e73cb3d10463b8c12babfcd9dedf2f55d840009742d07b88e5ac2f0371ded"
  ],
  [
    "EPICLOGO.BMP",
    9466,
    2283111686,
    "42f93802f8268d3906a7b0e160d50f65093c63a145fb2b0310451ed7f5c63e10"
  ],
  [
    "DARELOGO.BMP",
    9534,
    2805061110,
    "285546fb976f30ac51f5ed5ed6c4a0df53eacdaacfd1e10c937415e690f1c501"
  ],
  [
    "LICENSE.DOC",
    4331,
    562279690,
    "c4bcefbaa9ada2f6f5dfbdb690aac5f01da7b211c0135b7636bb21c3357bec7c"
  ],
  [
    "DARE2DRM.DOC",
    12284,
    1789083153,
    "f6ddc231ab596428fde1c2e5899fee0bfc95339c05846b3e8406218a84f8a4e5"
  ],
  [
    "ORDER.DOC",
    3033,
    3946509031,
    "7d08eec625e7a6711de8ab83e7f8fa4dfe37c0b270ca22dc083f47a8df7e9edd"
  ],
  [
    "VENDOR.DOC",
    4604,
    3301099059,
    "fbb386eec648caf3c215138e07545512d1fd38ee7f27e7cf5f9dd151aa9c5678"
  ],
  [
    "SYSOP.DOC",
    1314,
    752360078,
    "42a77473f1249fe3eab08e85c23ad614589fb1045ed48af9802d9670581c120c"
  ],
  [
    "SBSETUP.TXT",
    5836,
    568508972,
    "3906286c01fa038358909d68b597370651badbfcb3afa309db9efdc90fff09d4"
  ],
  [
    "CATALOG.EXE",
    35088,
    3118804296,
    "df1b5e1abfd9342a7106aa6209e4f4b67ce61969d5d74c6ce1ba93ef8a78db53"
  ],
  [
    "SBSETUP.EXE",
    6960,
    1645834932,
    "32c531405fd6cc6a3a6e507e22a6e7c3b646af04e1ae89cd432f5dbeee5151c4"
  ],
  [
    "DARE2DRM.EXE",
    67824,
    294210069,
    "b44fe79367c885c17185d9b37aa11bbc581c16f93b501df135aff6b3a7447139"
  ]
];
const companions = INVENTORY.filter(r => r[0] !== 'SBSETUP.EXE')
  .slice().sort((a, b) => a[0] < b[0] ? -1 : 1);
function proposal() {
  return {
    name: 'Epic MegaGames Dare to Dream Part I (original shareware SBSETUP only)',
    localOnly: true, exe: ROOT + 'SBSETUP.EXE',
    exeGuestPath: GUEST + '\\SBSETUP.EXE', workingDirectory: GUEST,
    requiredFiles: true,
    files: [
      ...companions.map(([name, size]) => ({
        url: ROOT + name, vfsPath: GUEST + '\\' + name, size,
      })),
      { url: RUNTIME.url, vfsPath: RUNTIME.vfsPath, size: RUNTIME.size },
    ],
  };
}
function verifyProposal(app) {
  assert(app && app.name === proposal().name, 'explicit publisher/shareware/setup label');
  assert.strictEqual(app.localOnly, true, 'local only');
  assert.strictEqual(app.exe, ROOT + 'SBSETUP.EXE', 'original setup host path');
  assert.strictEqual(app.exeGuestPath, GUEST + '\\SBSETUP.EXE', 'exact case setup guest path');
  assert.strictEqual(app.workingDirectory, GUEST, 'exact setup cwd');
  assert.strictEqual(app.requiredFiles, true, 'whole closure required');
  assert.deepStrictEqual(app.files, proposal().files, 'all 33 original companions plus separate runtime');
  assert.deepStrictEqual(Object.keys(app).sort(), Object.keys(proposal()).sort(), 'minimal proposed schema');
  const policy = normalizeLazyFiles(app, app.files, { isWin16: true });
  assert(policy.files.every(f => !f.httpRange && !f.loadMode), 'eager NE companion policy');
}
function verifyInventory(rows) {
  assert.deepStrictEqual(rows, INVENTORY, 'complete original 34-member catalog pins');
  assert.strictEqual(rows.reduce((n, r) => n + r[1], 0), 2244524, 'original byte total excludes runtime');
}
function verifyMembers(members) {
  assert(members instanceof Map, 'member Map');
  assert.deepStrictEqual([...members.keys()].sort(), INVENTORY.map(r => r[0]).sort(), 'complete exact-case original closure');
  for (const [name, size, crc, hash] of INVENTORY) {
    const b = members.get(name);
    assert(Buffer.isBuffer(b), name + ' buffer');
    assert.strictEqual(b.length, size, name + ' length');
    assert.strictEqual(zip.crc32(b), crc, name + ' CRC32');
    assert.strictEqual(sha(b), hash, name + ' SHA256');
  }
  return members;
}
function verifyZip(bytes) {
  assert(Buffer.isBuffer(bytes), 'whole ZIP buffer');
  assert.strictEqual(bytes.length, ZIP_SIZE, 'whole ZIP length');
  assert.strictEqual(sha(bytes), ZIP_SHA256, 'whole ZIP SHA256');
  const entries = zip.readCatalogSync(bytes);
  verifyInventory(entries.map((e, i) => [
    e.name, e.uncompressedSize, e.crc, INVENTORY[i]?.[3],
  ]));
  zip.mountPlan(entries, { root: GUEST }); // maintained safe path/collision checks
  assert(entries.every(e => !e.isDirectory && e.externalAttrs === 32 &&
    e.flags === 2 && e.method === 8), 'all original regular unencrypted deflated members');
  const end = 542310;
  assert.strictEqual(bytes.readUInt32LE(end), 0x06054b50, 'EOCD signature');
  assert.strictEqual(bytes.readUInt32LE(end + 4), 0, 'single disk');
  assert.strictEqual(bytes.readUInt16LE(end + 8), 34, 'disk count');
  assert.strictEqual(bytes.readUInt16LE(end + 10), 34, 'complete count');
  assert.strictEqual(bytes.readUInt16LE(end + 20), 76, 'original BBS comment');
  assert.strictEqual(end + 22 + 76, bytes.length, 'complete ZIP extent');
  let central = bytes.readUInt32LE(end + 16), local = 0;
  const start = central;
  assert.strictEqual(central + bytes.readUInt32LE(end + 12), end, 'central extent');
  for (const e of entries) {
    const n = Buffer.byteLength(e.name);
    assert(/^[A-Z0-9]+\.[A-Z0-9]+$/.test(e.name), 'safe root ASCII name');
    assert.strictEqual(e.localHeaderOffset, local, 'contiguous local file closure');
    assert.strictEqual(bytes.readUInt32LE(local), 0x04034b50, 'local header');
    assert.strictEqual(bytes.readUInt32LE(central), 0x02014b50, 'central header');
    assert.strictEqual(bytes.readUInt16LE(central + 28), n, 'central name length');
    assert.strictEqual(bytes.readUInt16LE(central + 30), 0, 'no central extra');
    assert.strictEqual(bytes.readUInt16LE(central + 32), 0, 'no member comment');
    assert.strictEqual(bytes.readUInt16LE(central + 34), 0, 'member disk');
    assert.strictEqual(bytes.readUInt16LE(local + 26), n, 'local name length');
    assert.strictEqual(bytes.readUInt16LE(local + 28), 0, 'no local extra');
    assert(bytes.subarray(local + 30, local + 30 + n).equals(Buffer.from(e.name)), 'local exact name');
    assert(bytes.subarray(local + 6, local + 26).equals(bytes.subarray(central + 8, central + 28)),
      'local/central flags method timestamp CRC lengths');
    local += 30 + n + e.compressedSize;
    assert(local <= start, 'bounded compressed member');
    central += 46 + n;
  }
  assert.strictEqual(local, start, 'all local bytes accounted');
  assert.strictEqual(central, end, 'all central bytes accounted');
  return verifyMembers(new Map(entries.map(e => [
    e.name, Buffer.from(zip.extractSync(bytes, e)),
  ])));
}
function verifyRuntime(bytes) {
  assert(Buffer.isBuffer(bytes), 'separate runtime buffer');
  assert.strictEqual(bytes.length, RUNTIME.size, 'separate runtime length');
  assert.strictEqual(sha(bytes), RUNTIME.sha256, 'separate runtime SHA256');
  return bytes;
}
function verifyRuntimePackage(bytes, runtime) {
  assert.strictEqual(bytes.length, RUNTIME_PACKAGE_SIZE, 'Microsoft package length');
  assert.strictEqual(sha(bytes), RUNTIME_PACKAGE_SHA256, 'Microsoft package SHA256');
  const entries = zip.readCatalogSync(bytes);
  assert.strictEqual(entries.length, 1, 'separate single-member Microsoft package');
  const e = entries[0];
  assert.strictEqual(e.name, 'VBRUN100.DLL', 'exact runtime member');
  assert.strictEqual(e.externalAttrs, 32, 'runtime regular member');
  assert.strictEqual(e.flags, 0, 'runtime unencrypted');
  assert.strictEqual(e.crc, 0xbfb34857, 'runtime original CRC32');
  const decoded = Buffer.from(zip.extractSync(bytes, e));
  verifyRuntime(decoded);
  assert(decoded.equals(verifyRuntime(runtime)), 'separate package/runtime byte equality');
}
async function proveMappingBoundary() {
  // Execute the actual CLI initial-NE read callback with a RAM-only host FS.
  // An authored image suffices: this verifies lookup routing, not VB execution.
  const cli = fs.readFileSync(path.join(__dirname, 'run.js'), 'utf8');
  const start = cli.indexOf('  loadWin16Dlls(instance.exports, memory, exeBytes, path.dirname(EXE_PATH),');
  assert(start >= 0, 'production initial NE loader call');
  const begin = cli.indexOf('(dir, name) => {', start);
  const end = cli.indexOf('}, (m) => console.log(m)', begin);
  assert(begin > start && end > begin, 'bounded actual CLI callback');
  const source = cli.slice(begin, end + 1);
  const fake = Buffer.from('authored separate-runtime routing marker');
  const calls = [];
  const hostFs = {
    existsSync: p => { calls.push(p); return p === RUNTIME.url; },
    readFileSync: p => { assert.strictEqual(p, RUNTIME.url); return fake; },
  };
  const lookup = libs => vm.runInNewContext('(' + source + ')', {
    fs: hostFs, path, WIN16_LIBS: libs, win16FileCandidates, win16Libraries: new Map(),
  });
  assert.strictEqual(lookup([])(ROOT, 'VBRUN100'), null,
    'undeclared runtime is not found by initial CLI lookup');
  assert.strictEqual(lookup([RUNTIME.url])(ROOT, 'VBRUN100'), fake,
    'positive existing explicit --win16-lib search route');
  assert(calls.includes(path.join(ROOT, 'VBRUN100.DLL')), 'ordinary sibling search occurred');
  assert(cli.indexOf('const WIN16_LIBS = (() => {') < start &&
    cli.includes("for (const spec of getArgs('win16-lib'))"), 'pool comes from explicit CLI option');
  // Invoke the actual browser method; no HTTP or real runtime is used.
  const host = fs.readFileSync(path.join(__dirname, '../host.js'), 'utf8');
  const a = host.indexOf('  async _loadWin16Dlls(');
  const b = host.indexOf('\n  // Answer a 16-bit LoadLibrary', a);
  assert(a >= 0 && b > a, 'actual browser initial NE method');
  let resolved;
  const requested = [];
  const method = vm.runInNewContext('({' + host.slice(a, b) + '})', {
    DllLoader: {
      win16StageableModules: () => ['VBRUN100'],
      win16LibraryMappings: () => new Map(),
      loadWin16Dlls: (ex, mem, bytes, dir, read) => { resolved = read(dir, 'VBRUN100'); },
    },
    VfsSeed: { win16FileCandidates },
    WineAssembly: { fetchAssetBytes: async url => {
      requested.push(url);
      if (url === RUNTIME.url) return fake;
      throw Error('absent sibling');
    } },
    console: { log() {} },
  })._loadWin16Dlls;
  const vfs = { files: new Map([[RUNTIME.vfsPath.toLowerCase(), { data: fake }]]) };
  await method.call({
    instance: { exports: { load_ne_dll() {}, is_win16: () => 1 } },
    memory: {}, _helpCtx: { vfs }, _win16ExtraModules: [],
  }, ROOT + 'SBSETUP.EXE', new Uint8Array());
  assert.strictEqual(resolved, null, 'browser initial NE lookup does not search undeclared resident system files');
  assert(requested.every(url => url.startsWith(ROOT)) && !requested.includes(RUNTIME.url),
    'names-only lookup fetches sibling URLs, not separate files[] URL');
  // Dynamic resident fallback is real, but is too late for static imports.
  const ne = Buffer.alloc(128); ne.write('MZ'); ne.writeUInt32LE(64, 60); ne.write('NE', 64);
  const resident = residentWin16Module({ files: new Map([['c:\\windows\\system\\vbrun100.dll', { data: ne }]]) }, 'VBRUN100');
  assert(resident && resident.format === 'ne', 'positive dynamic resident-NE fallback');
  // A static ordinal call does not automatically invoke that later
  // LoadLibrary service. Inspect the actual dispatch branch as well.
  const wat = fs.readFileSync(path.join(__dirname, '../src/09e-win16-api.wat'), 'utf8');
  const dispatch = wat.indexOf('(func $win16_dispatch (export "win16_dispatch")');
  const ordinal = wat.indexOf(';; An ordinal import from a loaded DLL', dispatch);
  const trap = wat.indexOf(';; Is the task parked on one of the continuation slots', ordinal);
  assert(dispatch >= 0 && ordinal > dispatch && trap > ordinal, 'bounded static ordinal dispatch');
  const branch = wat.slice(ordinal, trap);
  assert(branch.includes('(call $win16_dll_loaded (local.get $module))') &&
    branch.includes('(unreachable))'), 'unresolved initial ordinal retains fail-fast trap');
  assert(!branch.includes('$host_win16_stage_module') && !branch.includes('$win16_LoadLibrary'),
    'no automatic late VFS staging on unresolved static ordinal');
}
async function run() {
  verifyProposal(proposal());
  verifyProposal(APPS[ID]);
  assert.deepStrictEqual(Object.entries(APPS).filter(([id, app]) =>
    /dare.*dream|dare2drm|sbsetup/i.test(id + ' ' + app.name + ' ' + app.exe)).map(([id]) => id),
  [ID], 'single original setup registration; no wrapper or game entry');
  assert(!DESKTOP_APPS.some(([id]) => id === ID), 'no desktop publication');
  let faults = 0;
  const refuses = (fn, error) => { assert.throws(fn, error); faults++; };
  for (const [key, value, error] of [
    ['name', 'Dare to Dream', /label/], ['localOnly', false, /local only/],
    ['exe', ROOT + 'DARE2DRM.EXE', /setup host/], ['exe', ROOT + 'D2D.EXE', /setup host/],
    ['exeGuestPath', GUEST + '\\sbsetup.exe', /exact case/],
    ['workingDirectory', 'C:\\', /cwd/], ['requiredFiles', false, /closure required/],
  ]) { const p = proposal(); p[key] = value; refuses(() => verifyProposal(p), error); }
  for (let i = 0; i < proposal().files.length; i++) {
    for (const change of [
      p => p.files.splice(i, 1),
      p => { p.files[i].url = p.files[i].url.toLowerCase(); },
      p => { p.files[i].vfsPath = 'C:\\' + path.basename(p.files[i].url); },
      p => { p.files[i].size++; },
      p => { p.files[i].optional = true; },
    ]) { const p = proposal(); change(p); refuses(() => verifyProposal(p), /companions plus separate runtime/); }
  }
  for (const key of ['args', 'osVersion', 'dlls', 'startupIni', 'startupRegistry', 'localFileManifest', 'win16Libs']) {
    const p = proposal(); p[key] = {}; refuses(() => verifyProposal(p), /minimal proposed schema/);
  }
  const seeded = proposal(); seeded.files.push({ url: ROOT + 'd2dsound.ini' });
  refuses(() => verifyProposal(seeded), /companions plus separate runtime/);
  verifyInventory(INVENTORY.map(r => [...r]));
  for (let i = 0; i < 4; i++) {
    const rows = INVENTORY.map(r => [...r]); rows[0][i] = 'changed';
    refuses(() => verifyInventory(rows), /catalog pins/);
  }
  refuses(() => verifyInventory(INVENTORY.slice(1)), /catalog pins/);
  refuses(() => verifyMembers(new Map()), /original closure/);
  refuses(() => verifyZip(Buffer.alloc(0)), /ZIP length/);
  refuses(() => verifyZip(Buffer.alloc(ZIP_SIZE)), /ZIP SHA256/);
  refuses(() => verifyRuntime(Buffer.alloc(0)), /runtime length/);
  refuses(() => verifyRuntime(Buffer.alloc(RUNTIME.size)), /runtime SHA256/);
  refuses(() => verifyRuntimePackage(Buffer.alloc(0)), /package length/);
  refuses(() => verifyRuntimePackage(Buffer.alloc(RUNTIME_PACKAGE_SIZE)), /package SHA256/);
  await proveMappingBoundary();
  console.log('PASS Dare setup preparation contract: ' + faults +
    ' faults; setup-only registration, undeclared initial lookup fails, explicit CLI positive control; original runtime UNRUN');
}
module.exports = { ID, ROOT, GUEST, RUNTIME, ZIP_SIZE, ZIP_SHA256, RUNTIME_PACKAGE_SIZE,
  RUNTIME_PACKAGE_SHA256, INVENTORY, proposal, verifyProposal, verifyInventory,
  verifyMembers, verifyZip, verifyRuntime, verifyRuntimePackage, proveMappingBoundary };
if (require.main === module) run().catch(e => { console.error(e); process.exitCode = 1; });

