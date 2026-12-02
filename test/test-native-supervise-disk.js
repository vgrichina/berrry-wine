#!/usr/bin/env node
'use strict';
// Real finite Node children; only statfs samples are injected. No guest runs.
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const cp = require('node:child_process');
const {supervise, exitStatus} = require('../tools/native-supervise.cjs');
const now = () => Date.now() / 1000;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const options = () => ({deadline: now() + 6, cleanup_deadline: now() + 8, grace: 0.05,
  level: 'pgid', pollMs: 10, stdio: 'ignore'});
const disk = readFree => ({path: os.tmpdir(), minFreeBytes: 100, pollMs: 10, readFree});
const finiteChild = [process.execPath, '-e', 'setTimeout(()=>{},4000)'];

if (process.argv[2] === '--cancel-fixture') {
  const run = process.argv[3];
  const script = `require('node:fs').writeFileSync(${JSON.stringify(path.join(run, 'ready'))},'ready');setTimeout(()=>{},4000)`;
  supervise(run, [process.execPath, '-e', script], {...options(), disk: disk(() => 300)})
    .then(r => { process.exitCode = exitStatus(r); }).catch(e => { console.error(e); process.exitCode = 1; });
} else main().catch(e => { console.error(e); process.exitCode = 1; });

async function main() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'native-disk-'));
  const receipts = [];
  const read = run => JSON.parse(fs.readFileSync(path.join(run, 'receipt.json'), 'utf8'));
  async function check(name, command, guard) {
    const run = path.join(root, name);
    const r = await supervise(run, command, {...options(), disk: guard});
    assert.deepEqual(read(run), r, 'complete persisted receipt');
    assert.equal(r.leaked, false); assert(r.disk.stoppedAt); assert(r.disk.terminationReason);
    assert(!fs.existsSync(path.join(run, 'receipt.json.pending')));
    receipts.push({name, exit: r.exit, signal: r.signal, terminated: r.terminated, disk: r.disk});
    return r;
  }
  try {
    // Fast ordinary completion and a nonzero child remain distinct from guard failure.
    let r = await check('ordinary', [process.execPath, '-e', 'process.exit(7)'], disk(() => 300));
    assert.equal(r.exit, 7); assert.equal(exitStatus(r), 7); assert.equal(r.terminated, null);
    assert.equal(r.disk.sampledMinimum, 300); assert.equal(r.disk.trigger, null);
    assert.equal(r.disk.failure, null); assert.equal(r.disk.terminationReason, 'child exit');

    let samples = 0;
    r = await check('low-space', finiteChild, disk(() => ++samples < 3 ? 300 : 99));
    assert.equal(r.disk.samples, 3); assert.equal(r.disk.sampledMinimum, 99);
    assert.equal(r.disk.trigger.free, 99); assert.equal(r.disk.failure, null);
    assert.equal(r.terminated, 'disk low space'); assert.equal(r.disk.terminationReason, r.terminated);
    assert.equal(r.signal, 'SIGTERM'); assert.equal(exitStatus(r), 1);
    assert(r.events.some(e => e.kind === 'disk-trigger'));

    samples = 0;
    r = await check('sample-failure', finiteChild, disk(() => {
      if (++samples === 1) return 250;
      throw Object.assign(Error('injected stat failure'), {code: 'EIO'});
    }));
    assert.equal(r.disk.samples, 1); assert.equal(r.disk.sampledMinimum, 250);
    assert.equal(r.disk.trigger, null); assert.equal(r.disk.failure.code, 'EIO');
    assert.equal(r.terminated, 'disk monitor failure'); assert.equal(exitStatus(r), 1);
    assert(r.events.some(e => e.kind === 'disk-monitor-failure'));

    r = await check('real-stat-failure', finiteChild,
      {path: path.join(root, 'absent'), minFreeBytes: 100, pollMs: 10});
    assert.equal(r.disk.samples, 0); assert.equal(r.disk.sampledMinimum, null);
    assert.equal(r.disk.failure.code, 'ENOENT'); assert.equal(exitStatus(r), 1);

    r = await check('invalid-sample', finiteChild, disk(() => NaN));
    assert.match(r.disk.failure.message, /invalid statfs/); assert.equal(r.disk.trigger, null);

    r = await check('child-143', [process.execPath, '-e', 'process.exit(143)'], disk(() => 300));
    assert.equal(r.exit, 143); assert.equal(exitStatus(r), 143);
    assert.equal(r.terminated, null); assert.equal(r.disk.terminationReason, 'child exit');

    // Cancel the monitor/supervisor itself, after its real child is ready.
    // Attach error/close handlers at spawn; a finite watchdog owns this handle.
    const run = path.join(root, 'cancelled');
    const child = cp.spawn(process.execPath, [__filename, '--cancel-fixture', run], {stdio: ['ignore', 'pipe', 'pipe']});
    const joined = new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('close', (code, signal) => resolve({code, signal}));
    });
    let stderr = ''; child.stdout.resume(); child.stderr.on('data', b => { stderr += b; });
    const watchdog = setTimeout(() => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM'); }, 7000);
    try {
      const end = Date.now() + 3000;
      while (!fs.existsSync(path.join(run, 'ready')) && Date.now() < end && child.exitCode === null && child.signalCode === null) await sleep(10);
      assert(fs.existsSync(path.join(run, 'ready')), stderr || 'child readiness deadline');
      child.kill('SIGTERM');
      const waited = await joined;
      assert.deepEqual(waited, {code: 143, signal: null}, stderr);
      assert(child.stdout.readableEnded && child.stderr.readableEnded, 'both output EOFs');
      r = read(run); assert.equal(r.leaked, false);
      assert.equal(r.terminated, 'supervisor SIGTERM');
      assert.equal(r.disk.terminationReason, 'supervisor SIGTERM');
      assert.equal(r.disk.trigger, null); assert.equal(r.disk.failure, null);
      assert.equal(r.disk.sampledMinimum, 300); assert(r.disk.samples >= 1);
      receipts.push({name: 'external-cancel', waited, disk: r.disk});
    } finally {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
      await joined; clearTimeout(watchdog);
    }

    // Spawn failure still closes sampling and publishes terminal monitor status.
    const failedRun = path.join(root, 'spawn-failure');
    await assert.rejects(supervise(failedRun, [path.join(root, 'no-command')], {...options(), disk: disk(() => 300)}), /spawn failed/);
    r = read(failedRun); assert(r.spawnError); assert.equal(r.disk.terminationReason, 'child spawn error');
    assert.equal(r.disk.trigger, null); assert.equal(r.disk.failure, null);

    // CLI uses the same maintained path and surfaces real stat failure.
    const cliRun = path.join(root, 'cli');
    const cli = cp.spawnSync(process.execPath, [path.resolve(__dirname, '../tools/native-supervise.cjs'),
      cliRun, String(now() + 6), String(now() + 8), '--level=pgid', '--grace=0.05',
      '--disk-path=' + path.join(root, 'missing'), '--disk-min-free=100', '--disk-poll-ms=10', '--', ...finiteChild],
    {encoding: 'utf8', timeout: 10000});
    assert.equal(cli.status, 1, cli.stderr); assert.equal(read(cliRun).disk.failure.code, 'ENOENT');
    await assert.rejects(supervise(path.join(root, 'invalid-options'), finiteChild,
      {...options(), disk: {...disk(() => 300), pollMs: 0}}), /invalid disk monitor/);
    console.log(JSON.stringify(receipts, null, 2));
    console.log('PASS native disk lifecycle: ordinary, trigger, sampling failure, cancellation, child143, spawn and CLI');
  } finally { fs.rmSync(root, {recursive: true, force: true}); }
}
