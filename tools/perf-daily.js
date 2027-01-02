#!/usr/bin/env node
'use strict';
// tl;dr: one short perf-suite run a day, unattended. Compares origin/main with
// the last build recorded on perf-history, on a temporary box that is always
// stopped afterwards (it keeps no snapshot), and publishes the result. Started by the
// wine-perf-daily timer on the Boat box (docs/perf-suite.md "Daily run").
//
//   node tools/perf-daily.js [--baseline=REF] [--candidate=REF] [--dry-run] [-- extra perf-suite flags]
//
// Skips the day when nothing that reaches the emulator changed. Needs the
// signed-in `box` command, an ssh key and push access to origin.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
// One measurement per game: the step-pinned twin where there is one, since it
// stays comparable when a build changes timing. Leaves out the batch-window
// originals of starcraft, jazz2 and moorhuhn (40% of the full suite's time).
const WORKLOADS = ['warcraft3', 'starcraft_steps', 'jazz2_steps', 'moorhuhn_steps', 'castle_gm5', 'heroes3', 'heroes2', 'quake2_soft',
  'startup_notepad', 'startup_calc', 'micro', 'raster', 'gdi_blit', 'api_storm', 'thread_pingpong'];
const MEASURED_PATHS = ['src', 'lib', 'test/run.js', 'tools/watx-src', 'tools/perf-release-workloads.json', 'tools/perf-micro.js'];
const BOX_TTL_SECONDS = 1800;

const argv = process.argv.slice(2);
const cut = argv.indexOf('--');
const own = cut < 0 ? argv : argv.slice(0, cut);
const extra = cut < 0 ? [] : argv.slice(cut + 1);
const opt = (n, d) => { const h = own.find(a => a.startsWith(`--${n}=`)); return h ? h.slice(n.length + 3) : d; };
const log = (...a) => console.log(`[perf-daily ${new Date().toISOString().slice(11, 19)}]`, ...a);
const run = (cmd, args, o = {}) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 28, cwd: ROOT, ...o });
  if (r.status !== 0 && !o.allowFail) throw new Error(`${cmd} ${args.slice(0, 3).join(' ')} failed (${r.status}): ${(r.stderr || r.stdout || '').slice(-600)}`);
  return r;
};
const git = (...a) => run('git', a).stdout.trim();

// The candidate of the newest recorded run in which most jobs worked.
function lastRecorded(results) {
  return results.filter(r => r.rows.filter(x => x.error).length * 2 <= r.rows.length)
    .sort((a, b) => String(b.finishedAt).localeCompare(String(a.finishedAt)))[0]?.builds.candidate.commit || null;
}

function recordedResults() {
  return git('ls-tree', '--name-only', 'origin/perf-history', 'results/').split('\n').filter(f => f.endsWith('.json'))
    .map(f => JSON.parse(git('show', `origin/perf-history:${f}`)));
}

const sleep = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
function createBox(name) {
  const out = JSON.parse(run('box', ['new', '--json', '--no-env', '--no-snapshots', '--ttl', String(BOX_TTL_SECONDS), '--name', name]).stdout.trim().split('\n').pop());
  const id = out.id || out.sandbox?.id || out.sandboxes?.[0]?.id;
  if (!/^bx_\w+$/.test(id || '')) throw new Error(`box new returned no id: ${JSON.stringify(out).slice(0, 300)}`);
  return id;
}
function waitForBox(id) {
  for (let i = 0; i < 40; i++) {
    const r = run('box', ['info', id, '--json'], { allowFail: true });
    const s = r.status === 0 ? JSON.parse(r.stdout).sandbox : {};
    if (s.sshEndpoint && (s.state === 'idle' || s.state === 'running')) return;
    sleep(3000);
  }
  throw new Error(`box ${id} was not ready after two minutes`);
}

function main() {
  git('fetch', '-q', 'origin');
  const candidate = git('rev-parse', `${opt('candidate', 'origin/main')}^{commit}`);
  const baseline = opt('baseline') ? git('rev-parse', `${opt('baseline')}^{commit}`) : lastRecorded(recordedResults());
  if (!baseline) throw new Error('perf-history holds no usable run; pass --baseline=REF');
  const changed = baseline === candidate ? '' : git('diff', '--name-only', baseline, candidate, '--', ...MEASURED_PATHS);
  if (!changed) { log(`nothing measured changed since ${baseline.slice(0, 9)}; no run today`); return; }
  log(`${baseline.slice(0, 9)} -> ${candidate.slice(0, 9)}: ${changed.split('\n').length} measured files changed`);
  if (own.includes('--dry-run')) return;
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const mainCheckout = path.dirname(path.resolve(ROOT, git('rev-parse', '--git-common-dir')));
  const out = path.join(mainCheckout, 'scratch', 'runs', `${day}-perf-daily-${candidate.slice(0, 9)}`);
  const id = createBox(`wine-perf-daily-${day}`);
  log(`box ${id}`);
  let status = 1;
  try {
    waitForBox(id);
    const r = spawnSync(process.execPath, ['tools/perf-suite.js', `--box=${id}`, '--box-cli',
      `--ssh-key=${opt('ssh-key', path.join(os.homedir(), '.ssh', 'id_ed25519'))}`, `--baseline=${baseline}`, `--candidate=${candidate}`,
      `--workloads=${WORKLOADS.join(',')}`, '--reps=2', '--game-reps=1', '--confirm', '--lanes=4', `--out=${out}`, '--publish', '--no-story', ...extra],
    { cwd: ROOT, stdio: 'inherit', timeout: (BOX_TTL_SECONDS - 120) * 1000 });
    status = r.status ?? 1;
  } finally {
    // Boat's key may not delete boxes. Stopping one created with --no-snapshots erases it.
    const d = run('box', ['stop', id], { allowFail: true });
    log(d.status === 0 ? `box ${id} stopped` : `box ${id} not stopped (it expires by itself): ${`${d.stdout}${d.stderr}`.slice(-400)}`);
  }
  const board = path.join(mainCheckout, 'messageboard.txt');
  let what = `FAILED, see ${out}`;
  if (status === 0) what = JSON.parse(fs.readFileSync(path.join(out, 'result.json'), 'utf8')).summary;
  if (fs.existsSync(board)) fs.appendFileSync(board, `${new Date().toISOString()} perf-daily ${what}\n`);
  log(what);
  process.exitCode = status;
}

module.exports = { lastRecorded, WORKLOADS };
if (require.main === module) { try { main(); } catch (e) { console.error(`perf-daily: ${e.stack || e.message}`); process.exitCode = 1; } }
