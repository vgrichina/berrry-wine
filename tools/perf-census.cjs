#!/usr/bin/env node
'use strict';

/* Retained, read-only census. No profiler, engine, compiler or scheduler runs.
 * CLI: node tools/perf-census.cjs --suite=DIR --records=DIR --profiles=DIR
 * profiles/manifest.json: {schemaVersion:1, profiles:[binding,...]}.
 * Each binding has kind:'retained-count-profile', synthetic:false, app, engine,
 * receiptSha256 (EXACT retained receipt bytes), replaySha256, workSha256,
 * reviewedBy, scope:{startBatch,endBatch,allThreads:true,execution:'cooperative',
 * overlap:'disjoint'},
 * sources:{histogram,handlerTable,loopClasses,apiLog}. Each source is null or
 * {path,sha256}, relative to profiles, with no escaping paths/symlinks.
 * loopClasses requires histogramSha256 matching sources.histogram.sha256.
 * workSha256 = sha256(JSON.stringify(recipe.work)); preserve recipe key order.
 *
 * Source contracts: test/run.js --hist-json (ops,handlers,blockHits,blocks,
 * distinct,window,thread,uop); retained src/02-thread-table.wat names;
 * tools/loop-class-share.js --json ([{window,file,total,unknownMod,byClass,
 * byLoop}]); test/run.js --trace-api-counts log section. No PE is opened.
 * Missing/truncated/head-only attribution remains unknown. Counts are NOT CPU
 * samples: cpuWeightedCountMilliseconds = verified whole-process CPU * count
 * fraction, a ranking proxy only. Actual attributed CPU/share is always null.
 * Views overlap each other and MUST NOT be summed. API counts are a separate
 * denominator; loop classes partition retained block entries. Local blocks and
 * individual loops are app-qualified; an EXE VA cannot establish shared code.
 * Hashes establish byte identity, not honest collection: scope/review assertions
 * still require inspection. Synthetic controls never become genuine census.
 * Exit 0: complete count proxies (not CPU attribution); 1: invalid; 3: incomplete.
 */
const fs = require('node:fs');
const path = require('node:path');
const { isDeepStrictEqual: equal } = require('node:util');
const perf = require('./perf-suite.js');
const { validateUopAttribution } = require('./uop-window-attribution.cjs');
const check = (ok, message) => { if (!ok) throw new Error(message); };
const hash = perf.sha256;
const workHash = work => hash(JSON.stringify(work));
const positive = (n, label) => check(Number.isSafeInteger(n) && n > 0, `invalid/zero ${label}`);
const nonnegative = (n, label) => check(Number.isSafeInteger(n) && n >= 0, `invalid ${label}`);
const VIEWS = ['handler', 'block', 'api', 'loopClass', 'loop'];

function pairs(rows, denominator, label) {
  positive(denominator, `${label} denominator`);
  check(Array.isArray(rows), `${label} rows missing`);
  const seen = new Set(); let sum = 0;
  for (const row of rows) {
    check(Array.isArray(row) && row.length === 2, `invalid ${label} row`);
    const [key, count] = row;
    check((typeof key === 'string' && key.length > 0) || Number.isSafeInteger(key), `invalid ${label} key`);
    check(!seen.has(key), `duplicate/overlapping ${label} key`); seen.add(key);
    positive(count, `${label} count`); sum += count;
    check(Number.isSafeInteger(sum) && sum <= denominator, `inconsistent/overlapping ${label} attribution`);
  }
  positive(sum, `${label} attribution`);
  return { rows, denominator, unknownCount: denominator - sum };
}

function apiCounts(text) {
  const lines = text.split(/\r?\n/);
  const heads = lines.map((s, i) => /^API call counts \(top (\d+) of (\d+) unique\):$/.exec(s) && i)
    .filter(x => x !== false && x !== null);
  check(heads.length === 1, 'missing/overlapping API count sections');
  const match = /^API call counts \(top (\d+) of (\d+) unique\):$/.exec(lines[heads[0]]);
  const shown = Number(match[1]), unique = Number(match[2]);
  const rows = []; let unknown = 0;
  for (let i = heads[0] + 1; i < lines.length; i++) {
    const m = /^\s+(\d+)\s+(\S.*)$/.exec(lines[i]);
    if (!m) break;
    const others = /^\((\d+) others\)$/.exec(m[2]);
    if (others) {
      check(unknown === 0 && Number(others[1]) === unique - shown, 'invalid API remainder');
      unknown = Number(m[1]); positive(unknown, 'API remainder');
    } else rows.push([m[2], Number(m[1])]);
  }
  check(shown === rows.length && unique >= shown && (unique === shown) === (unknown === 0), 'truncated/inconsistent API log');
  const result = pairs(rows, rows.reduce((s, r) => s + r[1], unknown), 'API');
  return result;
}

