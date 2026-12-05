#!/usr/bin/env node
'use strict';
// tools/native-supervise.cjs (L2 run supervisor), self-contained and fast:
//   1. normal exit: exit code recorded, receipt written, nothing leaked
//   2. deadline: a child plus a grandchild that ignore SIGTERM are KILLed
//      after the grace period; no survivors
//   3. a setsid() escapee left behind by a normally exiting child is swept
//   4. CLI exit status mirrors the command; invalid deadlines refuse
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), cp = require('node:child_process');
const {supervise, exitStatus} = require('../tools/native-supervise.cjs');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'native-supervise-'));
const now = () => Date.now() / 1000;
const alive = pid => { try { process.kill(pid, 0); } catch (e) { return e.code === 'EPERM'; }
  // A zombie still answers kill(0); treat it as dead.
  try { const s = cp.execFileSync('ps', ['-o', 'stat=', '-p', String(pid)], {encoding: 'utf8'}).trim(); return !!s && s[0] !== 'Z'; } catch { return false; } };
async function gone(pid, ms = 2000) { const end = Date.now() + ms; while (alive(pid) && Date.now() < end) await new Promise(r => setTimeout(r, 25)); return !alive(pid); }

// Fixture scripts. A stubborn process ignores SIGTERM and lives forever.
const stubborn = path.join(tmp, 'stubborn.js');
fs.writeFileSync(stubborn, "process.on('SIGTERM',()=>{});require('fs').writeFileSync(process.argv[2],String(process.pid));setInterval(()=>{},1000);\n");
const parent = path.join(tmp, 'parent.js');
fs.writeFileSync(parent, `const cp=require('child_process'),fs=require('fs');
const [mode,pidFile,childPidFile]=process.argv.slice(2);
fs.writeFileSync(pidFile,String(process.pid));
const g=cp.spawn(process.execPath,[${JSON.stringify(stubborn)},childPidFile],{stdio:'ignore',detached:mode==='escape'});
if(mode==='escape'){g.unref();setTimeout(()=>process.exit(0),1200);}
else{process.on('SIGTERM',()=>{});setInterval(()=>{},1000);}
`);
const waitFile = async f => { for (let i = 0; i < 200 && !fs.existsSync(f); i++) await new Promise(r => setTimeout(r, 20)); return Number(fs.readFileSync(f, 'utf8')); };

