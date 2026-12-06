#!/usr/bin/env node
'use strict';

// Live perf-suite adapter. Wine Assembly runs original old games in an emulator;
// these replays measure emulator compatibility/performance, not security work.
// node tools/perf-suite.js run --runner=tools/perf-warp-runner.cjs \
//   --d8=/absolute/engine/binary --sm=/absolute/engine/binary --output=NEW_DIR
// Capture evidence adds replayWindow:{firstMark,lastMark,runCalls,hash,counts}
// and replaySegments:[{path,sha256},...] (consecutive .s1..sN; [] if unsplit).
// Denominators remain reviewed ORIGINAL virtual-clock/presentation evidence.
// Default engine tiering is deliberately reported as mixed, including compile,
// restore, tier-up and verification CPU. This is not steady-state/window CPU.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const cp = require('node:child_process');
const { isDeepStrictEqual: equal } = require('node:util');
const perf = require('./perf-suite.js');
const warp = require('./perf-warp-adapter.cjs');
const { shellResult } = require('./wasm-replay.js');
const CLI = path.join(__dirname, 'wasm-replay.js');
function check(ok, message) { if (!ok) throw new Error(message); }
function digest(file) { return perf.sha256(fs.readFileSync(file)); }

function captureFields(loaded) {
  return { presentationDenominator: perf.projectCapture(loaded).presentationDenominator };
}

function verifyReplay(child, nested, expected, executable) {
  const parsed = warp.parse(child, expected);
  check(nested && nested.executable === executable &&
    nested.engine === (expected.engine === 'd8' ? 'd8' : 'sm'), 'nested executable/engine mismatch');
  const actual = shellResult(nested, nested.engine);
  const reported = JSON.parse(child.stdout);
  check(equal(reported, { engine: nested.engine, engineArgs: '', rep: 0, ...actual }),
    'outer JSON does not match retained nested engine output/CPU');
  check(equal(parsed.correctness.counts, expected.counts), 'capture crossing counts changed');
  return { ...parsed, engineTermination: actual.engineTermination };
}

function segments(loaded, capture) {
  check(Array.isArray(capture.replaySegments), 'capture replaySegments manifest required (even if empty)');
  const root = fs.realpathSync(loaded.directory);
  return capture.replaySegments.map((a, i) => {
    check(a.path === `${loaded.recipe.replay.path}.s${i + 1}` && /^[a-f0-9]{64}$/.test(a.sha256),
      'replay segments must be hashed consecutive s1..sN');
    const file = fs.realpathSync(path.resolve(root, a.path));
    check(file.startsWith(root + path.sep) && digest(file) === a.sha256, 'replay segment identity mismatch');
    return { file, sha256: a.sha256 };
  });
}

