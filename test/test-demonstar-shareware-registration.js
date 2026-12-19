'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { APPS, LOCAL_CANDIDATE_APPS, DESKTOP_APPS, DEBUG_ONLY_APPS } = require('../lib/apps');
const { mergeLocalManifestFiles, normalizeLazyFiles } = require('../lib/app-files');
const manifest = require('../lib/demonstar-shareware-files.json');
const recovery = require('../tools/recover-demonstar-shareware.cjs');
const id = 'demonstar_shareware', app = APPS[id];
const browser = { window: {} };
vm.runInNewContext(fs.readFileSync(require.resolve('../lib/apps'), 'utf8'), browser);
assert.deepEqual(JSON.parse(JSON.stringify(browser.window.wineApps.APPS[id])), app);
assert.equal(app.localOnly, true);
assert.equal(app.spawnProcesses, true);
assert.equal(app.requiredFiles, true);
assert.equal(app.exeGuestPath, 'C:\\Program Files\\DemonStar_Shareware\\ds.exe');
assert.equal(app.workingDirectory, 'C:\\Program Files\\DemonStar_Shareware');
assert.equal(path.normalize(path.join('lib', manifest.exe.url)), path.normalize(app.exe));
assert.deepEqual(Object.keys(app).sort(), ['name','localOnly','exe','exeGuestPath','workingDirectory',
  'localFileManifest','files','requiredFiles','spawnProcesses'].sort(), 'ordinary defaults, no trial/settings overrides');
assert.equal(LOCAL_CANDIDATE_APPS.filter(([key]) => key === id).length, 1);
assert(!DESKTOP_APPS.concat(DEBUG_ONLY_APPS).some(([key]) => key === id));
const rows = [manifest.exe, ...manifest.files];
assert.equal(manifest.fileCount, 17);
assert.equal(rows.length, 17);
assert.equal(rows.reduce((n, r) => n + r.size, 0), manifest.totalBytes);
assert.equal(new Set(rows.map(r => r.vfsPath.toLowerCase())).size, 17);
assert.deepEqual(rows.map(r => path.basename(recovery.relative(r))).sort(), [
  'demon1.ifr','ds.exe','dstar.hlp','game.glb','game1.glb','game3.glb','games.url','ifc22.dll',
  'music.glb','order.url','player1.bmp','player2.bmp','readme.txt','sounds.glb','support.url',
  'unins000.dat','unins000.exe'].sort());
assert.equal(manifest.exe.sha256, 'b96060ea2e834cc572ce20cb930b135aa0237f9d4f72fdf0f057bb0aa25fea12');
assert.equal(manifest.installer.sha256, 'ce1d60a633211c29bf248af5e487073102f7ee3df0cf9e06d3d7288752e26337');
for (const row of rows) {
  assert.match(row.sha256, /^[a-f0-9]{64}$/);
  assert.equal(row.vfsPath, 'c:\\' + recovery.relative(row).split(path.sep).join('\\'));
  assert.equal(path.normalize(path.join('lib', row.url)), path.join('test/binaries/candidates/demonstar-shareware-404/installed', recovery.relative(row)));
}
for (const value of ['c:\\program files\\demonstar_shareware\\..','c:\\other\\ds.exe','c:\\program files\\demonstar_shareware\\x\\ds.exe'])
  assert.throws(() => recovery.relative({vfsPath:value}), /unsafe/);
// Execute production CLI manifest loading with authored IO, without private evidence or game media.
const cli = fs.readFileSync(require.resolve('./run'), 'utf8');
const source = cli.slice(cli.indexOf('const getAssetFiles ='), cli.indexOf('\nconst WASM_PATH ='));
const sandbox = { APP_ENTRY:app, SKIP_INTRO:null, APP_ID:id, ASSET_ENTRY_ID:id, path,
  appAsset:p=>p, require:p=>{assert.equal(p,'../lib/app-files');return {mergeLocalManifestFiles};},
  fs:{readFileSync:p=>{assert.equal(p,app.localFileManifest);return JSON.stringify(manifest);}} };
const loaded = vm.runInNewContext(source+'\ngetAssetFiles(APP_ENTRY)',sandbox);
assert.equal(loaded.length, 16);
const base = new URL('http://127.0.0.1:8123/'+app.localFileManifest);
const web = mergeLocalManifestFiles(app.files, manifest.files.map(r=>({...r,url:new URL(r.url,base).href})));
for (let i=0;i<loaded.length;i++) {
  assert.equal(new URL(web[i].url).pathname, '/'+loaded[i].url.replace(/ /g,'%20'));
  assert.equal(web[i].vfsPath, loaded[i].vfsPath);
}
const policy=normalizeLazyFiles(app,loaded);
assert.equal(policy.summary.eagerFiles,3);
assert.equal(policy.summary.lazyFiles,13);
assert.equal(policy.summary.unknownSizes,0);
assert.equal(policy.summary.eagerBytes+policy.summary.lazyBytes+manifest.exe.size,manifest.totalBytes);
// Hash the complete closure, including installer-generated uninstall files.
assert.equal(crypto.createHash('sha256').update(JSON.stringify(rows)).digest('hex'), '596490e98ccc921de648b023bb4ecb61f4d2e1e86884a84c4275da32aa641602');
require('./test-desktop-selector-catalog');
console.log('PASS DemonStar: local-only Node/browser registry, complete normal-installed 17-file paths/hashes, CLI/web loading, default lazy policy, safe recovery paths');
