#!/usr/bin/env node
// tl;dr: run a CPU-heavy, GPU-free command on Boat against THIS worktree's exact state,
// then copy its outputs back.
//
//   mac worktree ──(bundle of commits past origin/main + uncommitted diff + new files)──► Boat ~/wt-mac/<name>
//                                                    [optional locked build]           │
//   mac <out>/  ◄──────────────(tar of the remote run folder)────────────── run <cmd> (nice, timeout)
//
// Usage (from a worktree):
//   node tools/boat-run.js --name=<id> --out=<local dir> [--box=gamebox] [--build] [--timeout=600] -- <shell command>
// In <cmd>, $OUT is the remote run folder; write outputs there (it is copied back to --out).
// Never use for anything needing a GPU or a browser (Boat has neither); tests/snapshots/
// profiles with --null-gpu / --d3d9-gps=null / --gl-gps=null are the fit.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const argv = process.argv.slice(2);
const dd = argv.indexOf('--');
if (dd < 0) { console.error('usage: boat-run.js --name=ID --out=DIR [--build] [--timeout=S] -- CMD'); process.exit(2); }
const opts = Object.fromEntries(argv.slice(0, dd).map((a) => { const m = /^--([^=]+)(?:=(.*))?$/.exec(a); return [m[1], m[2] ?? true]; }));
const cmd = argv.slice(dd + 1).join(' ');
const name = opts.name;
if (typeof name !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name) ||
    name === 'runs' || typeof opts.out !== 'string' || !opts.out || !cmd) {
  console.error('need a valid worktree name, --out and a command'); process.exit(2);
}
const timeoutS = +(opts.timeout || 600);
const out = path.resolve(opts.out);
const wt = spawnSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).stdout.trim();
const main = path.resolve(wt, spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: wt, encoding: 'utf8' }).stdout.trim(), '..');
// --box=gamebox: the temporary 8-vCPU game-run box (scratch/gamebox-ssh.js); default: the ops box Boat.
const ssh = path.join(main, opts.box === "gamebox" ? "scratch/gamebox-ssh.js" : "scratch/ops-ssh.js");
const git = (...a) => { const r = spawnSync('git', a, { cwd: wt, maxBuffer: 1 << 30 }); if (r.status) throw new Error(`git ${a.join(' ')}: ${r.stderr}`); return r.stdout; };
const remote = (script, input) => {
  const r = spawnSync('node', [ssh, script], { input, stdio: [input ? 'pipe' : 'ignore', 'pipe', 'inherit'], maxBuffer: 1 << 30 });
  return r;
};

