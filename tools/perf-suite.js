#!/usr/bin/env node
'use strict';

/* Corpus fixed-work performance suite, recipe protocol v1.
 *
 * node tools/perf-suite.js schema
 * node tools/perf-suite.js preparation-schema
 * node tools/perf-suite.js validate [--suite=scratch/perf-suite]
 * node tools/perf-suite.js run --records=DIR [--suite=DIR]
 * node tools/perf-suite.js run --runner=ADAPTER.cjs --d8=PATH --sm=PATH --output=DIR
 *
 * --records aggregates previously retained, validated engine receipts. Live
 * runs use the bundled perf-warp-runner.cjs adapter unless --runner overrides
 * it. Supply native engine binaries and reviewed snapshot/WARP capture evidence.
 *
 * Adapter: one JSON job on stdin, one JSON receipt on stdout, diagnostics on
 * stderr. Jobs are sequential, d8 then SpiderMonkey for each recipe. The job
 * includes absolute verified artifact paths, recipeSha256, engine executable
 * and its hash. WARP restores its embedded SNAP; the .wasnap is capture
 * provenance, not another replay input. CPU is whole engine-process user+system
 * time, all threads, including compile, restore, tier-up and verification.
 * This matches upstream procUserMs/procSysMs, not its elapsed pureMs/windowMs.
 * Engine descendants are unsupported. The counter must target the engine,
 * not the Node adapter. A separate verified engine-child termination receipt
 * is mandatory. The bundled runner checks wasm-replay's retained child receipt;
 * perf-warp-adapter.cjs alone only parses output and cannot establish termination.
 * work.replayCalls means WARP runCalls (top-level timed run exports), not
 * counts.xcalls (all export crossings). Guest time and presented frames come
 * from reviewed capture evidence; neither is inferred from replay wall time.
 * No elapsed time, Date.now, performance.now, shell fps,
 * headless batch rate, or Node parent CPU is an acceptable CPU counter.
 *
 * Receipt fields are validated in validateRecord(). A capture evidence JSON
 * referenced by recipe.evidence must assert the same identities/work and a
 * personally reviewed gameplay checkpoint. Its artifact hashes bind retained
 * bytes; assertions still require review of the capture tooling and evidence.
 * Hashes alone cannot prove gameplay, counter provenance, or honest engines.
 * A passing suite is not a release/support promotion or a quiet-host comparison.
 *
 * Capture and snapshot verification are documented in docs/snapshot.md.
 * Snapshot refusal policy: only non-hermetic state may refuse (vlan room,
 * real-ticks, external control-client lease, externally held named event,
 * network wait/yield 8, wall-clock diagnostic observer). Any other refusal is
 * a bug, not permission to move the capture batch or invent a replay.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const ENGINES = ['d8', 'spidermonkey'];
const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const hashSchema = { type: 'string', pattern: '^[a-f0-9]{64}$' };
const integer = minimum => ({ type: 'integer', minimum });
const string = { type: 'string', minLength: 1 };
function object(properties) {
  return { type: 'object', additionalProperties: false, required: Object.keys(properties), properties };
}
const artifactSchema = object({ path: string, sha256: hashSchema });
const workSchema = object({
  startBatch: integer(0), endBatch: integer(1), replayCalls: integer(1),
  guestMilliseconds: integer(8000), presentedFrames: integer(1),
  guestClock: { const: 'virtual' }, presentSource: { const: 'presentation-events' },
});

// Print the complete portable recipe.json schema with `schema`. Paths are
// relative to the app directory; artifacts cannot escape it, including symlinks.
const RECIPE_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'Wine-Assembly fixed-work perf-suite recipe v1',
  ...object({
    schemaVersion: { const: 1 }, kind: { const: 'game-measurement' },
    app: { type: 'string', pattern: '^[a-zA-Z0-9][a-zA-Z0-9_-]*$' },
    commit: { type: 'string', pattern: '^[a-f0-9]{40}$' },
    sourcePatch: { anyOf: [{ type: 'null' }, artifactSchema] },
    batch: object({ requested: integer(0), slide: integer(0), actual: integer(0) }),
    input: artifactSchema, snapshot: artifactSchema, wasm: artifactSchema,
    replay: artifactSchema, evidence: artifactSchema, work: workSchema,
  }),
};
// An inventory note is deliberately a separate schema. The commit identifies
// inspected source, never a tested module. No null or fabricated capture hashes
// are needed. `validate` counts these separately; `run` refuses incomplete work.
const PREPARATION_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'Wine-Assembly perf-suite preparation (not a measurement)',
  ...object({ schemaVersion: { const: 1 }, kind: { const: 'game-preparation' },
    app: RECIPE_SCHEMA.properties.app, commit: RECIPE_SCHEMA.properties.commit,
    limitations: { type: 'array', minItems: 1, items: string },
  }),
};

function check(ok, message) { if (!ok) throw new Error(message); }
function validateShape(value, schema, at = 'recipe') {
  if (schema.anyOf) {
    check(schema.anyOf.some(s => {
      try { validateShape(value, s, at); return true; } catch { return false; }
    }), `${at}: invalid alternative`);
    return;
  }
  if ('const' in schema) { check(value === schema.const, `${at}: expected ${schema.const}`); return; }
  if (schema.type === 'array') {
    check(Array.isArray(value) && value.length >= schema.minItems, `${at}: expected nonempty array`);
    value.forEach((item, index) => validateShape(item, schema.items, `${at}[${index}]`));
    return;
  }
  if (schema.type === 'null') { check(value === null, `${at}: expected null`); return; }
  if (schema.type === 'object') {
    check(value && typeof value === 'object' && !Array.isArray(value), `${at}: expected object`);
    for (const key of schema.required) check(Object.hasOwn(value, key), `${at}.${key}: missing`);
    for (const key of Object.keys(value)) {
      check(Object.hasOwn(schema.properties, key), `${at}.${key}: unknown field`);
      validateShape(value[key], schema.properties[key], `${at}.${key}`);
    }
  } else if (schema.type === 'integer') {
    check(Number.isSafeInteger(value) && value >= schema.minimum, `${at}: invalid integer`);
  } else if (schema.type === 'string') {
    check(typeof value === 'string' && value.length >= (schema.minLength || 0), `${at}: invalid string`);
    if (schema.pattern) check(new RegExp(schema.pattern).test(value), `${at}: invalid format`);
  }
}

function validateRecipe(recipe) {
  validateShape(recipe, RECIPE_SCHEMA);
  const b = recipe.batch;
  check(Number.isSafeInteger(b.requested + b.slide) && b.actual >= b.requested &&
    b.actual <= b.requested + b.slide, 'snapshot batch outside bounded B+N slide');
  check(recipe.snapshot.path.endsWith('.wasnap'), 'snapshot must be a .wasnap');
  check(recipe.work.startBatch === b.actual && recipe.work.endBatch > b.actual,
    'work must start at the actual restored snapshot batch');
  check(recipe.work.guestMilliseconds <= 12000, 'expected approximately 10 guest seconds (8..12s)');
  return recipe;
}

function containedFile(base, relative) {
  check(typeof relative === 'string' && relative.length > 0 && !path.isAbsolute(relative) &&
    !relative.includes('\\') && !relative.split('/').includes('..'), 'unsafe artifact path');
  const root = fs.realpathSync(base);
  const file = fs.realpathSync(path.resolve(root, relative));
  check(file.startsWith(root + path.sep), `artifact escapes directory: ${relative}`);
  check(fs.statSync(file).isFile(), `not a file: ${relative}`);
  return file;
}
function readJSON(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }
function verifyArtifact(base, artifact) {
  validateShape(artifact, artifactSchema, 'artifact');
  const file = containedFile(base, artifact.path);
  check(fs.statSync(file).size > 0, `empty artifact: ${artifact.path}`);
  check(sha256(fs.readFileSync(file)) === artifact.sha256, `SHA-256 mismatch: ${artifact.path}`);
  return file;
}
function sameWork(a, b) {
  validateShape(a, workSchema, 'work');
  return Object.keys(workSchema.properties).every(key => a[key] === b[key]);
}

function loadRecipe(directory, { allowPreparations = false } = {}) {
  if (!fs.existsSync(path.join(directory, 'recipe.json')) && fs.existsSync(path.join(directory, 'qualified-replay.json'))) {
    return require('./perf-crossbuild-qualify.cjs').loadProjection(directory);
  }
  const file = containedFile(directory, 'recipe.json');
  const bytes = fs.readFileSync(file);
  const recipe = JSON.parse(bytes);
  check(path.basename(path.resolve(directory)) === recipe.app, 'app must match suite directory');
  if (recipe.kind === 'game-preparation') {
    validateShape(recipe, PREPARATION_SCHEMA, 'preparation');
    check(allowPreparations, `${recipe.app}: preparation only; authentic snapshot/replay/CPU evidence unavailable`);
    return { directory: path.resolve(directory), recipe, preparation: true, recipeSha256: sha256(bytes) };
  }
  validateRecipe(recipe);
  const artifacts = {};
  for (const key of ['input', 'snapshot', 'wasm', 'replay', 'evidence']) {
    artifacts[key] = verifyArtifact(directory, recipe[key]);
  }
  if (recipe.sourcePatch !== null) artifacts.sourcePatch = verifyArtifact(directory, recipe.sourcePatch);
  const e = readJSON(artifacts.evidence);
  check(e.schemaVersion === 1 && e.kind === 'game-capture' && e.synthetic === false &&
    e.route === 'gameplay' && e.verification === 'reviewed' && e.snapshotRestored === true &&
    e.replayVerified === true && e.hermetic === true, 'missing reviewed gameplay/restore/replay evidence');
  check(typeof e.captureCommand === 'string' && e.captureCommand.trim() &&
    typeof e.reviewedBy === 'string' && e.reviewedBy.trim(), 'capture command/reviewer missing');
  check(e.app === recipe.app && e.commit === recipe.commit, 'capture identity mismatch');
  for (const key of ['input', 'snapshot', 'wasm', 'replay']) {
    check(e[`${key}Sha256`] === recipe[key].sha256, `capture ${key} hash mismatch`);
  }
  check(e.sourcePatchSha256 === (recipe.sourcePatch && recipe.sourcePatch.sha256), 'capture patch mismatch');
  check(sameWork(e.work, recipe.work), 'capture fixed work mismatch');
  // Retain original capture logs, not just an assertion with missing evidence.
  check(Array.isArray(e.logs) && e.logs.length > 0, 'capture logs absent');
  for (const artifact of e.logs) verifyArtifact(directory, artifact);
  return { directory: path.resolve(directory), recipe, recipeSha256: sha256(bytes), artifacts };
}

// Read-only projection of the two published capture producers. This does not
// repair recipes or fill absent assertions: alternate-schema values must agree
// with hash-pinned original correctness, grammar audit and boundary receipts.
function projectCapture(loaded) {
  const {recipe:r, artifacts} = loaded, e = readJSON(artifacts.evidence);
  const base = loaded.captureDirectory || loaded.directory;
  const equal = (a,b,m) => check(require('node:util').isDeepStrictEqual(a,b), m);
  const log = suffix => {
    const matches = e.logs.filter(a => a.path.endsWith('/'+suffix));
    check(matches.length === 1, 'unique pinned producer receipt required: '+suffix);
    return readJSON(verifyArtifact(base, matches[0]));
  };
  const canonical = Object.hasOwn(e,'replayWindow') || Object.hasOwn(e,'replaySegments');
  if (canonical) {
    check(Object.hasOwn(e,'replayWindow') && Object.hasOwn(e,'replaySegments') && !Object.hasOwn(e,'segments'), 'conflicting producer schemas');
    // Some published canonical captures also retain redundant producer hash/count
    // assertions. Accept only the complete pair with exactly identical values.
    if (Object.hasOwn(e,'expectedFullMemoryHash') || Object.hasOwn(e,'expectedCounts')) {
      equal(e.expectedFullMemoryHash,e.replayWindow?.hash,'redundant producer hash conflict');
      equal(e.expectedCounts,e.replayWindow?.counts,'redundant producer counts conflict');
    }
  }
  const alternate = !canonical && ['expectedFullMemoryHash','expectedCounts','segments'].some(k => Object.hasOwn(e,k));
  let expected=e.replayWindow, segments=e.replaySegments;
  if (alternate) {
    check(!Object.hasOwn(e,'replayWindow') && !Object.hasOwn(e,'replaySegments'), 'conflicting producer schemas');
    check(Array.isArray(e.segments) && e.segments.length>0, 'producer segments missing');
    // Producer segment paths are local to capture.json; recipe artifacts and
    // pinned log paths are local to the recipe/projection directory.
    const producerBase=path.dirname(artifacts.evidence);
    const producerFiles=e.segments.map(s=>{
      check(s && typeof s==='object' && !Array.isArray(s), 'invalid producer segment');
      check(Object.keys(s).every(k=>['path','sha256','size'].includes(k)), 'unknown producer segment field');
      const actual=verifyArtifact(producerBase,{path:s.path,sha256:s.sha256});
      if (Object.hasOwn(s,'size')) check(Number.isSafeInteger(s.size) && s.size>0 &&
        s.size===fs.statSync(actual).size, 'producer segment size mismatch');
      return actual;
    });
    const recipeReplay=verifyArtifact(base,r.replay);
    check(producerFiles[0]===recipeReplay && e.segments[0].sha256===r.replay.sha256,
      'producer first segment mismatch');
    expected={firstMark:r.work.startBatch,lastMark:r.work.endBatch,runCalls:r.work.replayCalls,
      hash:e.expectedFullMemoryHash,counts:e.expectedCounts};
    segments=e.segments.slice(1).map((s,i)=>{
      const relative=r.replay.path+'.s'+(i+1);
      check(containedFile(base,relative)===producerFiles[i+1], 'noncontiguous replay segment chain');
      return {path:relative,sha256:s.sha256};
    });
    const correctness=log('correctness.json'), audit=log('audit.json');
    check(correctness.ok===true && correctness.hashMode==='full' && correctness.hash?.ok===true &&
      correctness.flushed===false && Array.isArray(correctness.settings) && correctness.settings.length===0 &&
      correctness.looseMismatches && Object.keys(correctness.looseMismatches).length===0, 'strict producer correctness required');
    equal(correctness.hash.recorded,expected.hash,'producer recorded hash conflict');
    equal(correctness.hash.replayed,expected.hash,'producer replay hash conflict');
    check(audit.complete===true && audit.error===null && Array.isArray(audit.openStack) && audit.openStack.length===0 &&
      audit.tail?.at(-1)?.tag===10, 'complete producer END audit required');
    for (const key of ['hash','counts','firstMark','lastMark']) equal(audit[key],expected[key],'producer audit '+key+' conflict');
    for (const key of ['counts','firstMark','lastMark','runCalls']) equal(correctness[key],expected[key],'producer correctness '+key+' conflict');
    check(audit.exports?.run===expected.runCalls && audit.snapshot?.instances===expected.counts?.insts &&
      audit.marks===expected.lastMark-expected.firstMark+1 && correctness.marks===audit.marks,'producer audit work conflict');
    check(audit.segments?.length===e.segments.length,'producer audit segment count conflict');
    for (const [i,s] of e.segments.entries()) {
      const actual=producerFiles[i], receipt=audit.segments[i];
      check(path.basename(receipt.path)===path.basename(s.path) && receipt.sha256===s.sha256 &&
        receipt.bytes===fs.statSync(actual).size,'producer audit segment identity conflict');
    }
    const b=log('boundaries.json'), [start,end]=b.boundaries||[];
    check(b.boundaries?.length===2 && start.batch===expected.firstMark && end.batch===expected.lastMark &&
      end.guestMilliseconds-start.guestMilliseconds===r.work.guestMilliseconds && b.actualGuestMilliseconds===r.work.guestMilliseconds,
    'producer actual guest clock conflict');
    const all=b.allFiveSnapshotInstances;
    check(all?.start?.length===expected.counts.insts && all?.end?.length===expected.counts.insts,'producer instance denominator missing');
    let presents=0;
    for (let i=0;i<all.start.length;i++) {
      const a=all.start[i], z=all.end[i];
      check(a.instance===i && z.instance===i && a.kind===z.kind && a.tid===z.tid &&
        Number.isSafeInteger(a.frameEnds) && a.frameEnds>=0 && Number.isSafeInteger(z.frameEnds) && z.frameEnds>=a.frameEnds,
      'producer instance counter conflict');
      presents+=z.frameEnds-a.frameEnds;
    }
    check(presents===r.work.presentedFrames && b.presentedFrames===presents,'producer presentation count conflict');
  }
  check(expected && Array.isArray(expected.hash) && expected.hash.length===2 &&
    expected.hash.every(n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff), r.app+': missing full replay hash');
  check(expected.counts && ['xcalls','icalls','mem','memBytes','insts'].every(k=>Number.isSafeInteger(expected.counts[k])&&expected.counts[k]>=0), 'complete crossing counts required');
  check(expected.firstMark===r.work.startBatch && expected.lastMark===r.work.endBatch && expected.runCalls===r.work.replayCalls,'producer work mismatch');
  check(Array.isArray(segments),'explicit replay segment list required');
  for (const [i,s] of segments.entries()) check(s.path===r.replay.path+'.s'+(i+1),'noncontiguous replay segment chain');
  let presentationDenominator={source:alternate?'per-instance DirectX present_pace / get_present_frame_ends':r.work.presentSource,
    presentations:r.work.presentedFrames,logicalGameFrames:null};
  if (Object.hasOwn(e,'presentationDenominator')) {
    const d=e.presentationDenominator, [start,end]=e.boundaries||[];
    check(d?.source==='gdi-only-changed-display-publications-v1' && d.logicalFrames===null && d.logicalGameFrames===null &&
      d.mixed===0 && d.gdiDisplayChanges===r.work.presentedFrames,'unsupported/conflicting presentation denominator');
    check(e.boundaries?.length===2 && start.batch===expected.firstMark && end.batch===expected.lastMark &&
      end.guestMilliseconds-start.guestMilliseconds===r.work.guestMilliseconds,'GDI actual boundary conflict');
    const dx={};
    equal(Object.keys(start.presentation.rows),Object.keys(end.presentation.rows),'GDI instance set conflict');
    for (const [id,row] of Object.entries(start.presentation.rows)) {
      check(row.frameEnds===0 && end.presentation.rows[id].frameEnds===0,'GDI mixed DirectX counters');dx[id]=0;
    }
    equal(d.dxByThread,dx,'GDI DirectX denominator conflict');
    const audited=require('../lib/gdi-display-audit.js').audit(log('display-ledger.json'),start.presentation.gdiDisplay,end.presentation.gdiDisplay);
    check(audited.gdiDisplayChanges===d.gdiDisplayChanges && audited.publications===d.publications && audited.mixed===0,'GDI ledger denominator conflict');
    presentationDenominator={...d,presentations:d.gdiDisplayChanges};
  }
  return {expected,segments,presentationDenominator};
}

function loadSuite(directory, options = {}) {
  check(fs.existsSync(directory), `suite unavailable: ${directory}; no authentic captures collected`);
  const entries = fs.readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  check(entries.length > 0, 'suite empty; no authentic captures collected');
  const suite = entries.map(entry => {
    check(entry.isDirectory() && !entry.isSymbolicLink(), `unexpected suite entry: ${entry.name}`);
    return loadRecipe(path.join(directory, entry.name), options);
  });
  check(new Set(suite.map(x => x.recipe.app)).size === suite.length, 'duplicate suite app');
  return suite;
}

function validateRecord(record, loaded, engine, { synthetic = false } = {}) {
  const r = loaded.recipe;
  check(!loaded.preparation && r.kind === 'game-measurement', 'preparation is not a game measurement');
  check(ENGINES.includes(engine), 'unsupported engine');
  check(record.schemaVersion === 1 && record.kind === (synthetic ? 'synthetic-test' : 'game-measurement') &&
    record.synthetic === synthetic, 'synthetic/invalid record cannot be a game measurement');
  check(record.app === r.app && record.commit === r.commit &&
    record.recipeSha256 === loaded.recipeSha256, 'record recipe identity mismatch');
  for (const key of ['wasm', 'replay', 'snapshot', 'input']) {
    check(record[`${key}Sha256`] === r[key].sha256, `record ${key} hash mismatch`);
  }
  check(record.sourcePatchSha256 === (r.sourcePatch && r.sourcePatch.sha256), 'record patch mismatch');
  check(record.engine && record.engine.name === engine, 'engine mismatch');
  for (const key of ['version', 'tier', 'architecture', 'host']) {
    check(typeof record.engine[key] === 'string' && record.engine[key].trim() &&
      record.engine[key] !== 'unknown', `engine ${key} missing`);
  }
  validateShape(record.engine.executableSha256, hashSchema, 'engine hash');
  validateShape(record.runnerSha256, hashSchema, 'runner hash');
  check(record.status === 'complete' && record.exitCode === 0 && record.signal === null &&
    record.replayVerified === true && record.snapshotRestored === true, 'incomplete replay');
  check(record.engineTermination?.status === 'verified' &&
    record.engineTermination.exitCode === 0 && record.engineTermination.signal === null &&
    record.engineTermination.source === 'wait4-child-receipt',
  'verified engine-child termination receipt required; outer replay CLI exit is insufficient');
  check(sameWork(record.work, r.work), 'engine fixed work mismatch');
  const capture = synthetic ? null : readJSON(loaded.artifacts.evidence);
  if (capture && (Object.hasOwn(capture,'presentationDenominator') || Object.hasOwn(capture,'expectedFullMemoryHash'))) {
    const denominator = capture.presentationDenominator ? {...capture.presentationDenominator,presentations:r.work.presentedFrames} :
      {source:Object.hasOwn(capture,'replayWindow')?r.work.presentSource:'per-instance DirectX present_pace / get_present_frame_ends',presentations:r.work.presentedFrames,logicalGameFrames:null};
    check(require('node:util').isDeepStrictEqual(record.presentationDenominator,denominator),'record presentation provenance mismatch');
  }
  const cpu = record.cpu;
  check(cpu && cpu.source === 'process-user-system' && cpu.scope === 'whole-process' &&
    cpu.allThreads === true && cpu.descendants === 'none', 'CPU provenance must be whole-process user+system, all threads, no descendants (includes compile/restore/tier-up/verification)');
  check(cpu.counterApi === 'wait4(child).ru_utime+ru_stime' &&
    cpu.target === 'engine-process', 'CPU counter API/engine target missing or unsupported');
  for (const key of ['userMicroseconds', 'systemMicroseconds']) {
    check(Number.isSafeInteger(cpu[key]) && cpu[key] >= 0, `invalid CPU ${key}`);
  }
  const total = cpu.userMicroseconds + cpu.systemMicroseconds;
  check(Number.isSafeInteger(total) && total > 0, 'CPU total must be positive');
  return { cpuScope: cpu.scope, cpuMilliseconds: total / 1000, guestMilliseconds: r.work.guestMilliseconds,
    presentedFrames: r.work.presentedFrames };
}

function coverage(apps, requiredApps, synthetic = false) {
  if (requiredApps === undefined) return { requiredApps: null, targetGames: null, missingApps: null, targetMet: false };
  check(Array.isArray(requiredApps) && requiredApps.length > 0 &&
    requiredApps.every(app => typeof app === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(app)) &&
    new Set(requiredApps).size === requiredApps.length, 'unique nonempty required app identities required');
  const missingApps = requiredApps.filter(app => !apps.includes(app));
  return { requiredApps: [...requiredApps], targetGames: requiredApps.length, missingApps,
    targetMet: !synthetic && missingApps.length === 0 };
}

function aggregate(suite, records, options = {}) {
  check(Array.isArray(suite) && suite.length > 0, 'cannot aggregate an empty suite');
  check(Array.isArray(records) && records.length === suite.length * ENGINES.length,
    'expected exactly one receipt per app and engine');
  const used = new Set();
  const rows = [];
  const environments = new Map();
  let host;
  for (const loaded of suite) for (const engine of ENGINES) {
    const matches = records.filter(record => record.app === loaded.recipe.app && record.engine?.name === engine);
    check(matches.length === 1, `missing/duplicate receipt: ${loaded.recipe.app}/${engine}`);
    const record = matches[0];
    check(!used.has(record), 'duplicate receipt');
    used.add(record);
    const metrics = validateRecord(record, loaded, engine, options);
    const location = JSON.stringify([record.engine.host, record.engine.architecture]);
    check(host === undefined || host === location, 'mixed host/architecture across engines');
    host = location;
    const environment = JSON.stringify(record.engine);
    check(!environments.has(engine) || environments.get(engine) === environment,
      `mixed ${engine} host/version/tier/executable in suite`);
    environments.set(engine, environment);
    rows.push({ app: loaded.recipe.app, engine, ...metrics,
      cpuMsPerGuestSecond: metrics.cpuMilliseconds * 1000 / metrics.guestMilliseconds,
      cpuMsPerPresentedFrame: metrics.cpuMilliseconds / metrics.presentedFrames });
  }
  check(used.size === records.length, 'unexpected receipts');
  const totals = ENGINES.map(engine => {
    const group = rows.filter(row => row.engine === engine);
    const cpuMilliseconds = group.reduce((n, row) => n + row.cpuMilliseconds, 0);
    const guestMilliseconds = group.reduce((n, row) => n + row.guestMilliseconds, 0);
    const presentedFrames = group.reduce((n, row) => n + row.presentedFrames, 0);
    return { engine, cpuScope: 'whole-process', cpuMilliseconds, guestMilliseconds, presentedFrames,
      cpuMsPerGuestSecond: cpuMilliseconds * 1000 / guestMilliseconds,
      cpuMsPerPresentedFrame: cpuMilliseconds / presentedFrames };
  });
  return { kind: options.synthetic ? 'synthetic-test-only' : 'retained-game-measurements',
    games: suite.length, ...coverage(suite.map(x => x.recipe.app), options.requiredApps, options.synthetic), rows, totals };
}

function readRecords(directory, suite) {
  const expected = suite.flatMap(x => ENGINES.map(engine => `${x.recipe.app}.${engine}.json`)).sort();
  const actual = fs.readdirSync(directory).filter(name => name.endsWith('.json')).sort();
  check(JSON.stringify(actual) === JSON.stringify(expected), 'receipt directory has missing or unexpected JSON records');
  return expected.map(name => {
    const record = readJSON(containedFile(directory, name));
    check(name === `${record.app}.${record.engine?.name}.json`, 'receipt filename identity mismatch');
    check(Array.isArray(record.logs) && record.logs.length > 0, 'engine logs absent');
    for (const artifact of record.logs) verifyArtifact(directory, artifact);
    return record;
  });
}

// The adapter process is finite, output-bounded, and never uses a shell. No
// retries after a failure/timeout. An adapter must own/reap its engine children;
// on POSIX the process group is killed on timeout/output overflow as well.
function invokeAdapter(runner, job, { timeoutMs = 60000, maxBytes = 4 * 1024 * 1024 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [runner], { detached: process.platform !== 'win32',
      stdio: ['pipe', 'pipe', 'pipe'] });
    const chunks = { stdout: [], stderr: [] };
    let bytes = 0, failure;
    function stop(error) {
      failure ||= error;
      try {
        if (process.platform !== 'win32' && child.pid) process.kill(-child.pid, 'SIGKILL');
        else child.kill('SIGKILL');
      } catch (e) { if (e.code !== 'ESRCH') failure = e; }
    }
    const timer = setTimeout(() => stop(new Error('adapter timed out; scope closed')), timeoutMs);
    child.on('error', error => { failure ||= error; });
    for (const stream of ['stdout', 'stderr']) child[stream].on('data', chunk => {
      bytes += chunk.length;
      if (bytes > maxBytes) stop(new Error('adapter output limit; scope closed'));
      else chunks[stream].push(chunk);
    });
    child.stdin.on('error', error => { failure ||= error; });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      const output = Object.fromEntries(Object.entries(chunks).map(([k, v]) => [k, Buffer.concat(v).toString('utf8')]));
      if (failure || code !== 0 || signal) {
        const error = failure || new Error(`adapter failed: exit=${code} signal=${signal}`);
        error.output = output;
        reject(error);
      } else resolve(output);
    });
    child.stdin.end(JSON.stringify(job));
  });
}

async function orchestrate(suite, options) {
  options = { ...options, runner: options.runner || path.join(__dirname, 'perf-warp-runner.cjs') };
  check(options.runner && options.d8 && options.sm && options.output,
    'live replay unavailable without an explicit WARP adapter, --runner, --d8, --sm and --output; use --records for retained evidence');
  check(/\.(cjs|js)$/.test(options.runner), 'runner must be a Node JavaScript adapter');
  const runner = fs.realpathSync(options.runner);
  const runnerSha256 = sha256(fs.readFileSync(runner));
  const engines = {};
  for (const name of ENGINES) {
    const executable = fs.realpathSync(name === 'd8' ? options.d8 : options.sm);
    check(fs.statSync(executable).isFile(), 'engine executable must be a file');
    engines[name] = { executable, executableSha256: sha256(fs.readFileSync(executable)) };
  }
  // Do not overwrite or mix an earlier run's evidence.
  fs.mkdirSync(options.output);
  const records = [];
  for (const loaded of suite) for (const engine of ENGINES) {
    const stem = `${loaded.recipe.app}.${engine}`;
    const saveLogs = output => Object.entries(output).map(([stream, content]) => {
      const name = `${stem}.${stream}.log`;
      // Even an empty stderr is retained; the receipt references stdout only.
      fs.writeFileSync(path.join(options.output, name), content, { flag: 'wx' });
      return { path: name, sha256: sha256(content) };
    });
    let output;
    try {
      output = await invokeAdapter(runner, { schemaVersion: 1, operation: 'fixed-work-replay',
        ...loaded, engine: { name: engine, ...engines[engine] }, runnerSha256 });
    } catch (error) {
      if (error.output) saveLogs(error.output);
      throw error;
    }
    const logs = saveLogs(output).filter(log => log.path.endsWith('.stdout.log'));
    const record = JSON.parse(output.stdout);
    check(record.runnerSha256 === runnerSha256 &&
      record.engine?.executableSha256 === engines[engine].executableSha256, 'adapter/engine executable hash mismatch');
    validateRecord(record, loaded, engine);
    // Detect changed inputs/runner/engines before accepting the next job.
    check(sha256(fs.readFileSync(runner)) === runnerSha256 &&
      sha256(fs.readFileSync(engines[engine].executable)) === engines[engine].executableSha256,
    'adapter/engine changed during replay');
    check(loadRecipe(loaded.directory).recipeSha256 === loaded.recipeSha256, 'recipe changed during replay');
    record.logs = logs;
    fs.writeFileSync(path.join(options.output, `${stem}.json`), JSON.stringify(record, null, 2) + '\n', { flag: 'wx' });
    records.push(record);
  }
  return aggregate(suite, records, options);
}

function parseArgs(argv) {
  const [command = 'help', ...args] = argv;
  check(['help', 'schema', 'preparation-schema', 'validate', 'run'].includes(command), 'unknown command');
  const options = {};
  for (const arg of args) {
    const match = /^--(suite|records|runner|d8|sm|output|required-apps)=(.+)$/.exec(arg);
    check(match && !Object.hasOwn(options, match[1]), `invalid/duplicate option: ${arg}`);
    if (match[1] === 'required-apps') {
      check(!Object.hasOwn(options, 'requiredApps'), 'duplicate required apps');
      options.requiredApps = match[2].split(',');
      coverage([], options.requiredApps);
    } else options[match[1]] = path.resolve(match[2]);
  }
  check(!(options.records && (options.runner || options.d8 || options.sm || options.output)),
    '--records cannot be combined with live-run options');
  check(command === 'run' || Object.keys(options).every(key => ['suite', 'requiredApps'].includes(key) && command === 'validate'),
    'options not applicable to command');
  return { command, options };
}
async function main(argv = process.argv.slice(2)) {
  const { command, options } = parseArgs(argv);
  if (command === 'schema') { console.log(JSON.stringify(RECIPE_SCHEMA, null, 2)); return; }
  if (command === 'preparation-schema') { console.log(JSON.stringify(PREPARATION_SCHEMA, null, 2)); return; }
  if (command === 'help') {
    console.log('perf-suite schema | preparation-schema | validate [--suite=DIR] | run --records=DIR [--suite=DIR]\n' +
      'Live: run --runner=ADAPTER.cjs --d8=PATH --sm=PATH --output=NEW_DIR [--suite=DIR]\n' +
      'Bundled runner: perf-warp-runner.cjs; supply native engine binaries and reviewed captures.\n' +
      'Coverage: --required-apps=APP1,APP2,...; unspecified coverage cannot pass a corpus gate.\n' +
      'See the source header for recipe, capture evidence and adapter contracts.');
    return;
  }
  const suite = loadSuite(options.suite || path.join(ROOT, 'scratch', 'perf-suite'),
    { allowPreparations: command === 'validate' });
  if (command === 'validate') {
    const measurements = suite.filter(item => !item.preparation).length;
    console.log(JSON.stringify({ validatedRecipes: measurements, preparations: suite.length - measurements,
      ...coverage(suite.filter(item => !item.preparation).map(item => item.recipe.app), options.requiredApps),
      targetMet: false })); // Validated recipes alone are not measured engine receipts.
    return;
  }
  const report = options.records ? aggregate(suite, readRecords(options.records, suite), options) : await orchestrate(suite, options);
  console.log(JSON.stringify(report, null, 2));
}
module.exports = { RECIPE_SCHEMA, PREPARATION_SCHEMA, ENGINES, sha256, validateRecipe, loadRecipe, projectCapture, loadSuite,
  validateRecord, aggregate, coverage, readRecords, parseArgs, main };
if (require.main === module) main().catch(error => { console.error(`perf-suite: ${error.message}`); process.exitCode = 1; });
