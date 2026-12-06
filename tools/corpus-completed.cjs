'use strict';
// Completed, original-capsule corpus aggregation. Offline only: no engine,
// collector, network client or guest execution. All input paths are explicit.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const P = require('./wasm-replay-profile.cjs');
const C = require('./corpus-hotpaths.cjs');
const check = (v, s) => assert.ok(v, s);
const integer = n => Number.isSafeInteger(n) && n >= 0;
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const categories = ['wasm', 'jit', 'gc', 'replay-host', 'native-or-js-residual', 'unattributed'];
// Native ranges identify the enclosing compiled body. Without an inline-site
// map, even a leaf IP cannot establish exclusive CPU for a WAT function.
const attribution = Object.freeze({
  unit: 'exclusive-physical-leaf-native-owner',
  sourceExclusivePeriod: null, sourceInclusivePeriod: null,
  internalPrimitivePeriod: null, nativeInlining: 'unresolved'
});
function ownerFamily(row) {
  if (row.category !== 'wasm') return row.category;
  if (!row.sourceBound) return 'wasm-source-unknown';
  if (row.name.startsWith('$handle_')) return 'WinAPI-named-owner';
  if (row.name.startsWith('$th_')) return 'handler-named-owner';
  return 'other-source-owner';
}

function archive(file, expected) {
  const verified = P.verifyRetainedEvidence(file, { expectedSha256: expected.archiveSha256, expectedBytes: expected.archiveBytes });
  const fd = fs.openSync(file, 'r'), header = Buffer.alloc(12);
  try { check(fs.readSync(fd, header, 0, 12, 0) === 12, 'short archive header'); }
  finally { fs.closeSync(fd); }
  let offset = 12 + header.readUInt32LE(8);
  const objects = new Map(verified.manifest.objects.map(o => {
    const item = { ...o, offset }; offset += o.gzipBytes; return [o.sha256, item];
  }));
  const files = new Map(verified.manifest.files.map(f => [f.path, f]));
  const chunks = name => {
    const row = files.get(name); check(row, 'missing archive member ' + name);
    return C.archivedChunks({ file, row, objects });
  };
  const get = name => {
    check(files.get(name)?.bytes <= 128 * 1024 * 1024, 'metadata member size limit');
    return Buffer.concat([...chunks(name)]);
  };
  return { chunks, get, json: name => JSON.parse(get(name)), files };
}

// Address ownership requires the same exact optimized native code at both
// acknowledged endpoints. Labels alone never establish Wasm ownership.
function stableRanges(ar, mode, map, receipt) {
  const binding = ar.json(mode + '/native-binding.json');
  check(binding.pid === receipt.enginePid && binding.moduleSha256 === receipt.moduleSha256 &&
    binding.executableSha256 === receipt.executableSha256, 'native receipt binding');
  const ends = ['start', 'end'].map(label => {
    const dump = P.parseJitdump(ar.get(mode + '/' + label + '.jitdump'), { allowPartial: true });
    return (receipt.config.engine === 'sm' ? P.bindSmRanges : P.bindV8Ranges)(
      dump, map, binding, ar.get(mode + '/' + label + '.proc-maps').toString());
  });
  const key = r => [r.begin, r.end, r.codeIndex, r.codeSha256, r.functionIndex].join(':');
  const last = new Set(ends[1].map(key)), stable = ends[0].filter(r => last.has(key(r)));
  check(stable.length > 0, 'no stable native ranges');
  const stored = ar.json(mode + '-native.json');
  assert.deepEqual(stored.binding, binding, 'stored native binding');
  assert.deepEqual(stable.map(key), stored.ranges.map(r => key({ ...r, begin: BigInt(r.begin), end: BigInt(r.end) })), 'stored native range mismatch');
  stable.sort((a, b) => a.begin < b.begin ? -1 : 1);
  for (let i = 1; i < stable.length; i++) check(stable[i - 1].end <= stable[i].begin, 'overlapping native ranges');
  return stable;
}

