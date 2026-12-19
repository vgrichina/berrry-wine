'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { APPS, DESKTOP_APPS } = require('../lib/apps');
const { dosLaunchSpec } = require('../lib/dos-app');
const root = path.resolve(__dirname, '..');
const dos = dosLaunchSpec(APPS.dos_quake);
const pak = dos.files.find(f => f.name.toUpperCase() === 'ID1/PAK0.PAK');
assert(pak, 'DOS must mount the shareware PAK');
for (const id of ['winquake_shareware', 'glquake_shareware']) {
  const app = APPS[id];
  assert.equal(app.requiredFiles, true);
  assert.equal(path.win32.dirname(app.exeGuestPath).toLowerCase(), app.workingDirectory.toLowerCase());
  assert.equal(app.workingDirectory.toLowerCase(), 'c:\\quake');
  assert(!DESKTOP_APPS.some(row => row[0] === id), 'local registrations must not publish desktop entries');
}
const manifestPath = APPS.winquake_shareware.localFileManifest;
assert.equal(manifestPath, APPS.glquake_shareware.localFileManifest);
if (fs.existsSync(path.join(root, manifestPath))) {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, manifestPath)));
  const manifestRoot = path.dirname(manifestPath);
  const shared = manifest.files.filter(f => /pak\d\.pak$/i.test(f.url));
  assert.equal(shared.length, 1, 'no retail or alternate game PAK');
  assert.equal(fs.realpathSync(path.join(root, manifestRoot, shared[0].url)), fs.realpathSync(path.join(root, pak.url)), 'both registries must read the one physical PAK');
  assert.equal(path.win32.normalize(shared[0].vfsPath).toLowerCase(), 'c:\\quake\\id1\\pak0.pak');
  for (const name of ['PMPRO16.DLL', 'PMPRO32.DLL', 'WDIR16.DLL', 'WDIR32.DLL', 'WDIRNOP.COM', 'WDIRNOP.PIF', 'SLICNSE.TXT', 'WQREADME.TXT', 'GLQNOTES.TXT']) {
    assert(manifest.files.some(f => f.url.endsWith('/' + name)), name + ' missing');
  }
  assert(!manifest.files.some(f => /\/OPENGL32\.DLL$/i.test(f.url)), 'GLQNOTES requires system OpenGL on non-3dfx');
  const bytes = fs.readFileSync(path.join(root, pak.url));
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), '35a9c55e5e5a284a159ad2a62e0e8def23d829561fe2f54eb402dbc0a9a946af');
} else console.log('SKIP optional original media audit: recover Quake packages using the family notes');
console.log('PASS Quake family registry, shared mount and original companion closure');
