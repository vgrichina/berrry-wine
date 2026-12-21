'use strict';

// Original distribution contract only: no media, scratch dependency or execution.
const assert = require('assert');
const { APPS, DESKTOP_APPS } = require('../lib/apps');
const { normalizeLazyFiles } = require('../lib/app-files');
const id = 'alien_force_original';
const root = 'binaries/shareware/alien-force-original/';
const guest = 'C:\\AFORCE\\';
function verify(app) {
  assert(app, 'original Alien Force is registered');
  assert.strictEqual(app.name, 'Alien Force (Robert Epps, Windows 3.0 original)', 'original identity');
  assert.strictEqual(app.localOnly, true, 'local preparation only');
  assert.strictEqual(app.requiredFiles, true, 'complete distribution required');
  assert.strictEqual(app.exe, root + 'AFORCE.EXE', 'exact EXE host case');
  assert.strictEqual(app.exeGuestPath, guest + 'AFORCE.EXE', 'explicit EXE guest mapping');
  assert.strictEqual(app.workingDirectory, 'C:\\AFORCE', 'colocated working directory');
  assert.deepStrictEqual(app.files, [
    { url: root + 'AFORCE.HLP', vfsPath: guest + 'AFORCE.HLP', size: 2880 },
    { url: root + 'READ.ME', vfsPath: guest + 'READ.ME', size: 1583 },
  ], 'exact complete original companions, case, sizes and guest mappings');
  assert.deepStrictEqual(Object.keys(app).sort(), [
    'name', 'localOnly', 'exe', 'exeGuestPath', 'workingDirectory', 'requiredFiles', 'files',
  ].sort(), 'no guessed dependencies, OS override, seed or runtime options');
  const policy = normalizeLazyFiles(app, app.files, { isWin16: true });
  assert.strictEqual(policy.summary.eagerFiles, 2, 'both Win16 companions resident');
  assert.strictEqual(policy.summary.lazyFiles, 0, 'no Win16 asynchronous file reads');
  assert(policy.files.every(f => !f.httpRange && !['lazy', 'background'].includes(f.loadMode)),
    'Win16 synchronous companion policy');
}
function verifyRegistration(apps, desktop) {
  verify(apps[id]);
  assert.strictEqual(Object.values(apps).filter(a =>
    /(?:^|[\\/])aforce\.exe$/i.test(a.exe || '')).length, 1, 'single original registration');
  assert(!desktop.some(([key]) => key === id), 'no deployed desktop entry');
}
verifyRegistration(APPS, DESKTOP_APPS);

// Every fault starts from the passing descriptor and fails its intended check.
const faults = [
  ['omitted Help', a => { a.files.shift(); }, /exact complete original companions/],
  ['omitted README', a => { a.files.pop(); }, /exact complete original companions/],
  ['Help host case', a => { a.files[0].url = root + 'aforce.hlp'; }, /exact complete original companions/],
  ['README host case', a => { a.files[1].url = root + 'read.me'; }, /exact complete original companions/],
  ['Help guest mapping', a => { a.files[0].vfsPath = 'C:\\AFORCE.HLP'; }, /exact complete original companions/],
  ['README guest mapping', a => { a.files[1].vfsPath = 'C:\\READ.ME'; }, /exact complete original companions/],
  ['length', a => { a.files[0].size++; }, /exact complete original companions/],
  ['optional closure', a => { a.requiredFiles = false; }, /complete distribution required/],
  ['EXE case', a => { a.exe = root + 'aforce.exe'; }, /exact EXE host case/],
  ['EXE mapping', a => { a.exeGuestPath = 'C:\\AFORCE.EXE'; }, /explicit EXE guest mapping/],
  ['working directory', a => { a.workingDirectory = 'C:\\'; }, /colocated working directory/],
  ['guessed DLL', a => { a.files.push({ url: root + 'WIN87EM.DLL' }); }, /exact complete original companions/],
  ['OS override', a => { a.osVersion = '3.0'; }, /no guessed dependencies/],
  ['registry seed', a => { a.startupRegistry = {}; }, /no guessed dependencies/],
  ['runtime control', a => { a.skipIntro = {}; }, /no guessed dependencies/],
  ['wrong original', a => { a.name = 'Alien Force remake'; }, /original identity/],
  ['public preparation', a => { a.localOnly = false; }, /local preparation only/],
];
for (const [label, change, error] of faults) {
  const copy = JSON.parse(JSON.stringify(APPS[id]));
  change(copy);
  assert.throws(() => verify(copy), error, label);
}
assert.throws(() => verifyRegistration({ ...APPS, duplicate: { ...APPS[id] } }, DESKTOP_APPS),
  /single original registration/, 'duplicate original');
assert.throws(() => verifyRegistration(APPS, [...DESKTOP_APPS, [id, 'Alien Force', '']]),
  /no deployed desktop entry/, 'desktop publication');
console.log(`PASS original Alien Force three-file registry closure, eager Win16 policy and ${faults.length + 2} manifest faults (no runtime claim)`);