function decode(chunks, map, receipt, ranges) {
  const begin = BigInt(receipt.boundaries[0].afterMonotonicNs), end = BigInt(receipt.boundaries[1].beforeMonotonicNs);
  check(begin < end, 'invalid acknowledged interval');
  const rows = new Map(); let samples = 0, period = 0, edgeSamples = 0;
  function consume(line, next) {
    const m = /^\s*(.*?)\s+(\d+)\/(\d+)\s+(\d+)(?:\.(\d{1,9}))?:\s+(\d+)\s+cpu-clock:u:\s*(.*)$/.exec(line);
    if (!m) { check(!line.includes('cpu-clock:u:'), 'unparsed sample header'); return; }
    check(+m[2] === receipt.enginePid, 'foreign CPU sample');
    const t = BigInt(m[4]) * 1000000000n + BigInt((m[5] || '').padEnd(9, '0'));
    if (t < begin || t > end) { edgeSamples++; return; }
    const leaf = /^\s*([0-9a-f]+)\s+(.+?)\s*$/.exec(m[7] || next);
    check(leaf, 'sample has no leaf');
    const ip = BigInt('0x' + leaf[1]); let lo = 0, hi = ranges.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (ranges[mid].begin <= ip) lo = mid + 1; else hi = mid; }
    const range = lo && ip < ranges[lo - 1].end ? ranges[lo - 1] : null;
    let row;
    if (range) {
      check(range.moduleSha256 === map.moduleSha256 && range.executableSha256 === receipt.executableSha256 && range.tier === 'optimized', 'sample native identity');
      const f = map.functions[range.functionIndex]; check(f && !f.imported, 'invalid native function');
      row = { category: 'wasm', name: f.sourceName || 'wasm-function[' + f.index + '] (source unknown)', sourceBound: !!f.sourceName, functionIndex: f.index,
        attribution };
    } else {
      const d = P.decodeSamples(line + '\n' + (!m[7] ? next + '\n' : ''), map, receipt.enginePid);
      check(d.samples === 1, 'sample decoder disagreement');
      row = { category: d.rows[0].category, name: d.rows[0].name, sourceBound: false };
      if (row.category === 'wasm') { row.category = 'native-or-js-residual'; row.name = 'UNBOUND ' + d.rows[0].symbol; }
    }
    const weight = +m[6]; check(integer(weight) && weight > 0, 'invalid sample weight');
    const key = JSON.stringify([row.category, row.name]), old = rows.get(key) || { ...row, samples: 0, period: 0 };
    old.samples++; old.period += weight; rows.set(key, old); samples++; period += weight;
    check(integer(period), 'CPU denominator overflow');
  }
  let previous;
  for (const line of C.sampleLines(chunks)) { if (previous !== undefined) consume(previous, line); previous = line; }
  if (previous !== undefined) consume(previous, '');
  check(samples > 0, 'no interior samples');
  return { samples, period, edgeSamples, rows: [...rows.values()].sort((a, b) => b.period - a.period || compare(a.name, b.name)) };
}

function cpu(r) {
  const u = r.cpu?.userMicroseconds, s = r.cpu?.systemMicroseconds;
  check(integer(u) && integer(s) && integer(u + s) && u + s > 0, 'invalid wait4 CPU');
  return u + s;
}
function medianReceipt(trials) {
  check(trials.length >= 5 && trials.length % 2 === 1, 'median requires odd repeated receipts');
  return [...trials].sort((a, b) => cpu(a) - cpu(b) || a.rep - b.rep)[trials.length >> 1];
}
function validateReceipt(r, g, trial, endpoints, pin) {
  check(r.config?.engine === trial.engine && r.config.mode === trial.mode && r.moduleSha256 === g.moduleSha256 &&
    r.logSha256 === g.recordingSha256 && r.executableSha256 === pin.executableSha256 && r.engineVersion === pin.engineVersion, 'trial identity mismatch');
  check(r.config.start === g.work.startBatch && r.config.end === g.work.endBatch && r.config.instances === g.expected.counts.insts, 'trial fixed work mismatch');
  // The executable path/snapshot_blob location may differ between quiet boxes.
  const tier = flags => flags.filter(f => !f.startsWith('--snapshot_blob='));
  assert.deepEqual(tier(r.config.flags), tier(pin.flags), 'engine tier flags mismatch');
  assert.deepEqual(r.config.endpoints, endpoints.endpoints, 'original endpoint mismatch');
  assert.deepEqual(r.config.segmentSha256, g.segmentSha256, 'segment identity mismatch');
  check(r.termination?.status === 0 && r.termination.signal === null, 'failed engine trial');
  const v = r.replay;
  check(v?.ok === true && v.hash?.ok === true && v.hashMode === 'full' && v.flushed === false, 'non-strict replay');
  assert.deepEqual(v.hash.recorded, g.expected.hash); assert.deepEqual(v.hash.replayed, g.expected.hash);
  assert.deepEqual(v.counts, g.expected.counts); assert.deepEqual(v.settings, []); assert.deepEqual(v.looseMismatches, {});
  check(v.firstMark === g.expected.firstMark && v.lastMark === g.expected.lastMark && v.runCalls === g.expected.runCalls, 'replay work mismatch');
  check(r.boundaries?.length === 2 && r.boundaries[0].value === g.work.startBatch && r.boundaries[1].value === g.work.endBatch &&
    r.boundaries[0].action === 'enable' && r.boundaries[1].action === 'disable', 'observer boundaries mismatch');
  r.boundaries.forEach((b, i) => assert.deepEqual(b.observer, { ...endpoints.endpoints[i], counts: b.counts }, 'acknowledged observer mismatch'));
  check(r.custody?.length === 4 && r.custody.every(c => c.pid === r.enginePid && c.executableSha256 === r.executableSha256 &&
    c.startToken === r.custody[0].startToken && c.descendants?.length === 0), 'engine custody mismatch');
  cpu(r);
}

