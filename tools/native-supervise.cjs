#!/usr/bin/env node
'use strict';
// L2 run supervisor: plain Node, no ptrace. Replaces the retired Linux kernel
// custody layer (tools/native_kernel_custody.py and its publication observers).
//
//   supervise(RUN, [cmd...], {deadline, cleanup_deadline, grace})
//        |
//        +-- spawn detached (own process group); on Linux, when permitted:
//        |     setpriv --pdeathsig KILL      supervisor dies -> run dies
//        |     unshare --pid --fork --kill-child   the run is its own PID
//        |       namespace: when its init dies the kernel kills every member,
//        |       including daemons that setsid() out of the process group
//        +-- poll the process table; remember every descendant (pid + start
//        |   token), so a setsid() escapee is still signalled by identity
//        +-- runtime deadline: TERM the group + known descendants, KILL after
//        |   `grace` seconds; also sweeps leftovers after a normal exit
//        +-- cleanup deadline: anything still alive is a hard failure
//        +-- RUN/receipt.json {command, startedAt, finishedAt, exit, signal,
//              level, deadline, cleanupDeadline, leaked:false|[pids], ...}
//
// Deadlines are epoch SECONDS (same as the Python supervise they replace).
// At pgid/pdeathsig levels, discovery is sampled: a child orphaned between
// polls can be missed once every pinned group member has exited. leaked:false
// covers tracked identities, not proof of complete tree discovery or pipe EOF.
// The direct child's exit code / signal is recorded. Not kept on purpose: the
// per-task kernel fork/exec/exit journal.
//
// Under the `pidns*` levels the command is PID 1 of its namespace, so the
// kernel only delivers TERM to it if it installed a TERM handler; KILL after
// `grace` is unconditional. Its descendants get TERM normally.
//
// CLI: node tools/native-supervise.cjs RUN DEADLINE CLEANUP_DEADLINE [--grace=S] -- cmd [args...]
// Exit status: the command's exit code, 128+signal when it was signalled,
// 1 when anything leaked or the supervisor failed, 2 on bad usage.
// Optional disk guard: --disk-path=/home --disk-min-free=1560000000
// [--disk-poll-ms=250]. API: disk: {path, minFreeBytes, pollMs, readFree}.
// readFree is a synchronous sampling seam for tests. The monitor lives in this
// supervisor, owns no helper process, and closes with the native scope. Its
// minimum is sampled, not a claim about space between samples. Catchable exits
// publish disk status in the fsynced terminal receipt; SIGKILL/host loss cannot.
// Receipts distinguish the receiver's OS identity from the detached targetScope,
// incoming-signal callbacks from terminationCause, and outgoing cleanup signals.
// Node does not expose sender siginfo; null siginfo never attributes a sender.
// Opt-in outgoing sends: --signal-audit=FILE, API signalAudit: FILE, or inherited
// NATIVE_SUPERVISE_SIGNAL_AUDIT=FILE. Append-only JSONL; no command/env capture.
// The selected path is forwarded to nested scopes through the child env.
// API signalAudit:null disables inherited auditing, including nested scopes.
// I/O errors go in receipt.
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process'), os = require('node:os');
const proc = require('./native-proc.cjs');
const {randomUUID} = require('node:crypto');

const LEVELS = ['pidns+pdeathsig', 'pidns', 'pdeathsig', 'pgid'];
const sleep = ms => new Promise(r => setTimeout(r, Math.max(0, ms)));

function probe(argv) {
  try { return cp.spawnSync(argv[0], argv.slice(1), {stdio: 'ignore', timeout: 5000}).status === 0; }
  catch { return false; }
}
let probed = null;
// Strongest isolation this host permits. Cached per process.
function availableLevel() {
  if (probed) return probed;
  if (process.platform !== 'linux') return (probed = 'pgid');
  const setpriv = probe(['setpriv', '--pdeathsig', 'KILL', 'true']);
  const unshare = ['unshare', '--pid', '--fork', '--kill-child', 'true'];
  if (setpriv && probe(['setpriv', '--pdeathsig', 'KILL', ...unshare])) return (probed = 'pidns+pdeathsig');
  if (probe(unshare)) return (probed = 'pidns');
  return (probed = setpriv ? 'pdeathsig' : 'pgid');
}
function wrap(level, command) {
  const ns = ['unshare', '--pid', '--fork', '--kill-child', '--'];
  const death = ['setpriv', '--pdeathsig', 'KILL', '--'];
  if (level === 'pidns+pdeathsig') return [...death, ...ns, ...command];
  if (level === 'pidns') return [...ns, ...command];
  if (level === 'pdeathsig') return [...death, ...command];
  return command;
}