function decodeSources(profile, loaded) {
  const { histogram: h, handlerTable, loopClasses, apiLog } = profile;
  const views = {};
  if (h) {
    check(h.window?.start === loaded.recipe.work.startBatch && h.window?.stop === loaded.recipe.work.endBatch,
      'histogram window/work mismatch');
    if (h.thread === 'all') {
      check(apiLog === null || apiLog === undefined, 'unbounded API log cannot replace window API counters');
      const c = h.collection;
      check(c?.complete === true && c.allThreads === true && c.execution === 'cooperative' &&
        Array.isArray(c.errors) && c.errors.length === 0, 'incomplete all-instance collection');
      check(equal(c.window, h.window), 'collection window mismatch');
      check(Array.isArray(c.instances) && c.instances.includes(0) &&
        new Set(c.instances).size === c.instances.length, 'invalid instance coverage');
      for (const tid of c.instances) nonnegative(tid, 'instance id');
      check(h.blockDrops === 0, 'dropped/unknown block entries');
      check(Array.isArray(h.uop?.byInstance) && h.uop.byInstance.length === c.instances.length,
        'missing per-instance uop counters');
      check(['unknown', 'dispatch-visits-v1'].includes(h.uop.attribution), 'unsupported internal uop attribution');
      check(equal(h.uop.byInstance.map(r => r.tid), c.instances), 'uop instance coverage mismatch');
      for (const row of h.uop.byInstance) {
        nonnegative(row.blocks, 'instance uop blocks'); nonnegative(row.enters, 'instance uop enters');
        check(row.blockDrops === 0, 'instance dropped block entries');
        nonnegative(row.apiCalls, 'instance API calls');
      }
      for (const key of ['blocks', 'enters']) check(h.uop[key] ===
        h.uop.byInstance.reduce((n, r) => n + r[key], 0), 'incomplete uop total');
      if (h.uop.attribution === 'dispatch-visits-v1') {
        const a = validateUopAttribution(h.uop.internal, h.uop.blocks, h.uop.enters);
        const sums = new Map();
        for (const row of h.uop.byInstance) {
          validateUopAttribution(row.internal, row.blocks, row.enters);
          for (const [id, count] of row.internal.rows) sums.set(id, (sums.get(id) || 0) + count);
        }
        check(equal([...sums].sort((a, b) => a[0] - b[0]), a.rows), 'uop instance histogram mismatch');
        check(a.total === h.uop.byInstance.reduce((n, r) => n + r.internal.total, 0), 'uop instance dispatch total mismatch');
        // Separate denominator: visits cannot be combined with handler counts.
        views.uop = { rows: a.rows.map(([id, n]) => [`uop:${id}`, n]),
          denominator: a.total, unknownCount: 0, unit: a.unit };
      }
      check(h.handlers?.reduce((n, r) => n + r[1], 0) === h.ops, 'incomplete handler total');
      check(h.blocks?.reduce((n, r) => n + r[1], 0) === h.blockHits, 'incomplete block total');
      check(equal(h.api?.window, h.window), 'API window mismatch');
      nonnegative(h.api.total, 'window API total');
      check(h.api.total > 0 || h.api.rows?.length === 0, 'invalid empty API window');
      check(h.api.rows?.reduce((n, r) => n + r[1], 0) === h.api.total, 'incomplete API total');
      check(h.api.total === h.api.counterTotal && h.api.total ===
        h.uop.byInstance.reduce((n, r) => n + r.apiCalls, 0), 'API names/counter total mismatch');
      if (h.api.total) views.api = { ...pairs(h.api.rows, h.api.total, 'window API'), unit: 'api-calls' };
    } else check(h.thread === 0, 'single worker/head attribution unsupported; require reviewed all-thread cooperative collection');
    check(!h.err, 'histogram collection error');
    if (h.uop) {
      nonnegative(h.uop.blocks, 'uop blocks'); nonnegative(h.uop.enters, 'uop enters');
      check((h.thread === 'all' && h.uop.attribution === 'dispatch-visits-v1') ||
        (h.uop.blocks === 0 && h.uop.enters === 0), 'unattributed uop work; histogram excludes executed work');
    }
    // Validate the counters even when names are unavailable.
    const handlers = pairs(h.handlers, h.ops, 'handler');
    for (const [id] of handlers.rows) nonnegative(id, 'handler id');
    if (handlerTable) {
      const names = new Map();
      for (const line of handlerTable.split(/\r?\n/)) {
        const m = /^\s*(\$[^\s()]+).*;;\s*(\d+)(?::.*)?$/.exec(line);
        if (m) { check(!names.has(Number(m[2])), 'duplicate handler table id'); names.set(Number(m[2]), m[1]); }
      }
      views.handler = { ...handlers, rows: handlers.rows.map(([id, n]) => {
        check(names.has(id), 'handler name absent from retained table'); return [names.get(id), n];
      }), unit: 'handler-dispatches' };
      pairs(views.handler.rows, h.ops, 'named handler');
    }
    const blocks = pairs(h.blocks, h.blockHits, 'block');
    nonnegative(h.distinct, 'distinct blocks');
    check(h.distinct >= h.blocks.length, 'inconsistent distinct blocks');
    check((h.distinct === h.blocks.length) === (blocks.unknownCount === 0), 'inconsistent truncated blocks');
    for (const [addr] of blocks.rows) check(typeof addr === 'string' && /^[a-fA-F0-9]{1,8}$/.test(addr) &&
      parseInt(addr, 16) > 0, 'invalid raw block address');
    views.block = { ...blocks, rows: blocks.rows.map(([addr, n]) =>
      [`${loaded.recipe.app}:0x${parseInt(addr, 16).toString(16)}`, n]), unit: 'block-entries' };
    pairs(views.block.rows, h.blockHits, 'canonical block');
  }
  if (loopClasses) {
    check(h && Array.isArray(loopClasses) && loopClasses.length === 1, 'loop classification requires one bound histogram window');
    check(profile.binding.histogramSha256 === profile.binding.sources.histogram?.sha256, 'loop/histogram hash mismatch');
    check(views.block.unknownCount === 0, 'loop classification of truncated blocks is incomplete');
    const l = loopClasses[0];
    check(l.total === h.blockHits, 'loop/block denominator mismatch');
    const classes = pairs(Object.entries(l.byClass || {}), l.total, 'loop class');
    check(classes.unknownCount === 0, 'incomplete loop-class partition');
    nonnegative(l.unknownMod, 'unknown module entries');
    check(l.unknownMod === (l.byClass['NO-PE'] || 0), 'inconsistent unknown module attribution');
    views.loopClass = { ...classes, rows: classes.rows.filter(([k]) => k !== 'NO-PE'),
      unknownCount: l.unknownMod, unit: 'block-entries' };
    const loopRows = Object.entries(l.byLoop || {});
    const inLoops = classes.rows.filter(([k]) => !['none', 'NO-PE'].includes(k)).reduce((n, [, c]) => n + c, 0);
    if (inLoops > 0) {
      const loops = pairs(loopRows, l.total, 'loop');
      check(loopRows.reduce((n, [, c]) => n + c, 0) === inLoops, 'overlapping/inconsistent loop partition');
      views.loop = { ...loops, unknownCount: l.unknownMod,
        rows: loops.rows.map(([k, c]) => [`${loaded.recipe.app}:${k}`, c]), unit: 'block-entries' };
    } else {
      check(loopRows.length === 0, 'unexpected loop attribution');
      views.loop = { rows: [], denominator: l.total, unknownCount: l.unknownMod, unit: 'block-entries' };
    }
    views.loop.knownNonLoopCount = l.byClass.none || 0;
  }
  if (apiLog !== null && apiLog !== undefined) views.api = { ...apiCounts(apiLog), unit: 'api-calls' };
  return views;
}

