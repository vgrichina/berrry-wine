'use strict';
// Real concurrent API callers and independently authored, finite Node children.
// The only scheduling seam pauses AFTER the real mkdir, before reservation.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const {supervise} = require('../tools/native-supervise.cjs');
const proc = require('../tools/native-proc.cjs');
const now = () => Date.now() / 1000;
const pause = ms => new Promise(r => setTimeout(r, ms));
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const write = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n', {flag: 'wx'});
function identity(pid) { try { return {pid, token: proc.token(pid)}; } catch { return {pid: pid ?? null, token: null}; } }
function absent(id) { try { return proc.token(id.pid) !== id.token; } catch (e) { if (['ENOENT', 'ESRCH'].includes(e.code)) return true; throw e; } }
async function until(check, end) { while (!check()) { if (Date.now() >= end) throw Error('fixed test deadline'); await pause(5); } }

if (process.argv[2] === '--caller') caller().catch(e => { console.error(e); process.exitCode = 1; });
else main().catch(e => { console.error(e); process.exitCode = 1; });

async function caller() {
  const [run, root, tag, epoch] = process.argv.slice(3);
  const end = Number(epoch), mkdir = fs.mkdirSync, spawn = cp.spawn;
  const gate = path.join(root, 'enter');
  const joins = [], launched = [];
  fs.mkdirSync = function(dir, ...args) {
    const value = mkdir.call(fs, dir, ...args);
    if (path.resolve(dir) === run) {
      fs.writeFileSync(path.join(root, tag + '.ready'), '', {flag: 'wx'});
      while (!fs.existsSync(gate)) {
        if (Date.now() >= end) throw Error('barrier deadline');
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);
      }
    }
    return value;
  };
  let stdout = '', stderr = '';
  cp.spawn = function(...args) {
    const child = spawn.apply(cp, args);
    const id = identity(child.pid); launched.push(id);
    child.stdout.on('data', b => stdout += b);
    child.stderr.on('data', b => stderr += b);
    joins.push(new Promise(resolve => {
      let exit = null, error = null;
      child.once('error', e => { error = e.message; });
      child.once('exit', (code, signal) => { exit = {code, signal}; });
      child.once('close', (code, signal) => resolve({id, exit, error, code, signal,
        stdoutEOF: child.stdout.readableEnded, stderrEOF: child.stderr.readableEnded}));
    }));
    fs.writeFileSync(path.join(root, tag + '.decision'), 'launched', {flag: 'wx'});
    return child;
  };
  const command = [process.execPath, path.join(root, tag + '.cjs'), path.join(root, tag + '.sentinel'), path.join(root, 'finish')];
  let receipt = null, error = null;
  try { receipt = await supervise(run, command, {level: 'pgid', stdio: ['ignore', 'pipe', 'pipe'],
    pollMs: 10, grace: 0.1, deadline: end / 1000 - 3, cleanup_deadline: end / 1000 - 1}); }
  catch (e) { error = {message: e.message, code: e.code ?? null, receipt: e.receipt ?? null}; }
  if (!fs.existsSync(path.join(root, tag + '.decision'))) fs.writeFileSync(path.join(root, tag + '.decision'), 'refused', {flag: 'wx'});
  const waited = await Promise.all(joins);
  write(path.join(root, tag + '.result.json'), {command, receipt, error, launched, waited, stdout, stderr});
}

