#!/usr/bin/env node
'use strict';
// Read-only retained evidence analysis. No engine, game, profiler or timing runs.
// --suite accepts a live directory or a frozen v1 corpus-suite-inventory JSON.
// Capture selected small metadata: inventory --suite=DIR --out=INVENTORY.json.
// Required CLI paths: --suite --analysis --plan --map --binding --manifest
// --verification --out; optional --archives=DESCRIPTOR.json and repeatable --counts=PATH/manifest.json.
// Native analysis schema is analyze.cjs's real-native-cpu-samples v1 contract.
// Count inputs use perf-census.cjs's fixed-window-count-source contract, NEVER
// its CPU-weighted count proxy. See the generated report for scope and recipes.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const { StringDecoder } = require('node:string_decoder');
const { decodeSamples, verifyRetainedEvidence } = require('./wasm-replay-profile.cjs');
const { loadProfiles, decodeSources } = require('./perf-census.cjs');
const check = (v, s) => { if (!v) throw Error(s); };
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const digest = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
const int = (n, positive = false) => Number.isSafeInteger(n) && n >= (positive ? 1 : 0);
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const near = (a, b) => Number.isFinite(a) && Math.abs(a - b) < 1e-12;
const key = r => JSON.stringify([r.category, r.name]);
const pct = n => (n * 100).toFixed(2) + '%';
const cell = x => String(x).replace(/\|/g, '&#124;').replace(/[\r\n]/g, ' ');
const code = x => '`' + cell(x).replace(/`/g, '&#96;') + '`';

function fileHash(file) {
  const fd = fs.openSync(file, 'r'), h = crypto.createHash('sha256'), b = Buffer.alloc(1024 * 1024);
  try { let n; while ((n = fs.readSync(fd, b, 0, b.length, null))) h.update(b.subarray(0, n)); }
  finally { fs.closeSync(fd); }
  return h.digest('hex');
}
function contained(root, relative) {
  check(typeof relative === 'string' && relative && !path.isAbsolute(relative) &&
    !relative.includes('\\') && !relative.split('/').includes('..'), 'unsafe evidence path');
  const f = fs.realpathSync(path.join(root, relative));
  check(f.startsWith(fs.realpathSync(root) + path.sep) && fs.statSync(f).isFile(), 'evidence path escapes root');
  return f;
}
function readJson(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }
function suiteEntries(root) {
  if (fs.statSync(root).isFile()) {
    const inventory = readJson(root), seen = new Set();
    check(inventory.schemaVersion === 1 && inventory.kind === 'corpus-suite-inventory' &&
      typeof inventory.source === 'string' && typeof inventory.capturedAt === 'string' &&
      Number.isFinite(Date.parse(inventory.capturedAt)) && Array.isArray(inventory.entries), 'invalid suite inventory');
    for (const e of inventory.entries) {
      check(typeof e.app === 'string' && /^[a-zA-Z0-9_-]+$/.test(e.app) && !seen.has(e.app), 'duplicate/invalid inventory game');
      seen.add(e.app);
      check(e.kind === 'missing recipe' ? e.recipe === null && e.recipeSha256 === null :
        ['game-preparation', 'game-measurement'].includes(e.kind) && digest(e.recipeSha256) &&
        e.recipe?.schemaVersion === 1 && e.recipe.app === e.app && e.recipe.kind === e.kind, 'invalid inventory recipe');
    }
    return inventory.entries.sort((a, b) => compare(a.app, b.app));
  }
  const seen = new Set();
  return fs.readdirSync(root, { withFileTypes: true }).filter(e => e.isDirectory()).sort((a, b) => compare(a.name, b.name)).map(e => {
    const f = path.join(root, e.name, 'recipe.json');
    if (!fs.existsSync(f)) return { app: e.name, kind: 'missing recipe', recipeSha256: null, recipe: null };
    const bytes = fs.readFileSync(f), recipe = JSON.parse(bytes);
    check(recipe.schemaVersion === 1 && typeof recipe.app === 'string' &&
      ['game-preparation', 'game-measurement'].includes(recipe.kind), 'invalid suite recipe ' + f);
    check(!seen.has(recipe.app), 'duplicate suite game ' + recipe.app); seen.add(recipe.app);
    check(recipe.app === e.name, 'suite directory/app mismatch ' + f);
    return { app: recipe.app, kind: recipe.kind, recipeSha256: sha(bytes), recipe };
  });
}
function captureInventory(root, output) {
  check(fs.statSync(root).isDirectory(), 'inventory requires live suite directory');
  const entries = suiteEntries(root).map(e => ({ ...e, recipe: e.recipe ? {
    schemaVersion: e.recipe.schemaVersion, app: e.recipe.app, kind: e.recipe.kind,
    ...(e.recipe.work ? { work: e.recipe.work } : {})
  } : null }));
  const current = suiteEntries(root).map(({ app, kind, recipeSha256 }) => ({ app, kind, recipeSha256 }));
  assert.deepEqual(current, entries.map(({ app, kind, recipeSha256 }) => ({ app, kind, recipeSha256 })), 'suite changed during inventory capture');
  check(!path.resolve(output).startsWith(path.resolve(root) + path.sep), 'inventory output must be outside suite');
  fs.writeFileSync(output, JSON.stringify({ schemaVersion: 1, kind: 'corpus-suite-inventory',
    source: root, capturedAt: new Date().toISOString(), entries }, null, 2) + '\n');
}
function normalize(rows, samples, period) {
  check(Array.isArray(rows) && int(samples, true) && int(period, true), 'invalid CPU denominator');
  const seen = new Set(); let s = 0, p = 0;
  const result = rows.map(r => {
    check(typeof r.name === 'string' && r.name &&
      ['wasm', 'jit', 'gc', 'replay-host', 'native-or-js-residual', 'unattributed'].includes(r.category), 'invalid CPU leaf');
    check(!seen.has(key(r)), 'duplicate CPU leaf'); seen.add(key(r));
    check(int(r.samples, true) && int(r.period, true), 'invalid CPU leaf weight');
    s += r.samples; p += r.period;
    check(int(s, true) && int(p, true), 'CPU totals exceed safe integer range');
    const share = r.period / period;
    for (const field of ['share', 'periodShare']) if (r[field] !== undefined)
      check(near(r[field], share), 'CPU share/period mismatch');
    return { name: r.name, category: r.category, samples: r.samples, period: r.period, share };
  });
  check(s === samples && p === period, 'CPU leaf totals mismatch; UNKNOWN must be retained');
  return result.sort((a, b) => b.period - a.period || compare(key(a), key(b)));
}
function rowSignature(rows) {
  return rows.map(({ name, category, samples, period }) => ({ name, category, samples, period }))
    .sort((a, b) => compare(key(a), key(b)));
}
function interior(text, receipt) {
  const begin = BigInt(receipt.boundaries[0].afterMonotonicNs), end = BigInt(receipt.boundaries[1].beforeMonotonicNs);
  check(begin < end, 'invalid monotonic boundaries');
  let include = false; const lines = [];
  for (const line of text.split('\n')) {
    const m = /^\s*(.*?)\s+(\d+)\/(\d+)\s+(\d+)(?:\.(\d{1,9}))?:\s+(\d+)\s+cpu-clock:u:/.exec(line);
    if (m) {
      const ns = BigInt(m[4]) * 1000000000n + BigInt((m[5] || '').padEnd(9, '0'));
      include = ns >= begin && ns <= end;
    }
    if (include) lines.push(line);
  }
  return lines.join('\n');
}
function validateReceipt(r, g, engine, plan) {
  check(r.config?.engine === engine && r.config.mode === 'sampled' &&
    r.moduleSha256 === g.moduleSha256 && r.logSha256 === g.recordingSha256 &&
    r.collectorSha256 === plan.files?.find(f => path.basename(f.local) === 'wasm-replay-profile.cjs')?.sha256, 'profile module/engine/collector provenance mismatch');
  check(r.config.start === g.work.startBatch && r.config.end === g.work.endBatch &&
    r.config.instances === g.expected.counts.insts, 'profile config/window mismatch');
  check(r.termination?.status === 0 && r.termination.signal === null && int(r.enginePid, true), 'failed profile process');
  const v = r.replay;
  check(v?.ok === true && v.hash?.ok === true && v.hashMode === 'full' && v.flushed === false &&
    Array.isArray(v.settings) && v.settings.length === 0 &&
    v.looseMismatches && Object.keys(v.looseMismatches).length === 0, 'non-strict profile receipt');
  assert.deepEqual(v.hash.recorded, g.expected.hash, 'recorded hash mismatch');
  assert.deepEqual(v.hash.replayed, g.expected.hash, 'replayed hash mismatch');
  assert.deepEqual(v.counts, g.expected.counts, 'replay crossing count mismatch');
  check(v.firstMark === g.expected.firstMark && v.lastMark === g.expected.lastMark &&
    v.runCalls === g.expected.runCalls, 'replay work mismatch');
  check(r.boundaries?.length === 2 && r.boundaries[0].value === g.work.startBatch &&
    r.boundaries[1].value === g.work.endBatch && r.boundaries[0].action === 'enable' &&
    r.boundaries[1].action === 'disable', 'profile boundary mismatch');
  check(digest(r.executableSha256) && r.custody?.length === 2 && r.custody.every(c =>
    c.pid === r.enginePid && c.executableSha256 === r.executableSha256 &&
    c.startToken === r.custody[0].startToken && c.descendants?.length === 0), 'profile engine identity mismatch');
}
function sharedPopulation(reports) {
  const games = reports.filter(r => r.engine === 'v8' && r.mappingSupported).sort((a, b) => compare(a.app, b.app));
  const period = games.reduce((n, g) => {
    check(int(g.period, true) && int(n + g.period, true), 'invalid shared CPU denominator');
    return n + g.period;
  }, 0);
  return { games, period };
}
function rankShared(reports) {
  const { games, period: wholePeriod } = sharedPopulation(reports);
  const names = new Set(games.flatMap(r => r.rows.filter(f => f.category === 'wasm').map(f => f.name)));
  return [...names].map(name => {
    const perGame = games.map(g => {
      const r = g.rows.find(f => f.category === 'wasm' && f.name === name);
      return { app: g.app, period: r?.period || 0, share: r?.share || 0, observed: r?.observed || 0, repetitions: g.profiles.length };
    });
    const affected = perGame.filter(g => g.observed >= Math.ceil(g.repetitions * 0.8));
    const period = perGame.reduce((n, g) => n + g.period, 0);
    return { name, perGame, affected, period, wholePeriod, score: period / wholePeriod };
  }).filter(r => r.affected.length >= 2).sort((a, b) => b.score - a.score || compare(a.name, b.name)).slice(0, 15);
}
// Explicit local descriptor: no fetching, extraction, retention or trial admission.
// Logical paths are manifest-relative; member names are exact opaque archive IDs.
function archiveInputs(descriptor, entries, record) {
  const members = new Map();
  if (!descriptor) return members;
  check(fs.statSync(descriptor).size <= 8 * 1024 * 1024, 'archive descriptor limit');
  const spec = readJson(descriptor); record(descriptor);
  check(spec.schemaVersion === 1 && spec.kind === 'corpus-closed-evidence' &&
    Array.isArray(spec.archives) && spec.archives.length <= 100, 'invalid corpus archive descriptor');
  for (const a of spec.archives) {
    check(digest(a.sha256) && int(a.bytes, true) && Array.isArray(a.members) &&
      a.members.length > 0 && a.members.length <= 10000, 'invalid corpus archive input');
    const file = contained(path.dirname(descriptor), a.path);
    const verified = verifyRetainedEvidence(file, { expectedSha256: a.sha256, expectedBytes: a.bytes });
    record(file, verified.sha256);
    const rows = new Map(verified.manifest.files.map(r => [r.path, r]));
    const objects = new Map();
    let offset;
    // Use the physical header length, including any valid JSON whitespace.
    const fd = fs.openSync(file, 'r');
    try { const h = Buffer.alloc(12); check(fs.readSync(fd, h, 0, 12, 0) === 12, 'truncated retention header'); offset = 12 + h.readUInt32LE(8); }
    finally { fs.closeSync(fd); }
    for (const o of verified.manifest.objects) { objects.set(o.sha256, { ...o, offset }); offset += o.gzipBytes; }
    for (const m of a.members) {
      check(typeof m.path === 'string' && m.path && !path.posix.isAbsolute(m.path) &&
        !m.path.includes('\\') && path.posix.normalize(m.path) === m.path &&
        !m.path.split('/').includes('..'), 'unsafe archive logical path');
      const entry = entries.get(m.path), row = rows.get(m.member);
      check(entry && row && row.bytes === entry.size && row.sha256 === entry.sha256,
        'archive required membership/identity mismatch ' + m.path);
      check(!members.has(m.path), 'duplicate archive logical path ' + m.path);
      members.set(m.path, { file, row, objects });
    }
  }
  return members;
}
function* archivedChunks(source) {
  const { file, row, objects } = source, fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  const hash = crypto.createHash('sha256'), due = Date.now() + 120000; let size = 0;
  try {
    for (const id of row.chunks) {
      check(Date.now() < due, 'archive member deadline');
      const o = objects.get(id), packed = Buffer.alloc(o.gzipBytes); let at = 0;
      while (at < packed.length) {
        const n = fs.readSync(fd, packed, at, packed.length - at, o.offset + at);
        check(n > 0, 'truncated retention object'); at += n;
      }
      check(sha(packed) === o.gzipSha256, 'retention compressed object mismatch');
      const raw = zlib.gunzipSync(packed, { maxOutputLength: 256 * 1024 });
      check(raw.length === o.bytes && sha(raw) === o.sha256, 'retention raw object mismatch');
      hash.update(raw); size += raw.length; yield raw;
    }
    check(size === row.bytes && hash.digest('hex') === row.sha256, 'retention member mismatch');
  } finally { fs.closeSync(fd); }
}
function* sampleLines(chunks) {
  const decoder = new StringDecoder('utf8'); let pending = '';
  for (const chunk of chunks) {
    pending += decoder.write(chunk); let end;
    while ((end = pending.indexOf('\n')) >= 0) {
      check(end <= 1024 * 1024, 'sample line limit');
      yield pending.slice(0, end); pending = pending.slice(end + 1);
    }
    check(pending.length <= 1024 * 1024, 'sample line limit');
  }
  yield pending + decoder.end();
}
// Feed the maintained decoder one leaf plus its optional next-line IP. Keep
// all periods/UNKNOWN, foreign samples and edge counts; never infer attribution.
function streamedSamples(chunks, map, receipt) {
  const begin = BigInt(receipt.boundaries[0].afterMonotonicNs), end = BigInt(receipt.boundaries[1].beforeMonotonicNs);
  check(begin < end, 'invalid monotonic boundaries');
  const totals = () => ({ samples: 0, period: 0, foreignSamples: 0, rows: new Map() });
  const all = totals(), inside = totals();
  function consume(line, next) {
    const m = /^\s*(.*?)\s+(\d+)\/(\d+)\s+(\d+)(?:\.(\d{1,9}))?:\s+(\d+)\s+cpu-clock:u:/.exec(line);
    if (!m) { check(!line.includes('cpu-clock:u:'), 'unparsed sample header'); return; }
    const text = line + (/cpu-clock:u:\s*$/.test(line) ? '\n' + next : '');
    const d = decodeSamples(text, map, +m[2]);
    const ns = BigInt(m[4]) * 1000000000n + BigInt((m[5] || '').padEnd(9, '0'));
    for (const t of ns >= begin && ns <= end ? [all, inside] : [all]) {
      if (+m[2] !== receipt.enginePid) { t.foreignSamples++; continue; }
      t.samples += d.samples; t.period += d.period;
      check(int(t.samples) && int(t.period), 'CPU totals exceed safe integer range');
      for (const r of d.rows) {
        const k = key(r), old = t.rows.get(k) || { name: r.name, category: r.category, samples: 0, period: 0 };
        old.samples += r.samples; old.period += r.period; t.rows.set(k, old);
      }
      check(t.rows.size <= 100000, 'sample leaf limit');
    }
  }
  let previous;
  for (const line of sampleLines(chunks)) { if (previous !== undefined) consume(previous, line); previous = line; }
  if (previous !== undefined) consume(previous, '');
  check(inside.samples > 0 && all.samples > 0, 'no parseable engine samples');
  return { decoded: { ...inside, rows: [...inside.rows.values()] }, all };
}
function load(options) {
  const refs = [], record = (file, hash = fileHash(file)) => {
    if (!refs.some(r => r.path === file)) refs.push({ path: file, sha256: hash });
  };
  const root = path.dirname(options.analysis), manifest = readJson(options.manifest), entries = new Map();
  check(Array.isArray(manifest), 'invalid evidence manifest'); record(options.manifest);
  for (const e of manifest) {
    check(typeof e.path === 'string' && digest(e.sha256) && int(e.size) && !entries.has(e.path), 'invalid/duplicate evidence manifest entry');
    entries.set(e.path, e);
  }
  const archives = archiveInputs(options.archives, entries, record);
  function sealed(file, json = true) {
    const rel = path.relative(root, file).split(path.sep).join('/'), entry = entries.get(rel);
    if (archives.has(rel)) {
      check(entry.size <= 16 * 1024 * 1024, 'archive metadata limit');
      const bytes = Buffer.concat([...archivedChunks(archives.get(rel))]);
      return json ? JSON.parse(bytes) : bytes.toString('utf8');
    }
    const f = contained(root, rel);
    check(entry && fs.statSync(f).size === entry.size, 'unsealed/size mismatch ' + rel);
    const bytes = fs.readFileSync(f); check(sha(bytes) === entry.sha256, 'evidence SHA-256 mismatch ' + rel);
    record(file, entry.sha256); return json ? JSON.parse(bytes) : bytes.toString('utf8');
  }
  const analysis = sealed(options.analysis), plan = sealed(options.plan), map = sealed(options.map),
    binding = sealed(options.binding), verification = sealed(options.verification);
  check(analysis.schemaVersion === 1 && analysis.kind === 'real-native-cpu-samples' &&
    analysis.synthetic === false && analysis.countWeighting === false && Array.isArray(analysis.reports), 'invalid native CPU analysis schema');
  check(binding.status === 'PASS' && binding.nameMapSha256 === entries.get(path.relative(root, options.map).split(path.sep).join('/'))?.sha256 &&
    digest(binding.baseSha256) && digest(binding.moduleSha256) && binding.moduleSha256 === map.moduleSha256 && /^[a-f0-9]{40}$/.test(binding.sourceCommit || '') &&
    digest(binding.sourcePatchSha256) && digest(binding.compilerSha256) && digest(binding.factsSha256) &&
    int(binding.allSourceInputsMatch, true) && int(binding.allOriginalCodeBodiesIdentical, true), 'invalid function mapping/provenance');
  assert.deepEqual(plan.binding, binding, 'plan/map binding mismatch');
  const facts = sealed(path.join(root, 'compiler-facts.json'));
  check(entries.get('compiler-facts.json')?.sha256 === binding.factsSha256 &&
    facts.compiler === binding.compilerSha256 && Object.keys(facts.inputs || {}).length === binding.allSourceInputsMatch,
  'compiler facts provenance mismatch');
  check(facts.module.functions.length === binding.allOriginalCodeBodiesIdentical, 'compiler body count mismatch');
  check(plan.files?.filter(f => path.basename(f.local) === 'wasm-replay-profile.cjs').length === 1, 'ambiguous collector provenance');
  check(Array.isArray(map.functions) && map.functions.every((f, i) => f.index === i && Array.isArray(f.names)), 'invalid function index mapping');
  const names = new Map();
  for (const f of map.functions) if (f.names.length) {
    const name = f.names.join('|'); check(!names.has(name), 'ambiguous function name mapping'); names.set(name, f.index);
  }
  for (const f of facts.module.functions) check(map.functions[f.index]?.sourceName === f.name &&
    map.functions[f.index].names.join('|') === f.name, 'compiler function name mismatch');
  check(verification.status === 'PASS' && int(plan.repeats, true) && Array.isArray(plan.games), 'invalid collection verification');
  const suite = suiteEntries(options.suite), inventory = fs.statSync(options.suite).isFile() ? readJson(options.suite) : null;
  if (inventory) record(options.suite);
  else for (const e of suite) if (e.recipe) record(path.join(options.suite, e.app, 'recipe.json'), e.recipeSha256);
  const games = new Map();
  for (const g of plan.games) {
    check(!games.has(g.app), 'duplicate planned game'); games.set(g.app, g);
    const e = suite.find(e => e.app === g.app);
    check(e?.recipe && e.recipeSha256 === g.recipeSha256, 'missing/changed measured suite recipe ' + g.app);
    check(g.moduleSha256 === map.moduleSha256 && digest(g.recordingSha256) && digest(g.snapshotSha256), 'planned module/work provenance mismatch');
    assert.deepEqual(g.work, e.recipe.work, 'suite work mismatch');
  }
  const reports = [], seen = new Set(), labels = new Set(), observations = new Set();
  for (const r of analysis.reports) {
    const g = games.get(r.app), k = r.app + '/' + r.engine;
    check(g && ['v8', 'sm'].includes(r.engine), 'unknown report game/engine');
    check(!seen.has(k), 'duplicate game/engine report'); seen.add(k);
    check(Array.isArray(r.profiles) && r.profiles.length === plan.repeats, 'missing profile repetitions');
    const totals = new Map(), profiles = [];
    for (const p of r.profiles) {
      check(typeof p.label === 'string' && !labels.has(p.label), 'duplicate profile label'); labels.add(p.label);
      check(p.raw === 'profiles/' + p.label + '/samples.txt', 'profile raw path mismatch');
      const receipt = sealed(path.join(root, 'profiles', p.label, 'receipt.json'));
      validateReceipt(receipt, g, r.engine, plan);
      check(p.enginePid === receipt.enginePid && p.begin === receipt.boundaries[0].afterMonotonicNs &&
        p.end === receipt.boundaries[1].beforeMonotonicNs, 'analysis/receipt boundary mismatch');
      const observation = [receipt.enginePid, p.begin, p.end].join('/');
      check(!observations.has(observation), 'duplicate profile observation'); observations.add(observation);
      let decoded, all;
      if (archives.has(p.raw)) ({ decoded, all } = streamedSamples(archivedChunks(archives.get(p.raw)), map, receipt));
      else {
        const text = sealed(path.join(root, p.raw), false);
        decoded = decodeSamples(interior(text, receipt), map, receipt.enginePid);
        all = decodeSamples(text, map, receipt.enginePid);
      }
      check(decoded.samples === p.samples && decoded.period === p.period && decoded.foreignSamples === 0, 'raw sample totals mismatch');
      check(all.foreignSamples === 0 && p.edgeSamples === all.samples - decoded.samples, 'foreign/edge sample mismatch');
      const rows = normalize(p.rows, p.samples, p.period);
      assert.deepEqual(rowSignature(rows), rowSignature(decoded.rows), 'raw sample attribution mismatch');
      profiles.push({ samples: p.samples, period: p.period });
      for (const f of rows) {
        if (f.category === 'wasm') check(names.has(f.name), 'unbound Wasm function name');
        const t = totals.get(key(f)) || { name: f.name, category: f.category, samples: 0, period: 0, observed: 0 };
        t.samples += f.samples; t.period += f.period; t.observed++; totals.set(key(f), t);
      }
    }
    const samples = profiles.reduce((n, p) => n + p.samples, 0), period = profiles.reduce((n, p) => n + p.period, 0);
    check(samples === r.samples && period === r.period, 'aggregate CPU denominator mismatch');
    const rows = normalize(r.rows, samples, period);
    assert.deepEqual(rowSignature(rows), rowSignature([...totals.values()]), 'aggregate CPU leaves mismatch');
    for (const f of rows) f.observed = totals.get(key(f)).observed;
    // No named Wasm leaves means function attribution is unsupported, NOT zero CPU.
    reports.push({ app: r.app, engine: r.engine, samples, period, rows, profiles,
      mappingSupported: rows.some(f => f.category === 'wasm') });
  }
  for (const app of games.keys()) for (const engine of ['v8', 'sm']) check(seen.has(app + '/' + engine), 'missing game/engine report');
  check(verification.profileReports === reports.length && verification.strictTrials === games.size * plan.repeats * 6,
    'verification trial count mismatch');
  reports.sort((a, b) => compare(a.app, b.app) || compare(a.engine, b.engine));
  const frequencies = [], countSeen = new Set();
  for (const manifestPath of [...(options.counts || [])].sort(compare)) {
    check(path.basename(manifestPath) === 'manifest.json', 'count input must be manifest.json'); record(manifestPath);
    for (const p of loadProfiles(path.dirname(manifestPath))) {
      const b = p.binding;
      check(p.histogram?.thread === 'all', 'count source lacks all-instance histogram');
      check(b.schemaVersion === 1 && b.kind === 'fixed-window-count-source' && b.synthetic === false &&
        b.actualCpuAttribution === null && b.cpuReceipt === null && typeof b.reviewedBy === 'string' && b.reviewedBy,
      'invalid count-only provenance');
      check(suite.some(e => e.app === b.app) && !countSeen.has(b.app), 'missing/duplicate frequency game'); countSeen.add(b.app);
      check(b.scope?.allThreads === true && b.scope.execution === 'cooperative' && b.scope.overlap === 'disjoint' &&
        int(b.scope.startBatch) && int(b.scope.endBatch) && b.scope.endBatch > b.scope.startBatch &&
        digest(b.identity?.snapshotTwin), 'invalid count scope/module identity');
      for (const ref of [b.snapshot, b.replay, ...Object.values(b.sources).filter(Boolean)]) {
        check(ref && digest(ref.sha256), 'missing count artifact binding');
        const file = contained(path.dirname(manifestPath), ref.path);
        check(fileHash(file) === ref.sha256, 'count artifact SHA-256 mismatch'); record(path.join(path.dirname(manifestPath), ref.path), ref.sha256);
      }
      const views = decodeSources(p, { recipe: { app: b.app, work: { startBatch: b.scope.startBatch, endBatch: b.scope.endBatch } } });
      frequencies.push({ app: b.app, module: b.identity.snapshotTwin, scope: b.scope, views, manifestPath });
    }
  }
  return { suite, reports, frequencies, names, binding, refs: refs.sort((a, b) => compare(a.path, b.path)),
    candidates: rankShared(reports), inventory, strictTrials: verification.strictTrials, repeats: plan.repeats, options };
}

const directions = {
  $uop_fast: 'Inspect dispatch/entry state traffic; collect internal operation CPU attribution before selecting an operation-specific change.',
  $decode_block: 'Cache reusable decoder metadata; separate fresh-block decoding from invalidation/publication before an A/B.',
  $th_load32_rop: 'Specialize contiguous mapped loads while preserving cross-page faults and watched-page behavior.',
  $branch_end_at: 'Cache branch-end metadata and reduce repeated patch bookkeeping with invalidation preserved.',
  $uop_x87: 'Reduce repeated x87 dispatch and state materialization; preserve stack tags, precision and exception behavior.',
  $fpu_exec_mem_direct: 'Reuse decoded x87 memory operand metadata across valid spans; preserve memory faults and extended precision.',
  $phys80_materialize: 'Reduce repeated x87 physical-register materialization, preserving extended precision and exceptions.',
  $d_first: 'Replace repeated ID-test chains with an exact lookup table; preserve every default and constant.',
  $th_fpu_mem_ro: 'Reduce repeated x87 memory operand/state loads while preserving fault order and precision.',
  $th_store32_rop: 'Specialize contiguous mapped stores with watched writes and invalidation preserved.',
  $th_uop_enter: 'Reduce interpreter-to-uop entry state traffic; preserve service handoffs and resumable state.',
  $page_resolve: 'Reuse mapping-stable page resolution within validated spans; invalidate cached mappings on retirement.',
  $th_alu_r_m8_ro: 'Specialize byte ALU memory operands while preserving flags, read faults and register width.',
  $th_alu_r16_m16_ro: 'Specialize 16-bit ALU memory operands while preserving flags and cross-page access order.',
  $page_retire_at: 'Reduce repeated retirement metadata scans while preserving every watched-page invalidation.',
  $th_inc_r: 'Reduce register increment state traffic while preserving carry and width-specific flags.',
  $bx_hot_bump: 'Reduce repeated hot-slot loads/stores while preserving sticky collisions, aging and compilation thresholds.'
};
function direction(name) {
  return directions[name] || 'Inspect ' + name + ' native loads/checks; isolate one redundant state access for a semantics-preserving A/B on both engines.';
}
function render(d, command) {
  const out = [], line = s => out.push(s), table = (heads, rows) => {
    line('| ' + heads.join(' | ') + ' |'); line('|' + heads.map(() => '---').join('|') + '|');
    for (const row of rows) line('| ' + row.map(cell).join(' | ') + ' |'); line('');
  };
  line('# Corpus hot paths\n');
  line('Generated retained-evidence view for T-cdda2617. Coverage is partial: ' + new Set(d.reports.map(r => r.app)).size +
    ' of ' + d.suite.length + ' suite directories in the supplied metadata have native CPU samples. Count histograms cover ' + d.frequencies.length +
    ' suite entries. This does not complete the all-suite Dashboard census.\n');
  line('Regenerate from the repository root (no collection or timing):\n');
  line('```sh\n' + command + '\n```\n');
  line('CPU shares use exclusive user-CPU leaf periods divided by ALL included engine periods, including UNKNOWN, native/JS residual, JIT, GC and replay-host work. The sample-period sum is a statistical weight, not an independently measured window CPU total. No inclusive-stack summing, count weighting or CPU-ms prediction is used. Mapping and category labels follow the retained profiler; heuristic named JIT/GC/host categories are lower bounds.\n');
  line('The generator verifies the supplied sealed analysis, exact mapping and compiler-facts bindings, each sampled receipt’s module/WARP/full replay hash/counts/window, and re-decodes every supplied raw sample file inside the acknowledged monotonic window. The supplied manifest establishes byte identity, not independent authenticity. Historical source reconstruction and all ' + d.strictTrials + ' strict trials remain predecessor evidence; this command does not rerun them.\n');
  line('## Suite coverage (supplied metadata)\n');
  if (d.inventory) line('Frozen metadata captured ' + cell(d.inventory.capturedAt) + ' from ' + code(d.inventory.source) + '. Original recipe hashes below are inventory assertions; recipes are not re-read during frozen-inventory regeneration. Refresh the inventory to include later suite changes with `node tools/corpus-hotpaths.cjs inventory --suite=SOURCE_DIRECTORY --out=NEW_INVENTORY.json`, then supply that file through `--suite`. This captures selected recipe metadata only, without copying runtime artifacts.\n');
  line('Every immediate suite directory is listed, including missing recipes. Metadata kinds describe retained declarations, not fresh qualification. App IDs remain exact: similar names are not silently merged. Recipe SHA-256 values are retained below. Missing profiles are not assigned zero weight.\n');
  table(['App', 'Recipe kind', 'Recipe SHA-256', 'Native CPU coverage', 'Frequency coverage'], d.suite.map(e => {
    const rs = d.reports.filter(r => r.app === e.app), f = d.frequencies.find(f => f.app === e.app);
    return [code(e.app), e.kind, e.recipeSha256 ? code(e.recipeSha256) : 'missing', rs.length ? rs.map(r => r.engine + ': ' + r.samples + ' samples' + (r.mappingSupported ? '' : ', function mapping UNSUPPORTED')).join('; ') :
      (e.app === 'captain_claw_demo' ? 'missing in supplied CPU census; historical Claw profile excluded' : 'missing'),
    f ? Object.keys(f.views).sort(compare).join(', ') + ' (separate instrumented collection)' : 'handler/block/API missing in supplied inputs'];
  }));
  line('Historical [Claw CPU samples](claw-cpu-profile-20261202.md) (V8 948; SM 1,044) are excluded from this supplied CPU denominator and ranking. Its newer count module differs from the canonical CPU module. [Four-game collection](multigame-cpu-census-20261202.md) records capsule limitations: LF2 reduced three-fighter index; Heroes III edge panning, not combat; Elasto cliff movement; BG2 dungeon/Imoen route. These windows do not represent every scene.\n');
  line('## Per-game CPU denominators\n');
  const categories = ['wasm', 'jit', 'replay-host', 'gc', 'native-or-js-residual', 'unattributed'];
  table(['App', 'Engine', 'Samples', 'Period ns', 'Wasm', 'Named JIT', 'Replay-host', 'Named GC', 'Native/JS residual', 'UNKNOWN'], d.reports.map(r =>
    [code(r.app), r.engine, r.samples, r.period, ...categories.map(c => pct(r.rows.filter(f => f.category === c).reduce((n, f) => n + f.share, 0)))]));
  line('SpiderMonkey function attribution is UNSUPPORTED in captures without usable Wasm mappings; its UNKNOWN samples remain in the denominator. Zero named samples, rounded 0.00%, or no observed leaf do not prove zero work. V8 names and frequencies never substitute for SpiderMonkey CPU shares.\n');
  line('## Top shared V8 candidates\n');
  line('Score = sum of actual leaf CPU periods / sum of eligible whole CPU periods, pooled over every supplied function-mapped V8 report and all its captures. Whole periods retain UNKNOWN, native/JS residual, JIT, GC and replay-host work; unobserved leaves contribute zero numerator. The denominator includes eligible games even when a leaf fails persistence there. This is a conditional mapped-V8 score, not whole-suite coverage or absolute CPU saved. Eligibility requires observations in at least 80% of repetitions in at least two games (' + Math.ceil(d.repeats * 0.8) + '/' + d.repeats + ' here). “Games affected” means that sampling criterion, not a proven benefit. Ranking uses unrounded values, ties by exact name.\n');
  const population = sharedPopulation(d.reports), games = population.games.map(r => r.app);
  line('Eligible shared-score population: ' + games.length + ' mapped V8 reports; ' + population.games.reduce((n, r) => n + r.profiles.length, 0) + ' captures; ' + population.period + ' whole period ns. Apps: ' + (games.map(code).join(', ') || 'none') + '. All SpiderMonkey reports and unsupported V8 reports are excluded from this score; their whole periods and UNKNOWN remain disclosed above. Unprofiled suite entries have missing coverage and no invented denominator.\n');
  const unsupported = d.reports.filter(r => r.engine === 'v8' && !r.mappingSupported);
  line('Unsupported V8 reports excluded from the shared denominator: ' + (unsupported.map(r => code(r.app) + ' (' + r.period + ' whole period ns)').join(', ') || 'none') + '.\n');
  table(['Function [index]', 'Pooled CPU share', 'Leaf / eligible whole period ns', ...games.map(app => app + ' CPU share'), 'Games affected (robustly observed)', 'Concrete candidate'], d.candidates.map(c =>
    [code(c.name) + ' [' + d.names.get(c.name) + ']', pct(c.score), c.period + ' / ' + c.wholePeriod, ...games.map(app => pct(c.perGame.find(g => g.app === app).share)),
      c.affected.map(g => g.app + ' (' + g.observed + '/' + g.repetitions + ')').join(', '), direction(c.name)]));
  line('Only ' + d.candidates.length + ' eligible candidates are shown (maximum 15). These are investigation hypotheses, not validated speedups. `$uop_fast` is an enclosing function; its CPU cannot be divided among internal operation IDs using visit counts. Every future optimization requires isolated fixed-work A/B measurements and native disassembly on both engines under [the perf method](../perf-method.md).\n');
  line('## Per-game leading V8 leaves\n');
  for (const r of d.reports.filter(r => r.engine === 'v8')) {
    line('### ' + code(r.app) + '\n');
    table(['Leaf [index]', 'Samples / all samples', 'CPU share', 'Observed repetitions'], r.rows.filter(f => f.category === 'wasm').slice(0, 10).map(f =>
      [code(f.name) + ' [' + d.names.get(f.name) + ']', f.samples + ' / ' + r.samples, pct(f.share), f.observed + '/' + r.profiles.length]));
  }
  line('## Frequency dimensions (counts, not CPU attribution)\n');
  line('Only explicitly supplied count manifests are consumed; unrelated files are not guessed to be matching profiles. Views overlap and have separate denominators. Blocks remain app-qualified; identical guest addresses do not identify shared code. No CPU weight or CPU ranking is inferred from handler/block/API/uop/loop frequency.\n');
  if (!d.frequencies.length) line('All supplied frequency dimensions are missing.\n');
  for (const f of d.frequencies) {
    line('### ' + code(f.app) + '\n');
    line('Separate instrumented module ' + code(f.module) + ', batch [' + f.scope.startBatch + ', ' + f.scope.endBatch + '), all cooperative instances. Manifest: ' + code(f.manifestPath) + '. These counts are not joined to the historical CPU profile.\n');
    table(['Dimension', 'Unit', 'Denominator', 'Retained rows', 'UNKNOWN count', 'Known non-loop count'], Object.entries(f.views).sort(([a], [b]) => compare(a, b)).map(([k, v]) =>
      [k, v.unit, v.denominator, v.rows.length, v.unknownCount, v.knownNonLoopCount || 0]));
    for (const dim of ['handler', 'block', 'api', 'uop', 'loopClass']) {
      const v = f.views[dim]; if (!v) { line(dim + ': missing.\n'); continue; }
      line('Leading ' + dim + ' frequencies (top 10; omitted rows remain in the denominator):\n');
      table(['Key', 'Count', 'Share of ' + v.unit], [...v.rows].sort((a, b) => b[1] - a[1] || compare(String(a[0]), String(b[0]))).slice(0, 10).map(([k, n]) => [code(k), n, pct(n / v.denominator)]));
    }
  }
  line('## Missing evidence and supported collection recipe\n');
  line('No count manifest was supplied for ' + d.suite.filter(e => !d.frequencies.some(f => f.app === e.app)).length + ' of ' + d.suite.length + ' suite entries; their handler/block/API dimensions remain missing. Original browser rendering/audio/filesystem import bodies are replaced by strict replay callbacks, so their CPU is unknown. Guest-PC, per-instance and internal-uop CPU shares, default browser tiers, kernel CPU and fixed-window sampling overhead are unavailable. Sample correlation and profiler perturbation limit precision; the predecessor’s whole-process overhead receipts are not window CPU denominators.\n');
  line('For future authorized frequency collection, recover the exact recipe input/settings and matching counter-capable module/snapshot; run the original emulator route with a bounded supervisor and all-instance cooperative flags below. These are native emulator counter flags, not options for `wasm-replay.js`: strict replay does not regenerate runner histograms. If counter instrumentation changes the module, retain a separately verified capsule and keep its frequencies separate. Do not mix an old snapshot with a new module or disable uop execution to expose counts.\n');
  line('```sh\nnode test/run.js --app=APP --snapshot-load=MATCHING.wasnap [EXACT_RECIPE_ARGUMENTS] \\\n  --handler-hist-thread=all --handler-hist-start=A --handler-hist-stop=B \\\n  --hist-json=NEW_RUN/histogram.json --hist-json-blocks=0 --trace-api-counts \\\n  --max-batches=AFTER_B --max-seconds=FINITE\n```\n');
  line('Use the embedded API window deltas, not the invocation-wide top-N console section. Require complete=true, all instances, no block drops/errors, and complete internal-uop attribution; preserve handler-table and source/module identities. If internal-uop attribution is unknown, retain UNKNOWN and report the incomplete dimension instead of estimating CPU. Optional loop classification uses `node tools/loop-class-share.js NEW_RUN/histogram.json --exe=PINNED_EXE --pe=NAME=PINNED_DLL --max-span=160 --json` with matching load bases and media hashes (emulator compatibility analysis only). Bind outputs, snapshot, replay and module identity in the count-only manifest contract used by `tools/perf-census.cjs.loadProfiles/decodeSources`, then add `--counts=NEW_RUN/manifest.json` to this command. See [counter contracts](../re-notes/census-counters-20261202.md) and [the retained Claw recipe](../re-notes/claw-census-uops-20261202.md). No collection was performed by this generator.\n');
  line('## Input references and reproducibility\n');
  line('The manifest, plan, mapping binding and compiler facts are retained inputs. Raw profiles are verified in place or streamed from explicitly mapped, fully verified closed-evidence archives; none is extracted or committed. Missing files, invalid schemas, ambiguous names, broken hashes, duplicate games or incomplete planned engine/profile coverage fail closed. Unprofiled suite entries remain visible. Exact hashes below pin the inputs read by this generation. Live-directory mode can change coverage or refuse a measured recipe mismatch. Frozen-inventory mode verifies the explicitly supplied inventory instead; raw recipe hashes are captured identities, not fresh file checks.\n');
  line('Suite metadata inventory SHA-256: ' + code(sha(JSON.stringify(d.suite.map(({ app, kind, recipeSha256 }) => ({ app, kind, recipeSha256 }))))) + '.\n');
  line('Mapping source Git ' + code(d.binding.sourceCommit) + '; source patch ' + code(d.binding.sourcePatchSha256) + '; verified original function bodies ' + d.binding.allOriginalCodeBodiesIdentical + '; compiler inputs ' + d.binding.allSourceInputsMatch + '. This is the predecessor’s historical binding, not a mapping inferred from the current source tree.\n');
  table(['Input path', 'SHA-256'], d.refs.map(r => [code(r.path), code(r.sha256)]));
  return out.join('\n').trimEnd() + '\n';
}
function main(args = process.argv.slice(2)) {
  if (args[0] === 'completed') return require('./corpus-completed.cjs').main(args.slice(1));
  const capture = args[0] === 'inventory'; if (capture) args = args.slice(1);
  const options = { counts: [] }, allowed = ['suite', 'analysis', 'plan', 'map', 'binding', 'manifest', 'verification', 'out'];
  for (const arg of args) {
    const m = /^--([a-z]+)=(.+)$/.exec(arg); check(m && [...allowed, 'counts', 'archives'].includes(m[1]), 'expected explicit --name=PATH arguments');
    if (m[1] === 'counts') options.counts.push(m[2]);
    else { check(options[m[1]] === undefined, 'duplicate CLI option'); options[m[1]] = m[2]; }
  }
  if (capture) {
    check(options.suite && options.out && Object.keys(options).length === 3 && !options.counts.length, 'inventory requires only --suite and --out');
    captureInventory(options.suite, options.out); console.log('Suite metadata inventory written'); return;
  }
  for (const name of allowed) check(options[name], 'missing --' + name);
  const command = 'node tools/corpus-hotpaths.cjs ' + args.map(a => /^[A-Za-z0-9_./=:-]+$/.test(a) ? a : "'" + a.replace(/'/g, "'\\''") + "'").join(' ');
  const d = load(options), report = render(d, command);
  const inputs = new Set(d.refs.map(r => fs.realpathSync(r.path)));
  check(!inputs.has(path.resolve(options.out)) && (!fs.existsSync(options.out) || !inputs.has(fs.realpathSync(options.out))), 'output overlaps input evidence');
  fs.writeFileSync(options.out, report);
  console.log(JSON.stringify({ status: 'partial-corpus', suiteEntries: d.suite.length, cpuGames: new Set(d.reports.map(r => r.app)).size,
    frequencyGames: d.frequencies.length, sharedCandidates: d.candidates.length, reportSha256: sha(report) }));
}
module.exports = { archivedChunks, sampleLines, fileHash, direction, captureInventory, normalize, suiteEntries, rankShared, load, render, main, interior, sha };
if (require.main === module) { try { main(); } catch (e) { console.error(e.message); process.exitCode = 1; } }
