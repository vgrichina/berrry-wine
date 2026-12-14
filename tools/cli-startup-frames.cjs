'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { setTimeout: delay } = require('node:timers/promises');

// Compose an existing public control sender. No guest pacing, input, eval,
// retries or process ownership here. The owner must retire its writer on failure.
function createStartupFrames({ send, directory, deadline, signal, count = 40,
  intervalMs = 250, durationMs = 10000, maxFrameBytes = 1572864,
  maxBytes = 64 * 1024 * 1024, scopeError = () => null, onFrame }) {
  for (const [name, value, limit] of [['count', count, 48],
    ['intervalMs', intervalMs, 12000], ['durationMs', durationMs, 12000],
    ['maxFrameBytes', maxFrameBytes, 64 * 1024 * 1024],
    ['maxBytes', maxBytes, 64 * 1024 * 1024]]) {
    if (!Number.isSafeInteger(value) || value <= 0 || value > limit)
      throw new TypeError('invalid ' + name);
  }
  if (typeof send !== 'function' || (onFrame !== undefined && typeof onFrame !== 'function') || !Number.isFinite(deadline) || deadline <= Date.now() ||
      (count - 1) * intervalMs >= durationMs || count * maxFrameBytes > maxBytes)
    throw new TypeError('invalid sender, deadline or capture envelope');
  directory = path.resolve(directory);
  fs.mkdirSync(directory); // A fresh directory is the output ownership boundary.
  const owned = [], rows = [];
  let terminal = null, started = false, inFlight = false, bytes = 0;
  function fail(error) { terminal ||= error instanceof Error ? error : Error(String(error)); return terminal; }
  function check(end) {
    if (terminal) throw terminal;
    if (signal?.aborted) throw fail(Error('startup frames cancelled; in-flight completion UNKNOWN'));
    const error = scopeError();
    if (error) throw fail(error);
    if (Date.now() >= deadline || performance.now() >= end)
      throw fail(Error('startup frames fixed deadline; completion UNKNOWN'));
  }
  // Only unused reservations can be removed. An in-flight writer may still
  // complete after cancellation: retain its pathname until the owner joins it.
  function cleanup() {
    for (const file of owned) {
      if (file.requested || file.removed) continue;
      const st = fs.lstatSync(file.path);
      if (st.dev !== file.dev || st.ino !== file.ino || st.size !== 0)
        throw fail(Error('startup output reservation changed: ' + file.path));
      fs.unlinkSync(file.path); file.removed = true;
    }
  }
  try {
    for (let i = 0; i < count; i++) {
      const file = path.join(directory, `frame-${String(i).padStart(3, '0')}.png`);
      const fd = fs.openSync(file, 'wx');
      try { const st = fs.fstatSync(fd); owned.push({ path: file, dev: st.dev, ino: st.ino, requested: false }); }
      finally { fs.closeSync(fd); }
    }
  } catch (error) { cleanup(); throw error; }
  async function run() {
    if (started) throw Error('startup frames already started');
    started = true;
    const start = performance.now(), end = start + Math.min(durationMs, deadline - Date.now());
    let timer, abort;
    const stop = new Promise((_, reject) => {
      abort = () => reject(fail(Error('startup frames cancelled; in-flight completion UNKNOWN')));
      signal?.addEventListener('abort', abort, { once: true });
      timer = setTimeout(() => reject(fail(Error('startup frames fixed deadline; completion UNKNOWN'))), Math.max(1, end - performance.now()));
    });
    stop.catch(() => {});
    try {
      for (let slot = 0; slot < count; slot++) {
        check(end);
        const due = start + slot * intervalMs;
        if (performance.now() < due) await Promise.race([delay(due - performance.now()), stop]);
        check(end);
        // Skip elapsed cadence slots, never issue a catch-up burst.
        const actualSlot = Math.min(count - 1, Math.floor((performance.now() - start) / intervalMs));
        if (actualSlot > slot) {
          for (; slot < actualSlot; slot++) rows.push({ slot, status: 'missed', reason: 'previous reply or host scheduling exceeded cadence' });
        }
        const file = owned[slot];
        const st = fs.lstatSync(file.path);
        if (st.dev !== file.dev || st.ino !== file.ino || st.size !== 0)
          throw Error('startup output reservation changed: ' + file.path);
        check(end);
        const row = { slot, status: 'requested', path: file.path, scheduledMs: slot * intervalMs,
          requestMs: performance.now() - start, requestedAt: new Date().toISOString() };
        rows.push(row); file.requested = true; inFlight = true;
        const pending = Promise.resolve().then(() => { check(end); return send({ action: 'png', path: file.path }); });
        // Always observe late settlements, without admitting further requests.
        pending.then(reply => {
          row.receivedAt = new Date().toISOString(); row.receiveMs = performance.now() - start;
          row.reply = reply; row.late = !!terminal;
        }, error => { row.replyError = String(error); }).finally(() => { inFlight = false; });
        const reply = await Promise.race([pending, stop]);
        check(end);
        const value = reply?.value ?? reply;
        if (reply?.ok === false || !Number.isSafeInteger(value?.batch) || value.path !== file.path || value.frozen !== false)
          throw Error('invalid running public PNG receipt');
        const info = fs.lstatSync(file.path, { bigint: true });
        if (!info.isFile() || info.dev !== BigInt(file.dev) || info.ino !== BigInt(file.ino))
          throw Error('startup capture output replaced');
        const size = Number(info.size);
        if (size <= 0 || size > maxFrameBytes || bytes + size > maxBytes || value.bytes !== size)
          throw Error('startup capture byte envelope or receipt mismatch');
        const fd = fs.openSync(file.path, 'r');
        try {
          const signature = Buffer.alloc(8); fs.readSync(fd, signature, 0, 8, 0);
          if (!signature.equals(Buffer.from([137,80,78,71,13,10,26,10]))) throw Error('startup capture is not PNG');
        } finally { fs.closeSync(fd); }
        bytes += size;
        Object.assign(row, { status: 'captured', captureBatch: value.batch, fileMtimeNs: String(info.mtimeNs), bytes: size });
        // The caller can inspect a validated frame serially before the next
        // capture. Only an explicit true requests successful early completion.
        if (onFrame) {
          const stopped = await Promise.race([Promise.resolve().then(() => { check(end); return onFrame(Object.freeze({ ...row })); }), stop]);
          check(end);
          if (stopped === true)
            return { pass: true, stopped: true, rows, bytes, elapsedMs: performance.now() - start };
        }
      }
      check(end);
      return { pass: true, rows, bytes, elapsedMs: performance.now() - start };
    } catch (error) {
      fail(error);
      return { pass: false, error: terminal.message, rows, bytes, elapsedMs: performance.now() - start };
    } finally {
      clearTimeout(timer); signal?.removeEventListener('abort', abort); cleanup();
    }
  }
  return { run, cleanup, get terminal() { return terminal; }, get inFlight() { return inFlight; } };
}

module.exports = { createStartupFrames };
