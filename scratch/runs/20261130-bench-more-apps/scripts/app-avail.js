#!/usr/bin/env node
'use strict';
// tl;dr: list registered app ids (lib/apps.js APPS + LOCAL_CANDIDATE_APPS)
// whose id or name matches a regex, with whether the exe exists locally.
//   node app-avail.js REGEX
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '../../../..');
const W = require(path.join(ROOT, 'lib/apps.js'));
const re = new RegExp(process.argv[2] || '.', 'i');
const all = [];
for (const k of ['APPS', 'LOCAL_CANDIDATE_APPS', 'DEBUG_ONLY_APPS']) {
  const v = W[k]; if (!v) continue;
  const list = Array.isArray(v) ? v : Object.entries(v).map(([id, a]) => ({ id, ...a }));
  for (const a of list) all.push({ src: k, ...a });
}
for (const a of all) {
  const id = a.id || a.key; const name = a.name || a.title || '';
  if (!re.test(id) && !re.test(name)) continue;
  const exe = a.exe || a.path || a.url || '';
  const p = exe ? path.join(ROOT, exe.replace(/^binaries\//, 'test/binaries/')) : '';
  console.log(`${a.src.padEnd(22)} ${String(id).padEnd(32)} ${fs.existsSync(p) ? 'OK ' : '-- '} ${name.slice(0, 40).padEnd(40)} ${exe}`);
}
