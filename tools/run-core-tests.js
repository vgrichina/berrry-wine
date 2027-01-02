#!/usr/bin/env node
'use strict';

// Portable test runner (CI and local; no bash needed).
//
//   node tools/run-core-tests.js [--tier=unit] [-jN|--jobs=N] [--timeout=SEC]
//        [--heap=MB] [--only=REGEX] [--shard=I/N] [--known-failures=FILE]
//        [--docs]   (only tests that read docs: tools/ci-scope.js)
//        [--heartbeat=SEC] [--mem-guard=MB] [--summary=FILE] [--json=FILE]
//   node tools/run-core-tests.js --aggregate=DIR [--summary=FILE]
//        [--record-known-failures=tools/ci-known-failures.json]
//
// To refresh the known-failures list from a CI run:
//   gh run download RUN -p 'core-shard-*' -D /tmp/shards
//   node tools/run-core-tests.js --aggregate=/tmp/shards --summary= \
//        --record-known-failures=tools/ci-known-failures.json
//
// Same contract as test/run-all.sh, which stays the local multi-tier runner:
//   - membership comes from tools/test-tiers.js (the "complete test-tier
//     membership" gate), never from a list kept here;
//   - every test process is preloaded with test/skip-exit.js, so a test that
//     prints a leading "SKIP" line and exits 0 exits 77 instead, and 77 is
//     counted as SKIP -- never as a pass;
//   - per-test wall-clock caps come from tools/test-timeouts.json, default 300 s.
//
// What it adds:
//   - PASS / SKIP / FAIL / KNOWN counted separately, with the reason for every
//     non-pass, and a Markdown summary appended to $GITHUB_STEP_SUMMARY (or
//     --summary), so skipped coverage is visible in the job page.
//   - Missing fixtures: test/missing-fixture.js (preloaded through NODE_OPTIONS,
//     so test/run.js children too) records every path in the checkout a test
//     tried to read and found missing. A test that then exits non-zero, having
//     read a missing *gitignored* path (test/binaries/..., which a clean
//     checkout never has), is a SKIP naming that path -- not a FAIL, and not a
//     silent exclusion. Missing build outputs or tracked files stay FAILs.
//   - --known-failures=FILE: {"test/test-x.js": "measured reason"} for tests
//     already red on main for reasons unrelated to the host. Such a FAIL is
//     KNOWN (listed with its reason, does not fail the run); such a PASS is
//     reported as fixed so the entry gets removed. Every entry needs a reason.
//   - --shard=I/N splits a tier across CI jobs; --json writes the per-shard
//     record that --aggregate=DIR merges into one summary.
//
// Logs: test/output/core/<tier>/<name>.log. Exit 1 on any FAIL (including a
// timeout), 2 on a usage or membership error.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const { validateTiers } = require('./test-tiers');
const { loadTimeoutOverrides } = require('./test-timeouts');

const ROOT = path.join(__dirname, '..');
const SKIP_EXIT = 77;
const DEFAULT_TIMEOUT = 300;
const SKIP_LINE = /^\s*SKIP(?:\s|:|$)/;
const STATUSES = ['PASS', 'SKIP', 'FAIL', 'KNOWN'];

function usage(message) {
  if (message) console.error(`run-core-tests: ${message}`);
  console.error('usage: node tools/run-core-tests.js [--tier=unit|e2e|smoke] [-jN|--jobs=N] ' +
    '[--timeout=SEC] [--heap=MB] [--only=REGEX] [--docs] [--shard=I/N] [--known-failures=FILE] ' +
    '[--summary=FILE] [--json=FILE]\n       node tools/run-core-tests.js --aggregate=DIR [--summary=FILE]');
  process.exit(2);
}

