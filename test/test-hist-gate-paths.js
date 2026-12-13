'use strict';
// --hist-gate-paths smoke: a short Solitaire run with the thread-0 block
// histogram writes the hot-gate path markers into the edge table
// ({ffffffff -> eip} = one hot-table bump, {fffffffe -> eip} = one µop exit
// landing), the window's halvings, and tools/uop-census.js reads them back
// into its "hot gate over the window" split. Needs a build (tools/build.sh).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hist-gate-paths-'));
const json = path.join(dir, 'sol.json');
const log = path.join(dir, 'sol.log');
const out = execFileSync(process.execPath, [path.join(root, 'test/run.js'), '--app=sol', '--no-build',
  '--quiet-api', '--quiet-blocks', '--max-batches=320', '--max-seconds=60', '--uop-census',
  '--handler-hist-thread=0', '--handler-hist-start=100', '--handler-hist-stop=300',
  `--hist-json=${json}`, '--hist-json-blocks=0', '--hist-gate-paths'],
  { cwd: root, encoding: 'utf8', maxBuffer: 256 << 20, timeout: 120000 });
fs.writeFileSync(log, out);

const h = JSON.parse(fs.readFileSync(json, 'utf8'));
assert.ok(h.gate && Number.isInteger(h.gate.halvings), 'JSON carries gate.halvings for the window');
assert.ok(Array.isArray(h.edges) && h.edges.length > 0, 'edge table written');
const bumps = h.edges.filter(e => e[0] === 'ffffffff').reduce((s, e) => s + e[2], 0);
const exits = h.edges.filter(e => e[0] === 'fffffffe').reduce((s, e) => s + e[2], 0);
assert.ok(bumps > 0, 'hot-table bump markers recorded');
assert.ok(exits <= h.tierEnters, 'no more exit landings than µop enters');
const hits = new Map(h.blocks.map(b => [b[0], b[1]]));
for (const e of h.edges.filter(x => x[0] === 'ffffffff' && hits.has(x[1])))
  assert.ok(e[2] <= hits.get(e[1]) + 1, `bumps of ${e[1]} do not exceed its threaded entries`);

const census = execFileSync(process.execPath, [path.join(root, 'tools/uop-census.js'), log, `--hist=${json}`],
  { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20 });
assert.match(census, /hot gate over the window: \d+ halvings, \d+ bumps/);
assert.match(census, /no-verdict blocks by bump rate/);
console.log(`ok hist-gate-paths: ${bumps} bumps, ${exits} exit landings, ${h.gate.halvings} halvings`);
