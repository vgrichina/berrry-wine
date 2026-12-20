'use strict';

// Whole original self-installer contract. No filesystem/media/runtime dependency.
const assert = require('assert');
const crypto = require('crypto');
const { APPS, DESKTOP_APPS } = require('../lib/apps');
const ID = 'rival_ball_demo_157_installer';
const NAME = 'Rival Ball Demo Install.exe';
const SIZE = 6144240;
const SHA256 = '451bd58080e4afa7e08fb02116cfd8d303777c3271864e6a876706228d01f5cf';
const ROOT = 'binaries/shareware/rival-ball-demo-157-setup/';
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
    'Rival Ball Demo 1.5.7 (Longbow, January 2017 maintained installer)', 'maintained edition label');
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
    /rival[ _-]*ball/i.test(id + ' ' + (app.name || '') + ' ' + (app.exe || '')));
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
    ['installed target', a => { a.exe = ROOT + 'Rival Ball.exe'; }, /host path and case/],
    ['child shortcut', a => { a.exe = ROOT + 'ShFolder.Exe'; }, /host path and case/],
    ['guest case', a => { a.exeGuestPath = GUEST + '\\' + NAME.toLowerCase(); }, /guest path and case/],
    ['guest root', a => { a.exeGuestPath = 'C:\\' + NAME; }, /guest path and case/],
    ['guest traversal', a => { a.exeGuestPath = GUEST + '\\..\\' + NAME; }, /guest path and case/],
    ['installed cwd', a => { a.workingDirectory = 'C:\\Program Files\\LDA Games\\Rival Ball'; }, /working directory/],
    ['original 2001', a => { a.name = 'Rival Ball 1.0 (March 2001)'; }, /maintained edition label/],
    ['DX-Ball 2', a => { a.name = 'DX-Ball 2'; }, /maintained edition label/],
    ['unqualified game label', a => { a.name = 'Rival Ball Demo 1.5.7'; }, /maintained edition label/],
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
    ['other media', ['Rival Ball.exe', SIZE, SHA256]],
    ['length', [NAME, SIZE + 1, SHA256]],
    ['hash', [NAME, SIZE, '0'.repeat(64)]],
    ['extra field', [NAME, SIZE, SHA256, 'payload']],
  ]) assert.throws(() => verifyIdentity(row), /exact whole original installer identity/, label);
  assert.throws(() => verifyInstaller(Buffer.alloc(0)), /whole original installer length/);
  assert.throws(() => verifyInstaller(Buffer.alloc(SIZE)), /whole original installer SHA256/);
  assert.throws(() => verifyRegistration({ ...APPS, duplicate: { ...APPS[ID] } }, DESKTOP_APPS),
    /single installer/, 'duplicate installer');
  assert.throws(() => verifyRegistration({ ...APPS, rival_ball_game: {
    name: 'Rival Ball installed game', exe: 'other/Rival Ball.exe',
  } }, DESKTOP_APPS), /single installer/, 'installed-game bypass');
  assert.throws(() => verifyRegistration(APPS, [...DESKTOP_APPS, [ID, 'Rival Ball', '']]),
    /no desktop publication/, 'desktop entry');
  console.log(`PASS Rival Ball maintained 1.5.7 installer-only spec and ${faults.length + 10} intended faults; no runtime claim`);
}
module.exports = { ID, NAME, SIZE, SHA256, ROOT, GUEST, verifyIdentity, verifyInstaller,
  verify, verifyRegistration };
if (require.main === module) run();
