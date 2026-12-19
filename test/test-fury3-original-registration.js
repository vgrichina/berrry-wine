'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { APPS, LOCAL_CANDIDATE_APPS, DESKTOP_APPS, DEBUG_ONLY_APPS } = require('../lib/apps');
const { mergeLocalManifestFiles, normalizeLazyFiles } = require('../lib/app-files');
const fixture = require('../lib/fury3-original-trial-fixture.json');
const id = 'fury3_original_trial', app = APPS[id];
const context = vm.createContext({ window: {} });
vm.runInContext(fs.readFileSync(require.resolve('../lib/apps'), 'utf8'), context);
assert.deepEqual(JSON.parse(JSON.stringify(context.window.wineApps.APPS[id])), app);
assert.equal(app.localOnly, true);
assert.equal(app.spawnProcesses, true);
assert.equal(app.requiredFiles, true);
assert.equal(app.exe, 'test/binaries/candidates/fury3_trial/FURY3X/FURY3X.EXE');
assert.equal(app.exeGuestPath, 'C:\\FURY3X\\FURY3X.EXE');
assert.equal(app.workingDirectory, 'C:\\FURY3X');
assert.equal(app.localFileManifest, 'lib/fury3-original-trial-fixture.json');
assert.deepEqual(app.files, []);
assert.deepEqual(Object.keys(app).sort(), ['name', 'localOnly', 'spawnProcesses', 'requiredFiles',
  'exe', 'exeGuestPath', 'workingDirectory', 'files', 'localFileManifest'].sort(),
'original defaults: no settings, registry, persistence, clock, renderer or snapshot override');
assert.equal(LOCAL_CANDIDATE_APPS.filter(([key]) => key === id).length, 1);
assert(!DESKTOP_APPS.concat(DEBUG_ONLY_APPS).some(([key]) => key === id));
assert.equal(fixture.appId, id);
assert.equal(fixture.archive.sha256, '79dffbf35711281a6ec006a7dcafff472825e2dbdee35de25b1f83871e21f28a');
const all = [fixture.exe, ...fixture.files];
assert.equal(all.length, 175);
assert.equal(fixture.fileCount, 175);
assert.equal(all.reduce((n, f) => n + f.size, 0), 9630595);
assert.equal(fixture.totalBytes, 9630595);
assert.equal(crypto.createHash('sha256').update(JSON.stringify(all)).digest('hex'),
  '1a85e0278d0c4bdad65a950420d545b10572a283484bd8fed0969f7182b56aa9',
  'complete exact original paths, sizes and media digests');
assert.equal(new Set(all.map(f => f.vfsPath.toLowerCase())).size, 175);
assert.equal(new Set(all.map(f => f.url.toLowerCase())).size, 175);
for (const f of all) {
  assert.match(f.sha256, /^[a-f0-9]{64}$/);
  assert.equal(f.vfsPath, 'C:\\' + f.url.split('/fury3_trial/')[1].replace(/\//g, '\\'));
}
assert(!fixture.files.some(f => f.vfsPath === app.exeGuestPath), 'main executable mounted once');

// Execute the actual CLI manifest reader with in-memory fixture IO, never
// reading private runs or requiring game media in the tracked test suite.
const cli = fs.readFileSync(require.resolve('./run'), 'utf8');
const source = cli.slice(cli.indexOf('const getAssetFiles ='), cli.indexOf('\nconst WASM_PATH ='));
assert(source.includes('mergeLocalManifestFiles'));
const sandbox = { APP_ENTRY: app, SKIP_INTRO: null, APP_ID: id, ASSET_ENTRY_ID: id,
  path, appAsset: p => p, require: p => { assert.equal(p, '../lib/app-files'); return { mergeLocalManifestFiles }; },
  fs: { readFileSync: p => { assert.equal(p, app.localFileManifest); return JSON.stringify(fixture); } } };
const loaded = vm.runInNewContext(source + '\ngetAssetFiles(APP_ENTRY)', sandbox);
const expected = fixture.files.map(f => ({ ...f, url: path.join('lib', f.url) }));
assert.deepEqual(JSON.parse(JSON.stringify(loaded)), expected);
// Browser URL resolution of the same manifest has exactly the CLI identities.
const base = new URL('http://127.0.0.1:8123/' + app.localFileManifest);
const browser = mergeLocalManifestFiles(app.files, fixture.files.map(f => ({ ...f,
  url: new URL(f.url, base).href })));
for (let i = 0; i < loaded.length; i++) {
  assert.equal(new URL(browser[i].url).pathname, '/' + loaded[i].url);
  assert.equal(browser[i].vfsPath, loaded[i].vfsPath);
}
const policy = normalizeLazyFiles(app, loaded);
assert.equal(policy.summary.eagerFiles, 174);
assert.equal(policy.summary.lazyFiles, 0);
assert.equal(policy.summary.unknownSizes, 0);
assert.equal(policy.summary.eagerBytes + fixture.exe.size, fixture.totalBytes);
require('./test-desktop-selector-catalog');
console.log('PASS Fury3 original: LOCAL selector, Node/browser registry, exact 175-file closure, CLI loading and browser URLs, default loading policy');
