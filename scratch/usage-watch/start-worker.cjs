#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const {Transform} = require('node:stream');
const {pipeline} = require('node:stream/promises');
const {digestRefs} = require('./stream-root-ref-digest.cjs');
const ROOT = path.resolve(__dirname, '../..');
// Worker registration is durable before worker exec.
const workerRegistry = require('../../ops/worker-registry.cjs');
const CODEX = '/opt/ascii-agent/node_modules/@openai/codex-linux-x64/vendor/x86_64-unknown-linux-musl/bin/codex';
const ROOT_THREAD = process.env.CODEX_THREAD_ID || '01a1fcf8-87f9-71b2-80bf-90448815bbfe';
const POLICY = `
You are a single-task worker, not the coordinator. Never spawn agents or Codex workers. Complete the assigned task, preserve evidence, release ownership and stop. Compaction is 200000 total-context tokens, not a task budget.
Follow the latest owner AGENTS.md and CLAUDE.md. Shared checkout /home/user/wine-assembly, branch main only. Read the last30 messageboard lines, append OWN before editing, preserve other owners and release your files. Explicit own-path commits only; focused tests and flock /tmp/wine-build.lock bash tools/build.sh before code commits, then immediate strict pull/push. No stash/reset/rebase/worktrees or force push.
Scripts are JavaScript only. Never add .py files, invoke Python from shell or JS, or expand tools/no-python-allowlist.json. Use the migrated .cjs controllers and tools/native-supervise.cjs, not retired ptrace/seccomp custody. New standalone regression tests must use test-*.js (CommonJS is valid): tools/test-tiers.js does not discover test-*.cjs. Helpers may use .cjs; verify the new test is discovered in its intended tier. Tracked tests must not read scratch/runs; run-dependent checks belong in that run. Never use Wine reference behavior; ask the owner for a real Windows VM run if a reference is needed.
Keep actual free disk on /home above1.5GB. Follow the latest owner fleet cap in the task and coordinator policy; never launch a worker below2.5GB available RAM (free -m). NO /dev/shm scratch at all. Use disk-backed task-owned /tmp or scratch/runs and clean owned temporary files on exit. Bound heavy subprocess concurrency. Evidence is ignored scratch/runs/<id>/, result.json last, exact Git plus relevant binary diffs and owned new-file patches. Git is the source archive: no source-tree snapshots, frame series, capture bundles or media copies; retain selected named screenshots and unique inputs/modules with recovery recipes. The author tests and publishes their change and affected original in the same task; no separate acceptance/publication task. A failed or UNKNOWN runtime closes that process scope: stop it and never contact its stale endpoints. A separate fresh ordinary investigation may run when explicitly authorized by the current task; report the earlier failure honestly. Automatic cybersecurity-risk filter rejections stop that work without retry, rephrasing or reassignment to bypass the filter. No public deployment. Stop owned test boxes only after retrieving and verifying unique evidence, with an independent finite watchdog; never act on unassigned boxes. Report final box ID/state/expiry/stop receipt, including null when none was created.
`;