// Deterministically replay kernel PID/group reuse; forcing real PID reuse would
// require changing host settings or churning unrelated processes. Only the
// process table is synthetic. Signals go to real, isolated children created
// here, through a strict allowlist; nothing can signal a host worker or group.
async function reusedGroup() {
  const vm = require('node:vm'), {EventEmitter} = require('node:events');
  const sentinel = cp.spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)'],
    {detached: true, stdio: ['ignore', 'pipe', 'pipe']});
  const join = child => new Promise(resolve => child.once('close', (code, signal) => resolve({
    code, signal, stdoutEOF: child.stdout.readableEnded, stderrEOF: child.stderr.readableEnded,
  })));
  sentinel.stdout.resume(); sentinel.stderr.resume();
  const sentinelWait = join(sentinel);
  let child, childWait, reused = false, originalToken;
  const delivered = [];
  const watchdog = setTimeout(() => {
    sentinel.kill('SIGKILL');
    if (child && child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
  }, 5000);
  const row = (pid, ppid, pgid, token) => `${pid} (fixture) S ${ppid} ${pgid} 0 ` +
    Array(15).fill('0').join(' ') + ` ${token} 0\n`;
  const fakeFs = Object.create(fs);
  fakeFs.readdirSync = dir => dir === '/proc' ?
    [String(child.pid), ...(reused ? [String(sentinel.pid)] : [])] : fs.readdirSync(dir);
  fakeFs.readFileSync = (file, ...args) => {
    if (file === `/proc/${child?.pid}/stat`)
      return row(child.pid, 1, child.pid, reused ? 'reused-token' : originalToken);
    if (file === `/proc/${sentinel.pid}/stat`)
      return row(sentinel.pid, 1, child.pid, 'sentinel-token');
    return fs.readFileSync(file, ...args);
  };
  const fakeCp = Object.create(cp);
  fakeCp.spawn = (...args) => {
    child = cp.spawn(...args); child.stdout.resume(); child.stderr.resume();
    originalToken = require('../tools/native-proc.cjs').token(child.pid);
    child.once('exit', () => { reused = true; }); childWait = join(child);
    return child;
  };
  const fakeProcess = Object.assign(new EventEmitter(), {
    pid: process.pid, platform: 'linux', env: {},
    kill(pid, signal) {
      assert(reused, 'fixture only signals after original group exits');
      assert([-child.pid, child.pid, sentinel.pid].includes(pid), 'signal allowlist');
      delivered.push({pid, signal});
      // A reused group/leader or its new member maps only to our sentinel.
      return sentinel.kill(signal);
    },
  });
  const filename = path.resolve(__dirname, '../tools/native-supervise.cjs');
  const mod = {exports: {}};
  const fixtureRequire = name => name === 'node:fs' ? fakeFs : name === 'node:child_process' ? fakeCp :
    name === './native-proc.cjs' ? {linux: true, token: pid => {
      assert.equal(pid, child.pid); return reused ? 'reused-token' : originalToken;
    }} : require(name);
  try {
    vm.runInNewContext('(function(require,module,exports,process){' + fs.readFileSync(filename, 'utf8').replace(/^#![^\n]*/, '') + '\n})',
      {setTimeout, clearTimeout, console}, {filename})(fixtureRequire, mod, mod.exports, fakeProcess);
    const receipt = await mod.exports.supervise(path.join(tmp, 'reused-group'),
      [process.execPath, '-e', 'setTimeout(()=>process.exit(0),150)'],
      {deadline: now() + 2, cleanup_deadline: now() + 3, grace: 0, level: 'pgid',
        pollMs: 10, stdio: ['ignore', 'pipe', 'pipe']});
    assert.equal(receipt.exit, 0); assert.equal(receipt.leaked, false);
    assert.deepEqual(delivered, [], 'reused group received a real signal');
    assert(!receipt.tracked.includes(sentinel.pid), 'new group member was adopted');
    assert.equal(sentinel.exitCode, null); assert.equal(sentinel.signalCode, null);
  } finally {
    sentinel.kill('SIGTERM');
    if (child && child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    const waits = await Promise.all([childWait, sentinelWait]);
    clearTimeout(watchdog);
    console.log('PID-reuse replay: ' + JSON.stringify({delivered, waits}));
    for (const wait of waits.filter(Boolean)) assert(wait.stdoutEOF && wait.stderrEOF, 'actual child close and both EOFs');
  }
}

async function main() {
  let checks = 0;
  const quiet = {stdio: 'ignore'};

  // 1. Normal exit.
  {
    const run = path.join(tmp, 'normal');
    const r = await supervise(run, ['sh', '-c', 'exit 3'], {deadline: now() + 20, cleanup_deadline: now() + 30, grace: 1, ...quiet});
    assert.equal(r.exit, 3); assert.equal(r.signal, null); assert.equal(r.leaked, false); assert.equal(r.terminated, null);
    assert.equal(r.terminationCause, null);
    assert(!r.events.some(e => e.kind === 'incoming-signal'));
    const disk = JSON.parse(fs.readFileSync(path.join(run, 'receipt.json'), 'utf8'));
    for (const k of ['command', 'startedAt', 'finishedAt', 'exit', 'signal', 'level', 'deadline', 'cleanupDeadline', 'leaked']) assert(k in disk, 'receipt field ' + k);
    assert.deepEqual(disk.command, ['sh', '-c', 'exit 3']); assert.equal(exitStatus(disk), 3);
    await assert.rejects(supervise(run, ['true'], {deadline: now() + 5, cleanup_deadline: now() + 6}), /receipt already exists/);
    checks++;
  }

  // 2. Deadline kill of a TERM-ignoring tree.
  {
    const run = path.join(tmp, 'deadline'), p = path.join(tmp, 'deadline.parent'), g = path.join(tmp, 'deadline.child');
    const began = Date.now();
    const pending = supervise(run, [process.execPath, parent, 'tree', p, g], {deadline: now() + 1.5, cleanup_deadline: now() + 8, grace: 0.5, ...quiet});
    const parentPid = await waitFile(p), childPid = await waitFile(g);
    assert(alive(parentPid) && alive(childPid));
    const r = await pending;
    assert.equal(r.terminated, 'deadline'); assert.equal(r.signal, r.level.startsWith('pidns') ? r.signal : 'SIGKILL');
    assert.deepEqual(r.terminationCause, {source: 'runtime-deadline', signal: null});
    assert(!r.events.some(e => e.kind === 'incoming-signal'), 'own deadline is not incoming delivery');
    assert.equal(r.leaked, false);
    assert(r.events.some(e => e.kind === 'signal' && e.signal === 'SIGTERM'));
    assert(r.events.some(e => e.kind === 'signal' && e.signal === 'SIGKILL'), 'TERM was ignored, so KILL must follow');
    assert(await gone(parentPid) && await gone(childPid), 'no survivors');
    assert(Date.now() - began < 7000);
    assert.notEqual(exitStatus(r), 0);
    checks++;
  }

  // 3. A setsid() escapee outlives its normally exiting parent; the sweep kills it.
  {
    const run = path.join(tmp, 'escape'), p = path.join(tmp, 'escape.parent'), g = path.join(tmp, 'escape.child');
    const pending = supervise(run, [process.execPath, parent, 'escape', p, g], {deadline: now() + 20, cleanup_deadline: now() + 25, grace: 0.5, ...quiet});
    const childPid = await waitFile(g);
    const r = await pending;
    assert.equal(r.exit, 0); assert.equal(r.leaked, false); assert.equal(r.terminated, 'sweep after exit');
    assert.deepEqual(r.terminationCause, {source: 'post-exit-cleanup', signal: null});
    assert(!r.events.some(e => e.kind === 'incoming-signal'), 'own cleanup is not incoming delivery');
    assert(r.tracked.includes(childPid), 'escapee was tracked');
    assert(await gone(childPid), 'escapee killed');
    checks++;
  }

  // 4. CLI and refusals.
  {
    const run = path.join(tmp, 'cli');
    const res = cp.spawnSync(process.execPath, [path.join(__dirname, '../tools/native-supervise.cjs'), run, String(now() + 20), String(now() + 30), '--grace=1', '--', 'sh', '-c', 'exit 7'], {encoding: 'utf8'});
    assert.equal(res.status, 7, res.stderr);
    assert.equal(JSON.parse(fs.readFileSync(path.join(run, 'receipt.json'), 'utf8')).exit, 7);
    const bad = cp.spawnSync(process.execPath, [path.join(__dirname, '../tools/native-supervise.cjs'), run], {encoding: 'utf8'});
    assert.equal(bad.status, 2);
    await assert.rejects(supervise(path.join(tmp, 'expired'), ['true'], {deadline: now() - 1, cleanup_deadline: now() + 5}), /deadlines/);
    await assert.rejects(supervise(path.join(tmp, 'order'), ['true'], {deadline: now() + 5, cleanup_deadline: now() + 4}), /deadlines/);
    await assert.rejects(supervise(path.join(tmp, 'vector'), 'true', {deadline: now() + 5, cleanup_deadline: now() + 6}), /command vector/);
    checks++;
  }

  if (process.platform === 'linux') { await reusedGroup(); checks++; }
  fs.rmSync(tmp, {recursive: true, force: true});
  console.log(`PASS test-native-supervise (${checks} groups)`);
}
main().catch(e => { console.error(e); process.exitCode = 1; });
