'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { APPS, LOCAL_CANDIDATE_APPS, DESKTOP_APPS, DEBUG_ONLY_APPS } = require('../lib/apps');
const { neverPublish, desktopAssetPaths } = require('../tools/deploy-berrry');
const { SOURCE, verifySource, validateInstallFiles, prepare } = require('../tools/prepare-dune2000');
const root = path.resolve(__dirname, '..');
const app = APPS.dune2000_de;
assert(app && app.exe.endsWith('/installed/DUNE/DUNE2000.EXE'));
assert(LOCAL_CANDIDATE_APPS.some(([id]) => id === 'dune2000_de'));
assert(!DESKTOP_APPS.some(([id]) => id === 'dune2000_de'));
assert(!DEBUG_ONLY_APPS.some(([id]) => id === 'dune2000_de'));
assert.deepEqual(LOCAL_CANDIDATE_APPS.filter(([id]) => id === 'dune2000_de').map(([, label]) => label),
  ['Dune 2000 (German retail, own ISO)']);
assert.deepEqual(app.files, []);
assert.equal(app.requiredFiles, true);
assert.deepEqual(app.cdAudio, {
  cue: 'test/binaries/candidates/dune2000-de/cd/Dune2000.cue', drive: 'D', volumeLabel: 'DUNE2000',
});
assert(fs.readFileSync(path.join(root, 'index.html'), 'utf8').includes('<option value="dune2000_de">'));
const candidate = JSON.parse(fs.readFileSync(path.join(root, 'test/candidate-corpus/manifest.json')))
  .candidates.find(c => c.id === 'dune2000-de');
assert(candidate.localOnly && candidate.packages.length === 0);
assert.match(candidate.kind, /retail/);
assert.match(candidate.version, /German/);
assert.deepEqual(candidate.executables, ['installed/DUNE/DUNE2000.EXE', 'installed/DUNE/DUNE2000.DAT']);
assert.match(candidate.manual, /node tools\/prepare-dune2000\.js --iso=PATH/);
assert.equal(candidate.sourcePage, SOURCE.sourcePage);
assert.equal(candidate.manualMedia.length, 1);
assert.equal(candidate.manualMedia[0].sha1, SOURCE.sha1);
assert.equal(candidate.manualMedia[0].size, SOURCE.size);
for (const file of [app.exe, app.dlls[0], app.localFileManifest, app.cdAudio.cue,
  'binaries/candidates/dune2000-de/cd/Dune2000.iso',
  'TEST/BINARIES/CANDIDATES/DUNE2000-DE/installed/DUNE/DUNE2000.DAT']) {
  assert(neverPublish(file), 'retail asset refused: ' + file);
}
const deployed = [...desktopAssetPaths()];
assert(!deployed.some(file => /dune2000-de/i.test(file)));
// Rome's original promotional slideshow remains local too; its registration
// must never turn this retail intake into a public or playable-game claim.
assert(!DESKTOP_APPS.some(([id]) => id === 'dos_rome_demo'));
assert(!deployed.some(file => /dos-games\/rome-demo/i.test(file)));
for (const file of [APPS.dos_rome_demo.exe, ...APPS.dos_rome_demo.files.map(f => typeof f === 'string' ? f : f.url),
  'test/binaries/dos-games/rome-demo/ROMEDEMO.ZIP',
  './BINARIES/DOS-GAMES/ROME-DEMO/game/ISOVGA.EXE']) {
  assert(neverPublish(file), 'local original slideshow asset refused: ' + file);
}
assert.equal(execFileSync('git', ['ls-files', '--', 'test/binaries/candidates/dune2000-de'],
  { cwd: root, encoding: 'utf8' }).trim(), '', 'no retail media tracked');
verifySource(SOURCE.size, SOURCE.sha1);
assert.throws(() => verifySource(SOURCE.size + 1, SOURCE.sha1), /unsupported disc/);
assert.throws(() => verifySource(SOURCE.size, '0'.repeat(40)), /unsupported disc/);
const original = ['DUNE\\DUNE2000.EXE', 'DUNE\\DUNE2000.DAT', 'DUNE\\MSS32.DLL']
  .map((file, i) => ({ path: file, size: 1, offset: 255 + i, csize: 1 }));
assert.equal(validateInstallFiles(original, 1024), 3);
for (const bad of ['DUNE\\..\\escape', '/DUNE/x', 'DUNE\\C:x', 'DUNE\\x\0y', 'OTHER\\x']) {
  assert.throws(() => validateInstallFiles([{ ...original[0], path: bad }, ...original.slice(1)], 1024));
}
assert.throws(() => validateInstallFiles([...original, { ...original[0], path: 'DUNE\\dune2000.exe' }], 1024), /duplicate/);
assert.throws(() => validateInstallFiles(original.slice(1), 1024), /missing original/);
assert.throws(() => validateInstallFiles([{ ...original[0], offset: 1024 }, ...original.slice(1)], 1024), /extent/);
assert.throws(() => validateInstallFiles(original.map(f => ({ ...f, size: 64 * 1024 ** 2 })), 1024), /budget/);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-dune2000-test-'));
try {
  const iso = path.join(temp, 'wrong.iso'); fs.writeFileSync(iso, 'authored invalid disc');
  const fresh = path.join(temp, 'not-created', 'fixture');
  assert.throws(() => prepare(iso, fresh), /unexpected ISO size/);
  assert(!fs.existsSync(path.dirname(fresh)), 'reject wrong media before writing a fixture');
  const existing = path.join(temp, 'existing'); fs.mkdirSync(existing);
  fs.writeFileSync(path.join(existing, 'owner.txt'), 'preserve');
  assert.throws(() => prepare(iso, existing), /output exists/);
  assert.equal(fs.readFileSync(path.join(existing, 'owner.txt'), 'utf8'), 'preserve');
  const dangling = path.join(temp, 'dangling'); fs.symlinkSync(path.join(temp, 'absent'), dangling);
  assert.throws(() => prepare(iso, dangling), /output exists/);
  assert(fs.lstatSync(dangling).isSymbolicLink());
  const help = execFileSync(process.execPath, [path.join(root, 'tools/prepare-dune2000.js'), '--help'], { encoding: 'utf8', cwd: temp });
  assert(help.includes('--iso=PATH'));
} finally { fs.rmSync(temp, { recursive: true, force: true }); }
console.log('PASS Dune 2000 local corpus, source identity, preparation refusals and deploy exclusions');
