'use strict';

// Original bootstrap distribution contract; no media or guest execution.
const assert = require('assert');
const { APPS, DESKTOP_APPS } = require('../lib/apps');
const id = 'winsoko_original_20_installer';
const root = 'binaries/shareware/winsoko-original-20-setup/';
function verify(app) {
  assert(app, 'original WinSoko installer is registered');
  assert.strictEqual(app.name,
    'WinSoko 2.0 (Robert Vasicek, 1998 original installer/setup)', 'original setup identity');
  assert.strictEqual(app.localOnly, true, 'local preparation only');
  assert.strictEqual(app.requiredFiles, true, 'required bootstrap distribution');
  assert.strictEqual(app.exe, root + 'WinSokoSetup.exe', 'exact bootstrap host case');
  assert.strictEqual(app.exeGuestPath, 'C:\\WINSOKO_SETUP\\WinSokoSetup.exe',
    'explicit bootstrap guest mapping');
  assert.strictEqual(app.workingDirectory, 'C:\\WINSOKO_SETUP', 'setup working directory');
  assert.deepStrictEqual(app.files, [], 'sole ZIP member is bootstrap; no installed manifest');
  assert.deepStrictEqual(Object.keys(app).sort(), [
    'name', 'localOnly', 'exe', 'exeGuestPath', 'workingDirectory', 'requiredFiles', 'files',
  ].sort(), 'no invented settings, child target, registry seed, OS override or terms acceptance');
}
function verifyRegistration(apps, desktop) {
  verify(apps[id]);
  assert.strictEqual(Object.values(apps).filter(a =>
    /(?:^|[\\/])WinSokoSetup\.exe$/i.test(a.exe || '')).length, 1, 'single original setup entry');
  assert(!desktop.some(([key]) => key === id), 'no desktop publication');
}
verifyRegistration(APPS, DESKTOP_APPS);

const faults = [
  ['host case', a => { a.exe = root + 'winsokosetup.exe'; }, /exact bootstrap host case/],
  ['installed EXE', a => { a.exe = root + 'WinSoko.exe'; }, /exact bootstrap host case/],
  ['temporary child', a => { a.exe = root + 'INS1.tmp'; }, /exact bootstrap host case/],
  ['modern release', a => { a.name = 'WinSoko 2.22.1'; }, /original setup identity/],
  ['game label', a => { a.name = 'WinSoko 2.0'; }, /original setup identity/],
  ['guest mapping', a => { a.exeGuestPath = 'C:\\WinSokoSetup.exe'; }, /explicit bootstrap guest mapping/],
  ['guest case', a => { a.exeGuestPath = 'C:\\WINSOKO_SETUP\\winsokosetup.exe'; }, /explicit bootstrap guest mapping/],
  ['working directory', a => { a.workingDirectory = 'C:\\WINSOKO'; }, /setup working directory/],
  ['optional files', a => { a.requiredFiles = false; }, /required bootstrap distribution/],
  ['missing closure', a => { delete a.files; }, /sole ZIP member/],
  ['invented game data', a => { a.files.push({ url: root + 'rooms.dat' }); }, /sole ZIP member/],
  ['fake DLL', a => { a.files.push({ url: root + 'SETUP.DLL' }); }, /sole ZIP member/],
  ['registry seed', a => { a.startupRegistry = {}; }, /no invented settings/],
  ['OS version', a => { a.osVersion = 'win98'; }, /no invented settings/],
  ['child command', a => { a.args = '/SE'; }, /no invented settings/],
  ['terms acceptance', a => { a.acceptTerms = true; }, /no invented settings/],
  ['public media', a => { a.localOnly = false; }, /local preparation only/],
];
for (const [label, change, error] of faults) {
  const copy = JSON.parse(JSON.stringify(APPS[id]));
  change(copy);
  assert.throws(() => verify(copy), error, label);
}
assert.throws(() => verifyRegistration({ ...APPS, duplicate: { ...APPS[id] } }, DESKTOP_APPS),
  /single original setup entry/, 'duplicate setup entry');
assert.throws(() => verifyRegistration(APPS, [...DESKTOP_APPS, [id, 'WinSoko setup', '']]),
  /no desktop publication/, 'desktop entry');
console.log(`PASS original WinSoko 2.0 installer-only registry and ${faults.length + 2} intended faults (no installation/runtime claim)`);
