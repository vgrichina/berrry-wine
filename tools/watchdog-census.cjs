'use strict';

const fs = require('node:fs');
const path = require('node:path');
const a = require('node:assert/strict');
const {performance} = require('node:perf_hooks');

// Linux v6.12 include/linux/sched.h; kernel/fork.c sets this bit and
// fs/exec.c clears it. An inherited argv alone is NOT evidence of a fork.
const PF_FORKNOEXEC = 0x40;
// Linux v6.12 sched.h and sched/mm.h: memalloc_nofs_save/restore changes
// this filesystem-allocation scope bit without changing process identity.
const PF_MEMALLOC_NOFS = 0x00040000;
// Linux v6.12 sched.h and sched/mm.h: memalloc_noreclaim_save/restore
// similarly toggles PF_MEMALLOC within a memory-reclaim allocation scope.
const PF_MEMALLOC = 0x00000800;
// Linux v6.8 sched.h / kernel/exit.c: coredump_task_exit sets this
// before PF_EXITING and before the task ceases to be runnable. It is not
// an allocation scope and is NEVER masked out of a complete observation.
const PF_POSTCOREDUMP = 0x00000008;
const alive = x => !['Z', 'X', 'x'].includes(x.state);
const sameArgs = (x, y) => JSON.stringify(x) === JSON.stringify(y);
const looksLikeWatchdog = args => args.some(x => path.posix.basename(x) === 'work-watchdog.js');

function parseStat(raw, pid) {
  a(typeof raw === 'string', 'missing stat');
  const end = raw.lastIndexOf(')');
  a(end > 0 && raw.slice(0, raw.indexOf(' ')) === String(pid), 'invalid stat PID');
  const fields = raw.slice(end + 2).trim().split(/\s+/);
  a(fields.length >= 20 && /^[RSDZTtXxKWPIN]$/.test(fields[0]), 'invalid stat state');
  a(/^\d+$/.test(fields[1]) && /^\d+$/.test(fields[6]) && /^[1-9]\d*$/.test(fields[19]), 'invalid stat identity/flags');
  const parent = Number(fields[1]), flags = Number(fields[6]);
  a(Number.isSafeInteger(parent) && Number.isSafeInteger(flags) && flags <= 0xffffffff, 'invalid stat numbers');
  return {pid, state: fields[0], parent, flags, start: fields[19]};
}
function parseUID(raw) {
  a(typeof raw === 'string', 'missing status');
  const match = raw.match(/^Uid:\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*$/m);
  a(match, 'missing UID');
  const ids = match.slice(1).map(Number);
  a(ids.every(x => Number.isSafeInteger(x) && x >= 0), 'invalid process UIDs');
  return ids;
}
function parseArgs(raw) {
  a(typeof raw === 'string' && (raw === '' || raw.endsWith('\0')), 'invalid cmdline');
  return raw === '' ? [] : raw.slice(0, -1).split('\0');
}