// Exported separately so real tiny-WARP tooling tests cannot create game records.
function runReplay({ wasm, log, engine, executable, expected }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'perf-warp-runner-'));
  try {
    const receipt = path.join(dir, 'engine.json');
    const invocation = warp.invocation({ replayCli: CLI, wasm, log, engine, executable });
    invocation.args.push(`--process-receipt=${receipt}`);
    const child = cp.spawnSync(invocation.executable, invocation.args, {
      encoding: 'utf8', env: { ...process.env, ...invocation.env },
      detached: process.platform !== 'win32',
      timeout: 50000, maxBuffer: 8 * 1024 * 1024,
    });
    // spawnSync handles direct-child termination on timeout/buffer failure and
    // reaps it before returning. Its historical PID no longer authorizes a
    // group signal, even with detached:true; that can target a reused identity
    // and a signal error would mask the replay failure. Descendant cleanup
    // requires a live supervisor, not a post-wait signal here.
    check(!child.error && child.status === 0 && child.signal === null,
      `replay failed: ${child.error?.message || child.status}; ${child.stderr || ''}`);
    const nested = JSON.parse(fs.readFileSync(receipt, 'utf8'));
    const observation = verifyReplay(child, nested, { ...expected, engine }, executable);
    return { observation, retained: { invocation: invocation.args, stdout: child.stdout,
      stderr: child.stderr, nested } };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

function runJob(job) {
  check(job?.schemaVersion === 1 && job.operation === 'fixed-work-replay', 'invalid suite job');
  const loaded = perf.loadRecipe(job.directory);
  check(loaded.recipeSha256 === job.recipeSha256, 'job recipe identity changed');
  const name = job.engine?.name;
  check(perf.ENGINES.includes(name), 'unsupported engine');
  const executable = fs.realpathSync(job.engine.executable);
  const executableSha256 = digest(executable);
  check(executableSha256 === job.engine.executableSha256 && digest(__filename) === job.runnerSha256,
    'job executable/runner identity mismatch');
  // jsvu launch wrappers may introduce descendants and hide their CPU. Require
  // the actual native executable, not a shell/Node script with a trusted name.
  const fd = fs.openSync(executable, 'r'), magic = Buffer.alloc(4);
  try { fs.readSync(fd, magic, 0, 4, 0); } finally { fs.closeSync(fd); }
  check(magic.equals(Buffer.from([0x7f, 0x45, 0x4c, 0x46])) ||
    ['cffaedfe', 'feedfacf'].includes(magic.toString('hex')), 'use the native engine binary, not a wrapper');
  const capture = JSON.parse(fs.readFileSync(loaded.artifacts.evidence, 'utf8'));
  const manifest = segments(loaded, capture);
  check(!fs.existsSync(`${loaded.artifacts.replay}.s${manifest.length + 1}`), 'unmanifested replay segment');
  const expected = capture.replayWindow;
  check(expected && expected.firstMark === loaded.recipe.work.startBatch &&
    expected.lastMark === loaded.recipe.work.endBatch && expected.runCalls === loaded.recipe.work.replayCalls,
    'reviewed replay window/work mismatch');
  const version = cp.spawnSync(executable, ['--version'], { encoding: 'utf8', timeout: 5000, maxBuffer: 65536 });
  check(!version.error && version.status === 0 && version.signal === null && version.stdout.trim(), 'engine version query failed');
  const cliSha256 = digest(CLI);
  const { observation, retained } = runReplay({ wasm: loaded.artifacts.wasm, log: loaded.artifacts.replay,
    engine: name, executable, expected });
  check(digest(CLI) === cliSha256 && digest(executable) === executableSha256 &&
    digest(__filename) === job.runnerSha256, 'execution tooling changed during replay');
  check(perf.loadRecipe(job.directory).recipeSha256 === loaded.recipeSha256 &&
    manifest.every(a => digest(a.file) === a.sha256), 'capture changed during replay');
  const r = loaded.recipe;
  const record = { schemaVersion: 1, kind: 'game-measurement', synthetic: false,
    app: r.app, commit: r.commit, recipeSha256: loaded.recipeSha256,
    ...Object.fromEntries(['wasm', 'snapshot', 'input', 'replay'].map(k => [`${k}Sha256`, r[k].sha256])),
    sourcePatchSha256: r.sourcePatch && r.sourcePatch.sha256,
    runnerSha256: job.runnerSha256, replayCliSha256: cliSha256,
    engine: { name, version: version.stdout.trim(), tier: 'default mixed tiering (compile/restore/tier-up included)',
      architecture: os.arch(), host: `${os.hostname()} ${os.platform()} ${os.release()}`, executableSha256 },
    status: 'complete', exitCode: 0, signal: null, replayVerified: true, snapshotRestored: true,
    engineTermination: observation.engineTermination, work: r.work, cpu: observation.cpu,
    correctness: observation.correctness, retained, ...captureFields(loaded) };
  perf.validateRecord(record, loaded, name);
  return record;
}
module.exports = { verifyReplay, runReplay, runJob, captureFields };
if (require.main === module) {
  try { console.log(JSON.stringify(runJob(JSON.parse(fs.readFileSync(0, 'utf8'))))); }
  catch (error) { console.error(`perf-warp-runner: ${error.message}`); process.exitCode = 1; }
}