function parseArgs(argv) {
  const opts = {
    tier: 'unit',
    jobs: Number(process.env.JOBS) || os.availableParallelism?.() || os.cpus().length || 4,
    timeout: null,
    heap: Number(process.env.TEST_HEAP_MB) || 2048,
    only: null,
    shard: null,
    knownFailures: null,
    summary: process.env.GITHUB_STEP_SUMMARY || null,
    json: null,
    aggregate: null,
  };
  for (const a of argv) {
    let m;
    if ((m = /^--tier=(.+)$/.exec(a))) opts.tier = m[1];
    else if ((m = /^(?:-j|--jobs=)(\d+)$/.exec(a))) opts.jobs = Number(m[1]);
    else if ((m = /^--timeout=(\d+)$/.exec(a))) opts.timeout = Number(m[1]);
    else if ((m = /^--heap=(\d+)$/.exec(a))) opts.heap = Number(m[1]);
    else if ((m = /^--only=(.+)$/.exec(a))) opts.only = new RegExp(m[1]);
    else if (a === '--docs') opts.docs = true;
    else if ((m = /^--shard=(\d+)\/(\d+)$/.exec(a))) {
      opts.shard = { index: Number(m[1]), count: Number(m[2]) };
      if (!(opts.shard.count >= 1 && opts.shard.index >= 1 && opts.shard.index <= opts.shard.count)) {
        usage(`bad shard ${a}`);
      }
    } else if ((m = /^--known-failures=(.+)$/.exec(a))) opts.knownFailures = m[1];
    else if ((m = /^--heartbeat=(\d+)$/.exec(a))) opts.heartbeat = Number(m[1]);
    else if ((m = /^--mem-guard=(\d+)$/.exec(a))) opts.memGuard = Number(m[1]);
    else if ((m = /^--summary=(.*)$/.exec(a))) opts.summary = m[1] || null;
    else if ((m = /^--json=(.+)$/.exec(a))) opts.json = m[1];
    else if ((m = /^--aggregate=(.+)$/.exec(a))) opts.aggregate = m[1];
    else if ((m = /^--record-known-failures=(.+)$/.exec(a))) opts.recordKnown = m[1];
    else if (a === '-h' || a === '--help') usage();
    else usage(`unknown argument ${a}`);
  }
  if (!(opts.jobs >= 1)) usage('jobs must be >= 1');
  return opts;
}

function loadKnownFailures(file, actual) {
  if (!file) return new Map();
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const known = new Map();
  for (const [test, reason] of Object.entries(raw)) {
    if (test.startsWith('//')) continue; // comment keys
    if (!actual.has(test)) throw new Error(`known failure names no discovered test: ${test}`);
    if (typeof reason !== 'string' || !reason.trim()) throw new Error(`known failure needs a reason: ${test}`);
    known.set(test, reason.trim());
  }
  return known;
}

function firstSkipReason(log) {
  for (const line of log.split('\n')) {
    if (SKIP_LINE.test(line)) return line.trim().replace(/^SKIP[:\s]*/, '').slice(0, 200) || '(no reason given)';
  }
  return '(exit 77, no SKIP line)';
}

// The line a reader wants next to "exit 1": the thrown error or failed assertion.
function firstErrorLine(log) {
  const lines = log.split('\n');
  const hit = lines.find(l => /^(?:\w*Error|AssertionError)\b|^\s*(?:FAIL|not ok)\b/.test(l.trim()));
  return hit ? hit.trim().slice(0, 200) : '';
}

// Missing paths that are build products or scratch output are the test's (or
// the build's) fault, never a fixture the host lacks.
const NOT_FIXTURES = ['build/', 'test/output/', 'node_modules/', '.git/'];

// The gitignored paths, among those a test tried to read and found missing:
// test/binaries/ and the other game-media trees CI never has. One git call.
// A path read through a tracked symlink (the repo-root `binaries` ->
// test/binaries) names the ignored tree only after resolving the link; git
// check-ignore refuses a path "beyond a symbolic link". Resolve the deepest
// existing ancestor and keep the missing tail.
function throughLinks(p) {
  let dir = p, tail = '';
  while (dir !== path.dirname(dir) && !fs.existsSync(dir)) {
    tail = path.join(path.basename(dir), tail);
    dir = path.dirname(dir);
  }
  try { return path.join(fs.realpathSync(dir), tail); } catch (_) { return p; }
}