// Read-only collection. Retain every attempted read, including errors, rather
// than filtering or asserting while collecting. Re-read identity around argv.
function collectProcesses({expected, tracked = [], proc = '/proc', io = fs}) {
  const raw = {version: 1, at: new Date().toISOString(), processIDs: [], processes: [], errors: []};
  let errors = raw.errors;
  const attempt = (target, key, fn) => {
    try { target[key] = fn(); }
    catch (e) { target[key] = null; errors.push({pid: target.pid ?? null, field: key, code: e.code || null, message: e.message}); }
  };
  attempt(raw, 'processIDs', () => io.readdirSync(proc).filter(x => /^\d+$/.test(x)).map(Number).sort((x, y) => x - y));
  const pids = [...new Set([...(raw.processIDs || []), expected.pid, ...tracked])];
  const readRow = pid => {
    const row = {pid};
    const file = name => path.join(proc, String(pid), name);
    attempt(row, 'stat', () => io.readFileSync(file('stat'), 'utf8'));
    attempt(row, 'status', () => io.readFileSync(file('status'), 'utf8'));
    attempt(row, 'cmdline', () => io.readFileSync(file('cmdline'), 'utf8'));
    // Kernel tasks have no CWD. Read it only for identities this gate needs.
    const relevant = pid === expected.pid || tracked.includes(pid) ||
      (typeof row.cmdline === 'string' && looksLikeWatchdog(row.cmdline.split('\0')));
    if (relevant) attempt(row, 'cwd', () => io.readlinkSync(file('cwd')));
    attempt(row, 'cmdlineAfter', () => io.readFileSync(file('cmdline'), 'utf8'));
    if (relevant) attempt(row, 'cwdAfter', () => io.readlinkSync(file('cwd')));
    attempt(row, 'statusAfter', () => io.readFileSync(file('status'), 'utf8'));
    attempt(row, 'statAfter', () => io.readFileSync(file('stat'), 'utf8'));
    return row;
  };
  for (const pid of pids) raw.processes.push(readRow(pid));
  const probeAbsence = pids => pids.map(pid => {
    try { return {pid, present: true, directory: io.lstatSync(path.join(proc, String(pid))).isDirectory()}; }
    catch (e) { return {pid, present: e.code === 'ENOENT' ? false : null, error: {code: e.code || null, message: e.message}}; }
  });
  if (raw.errors.length) {
    // procfs enumeration is not a process-lifetime snapshot. Preserve actual
    // directory probes and a second enumeration; ENOENT alone proves no exec.
    // https://docs.kernel.org/6.12/filesystems/proc.html
    raw.absenceProbes = probeAbsence([...new Set(raw.errors.map(x => x.pid).filter(Number.isSafeInteger))]);
  }
  attempt(raw, 'processIDsAfter', () => io.readdirSync(proc).filter(x => /^\d+$/.test(x)).map(Number).sort((x, y) => x - y));
  // A fresh decision boundary closes this scan, rather than demanding a scan
  // with no exits. Keep the original errors AND these new reads before the
  // caller records anything. Newly listed PIDs are never silently covered.
  const boundary = raw.boundary = {at: new Date().toISOString(), errors: []};
  errors = boundary.errors;
  boundary.watchdog = readRow(expected.pid);
  boundary.absenceProbes = probeAbsence([...new Set([
    ...raw.errors.map(x => x.pid).filter(Number.isSafeInteger),
    ...raw.processes.filter(row => !(raw.processIDsAfter || []).includes(row.pid)).map(row => row.pid)
  ])]);
  attempt(boundary, 'processIDs', () => io.readdirSync(proc).filter(x => /^\d+$/.test(x)).map(Number).sort((x, y) => x - y));
  boundary.completedAt = new Date().toISOString();
  return raw;
}

// Caller supplies a NEW path per observation. Failure to durably preserve raw
// data is itself a refusal; never overwrite a first-failure receipt.
function writeObservation(file, raw) {
  const fd = fs.openSync(file, 'wx', 0o600);
  try { fs.writeFileSync(fd, JSON.stringify(raw, null, 2) + '\n'); fs.fsyncSync(fd); }
  finally { fs.closeSync(fd); }
  const dir = fs.openSync(path.dirname(file), 'r');
  try { fs.fsyncSync(dir); } finally { fs.closeSync(dir); }
}

