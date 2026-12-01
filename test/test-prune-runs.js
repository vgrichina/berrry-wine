#!/usr/bin/env node
// tl;dr: ops/prune-runs.js with the owner policy (the args the work watchdog
// uses) keeps a run's last day in full; in older runs it keeps result.json,
// its headline screenshot, the run's newest image, saves, .wasm, small notes,
// git-tracked files and anything read again recently, and drops the rest of
// the frame list, unread bundles and logs. Runs on a temp git repo.
//   node test/test-prune-runs.js
'use strict';
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
const { RUN_PRUNE_ARGS } = require('../ops/work-watchdog.js');

const D = 86400000, now = Date.now();
const top = fs.mkdtempSync(path.join(os.tmpdir(), 'prune-runs-'));
const runs = path.join(top, 'scratch', 'runs');
const put = (rel, body, mtime, atime = mtime) => {
  const p = path.join(runs, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, body);
  fs.utimesSync(p, new Date(atime), new Date(mtime));
  return p;
};
const big = Buffer.alloc((1 << 20) + 10, 7);   // over the 1 MB small-text line
const old = now - 5 * D;

put('old/result.json', JSON.stringify({ screenshot: 'head.png', screenshots: ['f1.png', 'f2.png'], artifacts: ['bundle.gz', 'mod.wasm'] }), old);
put('old/head.png', 'h', old - 3600000);
put('old/f1.png', 'a', old);
put('old/f2.png', 'b', old + 3600000);          // the run's newest image
put('old/bundle.gz', 'z', old);                 // referenced artifact, never read again
put('old/used.gz', 'u', old, now - 3600000);    // read an hour ago
put('old/mod.wasm', 'w', old);
put('old/step.log', big, old);
put('old/game.sav', 's', old);
put('old/note.md', 'n', old);
put('old/tracked.bin', 't', old);
put('new/frame.png', 'p', now - 3600000);
put('new/x.gz', 'x', now - 3600000);

execFileSync('git', ['-C', top, 'init', '-q']);
execFileSync('git', ['-C', top, 'add', 'scratch/runs/old/tracked.bin']);

const out = execFileSync(process.execPath, [path.join(__dirname, '..', 'ops', 'prune-runs.js'), runs, ...RUN_PRUNE_ARGS, '--apply'], { encoding: 'utf8' });
const has = rel => fs.existsSync(path.join(runs, rel));
for (const rel of ['old/result.json', 'old/head.png', 'old/f2.png', 'old/used.gz', 'old/mod.wasm', 'old/game.sav',
  'old/note.md', 'old/tracked.bin', 'new/frame.png', 'new/x.gz']) assert.ok(has(rel), `kept ${rel}\n${out}`);
for (const rel of ['old/f1.png', 'old/bundle.gz', 'old/step.log']) assert.ok(!has(rel), `dropped ${rel}\n${out}`);
assert.match(out, /^DELETED 3 files/m);
fs.rmSync(top, { recursive: true, force: true });
console.log('PASS test-prune-runs');
