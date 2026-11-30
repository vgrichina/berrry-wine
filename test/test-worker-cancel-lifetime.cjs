#!/usr/bin/env node
'use strict';
// Offline launcher tests: the executable below is a Node fixture, never Codex.
const fs = require('node:fs'), cp = require('node:child_process');
const path = require('node:path');
const assert = require('node:assert/strict');
const proc = require('../tools/native-proc.cjs');
const launcher = path.resolve(__dirname, '../scratch/usage-watch/start-worker.cjs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const live = id => {
  try {
    const stat = fs.readFileSync(`/proc/${id.pid}/stat`, 'utf8');
    return proc.token(id.pid) === id.token && !['Z', 'X'].includes(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[0]);
  } catch { return false; }
};
function pin(child, dir) {
  const id = {pid: child.pid, token: proc.token(child.pid)};
  fs.appendFileSync(path.join(dir, 'identities.jsonl'), JSON.stringify(id) + '\n');
  return id;
}
function join(child) {
  child.stdout?.resume(); child.stderr?.resume();
  return new Promise(resolve => child.once('close', (code, signal) => resolve({code, signal,
    stdoutEOF: child.stdout?.readableEnded ?? true, stderrEOF: child.stderr?.readableEnded ?? true})));
}
async function waitFor(predicate, ms = 4000) {
  const end = Date.now() + ms;
  while (!predicate()) { if (Date.now() >= end) throw Error('fixture readiness deadline'); await sleep(10); }
}
async function body(dir) {
  const fake = path.join(dir, 'fake.cjs'), task = path.join(dir, 'task.txt');
  fs.writeFileSync(task, 'Offline lifecycle fixture only.');
  fs.writeFileSync(fake, '#!/usr/bin/env node\nrequire(' + JSON.stringify(__filename) + ').fake();\n', {mode: 0o700});
  const sentinel = cp.spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)'], {stdio: ['ignore', 'pipe', 'pipe']});
  const sentinelId = pin(sentinel, dir), sentinelWait = join(sentinel);
  const rows = [];
  try {
    for (const compression of ['none', 'gzip']) for (const mode of ['normal', 'cooperative', 'stubborn']) {
      if (process.env.WORKER_LIFECYCLE_MODE && mode !== process.env.WORKER_LIFECYCLE_MODE) continue;
      if (process.env.WORKER_LIFECYCLE_COMPRESSION && compression !== process.env.WORKER_LIFECYCLE_COMPRESSION) continue;
      const signals = mode === 'normal' ? [null] : ['SIGTERM', 'SIGINT'];
      for (const signal of signals) {
        const name = `${compression}-${mode}-${signal || 'exit'}`, out = path.join(dir, name);
        const ready = out + '.ready';
        const child = cp.spawn(process.execPath, [__filename, '--launcher', task, out, fake, compression], {
          env: {...process.env, FIXTURE_MODE: mode, FIXTURE_READY: ready, FIXTURE_DIR: dir},
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        const id = pin(child, dir), waited = join(child);
        let wait;
        try {
          await waitFor(() => fs.existsSync(ready));
          const owned = JSON.parse(fs.readFileSync(ready));
          if (signal) assert(live(owned));
          if (signal) child.kill(signal);
          const began = Date.now();
          wait = await Promise.race([waited, sleep(3500).then(() => null)]);
          const row = {name, wait, elapsedMs: Date.now() - began, childNonlive: !live(owned), sentinelLive: live(sentinelId)};
          if (wait) row.result = JSON.parse(fs.readFileSync(path.join(out, 'result.json')));
          rows.push(row);
          fs.writeFileSync(path.join(dir, 'checks.json'), JSON.stringify(rows, null, 2));
          assert(wait, name + ': cancellation must close before independent cleanup');
          assert(wait.stdoutEOF && wait.stderrEOF, name + ': actual wait/EOF');
          assert(!live(owned), name + ': child cleanup');
          assert(live(sentinelId), 'independent child was signalled');
          assert.equal(row.result.exitCode, mode === 'normal' ? 0 : 1, name + ': cancellation is failure');
          if (mode === 'stubborn') assert.match(row.result.launcherError, /cancelled/);
        } finally {
          // This direct ChildProcess identity is owned; native supervision also
          // sweeps any descendants after a failing assertion.
          if (live(id)) child.kill('SIGKILL');
          await waited;
        }
      }
    }
    // Exercise native custody separately: normal parent exit with an escaped
    // descendant, deadline cancellation, and the preserved reused-PGID guard.
    if (!process.env.WORKER_LIFECYCLE_MODE) {
      const native = cp.spawn(process.execPath, [path.join(__dirname, 'test-native-supervise.js')],
        {stdio: ['ignore', 'pipe', 'pipe']});
      pin(native, dir);
      let output = '';
      native.stdout.on('data', chunk => { output += chunk; });
      native.stderr.on('data', chunk => { output += chunk; });
      const wait = await join(native);
      fs.writeFileSync(path.join(dir, 'native-controls.log'), output);
      assert.equal(wait.code, 0, output);
      assert(wait.stdoutEOF && wait.stderrEOF);
      fs.writeFileSync(path.join(dir, 'native-controls-wait.json'), JSON.stringify(wait));

      // If the launcher itself dies, native supervision independently sweeps
      // its already observed child instead of relying on launcher JS handlers.
      const abandonedOut = path.join(dir, 'launcher-death');
      const abandonedReady = abandonedOut + '.ready';
      const at = Date.now() / 1000;
      const custody = cp.spawn(process.execPath, [path.join(__dirname, '../tools/native-supervise.cjs'),
        path.join(dir, 'launcher-death-custody'), String(at + 5), String(at + 7), '--grace=0.2', '--',
        process.execPath, __filename, '--launcher', task, abandonedOut, fake, 'none'],
      {env: {...process.env, FIXTURE_MODE: 'stubborn', FIXTURE_READY: abandonedReady, FIXTURE_DIR: dir},
        stdio: ['ignore', 'pipe', 'pipe']});
      pin(custody, dir);
      const custodyWait = join(custody);
      try {
        await waitFor(() => fs.existsSync(abandonedReady));
        await sleep(250);
        const abandonedLauncher = JSON.parse(fs.readFileSync(abandonedOut + '.launcher.json'));
        assert(live(abandonedLauncher));
        process.kill(abandonedLauncher.pid, 'SIGKILL');
        const wait = await custodyWait;
        const receipt = JSON.parse(fs.readFileSync(path.join(dir, 'launcher-death-custody/receipt.json')));
        const owned = JSON.parse(fs.readFileSync(abandonedReady));
        fs.writeFileSync(path.join(dir, 'launcher-death-wait.json'), JSON.stringify({wait, childNonlive: !live(owned)}, null, 2));
        assert(wait.stdoutEOF && wait.stderrEOF);
        assert.equal(receipt.signal, 'SIGKILL');
        assert.equal(receipt.leaked, false);
        assert.equal(receipt.terminated, 'sweep after exit');
        assert(!live(owned));
        assert(live(sentinelId));
      } finally {
        if (custody.exitCode === null && custody.signalCode === null) custody.kill('SIGTERM');
        await custodyWait;
      }

      // Kill only our supervisor to test kernel parent-death custody. On a
      // pgid-only host, record the weaker guarantee and clean the pinned child
      // independently; never pretend JS can handle SIGKILL.
      const ready = path.join(dir, 'parent-death.ready');
      const level = require('../tools/native-supervise.cjs').availableLevel();
      const now = Date.now() / 1000;
      const owner = cp.spawn(process.execPath, [path.join(__dirname, '../tools/native-supervise.cjs'),
        path.join(dir, 'parent-death'), String(now + 5), String(now + 7), '--grace=0.2', '--', process.execPath, fake, 'exec'],
      {env: {...process.env, FIXTURE_MODE: 'stubborn', FIXTURE_READY: ready, FIXTURE_DIR: dir},
        stdio: ['ignore', 'pipe', 'pipe']});
      pin(owner, dir);
      const waited = join(owner);
      let owned;
      try {
        await waitFor(() => fs.existsSync(ready));
        owned = JSON.parse(fs.readFileSync(ready));
        owner.kill('SIGKILL');
        await sleep(300);
        const childDiedWithParent = !live(owned);
        if (live(owned)) process.kill(owned.pid, 'SIGKILL');
        const wait = await waited;
        fs.writeFileSync(path.join(dir, 'parent-death.json'), JSON.stringify({level, childDiedWithParent, wait}, null, 2));
        assert(wait.stdoutEOF && wait.stderrEOF);
        if (level.includes('pdeathsig') || level.includes('pidns')) assert(childDiedWithParent);
        assert(live(sentinelId));
      } finally {
        if (owned && live(owned)) process.kill(owned.pid, 'SIGKILL');
        if (owner.exitCode === null && owner.signalCode === null) owner.kill('SIGKILL');
        await waited;
      }
    }
  } finally {
    sentinel.kill('SIGTERM');
    const wait = await sentinelWait;
    fs.writeFileSync(path.join(dir, 'sentinel-wait.json'), JSON.stringify(wait));
    assert(wait.stdoutEOF && wait.stderrEOF);
  }
  console.log('PASS real-child launcher completion/cancellation: ' + rows.length);
}
function fake() {
  if (process.argv[2] === 'queue') return;
  const mode = process.env.FIXTURE_MODE;
  const id = {pid: process.pid, token: proc.token(process.pid)};
  fs.appendFileSync(path.join(process.env.FIXTURE_DIR, 'identities.jsonl'), JSON.stringify(id) + '\n');
  process.stdout.write(JSON.stringify({type: 'thread.started', thread_id: 'offline-fixture'}) + '\n');
  if (mode === 'stubborn') {
    process.on('SIGTERM', () => {}); process.on('SIGINT', () => {});
  } else if (mode === 'cooperative') {
    process.on('SIGTERM', () => process.exit(0)); process.on('SIGINT', () => process.exit(0));
  }
  process.stdin.resume();
  process.stdin.on('end', () => {
    fs.writeFileSync(process.env.FIXTURE_READY, JSON.stringify(id));
    if (mode !== 'normal') setInterval(() => {}, 1000);
  });
}
async function main() {
  const [role, ...args] = process.argv.slice(2);
  if (role === '--launcher') {
    const [task, out, executable, eventCompression] = args;
    const id = pin({pid: process.pid}, process.env.FIXTURE_DIR);
    fs.writeFileSync(out + '.launcher.json', JSON.stringify(id));
    process.exitCode = await require(launcher).launchWorker(task, out, {codexBin: executable, eventCompression,
      refCommand: [process.execPath, '-e', 'process.stdout.write("offline-ref")'],
      dedupFile: path.join(path.dirname(out), 'absent-ledger.json'), rootThread: 'offline-fixture'});
    return;
  }
  if (role === '--body') return body(args[0]);
  if (role === '--watchdog') {
    const [dir] = args;
    const timer = setTimeout(() => {
      const killed = [];
      for (const line of fs.readFileSync(path.join(dir, 'identities.jsonl'), 'utf8').trim().split('\n').filter(Boolean)) {
        const id = JSON.parse(line);
        if (live(id)) { process.kill(id.pid, 'SIGKILL'); killed.push(id); }
      }
      fs.writeFileSync(path.join(dir, 'watchdog-fired.json'), JSON.stringify(killed));
    }, 45000);
    process.on('SIGTERM', () => { clearTimeout(timer); process.exit(0); });
    return;
  }
  const temp = fs.mkdtempSync('/tmp/wcl-');
  const dir = process.env.WORKER_LIFECYCLE_OUT || temp;
  fs.mkdirSync(dir, {recursive: true});
  fs.writeFileSync(path.join(dir, 'identities.jsonl'), '');
  const watchdog = cp.spawn(process.execPath, [__filename, '--watchdog', dir], {stdio: ['ignore', 'pipe', 'pipe']});
  const watchdogWait = join(watchdog);
  try {
    const now = Date.now() / 1000;
    const receipt = await require('../tools/native-supervise.cjs').supervise(path.join(dir, 'containment'),
      [process.execPath, __filename, '--body', dir], {deadline: now + 32, cleanup_deadline: now + 40, grace: 0.2,
        env: {...process.env, TMPDIR: temp}});
    fs.writeFileSync(path.join(dir, 'test-receipt.json'), JSON.stringify(receipt, null, 2));
    assert.equal(receipt.leaked, false);
    assert.equal(receipt.exit, 0, 'real-child regression failed; see checks.json');
  } finally {
    watchdog.kill('SIGTERM');
    fs.writeFileSync(path.join(dir, 'watchdog-wait.json'), JSON.stringify(await watchdogWait));
    const ids = fs.readFileSync(path.join(dir, 'identities.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
    const survivors = ids.filter(live);
    fs.writeFileSync(path.join(dir, 'cleanup.json'), JSON.stringify({identities: ids, survivors}, null, 2));
    assert.deepEqual(survivors, []);
    if (!process.env.WORKER_LIFECYCLE_OUT) fs.rmSync(dir, {recursive: true, force: true});
    fs.rmSync(temp, {recursive: true, force: true});
  }
}
module.exports = {fake};
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