// pid -> {ppid, pgid, state, token} for every visible process.
function table() {
  const rows = new Map();
  if (proc.linux) {
    for (const name of fs.readdirSync('/proc')) {
      if (!/^\d+$/.test(name)) continue;
      let s; try { s = fs.readFileSync(`/proc/${name}/stat`, 'utf8'); } catch { continue; }
      const f = s.slice(s.lastIndexOf(')') + 2).split(/\s+/);
      rows.set(Number(name), {ppid: Number(f[1]), pgid: Number(f[2]), sid: Number(f[3]), state: f[0], token: f[19]});
    }
    return rows;
  }
  const out = cp.execFileSync('ps', ['-A', '-o', 'pid=,ppid=,pgid=,stat=,lstart='], {encoding: 'utf8', maxBuffer: 1 << 26});
  for (const line of out.split('\n')) {
    const m = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\S+)\s+(.*\S)\s*$/.exec(line);
    if (m) rows.set(Number(m[1]), {ppid: Number(m[2]), pgid: Number(m[3]), state: m[4][0], token: m[5]});
  }
  return rows;
}
const dead = row => !row || row.state === 'Z' || row.state === 'X';

// Receiver identity is evidence, never authority for signalling. Missing OS
// observations stay explicit and must not prevent the existing cleanup path.
function receiverIdentity() {
  const identity = {pid: process.pid, observedAt: new Date().toISOString(),
    startToken: null, ppid: null, pgid: null, sid: null, bootId: null, errors: []};
  try {
    const row = table().get(process.pid);
    if (!row) throw Error('receiver absent from process table');
    Object.assign(identity, {startToken: row.token, ppid: row.ppid, pgid: row.pgid, sid: row.sid ?? null});
  } catch (e) { identity.errors.push(String(e.message || e)); }
  try { identity.bootId = proc.bootId(); }
  catch (e) { identity.errors.push(String(e.message || e)); }
  return identity;
}

function validCommand(command) {
  return Array.isArray(command) && command.length > 0 && command.every(a => typeof a === 'string');
}

