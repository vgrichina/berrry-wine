#!/usr/bin/env node
'use strict';
// tl;dr: free disk in scratch/runs without breaking the ops dashboard.
//
//   for each run folder (any depth under scratch/runs):
//     KEEP  result.json (+ .tmp), and every path its screenshot/screenshots/
//           gameplayScreenshots/diagrams/artifacts/evidence fields name
//     KEEP  unreferenced text files (.json .log .md .txt .patch .cjs .js ...)
//           under 1 MB
//     DROP  everything else: unreferenced images, .gz/.xz bundles, .wasm,
//           .bin/.raw dumps, profiles, and any unreferenced file >= 1 MB
//
//   node ops/prune-runs.js ROOT            dry run: totals + biggest drops
//   node ops/prune-runs.js ROOT --apply    delete
//   ops/work-watchdog.js runs it daily on scratch/runs with the owner policy
//   (runPrune in ops/work-watchdog.json; see ops/README.md)
//   --keep-ext=.wasm,.iso                  also keep every file with these extensions
//   --min-age-days=N                       keep every file modified in the last N days
//   --prune-text-ext=.json,.jsonl,.log     these text types lose the "small text" keep:
//                                          dropped unless result.json references them
//                                          (worker receipts/step logs; result.json itself stays)
//   --keep-latest-images=N                 also keep the N newest images in each run folder
//                                          (top level under ROOT), so a run with no result.json
//                                          references still keeps its latest screenshot
//   --old-keep-fields=a,b                  only these result.json fields protect files older
//                                          than --min-age-days (other fields: recent only)
//   --keep-read-days=N                     keep any file read again within the last N days
//   git-tracked files are always kept (git holds them; deleting only dirties the checkout)
//   a result.json reference to a directory keeps everything under it
const fs = require('fs');
const path = require('path');

// Absolute, so walked paths and result.json references compare equal.
const root = process.argv[2] && path.resolve(process.argv[2]);
const apply = process.argv.includes('--apply');
const keepExt = new Set(((process.argv.find(a => a.startsWith('--keep-ext=')) || '').slice(11)).split(',').filter(Boolean).map(s => s.toLowerCase()));
const minAgeArg = process.argv.find(a => a.startsWith('--min-age-days='));
const minAgeMs = minAgeArg ? Number(minAgeArg.slice(15)) * 86400000 : 0;
const pruneText = new Set(((process.argv.find(a => a.startsWith('--prune-text-ext=')) || '').slice(17)).split(',').filter(Boolean).map(s => s.toLowerCase()));
if (!root) { console.error('usage: prune-runs.js scratch/runs [--apply]'); process.exit(2); }

const FIELDS = ['screenshot', 'screenshots', 'gameplayScreenshots', 'diagrams', 'artifacts', 'evidence'];
const TEXT = new Set(['.json', '.log', '.md', '.txt', '.patch', '.diff', '.cjs', '.js', '.mjs', '.sh',
  '.ndjson', '.jsonl', '.csv', '.tsv', '.yaml', '.yml', '.html', '.sha256', '.cfg', '.ini']);
const SMALL = 1 << 20;

function strings(v, out) {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) v.forEach(x => strings(x, out));
  else if (v && typeof v === 'object') Object.values(v).forEach(x => strings(x, out));
  return out;
}

// Folders that hold a result.json, mapped to the absolute paths it references.
const keep = new Set();
const refField = new Map();   // referenced path -> first result.json field naming it (for the kept-by report)
// --old-keep-fields=screenshot,gameplayScreenshots: only these result.json
// fields protect files older than --min-age-days; files the other fields name
// (softKeep) are kept only while recent, or if read in the last --keep-read-days.
const oldFieldsArg = process.argv.find(a => a.startsWith('--old-keep-fields='));
const oldFields = oldFieldsArg ? new Set(oldFieldsArg.slice(18).split(',').filter(Boolean)) : null;
const readDaysArg = process.argv.find(a => a.startsWith('--keep-read-days='));
const readMs = readDaysArg ? Number(readDaysArg.slice(17)) * 86400000 : 0;
const softKeep = new Set();
// Git-tracked files are never deleted: git already holds their bytes, and a
// deleted tracked file only leaves a dirty checkout a worker could commit.
const tracked = new Set();
try {
  const { execFileSync } = require('child_process');
  const top = execFileSync('git', ['-C', root, 'rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
  const out = execFileSync('git', ['-C', top, 'ls-files', '-z', '--', path.relative(top, root)], { encoding: 'utf8', maxBuffer: 1 << 28 });
  for (const rel of out.split('\0')) if (rel) tracked.add(path.join(top, rel));
} catch (_) { /* not a git checkout: nothing is tracked */ }
function collectRefs(dir) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return; }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) collectRefs(p);
    else if (e.name === 'result.json' || e.name === 'result.json.tmp') {
      keep.add(p);
      try {
        const r = JSON.parse(fs.readFileSync(p, 'utf8'));
        for (const f of FIELDS) for (const s of strings(r[f], [])) {
          if (!s || /^[a-z]+:\/\//i.test(s)) continue;
          const abs = path.resolve(dir, s.split('#')[0]);
          if (oldFields && !oldFields.has(f)) { softKeep.add(abs); try { if (fs.statSync(abs).isDirectory()) keep.add(abs); } catch (_) {} }
          else keep.add(abs);
          if (!refField.has(abs)) refField.set(abs, f);
        }
      } catch (_) { /* unreadable result.json: its folder keeps only small text */ }
    }
  }
}
collectRefs(root);

