#!/usr/bin/env node
'use strict';

// Print the file names for a DOS desktop app (lib/apps.js `dosApp(...)`),
// relative to the program's root:
// every file under the program's root except the exe itself and the
// documentation a program never opens (manuals, order forms, icons, PIFs).
//
//   node tools/toyvm/dos-app-files.js binaries/dos-games/keen1/game KEEN1.EXE [--recurse]
//
// The page cannot list a directory, so the registry names what to fetch. A
// file the program does open and this skipped shows up as "files missed" in
// tools/toyvm/dos-app-run.js.

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const SKIP = /\.(doc|txt|diz|ico|pif|frm|ans|md|pdf|htm|html|gif|jpg|zip)$|^documentation\/|^readme$/i;

const recurse = process.argv.includes('--recurse');
const [root, exe] = process.argv.slice(2).filter(a => !a.startsWith('--'));
if (!root || !exe) { console.error('usage: dos-app-files.js ROOT EXE'); process.exit(2); }
const base = path.join(ROOT, root);
const out = [];
(function walk(dir, rel) {
  for (const name of fs.readdirSync(dir).sort()) {
    if (name.startsWith('.')) continue;
    const full = path.join(dir, name), r = rel ? `${rel}/${name}` : name;
    // Subdirectories only on request: release archives carry editors,
    // translations and web pages the game itself never opens.
    if (fs.statSync(full).isDirectory()) { if (recurse && !SKIP.test(r + '/')) walk(full, r); continue; }
    if (SKIP.test(r) || r.toLowerCase() === exe.toLowerCase()) continue;
    out.push(r);
  }
})(base, '');
console.log(JSON.stringify(out).replace(/","/g, '", "'));
