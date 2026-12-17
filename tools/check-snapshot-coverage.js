#!/usr/bin/env node
// check-snapshot-coverage.js -- every host state holder is classified for
// snapshots (docs/snapshot.md, "Coverage gate"; design Q4: a regex census).
//
//   tl;dr
//   files   = the require() closure of test/run.js under lib/ (the CLI host)
//   holders = regex census per file, keyed `file#name`:
//               this.NAME = new Map/Set/WeakMap(...) | [] | {}
//               ctx.NAME = ... / ctx.NAME || (ctx.NAME = ...)
//               const|let NAME = new Map/Set/WeakMap(...)
//   tools/snapshot-coverage.json maps each key to its class:
//               <part id>      saved by that snapshot part
//               wiring         construction-time binding, not state
//               derived        rebuilt from memory or other saved state
//               transient      empty at every loop top (asserted by a part's
//                              quiesce or by construction)
//               diagnostic     output-only observation history; never guest
//                              authority or a required restore input
//               unclassified   pre-gate inventory (ratchet: may only shrink)
//   FAIL when: a holder is missing from the file (new state: classify it),
//              a listed key no longer exists (stale: delete it),
//              a class names a part id nothing registers.
//   --write    add new holders as "unclassified", drop stale ones (review
//              the diff: a new "unclassified" line is what the gate exists to
//              stop), auto-classifying names a part lists in `claims`.
//   --stats    print the class counts.
//   The build runs it inside the wat-js-constants step (one node process).
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const LIST = path.join(__dirname, 'snapshot-coverage.json');
const FIXED = new Set(['wiring', 'derived', 'transient', 'diagnostic', 'unclassified']);

function closure(entry) {
  const seen = new Set();
  const stack = [entry];
  while (stack.length) {
    const f = stack.pop();
    if (seen.has(f) || !fs.existsSync(f)) continue;
    seen.add(f);
    const src = fs.readFileSync(f, 'utf8');
    for (const m of src.matchAll(/require\(\s*'(\.{1,2}\/[^']+)'\s*\)/g)) {
      let r = path.resolve(path.dirname(f), m[1]);
      if (!r.endsWith('.js')) r += '.js';
      if (r.startsWith(path.join(ROOT, 'lib') + path.sep)) stack.push(r);
    }
  }
  return [...seen].filter(f => f !== entry || true).map(f => path.relative(ROOT, f)).sort();
}

function census(files) {
  const out = new Set();
  const pats = [
    /\bthis\.([A-Za-z_$][\w$]*)\s*=\s*(?:new\s+(?:Map|Set|WeakMap)\b|\[\s*\]|\{\s*\})/g,
    /\bctx\.([A-Za-z_$][\w$]*)\s*=[^=]/g,
    /\b(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*new\s+(?:Map|Set|WeakMap)\b/g,
  ];
  for (const f of files) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    for (const re of pats) for (const m of src.matchAll(re)) out.add(`${f}#${m[1]}`);
  }
  return out;
}

function partIds(files) {
  const ids = new Map();   // id -> claims[]
  for (const f of files) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    for (const m of src.matchAll(/\bid:\s*'([\w-]+)'[^]*?claims:\s*\[([^\]]*)\]/g)) {
      if (m[0].length > 400) continue;
      ids.set(m[1], [...m[2].matchAll(/'([^']+)'/g)].map(x => x[1]));
    }
    for (const m of src.matchAll(/\bid:\s*'([\w-]+)'/g)) if (!ids.has(m[1])) ids.set(m[1], []);
    for (const m of src.matchAll(/\.state\(\s*'([\w-]+)'[^]{0,300}?(?:claims:\s*\[([^\]]*)\])?/g))
      if (!ids.has(m[1]) || !ids.get(m[1]).length) ids.set(m[1], m[2] ? [...m[2].matchAll(/'([^']+)'/g)].map(x => x[1]) : []);
  }
  return ids;
}

function run(argv = []) {
const files = closure(path.join(ROOT, 'test/run.js'));
const scanned = files.filter(f => f.startsWith('lib/') || f === 'test/run.js');
const found = census(scanned);
const ids = partIds([...scanned, ...fs.readdirSync(path.join(ROOT, 'lib/snapshot')).map(f => 'lib/snapshot/' + f)]);
const claimOwner = new Map();
for (const [id, claims] of ids) for (const c of claims) claimOwner.set(c, id);
const list = fs.existsSync(LIST) ? JSON.parse(fs.readFileSync(LIST, 'utf8')) : { holders: {} };

if (argv.includes('--write')) {
  const next = {};
  for (const k of [...found].sort()) {
    const name = k.split('#')[1];
    next[k] = list.holders[k] && list.holders[k] !== 'unclassified' ? list.holders[k]
      : claimOwner.get(name) || list.holders[k] || 'unclassified';
  }
  list.holders = next;
  fs.writeFileSync(LIST, JSON.stringify(list, null, 1) + '\n');
}

const errors = [];
for (const k of found) if (!(k in list.holders)) errors.push(`new host state holder ${k}: claim it in a snapshot part or classify it in tools/snapshot-coverage.json`);
for (const k of Object.keys(list.holders)) if (!found.has(k)) errors.push(`stale entry ${k} (no longer in the source): delete it`);
for (const [k, cls] of Object.entries(list.holders))
  if (!FIXED.has(cls) && !ids.has(cls)) errors.push(`${k}: class "${cls}" is not a registered snapshot part`);
const counts = {};
for (const cls of Object.values(list.holders)) counts[cls] = (counts[cls] || 0) + 1;
if (list.maxUnclassified !== undefined && (counts.unclassified || 0) > list.maxUnclassified)
  errors.push(`unclassified holders ${counts.unclassified} > ratchet ${list.maxUnclassified}`);
if (argv.includes('--stats') || errors.length) {
  console.log(`snapshot coverage: ${found.size} holders in ${scanned.length} files; ` +
    Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c} ${n}`).join(', '));
}
for (const e of errors.slice(0, 40)) console.error('FAIL ' + e);
if (errors.length > 40) console.error(`... ${errors.length - 40} more`);
return { errors, holders: found.size, counts };
}

module.exports = { run };
if (require.main === module && run(process.argv).errors.length) process.exit(1);