function decode(raw, resample) {
  a.equal(raw.version, 1, 'unknown observation version');
  a(Array.isArray(raw.errors) && raw.errors.length === 0, 'process collection error');
  a(Array.isArray(raw.processIDs) && Array.isArray(raw.processes), 'unknown process census');
  a(raw.processIDs.every(x => Number.isSafeInteger(x) && x > 0), 'invalid process list');
  a.equal(new Set(raw.processIDs).size, raw.processIDs.length, 'duplicate process list');
  const rows = raw.processes.map(row => {
    a(Number.isSafeInteger(row.pid) && row.pid > 0, 'invalid process PID');
    const x = parseStat(row.stat, row.pid), after = parseStat(row.statAfter, row.pid);
    for (const key of ['start', 'parent']) a.equal(after[key], x[key], 'process changed during collection: ' + key);
    // Keep both complete flag words in raw evidence. Only these documented
    // allocation scope bits may differ; PF_FORKNOEXEC and all others stay stable.
    const changedFlags = (after.flags ^ x.flags) & ~(PF_MEMALLOC_NOFS | PF_MEMALLOC);
    a(alive(x) === alive(after), 'process state changed during collection');
    const uids = parseUID(row.status);
    a.deepEqual(parseUID(row.statusAfter), uids, 'UID changed during collection');
    const args = parseArgs(row.cmdline);
    a.deepEqual(parseArgs(row.cmdlineAfter), args, 'argv changed during collection');
    if (changedFlags) {
      // Only the demonstrated one-way exit preparation of an unrelated row
      // can make this WHOLE scan incomplete. Validate every other row and the
      // fresh boundary before resampling; never use this row as current or as
      // inherited-fork/exec evidence. Boundary decoding remains strict.
      a(resample && row.pid !== resample.expected.pid && !resample.children.has(row.pid) &&
        x.parent !== resample.expected.pid && !(x.flags & PF_FORKNOEXEC) &&
        !looksLikeWatchdog(args) && alive(x) && alive(after) &&
        (after.flags ^ x.flags) === PF_POSTCOREDUMP && !(x.flags & PF_POSTCOREDUMP),
      'process changed during collection: flags');
      a.equal(row.cwdAfter, row.cwd, 'CWD changed during collection');
    }
    return {...after, uid: uids[0], uids, args, cwd: row.cwd, cwdAfter: row.cwdAfter,
      ...(changedFlags ? {incompleteTransition: true} : {})};
  });
  a.equal(new Set(rows.map(x => x.pid)).size, rows.length, 'duplicate process observation');
  a(raw.processIDs.every(pid => rows.some(x => x.pid === pid)), 'incomplete process census');
  a(rows.every(x => raw.processIDs.includes(x.pid)), 'unlisted process observation');
  return rows;
}
function authenticate(x, expected) {
  a(x && alive(x), 'registered watchdog missing/dead');
  a.equal(x.pid, expected.pid); a.equal(x.start, expected.start, 'watchdog start changed');
  a.equal(x.uid, expected.uid, 'watchdog UID changed');
  a(x.uids.every(uid => uid === expected.uid), 'watchdog mixed UIDs');
  a.equal(x.cwd, expected.root, 'watchdog CWD changed');
  a.equal(x.cwdAfter, expected.root, 'watchdog CWD changed during collection');
  a.deepEqual(x.args, expected.args, 'watchdog argv changed');
  a.equal(x.flags & PF_FORKNOEXEC, 0, 'registered watchdog has not execed');
}

