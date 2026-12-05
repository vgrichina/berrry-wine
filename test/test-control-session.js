#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const { EventEmitter } = require('events');
const { startControlSession } = require('./control-session');

// Execute the production client with authored streams and a monotonic fake
// clock. No guest, sockets, real-time measurements or retained-run inputs.
function fixture() {
  let now = 0;
  let nextTimer = 1;
  let spawns = 0;
  const timers = new Map();
  const writes = [];
  const child = new EventEmitter();
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  child.stdin = new EventEmitter();
  child.exitCode = child.signalCode = null;
  child.stdin.write = (line, callback) => { writes.push(JSON.parse(line)); callback(); };
  let ends = 0;
  let kills = 0;
  child.stdin.end = () => { ends++; };
  child.kill = () => { kills++; };
  const context = {
    module: { exports: {} }, process, Buffer,
    require(name) {
      if (name === 'child_process') return { spawn: () => { spawns++; return child; } };
      if (name === 'perf_hooks') return { performance: { now: () => now } };
      if (name === 'string_decoder') return require(name);
      throw new Error(`unexpected fixture import ${name}`);
    },
    setTimeout(callback, delay) {
      const id = nextTimer++;
      timers.set(id, { callback, at: now + delay });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('./control-session'), 'utf8'), context);
  return {
    start: options => context.module.exports.startControlSession([], options),
    child, writes, timers,
    spawns: () => spawns, ends: () => ends, kills: () => kills,
    advance(ms, dispatch = true) {
      const target = now + ms;
      while (dispatch) {
        const due = [...timers].filter(([, timer]) => timer.at <= target)
          .sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        now = due[1].at;
        timers.delete(due[0]);
        due[1].callback();
      }
      now = target;
    },
    reply(id, value = 'ok', ok = true) {
      child.stdout.emit('data', '[ctl] ' + JSON.stringify({ id, ok, value, error: 'fixture rejection' }) + '\n');
    },
    close(code = 0) { child.exitCode = code; child.emit('close', code, null); },
  };
}

async function bufferTests() {
  const invalid = fixture();
  for (const name of ['outputTailBytes', 'maxLineBytes']) {
    for (const value of [0, -1, NaN, Infinity, 1.5, '8', null, 1n]) {
      assert.throws(() => invalid.start({ [name]: value }), /positive safe integer/);
    }
  }
  assert.equal(invalid.spawns(), 0);
  const f = fixture(), s = f.start({ outputTailBytes: 16, maxLineBytes: 128 });
  const ack = s.send('ping');
  // Tiny chunks exercise repeated framing and diagnostic eviction while a
  // request is pending. Split every UTF8 code point and the reply itself.
  for (let i = 0; i < 1000; i++) {
    for (const byte of Buffer.from('noise 🌊\n')) f.child.stdout.emit('data', Buffer.from([byte]));
    assert(Buffer.byteLength(s.output()) <= 16);
    assert(!s.output().includes('\ufffd'));
  }
  for (const byte of Buffer.from('[ctl] {"id":"ctl-1","ok":true,"value":"浮標🌊"}\r\n')) {
    f.child.stdout.emit('data', Buffer.from([byte]));
  }
  assert.equal(await ack, '浮標🌊', 'tail eviction must not truncate control replies');
  for (const byte of Buffer.from('stderr é🌊')) f.child.stderr.emit('data', Buffer.from([byte]));
  assert(s.output().endsWith('stderr é🌊'));
  assert(!s.output().includes('\ufffd'));
  assert(Buffer.byteLength(s.output()) <= 16);
  f.child.stdout.emit('end'); f.child.stderr.emit('end'); f.close();
  await s.exited;

  for (const protocol of [false, true]) {
    const f = fixture(), s = f.start({ outputTailBytes: 8, maxLineBytes: 32 });
    const failed = assert.rejects(s.send('waiting'), {code: 'CONTROL_LINE_TOO_LONG'});
    const prefix = protocol ? '[ctl] ' : '';
    for (const c of prefix + 'x'.repeat(32 - prefix.length)) f.child.stdout.emit('data', Buffer.from(c));
    assert.equal(f.kills(), 0, 'exact byte boundary accepted');
    f.child.stdout.emit('data', Buffer.from('é')); // Byte count, not character count.
    await failed;
    f.reply('ctl-1', 'late');
    f.child.stdout.emit('error', new Error('later pipe error'));
    f.child.stderr.emit('error', new Error('another pipe error'));
    await assert.rejects(s.send('later'), {code: 'CONTROL_LINE_TOO_LONG'});
    assert.equal(f.writes.length, 1);
    assert.equal(f.kills(), 1, 'terminate scope once');
    f.close(1); await s.exited;
  }
  for (const event of ['end', 'error']) {
    const f = fixture(), s = f.start({ outputTailBytes: 16, maxLineBytes: 128 });
    const failed = assert.rejects(s.send('partial'), /exited before replying|broken pipe/);
    f.child.stdout.emit('data', Buffer.from('[ctl] {"id":"ctl-1"'));
    if (event === 'error') f.child.stdout.emit('error', new Error('broken pipe'));
    else f.child.stdout.emit('end');
    f.close(1); await failed; await s.exited;
    await assert.rejects(s.send('later'), /exited before replying|broken pipe/);
    assert.equal(f.writes.length, 1);
    assert.equal(f.kills(), event === 'error' ? 1 : 0);
  }
  // Omitted bounds retain full diagnostic output and large reply support.
  const legacy = fixture(), unbounded = legacy.start();
  const full = unbounded.send('large');
  legacy.child.stdout.emit('data', 'd'.repeat(20000) + '\n');
  legacy.reply('ctl-1', 'v'.repeat(20000));
  assert.equal((await full).length, 20000);
  assert(unbounded.output().startsWith('d'.repeat(20000)));
  legacy.close(); await unbounded.exited;
  console.log('PASS opt-in byte tails, tiny chunks, split UTF8, ACK retention, line refusal, EOF/error and terminal admission');
}

