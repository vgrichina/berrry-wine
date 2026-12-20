'use strict';

// Original outer distribution pins, independently verified from retained ZIP.
// No filesystem, scratch, media, installed-tree or runtime dependency.
const assert = require('assert');
const crypto = require('crypto');
const { APPS, DESKTOP_APPS } = require('../lib/apps');
const zip = require('../lib/zip-mount');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const id = 'speedy_eggbert_egames_demo_installer';
const root = 'binaries/shareware/speedy-eggbert-egames-demo-setup/';
const guest = 'C:\\SPEEDY_EGGBERT_SETUP';
const ARCHIVE_SIZE = 8593240;
const ARCHIVE_SHA = 'd51451fff5d3909366df7fd027ce20b601edc848a4a64dd4c28aa6bcbb74c03d';
// Exact name, uncompressed length, CRC32, SHA256, ZIP external attributes.
const CATALOG = [
  ['file_id.diz', 262, '50819dbd',
    '679939db88feb8932cd9ea9e2907d89857bcfffaaab42a2c1e8ff329e474cf80', 32],
  ['spdegb.exe', 8898019, '953c64b1',
    'a182963bcffe487d228340e5870499f4a48fe542b5106288b7d3ae23d1076118', 32],
];
const CATALOG_SHA = '7cbf8e60dc8ea3863e6018a2ae96d78ad337abd61de3e53254f72bf30c37e96c';
const MANIFEST_SHA = '8ceea4d4d48559612a84f3ce46a1a4a1bca2f154d55266dcfc8065ff7632dddb';
const CLOSURE_SHA = '434ea8aec6724e51315cd0536a77baffc866af7a120c7adf1bcaff5ff7919b12';
const sorted = rows => [...rows].sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
function verifyCatalog(rows) {
  const seen = new Set();
  for (const [name, size, crc, hash, attrs] of rows) {
    const path = zip.guestRelative(name);
    assert(path && path.replace(/\\/g, '/') === name, 'canonical safe member spelling');
    assert(!seen.has(path.toUpperCase()), 'no casefold collision');
    seen.add(path.toUpperCase());
    assert(!name.endsWith('/') && !(attrs & 16), 'regular files only');
    const type = (attrs >>> 16) & 0xf000;
    assert(type === 0 || type === 0x8000, 'safe regular member type');
    assert(Number.isSafeInteger(size) && size >= 0, 'safe member length');
    assert(/^[0-9a-f]{8}$/.test(crc) && /^[0-9a-f]{64}$/.test(hash), 'member hashes');
  }
  assert.strictEqual(rows.length, 2, 'complete outer catalog count');
  assert.strictEqual(rows.reduce((n, r) => n + r[1], 0), 8898281, 'complete outer byte total');
  const ordered = sorted(rows);
  assert.strictEqual(sha(JSON.stringify(ordered)), CATALOG_SHA, 'exact outer catalog digest');
  assert.strictEqual(sha(JSON.stringify(ordered.map(r => r.slice(0, 4)))), MANIFEST_SHA,
    'exact outer member manifest');
  assert.strictEqual(sha(JSON.stringify(ordered.map(r => r.slice(0, 2)))), CLOSURE_SHA,
    'exact outer required closure');
}
function verify(app) {
  assert(app, 'original setup registered');
  assert.strictEqual(app.name,
    'Speedy Eggbert Demo (eGames, original installer/setup)', 'original setup identity');
  assert.strictEqual(app.localOnly, true, 'local preparation only');
  assert.strictEqual(app.requiredFiles, true, 'required complete outer distribution');
  assert.strictEqual(app.exe, root + 'spdegb.exe', 'exact original SFX host filename');
  assert.strictEqual(app.exeGuestPath, guest + '\\spdegb.exe', 'exact SFX guest mapping');
  assert.strictEqual(app.workingDirectory, guest, 'setup working directory');
  assert.deepStrictEqual(app.files, [{
    url: root + 'file_id.diz', vfsPath: guest + '\\file_id.diz', size: 262,
  }], 'complete original outer companions');
  assert.deepStrictEqual(Object.keys(app).sort(), [
    'name', 'localOnly', 'requiredFiles', 'exe', 'exeGuestPath', 'workingDirectory', 'files',
  ].sort(), 'no installed manifest, fake DLL, settings, args, OS override or terms acceptance');
}
function verifyRegistration(apps, desktop) {
  verify(apps[id]);
  const related = Object.entries(apps).filter(([key, app]) =>
    /(?:speedy.?eggbert|speedy.?blupi|spdegb)/i.test(key + ' ' + (app.name || '') + ' ' + (app.exe || '')) ||
    /(?:^|[\\/])spdegb\.exe$/i.test(app.exe || ''));
  assert.deepStrictEqual(related.map(([key]) => key), [id], 'single setup entry; no installed-game bypass');
  assert(!desktop.some(([key]) => key === id), 'no desktop publication');
}
// Explicit caller supplies bytes; default test never reads or fetches media.
function verifyArchive(archive) {
  assert.strictEqual(archive.length, ARCHIVE_SIZE, 'pinned outer ZIP length');
  assert.strictEqual(sha(archive), ARCHIVE_SHA, 'pinned outer ZIP SHA256');
  const source = zip.toSource(archive), entries = zip.readCatalogSync(source);
  assert.strictEqual(entries.length, 2, 'complete original outer entries');
  const rows = [], data = new Map(), seen = new Set();
  for (const entry of entries) {
    assert(!entry.isDirectory, 'original regular outer member');
    // Validate safe names and types before exposing bytes to a future writer.
    const path = zip.guestRelative(entry.name);
    assert(path && path.replace(/\\/g, '/') === entry.name, 'canonical safe outer member');
    assert(!seen.has(entry.name.toUpperCase()), 'unique outer member');
    seen.add(entry.name.toUpperCase());
    const bytes = Buffer.from(zip.extractSync(source, entry, { maxEntryBytes: 8898019 }));
    assert.strictEqual(bytes.length, entry.uncompressedSize, 'every member length');
    const crc = zip.crc32(bytes).toString(16).padStart(8, '0');
    assert.strictEqual(crc, entry.crc.toString(16).padStart(8, '0'), 'every member CRC32');
    rows.push([entry.name, bytes.length, crc, sha(bytes), entry.externalAttrs]);
    data.set(entry.name, bytes);
  }
  verifyCatalog(rows);
  return { entries, data };
}
function run() {
  verifyCatalog(CATALOG);
  verifyRegistration(APPS, DESKTOP_APPS);
  const faults = [
    ['host case', a => { a.exe = root + 'SPDEGB.EXE'; }, /exact original SFX host filename/],
    ['host root', a => { a.exe = 'binaries/shareware/other/spdegb.exe'; }, /exact original SFX host filename/],
    ['installed target', a => { a.exe = root + 'egames.exe'; }, /exact original SFX host filename/],
    ['extracted setup', a => { a.exe = root + 'SETUP.EXE'; }, /exact original SFX host filename/],
    ['game label', a => { a.name = 'Speedy Eggbert Demo'; }, /original setup identity/],
    ['substituted developer edition', a => { a.name = 'Speedy Blupi (developer installer)'; }, /original setup identity/],
    ['unverified numeric version', a => { a.name = 'Speedy Eggbert Demo 1.0 (eGames, original installer/setup)'; }, /original setup identity/],
    ['guest case', a => { a.exeGuestPath = guest + '\\SPDEGB.EXE'; }, /exact SFX guest mapping/],
    ['guest root', a => { a.exeGuestPath = 'C:\\spdegb.exe'; }, /exact SFX guest mapping/],
    ['installed cwd', a => { a.workingDirectory = 'C:\\program files\\egames\\speedy eggbert demo'; }, /setup working directory/],
    ['optional companion', a => { a.requiredFiles = false; }, /required complete outer distribution/],
    ['missing DIZ', a => { a.files = []; }, /complete original outer companions/],
    ['companion case', a => { a.files[0].url = root + 'FILE_ID.DIZ'; }, /complete original outer companions/],
    ['guest companion', a => { a.files[0].vfsPath = 'C:\\file_id.diz'; }, /complete original outer companions/],
    ['size', a => { a.files[0].size++; }, /complete original outer companions/],
    ['optional file', a => { a.files[0].optional = true; }, /complete original outer companions/],
    ['duplicate file', a => { a.files.push({ ...a.files[0] }); }, /complete original outer companions/],
    ['invented payload', a => { a.files.push({ url: root + 'egames.exe', size: 1 }); }, /complete original outer companions/],
    ['fake DLL', a => { a.files.push({ url: root + 'SETUP.DLL', size: 1 }); }, /complete original outer companions/],
    ['public media', a => { a.localOnly = false; }, /local preparation only/],
    ...['args', 'startupRegistry', 'osVersion', 'acceptTerms', 'localFileManifest', 'launchPrefs',
      'spawnProcesses', 'threads', 'bigMemory', 'installedFiles'].map(key =>
      [key, a => { a[key] = {}; }, /no installed manifest/]),
  ];
  for (const [label, change, error] of faults) {
    const copy = JSON.parse(JSON.stringify(APPS[id]));
    change(copy);
    assert.throws(() => verify(copy), error, label);
  }
  const catalogFaults = [
    ['omitted DIZ', r => r.shift(), /complete outer catalog count/],
    ['extra member', r => r.push([...r[0], 'extra']), /casefold collision/],
    ['extra unique member', r => r.push(['extra.txt', 0, '00000000', '0'.repeat(64), 32]), /complete outer catalog count/],
    ['case collision', r => { r[1][0] = r[0][0].toLowerCase(); }, /casefold collision/],
    ['unsafe path', r => { r[0][0] = '../file_id.diz'; }, /escapes its mount root/],
    ['symlink', r => { r[0][4] = 0xa000 << 16; }, /safe regular member type/],
    ['directory', r => { r[0][4] |= 16; }, /regular files only/],
    ['byte total', r => { r[0][1]++; }, /complete outer byte total/],
    ['case spelling', r => { r[0][0] = 'FILE_ID.DIZ'; }, /exact outer catalog digest/],
    ['CRC changed', r => { r[0][2] = '00000000'; }, /exact outer catalog digest/],
    ['SHA changed', r => { r[1][3] = '0'.repeat(64); }, /exact outer catalog digest/],
  ];
  for (const [label, change, error] of catalogFaults) {
    const copy = JSON.parse(JSON.stringify(CATALOG));
    change(copy);
    assert.throws(() => verifyCatalog(copy), error, label);
  }
  assert.throws(() => verifyRegistration({ ...APPS, duplicate: { ...APPS[id] } }, DESKTOP_APPS),
    /single setup entry/, 'duplicate setup entry');
  assert.throws(() => verifyRegistration({ ...APPS, speedy_eggbert_game: {
    exe: 'other/egames.exe', name: 'Speedy Eggbert installed game',
  } }, DESKTOP_APPS), /single setup entry/, 'installed-game bypass');
  assert.throws(() => verifyRegistration(APPS, [...DESKTOP_APPS, [id, 'Speedy Eggbert setup', '']]),
    /no desktop publication/, 'desktop entry');
  assert.throws(() => verifyArchive(Buffer.alloc(0)), /pinned outer ZIP length/, 'short archive');
  assert.throws(() => verifyArchive(Buffer.alloc(ARCHIVE_SIZE)), /pinned outer ZIP SHA256/,
    'unrelated same-size archive');
  console.log(`PASS Speedy Eggbert Demo installer-only spec, full 2-file outer catalog and ${faults.length + catalogFaults.length + 5} intended faults; no runtime claim`);
}
module.exports = { CATALOG, ARCHIVE_SIZE, ARCHIVE_SHA, CATALOG_SHA, MANIFEST_SHA, CLOSURE_SHA,
  verifyCatalog, verify, verifyRegistration, verifyArchive };
if (require.main === module) run();
