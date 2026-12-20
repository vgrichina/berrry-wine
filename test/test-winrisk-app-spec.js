'use strict';

// Original distribution inventory only. No media, run artifacts or guest execution.
const assert = require('assert');
const { APPS, DESKTOP_APPS } = require('../lib/apps');
const { normalizeLazyFiles } = require('../lib/app-files');
const id = 'winrisk_original_freeware';
const root = 'binaries/shareware/winrisk-original-211/';
const guest = 'C:\\WINRISK\\';
function verify(app) {
  assert(app, 'original Windows Risk is registered');
  assert.strictEqual(app.name, 'Windows Risk 2.11 Freeware (December 1992)', 'original identity');
  assert.strictEqual(app.localOnly, true, 'local preparation only');
  assert.strictEqual(app.requiredFiles, true, 'original Help is required');
  assert.strictEqual(app.exe, root + 'WINRISK.EXE', 'exact EXE host case');
  assert.strictEqual(app.exeGuestPath, guest + 'WINRISK.EXE', 'explicit EXE guest mapping');
  assert.strictEqual(app.workingDirectory, 'C:\\WINRISK', 'colocated working directory');
  assert.deepStrictEqual(app.files, [{
    url: root + 'WINRISK.HLP', vfsPath: guest + 'WINRISK.HLP', size: 6474,
  }], 'complete original companion, exact case/size/guest mapping');
  assert.deepStrictEqual(Object.keys(app).sort(), [
    'name', 'localOnly', 'exe', 'exeGuestPath', 'workingDirectory', 'requiredFiles', 'files',
  ].sort(), 'no guessed dependencies, OS override, seed or runtime settings');
  const policy = normalizeLazyFiles(app, app.files, { isWin16: true });
  assert(policy.files.every(f => !f.httpRange && !['lazy', 'background'].includes(f.loadMode)),
    'original Help remains resident for synchronous Win16 reads');
}
verify(APPS[id]);
assert.strictEqual(Object.values(APPS).filter(a => a.exe === APPS[id].exe).length, 1,
  'one descriptor for this original');
assert(!DESKTOP_APPS.some(([key]) => key === id), 'no deployed desktop entry');

// Each fault starts from the passing descriptor and must fail its intended check.
const faults = [
  ['omitted Help', a => { a.files = []; }, /complete original companion/],
  ['host case', a => { a.files[0].url = root + 'winrisk.hlp'; }, /complete original companion/],
  ['guest mapping', a => { a.files[0].vfsPath = 'C:\\WINRISK.HLP'; }, /complete original companion/],
  ['length', a => { a.files[0].size++; }, /complete original companion/],
  ['optional closure', a => { a.requiredFiles = false; }, /original Help is required/],
  ['EXE case', a => { a.exe = root + 'winrisk.exe'; }, /exact EXE host case/],
  ['EXE mapping', a => { a.exeGuestPath = 'C:\\WINRISK.EXE'; }, /explicit EXE guest mapping/],
  ['working directory', a => { a.workingDirectory = 'C:\\'; }, /colocated working directory/],
  ['guessed DLL', a => { a.files.push({ url: root + 'WIN87EM.DLL' }); }, /complete original companion/],
  ['OS override', a => { a.osVersion = '3.0'; }, /no guessed dependencies/],
  ['wrong edition', a => { a.name = 'Windows Risk 1.21'; }, /original identity/],
];
for (const [label, change, error] of faults) {
  const copy = JSON.parse(JSON.stringify(APPS[id]));
  change(copy);
  assert.throws(() => verify(copy), error, label);
}
console.log(`PASS original WinRisk 2.11 two-file registry closure, eager policy and ${faults.length} manifest faults (no runtime claim)`);
