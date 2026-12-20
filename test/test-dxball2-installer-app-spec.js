'use strict';

// Whole original self-installer contract. No filesystem/media/runtime dependency.
const assert = require('assert');
const crypto = require('crypto');
const { APPS, DESKTOP_APPS } = require('../lib/apps');
const ID = 'dxball2_classic_demo_134_installer';
const NAME = 'DX-Ball 2 Demo Install.exe';
const SIZE = 4883464;
const SHA256 = '7e82439598619f6da940e7d4adcc77cb412b98945635f54eb50d8504af365b42';
const ROOT = 'binaries/shareware/dxball2-classic-demo-134-setup/';
const GUEST = 'C:\\Downloads';
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
// Identity refers to the complete self-installer, never an embedded member.
function verifyIdentity(row) {
  assert.deepStrictEqual(row, [NAME, SIZE, SHA256], 'exact whole original installer identity');
}
function verifyInstaller(bytes) {
  assert(Buffer.isBuffer(bytes), 'caller supplies original installer bytes');
  assert.strictEqual(bytes.length, SIZE, 'whole original installer length');
  assert.strictEqual(sha(bytes), SHA256, 'whole original installer SHA256');
  return bytes;
}
function verify(app) {
  assert(app, 'installer registered');
  assert.strictEqual(app.name,
    'DX-Ball 2 Classic Demo 1.34 (Longbow, January 2017 maintained installer)', 'maintained edition label');
  assert.strictEqual(app.localOnly, true, 'local preparation only');
  assert.strictEqual(app.exe, ROOT + NAME, 'exact original installer host path and case');
  assert.strictEqual(app.exeGuestPath, GUEST + '\\' + NAME, 'exact installer guest path and case');
  assert.strictEqual(app.workingDirectory, GUEST, 'installer working directory');
  assert.strictEqual(app.requiredFiles, true, 'required original distribution');
  assert.deepStrictEqual(app.files, [], 'complete self-installer only; no extracted payload');
  assert.deepStrictEqual(Object.keys(app).sort(), [
    'name', 'localOnly', 'exe', 'exeGuestPath', 'workingDirectory', 'requiredFiles', 'files',
  ].sort(), 'minimal descriptor; no switches, seeds, OS override or runtime controls');
}
function verifyRegistration(apps, desktop) {
  verify(apps[ID]);
  const related = Object.entries(apps).filter(([id, app]) =>
    /dx[ _-]*ball[ _-]*2/i.test(id + ' ' + (app.name || '') + ' ' + (app.exe || '')));
  assert.deepStrictEqual(related.map(([id]) => id), [ID], 'single installer; no installed-game entry');
  assert(!desktop.some(([id]) => id === ID), 'no desktop publication');
}
function run() {
  verifyIdentity([NAME, SIZE, SHA256]);
  verifyRegistration(APPS, DESKTOP_APPS);
  const faults = [
    ['host case', a => { a.exe = ROOT + NAME.toLowerCase(); }, /host path and case/],
    ['host root', a => { a.exe = 'binaries/other/' + NAME; }, /host path and case/],
    ['host traversal', a => { a.exe = ROOT + '../' + NAME; }, /host path and case/],
    ['encoded name', a => { a.exe = ROOT + NAME.replace(/ /g, '%20'); }, /host path and case/],
    ['installed target', a => { a.exe = ROOT + 'DXBall2.exe'; }, /host path and case/],
    ['child shortcut', a => { a.exe = ROOT + 'ShFolder.Exe'; }, /host path and case/],
    ['guest case', a => { a.exeGuestPath = GUEST + '\\' + NAME.toLowerCase(); }, /guest path and case/],
    ['guest root', a => { a.exeGuestPath = 'C:\\' + NAME; }, /guest path and case/],
    ['guest traversal', a => { a.exeGuestPath = GUEST + '\\..\\' + NAME; }, /guest path and case/],
    ['installed cwd', a => { a.workingDirectory = 'C:\\Program Files\\LDA Games\\DX-Ball 2'; }, /working directory/],
    ['untouched 1999', a => { a.name = 'DX-Ball 2 v1.2 (May 1999)'; }, /maintained edition label/],
    ['DX-Ball 1.09', a => { a.name = 'DX-Ball 1.09'; }, /maintained edition label/],
    ['anniversary', a => { a.name = 'DX-Ball 2 20th Anniversary (Steam)'; }, /maintained edition label/],
    ['unqualified game label', a => { a.name = 'DX-Ball 2 Classic Demo 1.34'; }, /maintained edition label/],
    ['public media', a => { a.localOnly = false; }, /local preparation only/],
    ['optional distribution', a => { a.requiredFiles = false; }, /required original distribution/],
    ['missing manifest', a => { delete a.files; }, /complete self-installer only/],
    ['extracted payload', a => { a.files.push({ url: ROOT + 'Resources.gka' }); }, /complete self-installer only/],
    ['fake DLL', a => { a.files.push({ url: ROOT + 'SETUPX.DLL' }); }, /complete self-installer only/],
    ...['args', 'startupRegistry', 'osVersion', 'acceptTerms', 'localFileManifest', 'launchPrefs',
      'spawnProcesses', 'threads', 'bigMemory', 'installedFiles'].map(key =>
      [key, a => { a[key] = {}; }, /minimal descriptor/]),
  ];
  for (const [label, change, error] of faults) {
    const copy = JSON.parse(JSON.stringify(APPS[ID]));
    change(copy);
    assert.throws(() => verify(copy), error, label);
  }
  for (const [label, row] of [
    ['name case', [NAME.toLowerCase(), SIZE, SHA256]],
    ['other media', ['DXBall2.exe', SIZE, SHA256]],
    ['length', [NAME, SIZE + 1, SHA256]],
    ['hash', [NAME, SIZE, '0'.repeat(64)]],
    ['extra field', [NAME, SIZE, SHA256, 'payload']],
  ]) assert.throws(() => verifyIdentity(row), /exact whole original installer identity/, label);
  assert.throws(() => verifyInstaller(Buffer.alloc(0)), /whole original installer length/);
  assert.throws(() => verifyInstaller(Buffer.alloc(SIZE)), /whole original installer SHA256/);
  assert.throws(() => verifyRegistration({ ...APPS, duplicate: { ...APPS[ID] } }, DESKTOP_APPS),
    /single installer/, 'duplicate installer');
  assert.throws(() => verifyRegistration({ ...APPS, dxball2_game: {
    name: 'DX-Ball 2 installed game', exe: 'other/DXBall2.exe',
  } }, DESKTOP_APPS), /single installer/, 'installed-game bypass');
  assert.throws(() => verifyRegistration(APPS, [...DESKTOP_APPS, [ID, 'DX-Ball 2', '']]),
    /no desktop publication/, 'desktop entry');
  console.log(`PASS DX-Ball 2 classic maintained 1.34 installer-only spec and ${faults.length + 10} intended faults; no runtime claim`);
}
module.exports = { ID, NAME, SIZE, SHA256, ROOT, GUEST, verifyIdentity, verifyInstaller,
  verify, verifyRegistration };
if (require.main === module) run();