async function supervise(run, command, {deadline, cleanup_deadline, grace = 5, level, stdio = 'inherit', env, cwd, pollMs, disk,
  signalAudit = process.env.NATIVE_SUPERVISE_SIGNAL_AUDIT, onChild} = {}) {
  if (!validCommand(command)) throw Error('literal command vector required');
  const startedSec = Date.now() / 1000;
  if (!(Number.isFinite(deadline) && Number.isFinite(cleanup_deadline) && startedSec < deadline && deadline < cleanup_deadline))
    throw Error('expired or invalid deadlines (epoch seconds; now < deadline < cleanup_deadline)');
  if (!(Number.isFinite(grace) && grace >= 0)) throw Error('grace must be a non-negative number of seconds');
  if (signalAudit != null && (typeof signalAudit !== 'string' || !signalAudit)) throw Error('signalAudit must be a nonempty file path');
  if (onChild !== undefined && typeof onChild !== 'function') throw Error('onChild must be a function');
  const lifecycleGeneration = randomUUID();
  const senderAudit = signalAudit == null ? null : {path: path.resolve(signalAudit), records: 0, failures: 0, firstError: null};
  let auditSequence = 0;
  // Only this production send site is audited. Append before the identity
  // recheck, then record the API result. Neither an attempt nor a successful
  // kill syscall proves which callback ran at the receiver. Audit I/O failure
  // must never suppress cancellation, disk/deadline termination or escalation.
  const audit = record => {
    if (!senderAudit) return;
    try {
      fs.appendFileSync(senderAudit.path, JSON.stringify({version: 1, at: new Date().toISOString(),
        site: 'native-supervise.signalTree', lifecycleGeneration, scope: run, ...record}) + '\n', {mode: 0o600});
      senderAudit.records++;
    } catch (e) {
      senderAudit.failures++;
      senderAudit.firstError ??= {code: e.code ?? null, message: String(e.message || e)};
    }
  };
  let diskState = null, diskTimer = null, diskStopped = false;
  if (disk) {
    if (typeof disk.path !== 'string' || !disk.path || !Number.isSafeInteger(disk.minFreeBytes) || disk.minFreeBytes < 0 ||
        !Number.isSafeInteger(disk.pollMs ?? 250) || (disk.pollMs ?? 250) < 1 || (disk.pollMs ?? 250) > 2 ** 31 - 1 ||
        (disk.readFree !== undefined && typeof disk.readFree !== 'function')) throw Error('invalid disk monitor options');
    diskState = {path: disk.path, minFreeBytes: disk.minFreeBytes, pollMs: disk.pollMs ?? 250,
      samples: 0, sampledMinimum: null, lastSample: null, trigger: null, failure: null, stoppedAt: null, terminationReason: null};
  }
  const stopDisk = why => {
    if (!diskState || diskStopped) return;
    diskStopped = true; clearInterval(diskTimer);
    diskState.stoppedAt = new Date().toISOString(); diskState.terminationReason = why;
  };
  run = path.resolve(run); fs.mkdirSync(run, {recursive: true});
  const receiptPath = path.join(run, 'receipt.json');
  const pendingReceipt = receiptPath + '.pending';
  // Unknown pending publication is spent too, including dangling symlinks.
  // Never recover another owner's scope by removing its files.
  for (const [file, label] of [[receiptPath, 'receipt'], [pendingReceipt, 'pending receipt']]) {
    try { fs.lstatSync(file); }
    catch (e) { if (e.code === 'ENOENT') continue; throw e; }
    throw Error(label + ' already exists: ' + file);
  }
  const available = availableLevel();
  level = level || process.env.NATIVE_SUPERVISE_LEVEL || available;
  if (!LEVELS.includes(level)) throw Error('unknown level ' + level);
  if (LEVELS.indexOf(level) < LEVELS.indexOf(available)) throw Error(`level ${level} not permitted here (best: ${available})`);
  pollMs = pollMs || (proc.linux ? 100 : 250);

  const startedAt = new Date().toISOString();
  const receiver = receiverIdentity();
  const argv = wrap(level, command);
  // Keep explicit API/CLI selection across nested supervisors, even with a
  // custom env. Resolve once before a possible child cwd change. Copy rather
  // than mutate caller/process env; null removes the inherited opt-in too.
  let childEnv = env;
  if (signalAudit !== undefined) {
    childEnv = {...(env ?? process.env)};
    if (senderAudit) childEnv.NATIVE_SUPERVISE_SIGNAL_AUDIT = senderAudit.path;
    else delete childEnv.NATIVE_SUPERVISE_SIGNAL_AUDIT;
  }
  // Reserve after option validation, before child creation. This persistent
  // claim is never unlinked: completion, spawn failure and abandoned owners
  // all spend the scope. A caller may precreate the enclosing run directory.
  const claimFd = fs.openSync(path.join(run, '.native-supervise.claim'), 'wx', 0o600);
  try {
    fs.writeFileSync(claimFd, JSON.stringify({lifecycleGeneration, receiver, startedAt}) + '\n');
    fs.fsyncSync(claimFd);
  } finally { fs.closeSync(claimFd); }
  const child = cp.spawn(argv[0], argv.slice(1), {detached: true, stdio, env: childEnv, cwd});
  const pgid = child.pid;
  const events = [];
  const note = (kind, extra = {}) => events.push({at: Date.now() / 1000, kind, ...extra});
  let status = null, spawnError = null, observerError = null;
  const exited = new Promise(resolve => {
    child.once('error', e => { spawnError = String(e && e.message || e); stopDisk('child spawn error'); resolve(); });
    child.once('exit', (code, signal) => { status = {exit: code, signal}; stopDisk('child exit'); resolve(); });
  });

  // Descendant tracking: pid -> start token, seeded with the group leader.
  const known = new Map();
  if (pgid) try { known.set(pgid, proc.token(pgid)); } catch {}
  // The run path joins this receipt to its caller's scope when retained there.
  // Neither this detached child nor a tool session number identifies a sender.
  const targetScope = {run, rootPid: pgid ?? null, rootStartToken: known.get(pgid) ?? null, pgid: pgid ?? null};
  const remember = rows => {
    // A numeric group ID can be reused after its last member exits, while a
    // remembered setsid escapee is still being cleaned up. Discover group
    // members only while an already pinned identity still anchors that group.
    const ownedGroup = [...known].some(([pid, token]) => {
      const row = rows.get(pid);
      return row && row.token === token && row.pgid === pgid;
    });
    for (const [pid, row] of rows) {
      if (pid === process.pid || known.has(pid)) continue;
      if (ownedGroup && row.pgid === pgid) { known.set(pid, row.token); continue; }
      for (let p = row.ppid, hops = 0; p > 1 && hops < 64; hops++) {
        const up = rows.get(p);
        if (known.has(p) && up && up.token === known.get(p)) { known.set(pid, row.token); break; }
        if (!up) break; p = up.ppid;
      }
    }
  };
  const survivors = () => {
    const rows = table(); remember(rows);
    const left = [];
    for (const [pid, token] of known) { const row = rows.get(pid); if (!dead(row) && row.token === token) left.push(pid); }
    return left.sort((a, b) => a - b);
  };
  const signalTree = sig => {
    const targets = survivors();
    // Observe only the caller and already-owned targets; no extra census.
    const observe = pid => {
      try { return {pid, observedAt: new Date().toISOString(), startToken: proc.token(pid),
        ppid: proc.parentPid(pid), pgid: proc.pgid(pid), sid: proc.sid(pid),
        state: proc.state(pid), bootId: receiver.bootId}; }
      catch (e) { return {pid, error: String(e.message || e), code: e.code ?? null}; }
    };
    const caller = senderAudit ? observe(process.pid) : null;
    // Never signal a bare numeric group: it may now belong to another scope.
    // Recheck each pinned identity immediately before signalling it.
    for (const pid of targets) {
      const attempt = ++auditSequence;
      audit({phase: 'attempt', attempt, caller, target: {pid, expectedStartToken: known.get(pid),
        observed: senderAudit ? observe(pid) : null, kind: 'process'},
        signal: sig, reason, cause: terminationCause});
      try {
        if (proc.token(pid) !== known.get(pid)) {
          audit({phase: 'result', attempt, outcome: 'skipped-identity-mismatch'}); continue;
        }
        if (pid === pgid && (child.exitCode !== null || child.signalCode !== null || spawnError)) {
          audit({phase: 'result', attempt, outcome: 'skipped-child-exited'}); continue;
        }
        const returned = pid === pgid ? child.kill(sig) : process.kill(pid, sig);
        audit({phase: 'result', attempt, outcome: 'returned', returned, delivery: 'unverified'});
      } catch (e) { audit({phase: 'result', attempt, outcome: 'threw', code: e.code ?? null, message: String(e.message || e)}); }
    }
    note('signal', {signal: sig, targets, cause: terminationCause});
    return targets;
  };

  // Cleanup must cancel an idle poll instead of waiting up to pollMs beyond
  // the cleanup deadline, even when the direct child has already exited.
  let polling = !!pgid, pollError = null, pollTimer = null, wakePoll = null;
  const poller = (async () => { while (polling) {
    try { remember(table()); } catch (e) { pollError = String(e); }
    await new Promise(resolve => { wakePoll = resolve; pollTimer = setTimeout(resolve, pollMs); });
    wakePoll = null;
  } })();

  let reason = null, terminationCause = null;
  let escalation = null;
  const beginTermination = (why, source, signal = null) => {
    reason = why; terminationCause = {source, signal};
    note('terminate', {reason: why, cause: terminationCause});
  };
  const terminate = (why, source, signal = null) => {
    if (reason) return; beginTermination(why, source, signal);
    stopDisk(why);
    signalTree('SIGTERM');
    const killAt = Math.min(Date.now() + grace * 1000, cleanup_deadline * 1000);
    escalation = setTimeout(() => signalTree('SIGKILL'), Math.max(0, killAt - Date.now()));
  };
  const deadlineTimer = setTimeout(() => terminate('deadline', 'runtime-deadline'), Math.min(2 ** 31 - 1, deadline * 1000 - Date.now()));
  const onSignal = sig => {
    // Node supplies the signal name, not siginfo (si_pid/si_uid/si_code).
    // Record every callback even if an earlier deadline/cleanup owns termination.
    note('incoming-signal', {signal: sig, receiver: receiverIdentity(), scope: run,
      siginfo: null, siginfoUnavailable: 'Node signal callbacks do not expose siginfo',
      priorTerminationReason: reason});
    terminate('supervisor ' + sig, 'incoming-signal', sig);
  };
  const sigs = ['SIGTERM', 'SIGINT', 'SIGHUP'];
  for (const s of sigs) process.on(s, onSignal);

  // Synchronous attachment only, after ownership and all termination handlers
  // exist, before yielding to child events. Observers use this same owned-tree
  // termination path; they never acquire independent signalling authority.
  if (onChild) {
    try { onChild(child, why => terminate(why, 'child-observer')); }
    catch (e) { observerError = String(e.message || e); terminate('child observer failure', 'child-observer'); }
  }

  if (diskState) {
    const sample = () => {
      if (diskStopped) return;
      try {
        const st = disk.readFree ? null : fs.statfsSync(disk.path);
        const free = disk.readFree ? disk.readFree() : Number(st.bavail) * Number(st.bsize);
        if (!Number.isSafeInteger(free) || free < 0) throw Error('invalid statfs observation');
        const observation = {at: new Date().toISOString(), free};
        diskState.samples++; diskState.lastSample = observation;
        diskState.sampledMinimum = Math.min(diskState.sampledMinimum ?? free, free);
        if (free <= disk.minFreeBytes) {
          diskState.trigger = observation; note('disk-trigger', observation);
          terminate('disk low space', 'disk-guard');
        }
      } catch (e) {
        diskState.failure = {at: new Date().toISOString(), message: String(e.message || e), code: e.code ?? null};
        note('disk-monitor-failure', diskState.failure); terminate('disk monitor failure', 'disk-guard');
      }
    };
    diskTimer = setInterval(sample, diskState.pollMs);
    sample();
  }

  let cleanupTimer;
  const cleanupReached = new Promise(r => { cleanupTimer = setTimeout(r, Math.min(2 ** 31 - 1, cleanup_deadline * 1000 - Date.now())); });
  await Promise.race([exited, cleanupReached]);
  // A cancellation delivered before the child exited can still be queued
  // behind the exit callback in the same poll (macOS reports child exit by
  // kqueue, not SIGCHLD order). Everything below up to removing the listeners
  // can finish in that callback's microtasks, which silently dropped it from
  // the receipt. Let already-delivered signal callbacks run first: a 0 ms
  // timer fires only after the rest of this poll phase. (setTimeout, not
  // setImmediate: test-native-supervise runs this file in a vm context that
  // provides only setTimeout/clearTimeout.)
  await sleep(0);
  if (status) note('exit', status);

  // The direct child is gone (or the cleanup deadline passed): sweep whatever
  // of the tree is left, TERM then KILL, bounded by the cleanup deadline.
  let leaked = [];
  try {
    let left = survivors();
    if (left.length) {
      if (!reason) {
        beginTermination(status ? 'sweep after exit' : 'cleanup deadline', status ? 'post-exit-cleanup' : 'cleanup-deadline');
        signalTree('SIGTERM');
      }
      const killAt = Math.min(Date.now() + grace * 1000, cleanup_deadline * 1000);
      while ((left = survivors()).length && Date.now() < killAt) await sleep(50);
      if (left.length) signalTree('SIGKILL');
      while ((left = survivors()).length && Date.now() < cleanup_deadline * 1000) await sleep(50);
    }
    leaked = left;
  } finally {
    stopDisk('cleanup deadline');
    polling = false; clearTimeout(pollTimer); if (wakePoll) wakePoll();
    clearTimeout(deadlineTimer); clearTimeout(escalation); clearTimeout(cleanupTimer);
    for (const s of sigs) process.removeListener(s, onSignal);
    await poller;
  }
  if (!status && !spawnError) { await Promise.race([exited, sleep(100)]); if (status) note('exit', status); }

  const receipt = {
    command, wrapped: argv, level, availableLevel: available,
    startedAt, finishedAt: new Date().toISOString(),
    deadline, cleanupDeadline: cleanup_deadline, grace,
    pid: pgid ?? null, exit: status ? status.exit : null, signal: status ? status.signal : null,
    spawnError, terminated: reason, terminationCause, receiver, targetScope, lifecycleGeneration, senderAudit,
    tracked: [...known.keys()].sort((a, b) => a - b),
    leaked: leaked.length ? leaked : false, pollError, events, platform: process.platform,
    disk: diskState,
    ...(observerError ? {observerError} : {}),
  };
  const receiptFd = fs.openSync(pendingReceipt, 'wx');
  try { fs.writeFileSync(receiptFd, JSON.stringify(receipt, null, 2) + '\n'); fs.fsyncSync(receiptFd); }
  finally { fs.closeSync(receiptFd); }
  // Atomic no-replace publication; rename would overwrite an existing receipt.
  // On collision leave both the unknown terminal file and our pending intact.
  fs.linkSync(pendingReceipt, receiptPath);
  fs.unlinkSync(pendingReceipt);
  const directoryFd = fs.openSync(run, 'r');
  try { fs.fsyncSync(directoryFd); } finally { fs.closeSync(directoryFd); }
  if (leaked.length) { const e = Error('processes survived the cleanup deadline: ' + leaked.join(',')); e.receipt = receipt; throw e; }
  if (spawnError) { const e = Error('spawn failed: ' + spawnError); e.receipt = receipt; throw e; }
  if (observerError) { const e = Error('child observer failed: ' + observerError); e.receipt = receipt; throw e; }
  return receipt;
}

