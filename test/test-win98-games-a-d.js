'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {
  APPS, DESKTOP_APPS, LOCAL_CANDIDATE_APPS, DEBUG_ONLY_APPS,
} = require('../lib/apps');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const localIds = new Set(LOCAL_CANDIDATE_APPS.map(([id]) => id));
const publicIds = new Set(DESKTOP_APPS.map(([id]) => id));
const debugIds = new Set(DEBUG_ONLY_APPS.map(([id]) => id));
const expected = {
  age_of_wonders2_demo: ['AoW2.exe', 1059],
  curse_monkey_island_demo: ['COMI.EXE', 11],
  atomic_bomberman_june_demo: ['BM95DEMO.EXE', 172],
  broken_sword_demo: ['winsword.exe', 63],
  dungeon_keeper_demo: ['KEEPER95.EXE', 165],
  darkstone_demo: ['darkstonedemo.exe', 13],
  red_alert_95_demo: ['RA95.EXE', 8],
  die_by_the_sword_demo: ['dbts_demo.exe', 28],
  dark_colony_demo: ['dc.exe', 971],
  daytona_usa_deluxe_demo: ['DAYTONA USA Deluxe Demo WWW.exe', 702],
  blood2_demo: ['Client.exe', 97],
  disciples_demo: ['discipdm.exe', 174],
  atlantis_demo: ['ATLANTIS.EXE', 2916],
  dark_reign_demo: ['DKReign.exe', 255],
  colin_mcrae_rally_demo: ['GAME.EXE', 1990],
  avp_alien_demo: ['avp_alien_demo.exe', 29],
  descent3_demo: ['main.exe', 23],
  anno1602_demo: ['1602.exe', 455],
  driver_demo: ['game.exe', 152],
  cmr2_demo: ['CMR2Demo.exe', 219],
};

// Published from this archive to the public desktop by the owner's decision
// (Red Alert 95 demo, 2026-11-24, lib/apps.js and test/binaries/SOURCES.md);
// still exactly one list, and everything else below still holds.
const published = new Set(['red_alert_95_demo']);

let unverifiedManifests = 0;
for (const [id, [exeName, companionCount]] of Object.entries(expected)) {
  const app = APPS[id];
  assert(app, `${id} has an app registry entry`);
  if (published.has(id)) {
    assert(publicIds.has(id), `${id} is on the public desktop`);
    assert(!localIds.has(id), `${id} is not duplicated in the localhost list`);
  } else {
    assert(localIds.has(id), `${id} is available on localhost`);
    assert(!publicIds.has(id), `${id} is not deployed publicly`);
  }
  assert(!debugIds.has(id), `${id} is not duplicated in debug-only apps`);
  assert(app.requiredFiles, `${id} requires its complete resource tree`);
  assert(app.exe.startsWith('test/binaries/win98-games-a-d/'));
  assert(app.exe.endsWith('/' + exeName));
  assert(app.localFileManifest.endsWith('/.wine-assembly-browser.json'));
  assert(html.includes(`<option value="${id}">`),
    `${id} has a concrete debug-toolbar option`);

  const exe = path.join(root, app.exe);
  // The archive is gitignored local media (test/binaries/win98-games-a-d/).
  if (!fs.existsSync(exe)) { unverifiedManifests++; continue; }
  const manifestPath = path.join(root, app.localFileManifest);
  assert(fs.existsSync(manifestPath), `${id} browser manifest was generated`);
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.strictEqual(manifest.schemaVersion, 1);
  assert.strictEqual(manifest.files.length, companionCount);
  assert(!manifest.files.some(file => file.url === exeName),
    `${id} manifest does not fetch its executable twice`);
  for (const file of manifest.files) {
    assert(file.vfsPath.startsWith('c:\\'));
    assert(fs.existsSync(path.join(path.dirname(manifestPath), file.url)),
      `${id} manifest asset is missing: ${file.url}`);
  }
}

assert.deepStrictEqual(APPS.broken_sword_demo.dlls.map(file => path.basename(file)),
  ['smackw32.dll']);
assert.deepStrictEqual(APPS.die_by_the_sword_demo.dlls.map(file => path.basename(file)),
  ['rlapi.dll', 'SIMFORCE.dll'], 'Die by the Sword statically imports Rlapi.dll');
assert.strictEqual(APPS.broken_sword_demo.startupInput, undefined,
  'the working opening movie is not skipped automatically');
assert(APPS.broken_sword_demo.exe.includes('Broken_Sword_demo-SW/installed/'),
  'Broken Sword launches only the original installer output');
// The generated manifest sits beside the gitignored installed demo.
const brokenSwordManifestPath = path.join(root, APPS.broken_sword_demo.localFileManifest);
if (fs.existsSync(path.join(root, APPS.broken_sword_demo.exe))) {
  const brokenSwordManifest = JSON.parse(fs.readFileSync(brokenSwordManifestPath, 'utf8'));
  assert(brokenSwordManifest.files.some(file => file.url === '../SMACKSHI/INTRO.SMK'),
    'Broken Sword keeps the installed high-resolution movie media mounted');
  assert(brokenSwordManifest.files.some(file => file.url.startsWith('../MUSIC/')) &&
    brokenSwordManifest.files.some(file => file.url.startsWith('../SPEECH/')),
    'Broken Sword keeps the installed demo music and speech media mounted');
  assert(!brokenSwordManifest.files.some(file => /\.\.\/(DIRECTX|INSTALL)\//.test(file.url)),
    'Broken Sword does not mount installer or DirectX payloads for gameplay');
}
assert.deepStrictEqual(APPS.broken_sword_demo.touchControls, {},
  'the mouse-driven game exposes mobile Fit/Fill without fake game buttons');
assert.deepStrictEqual(APPS.dungeon_keeper_demo.dlls.map(file => path.basename(file)),
  ['MSS32.DLL', 'WSND7R.DLL', 'SMACKW32.DLL']);
assert(APPS.dungeon_keeper_demo.exe.includes(
  'Dungeon Keeper Demo-SWonly/installed/'),
  'Dungeon Keeper launches only the original installer output');
assert(APPS.darkstone_demo.exe.includes('DarkstoneDemo-D3D/installed/'),
  'Darkstone launches only the original installer output');
assert.strictEqual(APPS.atomic_bomberman_june_demo.touchControls.dpad.ways, 4);
assert.deepStrictEqual(APPS.atomic_bomberman_june_demo.touchControls.buttons,
  [{ vk: 0x20, label: 'Bomb', pos: 'br' }, { vk: 0x1B, label: 'Esc', pos: 'tl' }]);
// The June demo's expiry is a calendar pin, not a patch to the binary.
assert.strictEqual(APPS.atomic_bomberman_june_demo.wallClock, '1997-07-01T12:00:00Z');

console.log(`PASS  ${Object.keys(expected).length} Archive.org Windows 98 demos are reproducible local apps` +
  (unverifiedManifests ? ` (${unverifiedManifests} generated manifests not checked: ` +
    'gitignored test/binaries/win98-games-a-d/ media not on this box)' : ''));
