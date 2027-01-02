#!/usr/bin/env node
'use strict';
// tl;dr: one command measures a candidate build against a baseline release on
// a quiet ascii.dev box and (with --publish) appends the result to the
// perf-history branch and the story's "Performance over time" charts.
//
//   node tools/perf-suite.js --box=bx_ID --baseline=release/2026-11-25 --candidate=origin/main [--publish]
//   (same as: node tools/perf-release-suite.js ...)
//
// Options:
//   --reps=2            reps per (build, workload); instructions need 1-2
//   --game-reps=N       reps for the game workloads only (default: --reps)
//   --confirm           rerun every series flagged regressed or improved twice more,
//                       on the same box, before judging it
//   --lanes=4           parallel jobs on the box (instruction counts do not care)
//   --workloads=a,b     subset of tools/perf-release-workloads.json ids
//   --out=DIR           evidence dir (default scratch/runs/<UTC>-perf-suite)
//   --files-root=DIR    checkout whose test/binaries holds the game files
//                       (default: the main checkout of this repository)
//   --token-file=F      ascii.dev API token (default $BOX_TOKEN_FILE)
//   --box-cli           reach the box through the signed-in `box` command, no token
//   --ssh-key=F         private key for the box (F.pub is authorized on it)
//   --no-perf           skip hardware counters (CPU and emulator counters only)
//   --publish           commit results to perf-history, refresh the story data
//   --no-story          with --publish: leave PROJECT_STORY.md and story.html alone
//   --issues            with --publish: open a GitHub issue per regression (off by default)
//   --report-only=DIR   re-analyse an existing evidence dir (results.json)
//   --republish         re-render perf-history's index.html/history.json and the story
//                       block from the results already on the branch (no new run)
//
// Same-build A/B (runtime flags, not commits): --baseline may equal --candidate.
//   --variant=NAME      a preset from VARIANTS below (null = the noise arm);
//                       also adds the workloads marked "extra" (x87/MMX-heavy
//                       apps kept for same-build A/Bs) unless --workloads
//   --baseline-args="..." / --candidate-args="..."   extra test/run.js flags
//   --baseline-set=..   / --candidate-set=..         perf-micro --set= exports
//                       (the micro group runs the threaded tier only)
//   A run with role args is never --publish'ed: history is per build.
//
// The box keeps a cache between runs (~/perf-suite): one clone, one built
// checkout per commit (built once, reused forever), and game files rsynced
// from this machine (rsync's size+mtime check: unchanged files cost nothing).
// Method, metrics and budget: docs/perf-suite.md.

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync, spawn } = require('child_process');
const report = require('./perf-release-report.js');

const ROOT = path.resolve(__dirname, '..');
const argv = process.argv.slice(2);
const opt = (n, d) => { const h = argv.find(a => a.startsWith(`--${n}=`)); return h ? h.slice(n.length + 3) : d; };
const flag = n => argv.includes(`--${n}`);
const log = (...a) => console.log(`[perf-suite ${new Date().toISOString().slice(11, 19)}]`, ...a);
const sh = (cmd, args, o = {}) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 28, ...o });
  if (r.status !== 0 && !o.allowFail) throw new Error(`${cmd} ${args.slice(0, 4).join(' ')}... failed (${r.status}): ${(r.stderr || r.stdout || '').slice(-1500)}`);
  return r;
};
const git = (args, o) => sh('git', args, { cwd: ROOT, ...o }).stdout.trim();
// Same-build arms. docs/perf-suite.md "Same-build A/B". The x87 and MMX copy64
// fold arms went with the folds (deleted 2026-12-10); a one-off arm is now
// --baseline-args/--candidate-args plus --baseline-set/--candidate-set.
const VARIANTS = {
  null: { what: 'noise arm: identical flags in both roles' },
};
const splitArgs = s => (s ? s.split(/\s+/).filter(Boolean) : []);
const REMOTE_BIN_FILES = ['perf-micro.js', 'perf-window.cjs', 'perf-window-preload.cjs', 'perf-release-runner.js', 'perf-release-workloads.json'];

