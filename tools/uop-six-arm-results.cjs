#!/usr/bin/env node
'use strict';

// Offline aggregation only. Producer receipts remain the correctness authority.
const fs = require('node:fs');
const { isDeepStrictEqual: same } = require('node:util');
const COMMIT = '648a6b87c4cd5f5616fcfd3ce4743ef10f769cd8';
const ARMS = Object.freeze({ control: 0x26ffdb7, A: 0x66ffdb7, B: 0xa6ffdb7,
  C: 0x126ffdb7, D: 0x226ffdb7, all: 0x3e6ffdb7 });
const ENGINES = ['v8', 'sm'];
const WORKLOADS = ['H3walk', 'H2', 'SC', 'BG2'];
const check = (v, m) => { if (!v) throw Error(m); };
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = v => typeof v === 'string' && v.trim().length > 0;
const sha = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
const uint = v => Number.isSafeInteger(v) && v >= 0;
const positive = v => uint(v) && v > 0;
const keys = (v, ks) => object(v) && same(Object.keys(v).sort(), [...ks].sort());
const settings = arm => [{ name: 'set_uop_opt', value: 0 }, { name: 'set_uop_opt', value: ARMS[arm] }];
function median(xs) {
  const a = [...xs].sort((a, b) => a - b), n = a.length;
  return n % 2 ? a[n >> 1] : a[n / 2 - 1] / 2 + a[n / 2] / 2;
}
function qualification(q) {
  return object(q) && q.status === 'passed' && q.source === 'producer' && sha(q.receiptSha256) &&
    ['guestState', 'snapRestored', 'strictCrossings', 'endReached', 'eof', 'finalGuestHash'].every(k => q[k] === true);
}
function work(w) {
  return object(w) && positive(w.presentedFrames) && Array.isArray(w.frameMd5) &&
    w.frameMd5.length === w.presentedFrames && w.frameMd5.every(h => typeof h === 'string' && /^[a-f0-9]{32}$/.test(h)) &&
    object(w.apiCounts) && Object.keys(w.apiCounts).length > 0 && Object.values(w.apiCounts).every(uint) &&
    uint(w.guestStartMs) && uint(w.guestEndMs) && w.guestEndMs > w.guestStartMs &&
    object(w.fixedWork) && uint(w.fixedWork.firstBatch) && uint(w.fixedWork.lastBatch) &&
    w.fixedWork.lastBatch > w.fixedWork.firstBatch;
}
function replayExpected(r) {
  return object(r) && positive(r.marks) && uint(r.firstMark) && uint(r.lastMark) && r.lastMark > r.firstMark &&
    r.marks === r.lastMark - r.firstMark + 1 && positive(r.runCalls) &&
    keys(r.counts, ['xcalls', 'icalls', 'mem', 'memBytes', 'insts']) && Object.values(r.counts).every(uint) &&
    r.counts.xcalls > 0 && r.counts.insts > 0 && object(r.hash) && r.hash.ok === true &&
    Array.isArray(r.hash.recorded) && r.hash.recorded.length === 2 &&
    r.hash.recorded.every(n => uint(n) && n <= 0xffffffff) && same(r.hash.recorded, r.hash.replayed) &&
    positive(r.hash.spans) && Array.isArray(r.hash.getters) && r.hash.getters.every(text);
}
function cpu(c) {
  return object(c) && c.source === 'process-user-system' && c.scope === 'whole-process' &&
    c.allThreads === true && c.descendants === 'none' && c.target === 'engine-process' &&
    c.counterApi === 'wait4(child).ru_utime+ru_stime' && positive(c.userMicroseconds) && uint(c.systemMicroseconds);
}
function consume(input) {
  const out = { schemaVersion: 1, status: 'incomplete', synthetic: input?.synthetic === true,
    recommendation: null, benchmarkCorrectness: 'producer responsibility; not established by this consumer',
    missingPrerequisites: [], errors: [], rows: [], samples: [],
    provenance: { requestedCommit: input?.requestedCommit, module: input?.module, engines: input?.engines,
      workloads: input?.workloads, environment: input?.environment } };
  try {
    check(object(input) && input.schemaVersion === 1 && typeof input.synthetic === 'boolean', 'schemaVersion=1 and explicit synthetic boolean required');
    check(input.requestedCommit === COMMIT, 'wrong requested commit');
    check(positive(input.repeats) && input.repeats >= 3, 'at least three repeats required');
    const m = input.module;
    if (!m || m.status !== 'qualified') out.missingPrerequisites.push('exact requested module/compiler provenance');
    else check(m.sourceCommit === COMMIT && sha(m.sha256) && sha(m.factsSha256) && sha(m.receiptSha256), 'wrong/missing pinned module provenance');
    if (!keys(input.engines, ENGINES)) out.missingPrerequisites.push('V8 and SM engine/native identities');
    else for (const e of ENGINES) {
      const i = input.engines[e];
      check(object(i) && text(i.version) && text(i.tier) && sha(i.sha256), `${e}: invalid engine identity`);
      if (!i.native || i.native.status !== 'qualified') out.missingPrerequisites.push(`${e}: native capture`);
      else check(sha(i.native.receiptSha256) && sha(i.native.moduleSha256) &&
        (m?.status !== 'qualified' || i.native.moduleSha256 === m.sha256) &&
        i.native.engineSha256 === i.sha256 && i.native.version === i.version && i.native.tier === i.tier &&
        same(i.native.operations, [114, 115, 116, 117, 118, 119]) &&
        i.native.function === '$uop_fast', `${e}: mismatched native capture`);
    }
    const env = input.environment;
    if (!env || env.status !== 'qualified') out.missingPrerequisites.push('quiet benchmark environment');
    else check(env.quiet === true && text(env.boxId) && text(env.cpuModel) && positive(env.cores) && sha(env.receiptSha256), 'invalid quiet environment receipt');
    if (!keys(input.workloads, WORKLOADS)) out.missingPrerequisites.push('four original workload capsules');
    else for (const w of WORKLOADS) {
      const original = input.workloads[w];
      if (!original || original.status !== 'qualified') { out.missingPrerequisites.push(`${w}: original capsule`); continue; }
      check(keys(original.identity, ['snapshotSha256', 'warpSha256', 'recipeSha256', 'originalModuleSha256']) &&
        Object.values(original.identity).every(sha) && (m?.status !== 'qualified' || original.identity.originalModuleSha256 === m.sha256), `${w}: original workload/module identity mismatch`);
      check(qualification(original.qualification), `${w}: original producer qualification failed/partial`);
      check(work(original.work) && replayExpected(original.replayExpected) &&
        original.work.fixedWork.firstBatch === original.replayExpected.firstMark &&
        original.work.fixedWork.lastBatch === original.replayExpected.lastMark, `${w}: invalid original work/strict replay expectations`);
    }
    check(Array.isArray(input.samples), 'explicit raw samples array required');
    // Missing inputs may be inventoried without inventing measurements.
    if (out.missingPrerequisites.length) return out;
    const seen = new Set(), groups = new Map(), previous = new Map();
    for (const s of input.samples) {
      check(object(s) && ENGINES.includes(s.engine) && WORKLOADS.includes(s.workload) &&
        typeof s.arm === 'string' && Object.hasOwn(ARMS, s.arm), 'unknown sample engine/workload/arm');
      const label = `${s.engine}/${s.workload}/${s.arm}/${s.repeat}`;
      check(positive(s.repeat) && s.repeat <= input.repeats && !seen.has(label), `${label}: invalid/duplicate repeat`);
      seen.add(label);
      const cohort = `${s.engine}/${s.workload}`;
      check(previous.get(cohort) !== s.arm, `${label}: arms must alternate in raw acquisition order`);
      previous.set(cohort, s.arm);
      const original = input.workloads[s.workload], engine = input.engines[s.engine];
      check(s.moduleSha256 === m.sha256 && same(s.workloadIdentity, original.identity), `${label}: module/work identity mismatch`);
      check(same(s.engineIdentity, { sha256: engine.sha256, version: engine.version, tier: engine.tier }), `${label}: engine identity mismatch`);
      check(same(s.settings, settings(s.arm)), `${label}: ordered zero then arm mask required`);
      check(qualification(s.qualification), `${label}: producer qualification failed/partial`);
      check(work(s.work) && same(s.work, original.work), `${label}: frames/hashes/API/clock/fixed work mismatch`);
      const r = s.replay, expected = original.replayExpected;
      check(object(r) && r.ok === true && r.hashMode === 'guest' && r.flushed === true &&
        same(r.settings, s.settings) && keys(r.looseMismatches, []) &&
        Object.keys(expected).every(k => same(r[k], expected[k])), `${label}: strict SNAP/crossing/final GHASH replay receipt mismatch`);
      check(same(s.engineTermination, { source: 'wait4-child-receipt', status: 'verified', exitCode: 0, signal: null }), `${label}: unsuccessful engine termination`);
      check(cpu(s.cpu), `${label}: whole-engine user/system CPU receipt required (pureMs is not CPU)`);
      const group = `${s.engine}/${s.workload}/${s.arm}`;
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(s);
    }
    for (const e of ENGINES) for (const w of WORKLOADS) for (const a of Object.keys(ARMS))
      check(groups.get(`${e}/${w}/${a}`)?.length === input.repeats, `${e}/${w}/${a}: missing arm/repeat`);
    // Preserve all accepted raw receipts, including system CPU and diagnostics.
    out.samples = input.samples;
    for (const e of ENGINES) for (const w of WORKLOADS) {
      const controls = groups.get(`${e}/${w}/control`).sort((a, b) => a.repeat - b.repeat).map(s => s.cpu.userMicroseconds);
      const base = median(controls), frames = input.workloads[w].work.presentedFrames;
      const noise = { rawUserMicroseconds: controls, medianUserMicroseconds: base,
        minUserMicroseconds: Math.min(...controls), maxUserMicroseconds: Math.max(...controls),
        minDeviationMicroseconds: Math.min(...controls) - base, maxDeviationMicroseconds: Math.max(...controls) - base,
        minPercent: 100 * (Math.min(...controls) / base - 1), maxPercent: 100 * (Math.max(...controls) / base - 1) };
      for (const a of Object.keys(ARMS)) {
        const samples = groups.get(`${e}/${w}/${a}`), user = median(samples.map(s => s.cpu.userMicroseconds));
        out.rows.push({ engine: e, workload: w, arm: a, mask: '0x' + ARMS[a].toString(16),
          kind: a === 'all' ? 'interaction' : a === 'control' ? 'control' : 'individual bit', repeats: samples.length,
          presentedFrames: frames, medianUserMicroseconds: user, medianSystemMicroseconds: median(samples.map(s => s.cpu.systemMicroseconds)),
          userMsPerFrame: user / 1000 / frames, percentVsControl: 100 * (user / base - 1), controlNoise: noise });
      }
    }
    out.status = input.synthetic ? 'synthetic' : 'aggregated';
  } catch (error) {
    out.status = 'invalid'; out.errors.push(error.message); out.rows = []; out.samples = [];
  }
  return out;
}
function table(result) {
  const lines = [`${result.synthetic ? 'SYNTHETIC — ' : ''}${result.status}; recommendation: none`,
    ...result.missingPrerequisites.map(x => `Missing: ${x}`), ...result.errors.map(x => `Error: ${x}`)];
  if (result.rows.length) {
    lines.push('| Engine | Workload | Arm | Mask | User ms/frame | % vs control | Control band % | System median µs |',
      '|---|---|---|---|---:|---:|---:|---:|');
    for (const r of result.rows) lines.push(`| ${r.engine} | ${r.workload} | ${r.arm === 'all' ? 'all (interaction)' : r.arm} | ${r.mask} | ${r.userMsPerFrame.toFixed(4)} | ${r.percentVsControl.toFixed(2)} | ${r.controlNoise.minPercent.toFixed(2)}..${r.controlNoise.maxPercent.toFixed(2)} | ${r.medianSystemMicroseconds} |`);
  }
  return lines.join('\n') + '\n';
}
function main(args) {
  check(args.length === 1 || (args.length === 3 && args[1] === '--out'), 'usage: node tools/uop-six-arm-results.cjs INPUT.json [--out PREFIX]');
  const input = JSON.parse(fs.readFileSync(args[0], 'utf8')), result = consume(input);
  // JSON on stdout and the readable table on stderr; optional files contain both.
  if (args.length === 3) {
    const targets = [args[2] + '.json', args[2] + '.md'];
    check(!targets.some(p => fs.existsSync(p)), 'output exists; choose a fresh prefix');
    fs.writeFileSync(targets[0], JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
    fs.writeFileSync(targets[1], table(result), { flag: 'wx' });
  }
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  process.stderr.write(table(result));
  return result.status === 'invalid' ? 1 : result.status === 'incomplete' ? 2 : 0;
}
if (require.main === module) {
  try { process.exitCode = main(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { ARMS, COMMIT, ENGINES, WORKLOADS, consume, table, settings };