function missingFixtures(missingLog) {
  let paths;
  try { paths = fs.readFileSync(missingLog, 'utf8').split('\n').filter(Boolean); } catch (_) { return []; }
  const root = fs.realpathSync(ROOT);
  const rel = [...new Set(paths.map(p => path.relative(root, throughLinks(p)).split(path.sep).join('/')))]
    .filter(p => p && !p.startsWith('..') && !NOT_FIXTURES.some(prefix => p.startsWith(prefix)));
  if (!rel.length) return [];
  const r = spawnSync('git', ['check-ignore', '--no-index', '--stdin'], { cwd: ROOT, input: rel.join('\n') + '\n', encoding: 'utf8' });
  if (r.status !== 0 && r.status !== 1) return [];
  return r.stdout.split('\n').filter(Boolean);
}

function killTree(child) {
  // The child leads its own process group (detached), so this also reaches a
  // test/run.js or browser it started -- otherwise those outlive the cap.
  try { process.kill(-child.pid, 'SIGKILL'); } catch (_) {
    try { child.kill('SIGKILL'); } catch (__) { /* already gone */ }
  }
}

// Tests in flight: name -> { child, killedFor }.
const LIVE = new Map();

// Resident bytes per process group, from /proc (Linux only; {} elsewhere).
function groupRss() {
  const rss = new Map();
  let pids;
  try { pids = fs.readdirSync('/proc').filter(p => /^\d+$/.test(p)); } catch (_) { return rss; }
  const page = 4096;
  for (const pid of pids) {
    try {
      const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
      const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
      const pgrp = Number(fields[2]);
      const resident = Number(fs.readFileSync(`/proc/${pid}/statm`, 'utf8').split(' ')[1]) * page;
      rss.set(pgrp, (rss.get(pgrp) || 0) + resident);
    } catch (_) { /* process exited meanwhile */ }
  }
  return rss;
}

// --mem-guard=MB: when the host's available memory drops below MB, kill the
// in-flight test whose process group holds the most memory and report it as
// FAIL, instead of letting the kernel OOM-kill the CI runner itself (which
// loses the whole shard's results). One test that ballooned past 12 GB in a
// few seconds did exactly that on GitHub's 16 GB runners.
function startMemoryGuard(limitMb) {
  const timer = setInterval(() => {
    const availMb = os.freemem() / 1048576;
    if (availMb >= limitMb || !LIVE.size) return;
    const rss = groupRss();
    let victim = null;
    let most = -1;
    for (const [name, entry] of LIVE) {
      if (entry.killedFor) continue;
      const bytes = rss.get(entry.child.pid) ?? 0;
      if (bytes > most) { most = bytes; victim = [name, entry]; }
    }
    if (!victim) return;
    const [name, entry] = victim;
    entry.killedFor = `killed by memory guard: host had ${availMb.toFixed(0)} MB available (< ${limitMb}), ` +
      `test process group resident ${(most / 1048576).toFixed(0)} MB`;
    console.log(`[mem-guard] ${name}: ${entry.killedFor}`);
    killTree(entry.child);
  }, 500);
  timer.unref();
}