process.env.COPYFILE_DISABLE = '1'; // macOS tar: no AppleDouble/xattr records (GNU tar on Boat warns on them)
const stage = fs.mkdtempSync(path.join(os.tmpdir(), `boat-run-${name}-`));
const head = git('rev-parse', 'HEAD').toString().trim();
spawnSync('git', ['fetch', '-q', 'origin'], { cwd: wt });
const ahead = +git('rev-list', '--count', 'HEAD', '^origin/main').toString().trim();
if (ahead) git('bundle', 'create', path.join(stage, 'commits.bundle'), 'HEAD', '^origin/main');
fs.writeFileSync(path.join(stage, 'tracked.patch'), git('diff', 'HEAD', '--binary'));
const untracked = git('ls-files', '--others', '--exclude-standard', '-z').toString().split('\0')
  .filter((f) => f && /^(src|lib|test|tools|docs)\//.test(f));
fs.writeFileSync(path.join(stage, 'untracked.list'), untracked.join('\n'));
if (untracked.length) spawnSync('tar', ['--no-xattrs', '--no-mac-metadata', '-cf', path.join(stage, 'untracked.tar'), '-C', wt, ...untracked]);
fs.writeFileSync(path.join(stage, 'cmd.sh'), cmd + '\n');
const pack = spawnSync('tar', ['--no-xattrs', '--no-mac-metadata', '-cf', '-', '-C', stage, '.'], { maxBuffer: 1 << 30 }).stdout;
fs.rmSync(stage, { recursive: true });

const R = `$HOME/wt-mac/${name}`;
const RUN = `$HOME/wt-mac/runs/${name}-${Date.now()}`;
const setup = `set -e
M=$HOME/wine-assembly; W=${R}; S=$(mktemp -d); OUT=${RUN}; mkdir -p "$OUT"
tar -xf - -C "$S"
git -C "$M" fetch -q origin || git -C "$M" fetch -q https://github.com/vgrichina/berrry-wine.git "+refs/heads/main:refs/remotes/origin/main"
[ -d "$W" ] || git -C "$M" worktree add -q --detach "$W" origin/main
cd "$W"
# Only refresh a dedicated detached checkout of this repository.
test ! -L "$W" && test "$(git rev-parse --show-toplevel)" = "$(pwd -P)" || exit 2
test "$(git rev-parse --path-format=absolute --git-common-dir)" = "$(git -C "$M" rev-parse --path-format=absolute --git-common-dir)"
if git symbolic-ref -q HEAD >/dev/null; then exit 2; fi
git reset -q --hard; git clean -qfd -- src lib test tools docs ':!test/binaries'
[ -f "$S/commits.bundle" ] && git fetch -q "$S/commits.bundle" HEAD
git checkout -q --detach ${head}
[ -s "$S/tracked.patch" ] && git apply --whitespace=nowarn "$S/tracked.patch"
[ -f "$S/untracked.tar" ] && tar -xf "$S/untracked.tar"
[ -e node_modules ] || ln -s "$M/node_modules" node_modules
# test/binaries partly tracked, so the dir exists: mirror every untracked game file as a symlink (once; --update=none keeps existing)
[ -f .boat-run-binaries ] || { cp -as --update=none "$M/test/binaries/." test/binaries/ && touch .boat-run-binaries; }
cp "$S/cmd.sh" "$OUT/cmd.sh"; rm -rf "$S"
cat > "$OUT/job.sh" <<'JOB'
cd "$1"; export OUT="$2"
${opts.build ? 'flock /tmp/wine-build.lock nice -n 5 bash tools/build.sh > "$OUT/build.log" 2>&1 || echo "BUILD FAILED (see build.log)" >> "$OUT/cmd.log"' : ''}
timeout ${timeoutS} nice -n 5 bash "$OUT/cmd.sh" >> "$OUT/cmd.log" 2>&1; echo "exit=$?" > "$OUT/exit.tmp"; mv "$OUT/exit.tmp" "$OUT/exit"
JOB
# Owner rule: run remote jobs in a detached tmux session, never hold ssh open for them
# (a long silent ssh session was dropped by NAT on 2026-12-22). Attach: tmux attach -t boatrun-NAME-TS.
tmux new-session -d -s "boatrun-$(basename "$OUT")" "bash \"$OUT/job.sh\" \"$W\" \"$OUT\" > \"$OUT/runner.log\" 2>&1"
echo "RUN=$OUT"`;
const started = remote(setup, pack);
const runDir = (/RUN=(\S+)/.exec(String(started.stdout)) || [])[1];
if (!runDir) { console.error(`boat-run ${name}: remote setup failed (ssh=${started.status}): ${String(started.stdout).slice(-400)}`); process.exit(1); }
console.log(`boat-run ${name}: started ${runDir}`);
// Poll with short connections; build + command + slack bound the wait.
const deadline = Date.now() + (timeoutS + (opts.build ? 900 : 0) + 120) * 1000;
let done = false;
while (!done && Date.now() < deadline) {
  spawnSync('sleep', ['15']);
  const p = spawnSync('timeout', ['40', 'node', ssh, `test -f '${runDir}/exit' && echo DONE`], { encoding: 'utf8' });
  done = /DONE/.test(p.stdout || '');
}
const r = spawnSync('timeout', ['300', 'node', ssh, `cd '${runDir}' && tar -cf - .`], { maxBuffer: 1 << 30 });
fs.mkdirSync(out, { recursive: true });
const tarPath = path.join(out, '.boat-run.tar');
fs.writeFileSync(tarPath, r.stdout || Buffer.alloc(0));
spawnSync('tar', ['-xf', tarPath, '-C', out]);
fs.rmSync(tarPath);
const exit = fs.existsSync(path.join(out, 'exit')) ? fs.readFileSync(path.join(out, 'exit'), 'utf8').trim() : `ssh=${r.status}`;
console.log(`boat-run ${name} head=${head.slice(0, 9)} ahead=${ahead} untracked=${untracked.length}: ${exit}; outputs in ${out}`);
process.exit(/exit=0/.test(exit) ? 0 : 1);
