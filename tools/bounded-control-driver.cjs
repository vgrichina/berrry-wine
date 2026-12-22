'use strict';

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { PassThrough, Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { performance } = require('node:perf_hooks');
const { startControlSession } = require('../test/control-session.js');

// Own the whole controller lifetime, including failed output pipelines. Do not
// defer attaching rejection handlers until child.close: Node can exit first.
// A failed scope admits no further commands, even an attempted input release.
async function runControlled({ args, directory, command = process.execPath,
  spawnOptions = {}, timeoutMs = 120000, graceMs = 2000,
  ackTimeoutMs = 30000, maxReplyBytes = 8192, maxLogBytes = 1048576,
  reserve = () => {}, signal, naturalExit = false }, control) {
  for (const [name, value] of Object.entries({ timeoutMs, graceMs, ackTimeoutMs,
    maxReplyBytes, maxLogBytes })) {
    if (!Number.isSafeInteger(value) || value <= 0) throw new TypeError(name + ' must be positive finite integer');
  }
  if (timeoutMs > 2147483647 || graceMs > 1073741773)
    throw new TypeError('controller timers exceed Node timer range');
  if (typeof control !== 'function') throw new TypeError('control callback required');
  if (signal?.aborted) throw new Error('control scope cancelled before spawn');
  const deadline = performance.now() + timeoutMs;
  fs.mkdirSync(directory, { recursive: false });
  const session = startControlSession(args, { command, spawnOptions,
    ackTimeoutMs, outputTailBytes: 16384, maxLineBytes: maxReplyBytes });
  const child = session.child;
  const events = [{ event: 'spawn', at: Date.now(), pid: child.pid ?? null }];
  const note = (event, detail = {}) => events.push({ event, at: Date.now(), ...detail });
  let failure = null, closed = false, quit = false, killTimer, pipeTimer;
  const scope = new AbortController();
  let sending = false;
  let rejectFailure;
  const failed = new Promise((_, reject) => { rejectFailure = reject; });
  // The race below can finish before cleanup; keep failure observed throughout.
  failed.catch(() => {});
  const fail = error => {
    if (failure) return;
    failure = error instanceof Error ? error : Error(String(error));
    note('failure', { message: failure.message });
    scope.abort(failure);
    rejectFailure(failure);
    if (!closed) {
      note('termination-attempt', { signal: 'SIGTERM', sent: child.kill('SIGTERM') });
      killTimer = setTimeout(() => {
        if (!closed) note('termination-attempt', { signal: 'SIGKILL', sent: child.kill('SIGKILL') });
      }, graceMs);
      // An inherited writer can outlive the direct process. Bound the join;
      // forced pipe closure is explicitly NOT EOF. Run this driver inside
      // native-supervise so descendant cleanup remains with that owner.
      pipeTimer = setTimeout(() => {
        for (const name of ['stdout', 'stderr']) {
          if (!child[name].readableEnded) child[name].destroy();
        }
      }, graceMs * 2 + 100);
    }
  };
  const waited = new Promise(resolve => child.once('close', (code, signal) => {
    closed = true;
    note('child-close', { code, signal });
    clearTimeout(killTimer);
    resolve({ pid: child.pid ?? null, code, signal });
  }));
  child.once('exit', (code, signal) => note('child-exit', { code, signal }));
  child.once('error', fail);
  const drains = ['stdout', 'stderr'].map(name => {
    const source = child[name], tee = new PassThrough();
    const file = path.join(directory, name + '.gz');
    let bytes = 0;
    // Tee isolation matters: pipeline destroys its inputs on failure. Destroying
    // the child's pipe would lose the distinction between close and actual EOF.
    source.on('data', chunk => {
      bytes += chunk.length;
      if (bytes > maxLogBytes) { fail(Error(name + ' log input limit')); return; }
      if (!tee.destroyed && !tee.write(chunk)) source.pause();
    });
    tee.on('drain', () => source.resume());
    tee.once('close', () => source.resume());
    source.once('end', () => {
      note(name + '-eof');
      tee.end();
      if (!quit && !naturalExit) fail(Error(name + ' EOF before normal quit; completion UNKNOWN'));
    });
    source.once('close', () => {
      if (!source.readableEnded) tee.destroy(Error(name + ' closed without EOF'));
    });
    source.once('error', error => { tee.destroy(error); fail(error); });
    const charge = new Transform({ transform(chunk, encoding, callback) {
      try { reserve(chunk.length); callback(null, chunk); } catch (error) { callback(error); }
    } });
    return pipeline(tee, zlib.createGzip(), charge, fs.createWriteStream(file, { flags: 'wx' }))
      .then(() => {
        const fd = fs.openSync(file, 'r');
        try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
        note(name + '-gzip-finish-fsync');
        return { name, eof: source.readableEnded, gzipFinished: true, fsynced: true, bytes };
      }).catch(error => {
        fail(error);
        return { name, eof: source.readableEnded, gzipFinished: false, fsynced: false,
          bytes, error: error.stack };
      });
  });
  const timeout = setTimeout(() => fail(Error('controller total deadline; completion UNKNOWN')), timeoutMs);
  const cancelled = () => fail(Error('controller parent cancellation; completion UNKNOWN'));
  signal?.addEventListener('abort', cancelled, { once: true });
  const signalHandlers = new Map(['SIGTERM', 'SIGINT', 'SIGHUP'].map(name => [name, () => {
    note('incoming-signal', { signal: name, sender: null }); cancelled();
  }]));
  for (const [name, handler] of signalHandlers) process.on(name, handler);
  const send = async value => {
    if (performance.now() >= deadline) fail(Error('controller total deadline; completion UNKNOWN'));
    if (failure || closed || quit) throw failure || Error('control scope closed');
    if (sending) {
      const error = Error('control command already pending; completion UNKNOWN');
      fail(error); throw error;
    }
    // Serialize once before admission; caller getters cannot change the wire.
    const serialized = JSON.stringify(value);
    if (Buffer.byteLength(serialized) > maxReplyBytes) throw Error('control request size limit');
    if (performance.now() >= deadline) {
      const error = Error('controller total deadline; completion UNKNOWN');
      fail(error); throw error;
    }
    sending = true;
    try { return await Promise.race([session.send(JSON.parse(serialized)), failed]); }
    catch (error) { fail(error); throw error; }
    finally { sending = false; }
  };
  let value;
  try {
    value = await Promise.race([control({ send, child, output: session.output, signal: scope.signal }), failed]);
    if (performance.now() >= deadline) throw Error('controller total deadline; completion UNKNOWN');
    if (failure) throw failure;
    if (!naturalExit) {
      const reply = await send({ action: 'quit' });
      if (reply?.quitting !== true) throw Error('normal quit ACK missing');
      quit = true;
      child.stdin.end();
    }
    const close = await Promise.race([waited, failed]);
    if (close.code !== 0 || close.signal)
      throw Error(`child ${naturalExit ? 'process' : 'after quit'} exited ${close.code}, signal ${close.signal}`);
  } catch (error) { fail(error); }
  // Always join both the process and every output task, including failures.
  const close = await waited;
  const pipes = await Promise.all(drains);
  if (performance.now() >= deadline) fail(Error('controller total deadline; completion UNKNOWN'));
  clearTimeout(timeout);
  clearTimeout(killTimer);
  clearTimeout(pipeTimer);
  signal?.removeEventListener('abort', cancelled);
  for (const [name, handler] of signalHandlers) process.removeListener(name, handler);
  for (const pipe of pipes) pipe.eof = child[pipe.name].readableEnded;
  return { pass: !failure && (quit || naturalExit) && close.code === 0 && pipes.every(p => p.eof && p.gzipFinished && p.fsynced),
    error: failure?.stack ?? null, quitAcknowledged: naturalExit ? null : quit,
    completion: naturalExit ? 'process-exit' : 'control-quit', close, pipes,
    events, diagnosticTail: session.output(), value: value ?? null };
}

// For outer native-supervise/queue processes that have no control protocol.
function runJoined(options) {
  return runControlled({ ...options, naturalExit: true }, ({ child }) => new Promise(resolve => {
    child.once('close', () => resolve());
  }));
}

module.exports = { runControlled, runJoined };
