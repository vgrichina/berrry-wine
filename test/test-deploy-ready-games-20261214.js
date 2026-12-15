#!/usr/bin/env node
'use strict';

// The seven games the 2026-12-14 M1 Chrome Threads fps sweep found ready
// (scratch/runs/20261214T2040Z-fps-sweep) went on the public desktop by the
// owner's decision. For each: on the desktop and on no other list, an icon,
// an owner-approved payload root, and a deploy that ships every file the
// registry mounts and nothing else from its candidate directory.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { DESKTOP_APPS, LOCAL_CANDIDATE_APPS, DEBUG_ONLY_APPS, APPS, appFileUrl } =
  require('../lib/apps');
const { desktopAssetPaths, PUBLISHABLE_OUTSIDE_BINARIES } = require('../tools/deploy-berrry');
const iconManifest = require('../lib/app-icon-manifest.json');

const ROOT = path.join(__dirname, '..');
const C = 'test/binaries/candidates/';
const GAMES = [
  ['captain_claw_demo', C + 'captain-claw-demo/installed/', C + 'captain-claw-demo/'],
  ['spelunky_classic', C + 'spelunky-classic/extracted/', C + 'spelunky-classic/'],
  ['elasto_mania_sw', C + 'elasto-mania-sw/', C + 'elasto-mania-sw/'],
  ['cave_story', C + 'cave-story/', C + 'cave-story/'],
  ['icy_tower', C + 'icy-tower/installed/', C + 'icy-tower/'],
  ['deus_ex_demo', C + 'deus-ex-demo/installed/', C + 'deus-ex-demo/'],
  ['little_fighter_2', C + 'little-fighter-2-installer/installed/', C + 'little-fighter-2-installer/'],
];

// Spelunky Classic's window (966x747) does not fit 640x480: both hosts start
// it on a 1024x768 desktop (lib/apps.js minDesktop).
assert.deepStrictEqual(APPS.spelunky_classic.minDesktop, { w: 1024, h: 768 });
assert.deepStrictEqual(APPS.spelunky_classic_hd.minDesktop, { w: 1024, h: 768 });

const deployed = fs.existsSync(path.join(ROOT, C)) ? desktopAssetPaths() : null;
let checked = 0;
for (const [id, root, dir] of GAMES) {
  const app = APPS[id];
  assert(app, `${id} has an app manifest`);
  assert(DESKTOP_APPS.some(([name]) => name === id), `${id} is on the desktop`);
  assert(!LOCAL_CANDIDATE_APPS.some(([name]) => name === id) &&
    !DEBUG_ONLY_APPS.some(([name]) => name === id), `${id} is listed once`);
  const [, title] = DESKTOP_APPS.find(([name]) => name === id);
  assert(!/experimental/i.test(title), `${id} desktop title has no experimental label`);
  assert(PUBLISHABLE_OUTSIDE_BINARIES.includes(root), `${id} payload root is owner-approved`);
  assert(app.exe.startsWith(root), `${id} exe lives under the approved root`);

  if (!deployed || !fs.existsSync(path.join(ROOT, app.exe))) {
    console.log(`SKIP  ${id} assets are not installed in this tree`);
    continue;
  }
  assert(iconManifest.icons.includes(id), `${id} has a desktop icon`);
  assert(fs.existsSync(path.join(ROOT, 'icons', 'apps', `${id}.png`)), `${id} icon PNG`);
  const mounted = new Set([app.exe, ...(app.dlls || []).filter(d => d.includes('/')),
    ...(app.files || []).map(appFileUrl)]);
  if (app.localFileManifest) {
    mounted.add(app.localFileManifest);
    const mdir = path.posix.dirname(app.localFileManifest);
    const m = JSON.parse(fs.readFileSync(path.join(ROOT, app.localFileManifest), 'utf8'));
    for (const f of m.files || []) mounted.add(path.posix.normalize(path.posix.join(mdir, f.url)));
  }
  for (const file of mounted) {
    // Our own first-launch configs (e.g. lib/deusex-modern-controls.ini) are
    // repo files, not game payload; deploy ships lib/*.ini and lib/*.txt.
    // They ship as site text (tools/deploy-berrry.js shipsAsSiteText), not in
    // the payload set below, so check they exist instead.
    if (/^lib\/[^/]+\.(ini|txt)$/.test(file)) {
      assert(fs.existsSync(path.join(ROOT, file)), `${id} mounts missing ${file}`);
      continue;
    }
    assert(file.startsWith(root), `${id} mounts ${file} outside its approved root`);
    assert(deployed.has(file), `deploy is missing ${file}`);
  }
  const extra = [...deployed].filter(p => p.startsWith(dir) && !mounted.has(p));
  assert.deepStrictEqual(extra, [], `deploy ships ${id} files the game does not mount`);
  checked++;
  console.log(`PASS  ${id}: ${mounted.size} assets ship`);
}
console.log(`PASS  ${GAMES.length} ready games on the desktop (${checked} with assets checked)`);