function summarize(profiles, trials, games, repeats) {
  const coverage = [], medians = [], rankings = [];
  for (const g of games) for (const engine of ['v8', 'sm']) {
    const ps = profiles.filter(p => p.app === g.app && p.engine === engine);
    check(ps.length === repeats && new Set(ps.map(p => p.rep)).size === repeats, 'incomplete profile population');
    for (const p of ps) {
      check(p.rows.every(r => categories.includes(r.category) && integer(r.period) && r.period > 0 && integer(r.samples) && r.samples > 0), 'invalid exclusive leaf row');
      check(p.rows.reduce((n, r) => n + r.period, 0) === p.period &&
        p.rows.reduce((n, r) => n + r.samples, 0) === p.samples, 'overlapping or missing leaf attribution');
    }
    const periods = Object.fromEntries(categories.map(c => [c, ps.reduce((n, p) => n + p.rows.filter(r => r.category === c).reduce((n, r) => n + r.period, 0), 0)]));
    const period = ps.reduce((n, p) => n + p.period, 0);
    check(Object.values(periods).reduce((n, p) => n + p, 0) === period, 'lost denominator');
    const ownerFamilies = {};
    for (const r of ps.flatMap(p => p.rows)) {
      const family = ownerFamily(r), total = ownerFamilies[family] ||= { samples: 0, period: 0 };
      total.samples += r.samples; total.period += r.period;
    }
    coverage.push({ app: g.app, engine, profiles: ps.length, samples: ps.reduce((n, p) => n + p.samples, 0), period, periods, ownerFamilies,
      sourceBoundPeriod: ps.reduce((n, p) => n + p.rows.filter(r => r.category === 'wasm' && r.sourceBound).reduce((n, r) => n + r.period, 0), 0) });
    for (const mode of ['plain', 'maps', 'sampled']) {
      const ts = trials.filter(t => t.app === g.app && t.engine === engine && t.mode === mode);
      check(ts.length === repeats && new Set(ts.map(t => t.rep)).size === repeats, 'missing matched controls');
      const t = medianReceipt(ts);
      medians.push({ app: g.app, engine, mode, rep: t.rep, cpuMetric: 'user+system', cpuMicroseconds: cpu(t), cpu: t.cpu,
        receipt: t.receipt, receiptSha256: t.receiptSha256, archive: t.archive });
    }
  }
  for (const engine of ['v8', 'sm']) {
    const population = profiles.filter(p => p.engine === engine && p.app !== 'tomb_raider_2_demo');
    const denominator = population.reduce((n, p) => n + p.period, 0);
    const names = new Set(population.flatMap(p => p.rows.filter(r => r.category === 'wasm' && r.sourceBound).map(r => r.name)));
    const candidates = [...names].map(name => {
      const perGame = games.filter(g => g.app !== 'tomb_raider_2_demo').map(g => {
        const ps = population.filter(p => p.app === g.app), rows = ps.flatMap(p => p.rows.filter(r => r.category === 'wasm' && r.sourceBound && r.name === name));
        return { app: g.app, observed: ps.filter(p => p.rows.some(r => r.category === 'wasm' && r.sourceBound && r.name === name)).length,
          samples: rows.reduce((n, r) => n + r.samples, 0), period: rows.reduce((n, r) => n + r.period, 0), wholePeriod: ps.reduce((n, p) => n + p.period, 0) };
      });
      const period = perGame.reduce((n, g) => n + g.period, 0), affected = perGame.filter(g => g.observed >= Math.ceil(repeats * 0.8));
      return { name, ownerFamily: ownerFamily({ category: 'wasm', sourceBound: true, name }), attribution,
        samples: perGame.reduce((n, g) => n + g.samples, 0), period, wholePeriod: denominator, share: period / denominator, affected, perGame };
    }).filter(r => r.affected.length >= 2).sort((a, b) => b.share - a.share || compare(a.name, b.name)).slice(0, 15);
    rankings.push({ engine, wholePeriod: denominator, profiles: population.length, candidates });
  }
  return { coverage, medians, rankings };
}