async function deadlineTests() {
  const invalid = fixture();
  for (const ackTimeoutMs of [null, 0, -1, NaN, Infinity, -Infinity, '100', true, {}, 1n]) {
    assert.throws(() => invalid.start({ ackTimeoutMs }), /ackTimeoutMs.*positive finite/);
  }
  assert.strictEqual(invalid.spawns(), 0, 'invalid configuration must not spawn');
  assert.strictEqual(invalid.timers.size, 0);

  const normal = fixture();
  const s = normal.start({ ackTimeoutMs: 100, idPrefix: 'ack-' });
  const first = s.send('ping');
  const second = s.step(7);
  assert.strictEqual(normal.timers.size, 2);
  normal.reply('unmatched');
  normal.advance(40);
  normal.child.stdout.emit('data', '[ctl] invalid\n[ctl] null\n[ctl] {"id":"ack-1","ok":true,');
  normal.advance(40);
  assert.strictEqual(normal.timers.size, 2, 'partial reply must not settle or rearm');
  normal.child.stdout.emit('data', '"value":"ping"}\r');
  normal.child.stdout.emit('data', '\n');
  assert.strictEqual(await first, 'ping');
  normal.reply('ack-2', 7);
  assert.strictEqual(await second, 7);
  assert.strictEqual(normal.timers.size, 0);
  const remote = s.send('reject');
  normal.reply('ack-3', null, false);
  await assert.rejects(remote, /fixture rejection/);
  const cyclic = {}; cyclic.value = cyclic;
  await assert.rejects(s.send(cyclic), /circular/i);
  assert.strictEqual(normal.timers.size, 0);
  normal.advance(1000);
  normal.close();
  await s.exited;

  const timeout = fixture();
  const writeCallbacks = [];
  timeout.child.stdin.write = (line, callback) => {
    timeout.writes.push(JSON.parse(line));
    writeCallbacks.push(callback); // Backpressure/write completion does not start the deadline.
  };
  const config = { ackTimeoutMs: 100 };
  const t = timeout.start(config);
  config.ackTimeoutMs = 1000; // Configuration is captured before spawn, never relaxed later.
  let exitObserved = false;
  t.exited.then(() => { exitObserved = true; });
  const request = t.step(9);
  const requestRejected = assert.rejects(request, /ctl-1 \("step"\).*100 ms.*UNKNOWN/);
  timeout.advance(20);
  const queued = assert.rejects(t.send('queued'), /ctl-1.*UNKNOWN/);
  timeout.advance(70);
  timeout.child.stdout.emit('data', 'progress\n[ctl] {"id":"other","ok":true}\n');
  timeout.advance(9);
  assert.strictEqual(timeout.timers.size, 2);
  timeout.advance(1);
  await Promise.all([requestRejected, queued]);
  assert.strictEqual(timeout.timers.size, 0, 'expiry must tear down every pending timer');
  timeout.reply('ctl-1', 'late');
  timeout.reply('ctl-2', 'late');
  for (const callback of writeCallbacks) callback();
  await assert.rejects(request, /UNKNOWN/);
  await assert.rejects(t.send('retry'), /UNKNOWN/);
  await assert.rejects(t.step(9), /UNKNOWN/);
  assert.strictEqual(timeout.writes.length, 2);
  assert.strictEqual(timeout.kills(), 0);
  assert.strictEqual(timeout.ends(), 0);
  assert.strictEqual(exitObserved, false, 'ACK expiry is not process close');
  let quitObserved = false;
  const quit = t.quit().then(code => { quitObserved = true; return code; });
  await Promise.resolve();
  assert.strictEqual(quitObserved, false);
  assert.strictEqual(timeout.writes.length, 2, 'terminal quit must not send');
  timeout.child.emit('error', new Error('later spawn error'));
  await assert.rejects(t.send('later'), /UNKNOWN/, 'terminal cause must stay latched');
  timeout.close();
  assert.strictEqual(await quit, 0); // Exit status alone never changes request failure.
  assert.strictEqual(exitObserved, true);

  const overdue = fixture();
  const o = overdue.start({ ackTimeoutMs: 10 });
  const delayed = assert.rejects(o.send('overdue'), /UNKNOWN/);
  overdue.advance(10, false); // Simulate a delayed event-loop timer callback.
  overdue.reply('ctl-1');
  await delayed;
  assert.strictEqual(overdue.timers.size, 0);
  overdue.close();
  await o.exited;

  for (const mode of ['exit0', 'spawn error', 'stdin error', 'write callback', 'write throw']) {
    const f = fixture();
    const session = f.start({ ackTimeoutMs: 100 });
    const error = new Error(mode);
    if (mode === 'write callback') f.child.stdin.write = (line, callback) => callback(error);
    if (mode === 'write throw') f.child.stdin.write = () => { throw error; };
    const rejected = assert.rejects(session.send(mode), mode === 'exit0' ? /ctl-1.*exit 0/ : new RegExp(mode));
    if (mode === 'spawn error') f.child.emit('error', error);
    if (mode === 'stdin error') f.child.stdin.emit('error', error);
    if (mode === 'exit0') f.close();
    await rejected;
    assert.strictEqual(f.timers.size, 0, `${mode} must clear timers`);
    f.close();
    await session.exited;
  }

  const unlimited = fixture();
  const u = unlimited.start();
  const waiting = u.send('default');
  assert.strictEqual(unlimited.timers.size, 0);
  unlimited.advance(1e12);
  unlimited.reply('ctl-1');
  assert.strictEqual(await waiting, 'ok');
  unlimited.close();
  await u.exited;

  const long = fixture();
  // Fake-clock arithmetic only; the real test retains its 10-second guard.
  const nodeTimerLimit = 2 ** 31 - 1;
  const l = long.start({ ackTimeoutMs: nodeTimerLimit + 10 });
  const longWait = l.send('long finite');
  assert.strictEqual([...long.timers.values()][0].at, nodeTimerLimit);
  long.advance(nodeTimerLimit);
  assert.strictEqual([...long.timers.values()][0].at, nodeTimerLimit + 10);
  long.reply('ctl-1');
  assert.strictEqual(await longWait, 'ok');
  assert.strictEqual(long.timers.size, 0);
  long.close();
  await l.exited;
  console.log('PASS explicit ACK deadline validation, matching, expiry, terminal state and timer cleanup (fake clock)');
}
// Callbacks deliberately run before due timers. These are authored scheduling
// witnesses, not a claim about libuv ordering or any previous game route.
async function elapsedDeadlineTests() {
  const failures = [];
  let cases = 0;
  async function check(name, run) {
    const f = fixture();
    const session = f.start({ ackTimeoutMs: 100 });
    try { await run(f, session); console.log(`PASS elapsed precedence: ${name}`); }
    catch (error) { failures.push(name); console.error(`FAIL elapsed precedence: ${name}`, error); }
    finally { f.close(); await session.exited; cases++; }
  }
  const observe = promise => promise.then(value => ({ value }), error => ({ error }));
  function unknown(result) {
    assert(result.error, 'request must reject');
    assert.match(result.error.message, /ctl-1 \("step"\).*100 ms.*completion UNKNOWN/);
    return result.error;
  }
  async function terminal(f, session, first, second, writes) {
    f.advance(0); // Dispatch only after the tested boundary; exposes pre-fix extra writes/replies.
    const error = unknown(await first);
    if (second) assert.strictEqual((await second).error, error, 'all pending share oldest UNKNOWN');
    f.reply('ctl-1'); f.reply('ctl-2');
    assert.strictEqual((await observe(session.send('future'))).error, error);
    assert.strictEqual((await observe(session.step(1))).error, error);
    assert.strictEqual(f.writes.length, writes);
    assert.strictEqual(f.timers.size, 0);
    assert.strictEqual(f.kills(), 0);
    let exited = false;
    session.exited.then(() => { exited = true; });
    let quitDone = false;
    const quit = session.quit().then(code => { quitDone = true; return code; });
    await Promise.resolve();
    assert.strictEqual(exited, false, 'UNKNOWN must not fabricate actual close');
    assert.strictEqual(quitDone, false);
    assert.strictEqual(f.ends(), 0);
    assert.strictEqual(f.writes.length, writes, 'terminal quit must not write');
    f.close(7);
    assert.strictEqual(await quit, 7);
    assert.strictEqual(await session.exited, 7);
    assert.strictEqual((await observe(session.send('after close'))).error, error);
    return error;
  }
  for (const ok of [true, false]) {
    await check(`older overdue before newer ${ok ? 'success' : 'error'} reply`, async (f, s) => {
      const first = observe(s.step(9));
      f.advance(20, false);
      const second = observe(s.send('ping'));
      f.advance(80, false); // Oldest is exactly due; newer still has 20 ms.
      f.reply('ctl-2', 'later', ok);
      await terminal(f, s, first, second, 2);
    });
  }
  await check('admission without any reply or timer callback', async (f, s) => {
    const first = observe(s.step(9));
    f.advance(100, false);
    const second = observe(s.send('new work'));
    await terminal(f, s, first, second, 1);
  });
  for (const throws of [false, true]) {
    await check(`serialization crosses old deadline${throws ? ' and throws' : ''}`, async (f, s) => {
      const first = observe(s.step(9));
      f.advance(90, false);
      const error = new Error('serialization failed');
      const second = observe(s.send({ cmd: 'new work', data: { toJSON() {
        f.advance(10, false);
        if (throws) throw error;
        return 'serialized';
      } } }));
      const reason = await terminal(f, s, first, second, 1);
      if (throws) assert.strictEqual(reason.cause, error);
    });
  }
  for (const mode of ['stdin error', 'child error', 'close', 'write callback', 'write throw']) {
    await check(`overdue ${mode}`, async (f, s) => {
      const error = new Error(`synthetic ${mode}`);
      const callbacks = [];
      f.child.stdin.write = (line, callback) => {
        f.writes.push(JSON.parse(line)); callbacks.push(callback);
        return false; // Backpressure must not extend or postpone the deadline.
      };
      const first = observe(s.step(9));
      f.advance(20, false);
      let second;
      if (mode === 'write throw') {
        f.child.stdin.write = line => {
          f.writes.push(JSON.parse(line));
          f.advance(80, false); // Synchronous write cannot be preempted.
          throw error;
        };
        second = observe(s.send('ping'));
      } else {
        second = observe(s.send('ping'));
        f.advance(80, false);
        if (mode === 'stdin error') f.child.stdin.emit('error', error);
        if (mode === 'child error') f.child.emit('error', error);
        if (mode === 'write callback') callbacks[1](error);
        if (mode === 'close') f.close(0);
      }
      if (mode === 'close') {
        const reason = unknown(await first);
        assert.strictEqual((await second).error, reason);
        assert.match(reason.cause.message, /exit 0/);
        assert.strictEqual(await s.exited, 0);
        assert.strictEqual((await observe(s.send('future'))).error, reason);
        await s.quit();
        assert.strictEqual(f.ends(), 0);
        assert.strictEqual(f.writes.length, 2);
        assert.strictEqual(f.timers.size, 0);
      } else {
        const reason = await terminal(f, s, first, second, 2);
        assert.strictEqual(reason.cause, error, 'transport failure is secondary context');
      }
      for (const callback of callbacks) callback(error); // Late callbacks cannot replace UNKNOWN.
      unknown(await first);
    });
  }
  await check('quit admission at old deadline never ends stdin', async (f, s) => {
    const first = observe(s.step(9));
    f.advance(100, false);
    const quit = observe(s.quit());
    await Promise.resolve();
    assert.strictEqual(f.writes.length, 1);
    assert.strictEqual(f.ends(), 0);
    const error = unknown(await first);
    f.close();
    assert.strictEqual((await quit).error, error);
  });
  await check('serialization leaves original allowance unchanged', async (f, s) => {
    const first = observe(s.step(9));
    f.advance(50, false);
    const second = observe(s.send({ cmd: 'ping', data: { toJSON() { f.advance(40, false); return 1; } } }));
    assert.deepStrictEqual([...f.timers.values()].map(timer => timer.at), [100, 190]);
    f.advance(10); // Original first deadline, not serialization completion + 100.
    await terminal(f, s, first, second, 2);
  });
  for (const mode of ['stdin error', 'child error', 'close', 'write callback', 'write throw']) {
    await check(`before-deadline ${mode} retains transport error`, async (f, s) => {
      const error = new Error(`early ${mode}`);
      let callback;
      f.child.stdin.write = (line, cb) => { f.writes.push(JSON.parse(line)); callback = cb; return false; };
      const first = observe(s.step(9));
      f.advance(99, false);
      if (mode === 'stdin error') f.child.stdin.emit('error', error);
      if (mode === 'child error') f.child.emit('error', error);
      if (mode === 'close') f.close();
      if (mode === 'write callback') callback(error);
      if (mode === 'write throw') {
        f.child.stdin.write = () => { throw error; };
        assert.strictEqual((await observe(s.send('throws'))).error, error);
        f.reply('ctl-1', 'completed');
        assert.strictEqual((await first).value, 'completed');
      } else {
        const reason = (await first).error;
        if (mode === 'close') { assert.match(reason.message, /ctl-1.*exit 0/); assert.doesNotMatch(reason.message, /UNKNOWN/); }
        else assert.strictEqual(reason, error);
      }
      assert.strictEqual(f.timers.size, 0);
      if (mode === 'write callback' || mode === 'write throw') {
        f.child.stdin.write = (line, cb) => { f.writes.push(JSON.parse(line)); cb(); };
        const future = observe(s.send('usable'));
        f.reply(mode === 'write throw' ? 'ctl-3' : 'ctl-2');
        assert.strictEqual((await future).value, 'ok');
      } else if (mode !== 'close') assert.strictEqual((await observe(s.send('future'))).error, error);
    });
  }
  await check('later timer callback still identifies oldest pending deadline', async (f, s) => {
    const first = observe(s.step(9));
    f.advance(20, false);
    const second = observe(s.send('ping'));
    const callback = [...f.timers.values()][1].callback;
    f.advance(100, false);
    callback();
    await terminal(f, s, first, second, 2);
  });
  assert.deepStrictEqual(failures, [], `${failures.length}/${cases} elapsed precedence cases failed`);
  console.log(`PASS ${cases} elapsed deadline precedence cases`);
}

