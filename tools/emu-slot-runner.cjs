#!/usr/bin/env node
'use strict';
// Linux flock locks belong to the shared open-file description. A short flock
// subprocess locks fd 3; our copy remains open until native cleanup finishes.
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const {monotonic, freeBytes} = require('./native-proc.cjs');
const LOCKS = [1, 2, 3].map(n => `/tmp/wine-emu-slot-${n}.lock`);
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

function weightFor(memoryMiB) {
  if (!Number.isFinite(memoryMiB) || memoryMiB <= 0) throw Error('positive memoryMiB required');
  return memoryMiB > 512 ? 2 : 1;
}
function guardDisk() {
  if (freeBytes('/home') < 6000000000) throw Error('/home below 6GB floor');
}
function trySlots(weight, locks = LOCKS) {
  if (![1, 2].includes(weight) || locks.length !== 3 || new Set(locks).size !== 3)
    throw Error('weight 1 or 2 and three distinct lock paths required');
  const combinations = weight === 1 ? [[0], [1], [2]] : [[0, 1], [0, 2], [1, 2]];
  for (const slots of combinations) {
    const fds = [];
    let complete = false;
    try {
      for (const slot of slots) {
        const fd = fs.openSync(locks[slot], 'a'); fds.push(fd);
        const r = cp.spawnSync('flock', ['-n', '-E', '75', '3'], {
          stdio: ['ignore', 'ignore', 'pipe', fd], timeout: 2000,
        });
        if (r.error || (r.status !== 0 && r.status !== 75))
          throw Error('flock failed: ' + (r.error?.message || r.stderr?.toString() || r.signal || r.status));
        if (r.status === 75) break;
        if (fds.length === slots.length) complete = true;
      }
      if (complete) return {slots: slots.map(n => n + 1), fds,
        release() { for (const fd of fds.splice(0)) fs.closeSync(fd); }};
    } finally {
      if (!complete) for (const fd of fds) fs.closeSync(fd);
    }
  }
  return null;
}

// locks is a private-directory seam for concurrent fake-child tests. The CLI
// never accepts a lock override. Callers must not use it for emulator routes.
async function withAdmission({memoryMiB, queueSeconds = 900, runtimeSeconds,
  signal, locks = LOCKS, pollMs = 100, diskGuard = guardDisk,
  acquire = trySlots}, enter) {
  const weight = weightFor(memoryMiB);
  if (!(queueSeconds > 0 && queueSeconds <= 900 && Number.isFinite(queueSeconds)) ||
      !(runtimeSeconds > 0 && runtimeSeconds <= 86400 && Number.isFinite(runtimeSeconds)) ||
      !(pollMs >= 1 && pollMs <= 1000)) throw Error('invalid finite queue/runtime/poll limits');
  if (typeof enter !== 'function') throw Error('admission callback required');
  const until = monotonic() + queueSeconds;
  let cancelled = null, allocation = null;
  const cancel = sig => { cancelled ||= sig; };
  const handlers = new Map(['SIGTERM', 'SIGINT', 'SIGHUP'].map(sig => [sig, () => cancel(sig)]));
  const abort = () => cancel('abort');
  for (const [sig, handler] of handlers) process.on(sig, handler);
  signal?.addEventListener('abort', abort);
  try {
    while (true) {
      if (cancelled || signal?.aborted) return {status: 'cancelled', exit: 130, slots: []};
      if (monotonic() >= until) return {status: 'queue-timeout', exit: 75, slots: []};
      diskGuard();
      allocation = acquire(weight, locks);
      if (allocation) break;
      await pause(Math.min(pollMs, Math.max(1, (until - monotonic()) * 1000)));
    }
    // Let pending OS cancellation callbacks run before the first guest spawn.
    await new Promise(resolve => setImmediate(resolve));
    if (cancelled || signal?.aborted) return {status: 'cancelled', exit: 130, slots: []};
    if (monotonic() >= until) return {status: 'queue-timeout', exit: 75, slots: []};
    diskGuard();
    return await enter({slots: [...allocation.slots], fds: [...allocation.fds], runtimeSeconds, signal});
  } finally {
    allocation?.release();
    for (const [sig, handler] of handlers) process.removeListener(sig, handler);
    signal?.removeEventListener('abort', abort);
  }
}