async function concurrent(root, separate = false) {
  fs.mkdirSync(root, {recursive: true});
  const end = Date.now() + 15000;
  // Different code, streams and exit codes: no shared child implementation.
  fs.writeFileSync(path.join(root, 'A.cjs'), `const fs=require('node:fs');fs.writeFileSync(process.argv[2],String(process.pid),{flag:'wx'});console.log('alpha out');console.error('alpha err');const end=Date.now()+9000;const t=setInterval(()=>{if(fs.existsSync(process.argv[3])){clearInterval(t);process.exit(17)}else if(Date.now()>end)process.exit(97)},5);\n`, {flag: 'wx'});
  fs.writeFileSync(path.join(root, 'B.cjs'), `const f=require('node:fs');f.writeFileSync(process.argv[2],JSON.stringify({pid:process.pid}),{flag:'wx'});process.stdout.write('beta out\\n');process.stderr.write('beta err\\n');const expiry=Date.now()+9000;function step(){if(f.existsSync(process.argv[3]))process.exit(23);if(Date.now()>expiry)process.exit(98);setTimeout(step,7)}step();\n`, {flag: 'wx'});
  const children = ['A', 'B'].map(tag => {
    const run = path.join(root, separate ? 'run-' + tag : 'run');
    const child = cp.spawn(process.execPath, [__filename, '--caller', run, root, tag, String(end)], {stdio: ['ignore', 'pipe', 'pipe']});
    const id = identity(child.pid); let stdout = '', stderr = '';
    child.stdout.on('data', b => stdout += b); child.stderr.on('data', b => stderr += b);
    const joined = new Promise(resolve => {
      let exit;
      child.once('exit', (code, signal) => { exit = {code, signal}; });
      child.once('close', (code, signal) => resolve({id, exit, code, signal, stdout, stderr,
        stdoutEOF: child.stdout.readableEnded, stderrEOF: child.stderr.readableEnded}));
    });
    return {child, joined};
  });
  // Own direct callers only; child supervisors keep their fixed earlier epoch.
  const watchdog = setTimeout(() => { for (const {child} of children) child.kill('SIGTERM'); }, end - Date.now());
  let barrierError = null;
  try {
    await until(() => ['A', 'B'].every(t => fs.existsSync(path.join(root, t + '.ready'))), end - 5000);
    fs.writeFileSync(path.join(root, 'enter'), '', {flag: 'wx'});
    await until(() => ['A', 'B'].every(t => fs.existsSync(path.join(root, t + '.decision'))), end - 4000);
  } catch (e) { barrierError = e.message; }
  finally { fs.writeFileSync(path.join(root, 'finish'), '', {flag: 'wx'}); }
  const outerJoins = await Promise.all(children.map(c => c.joined)); clearTimeout(watchdog);
  const rows = ['A', 'B'].map(tag => ({tag, ...JSON.parse(fs.readFileSync(path.join(root, tag + '.result.json'), 'utf8')),
    sentinel: fs.existsSync(path.join(root, tag + '.sentinel'))}));
  const summary = {barrierError, separate, rows, outerJoins};
  write(path.join(root, 'observed.json'), summary);
  assert.equal(barrierError, null);
  for (const j of outerJoins) { assert.equal(j.code, 0, j.stderr); assert(j.exit && j.stdoutEOF && j.stderrEOF); assert(absent(j.id)); }
  assert.equal(rows.filter(r => r.sentinel).length, separate ? 2 : 1, 'one scope must create exactly ONE child sentinel');
  for (const r of rows) {
    if (!r.sentinel) { assert.equal(r.launched.length, 0, 'loser fails BEFORE child creation'); assert(r.error); assert.equal(r.stdout + r.stderr, ''); continue; }
    assert.equal(r.error, null); assert.equal(r.launched.length, 1);
    assert.equal(r.receipt.exit, r.tag === 'A' ? 17 : 23); assert.equal(r.receipt.leaked, false);
    assert.deepEqual(r.receipt.command, r.command); assert.deepEqual(r.receipt.wrapped, r.command);
    assert.equal(r.stdout, r.tag === 'A' ? 'alpha out\n' : 'beta out\n');
    assert.equal(r.stderr, r.tag === 'A' ? 'alpha err\n' : 'beta err\n');
    const file = path.join(root, separate ? 'run-' + r.tag : 'run', 'receipt.json');
    assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), r.receipt);
    for (const j of r.waited) { assert(j.exit && j.stdoutEOF && j.stderrEOF); assert(absent(j.id)); }
  }
  return summary;
}