const sessions = [];
function start(args, options) {
  const session = startControlSession(args, options);
  sessions.push(session);
  return session;
}
const deadline = setTimeout(() => {
  console.error('FAIL control session did not settle within 10 seconds');
  for (const { child } of sessions) if (child.exitCode === null) child.kill();
  process.exitCode = 1;
}, 10000);

(async () => {
  await elapsedDeadlineTests();
  await bufferTests();
  await deadlineTests();
  if (process.argv.includes('--fake-clock-only')) return;
  const echo = start(['-e', `
    const lines = require('readline').createInterface({ input: process.stdin });
    lines.on('line', line => {
      const request = JSON.parse(line);
      const reply = '[ctl] ' + JSON.stringify({ id: request.id, ok: true,
        value: request.action === 'step' ? request.n : request.cmd || request.action }) + '\\r\\n';
      process.stdout.write('ordinary log\\n[ctl] invalid JSON\\n[ctl] null\\n');
      process.stdout.write(reply.slice(0, 9));
      setImmediate(() => {
        process.stdout.write(reply.slice(9));
        if (request.action === 'quit') { lines.close(); process.stdin.destroy(); }
      });
    });
  `]);
  assert.strictEqual(await echo.send({ id: 'caller-id', cmd: 'ping' }), 'ping');
  assert.strictEqual(await echo.step(7), 7);
  const cyclic = {}; cyclic.value = cyclic;
  await assert.rejects(echo.send(cyclic), /circular/i);
  assert.strictEqual(await echo.send('still usable'), 'still usable');
  assert.strictEqual(await echo.quit(), 0);
  assert.strictEqual(await echo.quit(), 0);
  await assert.rejects(echo.send('too late'), /exited|closed/);
  assert(echo.output().includes('ordinary log'));

  const configured = start(['-e', `
    process.stdin.once('data', line => {
      const { id } = JSON.parse(line);
      process.stdout.write('[ctl] ' + JSON.stringify({ id, ok: true, value: 'configured' }) + '\\n',
        () => process.exit(0));
    });
  `], { ackTimeoutMs: 5000 });
  assert.strictEqual(await configured.send('ping'), 'configured');
  assert.strictEqual(await configured.exited, 0);

  const crash = start(['-e', `process.stdin.once('data', () => process.exit(7));`]);
  const results = await Promise.allSettled([crash.send('one'), crash.send('two')]);
  assert(results.every(result => result.status === 'rejected'));
  assert.strictEqual(await crash.exited, 7);
  await assert.rejects(crash.step(1), /exited|closed/);

  const finalReply = start(['-e', `
    process.stdin.once('data', line => {
      const { id } = JSON.parse(line);
      process.stdout.write('[ctl] ' + JSON.stringify({ id, ok: true,
        value: 'x'.repeat(512 * 1024) }) + '\\n', () => process.exit(0));
    });
  `]);
  assert.strictEqual((await finalReply.send('last reply')).length, 512 * 1024);
  assert.strictEqual(await finalReply.exited, 0);

  const remoteError = start(['-e', `
    process.stdin.once('data', line => {
      const { id } = JSON.parse(line);
      process.stdout.write('[ctl] ' + JSON.stringify({ id, ok: false,
        error: 'fixture rejection' }) + '\\n', () => process.exit(0));
    });
  `]);
  await assert.rejects(remoteError.send('reject'), /fixture rejection/);
  assert.strictEqual(await remoteError.exited, 0);

  const missing = start([], { command: '/__wa_control_session_missing_executable__' });
  await assert.rejects(missing.send('ping'), /ENOENT/);
  await missing.exited;
  await assert.rejects(missing.send('later'), /ENOENT/);
  await missing.quit({ ignoreReplyError: true });

  const signaled = start(['-e', 'process.stdin.resume();']);
  const pending = signaled.send('waiting');
  const rejected = assert.rejects(pending, /exited|closed/);
  signaled.child.kill('SIGTERM');
  await rejected;
  assert.strictEqual(await signaled.exited, null);
  await assert.rejects(signaled.send('after signal'), /exited|closed/);
  await signaled.quit();
  console.log('PASS control-session framing, IDs, serialization, exit, signal and spawn failure');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => {
  clearTimeout(deadline);
  for (const { child } of sessions) if (child.exitCode === null) child.kill();
  await Promise.all(sessions.map(session => session.exited));
});
