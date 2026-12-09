#!/usr/bin/env node
'use strict';
// tl;dr: the snapshot VERIFY gate over the light corpus rows
// (tools/snapshot-corpus.js): boot->N->N+k must equal load(S@N)->N+k in
// memory hash, import crossings, host part digests and the final PNG, and
// save(load(S)) must equal S. Each row's expected verdict is pinned here; a
// row that changes verdict fails, naming the corpus tool's first difference.
// Heavy gameplay rows run on the bench box with --heavy, not here.

const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const EXPECTED = {
  sol: 'PASS', notepad: 'PASS', mspaint: 'PASS', skifree: 'PASS', taipei: 'PASS',
  'win16-sol': 'PASS', 'win16-winmine': 'PASS',
  'd3d-boids': 'PASS', 'd3d-twist': 'PASS', 'ddraw-donuts': 'PASS',
  'audio-winamp-mod': 'PASS', 'threads-smoke': 'PASS',
  'live-yield5-winamp': 'PASS', 'live-iowait-moorhuhn': 'PASS', 'live-resumable-moorhuhn2': 'PASS',
  'live-dirwatch-far': 'PASS', 'live-mapview-harness': 'PASS', 'live-mapview-harness-exit': 'PASS',
  'live-namedwait-harness': 'PASS', 'live-namedwait-harness-late': 'PASS',
};

// A row whose app media lives in the gitignored test/binaries tree (absent
// in CI and on fresh checkouts) cannot run; it is reported and left out, and
// every row whose files are here keeps its pinned verdict.
const ROOT = path.join(__dirname, '..');
const CORPUS = path.join(ROOT, 'tools', 'snapshot-corpus.js');
const { APPS } = require('../lib/apps');
const rowApp = Object.fromEntries(spawnSync(process.execPath, [CORPUS, '--list'], { encoding: 'utf8' }).stdout
  .split('\n').filter(Boolean).map(line => line.split(' ').slice(0, 2)));
const appFiles = app => {
  const a = APPS[app];
  assert(a, `snapshot corpus row names unknown app ${app}`);
  return [a.exe, ...(a.dlls || [])].filter(f => typeof f === 'string')
    .map(f => f.startsWith('test/') ? f : path.join('test', f));
};
const media = path.join('test', 'binaries') + path.sep;
const runnable = [];
for (const id of Object.keys(EXPECTED)) {
  assert(rowApp[id], `snapshot corpus has no row ${id}`);
  const missing = rowApp[id].startsWith('fixture:') ? []
    : appFiles(rowApp[id]).filter(f => !fs.existsSync(path.join(ROOT, f)));
  const untracked = missing.filter(f => path.normalize(f).startsWith(media));
  assert.deepEqual(missing, untracked, `${id}: missing files outside the gitignored media tree`);
  if (missing.length) console.log(`skip row ${id}: missing gitignored ${missing.join(', ')}`);
  else runnable.push(id);
}
if (!runnable.length) { console.log('SKIP  no snapshot corpus row has its app media here'); process.exit(0); }

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-snapshot-corpus-'));
const p = spawnSync(process.execPath, [CORPUS,
  `--out=${out}`, '--timeout=240', `--only=${runnable.join(',')}`],
  { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
process.stdout.write(p.stdout || '');
const rows = JSON.parse(fs.readFileSync(path.join(out, 'corpus.json'), 'utf8'));
const got = Object.fromEntries(rows.map(r => [r.id, r]));
const bad = [];
for (const id of runnable) {
  const want = EXPECTED[id];
  const r = got[id];
  if (!r) bad.push(`${id}: no result`);
  else if (r.status !== want) bad.push(`${id}: ${r.status} (want ${want}) ${r.detail}`);
}
assert.deepEqual(bad, [], `snapshot corpus verdicts changed (outputs in ${out})`);
fs.rmSync(out, { recursive: true, force: true });
console.log(`PASS snapshot VERIFY corpus: ${rows.length} rows`);
