#!/usr/bin/env node
'use strict';

// Apps whose top-level window does not fit a 640x480 desktop carry a
// `minDesktop` in lib/apps.js; without it the browser shell (desktop = page
// area) and `run.js --app=` (640x480) clamp or crop the window. The extents
// below are the window's right/bottom edge measured headless by
// tools/window-fit-sweep.js (scratch/runs/20261214T2445Z-win-fit), or the
// window size where the position was not part of the measurement. Each
// minDesktop must hold its extent; and every DESKTOP_APPS entry that is not
// listed here fitted 640x480 or changes the display mode (fullscreen).

const assert = require('assert');
const { APPS, DESKTOP_APPS } = require('../lib/apps');

const EXTENTS = {
  little_fighter_2: [820, 595],   // 800x575 at (20,20)
  freecell: [660, 500],           // 640x480 at (20,20)
  bricks: [668, 528],             // 648x508 at (20,20)
  peaks: [736, 396],              // 716x376 at (20,20)
  spelunky_classic: [966, 747],   // window size (docs/re-notes/spelunky-classic.md)
  spelunky_classic_hd: [808, 628],
  hyper_princess_pitch: [724, 554],
  retrobattle_gm5: [806, 627],    // GM5 runner centres it: window size
  castle_gm5: [486, 507],         // GM5 runner centres it: window size
};

const desktopIds = new Set(DESKTOP_APPS.map(r => r[0]));
for (const [id, [right, bottom]] of Object.entries(EXTENTS)) {
  const app = APPS[id];
  assert.ok(app, `${id}: not in the registry`);
  const min = app.minDesktop;
  assert.ok(min && min.w > 0 && min.h > 0, `${id}: no minDesktop for a ${right}x${bottom} window`);
  assert.ok(min.w >= right && min.h >= bottom,
    `${id}: minDesktop ${min.w}x${min.h} does not hold its ${right}x${bottom} window`);
}
for (const id of ['freecell', 'bricks', 'peaks', 'spelunky_classic']) {
  assert.ok(desktopIds.has(id), `${id}: expected on DESKTOP_APPS`);
}
// Postponed by the owner 2026-12-14: local candidates, minDesktop kept.
for (const id of ['little_fighter_2']) {
  assert.ok(!desktopIds.has(id), `${id}: postponed, expected off DESKTOP_APPS`);
}
console.log(`test-min-desktop-fit: ${Object.keys(EXTENTS).length} windows fit their minDesktop`);
