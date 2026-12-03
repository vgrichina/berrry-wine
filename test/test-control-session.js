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
    module: { exports: {} }, process,
    require(name) {
      if (name === 'child_process') return { spawn: () => { spawns++; return child; } };
      if (name === 'perf_hooks') return { performance: { now: () => now } };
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
  await deadlineTests();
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