const SIGNUM = os.constants.signals;
function exitStatus(receipt) {
  if (receipt.leaked || receipt.spawnError || receipt.disk?.trigger || receipt.disk?.failure) return 1;
  if (receipt.signal) return 128 + (SIGNUM[receipt.signal] || 0);
  return receipt.exit ?? 1;
}

async function main(argv) {
  const sep = argv.indexOf('--');
  if (sep < 0 || sep + 1 >= argv.length) {
    console.error('usage: node tools/native-supervise.cjs RUN DEADLINE CLEANUP_DEADLINE [--grace=S] [--level=L] [--signal-audit=FILE] -- cmd [args...]');
    return 2;
  }
  const head = argv.slice(0, sep), command = argv.slice(sep + 1);
  const opts = {}, pos = [];
  for (const a of head) {
    if (a.startsWith('--grace=')) opts.grace = Number(a.slice(8));
    else if (a.startsWith('--level=')) opts.level = a.slice(8);
    else if (a.startsWith('--disk-path=')) (opts.disk ??= {}).path = a.slice(12);
    else if (a.startsWith('--disk-min-free=')) (opts.disk ??= {}).minFreeBytes = Number(a.slice(16));
    else if (a.startsWith('--disk-poll-ms=')) (opts.disk ??= {}).pollMs = Number(a.slice(15));
    else if (a.startsWith('--signal-audit=')) opts.signalAudit = a.slice(15);
    else pos.push(a);
  }
  if (pos.length !== 3) { console.error('RUN DEADLINE CLEANUP_DEADLINE required'); return 2; }
  try {
    const receipt = await supervise(pos[0], command, {...opts, deadline: Number(pos[1]), cleanup_deadline: Number(pos[2])});
    return exitStatus(receipt);
  } catch (e) {
    console.error('native-supervise: ' + (e && e.message || e));
    return 1;
  }
}

module.exports = {supervise, availableLevel, exitStatus, LEVELS};
if (require.main === module) main(process.argv.slice(2)).then(code => { process.exitCode = code; });
