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

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-snapshot-corpus-'));
const p = spawnSync(process.execPath, [path.join(__dirname, '..', 'tools', 'snapshot-corpus.js'),
  `--out=${out}`, '--timeout=240', `--only=${Object.keys(EXPECTED).join(',')}`],
  { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
process.stdout.write(p.stdout || '');
const rows = JSON.parse(fs.readFileSync(path.join(out, 'corpus.json'), 'utf8'));
const got = Object.fromEntries(rows.map(r => [r.id, r]));
const bad = [];
for (const [id, want] of Object.entries(EXPECTED)) {
  const r = got[id];
  if (!r) bad.push(`${id}: no result`);
  else if (r.status !== want) bad.push(`${id}: ${r.status} (want ${want}) ${r.detail}`);
}
assert.deepEqual(bad, [], `snapshot corpus verdicts changed (outputs in ${out})`);
fs.rmSync(out, { recursive: true, force: true });
console.log(`PASS snapshot VERIFY corpus: ${rows.length} rows`);
