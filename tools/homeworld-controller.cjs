'use strict';

const fs = require('fs');
const path = require('path');
const { startControlSession } = require('../test/control-session.js');
const { createInputCommandClient } = require('./control-input-command.cjs');
const { createQueue } = require('./homeworld-command-queue.cjs');

// Homeworld guest controls. The caller retains preparation, resource admission,
// slot custody and native-supervise ownership. No historical endpoints are read.
async function openHomeworldController({
  prepare, admit, verify, directory, guard, terminal = () => {},
  create = startControlSession, args = [], sessionOptions = {},
  timeoutMs = 60000, lifetimeMs = 30 * 60 * 1000, killGraceMs = 5000,
  maxCommands = 256, maxBytes = 262144, maxLineBytes = 4096,
  maxOutputBytes = 524288, outputTailBytes = 16384,
}) {
  for (const fn of [prepare, admit, verify, guard, terminal, create]) {
    if (typeof fn !== 'function') throw new TypeError('lifecycle hooks must be functions');
  }
  for (const n of [timeoutMs, lifetimeMs, killGraceMs, maxCommands, maxBytes,
    maxLineBytes, maxOutputBytes, outputTailBytes]) {
    if (!Number.isSafeInteger(n) || n < 1 || n > 2147483647) throw Error('positive bounded limits required');
  }
  // Boundary checks allocate nothing. Keep byte counts explicit for admission
  // guards that reject undefined rather than supplying a default themselves.
  const checkResources = (bytes = 0) => guard(bytes);
  const prepared = await prepare();
  await admit(prepared);
  let session, queue, closed, timer, killTimer, observed, active = false;
  let attachCount = 0, finished = false, finishPromise;
  const replies = new Map(), waiters = new Map();
  let fd, pollTimer;

  function stop() {
    active = false;
    if (!session || observed.close) return;
    session.child.kill('SIGTERM');
    if (!killTimer) killTimer = setTimeout(() => session.child.kill('SIGKILL'), killGraceMs);
  }
  function rejectWaiters(error) {
    for (const { reject } of waiters.values()) reject(error);
    waiters.clear();
  }
  function fail(error) {
    queue?.fail(error);
    rejectWaiters(error);
    stop();
  }
  function onOpened(s) {
    if (session) {
      if (s !== session) { const e = Error('different session in repeated attachment'); fail(e); throw e; }
      return queue;
    }
    session = s;
    observed = { pid: s.child.pid, close: null, stdoutEOF: false, stderrEOF: false };
    // Own asynchronous spawn faults before any stream/setup hook can throw.
    s.child.on('error', fail);
    // Reserve close and both EOF observations before constructing the queue.
    // These run independently of quit success and command/reply publication.
    closed = new Promise((resolve, reject) => s.child.once('close', (code, signal) => {
      observed.close = { code, signal };
      active = false;
      clearTimeout(timer); clearTimeout(killTimer); clearInterval(pollTimer);
      if (fd !== undefined) { fs.closeSync(fd); fd = undefined; }
      queue?.exit(code, signal);
      if (!observed.stdoutEOF || !observed.stderrEOF) {
        fail(Error('child closed without observed stdout/stderr EOF; completion UNKNOWN'));
      }
      rejectWaiters(Error(queue?.state().failure || 'session closed'));
      queueMicrotask(() => {
        try { terminal({ ...observed, queue: queue?.state() ?? null }); resolve({ ...observed }); }
        catch (e) { reject(e); }
      });
    }));
    closed.catch(() => {});
    function eof(stream) {
      observed[stream] = true;
      if (observed.stdoutEOF && observed.stderrEOF) queue?.eof();
    }
    s.child.stdout.once('end', () => eof('stdoutEOF'));
    s.child.stderr.once('end', () => eof('stderrEOF'));
    timer = setTimeout(() => fail(Error('controller runtime deadline; completion UNKNOWN')), lifetimeMs);
    const client = createInputCommandClient(s, { timeoutMs });
    const queueDirectory = path.join(directory, 'queue');
    checkResources(0); fs.mkdirSync(queueDirectory);
    const file = path.join(queueDirectory, 'commands.jsonl');
    fd = fs.openSync(file, 'wx+');
    const identity = fs.fstatSync(fd);
    let offset = 0, outputBytes = 0;
    queue = createQueue({ timeoutMs, maxCommands, maxBytes, maxLineBytes, guard: checkResources,
      stop() { rejectWaiters(Error(queue.state().failure)); stop(); },
      send(c) {
        if (Object.hasOwn(c, 'cmd')) return client.input(c);
        if (c.action === 'step') return client.step(c.n);
        return s.send(c);
      },
      publish(id, reply) {
        const target = path.join(queueDirectory, `reply-${id}.json`);
        const temporary = target + '.pending', data = JSON.stringify(reply);
        checkResources(Buffer.byteLength(data));
        if (fs.existsSync(target)) throw Error('stale reply exists');
        try {
          fs.writeFileSync(temporary, data, { flag: 'wx' });
          checkResources(0); fs.renameSync(temporary, target);
        } catch (e) { try { fs.unlinkSync(temporary); } catch {} throw e; }
        replies.set(id, reply.value);
        waiters.get(id)?.resolve(reply.value); waiters.delete(id);
      },
    });
    function poll() {
      if (!active || !queue.check()) return;
      try {
        const st = fs.statSync(file);
        if (st.ino !== identity.ino || st.dev !== identity.dev || st.size < offset) throw Error('queue replaced/truncated');
        if (st.size > maxBytes) throw Error('queue file byte limit');
        const b = Buffer.alloc(Math.min(4096, st.size - offset));
        if (b.length) { const n = fs.readSync(fd, b, 0, b.length, offset); offset += n; queue.feed(b.subarray(0, n)); }
      } catch (e) { fail(e); }
    }
    pollTimer = setInterval(poll, 25);
    for (const stream of [s.child.stdout, s.child.stderr]) {
      stream.on('data', chunk => {
        if (queue.state().failure) return;
        try {
          const bytes = Buffer.from(chunk);
          if (outputBytes + bytes.length > maxOutputBytes) throw Error('bounded output limit');
          checkResources(bytes.length); fs.appendFileSync(path.join(queueDirectory, 'ordinary.log'), bytes);
          outputBytes += bytes.length;
        } catch (e) { fail(e); }
      });
      stream.on('error', fail);
    }
    attachCount++;
    return queue;
  }
  function command(id, cmd) {
    if (!active || finished || !queue.check()) return Promise.reject(Error(queue?.state().failure || 'controller not active'));
    return new Promise((resolve, reject) => {
      if (waiters.has(id) || replies.has(id)) { fail(Error('duplicate id')); reject(Error('duplicate id')); return; }
      waiters.set(id, { resolve, reject });
      try { queue.feed(Buffer.from(JSON.stringify({ id, cmd }) + '\n')); }
      catch (e) { fail(e); }
    });
  }
  try {
    checkResources(10000); fs.mkdirSync(directory);
    const wire = path.join(directory, 'wire'); fs.mkdirSync(wire);
    const s = create(prepared?.args || args, { ...sessionOptions, ackTimeoutMs: timeoutMs,
      maxLineBytes, outputTailBytes, responseDirectory: wire });
    onOpened(s); // synchronous, adjacent to creation, before verification/input
    await Promise.race([
      Promise.resolve().then(() => verify(prepared)), // read-only launch-input verification
      closed.then(() => { throw Error('session closed during verification'); }),
    ]);
    if (!queue.check()) throw Error(queue.state().failure || 'session ended during verification');
    active = true;
    return {
      command, onOpened, state: () => queue.state(), observed,
      attachCount: () => attachCount, closed,
      finish() {
        if (finishPromise) return finishPromise;
        finishPromise = (async () => {
          try {
            if (queue.state().failure) throw Error(queue.state().failure);
            await command('controller_quit', { action: 'quit' });
          } finally {
            finished = true; active = false;
            if (queue.state().failure) stop();
            // A quit ACK is followed by actual close/EOF, not an immediate
            // signal racing a successful exit. Bound a child that ACKs but stays.
            const quitTimer = setTimeout(() => fail(Error('quit did not close child')), killGraceMs);
            try { await closed; } finally { clearTimeout(quitTimer); }
          }
          if (queue.state().failure) throw Error(queue.state().failure);
        })();
        return finishPromise;
      },
      async abort(error = Error('controller aborted; completion UNKNOWN')) { fail(error); await closed; },
    };
  } catch (e) {
    fail(e); if (closed) await closed; throw e;
  }
}

module.exports = { openHomeworldController };