async function admitted(options) {
  const {run, command, runtimeSeconds, signal} = options;
  if (!Array.isArray(command) || !command.length || command.some(a => typeof a !== 'string'))
    throw Error('literal command vector required');
  return withAdmission(options, async allocation => {
    const native = require('./native-supervise.cjs');
    const now = Date.now() / 1000;
    // Native installs its own process signal handlers before returning its
    // promise. AbortSignal uses that same existing cancellation path.
    const onAbort = () => process.emit('SIGTERM', 'SIGTERM');
    signal?.addEventListener('abort', onAbort, {once: true});
    try {
      const receipt = await native.supervise(path.join(run, 'guest-native'), command, {
        deadline: now + runtimeSeconds, cleanup_deadline: now + runtimeSeconds + 8,
        grace: 1, disk: {path: '/home', minFreeBytes: 6000000000, pollMs: 100},
        // Descendants also inherit a copy, including if this holder is killed.
        stdio: ['inherit', 'inherit', 'inherit', ...allocation.fds],
      });
      return {status: 'closed', exit: native.exitStatus(receipt), slots: allocation.slots, receipt};
    } finally { signal?.removeEventListener('abort', onAbort); }
  });
}

async function main(argv) {
  const sep = argv.indexOf('--');
  const [mode, runArg, mem, queue, runtime] = argv.slice(0, sep);
  if (sep !== 5 || !['run', 'hold'].includes(mode))
    throw Error('usage: emu-slot-runner.cjs run RUN MEMORY_MIB QUEUE_SECONDS RUNTIME_SECONDS -- COMMAND [ARG...]');
  const opts = {run: path.resolve(runArg), memoryMiB: Number(mem), queueSeconds: Number(queue),
    runtimeSeconds: Number(runtime), command: argv.slice(sep + 1)};
  weightFor(opts.memoryMiB);
  if (!(opts.queueSeconds > 0 && opts.queueSeconds <= 900 && Number.isFinite(opts.queueSeconds)) ||
      !(opts.runtimeSeconds > 0 && opts.runtimeSeconds <= 86400 && Number.isFinite(opts.runtimeSeconds)))
    throw Error('invalid finite queue/runtime limits');
  guardDisk();
  const native = require('./native-supervise.cjs');
  if (mode === 'hold') {
    const result = await admitted(opts);
    guardDisk();
    fs.writeFileSync(path.join(opts.run, 'slot-close.json'), JSON.stringify(result, null, 2) + '\n', {flag: 'wx'});
    return result.exit;
  }
  const now = Date.now() / 1000;
  // The entire wait is detached and finite; leave the inner supervisor ample
  // cleanup time before the outer deadline. No guest is ever retried.
  const receipt = await native.supervise(path.join(opts.run, 'queue-native'),
    [process.execPath, __filename, 'hold', opts.run, mem, queue, runtime, '--', ...opts.command], {
      deadline: now + opts.queueSeconds + opts.runtimeSeconds + 15,
      cleanup_deadline: now + opts.queueSeconds + opts.runtimeSeconds + 30,
      grace: 10, disk: {path: '/home', minFreeBytes: 6000000000, pollMs: 100},
    });
  return native.exitStatus(receipt);
}
module.exports = {weightFor, trySlots, withAdmission, admitted, main};
if (require.main === module) main(process.argv.slice(2)).then(code => { process.exitCode = code; })
  .catch(e => { console.error('emu-slot-runner: ' + e.message); process.exitCode = 1; });