// The N newest images of each run folder (first path component under root).
const latestArg = process.argv.find(a => a.startsWith('--keep-latest-images='));
const keepLatest = latestArg ? Number(latestArg.slice(21)) : 0;
const IMAGES = new Set(['.png', '.jpg', '.jpeg', '.bmp', '.gif', '.webp', '.ppm', '.xwd']);
if (keepLatest > 0) {
  const byRun = new Map();
  const scan = (dir, run) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return; }
    for (const e of entries) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { scan(p, run || p); continue; }
      if (!run || !e.isFile() || !IMAGES.has(path.extname(e.name).toLowerCase())) continue;
      let m; try { m = fs.statSync(p).mtimeMs; } catch (_) { continue; }
      if (!byRun.has(run)) byRun.set(run, []);
      byRun.get(run).push([m, p]);
    }
  };
  scan(root, null);
  for (const imgs of byRun.values()) imgs.sort((a, b) => b[0] - a[0]).slice(0, keepLatest).forEach(([, p]) => keep.add(p));
}

// Referenced paths that are directories protect their whole subtree.
const keepDirs = new Set([...keep].filter(p => { try { return fs.statSync(p).isDirectory(); } catch (_) { return false; } }));
function underKeptDir(p) {
  if (!keepDirs.size) return false;
  for (let d = path.dirname(p); d.length >= root.length; d = path.dirname(d)) { if (keepDirs.has(d)) return true; if (d === root) break; }
  return false;
}

let keptBytes = 0, dropBytes = 0, dropCount = 0, keptCount = 0;
const byExt = new Map(), biggest = [], keptWhy = new Map(), refWhy = new Map();
function walk(dir) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return; }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    if (!e.isFile()) continue;
    let size, mtime, atime;
    try { const st = fs.statSync(p); size = st.size; mtime = st.mtimeMs; atime = st.atimeMs; } catch (_) { continue; }
    // Read again after it was written, within the window (relatime records the first re-read).
    const readRecently = readMs && atime - mtime > 3600000 && Date.now() - atime < readMs;
    const ext = path.extname(e.name).toLowerCase();
    // Game saves are what campaign agents resume from: always kept. Files
    // newer than --min-age-days may belong to a live run: always kept.
    const why = tracked.has(p) ? 'git-tracked' : keep.has(p) ? 'referenced/latest' : underKeptDir(p) ? 'under referenced dir' : ext === '.sav' ? 'save' :
      keepExt.has(ext) ? 'keep-ext' : (TEXT.has(ext) && !pruneText.has(ext) && size < SMALL) ? 'small text' :
      (minAgeMs && Date.now() - mtime < minAgeMs) ? 'recent' : readRecently ? 'read recently' : null;
    if (why) {
      keptBytes += size; keptCount++; keptWhy.set(why, (keptWhy.get(why) || 0) + size);
      if (why === 'referenced/latest') {
        const k = `${refField.get(p) || 'latest'}${ext} ${Date.now() - mtime < 86400000 ? '<1d' : '>1d'}`;
        refWhy.set(k, (refWhy.get(k) || 0) + size);
      }
      continue;
    }
    dropBytes += size; dropCount++;
    byExt.set(ext || '(none)', (byExt.get(ext || '(none)') || 0) + size);
    biggest.push([size, p]);
    if (biggest.length > 400) { biggest.sort((a, b) => b[0] - a[0]); biggest.length = 20; }
    if (apply) { try { fs.unlinkSync(p); } catch (err) { console.error('unlink failed', p, err.code); } }
  }
}
walk(root);

const mb = n => (n / 1048576).toFixed(0) + 'M';
console.log(`${apply ? 'DELETED' : 'would delete'} ${dropCount} files, ${mb(dropBytes)}; keeping ${keptCount} files, ${mb(keptBytes)}; referenced paths ${keep.size}`);
console.log('kept because:', [...keptWhy].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${mb(v)}`).join(', '));
console.log('referenced by field/ext/age:', [...refWhy].sort((a, b) => b[1] - a[1]).slice(0, 16).map(([k, v]) => `${k} ${mb(v)}`).join(', '));
console.log('by extension:', [...byExt].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${k} ${mb(v)}`).join(', '));
biggest.sort((a, b) => b[0] - a[0]);
for (const [s, p] of biggest.slice(0, 8)) console.log(`  ${mb(s)}  ${path.relative(root, p)}`);