function runOne(file, opts, timeouts, known, logDir) {
  return new Promise((resolve) => {
    const name = path.basename(file, '.js');
    const logPath = path.join(logDir, `${name}.log`);
    const missingLog = path.join(logDir, `${name}.missing`);
    fs.rmSync(missingLog, { force: true });
    const out = fs.openSync(logPath, 'w');
    const cap = opts.timeout ?? timeouts.get(file)?.seconds ?? DEFAULT_TIMEOUT;
    const start = Date.now();
    // skip-exit.js only in the test process (its exit status is the verdict);
    // missing-fixture.js through NODE_OPTIONS so test/run.js children record too.
    const preload = JSON.stringify(path.join(ROOT, 'test', 'missing-fixture.js'));
    const child = spawn(process.execPath, ['--require', path.join(ROOT, 'test', 'skip-exit.js'), file], {
      cwd: ROOT,
      detached: process.platform !== 'win32',
      stdio: ['ignore', out, out],
      env: Object.assign({}, process.env, {
        NODE_OPTIONS: `${process.env.NODE_OPTIONS || ''} --max-old-space-size=${opts.heap} --require=${preload}`.trim(),
        WA_TEST_SKIP_EXIT: String(SKIP_EXIT),
        WA_MISSING_FIXTURE_LOG: missingLog,
      }),
    });
    let timedOut = false;
    const timer = cap > 0 ? setTimeout(() => { timedOut = true; killTree(child); }, cap * 1000) : null;
    const entry = { child, killedFor: null };
    LIVE.set(name, entry);
    let finished = false;
    const finish = (code, signal) => {
      if (finished) return;
      finished = true;
      LIVE.delete(name);
      if (timer) clearTimeout(timer);
      fs.closeSync(out);
      const seconds = (Date.now() - start) / 1000;
      const log = fs.readFileSync(logPath, 'utf8');
      let status;
      let reason = '';
      if (entry.killedFor) {
        status = 'FAIL';
        reason = entry.killedFor;
        fs.appendFileSync(logPath, `\nrun-core-tests: ${entry.killedFor}\n`);
      } else if (timedOut) {
        status = 'FAIL';
        reason = `timeout after ${cap}s`;
        fs.appendFileSync(logPath, `\nrun-core-tests: killed after ${cap}s wall clock\n`);
      } else if (code === 0) status = 'PASS';
      else if (code === SKIP_EXIT) { status = 'SKIP'; reason = firstSkipReason(log); }
      else {
        status = 'FAIL';
        reason = signal ? `signal ${signal}` : `exit ${code}`;
        const detail = firstErrorLine(log);
        if (detail) reason += `: ${detail}`;
        const fixtures = missingFixtures(missingLog);
        if (fixtures.length) {
          // The test could not have run its checks: it needed a gitignored
          // input this checkout does not have. Said so, with the path, as a SKIP.
          status = 'SKIP';
          reason = `missing gitignored fixture ${fixtures[0]}` +
            (fixtures.length > 1 ? ` (+${fixtures.length - 1} more)` : '') + ` [exit ${code}]`;
          fs.appendFileSync(logPath, `\nrun-core-tests: SKIP, missing gitignored fixture(s):\n  ${fixtures.join('\n  ')}\n`);
        }
      }
      let note = '';
      if (known.has(file)) {
        if (status === 'FAIL') { status = 'KNOWN'; note = known.get(file); }
        // A "flaky:" entry was measured both passing and failing; its pass is
        // expected sometimes and is not a removal hint.
        else if (status === 'PASS' && !/^flaky\b/i.test(known.get(file))) {
          note = 'listed as a known failure but PASSED: remove it from the known-failures file';
        }
      }
      resolve({ file, name, status, reason, note, seconds, log: path.relative(ROOT, logPath) });
    };
    child.on('error', (err) => { fs.appendFileSync(logPath, `\nspawn error: ${err.message}\n`); finish(1, null); });
    child.on('exit', finish);
  });
}

