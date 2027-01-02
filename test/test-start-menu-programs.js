#!/usr/bin/env node
'use strict';

// Everything published is reachable from Start > Programs exactly once, and the
// desktop shows only a subset of it.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { APPS, DESKTOP_APPS, DESKTOP_ICONS, PROGRAM_GROUPS } = require('../lib/apps');

const published = DESKTOP_APPS.map(a => a[0]);
const seen = new Map();
for (const { title, ids } of PROGRAM_GROUPS) {
  assert(title && !/["\\\]]/.test(title), `folder title is usable in a selector: ${title}`);
  for (const id of ids) {
    assert(!seen.has(id), `${id} is in both "${seen.get(id)}" and "${title}"`);
    seen.set(id, title);
    assert(APPS[id], `${id} in "${title}" is a registered app`);
  }
}
assert.deepEqual(published.filter(id => !seen.has(id)), [], 'every published app has a Programs folder');
assert.deepEqual([...seen.keys()].filter(id => !published.includes(id)), [], 'folders list only published apps');
assert.deepEqual([...DESKTOP_ICONS].filter(id => !published.includes(id)), [], 'desktop icons are published apps');
assert(DESKTOP_ICONS.size < published.length, 'the desktop is a subset');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
assert(html.includes('DESKTOP_ICONS.has'), 'index.html filters the desktop by DESKTOP_ICONS');
assert(html.includes('wineStartMenu.install('), 'index.html installs the Programs folders');
console.log(`PASS start menu: ${published.length} programs in ${PROGRAM_GROUPS.length} folders, ${DESKTOP_ICONS.size} on the desktop`);