// Pure core accepts already verified bytes. Disk callers MUST use censusRetained.
// receiptHashes maps app/engine to the hash of ORIGINAL receipt bytes.
function aggregateCensus(suite, records, profiles, receiptHashes, { synthetic = false } = {}) {
  check(typeof synthetic === 'boolean', 'synthetic must be boolean');
  check(Array.isArray(suite) && Array.isArray(records) && Array.isArray(profiles), 'arrays required');
  const report = { schemaVersion: 1, kind: synthetic ? 'synthetic-test-only' : 'retained-count-census',
    synthetic, status: 'incomplete', games: suite.length, actualCpuAttribution: null,
    limitation: 'CPU-weighted count proxies only; no per-path CPU samples. Views overlap; never sum views.',
    measurements: [], attribution: [], rankings: [], sharedRankings: [] };
  if (!suite.length) {
    check(!records.length && !profiles.length, 'receipts/profiles without games');
    report.reason = 'No authentic measurements or profiles supplied'; return report;
  }
  const apps = new Set();
  for (const l of suite) {
    perf.validateRecipe(l.recipe);
    check(!apps.has(l.recipe.app), 'duplicate suite app'); apps.add(l.recipe.app);
  }
  report.measurements = perf.aggregate(suite, records, { synthetic }).rows;
  const byKey = new Map();
  for (const p of profiles) {
    const b = p.binding, key = `${b?.app}/${b?.engine}`;
    check(b?.schemaVersion === 1 && b.kind === 'retained-count-profile' && b.synthetic === synthetic, 'synthetic/invalid profile');
    check(!byKey.has(key), 'duplicate/overlapping app/engine profiles');
    check(report.measurements.some(m => `${m.app}/${m.engine}` === key), 'profile for missing game/engine');
    byKey.set(key, p);
  }
  const ranked = new Map();
  for (const m of report.measurements) {
    const key = `${m.app}/${m.engine}`, p = byKey.get(key);
    let views = {};
    if (p) {
      const b = p.binding, l = suite.find(x => x.recipe.app === m.app);
      check(/^[a-f0-9]{64}$/.test(receiptHashes?.[key]) && b.receiptSha256 === receiptHashes[key], 'receipt hash mismatch');
      check(b.replaySha256 === l.recipe.replay.sha256 && b.workSha256 === workHash(l.recipe.work), 'replay/work hash mismatch');
      check(typeof b.reviewedBy === 'string' && b.reviewedBy.trim(), 'profile review missing');
      check(b.scope?.startBatch === l.recipe.work.startBatch && b.scope?.endBatch === l.recipe.work.endBatch &&
        b.scope?.allThreads === true && b.scope?.execution === 'cooperative' && b.scope?.overlap === 'disjoint',
      'incomplete/overlapping attribution scope');
      views = decodeSources(p, l);
    }
    for (const view of [...VIEWS, ...(views.uop?.denominator > 0 ? ['uop'] : [])]) {
      const v = views[view];
      report.attribution.push({ app: m.app, engine: m.engine, view, measurementCpuMilliseconds: m.cpuMilliseconds,
        countUnit: v?.unit ?? null, countDenominator: v?.denominator ?? null,
        unknownCount: v?.unknownCount ?? null, status: !v ? 'unknown' : v.unknownCount ? 'partial' : 'complete',
        knownNonLoopCount: v?.knownNonLoopCount ?? null,
        reason: !v ? 'Source attribution unavailable; absence is not zero work' : null,
        unknownCpuWeightedCountMilliseconds: v ? m.cpuMilliseconds * v.unknownCount / v.denominator : m.cpuMilliseconds,
        actualAttributedCpuMilliseconds: null });
      if (!v) continue;
      for (const [entry, count] of v.rows) {
        const rk = JSON.stringify([m.engine, view, entry]);
        if (!ranked.has(rk)) ranked.set(rk, { engine: m.engine, view, entry, apps: [], contributions: [],
          cpuWeightedCountMilliseconds: 0, actualCpuSharePercent: null });
        const r = ranked.get(rk), weighted = m.cpuMilliseconds * count / v.denominator;
        r.apps.push(m.app); r.cpuWeightedCountMilliseconds += weighted;
        r.contributions.push({ app: m.app, verifiedCpuMilliseconds: m.cpuMilliseconds,
          count, countDenominator: v.denominator, countShare: count / v.denominator,
          cpuWeightedCountMilliseconds: weighted });
      }
    }
  }
  report.rankings = [...ranked.values()].map(r => {
    r.apps.sort(); r.shared = r.apps.length > 1;
    r.measurementCpuDenominatorMilliseconds = report.measurements.filter(m => m.engine === r.engine)
      .reduce((n, m) => n + m.cpuMilliseconds, 0);
    r.cpuWeightedCountPercent = 100 * r.cpuWeightedCountMilliseconds / r.measurementCpuDenominatorMilliseconds;
    return r;
  }).sort((a, b) => a.engine.localeCompare(b.engine) || a.view.localeCompare(b.view) ||
    b.cpuWeightedCountMilliseconds - a.cpuWeightedCountMilliseconds || a.entry.localeCompare(b.entry));
  const ranks = new Map(), sharedRanks = new Map();
  for (const r of report.rankings) {
    const group = `${r.engine}/${r.view}`;
    r.rank = (ranks.get(group) || 0) + 1; ranks.set(group, r.rank);
    if (r.shared) {
      r.sharedRank = (sharedRanks.get(group) || 0) + 1; sharedRanks.set(group, r.sharedRank);
      report.sharedRankings.push(r);
    }
  }
  if (report.attribution.every(a => a.status === 'complete')) report.status = 'complete-count-proxies';
  return report;
}