// This validates a still-incomplete sample, NEVER acceptance or fork-transition
// credit by itself. Restrict it to the demonstrated all-six-reads-missing enumeration
// race with positive directory/list absence evidence. Partial reads, known
// forks, malformed data and every other I/O error still refuse immediately.
function enumerationRace(raw, expected, children) {
  a(Array.isArray(raw.errors) && raw.errors.length > 0, 'process collection error');
  a.equal(children.size, 0, 'process collection error while tracking fork');
  const fields = ['stat', 'status', 'cmdline', 'cmdlineAfter', 'statusAfter', 'statAfter'];
  const missing = new Set(raw.errors.map(x => x.pid));
  a(Array.isArray(raw.processes) && Array.isArray(raw.processIDs), 'process collection error: unknown census');
  a(raw.processIDs.every(x => Number.isSafeInteger(x) && x > 0) && new Set(raw.processIDs).size === raw.processIDs.length,
    'process collection error: invalid discovery');
  a(Array.isArray(raw.processIDsAfter) && raw.processIDsAfter.every(x => Number.isSafeInteger(x) && x > 0) &&
    new Set(raw.processIDsAfter).size === raw.processIDsAfter.length, 'process collection error: unknown second enumeration');
  a(Array.isArray(raw.absenceProbes) && raw.absenceProbes.length === missing.size, 'process collection error: missing absence probes');
  a(raw.processIDsAfter.includes(expected.pid), 'process collection error: registered identity loss');
  for (const pid of missing) {
    a(Number.isSafeInteger(pid) && pid > 0 && pid !== expected.pid, 'process collection error: registered identity loss');
    const errors = raw.errors.filter(x => x.pid === pid), rows = raw.processes.filter(x => x.pid === pid);
    a.equal(rows.length, 1, 'process collection error: missing/duplicate row');
    a.equal(errors.length, fields.length, 'process collection error: partial reads');
    a.deepEqual(errors.map(x => x.field).sort(), [...fields].sort(), 'process collection error: unknown fields');
    a(errors.every(x => x.code === 'ENOENT'), 'process collection error: non-ENOENT');
    a.deepEqual(Object.keys(rows[0]).sort(), ['pid', ...fields].sort(), 'process collection error: partial identity');
    a(fields.every(field => rows[0][field] === null), 'process collection error: partial identity');
    const probes = raw.absenceProbes.filter(x => x.pid === pid);
    a(probes.length === 1 && probes[0].present === false && probes[0].error?.code === 'ENOENT', 'process collection error: no directory absence');
    a(raw.processIDs.includes(pid) && !raw.processIDsAfter.includes(pid), 'process collection error: no enumeration race');
  }
  // Validate ALL other rows, including their discovery membership and bracketed
  // identities. No incomplete sample can hide a known duplicate or become the
  // source of inherited-child/exec evidence. Use the same resample context as
  // the no-error path: an eligible exit-preparation row invalidates this WHOLE
  // scan even when a different PID had all six reads fail with ENOENT.
  const rows = decode({...raw, errors: [], processIDs: raw.processIDs.filter(pid => !missing.has(pid)),
    processes: raw.processes.filter(row => !missing.has(row.pid))}, {expected, children});
  authenticate(rows.find(x => x.pid === expected.pid), expected);
  a(!rows.some(x => x.pid !== expected.pid && looksLikeWatchdog(x.args)), 'process collection error with watchdog candidate');
  return rows;
}

// procfs is not an atomic lifetime snapshot. A COMPLETE_CURRENT receipt means
// every PID in this fresh closing enumeration has a fully bracketed row in
// THIS scan, with a freshly authenticated watchdog. An unread row is resolved
// only by affirmative directory absence AND exclusion from both later lists.
// No facts are carried across scans and no missing identity gains exec credit.
function closeBoundary(raw, rows, expected, children) {
  authenticate(rows.find(x => x.pid === expected.pid), expected);
  const boundary = raw.boundary;
  a(boundary && Array.isArray(boundary.errors) && boundary.errors.length === 0, 'unknown/error decision boundary');
  a(typeof boundary.at === 'string' && boundary.at.length > 0 &&
    typeof boundary.completedAt === 'string' && boundary.completedAt.length > 0, 'unknown decision boundary timestamps');
  const ids = boundary.processIDs;
  a(Array.isArray(ids) && ids.every(pid => Number.isSafeInteger(pid) && pid > 0) && new Set(ids).size === ids.length,
    'invalid decision boundary enumeration');
  const after = raw.processIDsAfter;
  a(Array.isArray(after) && after.every(pid => Number.isSafeInteger(pid) && pid > 0) && new Set(after).size === after.length,
    'invalid second enumeration at boundary');
  const fresh = decode({version: 1, errors: [], processIDs: [expected.pid], processes: [boundary.watchdog]})[0];
  authenticate(fresh, expected);
  a.equal(fresh.parent, rows.find(x => x.pid === expected.pid).parent, 'watchdog parent changed at boundary');
  a(after.includes(expected.pid) && ids.includes(expected.pid), 'registered watchdog absent at boundary');
  const lost = rows.filter(row => !after.includes(row.pid) || !ids.includes(row.pid));
  for (const row of lost) {
    a(row.pid !== expected.pid && !children.has(row.pid) && !looksLikeWatchdog(row.args), 'known watchdog/tracked identity lost at boundary');
  }
  // A row lost only at the closing list has no earlier directory/list absence
  // proof. Do not resolve it or accept this scan. After validating all other
  // absence evidence, require a wholly new scan within the original bounds.
  const lateLoss = lost.some(row => after.includes(row.pid));
  const missing = [...new Set([...raw.errors.map(x => x.pid), ...lost.filter(row => !after.includes(row.pid)).map(row => row.pid)])];
  a(Array.isArray(boundary.absenceProbes) && boundary.absenceProbes.length === missing.length, 'missing boundary absence probes');
  for (const pid of missing) {
    const probes = boundary.absenceProbes.filter(x => x.pid === pid);
    a(probes.length === 1 && probes[0].present === false && probes[0].error?.code === 'ENOENT', 'no boundary directory absence');
    a(!after.includes(pid) && !ids.includes(pid), 'missing PID present at boundary');
  }
  if (lateLoss || ids.some(pid => !rows.some(row => row.pid === pid))) return null;
  return {status: 'COMPLETE_CURRENT', at: boundary.completedAt, processIDs: ids, absentPIDs: missing,
    watchdog: {pid: fresh.pid, start: fresh.start, uid: fresh.uid}};
}