function load(configFile, guard = () => {}) {
  const refs = [], seenRefs = new Map();
  const readRef = (ref, json = true) => {
    check(ref && typeof ref.path === 'string' && /^[a-f0-9]{64}$/.test(ref.sha256), 'invalid input reference');
    const actual = C.fileHash(ref.path); check(actual === ref.sha256, 'input hash mismatch ' + ref.path);
    check(!seenRefs.has(ref.path) || seenRefs.get(ref.path) === actual, 'conflicting input identity');
    if (!seenRefs.has(ref.path)) { refs.push(ref); seenRefs.set(ref.path, actual); }
    return json ? JSON.parse(fs.readFileSync(ref.path)) : fs.readFileSync(ref.path);
  };
  const spec = JSON.parse(fs.readFileSync(configFile));
  check(spec.schemaVersion === 1 && spec.kind === 'completed-corpus-inputs', 'invalid completed inputs');
  refs.push({ path: configFile, sha256: C.fileHash(configFile) });
  const accepted = readRef(spec.accepted), frozen = readRef(spec.frozen), plan = readRef(spec.plan), provenance = readRef(spec.provenance);
  const source = readRef(spec.sourceResult), coverage = readRef(spec.coverage);
  check(source.corpusComplete === true && source.acceptedTotalTrials === 210 && source.acceptedTotalProfiles === 70 &&
    coverage.status === 'PASS' && coverage.acceptedTrials === 210 && coverage.acceptedProfiles === 70 &&
    coverage.allOriginalGroupIdentitiesCovered === true && coverage.frozenQueueSha256 === spec.frozen.sha256, 'source completion mismatch');
  check(accepted.fullQueueSha256 === spec.frozen.sha256 && accepted.acceptedTrials === 210 && accepted.acceptedProfiles === 70 &&
    accepted.remainingTrials === 0 && accepted.remainingProfiles === 0 && accepted.completedGroups.length === 70, 'unsealed corpus');
  check(frozen.repeats === 5 && frozen.trials.length === 210 && plan.repeats === 5 && plan.games.length === 7 && plan.cpuMetric === 'user+system', 'frozen plan mismatch');
  check(provenance.status === 'PASS', 'source preflight failed');
  const groups = new Map(accepted.completedGroups.map(g => [g.group, g])); check(groups.size === 70, 'duplicate accepted group');
  let ancestor = accepted;
  for (const ref of spec.lineage) {
    check(ref.path === ancestor.predecessorQueue && ref.sha256 === ancestor.predecessorQueueSha256, 'accepted lineage mismatch');
    ancestor = readRef(ref);
    for (const g of ancestor.completedGroups) {
      const current = groups.get(g.group);
      check(current && current.archiveSha256 === g.archiveSha256 && current.archiveBytes === g.archiveBytes &&
        current.app === g.app && current.engine === g.engine && current.rep === g.rep, 'inherited accepted identity mismatch');
    }
  }
  check(!ancestor.predecessorQueue, 'incomplete accepted lineage');
  const queue = new Map(frozen.trials.map(t => [t.label, t])); check(queue.size === 210, 'duplicate frozen trial');
  const maps = new Map(), endpoints = new Map();
  const base = readRef(spec.base, false), baseMap = P.moduleMap(base), facts = readRef(spec.facts);
  check(provenance.bindings.every(b => b.baseSha256 === spec.base.sha256 && b.factsSha256 === spec.facts.sha256 && b.compiler === facts.compiler), 'source facts identity');
  for (const b of provenance.bindings) {
    const map = readRef(spec.maps.find(r => r.sha256 === b.mapSha256));
    check(map.moduleSha256 === b.moduleSha256 && !maps.has(map.moduleSha256), 'duplicate module map');
    assert.deepEqual(b.sourceInputs, facts.inputs, 'source input binding');
    maps.set(map.moduleSha256, map);
  }
  for (const g of plan.games) {
    guard();
    const original = readRef(spec.recipes.find(r => r.sha256 === g.recipeSha256));
    assert.deepEqual(original.work, g.work, 'original recipe work'); check(original.app === g.app, 'original recipe app');
    const moduleRef = plan.files.find(f => f.remote === '/home/user/bench/' + g.app + '/module.wasm');
    const bytes = readRef({ path: moduleRef.local, sha256: g.moduleSha256 }, false), actualMap = P.moduleMap(bytes), map = maps.get(g.moduleSha256);
    check(map, 'missing source map');
    for (const fn of baseMap.functions.filter(f => !f.imported)) {
      const t = actualMap.functions[fn.index]; check(t && !t.imported, 'original function missing');
      check(bytes.subarray(t.begin, t.end).equals(base.subarray(fn.begin, fn.end)), 'original source body mismatch');
    }
    for (const fn of facts.module.functions) check(map.functions[fn.index]?.sourceName === fn.name, 'source name mismatch');
    // Ranges bind to the actual binary, not a supplied index/name assertion.
    for (const f of actualMap.functions) {
      const supplied = map.functions[f.index]; check(supplied && supplied.imported === f.imported && supplied.declaredName === f.declaredName, 'module map mismatch');
    }
    const admission = provenance.admissions.find(a => a.app === g.app);
    check(admission?.recipeSha256 === g.recipeSha256 && admission.moduleSha256 === g.moduleSha256, 'original admission mismatch');
    endpoints.set(g.app, readRef(spec.endpoints.find(e => e.sha256 === admission.endpointSha256)));
    // Verify all original WARP segments in place; no expanded raw staging.
    for (const f of plan.files.filter(f => f.remote.startsWith('/home/user/bench/' + g.app + '/window.warp'))) readRef({ path: f.local, sha256: f.sha256 }, false);
  }
  const trials = [], profiles = [], observations = new Set(), labels = new Set();
  check(spec.archives.length === 70 && new Set(spec.archives.map(a => a.group)).size === 70, 'archive coverage mismatch');
  for (const input of spec.archives) {
    guard();
    const acceptedGroup = groups.get(input.group); check(acceptedGroup, 'unaccepted archive');
    check(input.sha256 === acceptedGroup.archiveSha256, 'accepted archive identity');
    const ar = archive(input.path, acceptedGroup), group = ar.json('group.json'), g = plan.games.find(g => g.app === group.app);
    refs.push({ path: input.path, sha256: input.sha256 });
    check(group.complete === true && group.failure === null && group.trials.length === 3 && g &&
      group.app === acceptedGroup.app && group.engine === acceptedGroup.engine && group.rep === acceptedGroup.rep, 'incomplete/mismatched group');
    check(new Set(group.trials.map(t => t.mode)).size === 3, 'duplicate group mode');
    for (const t of group.trials) {
      const label = group.app + '-' + t.engine + '-' + t.mode + '-' + t.rep, planned = queue.get(label);
      check(planned && !labels.has(label) && t.engine === group.engine && t.rep === group.rep, 'unexpected/duplicate trial'); labels.add(label);
      check(planned.moduleSha256 === g.moduleSha256 && planned.recipeSha256 === g.recipeSha256 &&
        planned.endpointSha256 === provenance.admissions.find(a => a.app === g.app).endpointSha256, 'frozen trial mismatch');
      const r = ar.json(t.mode + '/receipt.json');
      validateReceipt(r, g, planned, endpoints.get(g.app), accepted.enginePins[t.engine]);
      assert.deepEqual(r.cpu, t.cpu, 'group CPU receipt mismatch'); check(t.pid === r.enginePid, 'group PID mismatch');
      const receipt = t.mode + '/receipt.json';
      trials.push({ app: g.app, engine: t.engine, mode: t.mode, rep: t.rep, cpu: r.cpu, archive: input.path, receipt, receiptSha256: ar.files.get(receipt).sha256 });
      if (t.mode === 'plain') continue;
      const ranges = stableRanges(ar, t.mode, maps.get(g.moduleSha256), r);
      if (t.mode !== 'sampled') continue;
      for (const name of ['inject', 'script']) {
        const p = ar.json('sampled/' + name + '.json');
        check(p.ok && p.status === 0 && p.signal === null && p.error === null && !p.timedOut && !p.outputLimit, 'failed sample export');
      }
      const observation = [input.path, r.enginePid, r.boundaries[0].afterMonotonicNs, r.boundaries[1].beforeMonotonicNs].join('/');
      check(!observations.has(observation), 'duplicate observation'); observations.add(observation);
      const decoded = decode(ar.chunks('sampled/samples.txt'), maps.get(g.moduleSha256), r, ranges), interior = ar.json('interior.json');
      check(decoded.samples === interior.samples && decoded.period === interior.period && decoded.samples === t.samples && decoded.period === t.period, 'interior summary disagreement');
      profiles.push({ app: g.app, engine: t.engine, rep: t.rep, moduleSha256: g.moduleSha256, nativeRanges: ranges.length,
        source: { archive: input.path, archiveSha256: input.sha256, samplesMember: 'sampled/samples.txt',
          samplesSha256: ar.files.get('sampled/samples.txt').sha256, receipt, receiptSha256: ar.files.get(receipt).sha256,
          beginMonotonicNs: r.boundaries[0].afterMonotonicNs, endMonotonicNs: r.boundaries[1].beforeMonotonicNs }, ...decoded });
    }
  }
  check(trials.length === 210 && profiles.length === 70 && labels.size === queue.size, 'corpus coverage incomplete');
  return { schemaVersion: 2, kind: 'completed-source-bound-corpus', cpuMetric: 'user+system', attribution,
    sampleCpuMetric: 'cpu-clock:u', sampleScope: 'acknowledged-replay-interior',
    receiptCpuScope: 'whole-engine-all-threads-including-startup-restore-verification',
    enginePins: accepted.enginePins, strictTrials: trials.length,
    profileCount: profiles.length, profiles, trials, ...summarize(profiles, trials, plan.games, plan.repeats),
    games: plan.games, refs, sourceBindings: provenance.bindings.map(({ sourceInputs, ...b }) => ({ ...b, sourceInputs: Object.keys(sourceInputs).length })) };
}