// -------------------------------------------------------------------- box --
function boxToken() {
  const f = opt('token-file', process.env.BOX_TOKEN_FILE || '');
  if (!f || !fs.existsSync(f)) throw new Error('need --token-file=FILE (or BOX_TOKEN_FILE) holding the ascii.dev API token');
  return fs.readFileSync(f, 'utf8').trim();
}
async function boxApi(id, method, sub, body) {
  if (flag('box-cli')) {
    if (method === 'GET' && !sub) return { box: JSON.parse(sh('box', ['info', id, '--json']).stdout).sandbox };
    const x = sh('box', ['exec', id, '--timeout', String(Math.ceil(body.timeoutMs / 1000)), body.command], { allowFail: true });
    return { result: { stdout: x.stdout, stderr: x.stderr, exitCode: x.status } };
  }
  const r = await fetch(`https://ascii.dev/api/box/v1/boxes/${id}${sub}`, {
    method, headers: { Authorization: `Bearer ${boxToken()}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  return r.json();
}
async function boxExec(id, command, timeoutMs = 60000) {
  const j = await boxApi(id, 'POST', '/commands', { command, timeoutMs });
  const o = j.result || j.command || j;
  return { stdout: o.stdout || '', stderr: o.stderr || '', code: o.exitCode ?? o.exit_code };
}

// Pin the box's host key: read it through the authenticated exec API, accept
// the ssh-keyscan answer only if it matches, and keep it in a private
// known_hosts. Also make sure our public key is authorized.
async function connect(id, stateDir) {
  const info = await boxApi(id, 'GET', '');
  const box = info.box;
  if (!box) throw new Error(`box ${id}: ${JSON.stringify(info).slice(0, 300)}`);
  if (box.state !== 'idle' && box.state !== 'running') throw new Error(`box ${id} is ${box.state}`);
  if (!box.sshEndpoint) throw new Error(`box ${id} has no sshEndpoint`);
  const [host, port] = box.sshEndpoint.split(':');
  const known = path.join(stateDir, `${id}.known_hosts`);
  const exe = await boxExec(id, 'cat /etc/ssh/ssh_host_ed25519_key.pub');
  const want = exe.stdout.trim().split(/\s+/)[1];
  const scan = sh('ssh-keyscan', ['-p', port, '-t', 'ed25519', host], { allowFail: true }).stdout.trim();
  const got = scan.split('\n').find(l => l.includes('ssh-ed25519'));
  if (!want || !got || got.split(/\s+/)[2] !== want) throw new Error(`box ${id}: host key mismatch between exec API and ssh-keyscan`);
  fs.writeFileSync(known, `${got}\n`);
  const key = opt('ssh-key');
  const pubFile = key ? `${key}.pub` : [path.join(os.homedir(), '.ssh', 'id_ed25519.pub'), path.join(os.homedir(), '.ssh', 'id_rsa.pub')].find(f => fs.existsSync(f));
  const keyArgs = key ? ['-i', key, '-o', 'IdentitiesOnly=yes'] : [];
  const sshBase = ['-p', port, ...keyArgs, '-o', `UserKnownHostsFile=${known}`, '-o', 'StrictHostKeyChecking=yes', '-o', 'BatchMode=yes', '-o', 'ServerAliveInterval=30'];
  const probe = sh('ssh', [...sshBase, `user@${host}`, 'true'], { allowFail: true });
  if (probe.status !== 0) {
    if (!pubFile) throw new Error('no ~/.ssh/id_ed25519.pub to authorize on the box');
    const pub = fs.readFileSync(pubFile, 'utf8').trim();
    await boxExec(id, `mkdir -p ~/.ssh && grep -qxF '${pub}' ~/.ssh/authorized_keys 2>/dev/null || echo '${pub}' >> ~/.ssh/authorized_keys; chmod 600 ~/.ssh/authorized_keys`);
  }
  const ssh = (cmd, o = {}) => sh('ssh', [...sshBase, `user@${host}`, cmd], o);
  const scp = (files, dest) => sh('scp', ['-q', '-P', port, ...keyArgs, '-o', `UserKnownHostsFile=${known}`, '-o', 'BatchMode=yes', ...files, `user@${host}:${dest}`]);
  const scpFrom = (src, dest) => sh('scp', ['-q', '-P', port, ...keyArgs, '-o', `UserKnownHostsFile=${known}`, '-o', 'BatchMode=yes', `user@${host}:${src}`, dest]);
  const rsyncE = `ssh ${sshBase.map(a => (/\s/.test(a) ? `'${a}'` : a)).join(' ')}`;
  const sshStream = cmd => new Promise((resolve, reject) => {
    const p = spawn('ssh', [...sshBase, `user@${host}`, cmd], { stdio: ['ignore', 'inherit', 'inherit'] });
    p.on('close', code => (code === 0 ? resolve() : reject(new Error(`remote command failed (${code})`))));
  });
  return { id, host, port, box, ssh, scp, scpFrom, rsyncE, sshStream };
}

// ----------------------------------------------------------------- builds --
function resolveBuild(ref) {
  const commit = git(['rev-parse', `${ref}^{commit}`]);
  const commitDate = git(['show', '-s', '--format=%cI', commit]);
  const m = /release\/([\w.-]+)$/.exec(ref);
  const label = m ? m[1] : `main@${commit.slice(0, 9)}`;
  return { ref, commit, commitDate, label };
}

const REMOTE = '~/perf-suite';
const PERF_BIN = `${REMOTE}/tools`;
function prepareBox(c, builds) {
  log('box: perf counters, clone, builds');
  // perf needs user-space counters; the box's default paranoid level is 4.
  const paranoid = c.ssh('sudo -n sysctl -qw kernel.perf_event_paranoid=1 2>/dev/null; cat /proc/sys/kernel/perf_event_paranoid', { allowFail: true }).stdout.trim();
  // /usr/bin/perf is a wrapper that refuses to run when no linux-tools package
  // matches the kernel, but an older perf binary still counts. Link the newest
  // one that really counts into PERF_BIN, which the runner puts first on PATH.
  const perfPath = c.ssh(`mkdir -p ${PERF_BIN}; rm -f ${PERF_BIN}/perf; for p in $(ls -r /usr/lib/linux-tools-*/perf /usr/lib/linux-tools/*/perf 2>/dev/null) $(command -v perf); do ` +
    `"$p" stat -x, -e instructions:u true 2>&1 | grep -qE '^[0-9]+,' && ln -s "$p" ${PERF_BIN}/perf && echo "$p" && break; done; true`, { allowFail: true }).stdout.trim();
  if (!perfPath && !flag('no-perf')) throw new Error(`no perf on the box counts user instructions (paranoid=${paranoid}); fix it or pass --no-perf`);
  // A same-build A/B names one commit twice: build it once.
  const shas = [...new Set(builds.map(b => b.commit))].join(' ');
  const script = [
    'set -e', `mkdir -p ${REMOTE}/builds ${REMOTE}/files ${REMOTE}/bin`, `cd ${REMOTE}`,
    '[ -d repo/.git ] || git clone -q https://github.com/vgrichina/berrry-wine.git repo',
    'cd repo', '[ -d node_modules/pngjs ] || npm install --omit=dev --omit=optional --no-audit --no-fund >/dev/null 2>&1',
    `for c in ${shas}; do`,
    `  d=${REMOTE}/builds/$c`,
    '  if [ ! -f $d/build/wine-assembly.wasm ]; then',
    '    git cat-file -e $c^{commit} 2>/dev/null || git fetch -q origin',
    '    git cat-file -e $c^{commit} 2>/dev/null || git fetch -q origin $c',
    '    [ -d $d ] || git worktree add -q --detach $d $c',
    `    ln -sfn ${REMOTE}/repo/node_modules $d/node_modules`,
    '    ( cd $d && s=$(date +%s.%N) && bash tools/build.sh > build.log 2>&1 && e=$(date +%s.%N) && echo "$s $e" | awk \'{printf "%.1f", $2-$1}\' > build.seconds ) &',
    '  fi',
    'done', 'wait',
    `for c in ${shas}; do d=${REMOTE}/builds/$c; [ -f $d/build/wine-assembly.wasm ] || { echo "BUILD FAILED $c"; tail -20 $d/build.log; exit 1; }; ` +
      'echo "$c $(sha256sum $d/build/wine-assembly.wasm | cut -d" " -f1) $(stat -c %s $d/build/wine-assembly.wasm) $(cat $d/build.seconds 2>/dev/null || echo null)"; done',
  ].join('\n');
  const tmp = path.join(os.tmpdir(), `perf-suite-prepare-${process.pid}.sh`);
  fs.writeFileSync(tmp, `${script}\n`);
  c.ssh(`mkdir -p ${REMOTE}`);
  c.scp([tmp], 'perf-suite/prepare.sh');
  fs.rmSync(tmp, { force: true });
  const out = c.ssh(`bash ${REMOTE}/prepare.sh`).stdout.trim().split('\n');
  for (const line of out) {
    const [commit, sha, bytes, secs] = line.split(' ');
    for (const b of builds.filter(x => x.commit === commit)) Object.assign(b, { wasmSha256: sha, wasmBytes: +bytes, buildSeconds: secs === 'null' ? null : +secs, dir: `${REMOTE}/builds/${commit}` });
  }
  return { paranoid: Number(paranoid) };
}

function syncFiles(c, workloads, filesRoot) {
  const apps = [...new Set(workloads.flatMap(w => [...(w.args || []).map(a => /^--app=(.+)$/.exec(a)?.[1]).filter(Boolean), ...(w.syncApps || [])]))];
  if (!apps.length) return { files: 0 };
  const list = sh(process.execPath, [path.join(__dirname, 'app-files-feed.js'), 'list', `--apps=${apps.join(',')}`, `--root=${filesRoot}`], { cwd: ROOT });
  const files = list.stdout.split('\n').filter(l => l.startsWith('test/binaries/'));
  const tmp = path.join(os.tmpdir(), `perf-suite-files-${process.pid}.txt`);
  fs.writeFileSync(tmp, `${files.join('\n')}\n`);
  log(`files: ${files.length} for ${apps.length} apps (${list.stderr.trim().split('\n').pop()})`);
  c.ssh('mkdir -p perf-suite/files');
  const t0 = Date.now();
  sh('rsync', ['-a', '-L', `--files-from=${tmp}`, '-e', c.rsyncE, '.', `user@${c.host}:perf-suite/files/`], { cwd: filesRoot });
  fs.rmSync(tmp, { force: true });
  return { files: files.length, apps, rsyncSeconds: (Date.now() - t0) / 1000 };
}

// Longest jobs first, builds interleaved, so the lanes finish together.
const COST_HINT = { warcraft3: 213, starcraft_steps: 170, jazz2_steps: 80, starcraft: 60, castle_gm5: 36, jazz2: 34, heroes3: 30, mcm: 28, ut2003: 14, quake2_soft: 17, micro: 12, heroes2: 9, moorhuhn: 8, raster: 8, gdi_blit: 7 };
function planJobs(workloads, builds, reps, gameReps = reps) {
  const jobs = [];
  for (let rep = 0; rep < Math.max(reps, gameReps); rep++) {
    for (const w of workloads) if (rep < (w.group === 'game' ? gameReps : reps)) for (const [i, b] of builds.entries()) jobs.push({ build: b.role, workload: w.id, rep, order: (rep + i) % 2 });
  }
  return jobs.sort((a, b) => (COST_HINT[b.workload] || 3) - (COST_HINT[a.workload] || 3) || a.rep - b.rep || a.order - b.order);
}

// Two more reps per build for every workload with a flagged series.
function confirmJobs(series, rows, builds) {
  const ids = [...new Set(series.filter(s => s.verdict === 'regressed' || s.verdict === 'improved').map(s => s.workload))];
  return ids.flatMap(id => [1, 2].flatMap(n => builds.map(b => ({ build: b.role, workload: id,
    rep: Math.max(...rows.filter(x => x.workload === id).map(x => x.rep)) + n }))));
}

// ---------------------------------------------------------------- publish --
// A run whose jobs mostly failed measured the box setup, not the build: keep it
// out of the append-only history.
function publishBlocker(result) {
  const failed = result.rows.filter(r => r.error).length;
  return failed * 2 > result.rows.length || !result.rows.length ? `${failed} of ${result.rows.length} jobs failed` : null;
}
function publish(result, outDir, { issues }) {
  const blocker = result && publishBlocker(result);
  if (blocker) throw new Error(`not publishing: ${blocker}; the evidence is in ${outDir}`);
  const wt = path.join(ROOT, 'scratch', 'wt', `perf-history-${process.pid}`);
  git(['fetch', '-q', 'origin']);
  const hasRemote = git(['ls-remote', '--heads', 'origin', 'perf-history']).length > 0;
  if (hasRemote) git(['worktree', 'add', '-q', '--detach', wt, 'origin/perf-history']);
  else {
    git(['worktree', 'add', '-q', '--detach', wt, 'origin/main']);
    sh('git', ['checkout', '-q', '--orphan', 'perf-history-new'], { cwd: wt });
    sh('git', ['rm', '-rq', '--cached', '.'], { cwd: wt });
    for (const e of fs.readdirSync(wt)) if (e !== '.git') fs.rmSync(path.join(wt, e), { recursive: true, force: true });
    fs.writeFileSync(path.join(wt, 'README.md'), '# perf-history\n\nAppend-only results of `tools/perf-suite.js` (release perf suite). ' +
      'One file per run in `results/`; `index.html` charts every series over releases. Method: docs/perf-suite.md on main.\n');
  }
  try {
    fs.mkdirSync(path.join(wt, 'results'), { recursive: true });
    fs.mkdirSync(path.join(wt, 'summaries'), { recursive: true });
    if (result) {
      const name = `${result.builds.candidate.label.replace(/[^\w.@-]+/g, '_')}-${result.runId}`;
      fs.writeFileSync(path.join(wt, 'results', `${name}.json`), `${JSON.stringify(result, null, 1)}\n`);
      fs.writeFileSync(path.join(wt, 'summaries', `${name}.md`), report.summaryMarkdown(result));
    }
    const runs = fs.readdirSync(path.join(wt, 'results')).filter(f => f.endsWith('.json'))
      .map(f => ({ f, j: JSON.parse(fs.readFileSync(path.join(wt, 'results', f), 'utf8')) }));
    // Charts use runs from the newest run's CPU model only.
    const newest = result || runs.map(r => r.j).sort((a, b) => String(b.finishedAt).localeCompare(String(a.finishedAt)))[0];
    const boxCpu = newest.box.cpuModel;
    const data = { generatedAt: new Date().toISOString(), box: `${boxCpu}, ${newest.box.vcpu} vCPU, Node ${newest.box.node}`,
      series: report.history(runs.map(r => r.j), { boxCpu }) };
    fs.writeFileSync(path.join(wt, 'history.json'), `${JSON.stringify(data, null, 1)}\n`);
    const index = runs.map(({ f, j }) => ({ finishedAt: j.finishedAt, baseline: j.builds.baseline.label, candidate: j.builds.candidate.label,
      regressed: j.series.filter(s => s.verdict === 'regressed').length, improved: j.series.filter(s => s.verdict === 'improved').length,
      void: j.series.filter(s => s.verdict === 'void').length, file: `results/${f}`, summary: `summaries/${f.replace(/\.json$/, '.md')}` }))
      .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
    fs.writeFileSync(path.join(wt, 'index.html'), report.historyPage(data, index));
    sh('git', ['add', 'README.md', 'results', 'summaries', 'history.json', 'index.html'], { cwd: wt, allowFail: true });
    sh('git', ['add', 'results', 'summaries', 'history.json', 'index.html'], { cwd: wt });
    const subject = result ? `perf: ${result.builds.candidate.label} vs ${result.builds.baseline.label} (${result.runId})` : 'perf: regenerate charts';
    const staged = sh('git', ['diff', '--cached', '--quiet'], { cwd: wt, allowFail: true }).status !== 0;
    if (staged) {
      sh('git', ['commit', '-q', '-m', `${subject}\n\nCo-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`], { cwd: wt });
      let pushed = false;
      for (let i = 0; i < 3 && !pushed; i++) {
        pushed = sh('git', ['push', '-q', 'origin', 'HEAD:refs/heads/perf-history'], { cwd: wt, allowFail: true }).status === 0;
        if (!pushed) {
          sh('git', ['fetch', '-q', 'origin', 'perf-history'], { cwd: wt });
          sh('git', ['rebase', '-q', 'origin/perf-history'], { cwd: wt });
        }
      }
      if (!pushed) throw new Error('could not push to perf-history after 3 attempts; the result is still in the evidence dir');
    }
    // Story data + block: written into THIS checkout for the operator to commit.
    fs.mkdirSync(path.join(ROOT, 'docs', 'stats'), { recursive: true });
    fs.writeFileSync(path.join(ROOT, 'docs', 'stats', 'perf-history.json'), `${JSON.stringify(data, null, 1)}\n`);
    if (!flag('no-story')) updateStory(data);
    if (outDir) fs.copyFileSync(path.join(wt, 'index.html'), path.join(outDir, 'perf-history-index.html'));
    if (issues && result) openIssues(result);
  } finally {
    sh('git', ['worktree', 'remove', '--force', wt], { cwd: ROOT, allowFail: true });
    sh('git', ['branch', '-D', 'perf-history-new'], { cwd: ROOT, allowFail: true });
  }
}

function updateStory(data) {
  const file = path.join(ROOT, 'PROJECT_STORY.md');
  const md = fs.readFileSync(file, 'utf8');
  const block = report.storyBlock(data);
  const re = /<!-- perf-history:start[\s\S]*?<!-- perf-history:end -->/;
  let next;
  if (re.test(md)) next = md.replace(re, block);
  else {
    // First publish: a subsection at the end of "6. The numbers".
    let at = md.indexOf('\n---\n\n## 7. ');
    if (at < 0) at = md.indexOf('\n## 7. ');
    if (at < 0) throw new Error('PROJECT_STORY.md: no "## 7." heading to insert the perf section before');
    next = `${md.slice(0, at)}\n### Performance over time\n\n${block}\n${md.slice(at)}`;
  }
  fs.writeFileSync(file, next);
  // Regenerate story.html only (gen-site-pages renders every site page; the rest are not ours to touch).
  const story = require('./gen-site-pages.js').generatePages().find(p => p.name === 'story.html');
  fs.writeFileSync(path.join(ROOT, 'story.html'), story.content);
  log('PROJECT_STORY.md perf section and story.html regenerated; commit them with docs/stats/perf-history.json');
}

function openIssues(result) {
  for (const s of result.series.filter(x => x.verdict === 'regressed')) {
    const c = s.compare[s.primary];
    const title = `[perf] ${s.id} regressed ${c.deltaPct.toFixed(1)}% (${result.builds.baseline.label} -> ${result.builds.candidate.label})`;
    const dup = sh('gh', ['issue', 'list', '--state', 'open', '--search', `[perf] ${s.id} regressed in:title`, '--json', 'number'], { cwd: ROOT, allowFail: true });
    if (dup.status === 0 && JSON.parse(dup.stdout || '[]').length) { log(`issue exists for ${s.id}`); continue; }
    const body = `${report.summaryMarkdown({ ...result, series: [s] })}\nRun ${result.runId} on ${result.box.id}. Full results: perf-history branch.\n\n` +
      '🤖 Generated with [Claude Code](https://claude.com/claude-code)';
    sh('gh', ['issue', 'create', '--title', title, '--body', body], { cwd: ROOT, allowFail: true });
    log(`issue opened: ${title}`);
  }
}

// ------------------------------------------------------------------- main --
function finish(result, outDir) {
  result.series = report.analyze({ rows: result.rows, workloads: result.workloads, builds: ['baseline', 'candidate'] });
  const md = report.summaryMarkdown(result);
  fs.writeFileSync(path.join(outDir, 'summary.md'), md);
  fs.writeFileSync(path.join(outDir, 'results.json'), `${JSON.stringify(result, null, 1)}\n`);
  console.log(`\n${md}`);
  return md;
}

async function main() {
  if (flag('republish')) { publish(null, null, {}); return; }
  if (opt('report-only')) {
    const dir = path.resolve(opt('report-only'));
    const result = JSON.parse(fs.readFileSync(path.join(dir, 'results.json'), 'utf8'));
    finish(result, dir);
    if (flag('publish')) publish(result, dir, { issues: flag('issues') });
    return;
  }
  const boxId = opt('box');
  if (!boxId || !opt('baseline') || !opt('candidate')) {
    console.log('usage: node tools/perf-suite.js --box=bx_ID --baseline=REF --candidate=REF [--publish] [--issues] [--reps=2] [--lanes=4] [--workloads=..]');
    process.exitCode = 2;
    return;
  }
  const t0 = Date.now();
  const startedAt = new Date().toISOString();
  const runId = startedAt.replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const outDir = path.resolve(opt('out', path.join(ROOT, 'scratch', 'runs', `${runId}-perf-suite`)));
  fs.mkdirSync(outDir, { recursive: true });
  const stateDir = path.join(os.homedir(), '.cache', 'wine-perf-suite');
  fs.mkdirSync(stateDir, { recursive: true });
  const reps = +opt('reps', '2');
  const gameReps = +opt('game-reps', String(reps));
  const lanes = +opt('lanes', '4');
  const filesRoot = path.resolve(opt('files-root', path.dirname(path.resolve(ROOT, git(['rev-parse', '--git-common-dir'])))));
  // A step-pinned twin ("from": base id) runs its base workload's route.
  // Every game workload must name its guest clock (report.validateWorkloads).
  const rawW = JSON.parse(fs.readFileSync(path.join(__dirname, 'perf-release-workloads.json'), 'utf8')).workloads;
  report.validateWorkloads(rawW);
  const allW = report.resolveWorkloads(rawW);
  const pick = opt('workloads');
  const variantName = opt('variant');
  const variant = variantName ? VARIANTS[variantName] : {};
  if (!variant) throw new Error(`unknown --variant=${variantName}; one of ${Object.keys(VARIANTS).join(', ')}`);
  const workloads = pick ? allW.filter(w => pick.split(',').includes(w.id)) : allW.filter(w => !w.extra || variantName);

  git(['fetch', '-q', 'origin']);
  const builds = [{ role: 'baseline', ...resolveBuild(opt('baseline')) }, { role: 'candidate', ...resolveBuild(opt('candidate')) }];
  for (const b of builds) {
    b.args = [...(variant[b.role] || []), ...splitArgs(opt(`${b.role}-args`))];
    b.microSet = [variant[`${b.role}Set`], opt(`${b.role}-set`)].filter(Boolean).join(',');
    if (b.args.length || b.microSet) b.label += ` [${b.args.join(' ') || b.microSet}]`;
  }
  const armed = Boolean(variantName) || builds.some(b => b.args.length || b.microSet);
  if (armed && flag('publish')) throw new Error('--publish takes a release comparison, not a same-build A/B (role args or --variant)');
  if (variantName) log(`variant ${variantName}: ${variant.what}`);
  log(`baseline ${builds[0].label} ${builds[0].commit.slice(0, 9)}, candidate ${builds[1].label} ${builds[1].commit.slice(0, 9)}`);
  const c = await connect(boxId, stateDir);
  const phases = {};
  let p0 = Date.now();
  const sync = syncFiles(c, workloads, filesRoot);
  phases.syncSeconds = (Date.now() - p0) / 1000;
  p0 = Date.now();
  const prep = prepareBox(c, builds);
  phases.buildSeconds = (Date.now() - p0) / 1000;
  const binDir = `${REMOTE}/bin/${runId}`;
  c.ssh(`mkdir -p ${binDir} && for d in ${builds.map(b => b.dir).join(' ')}; do cp -as --update=none ${REMOTE}/files/test/binaries/. $d/test/binaries/ 2>/dev/null || true; [ -e $d/binaries ] || ln -s test/binaries $d/binaries; done`);
  c.scp(REMOTE_BIN_FILES.map(f => path.join(__dirname, f)), binDir.replace('~/', ''));
  const home = c.ssh('echo $HOME').stdout.trim();
  const abs = p => p.replace(/^~/, home);
  const plan = {
    builds: Object.fromEntries(builds.map(b => [b.role, { dir: abs(b.dir), wasm: abs(`${b.dir}/build/wine-assembly.wasm`),
      args: b.args, microSet: b.microSet }])),
    workloads, jobs: planJobs(workloads, builds, reps, gameReps), perf: !flag('no-perf') && prep.paranoid <= 1, binDir: abs(binDir),
  };
  if (!plan.perf) log(`WARNING: perf counters unavailable (paranoid=${prep.paranoid}); CPU and emulator counters only`);
  const planFile = path.join(outDir, 'plan.json');
  fs.writeFileSync(planFile, `${JSON.stringify(plan, null, 1)}\n`);
  c.scp([planFile], binDir.replace('~/', ''));
  const boxInfo = c.ssh(`lscpu | sed -n "s/^Model name: *//p" | head -1; nproc; node -p "process.version+' '+process.versions.v8"; uname -r; cat /proc/loadavg; PATH=${PERF_BIN}:$PATH perf --version 2>/dev/null || echo none`).stdout.trim().split('\n');
  log(`running ${plan.jobs.length} jobs on ${lanes} lanes (box ${boxInfo[0]}, load ${boxInfo[4]})`);
  p0 = Date.now();
  await c.sshStream(`cd ${binDir} && PATH=${PERF_BIN}:$PATH node perf-release-runner.js --plan=plan.json --out=rows.jsonl --lanes=${lanes} 2>&1 | tee runner.log`);
  phases.runSeconds = (Date.now() - p0) / 1000;
  c.scpFrom(`${binDir.replace('~/', '')}/rows.jsonl`, path.join(outDir, 'rows.jsonl'));
  c.scpFrom(`${binDir.replace('~/', '')}/runner.log`, path.join(outDir, 'runner.log'));
  if (flag('confirm')) {
    const readRows = f => fs.readFileSync(path.join(outDir, f), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
    const first = readRows('rows.jsonl');
    const again = confirmJobs(report.analyze({ rows: first, workloads, builds: ['baseline', 'candidate'] }), first, builds);
    if (again.length) {
      log(`confirming ${[...new Set(again.map(j => j.workload))].join(', ')}`);
      fs.writeFileSync(path.join(outDir, 'plan-confirm.json'), `${JSON.stringify({ ...plan, jobs: again }, null, 1)}\n`);
      c.scp([path.join(outDir, 'plan-confirm.json')], binDir.replace('~/', ''));
      await c.sshStream(`cd ${binDir} && PATH=${PERF_BIN}:$PATH node perf-release-runner.js --plan=plan-confirm.json --out=rows-confirm.jsonl --lanes=${lanes} 2>&1 | tee -a runner.log`);
      c.scpFrom(`${binDir.replace('~/', '')}/rows-confirm.jsonl`, path.join(outDir, 'rows-confirm.jsonl'));
      fs.appendFileSync(path.join(outDir, 'rows.jsonl'), fs.readFileSync(path.join(outDir, 'rows-confirm.jsonl'), 'utf8'));
      phases.runSeconds = (Date.now() - p0) / 1000;
    }
  }
  const loadAfter = c.ssh('cat /proc/loadavg').stdout.trim();
  const rows = fs.readFileSync(path.join(outDir, 'rows.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
  const [nodeVer, v8] = boxInfo[2].split(' ');
  const result = {
    schema: 1, runId, startedAt, finishedAt: new Date().toISOString(), wallSeconds: (Date.now() - t0) / 1000, phases, reps, gameReps, lanes,
    tool: { commit: git(['rev-parse', 'HEAD']), dirty: git(['status', '--porcelain', '--', 'tools/perf-release-suite.js', 'tools/perf-release-runner.js', 'tools/perf-micro.js', 'tools/perf-release-workloads.json']).length > 0 },
    box: { id: boxId, cpuModel: boxInfo[0], vcpu: +boxInfo[1], node: nodeVer, v8, kernel: boxInfo[3], loadBefore: boxInfo[4], loadAfter,
      perf: boxInfo[5], perfParanoid: prep.paranoid },
    files: sync,
    builds: Object.fromEntries(builds.map(b => [b.role, { ref: b.ref, label: b.label, commit: b.commit, commitDate: b.commitDate,
      wasmSha256: b.wasmSha256, wasmBytes: b.wasmBytes, buildSeconds: b.buildSeconds, args: b.args, microSet: b.microSet }])),
    variant: variantName || null, workloads, rows,
  };
  finish(result, outDir);
  // Evidence record for the ops dashboard: written last.
  const ev = {
    candidateId: 'perf-suite', agentId: process.env.PERF_SUITE_AGENT || 'perf-suite', startedAt, finishedAt: result.finishedAt,
    // A failed job voids its series (see summary.md); the run fails only if nothing was measured.
    outcome: rows.length && rows.some(r => !r.error) ? 'passed' : 'failed', route: 'perf-suite',
    command: `node tools/perf-suite.js ${argv.join(' ')}`,
    build: { commit: builds[1].commit, wasmSha256: builds[1].wasmSha256, baselineCommit: builds[0].commit, baselineWasmSha256: builds[0].wasmSha256 },
    environment: { host: `ascii.dev ${boxId}`, cpu: result.box.cpuModel, node: result.box.node, mode: 'cli headless' },
    summary: `${builds[1].label} vs ${builds[0].label}: ${result.series.filter(s => s.verdict === 'regressed').length} regressed, ` +
      `${result.series.filter(s => s.verdict === 'improved').length} improved, ${result.series.filter(s => s.verdict === 'void').length} void; ` +
      `suite wall ${(result.wallSeconds / 60).toFixed(1)} min`,
    verification: 'unreviewed', artifacts: ['summary.md', 'results.json', 'rows.jsonl', 'runner.log', 'plan.json'],
  };
  if (flag('publish')) { publish(result, outDir, { issues: flag('issues') }); ev.artifacts.push('perf-history-index.html'); }
  fs.writeFileSync(path.join(outDir, 'result.json.tmp'), `${JSON.stringify(ev, null, 1)}\n`);
  fs.renameSync(path.join(outDir, 'result.json.tmp'), path.join(outDir, 'result.json'));
  log(`done in ${(result.wallSeconds / 60).toFixed(1)} min; evidence ${outDir}`);
}

module.exports = { planJobs, confirmJobs, publishBlocker, resolveBuild, main, VARIANTS };
if (require.main === module) main().catch(e => { console.error(`perf-suite: ${e.stack || e.message}`); process.exitCode = 1; });
