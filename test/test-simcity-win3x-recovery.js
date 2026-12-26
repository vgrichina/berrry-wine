'use strict';
const assert = require('node:assert/strict');
const {validatePackages, verify, recover} = require('../tools/fetch-simcity-win3x');
const candidate = require('./candidate-corpus/manifest.json').candidates.find(row => row.id === 'simcity-classic-win3x');
const {APPS, LOCAL_CANDIDATE_APPS, DESKTOP_APPS} = require('../lib/apps');
const clone = () => structuredClone(candidate.packages);
assert.equal(validatePackages(candidate.packages).length, 43);
for (const mutate of [
  rows => rows.pop(),
  rows => rows[0].url = 'https://archive.org/download/scwin30/SCWIN30.ZIP',
  rows => rows[0].url = 'https://archive.org/download/scwin30/SCWIN30.ZIP/WIN16APP%2FSIMCITYW%2FSOUND%2FSCWMUSIC.TSF',
  rows => rows[0].url = rows[0].url.replace('archive.org', 'example.com'),
  rows => rows[0].type = 'archive',
  rows => rows[0].destination = '../SCW.EXE',
  rows => rows[0].sha256 = 'unverified',
  rows => rows[0].size = -1,
  rows => rows[1] = rows[0],
]) {const rows = clone(); mutate(rows); assert.throws(() => validatePackages(rows));}
assert.throws(() => verify(candidate.packages[0], Buffer.alloc(1)), /byte count/);
assert.throws(() => verify(candidate.packages[0], Buffer.alloc(candidate.packages[0].size)), /SHA-256/);
const app = APPS.simcity_win3x;
assert(app && LOCAL_CANDIDATE_APPS.some(row => row[0] === 'simcity_win3x'));
assert(!DESKTOP_APPS.some(row => row[0] === 'simcity_win3x'));
assert.equal(app.files.length, 42);
const registered = new Set([app.exe, ...app.files.map(row => row.url)]);
for (const row of candidate.packages) assert(registered.has('test/binaries/candidates/simcity-classic-win3x/' + row.destination));
assert(![...registered].some(row => /SCWMUSIC/i.test(row)));
assert.deepEqual(app.win16Modules, ['RMTOOLS']);
assert(app.startupIni.some(row => row.key === 'Music' && row.value === 'No'));
assert.equal(app.requiredFiles, true);
assert.equal(app.persistStore, 'indexeddb');
// Exercise the real recovery path without retrieving or writing original media.
(async () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const crypto = require('node:crypto'), directory = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-scw-recovery-'));
  try {
    const packages = clone(), data = Buffer.alloc(packages[0].size);
    packages[0].sha256 = crypto.createHash('sha256').update(data).digest('hex');
    let retrievals = 0;
    await assert.rejects(recover({directory, packages, retrieve: async () => {retrievals++; return data;},
      readFree: () => 6000000000 + data.length - 1}), /6 GB disk floor/);
    assert.equal(retrievals, 1);
    assert.deepEqual(fs.readdirSync(directory), [], 'floor refusal happens before file creation');
  } finally {fs.rmSync(directory, {recursive: true, force: true});}
  console.log('PASS SimCity individual-member recovery restrictions, hashes, 6 GB write guard and local nonmusic registration');
})().catch(error => {console.error(error); process.exitCode = 1;});