function render(d, command) {
  const out = ['# Corpus hot paths', '', 'Completed retained corpus for **T-cdda2617 / T-797f7d86**: 210/210 matched plain/maps/sampled trials, 70/70 profiles, five repetitions on each engine for seven original games. This is the completed frozen queue, not all Dashboard games or current-main performance. No new profiling, engine execution, game run or benchmark box was used.', '',
    '**Retired rejected GetCaps evidence and every ranking derived from it remain WITHDRAWN.** Only the original clean capsules and their explicitly accepted native groups enter this aggregate. Historical failed scopes remain failed and excluded.', '',
    'Regenerate from the repository root using the retained, hash-pinned descriptor (ignored evidence is required):', '', '```sh', command, '```', '',
    'The command verifies all 70 closed archives and member hashes without extracting raw staging; rechecks original recipe/module/WARP/endpoint pins, strict full replay hashes and all-instance memory/global observers; reconstructs stable optimized native ranges from both endpoint jitdumps and executable maps; and streams every sampled leaf inside the acknowledged monotonic interior. Source names bind to the preserved compiler facts and byte-identical original function bodies in both module layouts. Appended wrappers without source bindings remain outside candidate numerators. Manifest hashes prove retained byte identity, not independent authenticity. Prior source audits and capsule scene qualifications remain inherited evidence.', '',
    'TR2’s one-presentation, mostly presentation-silent route is **diagnostic only**: all its controls and profiles appear below, but it is excluded from shared scores. Elasto includes acceleration, falling and a failure menu; it is not continuous successful riding. Other original scene restrictions still apply. No speedup, current build performance, physical FPS or whole-Dashboard coverage is claimed.', ''];
  const line = s => out.push(s), cell = s => String(s).replace(/\|/g, '&#124;').replace(/[\r\n]/g, ' '), pct = n => (100 * n).toFixed(3) + '%';
  const table = (heads, rows) => { line('| ' + heads.join(' | ') + ' |'); line('|' + heads.map(() => '---').join('|') + '|'); for (const r of rows) line('| ' + r.map(cell).join(' | ') + ' |'); line(''); };
  line('## Attribution contract\n');
  line('The ranked unit is an **exclusive physical leaf in an enclosing optimized native range**. Every sample contributes its period once. Native inlining is unresolved: a named owner can contain inlined callees, macros, dispatch and multiple operations. Source-function exclusive CPU, source-function inclusive CPU (including out-of-line callees), and internal-primitive CPU are all **UNKNOWN**, represented by null in JSON. The native owner is neither of those source CPU metrics. Stack ancestors, nested subpath reports and count histograms are never added to these periods.\n');
  line('Handler and WinAPI names below identify native owners only. Name families (`$th_`, `$handle_`, other) form a disjoint syntactic partition, not inclusive API-family or logical-handler CPU. Guest-block CPU and matched handler/block/WinAPI count profiles are unavailable in this descriptor; counts cannot split enclosing-owner CPU. The separate [uop native-block analysis](uop-fast-internal-cpu-review-20261205.md) has narrower historical IP attribution, but is not an additional workload or additive numerator here.\n');
  line('## Retained engine and workload identity\n');
  table(['Engine', 'Version', 'Executable SHA-256', 'Control flags'], Object.entries(d.enginePins).map(([engine, p]) =>
    [engine, p.engineVersion, p.executableSha256, p.flags.join(' ')]));
  line('These are historical capture engines, not the engines currently installed on the ops box. Native attribution requires optimized endpoint-bound code; maps/sampled modes additionally enable the retained profiler. Executable path flags describe the original box.\n');
  table(['App', 'Captured batches', 'Guest ms', 'Replay calls', 'Presentation events', 'Instances', 'Module SHA-256', 'WARP SHA-256', 'Recipe SHA-256'], d.games.map(g =>
    [g.app, g.work.startBatch + '–' + g.work.endBatch, g.work.guestMilliseconds, g.work.replayCalls, g.work.presentedFrames,
      g.expected.counts.insts, g.moduleSha256, g.recordingSha256, g.recipeSha256]));
  line('Samples cover only the acknowledged replay interior of these captured routes. Startup/restore/verification are excluded from sample ranking; whole-process receipts below include them. Captured gameplay is not a new gameplay qualification: TR2 remains diagnostic, and Elasto mixes acceleration, falling and a failure menu. Original S1100 and incomplete later WARP captures are not inputs. No historical incomingSIGTERM sender is inferred; it remains UNKNOWN.\n');
  line('## Median CPU receipts\n');
  line('Each cell selects the actual middle receipt among all five repetitions by wait4 **USER+SYS** CPU; USER and SYS come from that same receipt. These are whole-engine, all-thread microseconds including compilation, restore, verification and observers. They are not fixed-window CPU, and are never multiplied by leaf shares. Plain/maps/sampled controls are matched within each accepted app/engine/repetition; profiler overhead and cross-box variation prevent interpreting their differences as an optimization.\n');
  table(['App', 'Engine', 'Mode', 'Median USER+SYS µs', 'USER µs', 'SYS µs', 'Rep'], d.medians.map(m => [m.app, m.engine, m.mode, m.cpuMicroseconds, m.cpu.userMicroseconds, m.cpu.systemMicroseconds, m.rep]));
  line('Exact selected archive/member/SHA-256 references, plus all 210 controls and 70 decoded profiles, are retained in the JSON output selected by `--json` in the command above. Median receipt selection is reproducible and ties use repetition order. No independent component medians are combined.\n');
  line('## All accepted CPU denominators\n');
  line('Shares are exclusive cpu-clock:u leaf periods divided by **all** interior engine periods, including UNKNOWN, native/JS residual, JIT, GC and replay-host work. Period ns are statistical sampling weights, not independently measured elapsed/window CPU. Labels for named JIT/GC/replay-host work are heuristic lower bounds; unattributed work stays UNKNOWN/residual. Kernel CPU is absent from these user samples.\n');
  table(['App', 'Engine', 'Profiles', 'Samples', 'Whole period ns', ...categories, 'Source-bound Wasm'], d.coverage.map(r => [r.app, r.engine, r.profiles, r.samples, r.period, ...categories.map(c => pct(r.periods[c] / r.period)), pct(r.sourceBoundPeriod / r.period)]));
  line('Disjoint owner-family attribution (period ns; UNKNOWN remains separate from named owners and native/JS residual):\n');
  const families = ['handler-named-owner', 'WinAPI-named-owner', 'other-source-owner', 'wasm-source-unknown', ...categories.filter(c => c !== 'wasm')];
  table(['App', 'Engine', ...families], d.coverage.map(r => [r.app, r.engine, ...families.map(f => r.ownerFamilies[f]?.period || 0)]));
  line('Zero or absent named samples mean unobserved, not zero CPU cost. Name families do not recover inlined callee identities. Guest-block and internal-primitive attribution are not redistributed from these owner totals.\n');
  for (const ranking of d.rankings) {
    line('## Shared ' + ranking.engine + ' candidates\n');
    line('Population: ' + ranking.profiles + ' captures from original non-TR2 games; **' + ranking.wholePeriod + ' whole period ns**. Score = pooled source-bound native-owner leaf periods / pooled whole periods over ALL five accepted repetitions, including games where the leaf is absent. Eligibility requires observation in at least 4/5 repetitions in at least two games. Missing observations contribute no numerator; UNKNOWN and residual periods stay in the denominator. Engines are ranked separately; neither V8 nor frequency supplies SpiderMonkey CPU.\n');
    const population = d.coverage.filter(r => r.engine === ranking.engine && r.app !== 'tomb_raider_2_demo');
    line('Workload weights are the following sampled period fractions, not equal-game weights, presentation weights or whole-process CPU weights. Different routes retain their identities; this is a declared historical mixture for prioritization, not a comparable-work benchmark. Within one engine, score = sum(game weight × owner leaf share in that game). No cross-engine total is formed.\n');
    table(['App', 'Samples', 'Whole period ns', 'Workload weight'], population.map(r => [r.app, r.samples, r.period, pct(r.period / ranking.wholePeriod)]));
    table(['Native owner / name family', 'Pooled leaf share', 'Samples', 'Leaf period ns', 'Source exclusive / inclusive CPU', 'Robustly observed games', 'Concrete investigation'], ranking.candidates.map(c =>
      ['`' + c.name + '` / ' + c.ownerFamily, pct(c.share), c.samples, c.period, 'UNKNOWN / UNKNOWN', c.affected.map(g => g.app + ' (' + g.observed + '/5)').join(', '), C.direction(c.name)]));
    line('Per-game candidate evidence: each cell is **leaf period ns / whole period ns (leaf samples; observed repetitions)**. These are components of the pooled score, not additional CPU. Native inlining uncertainty applies to every row.\n');
    table(['Native owner', ...population.map(g => g.app)], ranking.candidates.map(c => ['`' + c.name + '`', ...population.map(g => {
      const p = c.perGame.find(p => p.app === g.app);
      return p.period + ' / ' + p.wholePeriod + ' (' + p.samples + '; ' + p.observed + '/5)';
    })]));
    line('Supported candidates: **' + ranking.candidates.length + '** (maximum 15). These are hypotheses, not validated improvements. Per-game periods, persistence and whole denominators remain in the selected JSON output.\n');
  }
  line('## Attribution limits\n');
  line('SpiderMonkey attribution is limited to exact module/engine/site-bound optimized native ranges stable at both acknowledged endpoints. Trampolines, unbound labels, missing/lifetime-ambiguous ranges and unknown source wrappers do not acquire a source name from V8 or from matching index text. Any unsupported work remains in its disclosed denominator. Endpoint stability is the retained native-window contract; it does not establish arbitrary intermediate code lifetime or every browser tier.\n');
  line('Strict replay replaces original browser rendering/audio/filesystem import bodies with replay callbacks: original browser import-body CPU remains UNKNOWN. No guest-PC, internal-uop, per-instance or logical-game-frame CPU is inferred. Counts, if collected separately, are frequency only and are not used here. `$uop_fast` is an enclosing function; visit counts cannot divide its CPU among operations. Future optimizations require isolated fixed-work A/B receipts and native disassembly on both engines under [the perf method](../perf-method.md).\n');
  line('Candidate directions are investigation scope only. The rejected [gl32 reorder](gl32-native-shared-authority-20261205.md), [uop range-check elision](uop-fast-internal-cpu-review-20261205.md), [LDX32 local reuse](ldx32-window-base-review-20261205.md) and [add/neg rewrite](ldx32-add-neg-native-screen-20261205.md) are not proposed again. Historical candidate notes below may use “exclusive function” as shorthand; the exclusive unit established here is the physical native leaf, with source-exclusive/inclusive CPU unresolved. All automatic-review rejected actions remain untouched.\n');
  line('## Source and input identity\n');
  table(['Module SHA-256', 'Map SHA-256', 'Compiler facts SHA-256', 'Original identical bodies', 'Source inputs'], d.sourceBindings.map(b => [b.moduleSha256, b.mapSha256, b.factsSha256, b.identicalOriginalBodies, b.sourceInputs]));
  line('All exact input references and hashes are retained in the selected JSON output; no archive, game media or expanded raw profile is committed. Preserve the descriptor and qualified/open inputs for regeneration. Original recipe identities are verified above; none is rewritten by aggregation.\n');
  if (d.supplement) line(require('./corpus-supplement.cjs').render(d.supplement));
  return out.join('\n').trimEnd() + '\n';
}