function mdEscape(s) {
  return String(s).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function countResults(results) {
  const counts = Object.fromEntries(STATUSES.map(s => [s, 0]));
  for (const r of results) counts[r.status]++;
  return counts;
}

function writeSummary(file, title, results, wallSeconds, knownFile = 'tools/ci-known-failures.json') {
  const counts = countResults(results);
  const lines = [];
  lines.push(`## ${title}`, '');
  lines.push('| PASS | SKIP | FAIL | KNOWN-FAIL | total | wall |');
  lines.push('|---:|---:|---:|---:|---:|---:|');
  lines.push(`| ${counts.PASS} | ${counts.SKIP} | ${counts.FAIL} | ${counts.KNOWN} | ${results.length} | ${wallSeconds.toFixed(0)} s |`);
  lines.push('');
  lines.push('Skips are not passes: a skipped test did not run its checks on this host, usually because a ' +
    'gitignored fixture under `test/binaries/` or a platform tool is absent. KNOWN-FAIL tests are red on main ' +
    `for a measured reason listed in \`${knownFile}\`; they do not fail the job and are not passes either.`);
  const section = (status, heading, open) => {
    const rows = results.filter(r => r.status === status);
    if (!rows.length) return;
    lines.push('', `<details${open ? ' open' : ''}><summary><b>${heading} (${rows.length})</b></summary>`, '',
      '| test | reason |', '|---|---|');
    for (const r of rows) lines.push(`| \`${r.name}\` | ${mdEscape(r.status === 'KNOWN' ? `${r.note} — ${r.reason}` : r.reason)} |`);
    lines.push('', '</details>');
  };
  section('FAIL', 'Failed', true);
  const fixed = results.filter(r => r.status === 'PASS' && r.note);
  if (fixed.length) {
    lines.push('', `### Known failures that now pass (${fixed.length})`, '');
    for (const r of fixed) lines.push(`- \`${r.file}\`: remove it from \`${knownFile}\``);
  }
  section('SKIP', 'Skipped', false);
  section('KNOWN', 'Known failures', false);
  const slow = [...results].sort((a, b) => b.seconds - a.seconds).slice(0, 10);
  lines.push('', '<details><summary>Slowest 10</summary>', '', '| test | status | seconds |', '|---|---|---:|');
  for (const r of slow) lines.push(`| \`${r.name}\` | ${r.status} | ${r.seconds.toFixed(1)} |`);
  lines.push('', '</details>', '');
  fs.appendFileSync(file, lines.join('\n') + '\n');
}

function printTotals(results, wall) {
  const counts = countResults(results);
  console.log('======================================');
  console.log(`TOTAL: ${counts.PASS} passed, ${counts.SKIP} skipped, ${counts.FAIL} failed, ` +
    `${counts.KNOWN} known failures (${results.length} files, ${wall.toFixed(0)}s)`);
  for (const r of results.filter(x => x.status === 'FAIL')) console.log(`  fail: ${r.name} (${r.reason}) ${r.log}`);
  for (const r of results.filter(x => x.status === 'PASS' && x.note)) {
    console.log(`::warning title=Known failure now passes::${r.file} ${r.note}`);
  }
  return counts;
}

function aggregate(opts) {
  const records = fs.readdirSync(opts.aggregate, { recursive: true })
    .filter(f => String(f).endsWith('.json'))
    .map(f => JSON.parse(fs.readFileSync(path.join(opts.aggregate, String(f)), 'utf8')))
    .filter(r => Array.isArray(r.results));
  if (!records.length) {
    console.error(`run-core-tests: no shard records under ${opts.aggregate}`);
    process.exit(1);
  }
  const results = records.flatMap(r => r.results).sort((a, b) => a.file.localeCompare(b.file));
  const wall = Math.max(...records.map(r => r.wallSeconds));
  const expected = records[0].shard ? records[0].shard.count : 1;
  const tier = records[0].tier;
  console.log(`aggregated ${records.length}/${expected} shard record(s), tier ${tier}`);
  const counts = printTotals(results, wall);
  if (records.length !== expected) {
    console.log(`::error title=Missing shard records::${expected - records.length} of ${expected} shards produced no record ` +
      '(build failed, runner lost, or cancelled); their tests are neither passed nor skipped');
  }
  if (opts.summary) {
    writeSummary(opts.summary, `Core tests: ${tier} tier, ${records.length}/${expected} shard(s), slowest shard ${wall.toFixed(0)} s`, results, wall,
      records[0].knownFailures || undefined);
  }
  if (opts.recordKnown) recordKnownFailures(opts.recordKnown, records);
  process.exit(counts.FAIL || records.length !== expected ? 1 : 0);
}

// Maintainer step, never run by CI: fold the FAILs of downloaded shard records
// into the known-failures file, each with the platform, commit and the error
// it measured. Existing entries keep their reasons.
function recordKnownFailures(file, records) {
  const current = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  let added = 0;
  for (const record of records) {
    const where = `${record.platform || 'unknown platform'}${record.commit ? ` @ ${record.commit.slice(0, 9)}` : ''}`;
    for (const r of record.results) {
      if (r.status !== 'FAIL' || current[r.file]) continue;
      current[r.file] = `${where}: ${r.reason}`;
      added++;
    }
  }
  const sorted = {};
  for (const key of Object.keys(current).sort((a, b) => (a.startsWith('//') ? -1 : b.startsWith('//') ? 1 : a.localeCompare(b)))) {
    sorted[key] = current[key];
  }
  fs.writeFileSync(file, JSON.stringify(sorted, null, 2) + '\n');
  console.log(`run-core-tests: recorded ${added} new known failure(s) in ${file}`);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.aggregate) return aggregate(opts);
  const tiers = validateTiers(ROOT);
  if (tiers.errors.length) {
    for (const e of tiers.errors) console.error(`test tiers: ${e}`);
    console.error('run-core-tests: refusing to run an incomplete suite');
    process.exit(2);
  }
  if (!['unit', 'e2e', 'smoke'].includes(opts.tier)) usage(`unknown tier ${opts.tier}`);
  let files = tiers.tiers[opts.tier];
  if (opts.only) files = files.filter(f => opts.only.test(f));
  if (opts.docs) files = require('./ci-scope').selectDocsTests(files, ROOT);
  if (opts.shard) files = files.filter((_, i) => i % opts.shard.count === opts.shard.index - 1);
  const actual = new Set(tiers.actual);
  const timeouts = loadTimeoutOverrides({ tests: actual });
  const known = loadKnownFailures(opts.knownFailures, actual);

  const logDir = path.join(ROOT, 'test', 'output', 'core', opts.tier);
  fs.mkdirSync(logDir, { recursive: true });
  console.log(`=== ${opts.tier}${opts.shard ? ` shard ${opts.shard.index}/${opts.shard.count}` : ''}: ` +
    `${files.length} files, ${opts.jobs} at a time ===`);

  const results = [];
  const start = Date.now();
  let next = 0;
  process.on('SIGINT', () => process.exit(130));
  // --heartbeat=SEC: which tests are in flight and how much memory the host
  // has left. If the machine dies under a test (a CI runner lost with
  // "shutdown signal"), the last heartbeat names the suspects.
  const inFlight = new Map();
  const heartbeat = opts.heartbeat > 0 ? setInterval(() => {
    const now = Date.now();
    const running = [...inFlight].map(([name, t0]) => `${name} ${((now - t0) / 1000).toFixed(0)}s`).join(', ');
    console.log(`[heartbeat] ${results.length}/${files.length} done; free ${(os.freemem() / 1048576).toFixed(0)} MB; running: ${running}`);
  }, opts.heartbeat * 1000) : null;
  if (heartbeat) heartbeat.unref();
  if (opts.memGuard > 0) startMemoryGuard(opts.memGuard);
  async function worker() {
    while (next < files.length) {
      const file = files[next++];
      inFlight.set(path.basename(file, '.js'), Date.now());
      const r = await runOne(file, opts, timeouts, known, logDir);
      inFlight.delete(r.name);
      results.push(r);
      const tail = r.status === 'PASS' ? (r.note ? `  ${r.note}` : '') : `  ${r.reason}  ${r.log}`;
      console.log(`${r.status.padEnd(5)} ${r.name.padEnd(48)} ${r.seconds.toFixed(1).padStart(6)}s${tail}`);
    }
  }
  await Promise.all(Array.from({ length: Math.min(opts.jobs, files.length || 1) }, worker));
  const wall = (Date.now() - start) / 1000;
  results.sort((a, b) => a.file.localeCompare(b.file));
  const counts = printTotals(results, wall);

  if (opts.summary) {
    writeSummary(opts.summary, `Core tests: ${opts.tier}${opts.shard ? ` shard ${opts.shard.index}/${opts.shard.count}` : ''}`,
      results, wall, opts.knownFailures || undefined);
  }
  if (opts.json) {
    fs.mkdirSync(path.dirname(path.resolve(opts.json)), { recursive: true });
    fs.writeFileSync(opts.json, JSON.stringify({ tier: opts.tier, shard: opts.shard, wallSeconds: wall, counts,
      knownFailures: opts.knownFailures || null,
      platform: `${process.platform}-${process.arch}`, node: process.version,
      commit: process.env.GITHUB_SHA || null, results }, null, 1) + '\n');
  }
  process.exit(counts.FAIL ? 1 : 0);
}

main().catch((err) => { console.error(err); process.exit(2); });
