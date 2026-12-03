#!/usr/bin/env node
'use strict';

// Explicit settings transport and OFFLINE intake. No allocation/execution entry
// point: the maintained full-state/private-state qualification seam is absent.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { isDeepStrictEqual: same } = require('node:util');
const bench = require('./bench-box.js');
const suite = require('./perf-suite.js');
const { ARMS, COMMIT, ENGINES, WORKLOADS, settings } = require('./uop-six-arm-results.cjs');
const check = (v, m) => { if (!v) throw Error(m); };
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const uint = v => Number.isSafeInteger(v) && v >= 0;
const positive = v => uint(v) && v > 0;
const sha = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const copy = v => JSON.parse(JSON.stringify(v));
const exactKeys = (v, names) => object(v) && same(Object.keys(v).sort(), [...names].sort());
const GAPS = Object.freeze([
  'exact source/compiler provenance qualification (pinned receipts alone are not verification)',
  'quiet-host and engine/native-capture qualification (identity/receipt pins alone are not admission)',
  'settings-aware full WASNAP restore before setters; all memories/mutable globals/instances',
  'admitted optimization-private-state contract at actual start/end and strict crossings',
  'actual ordered setter/flush application on every instance (settings echo is not independent proof)',
  'actual per-arm clock endpoints, ordered frame MD5s, API counts and original presentations',
  'actual END at EOF and complete segment/strict guest-state qualification'
]);
function unsupported() {
  throw Error('unsupported six-arm runtime qualification: ' + GAPS.join('; '));
}
async function pin(ref) {
  check(exactKeys(ref, ['path', 'sha256']) && path.isAbsolute(ref.path) && sha(ref.sha256), 'absolute path/SHA-256 pin required');
  const st = fs.lstatSync(ref.path);
  check(st.isFile() && !st.isSymbolicLink(), 'regular pinned file required');
  const hash = crypto.createHash('sha256');
  for await (const bytes of fs.createReadStream(ref.path)) hash.update(bytes);
  check(hash.digest('hex') === ref.sha256, 'changed planned input: ' + ref.path);
  return { path: fs.realpathSync(ref.path), sha256: ref.sha256, bytes: st.size };
}
function read(ref) {
  check(fs.statSync(ref.path).size <= 2 * 1024 * 1024, 'metadata receipt exceeds 2 MiB');
  const bytes = fs.readFileSync(ref.path);
  check(digest(bytes) === ref.sha256, 'changed metadata receipt');
  return JSON.parse(bytes);
}
function workValid(w) {
  return object(w) && positive(w.presentedFrames) && Array.isArray(w.frameMd5) &&
    w.frameMd5.length === w.presentedFrames && w.frameMd5.every(h => typeof h === 'string' && /^[a-f0-9]{32}$/.test(h)) &&
    object(w.apiCounts) && Object.keys(w.apiCounts).length > 0 && Object.values(w.apiCounts).every(uint) &&
    uint(w.guestStartMs) && uint(w.guestEndMs) && w.guestEndMs > w.guestStartMs &&
    object(w.fixedWork) && uint(w.fixedWork.firstBatch) && uint(w.fixedWork.lastBatch) &&
    w.fixedWork.lastBatch > w.fixedWork.firstBatch;
}
function expectedValid(r) {
  return object(r) && uint(r.firstMark) && uint(r.lastMark) && r.lastMark > r.firstMark &&
    r.marks === r.lastMark - r.firstMark + 1 && positive(r.runCalls) &&
    exactKeys(r.counts, ['xcalls', 'icalls', 'mem', 'memBytes', 'insts']) &&
    Object.values(r.counts).every(uint) && positive(r.counts.xcalls) && positive(r.counts.insts) &&
    r.hash?.ok === true && Array.isArray(r.hash.recorded) && r.hash.recorded.length === 2 &&
    r.hash.recorded.every(n => uint(n) && n <= 0xffffffff) && same(r.hash.recorded, r.hash.replayed) &&
    positive(r.hash.spans) && Array.isArray(r.hash.getters) && r.hash.getters.length > 0 &&
    r.hash.getters.every(n => typeof n === 'string' && n.length > 0);
}
function engineValid(e) {
  return object(e) && typeof e.tier === 'string' && e.tier.trim() &&
    exactKeys(e.identity, ['format', 'realpath', 'sha256', 'version', 'flags', 'environment']) &&
    e.identity?.format === 'ELF' && path.isAbsolute(e.identity.realpath) && sha(e.identity.sha256) &&
    typeof e.identity.version === 'string' && e.identity.version.trim() &&
    Array.isArray(e.identity.flags) && e.identity.flags.every(x => typeof x === 'string') &&
    object(e.identity.environment) && Object.values(e.identity.environment).every(x => typeof x === 'string');
}
// Static preparation only. Reuse ordinary original-capsule admission without
// admitting changed settings into perf-suite or bench-box. Five repetitions in
// this validation projection are NEVER a run plan; our acquisition schedule below
// uses the explicit requested repeats (>=3) and never calls bench.run.
async function prepare(request) {
  check(object(request) && request.schemaVersion === 1 && typeof request.synthetic === 'boolean', 'schemaVersion=1 and explicit synthetic boolean required');
  check(exactKeys(request, ['schemaVersion', 'synthetic', 'requestedCommit', 'repeats', 'source',
    'moduleSha256', 'testedModuleSha256', 'transformation', 'counterSha256', 'environment', 'engines', 'originals']) &&
    exactKeys(request.source, ['commit', 'facts', 'receipt']), 'unsupported request fields/contract; exact draft schema required');
  check(request.requestedCommit === COMMIT && request.source?.commit === COMMIT, 'exact requested source commit required');
  check(positive(request.repeats) && request.repeats >= 3 && request.repeats <= 31, '3..31 repeats required');
  check(sha(request.moduleSha256) && request.testedModuleSha256 === request.moduleSha256, 'tested/original transformed-module mismatch');
  check(request.transformation === null, 'unsupported module transformation; exact original module required');
  check(exactKeys(request.originals, WORKLOADS) && exactKeys(request.engines, ENGINES), 'exact four workloads and both engines required');
  check(sha(request.counterSha256), 'pinned wait4 counter identity required');
  const pins = [];
  const add = async ref => { const p = await pin(ref); pins.push(p); return p; };
  await add(request.source.facts);
  await add(request.source.receipt);
  await add(request.environment);
  for (const e of ENGINES) {
    check(exactKeys(request.engines[e], ['identity', 'tier', 'nativeReceipt']) && engineValid(request.engines[e]), e + ': complete native engine identity/tier required');
    await add(request.engines[e].nativeReceipt);
  }
  const ordinary = await bench.plan({ task: 'uop-six-arm', repeats: 5, cpuMetric: 'user',
    recipes: WORKLOADS.map(w => request.originals[w].recipeDirectory) });
  const originals = {};
  for (const [i, w] of WORKLOADS.entries()) {
    const declared = request.originals[w], g = ordinary.games[i];
    check(exactKeys(declared, ['recipeDirectory', 'observations']), w + ': unsupported original contract');
    const l = suite.loadRecipe(declared.recipeDirectory), r = l.recipe;
    check(!l.qualification, w + ': unsupported transformed/full-state capsule contract');
    check(l.recipeSha256 === g.recipeSha256 && same(r.work, g.work), w + ': original changed during preparation');
    check(r.commit === COMMIT && r.sourcePatch === null && g.moduleSha256 === request.moduleSha256, w + ': original source/module mismatch');
    await add({ path: path.resolve(l.directory, 'recipe.json'), sha256: l.recipeSha256 });
    for (const k of ['input', 'evidence']) await add({ path: l.artifacts[k], sha256: r[k].sha256 });
    const capture = JSON.parse(fs.readFileSync(l.artifacts.evidence));
    for (const log of capture.logs) await add({ path: path.resolve(l.directory, log.path), sha256: log.sha256 });
    const receipt = await add(declared.observations), original = read(receipt);
    check(exactKeys(original, ['identity', 'work', 'replayExpected']), w + ': unsupported original observation contract');
    const identity = { snapshotSha256: r.snapshot.sha256, warpSha256: r.replay.sha256,
      recipeSha256: l.recipeSha256, originalModuleSha256: r.wasm.sha256 };
    check(same(original.identity, identity), w + ': original observation identity mismatch');
    check(workValid(original.work) && expectedValid(original.replayExpected), w + ': complete original guest work/GHASH receipt required');
    const work = original.work, expected = original.replayExpected;
    check(work.presentedFrames === g.work.presentedFrames && work.guestEndMs - work.guestStartMs === g.work.guestMilliseconds &&
      work.fixedWork.firstBatch === g.work.startBatch && work.fixedWork.lastBatch === g.work.endBatch &&
      expected.firstMark === work.fixedWork.firstBatch && expected.lastMark === work.fixedWork.lastBatch &&
      expected.runCalls === g.expected.runCalls && same(expected.counts, g.expected.counts), w + ': original denominator/clock/batch/crossing mismatch');
    originals[w] = { identity, work, replayExpected: expected, receipt,
      presentationDenominator: g.presentationDenominator ?? { presentSource: g.work.presentSource, presentedFrames: g.work.presentedFrames } };
  }
  for (const f of ordinary.files) await add({ path: f.local, sha256: f.sha256 });
  await add({ path: path.join(__dirname, 'wat-microbench/cpurun.c'), sha256: ordinary.counterSourceSha256 });
  // Pin tooling used by preparation and transport/receipt admission too.
  for (const name of [__filename, require.resolve('./perf-suite.js'), require.resolve('./bench-box.js'), require.resolve('./uop-six-arm-results.cjs')])
    await add({ path: name, sha256: digest(fs.readFileSync(name)) });
  const unique = [...new Map(pins.map(p => [p.path, p])).values()].sort((a, b) => a.path.localeCompare(b.path));
  // Detect read/pin drift, including metadata and original source artifacts.
  for (const p of pins) await pin({ path: p.path, sha256: p.sha256 });
  const inputsSha256 = digest(JSON.stringify({ request, pins: unique, originals }));
  const jobs = [], arms = Object.keys(ARMS);
  for (let repeat = 1; repeat <= request.repeats; repeat++) for (const engine of ENGINES) for (const workload of WORKLOADS)
    for (let j = 0; j < arms.length; j++) {
      const arm = arms[(j + repeat - 1) % arms.length], e = request.engines[engine];
      jobs.push({ runOrder: jobs.length + 1, engine, workload, repeat, arm, mask: ARMS[arm],
        settings: settings(arm), originalModuleSha256: request.moduleSha256, testedModuleSha256: request.testedModuleSha256,
        workloadIdentity: originals[workload].identity, nativeIdentity: copy(e.identity), counterSha256: request.counterSha256, engineIdentity: { sha256: e.identity.sha256, version: e.identity.version, tier: e.tier },
        inputsSha256 });
    }
  const plan = { schemaVersion: 1, kind: 'uop-six-arm-draft', status: 'unsupported', runtimeQualified: false,
    synthetic: request.synthetic, unsupported: [...GAPS], counterSourceSha256: ordinary.counterSourceSha256, request: copy(request), pins: unique, originals, jobs, inputsSha256 };
  return { ...plan, planSha256: digest(JSON.stringify(plan)) };
}
async function validatePlan(plan) {
  check(plan?.kind === 'uop-six-arm-draft', 'explicit six-arm draft required');
  const fresh = await prepare(plan.request);
  check(same(plan, fresh), 'changed planned inputs, acquisition order or producer');
  return fresh;
}
async function requireRunnable(plan) { await validatePlan(plan); unsupported(); }
function jobValid(job) {
  return object(job) && positive(job.runOrder) && positive(job.repeat) &&
    ENGINES.includes(job.engine) && WORKLOADS.includes(job.workload) &&
    typeof job.arm === 'string' && Object.hasOwn(ARMS, job.arm) && job.mask === ARMS[job.arm] &&
    same(job.settings, settings(job.arm)) && sha(job.originalModuleSha256) &&
    job.testedModuleSha256 === job.originalModuleSha256 && sha(job.inputsSha256) && sha(job.counterSha256) &&
    engineValid({ identity: job.nativeIdentity, tier: job.engineIdentity?.tier }) &&
    same(job.engineIdentity, { sha256: job.nativeIdentity.sha256, version: job.nativeIdentity.version, tier: job.engineIdentity.tier });
}
// Pure transport primitive for the maintained replay-core API, NOT admission.
// No loose mode, crossBuild or logWasm escape hatch. Tests intercept WarpReplay
// at its entry point; no guest/replay/timing process is run.
function transportSource(job) {
  check(jobValid(job), 'invalid six-arm transport binding/settings');
  const dir = '/home/user/bench/' + job.workload;
  return 'var __read=' + (job.engine === 'v8' ? 'function(p){return new Uint8Array(readbuffer(p));}' : "function(p){return os.file.readFile(p,'binary');}") + ';\n' +
    'var __base=' + JSON.stringify(dir) + ';function __words(p){var b=__read(p);return new Uint32Array(b.buffer,b.byteOffset,b.byteLength>>>2);}\n' +
    "print('UOP-SIX-ARM-BINDING '+JSON.stringify(" + JSON.stringify(job) + '));\n' +
    "var __r=WarpReplay.run({wasm:__read(__base+'/module.wasm'),log:__words(__base+'/window.warp'),segment:function(n){return __words(WarpLog.segmentPath(__base+'/window.warp',n));},now:function(){return performance.now();},hash:'guest',set:" +
    JSON.stringify(job.settings) + ",loose:[]});print('WARP-RESULT '+JSON.stringify(__r));";
}
// Render the SAME native runner used by ordinary bench. Never executes it.
// No CLI exposes rendering as a runnable/admitted batch.
function transportCommand(job, identity, counterSha256) {
  check(jobValid(job) && same(identity, job.nativeIdentity) &&
    counterSha256 === job.counterSha256, 'native transport identity mismatch');
  const p = '/home/user/bench/results/uop-' + job.runOrder;
  const code = "const fs=require('fs');const p=" + JSON.stringify(p) + ";\n" +
    "const lib=['wasm-sigs.js','log-format.js','replay-core.js'].map(n=>fs.readFileSync('/home/user/bench/tools/wasm-replay/'+n,'utf8').replace(/^if \\(typeof module.*$/m,'')).join('\\n');\n" +
    "fs.writeFileSync(p+'.js',lib+'\\n'+" + JSON.stringify(transportSource(job)) + ");\n" +
    '(' + bench.nativeReplay.toString() + ')(' + JSON.stringify({ output: p, script: p + '.js', identity,
      counter: '/home/user/bench/cpurun', counterSha256, jobSha256: digest(JSON.stringify(job)) }) + ').catch(e=>{console.error(e.message);process.exitCode=1;});';
  return "node -e '" + code.replace(/'/g, "'\\''") + "'";
}
function oneLine(text, prefix) {
  const lines = text.split(/\r?\n/).filter(l => l.startsWith(prefix));
  check(lines.length === 1, 'missing/ambiguous ' + prefix.trim() + ' receipt');
  return JSON.parse(lines[0].slice(prefix.length));
}
function validateGuestReplay(row, job, expected) {
  check(expectedValid(expected), 'complete original strict replay expectations required');
  check(row?.ok === true && row.hashMode === 'guest' && row.flushed === true &&
    same(row.settings, settings(job.arm)) && exactKeys(row.looseMismatches, []), 'strict ordered settings/guest replay required');
  for (const k of Object.keys(expected)) check(same(row[k], expected[k]), 'strict guest replay mismatch: ' + k);
  return row;
}
// Intake retains actual raw wait4 receipts. The output is deliberately NOT a
// consumer sample: expected work is never copied into actualWork/qualification.
async function observe(plan, runOrder, refs) {
  await validatePlan(plan);
  check(positive(runOrder) && runOrder <= plan.jobs.length, 'unknown run order');
  check(exactKeys(refs, ['stdout', 'stderr', 'termination', 'custody']), 'four raw child receipts required');
  const receiptPins = {};
  for (const k of Object.keys(refs)) receiptPins[k] = await pin(refs[k]);
  const raw = {};
  for (const k of ['stdout', 'stderr']) {
    check(receiptPins[k].bytes <= 2 * 1024 * 1024, 'raw receipt exceeds 2 MiB');
    raw[k] = fs.readFileSync(receiptPins[k].path, 'utf8');
    check(digest(raw[k]) === receiptPins[k].sha256, 'changed raw child receipt');
  }
  const job = plan.jobs[runOrder - 1], engine = plan.request.engines[job.engine];
  const termination = read(receiptPins.termination), custody = read(receiptPins.custody);
  check(same(custody?.receiptBinding, { jobSha256: digest(JSON.stringify(job)),
    stdoutSha256: receiptPins.stdout.sha256, stderrSha256: receiptPins.stderr.sha256,
    terminationSha256: receiptPins.termination.sha256 }), 'native job/raw receipt binding mismatch');
  check(same(oneLine(raw.stdout, 'UOP-SIX-ARM-BINDING '), job), 'sample/planned binding mismatch');
  const replay = validateGuestReplay(oneLine(raw.stdout, 'WARP-RESULT '), job, plan.originals[job.workload].replayExpected);
  const process = bench.acceptProcess(raw.stderr, termination, custody, engine.identity, plan.request.counterSha256, { cpuMetric: 'user' });
  if (Object.hasOwn(replay, 'work')) check(workValid(replay.work) && same(replay.work, plan.originals[job.workload].work), 'partial/mismatched claimed guest work');
  for (const ref of Object.values(refs)) await pin(ref);
  await validatePlan(plan);
  // A JSON assertion cannot open an unimplemented qualification contract.
  const original = plan.originals[job.workload];
  return { schemaVersion: 1, kind: 'uop-six-arm-unqualified-observation', status: 'unsupported', runtimeQualified: false,
    synthetic: plan.synthetic, planSha256: plan.planSha256, binding: job, receiptPins, raw: { ...raw, termination, custody },
    replay, ...process, originalWork: original.work, originalPresentationDenominator: original.presentationDenominator,
    claimedWork: replay.work ?? null, actualWork: null, qualification: null, unsupported: [...GAPS],
    userMsPerOriginalPresentation: process.cpu.userMicroseconds / 1000 / original.work.presentedFrames };
}
async function main(args) {
  const load = p => JSON.parse(fs.readFileSync(p, 'utf8'));
  let result;
  if (args[0] === 'plan' && args.length === 2) result = await prepare(load(args[1]));
  else if (args[0] === 'observe' && args.length === 4) result = await observe(load(args[1]), Number(args[2]), load(args[3]));
  else if (args[0] === 'admit' && args.length === 2) await requireRunnable(load(args[1]));
  else throw Error('usage: uop-six-arm-producer.cjs plan REQUEST.json | observe PLAN.json RUN_ORDER RECEIPT_PINS.json | admit PLAN.json');
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  return 2; // unsupported is never success/qualified
}
if (require.main === module) main(process.argv.slice(2)).then(code => { process.exitCode = code; }).catch(e => {
  console.error(e.message); process.exitCode = 1;
});
module.exports = { prepare, validatePlan, requireRunnable, transportSource, transportCommand, validateGuestReplay, observe, GAPS };
