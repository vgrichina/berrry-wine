'use strict';
// Small CLI launch boundary. Literal argv only; every caller output is reserved
// synchronously before native supervision can create a child. No stale recovery.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const native = require('./native-supervise.cjs');

async function runOwnedCommand({directory, command, outputs, sources = [], options, signal}, testIO = {}) {
  const rows = new Map();
  let first = null, nativeReceipt = null, join = null, joined = null, joinDeadline = null, removeAbort = () => {};
  let logsSynced = false, pipeTimer = null;
  const fail = e => { first ??= {message: String(e.message || e), code: e.code ?? null}; };
  const closeAll = () => {
    for (const row of rows.values()) if (row.fd !== null) {
      try { fs.closeSync(row.fd); } catch (e) { fail(e); }
      row.fd = null;
    }
  };
  function write(row, bytes, writer = fs.writeSync) {
    bytes = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
    for (let offset = 0; offset < bytes.length;) {
      const count = writer(row.fd, bytes.subarray(offset));
      if (!Number.isInteger(count) || count <= 0 || count > bytes.length - offset) throw Error('output made invalid write progress');
      offset += count;
    }
  }
  let pins;
  function reserveOutputs() {
    try {
      const claim = {fd: fs.openSync(path.join(directory, '.native-owned-command.claim'), 'wx', 0o600)};
      rows.set('claim', claim);
      write(claim, 'spent: every success or failure requires a fresh scope\n'); fs.fsyncSync(claim.fd);
      for (const [role, name] of Object.entries(outputs))
        rows.set(role, {fd: fs.openSync(path.join(directory, name), 'wx', 0o600)});
      // The supervisor owns its claim/receipt roles inside a fresh directory.
      // Never traverse or recover a preexisting native directory/symlink.
      fs.mkdirSync(path.join(directory, 'native'));
      write(rows.get('sourcePins'), JSON.stringify({sources: pins}) + '\n'); fs.fsyncSync(rows.get('sourcePins').fd);
    } catch (e) { closeAll(); throw e; }
  }
  try {
    if (!Array.isArray(command) || !command.length || command.some(a => typeof a !== 'string')) throw Error('literal command vector required');
    if (options?.onChild !== undefined || options?.stdio !== undefined) throw Error('launcher owns stdio and onChild');
    if (!path.isAbsolute(directory) || fs.realpathSync(directory) !== directory) throw Error('existing canonical absolute directory required (symlink ancestors refused)');
    const required = ['stdout', 'stderr', 'sourcePins', 'receipt'];
    if (!outputs || required.some(role => !Object.hasOwn(outputs, role) || typeof outputs[role] !== 'string'))
      throw Error('own stdout/stderr/sourcePins/receipt roles required');
    const names = new Set(['.native-owned-command.claim', 'native']);
    for (const [role, name] of Object.entries(outputs)) {
      if (role === 'claim') throw Error('reserved internal role: claim');
      if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(name)) throw Error('output role must be a direct basename: ' + role);
      if (names.has(name)) throw Error('duplicate output role path: ' + name);
      names.add(name);
      // Exclusive open below refuses every existing entry, including dangling
      // symlinks, without probing a symlink target.
    }
    pins = [...sources, __filename, require.resolve('./native-supervise.cjs')].map(file => {
      const bytes = fs.readFileSync(file);
      return {path: path.resolve(file), bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex')};
    });
    if (signal?.aborted) throw Error('caller cancellation before admission');
    // Admission boundary: ALL exclusive opens must complete before supervise.
    reserveOutputs();
  } catch (e) {
    closeAll(); throw e; // Partial files/claim remain spent; never delete/reuse.
  }
  try {
    try {
      nativeReceipt = await native.supervise(path.join(directory, 'native'), command, {...options,
        stdio: ['ignore', 'pipe', 'pipe'],
        onChild(child, stopOwned) {
          let actualExit = null;
          child.once('exit', (exit, signal) => { actualExit = {exit, signal}; });
          joined = new Promise(resolve => child.once('close', () => {
            join = {exit: actualExit?.exit ?? null, signal: actualExit?.signal ?? null,
              closed: true, stdoutEOF: child.stdout.readableEnded, stderrEOF: child.stderr.readableEnded};
            resolve();
          }));
          // The primary cleanup epoch bounds pipe joining too. Destruction at
          // that boundary records UNKNOWN EOF; it cannot qualify as a drain.
          joinDeadline = new Promise(resolve => {
            pipeTimer = setTimeout(() => {
              if (join) return;
              fail(Error('primary cleanup deadline before output close/EOF'));
              join = {exit: actualExit?.exit ?? null, signal: actualExit?.signal ?? null,
                closed: false, stdoutEOF: child.stdout.readableEnded, stderrEOF: child.stderr.readableEnded};
              child.stdout.destroy(); child.stderr.destroy(); resolve();
            }, Math.max(0, Math.min(2 ** 31 - 1, options.cleanup_deadline * 1000 - Date.now())));
          });
          for (const role of ['stdout', 'stderr']) {
            child[role].on('data', bytes => {
              if (first) return; // Keep draining to real EOF after failed logging.
              try { write(rows.get(role), bytes, testIO.write ?? fs.writeSync); }
              catch (e) { fail(e); stopOwned('output failure'); }
            });
            child[role].once('error', e => { fail(e); stopOwned('output stream failure'); });
          }
          const abort = () => { fail(Error('caller cancellation')); stopOwned('caller cancellation'); };
          signal?.addEventListener('abort', abort, {once: true});
          removeAbort = () => signal?.removeEventListener('abort', abort);
          if (signal?.aborted) abort();
        }});
    } catch (e) { fail(e); nativeReceipt = e.receipt ?? null; }
    if (joined) await Promise.race([joined, joinDeadline]);
    if (join && (!join.closed || !join.stdoutEOF || !join.stderrEOF)) fail(Error('close and both stream EOFs required'));
    // Native receipt is the supervisor's process-tree result. This separate
    // terminal receipt additionally requires close/EOF and fsynced caller logs.
    logsSynced = true;
    for (const [role, row] of rows) if (role !== 'receipt') {
      try { fs.fsyncSync(row.fd); } catch (e) { logsSynced = false; fail(e); }
    }
    const nativeSummary = nativeReceipt ? Object.fromEntries([
      'pid', 'startedAt', 'finishedAt', 'deadline', 'cleanupDeadline', 'exit', 'signal',
      'spawnError', 'terminated', 'targetScope',
    ].map(key => [key, nativeReceipt[key]])) : null;
    if (nativeSummary) nativeSummary.leaked = nativeReceipt.leaked === false ? false : true;
    const receipt = {version: 1, native: nativeSummary, join, logsSynced, failure: first};
    try {
      write(rows.get('receipt'), JSON.stringify(receipt) + '\n'); fs.fsyncSync(rows.get('receipt').fd);
      const dirFd = fs.openSync(directory, 'r');
      try { fs.fsyncSync(dirFd); } finally { fs.closeSync(dirFd); }
    } catch (e) {
      fail(e); receipt.failure = first;
      throw Object.assign(Error(first.message), {receipt, publicationError: String(e.message || e)});
    }
    if (first) throw Object.assign(Error(first.message), {receipt});
    return receipt;
  } finally { clearTimeout(pipeTimer); removeAbort(); closeAll(); }
}
module.exports = {runOwnedCommand};
