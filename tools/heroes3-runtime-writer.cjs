'use strict';
// Run-local disk sink. No stream queue, text decoder, game launch, or input.
const fs = require('node:fs');
const path = require('node:path');
const {finished} = require('node:stream/promises');
function writer(root, options = {}) {
  const {logLimit = 512 * 1024, journalLimit = 256 * 1024,
    guard = liveGuard, io = fs} = options;
  const counts = {stdout: 0, stderr: 0, commands: 0, acks: 0};
  const fds = new Map();
  let failure = null, closed = false;
  root = path.resolve(root);
  // Only a new output directory is accepted: never truncate old evidence.
  guard(4096); // explicit directory allocation, before creating anything
  fs.mkdirSync(root);
  const fail = e => { failure ||= e; return failure; };
  function append(kind, data, durable = false) {
    if (failure) throw failure;
    if (closed) throw Error('WRITER_CLOSED');
    if (!Object.hasOwn(counts, kind)) throw Error('UNKNOWN_WRITER');
    const b = Buffer.isBuffer(data) ? data : Buffer.from(data);
    try {
      const log = kind === 'stdout' || kind === 'stderr';
      const used = log ? counts.stdout + counts.stderr : counts.commands + counts.acks;
      if (used + b.length > (log ? logLimit : journalLimit))
        throw Error(log ? 'LOG_CAP_BEFORE_APPEND' : 'JOURNAL_CAP_BEFORE_APPEND');
      guard(b.length);
      if (!fds.has(kind)) fds.set(kind, io.openSync(path.join(root,
        kind + (log ? '.log' : '.jsonl')), 'wx'));
      const fd = fds.get(kind);
      // Account immediately, including short writes. A later error latches the
      // scope and never retries this chunk or resolves an ACK as durable.
      let offset = 0;
      while (offset < b.length) {
        const n = io.writeSync(fd, b, offset, b.length - offset);
        if (!Number.isInteger(n) || n <= 0 || n > b.length - offset)
          throw Error('INVALID_WRITE_COUNT');
        counts[kind] += n;
        offset += n;
      }
      if (durable) io.fsyncSync(fd);
    } catch (e) { throw fail(e); }
  }
  function close() {
    if (closed) return;
    closed = true;
    for (const fd of fds.values()) {
      try { io.fsyncSync(fd); } catch (e) { fail(e); }
      try { io.closeSync(fd); } catch (e) { fail(e); }
    }
    fds.clear();
  }
  return {append, close, fail, counts, get failure() { return failure; },
    get closed() { return closed; }};
}
function liveGuard(n, closure = false) { return require('./cap.cjs').guard(n, closure);
}
function terminal(root, receipt, guard = liveGuard) {
  const b = Buffer.from(JSON.stringify(receipt) + '\n');
  if (b.length > 4096) throw Error('TERMINAL_RESERVE_LIMIT');
  // Separate 4KB of the 2MB closure reserve; normal failure stays sticky.
  guard(b.length, true);
  const fd = fs.openSync(path.join(root, 'terminal.json'), 'wx');
  try {
    let offset = 0;
    while (offset < b.length) {
      const n = fs.writeSync(fd, b, offset, b.length - offset);
      if (n <= 0) throw Error('TERMINAL_SHORT_WRITE');
      offset += n;
    }
    fs.fsyncSync(fd);
  } finally { fs.closeSync(fd); }
}
function attach(child, root, options = {}) {
  // Contract: ignored stdin is null; piped stdin is a Writable. Neither owns
  // process cleanup: the launcher always terminates its child in finally.
  const sink = writer(root, options);
  let stopped = false, stdoutEOF = false, stderrEOF = false;
  child.stdout.once('end', () => { stdoutEOF = true; });
  child.stderr.once('end', () => { stderrEOF = true; });
  const closed = new Promise(resolve => child.once('close', (code, signal) => resolve({code, signal})));
  function stop(e) {
    sink.fail(e);
    if (stopped) return;
    stopped = true;
    try { child.stdin?.destroy(); }
    finally {
      try { options.onFailure?.(e); }
      finally {
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
      }
    }
  }
  for (const kind of ['stdout', 'stderr']) {
    child[kind].on('data', b => {
      if (stopped) return; // still drain, never retry a refused append
      try { sink.append(kind, b); } catch (e) { stop(e); }
    });
    child[kind].on('error', stop);
  }
  // Keep the controller's existing done/terminal contract as well as the
  // launcher's independent lifecycle observation. Never turn close into EOF.
  const streams = [child.stdout, child.stderr].map(s => finished(s).catch(stop));
  const done = Promise.all([closed, ...streams]).then(([exit]) => {
    sink.close();
    const receipt = {...exit, stdoutEOF, stderrEOF, counts: {...sink.counts},
      failure: sink.failure ? String(sink.failure.message) : null};
    try { terminal(root, receipt, options.guard); }
    catch (e) { receipt.terminalError = String(e.message); }
    return receipt;
  });
  return {sink, stop, done, close: () => sink.close()};
}
module.exports = {writer, attach, liveGuard, terminal};