// This is an observation gate only. It allocates no guest capability, changes
// no resource/count guard and sends no signals. Every call starts a NEW census;
// it cannot accept a child using an earlier call's transition evidence.
async function checkWatchdog({expected, record, deadline, maxWaitMs = 250,
  maxObservations = 10, intervalMs = 10, collect = collectProcesses,
  guard = () => {}, now = Date.now, monotonic = () => performance.now(),
  wait = ms => new Promise(resolve => setTimeout(resolve, ms))}) {
  a(expected && Number.isSafeInteger(expected.pid) && expected.pid > 0, 'registered PID required');
  a(typeof expected.start === 'string' && /^[1-9]\d*$/.test(expected.start), 'registered start required');
  a(Number.isSafeInteger(expected.uid) && expected.uid >= 0, 'registered UID required');
  a(typeof expected.root === 'string' && path.isAbsolute(expected.root) && path.resolve(expected.root) === expected.root, 'registered root required');
  a(Array.isArray(expected.args) && expected.args.length >= 2 && expected.args.every(x => typeof x === 'string') && looksLikeWatchdog(expected.args), 'registered argv required');
  a.equal(typeof record, 'function', 'durable raw recorder required');
  a(Number.isFinite(deadline), 'caller deadline required');
  a(Number.isInteger(maxWaitMs) && maxWaitMs >= 0 && maxWaitMs <= 1000, 'invalid observation bound');
  a(Number.isInteger(maxObservations) && maxObservations >= 1 && maxObservations <= 20, 'invalid observation count');
  a(Number.isInteger(intervalMs) && intervalMs >= 1 && intervalMs <= 100, 'invalid observation interval');
  const begun = monotonic(), children = new Map(), transitions = [];
  let parent;
  for (let index = 0; index < maxObservations; index++) {
    let raw;
    try { raw = await collect({expected, tracked: [...children.keys()]}); }
    catch (e) { raw = {version: 1, errors: [{field: 'collector', code: e.code || null, message: e.message}], processIDs: [], processes: []}; }
    // Detach from injected collectors/recorders. All process decisions follow
    // the awaited durable receipt, including collection errors and timeouts.
    const serialized = JSON.stringify(raw);
    await record(JSON.parse(serialized), index);
    raw = JSON.parse(serialized);
    a(now() < deadline && monotonic() - begun <= maxWaitMs, 'watchdog observation deadline');
    await guard();
    let rows, activeCensus;
    if (raw.errors?.length) {
      rows = enumerationRace(raw, expected, children);
    } else {
      rows = decode(raw, {expected, children});
    }
    const watchdog = rows.find(x => x.pid === expected.pid);
    authenticate(watchdog, expected);
    if (parent === undefined) parent = watchdog.parent;
    a.equal(watchdog.parent, parent, 'watchdog parent changed');
    // Only a separately evidenced COMPLETE boundary can resolve the raw
    // holes. A legacy/incomplete sample alone still only permits resampling.
    if (raw.boundary || !raw.errors?.length) activeCensus = closeBoundary(raw, rows, expected, children);
    if (rows.some(row => row.incompleteTransition)) activeCensus = null;
    if ((raw.errors?.length && !activeCensus) || (raw.boundary && !activeCensus)) {
      a.equal(children.size, 0, 'incomplete decision boundary while tracking fork');
      a(!rows.some(x => x.pid !== expected.pid && looksLikeWatchdog(x.args)), 'incomplete decision boundary with watchdog candidate');
      a(index + 1 < maxObservations && now() + intervalMs < deadline &&
        monotonic() - begun + intervalMs <= maxWaitMs, 'incomplete process census/timeout');
      await wait(intervalMs);
      await guard();
      a(now() < deadline && monotonic() - begun <= maxWaitMs, 'watchdog observation deadline');
      continue;
    }
    for (const child of children.values()) {
      const current = rows.find(x => x.pid === child.pid);
      a(current && alive(current), 'fork missing/dead before witnessed transition');
      for (const key of ['start', 'uid', 'parent']) a.equal(current[key], child[key], 'fork identity changed: ' + key);
      a(current.uids.every(uid => uid === expected.uid), 'fork mixed UIDs');
      a.equal(current.cwd, expected.root, 'fork CWD changed');
      a.equal(current.cwdAfter, expected.root, 'fork CWD changed during collection');
      if (current.flags & PF_FORKNOEXEC) {
        a(sameArgs(current.args, expected.args) && !child.resolved, 'inherited fork argv/flags changed');
      } else {
        a(current.args.length > 0 && !looksLikeWatchdog(current.args), 'execed duplicate watchdog');
        if (!child.resolved) transitions.push({pid: child.pid, start: child.start, uid: child.uid, parent: child.parent,
          inheritedObservation: child.index, execObservation: index, args: current.args});
        child.resolved = true;
      }
    }
    for (const candidate of rows.filter(x => looksLikeWatchdog(x.args) && x.pid !== expected.pid)) {
      a(alive(candidate), 'dead watchdog candidate');
      if (children.has(candidate.pid)) continue;
      a.equal(candidate.parent, expected.pid, 'second watchdog has no registered parent');
      a.equal(candidate.uid, expected.uid, 'fork UID mismatch');
      a(candidate.uids.every(uid => uid === expected.uid), 'fork mixed UIDs');
      a.equal(candidate.cwd, expected.root, 'fork CWD mismatch');
      a.equal(candidate.cwdAfter, expected.root, 'fork CWD changed during collection');
      a.deepEqual(candidate.args, expected.args, 'fork argv not inherited');
      a(candidate.flags & PF_FORKNOEXEC, 'genuine duplicate watchdog');
      a(BigInt(candidate.start) >= BigInt(expected.start), 'fork predates registered parent');
      children.set(candidate.pid, {...candidate, index, resolved: false});
    }
    if ([...children.values()].every(x => x.resolved)) {
      a(now() < deadline && monotonic() - begun <= maxWaitMs, 'watchdog observation deadline');
      return {pass: true, watchdogCount: 1, watchdog: {pid: watchdog.pid, start: watchdog.start, uid: watchdog.uid},
        observations: index + 1, transitions, signalsSent: 0, activeCensus};
    }
    a(index + 1 < maxObservations && now() + intervalMs < deadline &&
      monotonic() - begun + intervalMs <= maxWaitMs, 'unresolved watchdog fork/timeout');
    await wait(intervalMs);
  }
  a.fail('unresolved watchdog fork');
}

module.exports = {PF_FORKNOEXEC, PF_MEMALLOC_NOFS, PF_MEMALLOC, collectProcesses, writeObservation, checkWatchdog};
