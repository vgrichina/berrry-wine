#!/usr/bin/env node
// snapshot-census.js -- where is each snapshot-relevant host state live?
//
//   tl;dr
//   node tools/snapshot-census.js --out=DIR --apps=a,b[,..] [--batches=N]
//        [--timeout=S] [-- <extra run.js args>]
//   per app: test/run.js --app=<app> --max-batches=N --snapshot-census=FILE
//   (one line per loop top: refusal or -, and the live host state the parts
//   save as data), then DIR/census.json: per app, each distinct refusal and
//   live note with its first batch, last batch and count. Use it to pick the
//   exact batch a snapshot-corpus row saves at (with --expect-live).
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const argv = process.argv.slice(2);
const dash = argv.indexOf('--');
const own = dash < 0 ? argv : argv.slice(0, dash);
const extra = dash < 0 ? [] : argv.slice(dash + 1);
const opt = (n, d) => { const a = own.find(x => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
const out = opt('out', null), apps = (opt('apps', '') || '').split(',').filter(Boolean);
const batches = +opt('batches', '300'), timeoutS = +opt('timeout', '120');
if (!out || !apps.length) {
  console.error('usage: snapshot-census.js --out=DIR --apps=a,b [--batches=N] [--timeout=S] [-- run.js args]');
  process.exit(2);
}
fs.mkdirSync(out, { recursive: true });
const result = {};
for (const app of apps) {
  const tsv = path.join(out, `${app}.tsv`), log = path.join(out, `${app}.log`);
  fs.rmSync(tsv, { force: true });
  const r = spawnSync(process.execPath, [path.join(ROOT, 'test', 'run.js'), '--no-build', '--quiet-api',
    `--app=${app}`, `--max-batches=${batches}`, `--snapshot-census=${tsv}`, ...extra],
  { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 30, timeout: timeoutS * 1000 });
  fs.writeFileSync(log, (r.stdout || '') + (r.stderr || ''));
  const states = new Map();
  const note = (kind, text, batch) => {
    const key = `${kind}\t${text}`;
    const s = states.get(key) || { kind, text, first: batch, last: batch, count: 0 };
    s.last = batch; s.count++;
    states.set(key, s);
  };
  let lines = [];
  try { lines = fs.readFileSync(tsv, 'utf8').split('\n').filter(Boolean); } catch (_) {}
  for (const line of lines) {
    const [b, refusal, live] = line.split('\t');
    if (refusal && refusal !== '-') note('refuse', refusal, +b);
    for (const l of (live || '').split('; ').filter(Boolean)) note('live', l, +b);
  }
  result[app] = { exit: r.status, signal: r.signal || undefined, loopTops: lines.length, states: [...states.values()] };
  console.log(`${app}: exit ${r.status}${r.signal ? ' ' + r.signal : ''}, ${lines.length} loop tops`);
  for (const s of states.values()) console.log(`  ${s.kind.padEnd(6)} ${String(s.first).padStart(6)}..${s.last} x${s.count}  ${s.text.slice(0, 160)}`);
}
fs.writeFileSync(path.join(out, 'census.json'), JSON.stringify(result, null, 1));