async function main() {
  const retained = process.env.NATIVE_RESERVATION_EVIDENCE;
  const root = retained ? path.resolve(retained) : fs.mkdtempSync(path.join(os.tmpdir(), 'native-reservation-5748-'));
  if (retained) fs.mkdirSync(root, {recursive: true});
  const opts = () => ({level: 'pgid', stdio: ['ignore', 'pipe', 'pipe'], deadline: now() + 5, cleanup_deadline: now() + 7, grace: 0.1});
  const spawn = cp.spawn, joins = [];
  cp.spawn = function(...args) {
    const child = spawn.apply(cp, args), id = identity(child.pid);
    if (child.stdout) child.stdout.resume(); if (child.stderr) child.stderr.resume();
    joins.push(new Promise(resolve => {
      let exit = null, error = null;
      child.once('error', e => { error = e.message; });
      child.once('exit', (code, signal) => { exit = {code, signal}; });
      child.once('close', (code, signal) => resolve({id, exit, error, code, signal,
        stdoutEOF: child.stdout?.readableEnded ?? null, stderrEOF: child.stderr?.readableEnded ?? null}));
    }));
    return child;
  };
  try {
    const race = await concurrent(path.join(root, 'race'));
    if (process.env.NATIVE_RESERVATION_RACE_ONLY === '1') { console.log('PASS concurrent reservation'); return; }
    const run = path.join(root, 'race', 'run'), before = hash(path.join(run, 'receipt.json'));
    const claimFile = path.join(run, '.native-supervise.claim'), claimHash = hash(claimFile);
    const owner = race.rows.find(r => r.sentinel).receipt;
    assert.equal(JSON.parse(fs.readFileSync(claimFile, 'utf8')).lifecycleGeneration, owner.lifecycleGeneration);
    const launchesBeforeRefusals = joins.length;
    await assert.rejects(supervise(run, [process.execPath, '-e', 'throw Error("must not launch")'], opts()), /receipt already exists/);
    assert.equal(hash(path.join(run, 'receipt.json')), before);
    for (const name of ['receipt.json.pending', '.native-supervise.claim']) {
      const dir = path.join(root, name === 'receipt.json.pending' ? 'pending' : 'abandoned'); fs.mkdirSync(dir);
      const marker = path.join(dir, name); fs.writeFileSync(marker, 'unknown owner\n', {flag: 'wx'});
      const sentinel = path.join(dir, 'forbidden');
      await assert.rejects(supervise(dir, [process.execPath, '-e', 'require("node:fs").writeFileSync(process.argv[1],"bad")', sentinel], opts()));
      assert(!fs.existsSync(sentinel)); assert.equal(fs.readFileSync(marker, 'utf8'), 'unknown owner\n');
      assert(!fs.existsSync(path.join(dir, 'receipt.json')));
    }
    assert.equal(joins.length, launchesBeforeRefusals, 'all existing ownership refusals precede spawn');
    assert.equal(hash(claimFile), claimHash, 'winning claim untouched by losers');
    await concurrent(path.join(root, 'distinct'), true);
    // Caller-precreated directory and asynchronous exec failure retain own receipt.
    const failed = path.join(root, 'spawn-error'); fs.mkdirSync(failed);
    let failure;
    try { await supervise(failed, [path.join(root, 'nonexistent-command')], opts()); } catch (e) { failure = e; }
    assert(failure?.receipt?.spawnError); const failedHash = hash(path.join(failed, 'receipt.json'));
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(failed, 'receipt.json'), 'utf8')), failure.receipt);
    await assert.rejects(supervise(failed, ['unused'], opts()), /receipt already exists/);
    assert.equal(hash(path.join(failed, 'receipt.json')), failedHash);
    // Synchronous spawn validation error spends ownership, with no child.
    const sync = path.join(root, 'sync-error');
    await assert.rejects(supervise(sync, [process.execPath, '\0'], opts()));
    assert(fs.existsSync(path.join(sync, '.native-supervise.claim')));
    await assert.rejects(supervise(sync, ['unused'], opts()), /claim|reserved/);
    // Terminal publication must not replace a file introduced after launch.
    const collision = path.join(root, 'publication'); fs.mkdirSync(collision);
    const file = path.join(collision, 'receipt.json');
    const original = cp.spawn; let actualJoin;
    cp.spawn = function(...args) {
      const child = original.apply(cp, args);
      actualJoin = new Promise(resolve => child.once('close', resolve));
      fs.writeFileSync(file, 'external terminal marker\n', {flag: 'wx'}); return child;
    };
    try { await assert.rejects(supervise(collision, [process.execPath, '-e', 'process.exit(19)'], opts()), /EEXIST/); await actualJoin; }
    finally { cp.spawn = original; }
    assert.equal(fs.readFileSync(file, 'utf8'), 'external terminal marker\n');
    const pending = JSON.parse(fs.readFileSync(file + '.pending', 'utf8')); assert.equal(pending.exit, 19);
    // Invalid prelaunch options do not reserve a valid caller-created scope.
    const validation = path.join(root, 'validation'); fs.mkdirSync(validation);
    await assert.rejects(supervise(validation, [process.execPath], {...opts(), level: 'invalid'}), /unknown level/);
    assert(!fs.existsSync(path.join(validation, '.native-supervise.claim')));
    const valid = await supervise(validation, [process.execPath, '-e', 'process.exit(0)'], opts()); assert.equal(valid.exit, 0);
    write(path.join(root, 'checks.json'), {concurrentExclusive: true, completedIntact: true, unknownOwnersRefused: true,
      distinctDirectories: true, spawnErrorReceiptIntact: true, syncErrorSpent: true, publicationNonClobber: true, validation: true,
      owner: race.rows.find(r => r.sentinel).tag});
    console.log('PASS native reservation 5748 (8 groups)');
  } finally {
    cp.spawn = spawn;
    const waited = await Promise.all(joins);
    write(path.join(root, 'process-joins.json'), waited);
    for (const j of waited) {
      assert(j.exit || j.error, 'actual exit or spawn error');
      assert(j.stdoutEOF && j.stderrEOF, 'actual close with both pipe EOFs');
      if (j.id.pid) assert(absent(j.id), 'pinned PID/start identity absent or reused');
    }
    if (!retained) fs.rmSync(root, {recursive: true, force: true});
  }
}