function main(args) {
  if (args[0] === 'partial') return require('./corpus-supplement.cjs').main(args.slice(1));
  const options = {};
  for (const arg of args) { const m = /^--(inputs|out|json|supplement)=(.+)$/.exec(arg); check(m && !options[m[1]], 'expected unique --inputs/--out/--json/--supplement'); options[m[1]] = m[2]; }
  check(options.inputs && options.out && options.json, 'completed requires --inputs, --out and --json');
  check(new Set(Object.values(options).map(f => path.resolve(f))).size === Object.keys(options).length, 'overlapping outputs');
  const d = load(options.inputs);
  if (options.supplement) {
    d.supplement = require('./corpus-supplement.cjs').load(options.supplement);
    d.refs.push(...d.supplement.refs);
  }
  const inputs = new Set(d.refs.map(r => fs.realpathSync(r.path)));
  for (const f of [options.out, options.json]) check(!inputs.has(path.resolve(f)) && (!fs.existsSync(f) || !inputs.has(fs.realpathSync(f))), 'output overlaps corpus input');
  const quote = a => /^[A-Za-z0-9_./=:-]+$/.test(a) ? a : "'" + a.replace(/'/g, "'\\''") + "'";
  const command = 'node tools/corpus-hotpaths.cjs completed ' + args.map(quote).join(' ');
  fs.writeFileSync(options.json, JSON.stringify(d, null, 2) + '\n'); fs.writeFileSync(options.out, render(d, command));
  console.log(JSON.stringify({ strictTrials: d.strictTrials, profiles: d.profileCount, candidates: d.rankings.map(r => [r.engine, r.candidates.length]) }));
}
module.exports = { archive, stableRanges, decode, cpu, medianReceipt, validateReceipt, summarize, load, render, main, attribution, ownerFamily };