function artifact(base, ref) {
  check(ref && typeof ref.path === 'string' && /^[a-f0-9]{64}$/.test(ref.sha256), 'invalid source artifact');
  check(!path.isAbsolute(ref.path) && !ref.path.includes('\\') && !ref.path.split('/').includes('..'), 'unsafe source path');
  const root = fs.realpathSync(base), file = fs.realpathSync(path.resolve(root, ref.path));
  check(file.startsWith(root + path.sep) && fs.statSync(file).isFile(), 'source artifact escapes directory');
  const bytes = fs.readFileSync(file); check(bytes.length && hash(bytes) === ref.sha256, 'source SHA-256 mismatch');
  return bytes.toString('utf8');
}
function loadProfiles(directory) {
  const root = fs.realpathSync(directory), manifestFile = fs.realpathSync(path.join(root, 'manifest.json'));
  check(manifestFile.startsWith(root + path.sep), 'manifest escapes directory');
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  check(manifest.schemaVersion === 1 && Array.isArray(manifest.profiles), 'invalid profile manifest');
  return manifest.profiles.map(binding => {
    check(binding.sources && Object.keys(binding.sources).every(k => ['histogram', 'handlerTable', 'loopClasses', 'apiLog'].includes(k)), 'invalid source contract');
    const p = { binding };
    for (const key of ['histogram', 'handlerTable', 'loopClasses', 'apiLog']) {
      const ref = binding.sources[key];
      p[key] = ref ? artifact(directory, ref) : null;
      if (p[key] && ['histogram', 'loopClasses'].includes(key)) p[key] = JSON.parse(p[key]);
    }
    return p;
  });
}
function censusRetained({ suite: suiteDir, records: recordDir, profiles: profileDir }) {
  const suite = perf.loadSuite(suiteDir), records = perf.readRecords(recordDir, suite);
  const receiptHashes = Object.fromEntries(records.map(r => {
    const bytes = fs.readFileSync(path.join(recordDir, `${r.app}.${r.engine.name}.json`));
    check(equal(JSON.parse(bytes), r), 'receipt changed while reading retained evidence');
    return [`${r.app}/${r.engine.name}`, hash(bytes)];
  }));
  return aggregateCensus(suite, records, loadProfiles(profileDir), receiptHashes);
}
function main(argv = process.argv.slice(2)) {
  const options = {};
  for (const arg of argv) {
    const m = /^--(suite|records|profiles)=(.+)$/.exec(arg);
    check(m && !Object.hasOwn(options, m[1]), 'invalid/duplicate option'); options[m[1]] = m[2];
  }
  check(Object.keys(options).length === 0 || Object.keys(options).length === 3, 'all of --suite --records --profiles required');
  const report = Object.keys(options).length ? censusRetained(options) : aggregateCensus([], [], [], {});
  console.log(JSON.stringify(report, null, 2));
  return report.status === 'complete-count-proxies' ? 0 : 3;
}
module.exports = { aggregateCensus, decodeSources, apiCounts, loadProfiles, censusRetained, workHash, main };
if (require.main === module) {
  try { process.exitCode = main(); }
  catch (error) { console.error(`perf-census: ${error.message}`); process.exitCode = 1; }
}
