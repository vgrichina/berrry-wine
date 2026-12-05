'use strict';
const fs = require('node:fs');
const cp = require('node:child_process');
const writer = require('./heroes3-runtime-writer.cjs');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
function identity(pid) {
  if (!pid) return null;
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
    return {pid, start: stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19]};
  } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}
function same(id) { return id && identity(id.pid)?.start === id.start; }
async function launch({command = process.execPath, args, root, stdin = 'pipe',
  timeoutMs = 10000, graceMs = 500, closeMs = 2000, writerOptions = {},
  attach = writer.attach, onChild = () => {}, setup = () => {}, spawnOptions = {}, signal, extraStdio = []}) {
  if (!['pipe', 'ignore'].includes(stdin)) throw Error('STDIN_CONTRACT');
  if (![timeoutMs, graceMs, closeMs].every(n => Number.isFinite(n) && n > 0))
    throw Error('FINITE_DEADLINES_REQUIRED');
  let logs, timer, setupCleanup, writerReceipt, failure = null, spawnError = null, exit = null;
  let stdoutEOF = false, stderrEOF = false;
  let wake;
  const failed = new Promise(resolve => { wake = resolve; });
  const fail = e => { failure ||= String(e?.stack || e); wake(); };
  if (signal?.aborted) throw Error('LAUNCH_CANCELLED_BEFORE_SPAWN');
  const child = cp.spawn(command, args, {...spawnOptions, stdio: [stdin, 'pipe', 'pipe', ...extraStdio]});
  // Observe real events immediately, before any setup or logging can fail.
  const closed = new Promise(resolve => child.once('close', (code, signal) => {
    exit = {code, signal}; resolve();
  }));
  child.on('error', e => { spawnError = String(e); fail(e); });
  child.stdout.once('end', () => { stdoutEOF = true; });
  child.stderr.once('end', () => { stderrEOF = true; });
  child.stdout.on('error', fail);
  child.stderr.on('error', fail);
  child.stdin?.on('error', fail);
  const id = identity(child.pid);
  const abort = () => fail(Error('LAUNCH_CANCELLED'));
  signal?.addEventListener('abort', abort, {once: true});
  if (signal?.aborted) abort();
  try {
    onChild(child, id);
    logs = attach(child, root, {...writerOptions, onFailure: fail});
    setupCleanup = setup(child, logs);
    timer = setTimeout(() => fail(Error('LAUNCH_DEADLINE')), timeoutMs);
    await Promise.race([closed, failed]);
  } catch (e) { fail(e); }
  finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
    try { setupCleanup?.(); } catch (e) { fail(e); }
    try { if (failure) logs?.stop(Error(failure)); }
    catch (e) { failure += '\nLOG_STOP: ' + String(e); }
    finally {
      // Logging errors cannot bypass owned-child termination or pipe draining.
      try { child.stdin?.destroy(); } catch (e) { fail(e); }
      for (const stream of child.stdio.slice(3)) stream?.destroy();
      child.stdout.resume(); child.stderr.resume();
      if (!exit && same(id)) child.kill('SIGTERM');
      if (!exit) await Promise.race([closed, delay(graceMs)]);
      if (!exit && same(id)) child.kill('SIGKILL');
      if (!exit) await Promise.race([closed, delay(closeMs)]);
      try { logs?.close(); } catch (e) { fail(e); }
    }
  }
  if (logs && exit && stdoutEOF && stderrEOF) {
    try { writerReceipt = await logs.done; } catch (e) { fail(e); }
  }
  const receipt = {writerReceipt, identity: id, exit, spawnError, stdoutEOF, stderrEOF,
    identityAbsent: !same(id), failure, counts: logs ? {...logs.sink.counts} : null};
  if (!exit || !stdoutEOF || !stderrEOF || !receipt.identityAbsent) {
    child.stdout.destroy(); child.stderr.destroy();
    receipt.cleanupFailure = 'CLOSE_EOF_OR_IDENTITY_UNPROVEN';
  }
  return receipt;
}
module.exports = {launch, identity, same};
