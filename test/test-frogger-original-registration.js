'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { APPS, LOCAL_CANDIDATE_APPS, DESKTOP_APPS, DEBUG_ONLY_APPS } = require('../lib/apps');
const fixture = require('../lib/frogger-original-demo-fixture.json');
const id = 'frogger_original_demo_installer';
const app = APPS[id];

// Test the production browser registry evaluation as well as Node's registry.
// Original media checks belong to the private run, never to the tracked suite.
const context = vm.createContext({ window: {} });
vm.runInContext(fs.readFileSync(require.resolve('../lib/apps'), 'utf8'), context);
assert.deepEqual(JSON.parse(JSON.stringify(context.window.wineApps.APPS[id])), app);
assert.equal(app.exe, fixture.wrapper.path);
assert.equal(app.exeGuestPath, 'C:\\FROGGER.EXE');
assert.equal(app.workingDirectory, 'C:\\');
assert.equal(app.localOnly, true);
assert.equal(app.requiredFiles, true);
assert.equal(app.spawnProcesses, true, 'real ordinary children, not trace-only success');
assert.deepEqual(app.files, [], 'only the genuine wrapper is mounted');
assert.deepEqual(Object.keys(app).sort(), [
  'exe', 'exeGuestPath', 'files', 'localOnly', 'name', 'requiredFiles',
  'spawnProcesses', 'workingDirectory',
].sort(), 'no INI/registry seeds, patches, renderer, clock or persistent install overrides');
assert.equal(LOCAL_CANDIDATE_APPS.filter(([key]) => key === id).length, 1);
assert(!DESKTOP_APPS.concat(DEBUG_ONLY_APPS).some(([key]) => key === id));
assert.equal(fixture.appId, id);
assert.equal(fixture.wrapper.bytes, 3808256);
assert.equal(fixture.wrapper.sha256, 'e86bd01c9b0a7424b07229835daab1ecae8a59eefeebed05232a8839f7e8cf8b');
assert.deepEqual(fixture.members.map(m => m.name), [
  'Frogdemo.exe', 'frogger.dat', 'FROGPSX.MWD', 'MRD3D08R.DLL', 'MRD3D16R.DLL', 'MRGLD16R.DLL',
]);
assert.equal(fixture.members.reduce((n, m) => n + m.bytes, 0), 5450280);
assert.equal(fixture.expandedBytes, 5450280);
for (const member of fixture.members) assert.match(member.sha256, /^[a-f0-9]{64}$/);

// Runs the actual selector initializer in public/local and normal/debug modes.
require('./test-desktop-selector-catalog');
console.log('PASS original Frogger: Node/browser registry equality, six-member inventory, LOCAL-only selector, genuine installer and dynamic children');
