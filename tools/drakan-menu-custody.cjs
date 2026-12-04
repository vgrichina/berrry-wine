'use strict';
// Drakan detached receipt owner with an independent watchdog outside the
// native containment group. Retained output waits end at cleanupDeadline;
// a local pipe retirement never proves EOF or descendant death.
// App-specific detached receipt owner. Preparation remains in the submitter;
// sealed descriptors cross exec unchanged. The owner survives submitter death,
// retains Linux native-supervise containment, and waits both children itself.
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process');
const assert = require('node:assert/strict');
const c = require('./native-supervisor-common.cjs');
const root = path.resolve(__dirname, '..');
function launch({ run, command, env = process.env, fds = [], deadline, cleanupDeadline }) {
  run = path.resolve(run); fs.mkdirSync(run, { recursive: true });
  assert(c.freeBytes() > 1500000000, 'home disk floor');
  assert(command.every(s => typeof s === 'string') && command.length);
  assert(c.now() < deadline && deadline + 25 < cleanupDeadline);
  c.save(run, 'durable-config.json', { command, fds, deadline, cleanupDeadline });
  const out = fs.openSync(path.join(run, 'owner.stdout.log'), 'wx');
  const err = fs.openSync(path.join(run, 'owner.stderr.log'), 'wx');
  // Do not preload the native immutable view into the receipt owner itself.
  const ownerEnv = { ...env, BLOOD2_NATIVE_NODE_OPTIONS: env.NODE_OPTIONS || '' };
  delete ownerEnv.NODE_OPTIONS;
  let child;
  try {
    child = cp.spawn(process.execPath, [__filename, 'owner', run], {
      cwd: root, env: ownerEnv, detached: true,
      stdio: c.stdioWithFds(fds, ['ignore', out, err]),
    });
    child.unref();
    const identity = { pid: child.pid, startToken: c.token(child.pid), at: c.now(), detached: true };
    c.save(run, 'durable-owner.json', identity); return identity;
  } finally { fs.closeSync(out); fs.closeSync(err); }
}
// Neither leader exit nor native-supervise's leaked:false proves output EOF.
// Bound the local drain independently; destroying a pipe is never recorded as EOF.
function retain(child, run, name, cleanupDeadline) {
  assert(Number.isFinite(cleanupDeadline), 'finite output cleanup deadline required');
  let startToken = null;
  try { startToken = c.token(child.pid); } catch {}
  const drainErrors = [], fds = [], handlers = [];
  let settled = false, timer;
  return new Promise((resolve, reject) => {
    const finish = (reason, actualWait = false, exit = null, signal = null) => {
      if (settled) return;
      settled = true; clearTimeout(timer);
      child.removeListener('close', onClose);
      for (const [stream, handler] of handlers) stream.removeListener('data', handler);
      const stdoutEOF = child.stdout.readableEnded, stderrEOF = child.stderr.readableEnded;
      if (!actualWait || !stdoutEOF || !stderrEOF || drainErrors.length) {
        // Only the unreaped direct ChildProcess is ours to signal here. Unknown
        // orphan descendants remain unknown; never signal a numeric group.
        try { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); }
        catch (e) { drainErrors.push(String(e)); }
        child.stdout.destroy(); child.stderr.destroy(); child.unref();
      }
      for (const fd of fds) {
        try { fs.fsyncSync(fd); } catch (e) { drainErrors.push(String(e)); }
        try { fs.closeSync(fd); } catch (e) { drainErrors.push(String(e)); }
      }
      const complete = actualWait && stdoutEOF && stderrEOF && drainErrors.length === 0;
      const receipt = {pid: child.pid ?? null, startToken, at: c.now(),
        exit: actualWait ? c.returncode(exit, signal) : null, signal,
        actualWait, stdoutEOF, stderrEOF, drainErrors, cleanupDeadline,
        outcome: complete ? 'complete' : 'incomplete',
        error: complete ? null : reason || 'output EOF or retention not proved',
        processTree: 'unknown'};
      try { c.save(run, name + '-wait.json', receipt); resolve(receipt); }
      catch (e) { reject(e); }
    };
    const onClose = (exit, signal) => finish(null, true, exit, signal);
    child.once('close', onClose);
    child.on('error', e => { if (!settled) { drainErrors.push(String(e)); finish('child error'); } });
    try {
      for (const streamName of ['stdout', 'stderr']) {
        const stream = child[streamName], fd = fs.openSync(path.join(run, name + '.' + streamName + '.log'), 'wx');
        fds.push(fd);
        const handler = b => { try { fs.writeSync(fd, b); } catch (e) { drainErrors.push(String(e)); finish('output retention error'); } };
        handlers.push([stream, handler]); stream.on('data', handler);
        stream.on('error', e => { if (!settled) { drainErrors.push(String(e)); finish('output stream error'); } });
      }
      timer = setTimeout(() => finish('output cleanup deadline'), Math.max(0, Math.min(2 ** 31 - 1, cleanupDeadline * 1000 - Date.now())));
    } catch (e) { drainErrors.push(String(e)); finish('output setup error'); }
  });
}
async function watch(run, cfg) {
  c.save(run, 'watchdog-armed.json', { pid: process.pid, at: c.now(), deadline: cfg.deadline + 20 });
  let minFreeBytes = c.freeBytes(), reason;
  for (;;) {
    minFreeBytes = Math.min(minFreeBytes, c.freeBytes());
    if (c.exists(path.join(run, 'native-wait.json'))) { reason = 'native-wait-terminal'; break; }
    if (c.now() >= cfg.deadline + 20 || minFreeBytes < 1500000000) {
      reason = minFreeBytes < 1500000000 ? 'disk-floor' : 'deadline';
      const file = path.join(run, 'native-pid.json');
      if (c.exists(file)) {
        const target = c.readJSON(file);
        for (const sig of ['SIGTERM', 'SIGKILL']) {
          try { if (c.token(target.pid) === target.startToken) process.kill(target.pid, sig); } catch (e) { if (!['ENOENT', 'ESRCH'].includes(e.code)) throw e; }
          if (sig === 'SIGTERM') await c.sleep(1000);
        }
      }
      break;
    }
    await c.sleep(25);
  }
  c.save(run, 'watchdog-exit.json', { reason, minFreeBytes, at: c.now() });
}
async function runNative(run, cfg) {
  const env = { ...process.env, NODE_OPTIONS: process.env.BLOOD2_NATIVE_NODE_OPTIONS || '' };
  const p = cp.spawn(cfg.command[0], cfg.command.slice(1), { cwd: root, env, stdio: c.stdioWithFds(cfg.fds) });
  const wait = retain(p, run, 'native', cfg.cleanupDeadline);
  if (p.pid) c.save(run, 'native-pid.json', { pid: p.pid, startToken: c.token(p.pid), at: c.now() });
  let terminated = false;
  const cancel = setInterval(() => {
    if (!terminated && (c.exists(path.join(run, 'cancel-request.json')) || c.now() >= cfg.deadline)) {
      terminated = true; p.kill('SIGTERM');
      setTimeout(() => { if (p.exitCode === null && p.signalCode === null) p.kill('SIGKILL'); }, 1000).unref();
    }
  }, 25);
  try {
    const receipt = await wait;
    // This wrapper reports retention success; the guest status stays in its
    // native wait receipt (including expected cancellation/deadline signals).
    process.exitCode = receipt.outcome === 'complete' ? 0 : 1;
    return receipt;
  } finally { clearInterval(cancel); }
}
function completeOwner(run, receipt, error = null) {
  const waits = ['native', 'watchdog'].map(name => {
    const file = path.join(run, name + '-wait.json');
    try { return c.exists(file) ? c.readJSON(file) : null; }
    catch (e) { error = [error, name + ' wait receipt: ' + String(e.message || e)].filter(Boolean).join('; '); return null; }
  });
  const retainedActualWaits = waits.every(w => w?.actualWait === true && w.stdoutEOF === true && w.stderrEOF === true &&
    Array.isArray(w.drainErrors) && w.drainErrors.length === 0);
  const outcome = !error && retainedActualWaits ? 'complete' : 'incomplete';
  c.save(run, 'owner-complete.json', {at: c.now(), receipt, error, retainedActualWaits, outcome});
  return outcome === 'complete' ? require('./native-supervise.cjs').exitStatus(receipt) : 1;
}
async function main(mode, run) {
  const cfg = c.readJSON(path.join(run, 'durable-config.json'));
  if (mode === 'watch') return watch(run, cfg);
  if (mode === 'native') return runNative(run, cfg);
  assert.equal(mode, 'owner');
  let receipt = null, error = null, ww;
  try {
    const w = cp.spawn(process.execPath, [__filename, 'watch', run], { detached:true, stdio:['ignore','pipe','pipe'] });
    ww = retain(w, run, 'watchdog', cfg.cleanupDeadline);
    // Observe rejection immediately while readiness/supervision is in flight.
    ww.catch(() => {});
    while (!c.exists(path.join(run, 'watchdog-armed.json'))) {
      if (c.now() >= cfg.cleanupDeadline || w.exitCode !== null || w.signalCode !== null ||
          c.exists(path.join(run, 'watchdog-wait.json')))
        throw Error('watchdog setup incomplete');
      await c.sleep(5);
    }
    receipt = await require('./native-supervise.cjs').supervise(path.join(run, 'containment'),
      [process.execPath, __filename, 'native', run], { deadline: cfg.deadline + 25,
        cleanup_deadline: cfg.cleanupDeadline, grace: 1, env: process.env,
        cwd: root, stdio: c.stdioWithFds(cfg.fds, ['ignore', 1, 2]) });
  } catch (e) { receipt = e.receipt || null; error = String(e.message || e); }
  finally {
    try { if (ww) await ww; }
    catch (e) { error = [error, String(e.message || e)].filter(Boolean).join('; '); }
  }
  process.exitCode = completeOwner(run, receipt, error);
}
module.exports = { launch, retain, runNative, completeOwner, main };
if (require.main === module) main(...process.argv.slice(2)).catch(e => { console.error(e); process.exitCode = 1; });
