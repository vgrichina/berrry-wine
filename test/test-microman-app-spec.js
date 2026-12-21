'use strict';

// Original archive inventory, independent of ignored media and run artifacts.
// These checks prepare a launch descriptor; they do not execute the game.
const assert = require('assert');
const { APPS, DESKTOP_APPS } = require('../lib/apps');
const { normalizeLazyFiles } = require('../lib/app-files');
const app = APPS.microman_original_shareware;
assert(app, 'original MicroMan shareware is registered');
assert.strictEqual(app.name, 'The Adventures of MicroMan - Adventure 1: Crazy Computers 1.0 Shareware');
assert.strictEqual(app.localOnly, true);
assert.strictEqual(app.requiredFiles, true, 'all original companions are required');
const root = 'binaries/shareware/microman-original-10/';
const guest = 'C:\\MICRO1\\';
assert.strictEqual(app.exe, root + 'MICRO1.EXE');
assert.strictEqual(app.exeGuestPath, guest + 'MICRO1.EXE');
assert.strictEqual(app.workingDirectory, 'C:\\MICRO1');
const inventory = [
  ['MICRO1.EXE', 388096], ['MICRO1.IMG', 252124], ['MICRO1.PG1', 15826],
  ['MICRO1.PG2', 53100], ['MICRO1.RMP', 69126], ['MICRO1.TXT', 11002],
  ['MICRO1.WAV', 32318], ['README.TXT', 2819], ['REGISTER.TXT', 1820],
];
assert.strictEqual(inventory.reduce((sum, [, size]) => sum + size, 0), 826231);
assert.deepStrictEqual(app.files, inventory.slice(1).map(([name, size]) => ({
  url: root + name, vfsPath: guest + name, size,
})), 'exact case, lengths and colocated guest paths for every original companion');
const allNames = [app.exe, ...app.files.map(f => f.url)].map(url => url.slice(root.length));
assert.deepStrictEqual(allNames, inventory.map(([name]) => name), 'closed nine-file distribution');
assert.strictEqual(new Set(allNames.map(n => n.toLowerCase())).size, 9);
assert.deepStrictEqual(Object.keys(app).sort(), [
  'name', 'localOnly', 'exe', 'exeGuestPath', 'workingDirectory', 'requiredFiles', 'files',
].sort(), 'direct-copy descriptor has no guessed DLLs, OS overrides, seeds or runtime controls');
assert.strictEqual(Object.values(APPS).filter(a => a.exe === app.exe).length, 1);
assert(!DESKTOP_APPS.some(([id]) => id === 'microman_original_shareware'), 'no deployed desktop claim');
const policy = normalizeLazyFiles(app, app.files, { isWin16: true });
assert(policy.files.every(f => !f.httpRange && !['lazy', 'background'].includes(f.loadMode)),
  'original small companions load eagerly for synchronous Win16 reads');
console.log('PASS original MicroMan shareware identity, nine-file case/size/path closure and eager policy (no runtime claim)');
