'use strict';
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const a = require('node:assert/strict');
const ROOT = path.resolve(__dirname, '..');
const GATE = 'IFS= read -r approval <&3 || exit 78; [[ "$approval" == APPROVED ]] || exit 78; exec 3<&-; exec "$@"';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

function identity(pid) {
  try {
    const raw = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
    const fields = raw.slice(raw.lastIndexOf(')') + 2).split(' ');
    return {pid: Number(pid), start: fields[19], parent: Number(fields[1]), state: fields[0],
      uid: Number(fs.readFileSync(`/proc/${pid}/status`, 'utf8').match(/^Uid:\s+(\d+)/m)[1]),
      args: fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').split('\0').filter(Boolean)};
  } catch (e) { if (['ENOENT', 'ESRCH'].includes(e.code)) return null; throw e; }
}
function worker(x) { return !!x && !['Z', 'X'].includes(x.state) && x.args[0]?.endsWith('/codex') && x.args[x.args.indexOf('--profile') + 1] === 'wine-worker'; }
function available() {
  const ram = Number(fs.readFileSync('/proc/meminfo', 'utf8').match(/^MemAvailable:\s+(\d+)/m)[1]) * 1024;
  const disk = fs.statfsSync('/home');
  return {ram, disk: Number(disk.bavail) * Number(disk.bsize)};
}
function limit(ram) { a(Number.isSafeInteger(ram) && ram >= 0, 'invalid RAM observation'); return ram < 2500000000 ? 0 : ram < 3000000000 ? 2 : 4; }
function atomicJSON(file, value) {
  const tmp = file + '.' + process.pid + '.' + crypto.randomUUID();
  let fd;
  try {
    fd = fs.openSync(tmp, 'wx', 0o600);
    fs.writeFileSync(fd, JSON.stringify(value, null, 2) + '\n'); fs.fsyncSync(fd); fs.closeSync(fd); fd = undefined;
    fs.renameSync(tmp, file);
    const dir = fs.openSync(path.dirname(file), 'r'); try { fs.fsyncSync(dir); } finally { fs.closeSync(dir); }
  } finally { if (fd !== undefined) fs.closeSync(fd); fs.rmSync(tmp, {force: true}); }
}
async function transaction(file, fn, {timeout = 10000} = {}) {
  const lock = file + '.lock', deadline = Date.now() + timeout;
  let fd;
  while (fd === undefined) {
    try { fd = fs.openSync(lock, 'wx', 0o600); }
    catch (e) { if (e.code !== 'EEXIST') throw e; a(Date.now() < deadline, 'worker registry lock timeout'); await delay(10); }
  }
  try {
    fs.writeFileSync(fd, JSON.stringify(identity(process.pid))); fs.fsyncSync(fd);
    const st = fs.lstatSync(file);
    a(st.isFile() && st.nlink === 1 && st.uid === process.getuid(), 'owned regular registry required');
    const rows = JSON.parse(fs.readFileSync(file, 'utf8'));
    a(Array.isArray(rows), 'worker registry must be an array');
    const next = await fn(rows);
    atomicJSON(file, next);
    return next;
  } finally {
    const owned = fs.fstatSync(fd), current = fs.lstatSync(lock);
    fs.closeSync(fd);
    a(current.dev === owned.dev && current.ino === owned.ino, 'registry lock identity changed');
    fs.unlinkSync(lock);
  }
}
function inside(root, file, prefix) {
  a.equal(path.resolve(file), file, 'normalized path required');
  a(file.startsWith(path.join(root, prefix) + path.sep), 'worker path outside approved namespace');
}
function claimGrant(file, {root = ROOT, taskFile, outputDirectory}) {
  inside(root, file, 'scratch'); inside(root, taskFile, 'scratch/usage-watch'); inside(root, outputDirectory, 'scratch/usage-watch');
  const st = fs.lstatSync(file);
  a(st.isFile() && st.nlink === 1 && st.uid === process.getuid() && !(st.mode & 0o077), 'grant must be private owned regular file');
  const grant = JSON.parse(fs.readFileSync(file, 'utf8'));
  a.equal(grant.version, 1); a.equal(grant.taskFile, taskFile); a.equal(grant.outputDirectory, outputDirectory);
  a(Number.isInteger(grant.priority) && grant.priority > 0 && grant.priority <= 100);
  a(typeof grant.label === 'string' && grant.label.length > 0);
  a(Date.parse(grant.expiresAt) > Date.now(), 'worker grant expired');
  inside(root, grant.rowsFile, 'scratch');
  const claim = file + '.claimed';
  const fd = fs.openSync(claim, 'wx', 0o600);
  try { fs.writeFileSync(fd, JSON.stringify({at: new Date().toISOString(), launcher: identity(process.pid)})); fs.fsyncSync(fd); }
  finally { fs.closeSync(fd); }
  return {...grant, root, file};
}
function activeRow(row) {
  const child = identity(row.child), launcher = identity(row.launcher);
  return child && launcher && child.start === row.childStart && launcher.start === row.launcherStart &&
    child.uid === process.getuid() && launcher.uid === process.getuid() && child.parent === launcher.pid &&
    child.args.includes('wine-worker') && child.args.includes(row.out + '/final.txt') && launcher.args.includes(row.task);
}

// The shell has no worker executable identity while waiting on fd 3. It never
// reads the prompt on stdin. The registry rename and durable registration are
// complete before fd 3 is released, and exec preserves the recorded PID/start.
function spawnRegistered(binary, args, options, {grant, onRegistered, write = atomicJSON, resources = available} = {}) {
  a(grant, 'a claimed coordinator grant is required');
  const stdio = options.stdio || ['pipe', 'pipe', 'pipe'];
  a.equal(stdio.length, 3);
  const child = cp.spawn('/bin/bash', ['-c', GATE, '--', binary, ...args], {...options, stdio: [...stdio, 'pipe']});
  let settle;
  child.registration = new Promise(resolve => { settle = resolve; });
  child.stdio[3].on('error', () => {});
  child.once('error', error => { child.registrationError = error.message; settle(null); });
  child.once('spawn', async () => {
    try {
      const observed = identity(child.pid), launcher = identity(process.pid);
      a(observed && launcher); a.equal(observed.parent, launcher.pid); a.equal(observed.uid, process.getuid());
      a(launcher.args.some(x => x.endsWith('/start-worker.cjs')) && launcher.args.includes(grant.taskFile), 'registration requires the approved launcher');
      a.equal(observed.args[0], '/bin/bash', 'child must still be held before exec');
      a(observed.args.includes(binary) && observed.args.includes(grant.outputDirectory + '/final.txt'));
      const row = {label: grant.label, launcher: launcher.pid, launcherStart: launcher.start,
        task: grant.taskFile, out: grant.outputDirectory, priority: grant.priority,
        child: child.pid, childStart: observed.start,
        registration: {version: 1, phase: 'pre-exec', grant: grant.file, at: new Date().toISOString()}};
      await transaction(grant.rowsFile, async rows => {
        a(!rows.some(x => x.child === child.pid || x.out === row.out), 'duplicate worker registration');
        const {ram, disk} = resources();
        a(Number.isSafeInteger(ram) && ram >= 2500000000, 'worker RAM floor');
        a(Number.isSafeInteger(disk) && disk >= 6000000000, 'worker disk floor');
        a(rows.filter(activeRow).length + 1 <= limit(ram), 'owner memory/fleet limit');
        return [...rows, row];
      });
      write(path.join(grant.outputDirectory, 'worker-registration.json'), {...row, approvedBeforeExec: true});
      if (onRegistered) await onRegistered(row);
      a(child.exitCode === null && child.signalCode === null, 'pending worker already closed');
      child.stdio[3].end('APPROVED\n');
      settle(row);
    } catch (error) {
      child.registrationError = error.message;
      child.stdio[3].destroy();
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
      settle(null);
    }
  });
  return child;
}

function checkFacts({own, rows, models, launchers, uid, ram, disk, admission = false, root = ROOT}) {
  a(Number.isSafeInteger(ram) && ram >= (admission ? 3000000000 : 2500000000), 'RAM floor');
  a(Number.isSafeInteger(disk) && disk >= 6000000000, 'disk floor');
  a(models.length > 0 && models.length <= limit(ram), 'owner fleet limit');
  a.equal(new Set(models.map(x => x.pid)).size, models.length);
  a.equal(new Set(rows.map(x => x.child)).size, rows.length);
  for (const model of models) {
    a(worker(model), 'worker executable/profile');
    const row = rows.find(x => x.child === model.pid);
    a(row, 'unapproved model');
    a.equal(row.registration?.version, 1); a.equal(row.registration?.phase, 'pre-exec');
    inside(root, row.task, 'scratch/usage-watch'); inside(root, row.out, 'scratch/usage-watch');
    a.equal(model.start, row.childStart); a.equal(model.uid, uid);
    a.equal(model.args[model.args.indexOf('--profile') + 1], 'wine-worker');
    a.equal(model.args[model.args.indexOf('--output-last-message') + 1], row.out + '/final.txt');
    const launcher = launchers.find(x => x && x.pid === row.launcher);
    a(launcher); a.equal(launcher.start, row.launcherStart); a.equal(launcher.uid, uid); a.equal(model.parent, launcher.pid);
    a(launcher.args.some(x => x.endsWith('/start-worker.cjs')) && launcher.args.includes(row.task));
  }
  a(models.some(x => x.pid === own.pid && x.start === own.start), 'own model absent');
  return {pass: true, modelCount: models.length, limit: limit(ram), ram, disk, signalsSent: 0,
    models: models.map(x => ({pid: x.pid, start: x.start}))};
}
function verifyFleet(own, rowsFile, admission = false, hooks = {}) {
  const readIdentity = hooks.identity || identity;
  const listModels = hooks.listModels || (() => fs.readdirSync('/proc').filter(x => /^\d+$/.test(x)).map(readIdentity).filter(worker));
  // Sample models before approvals: every newly visible registered worker was
  // approved before exec. Recheck actual exit during collection; a stale sample
  // must not be mistaken for an unknown live worker or a live orphan.
  const sampled = listModels();
  const rows = (hooks.readRows || (() => JSON.parse(fs.readFileSync(rowsFile, 'utf8'))))();
  const models = sampled.filter(model => {
    const current = readIdentity(model.pid);
    if (!current || ['Z', 'X'].includes(current.state)) return false;
    a.equal(current.start, model.start, 'model identity changed during census');
    if (!worker(current)) {
      // A model's fork can inherit its argv until exec replaces it with a tool.
      // Exclude only that witnessed transition, never a registered model or a
      // still-running unapproved Codex process. Authenticate the parent too.
      a(!rows.some(x => x.child === model.pid), 'registered worker executable changed');
      a.equal(current.uid, model.uid, 'fork UID changed during census');
      a.equal(current.parent, model.parent, 'fork parent changed during census');
      const parent = sampled.find(x => x.pid === model.parent);
      a(parent && worker(parent), 'fork has no sampled worker parent');
      a.deepEqual(model.args, parent.args, 'fork did not inherit worker argv');
      a(rows.some(x => x.child === parent.pid && x.childStart === parent.start), 'unapproved fork parent');
      const liveParent = readIdentity(parent.pid);
      a(liveParent && worker(liveParent), 'fork worker parent unavailable');
      a.equal(liveParent.start, parent.start, 'fork worker parent identity changed');
      a.equal(liveParent.uid, model.uid, 'fork worker parent UID changed');
      return false;
    }
    a(rows.some(x => x.child === model.pid && x.childStart === model.start), 'unapproved model');
    return true;
  });
  const launchers = rows.map(x => readIdentity(x.launcher));
  const liveModels = models.filter(model => {
    const row = rows.find(x => x.child === model.pid && x.childStart === model.start);
    if (launchers.some(x => x && x.pid === row.launcher)) return true;
    const current = readIdentity(model.pid);
    if (!current || ['Z', 'X'].includes(current.state)) return false;
    a.fail('live worker launcher absent');
  });
  const resources = (hooks.resources || available)();
  return checkFacts({own, rows, models: liveModels, launchers, uid: process.getuid(), ...resources, admission, root: hooks.root || ROOT});
}
async function retire(rowsFile, expected) {
  for (const [pid, start] of [[expected.child, expected.childStart], [expected.launcher, expected.launcherStart]]) {
    const x = identity(pid); a(!x || x.start !== start, 'cannot retire a live worker identity');
  }
  return transaction(rowsFile, rows => rows.filter(x => !(x.child === expected.child && x.childStart === expected.childStart)));
}
module.exports = {ROOT, GATE, identity, worker, available, limit, atomicJSON, transaction, claimGrant,
  spawnRegistered, checkFacts, verifyFleet, retire};