function writeJSON(file, value) { fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n'); }
// Keep the launcher alive until its direct child is reaped, but bound a
// cancellation even when that child ignores the forwarded signal. Child.kill
// checks the ChildProcess exit state; never signal a remembered numeric PGID.
function cancellation(child, onCancel, auditFile, auditBinary) {
  let audit;
  let signalAudit = {status: 'UNKNOWN', source: 'Linux SA_SIGINFO', receiverPID: process.pid, reason: 'audit unavailable'};
  let timer;
  const forward = signal => {
    onCancel(new Error('launcher cancelled by ' + signal));
    if (child.exitCode === null && child.signalCode === null) {
      child.kill(signal);
      timer ||= setTimeout(() => {
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      }, 2000);
    }
    audit?.flush();
  };
  const term = () => forward('SIGTERM'), interrupt = () => forward('SIGINT');
  process.on('SIGTERM', term); process.on('SIGINT', interrupt);
  // Install only after Node owns both dispositions. Audit failure is passive.
  try { audit = require('../../tools/launcher-signal-audit.cjs').startAudit({file: auditFile, binary: auditBinary}); }
  catch (error) {
    try { fs.appendFileSync(auditFile, JSON.stringify({event: 'unknown', status: 'UNKNOWN', receiverPID: process.pid, reason: error.message}) + '\n', {mode: 0o600}); } catch {}
  }
  signalAudit = audit?.summary || signalAudit;
  const dispose = () => {
    audit?.dispose();
    clearTimeout(timer);
    process.removeListener('SIGTERM', term); process.removeListener('SIGINT', interrupt);
  };
  dispose.signalAudit = signalAudit;
  return dispose;
}
// Header discovery is bounded independently of total event-stream size.
function headerReader(onThread) {
  let pending = Buffer.alloc(0), scanned = 0, done = false;
  return chunk => {
    if (done) return;
    let offset = 0;
    while (offset < chunk.length && !done) {
      const newline = chunk.indexOf(10, offset);
      const stop = newline < 0 ? chunk.length : newline;
      const part = chunk.subarray(offset, stop);
      scanned += part.length + (newline < 0 ? 0 : 1);
      if (scanned > 1048576 || pending.length + part.length > 65536) throw new Error('event header limit');
      pending = Buffer.concat([pending, part]);
      if (newline < 0) break;
      let value;
      try { value = JSON.parse(pending.toString('utf8')); } catch {}
      pending = Buffer.alloc(0);
      if (value?.type === 'thread.started' && typeof value.thread_id === 'string' && /^[A-Za-z0-9-]{1,128}$/.test(value.thread_id)) {
        done = true; onThread(value.thread_id);
      }
      offset = newline + 1;
    }
  };
}
async function threadId(file) {
  if (!fs.existsSync(file)) return null;
  const input = fs.createReadStream(file, {highWaterMark: 8192});
  const source = file.endsWith('.gz') ? input.pipe(zlib.createGunzip()) : input;
  // pipe() does not forward source errors.
  if (source !== input) input.on('error', error => source.destroy(error));
  let id = null;
  const read = headerReader(value => { id = value; });
  try { for await (const chunk of source) { read(chunk); if (id) break; } if (!id) read(Buffer.from('\n')); }
  finally { source.destroy(); input.destroy(); }
  return id;
}
async function gzipWorker(codexBin, args, prompt, outputDirectory, errorFD, spawnWorker = cp.spawn) {
  const eventPath = path.join(outputDirectory, 'events.jsonl.gz');
  const fd = fs.openSync(eventPath, 'wx');
  const hash = crypto.createHash('sha256');
  let bytes = 0, workerId = null, failure, childClose, writerFinished = false, fsynced = false, writerFinishedAt = null, fsyncedAt = null;
  let child, cleanupTimer, writer, closed, streamed;
  const fail = error => {
    failure ||= error;
    if (child?.pid && child.exitCode === null && child.signalCode === null) {
      child.kill('SIGTERM');
      cleanupTimer ||= setTimeout(() => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); }, 2000);
    }
  };
  const readHeader = headerReader(id => {
    const metadata = path.join(outputDirectory, 'thread.json');
    // Publish the canonical thread.started identity while stdout is still live.
    const metaFD = fs.openSync(metadata + '.tmp', 'wx');
    try { fs.writeFileSync(metaFD, JSON.stringify({type: 'thread.started', thread_id: id}) + '\n'); fs.fsyncSync(metaFD); }
    finally { fs.closeSync(metaFD); }
    fs.renameSync(metadata + '.tmp', metadata);
    workerId = id;
  });
  const observer = new Transform({transform(chunk, encoding, callback) {
    try { bytes += chunk.length; hash.update(chunk); readHeader(chunk); callback(null, chunk); } catch (error) { callback(error); }
  }, flush(callback) {
    try {
      if (!workerId) readHeader(Buffer.from('\n'));
      if (!workerId) throw new Error('event stream missing canonical thread.started header');
      callback();
    } catch (error) { callback(error); }
  }});

  let disposeCancellation;
  try {
    writer = fs.createWriteStream(eventPath, {fd, autoClose: false, emitClose: false});
    writer.once('finish', () => { writerFinished = true; writerFinishedAt = new Date().toISOString(); });
    child = spawnWorker(codexBin, args, {cwd: ROOT, stdio: ['pipe', 'pipe', errorFD]});
    disposeCancellation = cancellation(child, error => { failure ||= error; }, path.join(outputDirectory, 'launcher-signals.jsonl'));
    closed = new Promise(resolve => {
      child.once('error', fail);
      child.once('close', (code, signal) => { childClose = {pid: child.pid ?? null, code, signal, closed: true, closedAt: new Date().toISOString()}; resolve(); });
    });
    child.stdin.on('error', error => { if (error.code !== 'EPIPE') fail(error); });
    streamed = pipeline(child.stdout, observer, zlib.createGzip(), writer).then(() => {
      fs.fsyncSync(fd); fsynced = true; fsyncedAt = new Date().toISOString();
    }).catch(fail);
    child.stdin.end(prompt);
    await Promise.all([closed, streamed]);
    if (child.registrationError) failure = new Error('worker registration: ' + child.registrationError);
    if (childClose.signal) failure ||= new Error('worker signal ' + childClose.signal);
  } catch (error) {
    fail(error);
    child?.stdout?.destroy(); observer.destroy(); writer?.destroy();
  }
  finally {
    await Promise.allSettled([closed, streamed].filter(Boolean));
    clearTimeout(cleanupTimer);
    disposeCancellation?.();
    try { fs.closeSync(fd); } catch (error) { if (!(error.code === 'EBADF' && writer?.destroyed)) failure ||= error; }
    if (failure) fs.rmSync(path.join(outputDirectory, 'thread.json.tmp'), {force: true});
  }
  return {
    exitCode: failure ? 1 : (Number.isInteger(childClose?.code) ? childClose.code : 1),
    ...(failure ? {launcherError: failure.message} : {}), workerId, childClose, workerArgs: args, launcherSignalAudit: disposeCancellation?.signalAudit || {status: 'UNKNOWN', reason: 'audit not installed'},
    eventLog: {path: eventPath, compression: 'gzip', uncompressedBytes: bytes, uncompressedSHA256: hash.digest('hex'), writerFinished, writerFinishedAt, fsynced, fsyncedAt, complete: !failure && writerFinished && fsynced && !!childClose?.closed}
  };
}
function queue(binary, args) {
  return new Promise(resolve => cp.execFile(binary, args, {cwd: ROOT, timeout: 30000, maxBuffer: 1048576}, (error, stdout, stderr) => resolve({exitCode: error ? (Number.isInteger(error.code) ? error.code : 1) : 0, stderr: String(stderr).slice(-1000), ...(error?.killed ? {timedOut: true} : {})})));
}
async function launchWorker(taskFile, outputDirectory, {codexBin = CODEX, refCommand, dedupFile = path.join(__dirname, 'completion-dedup.json'), rootThread = ROOT_THREAD, eventCompression = process.env.WINE_WORKER_EVENT_COMPRESSION || 'none', registrationGrant = process.env.WINE_WORKER_REGISTRATION_GRANT} = {}) {
  if (!['none', 'gzip'].includes(eventCompression)) throw new Error('WINE_WORKER_EVENT_COMPRESSION must be none or gzip');
  taskFile = path.resolve(taskFile); outputDirectory = path.resolve(outputDirectory);
  const grant = registrationGrant ? workerRegistry.claimGrant(registrationGrant, {root: ROOT, taskFile, outputDirectory}) : null;
  let actualCodex = codexBin === CODEX;
  try { actualCodex ||= fs.realpathSync(codexBin) === fs.realpathSync(CODEX); } catch {}
  if (actualCodex && !grant) throw new Error('Coordinator registration grant required before worker exec');
  const spawnWorker = grant ? (binary, args, options) => workerRegistry.spawnRegistered(binary, args, options, {grant}) : cp.spawn;
  const body = fs.readFileSync(taskFile, 'utf8');
  const legacySchedule = taskFile.replace(/\.[^.]*$/, '.runtime.json');
  if (fs.existsSync(legacySchedule)) throw new Error('Legacy runtime schedule present; retire its obsolete gates before dispatch');
  fs.mkdirSync(outputDirectory); // Existing outputs are immutable; never overwrite them.
  let exitCode = 1, stage = 'ref-digest', launcherError, streamedResult, launcherSignalAudit = {status: 'UNKNOWN', reason: 'audit not installed'};
  try {
    writeJSON(path.join(outputDirectory, 'root-ref-digest.json'), await digestRefs(refCommand));
    stage = 'worker';
    if (eventCompression === 'gzip') {
      const errorFD = fs.openSync(path.join(outputDirectory, 'stderr.log'), 'wx');
      try {
        const args = ['exec', '--profile', 'wine-worker', '-c', 'model_auto_compact_token_limit=200000', '-c', 'model_auto_compact_token_limit_scope="total"', '-m', 'gpt-6.1-sol', '-c', 'model_reasoning_effort="medium"', '--json', '--output-last-message', path.join(outputDirectory, 'final.txt'), '-'];
        streamedResult = await gzipWorker(codexBin, args, body + '\n' + POLICY, outputDirectory, errorFD, spawnWorker);
        exitCode = streamedResult.exitCode; launcherError = streamedResult.launcherError; launcherSignalAudit = streamedResult.launcherSignalAudit;
      } finally { fs.closeSync(errorFD); }
    } else {
    const eventFD = fs.openSync(path.join(outputDirectory, 'events.jsonl'), 'wx');
    const errorFD = fs.openSync(path.join(outputDirectory, 'stderr.log'), 'wx');
    try {
      exitCode = await new Promise(resolve => {
        const args = ['exec', '--profile', 'wine-worker', '-c', 'model_auto_compact_token_limit=200000', '-c', 'model_auto_compact_token_limit_scope="total"', '-m', 'gpt-6.1-sol', '-c', 'model_reasoning_effort="medium"', '--json', '--output-last-message', path.join(outputDirectory, 'final.txt'), '-'];
        const child = spawnWorker(codexBin, args, {cwd: ROOT, stdio: ['pipe', eventFD, errorFD]});
        let cancelled = false;
        const disposeCancellation = cancellation(child, error => { cancelled = true; launcherError ||= error.message; }, path.join(outputDirectory, 'launcher-signals.jsonl'));
        launcherSignalAudit = disposeCancellation.signalAudit;
        child.stdin.on('error', error => { if (error.code !== 'EPIPE') launcherError = error.message; });
        child.once('error', error => { launcherError = error.message; });
        child.once('close', (code, signal) => {
          disposeCancellation();
          if (child.registrationError) launcherError ||= 'worker registration: ' + child.registrationError;
          if (signal) launcherError ||= `worker signal ${signal}`;
          resolve(cancelled ? 1 : (Number.isInteger(code) ? code : 1));
        });
        child.stdin.end(body + '\n' + POLICY);
      });
    } finally { fs.closeSync(eventFD); fs.closeSync(errorFD); }
    }
  } catch (error) { launcherError = error.message; if (eventCompression === 'gzip') exitCode = 1; }
  writeJSON(path.join(outputDirectory, 'result.json'), {exitCode, taskFile, launcherSignalAudit, profile: 'wine-worker', autoCompact: 200000, ...(streamedResult ? {eventLog: streamedResult.eventLog, childClose: streamedResult.childClose, workerArgs: streamedResult.workerArgs} : {}), ...(launcherError ? {launcherError, stage} : {})});
  let workerId = streamedResult?.workerId || null;
  if (!workerId) { try { workerId = await threadId(path.join(outputDirectory, eventCompression === 'gzip' ? 'events.jsonl.gz' : 'events.jsonl')); } catch {} }
  const eventId = 'worker-completion:' + (workerId || path.basename(outputDirectory));
  let ledger = {};
  try { ledger = JSON.parse(fs.readFileSync(dedupFile, 'utf8')); } catch {}
  const entries = [...Object.values(ledger.processed || {}), ledger[eventId]].filter(value => value && typeof value === 'object');
  const processed = entries.some(entry => entry.eventId === eventId || (workerId && entry.workerId === workerId));
  let notification;
  if (processed) notification = {eventId, suppressed: true, reason: 'already-reviewed'};
  else {
    const message = `[Completion ID: ${eventId}] Worker completed its single assigned task. Review ${outputDirectory}/result.json and ${outputDirectory}/final.txt. Decide the next bounded assignment using a fresh worker; do not reuse this worker. If this exact completion ID was already processed, do not reread artifacts, dispatch, or send another status acknowledgment.`;
    notification = {eventId, ...await queue(codexBin, ['queue', '--thread', rootThread, '--message', message])};
  }
  writeJSON(path.join(outputDirectory, 'notification.json'), notification);
  return exitCode;
}
function assertWorkerLaunchAllowed({availableMB, liveCount, workerTarget = 2}) {
  if (!Number.isInteger(workerTarget) || workerTarget < 1 || workerTarget > 7) throw new Error('Invalid owner workerTarget');
  if (!Number.isInteger(liveCount) || liveCount < 0) throw new Error('Invalid live worker count');
  if (!Number.isFinite(availableMB) || availableMB < 2500) throw new Error('Owner RAM launch gate: available ' + availableMB + ' MB; require at least 2500 MB');
  if (liveCount >= workerTarget) throw new Error('Owner worker cap: ' + liveCount + ' workers already live; target ' + workerTarget);
}
module.exports = {cancellation, launchWorker, threadId, POLICY, assertWorkerLaunchAllowed};
if (require.main === module) {
  if (process.argv.length !== 4) { console.error('usage: start-worker.cjs TASK_FILE OUTPUT_DIRECTORY'); process.exitCode = 2; }
  else {
    try {
      const mem = cp.execFileSync('free', ['-m'], {encoding: 'utf8'}).split('\n').find(line => /^Mem:/.test(line));
      const availableMB = Number(mem?.trim().split(/\s+/).at(-1));
      const live = cp.execFileSync('ps', ['-eo', 'args='], {encoding: 'utf8'}).split('\n').filter(line => /^\S*\/bin\/codex exec /.test(line) && /--profile wine-worker(?: |$)/.test(line));
      const policyPath = path.join(__dirname, 'coordinator-worker-policy.json');
      const policy = fs.existsSync(policyPath) ? JSON.parse(fs.readFileSync(policyPath, 'utf8')) : {};
      assertWorkerLaunchAllowed({availableMB, liveCount: live.length, workerTarget: policy.workerTarget});
      launchWorker(process.argv[2], process.argv[3]).then(code => { process.exitCode = code; }, error => { console.error(error.message); process.exitCode = 1; });
    } catch (error) { console.error(error.message); process.exitCode = 1; }
  }
}
