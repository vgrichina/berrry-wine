#!/usr/bin/env node
'use strict';
// Finite authored Node fixtures only. No game, endpoint, global slot or retained
// run input. Injection intent belongs to this test; receipts cannot name senders.
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const cp = require('node:child_process');
const proc = require('../tools/native-proc.cjs');
const {supervise, exitStatus} = require('../tools/native-supervise.cjs');
const {withAdmission, trySlots, weightFor} = require('../tools/emu-slot-runner.cjs');
const {startControlSession} = require('./control-session');
const now = () => Date.now() / 1000;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
// Readiness is polled by existence, so a file must appear whole: a plain
// writeFileSync is seen by the poller after create and before the bytes land,
// and JSON.parse('') fails. Write a private temp file and rename it into place.
const write = (dir, name, value) => {
  const tmp = path.join(dir, `.${name}.${process.pid}.tmp`);
  fs.writeFileSync(tmp, JSON.stringify(value));
  fs.renameSync(tmp, path.join(dir, name));
};
const read = (dir, name) => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
const incoming = r => r.events.filter(e => e.kind === 'incoming-signal');
const outgoing = r => r.events.filter(e => e.kind === 'signal');

async function fixture(role, mode, dir) {
  if (role === 'cli' || role === 'witness') {
    const timer = setTimeout(() => process.exit(90), 7000);
    // Nested scopes deliver TERM twice (outer directly and via the inner
    // supervisor). Node restores SIG_DFL while a naturally draining process
    // tears down, so a late second TERM there kills it by signal (inner
    // receipt signal SIGTERM -> exit 143). Exit from the handler instead.
    process.on('SIGTERM', () => {
      write(dir, role + '-term.json', {pid: process.pid, signal: 'SIGTERM'});
      process.exit(0);
    });
    if (role === 'witness') {
      write(dir, 'witness-ready.json', {pid: process.pid});
      return;
    }
    process.stdin.resume();
    process.stdin.on('end', () => {
      write(dir, 'cli-eof.json', {pid: process.pid});
      clearTimeout(timer);
      if (mode === 'eof') setTimeout(() => {
        write(dir, 'cli-scheduled-completion.json', {pid: process.pid});
      }, 200);
    });
    process.stdin.once('data', () => {
      if (mode === 'output-limit') process.stdout.write('x'.repeat(256) + '\n');
      // timeout mode deliberately never ACKs the request.
    });
    process.stdout.write('fixture stdout\n'); process.stderr.write('fixture stderr\n');
    write(dir, 'cli-ready.json', {pid: process.pid, pgid: proc.pgid(process.pid)});
    return;
  }
  if (role === 'controller') {
    // Only the timeout arm is about the ACK deadline. The output-limit arm must
    // end on the over-long line, so its ACK deadline must not be able to fire
    // first on a loaded runner (CONTROL_ACK_TIMEOUT instead of
    // CONTROL_LINE_TOO_LONG); it stays below the 4 s watchdog.
    const s = startControlSession([__filename, 'cli', mode, dir], {
      ackTimeoutMs: mode === 'timeout' ? 200 : 3000, maxLineBytes: mode === 'output-limit' ? 64 : 1024,
    });
    const closed = new Promise(resolve => s.child.once('close', (code, signal) => resolve({
      code, signal, stdoutEOF: s.child.stdout.readableEnded, stderrEOF: s.child.stderr.readableEnded,
    })));
    const watchdog = setTimeout(() => s.child.kill('SIGKILL'), 4000);
    try {
      await ready(dir, 'cli-ready.json');
      if (mode === 'eof') {
        s.child.stdin.end();
        await ready(dir, 'cli-eof.json');
        assert.equal(s.child.exitCode, null, 'EOF does not itself cancel ongoing work');
        assert(proc.alive(s.child.pid));
        write(dir, 'controller-after-eof.json', {alive: true});
      }
      else {
        try { await s.send({action: 'ping'}); assert.fail('fixture must refuse completion'); }
        catch (e) {
          write(dir, 'controller-error.json', {code: e.code ?? null, message: e.message});
          if (mode === 'timeout') {
            // This explicit action is local controller cleanup, not incoming
            // cancellation of native-supervise. Output-limit owns its own kill.
            write(dir, 'controller-cleanup.json', {target: s.child.pid, signal: 'SIGTERM'});
            s.child.kill('SIGTERM');
          }
          process.exitCode = 1;
        }
      }
      write(dir, 'controller-close.json', {...await closed, output: s.output()});
    } finally { clearTimeout(watchdog); }
    return;
  }
  if (mode.startsWith('admission-')) {
    const locks = [1, 2, 3].map(n => path.join(dir, 'private-slot-' + n));
    const a = trySlots(2, locks), b = trySlots(1, locks);
    assert(a && b); assert.equal(trySlots(1, locks), null);
    write(dir, 'admission-ready.json', {pid: process.pid});
    try {
      const result = await withAdmission({memoryMiB: 513, locks, queueSeconds: 0.3,
        runtimeSeconds: 1, pollMs: 10, diskGuard() {}}, () => {
        write(dir, 'unexpected-entry.json', {}); throw Error('all private slots held');
      });
      write(dir, 'admission-close.json', result);
    } finally { a.release(); b.release(); }
    return;
  }
  let witness, witnessClose;
  if (mode === 'group') {
    witness = cp.spawn(process.execPath, [__filename, 'witness', mode, dir], {stdio: 'ignore'});
    witnessClose = new Promise(resolve => witness.once('close', resolve));
    await ready(dir, 'witness-ready.json');
  }
  const command = mode === 'nested'
    ? [process.execPath, __filename, 'inner', 'inner', dir]
    : ['timeout', 'output-limit', 'eof'].includes(mode)
      ? [process.execPath, __filename, 'controller', mode, dir]
      : [process.execPath, __filename, 'cli', mode, dir];
  const pending = supervise(path.join(dir, role === 'inner' ? 'inner' : 'native'), command, {
    // Orderly exits never wait for grace; it only bounds KILL escalation. At
    // 0.1 s a loaded runner escalated before the nested scope could close.
    level: 'pgid', stdio: 'inherit', pollMs: 10, grace: 1,
    deadline: now() + (mode === 'runtime' ? 0.9 : 4), cleanup_deadline: now() + 5,
  });
  if (mode === 'local-event') {
    await ready(dir, 'cli-ready.json');
    // A JS event can enter the very same callback without OS siginfo. The
    // receipt alone must not be interpreted as proof of an external sender.
    process.emit('SIGTERM', 'SIGTERM');
  }
  const r = await pending;
  await witnessClose;
  process.exitCode = exitStatus(r);
}

async function ready(dir, name) {
  const until = Date.now() + 3000;
  while (!fs.existsSync(path.join(dir, name)) && Date.now() < until) await pause(10);
  assert(fs.existsSync(path.join(dir, name)), name + ' readiness deadline');
  return read(dir, name);
}

async function main() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'native-custody-'));
  try {
    assert.equal(weightFor(512), 1); assert.equal(weightFor(513), 2);
    for (const mode of ['direct', 'group', 'nested', 'local-event', 'timeout', 'output-limit', 'eof', 'runtime',
      'admission-expiry', 'admission-cancel']) {
      const dir = path.join(root, mode); fs.mkdirSync(dir);
      const child = cp.spawn(process.execPath, [__filename, 'scope', mode, dir], {
        detached: true, stdio: ['pipe', 'pipe', 'pipe'],
      });
      const token = proc.token(child.pid);
      let stdout = '', stderr = '';
      child.stdout.on('data', b => stdout += b); child.stderr.on('data', b => stderr += b);
      const joined = new Promise((resolve, reject) => {
        child.once('error', reject);
        child.once('close', (code, signal) => resolve({code, signal,
          stdoutEOF: child.stdout.readableEnded, stderrEOF: child.stderr.readableEnded}));
      });
      const watchdog = setTimeout(() => child.kill('SIGKILL'), 6000);
      try {
        if (['direct', 'group', 'nested', 'admission-cancel'].includes(mode)) {
          await ready(dir, mode.startsWith('admission-') ? 'admission-ready.json' : 'cli-ready.json');
          assert.equal(proc.token(child.pid), token);
          assert.equal(proc.pgid(child.pid), child.pid, 'owned detached group');
          if (mode === 'group') process.kill(-child.pid, 'SIGTERM');
          else child.kill('SIGTERM');
        }
        // EOF mode deliberately tests the controller's pipe, not this pipe.
        const waited = await joined;
        assert.equal(waited.signal, null, stderr);
        assert(waited.stdoutEOF && waited.stderrEOF, 'actual close and both output EOFs');
        if (mode.startsWith('admission-')) {
          // A fixture that threw (e.g. no flock(1) on macOS) never writes the
          // close file; report its stderr rather than a bare ENOENT.
          assert.equal(waited.code, 0, stderr);
          const a = read(dir, 'admission-close.json');
          assert.equal(a.status, mode === 'admission-expiry' ? 'queue-timeout' : 'cancelled');
          assert.equal(a.exit, mode === 'admission-expiry' ? 75 : 130);
          assert.deepEqual(a.slots, []);
          assert(!fs.existsSync(path.join(dir, 'unexpected-entry.json')));
          assert(!fs.existsSync(path.join(dir, 'native')), 'no native scope or guest entered');
          console.log(JSON.stringify({mode, waited, admission: a, sender: null}));
          continue;
        }
        const r = read(dir, 'native/receipt.json');
        assert.equal(r.leaked, false); assert.equal(r.spawnError, null);
        assert.equal(r.receiver.pid, child.pid); assert.equal(r.receiver.startToken, token);
        assert.notEqual(r.targetScope.pgid, r.receiver.pgid, 'native child detaches');
        assert.equal(r.exit, ['timeout', 'output-limit'].includes(mode) ? 1 : 0);
        assert.equal(waited.code, r.exit); assert.equal(r.signal, null);
        const signalled = ['direct', 'group', 'nested', 'local-event'].includes(mode);
        assert.equal(incoming(r).length, signalled ? 1 : 0);
        if (signalled) {
          const e = incoming(r)[0];
          assert.equal(e.signal, 'SIGTERM'); assert.equal(e.siginfo, null);
          assert.match(e.siginfoUnavailable, /Node.*siginfo/);
          assert.equal(e.priorTerminationReason, null);
          assert.equal(e.receiver.pid, child.pid);
          assert.equal(e.receiver.startToken, token);
          assert(e.at < r.deadline, 'incoming cancellation precedes runtime deadline');
          assert.deepEqual(r.terminationCause, {source: 'incoming-signal', signal: 'SIGTERM'});
        } else if (mode === 'runtime') {
          assert.deepEqual(r.terminationCause, {source: 'runtime-deadline', signal: null});
          assert.equal(r.terminated, 'deadline');
        } else {
          assert.equal(r.terminated, null); assert.equal(r.terminationCause, null);
          assert.deepEqual(outgoing(r), [], 'controller cleanup and EOF are not native outgoing signals');
          const c = read(dir, 'controller-close.json');
          assert(c.stdoutEOF && c.stderrEOF);
          assert.match(c.output, /fixture stdout/); assert.match(c.output, /fixture stderr/);
          if (mode === 'eof') {
            assert(fs.existsSync(path.join(dir, 'cli-eof.json')));
            assert(fs.existsSync(path.join(dir, 'cli-scheduled-completion.json')));
            assert.equal(read(dir, 'controller-after-eof.json').alive, true);
            assert(!fs.existsSync(path.join(dir, 'cli-term.json')));
          } else {
            assert(fs.existsSync(path.join(dir, 'cli-term.json')));
            const e = read(dir, 'controller-error.json');
            if (mode === 'timeout') {
              assert.equal(e.code, 'CONTROL_ACK_TIMEOUT');
              assert.equal(read(dir, 'controller-cleanup.json').signal, 'SIGTERM');
            } else assert.equal(e.code, 'CONTROL_LINE_TOO_LONG');
          }
        }
        if (signalled || mode === 'runtime') {
          assert(outgoing(r).some(e => e.signal === 'SIGTERM'));
          for (const e of outgoing(r)) assert.deepEqual(e.cause, r.terminationCause);
          assert.equal(exitStatus(r), 0, 'orderly child exit is not explicit-quit proof');
        }
        if (mode === 'group') {
          const w = read(dir, 'witness-term.json');
          assert.equal(w.signal, 'SIGTERM'); assert(!proc.alive(w.pid), 'group witness gone');
        }
        if (mode === 'nested') {
          const inner = read(dir, 'inner/receipt.json');
          assert.equal(inner.receiver.pid, r.targetScope.rootPid);
          assert.equal(incoming(inner).length, 1); assert.equal(incoming(inner)[0].siginfo, null);
          assert.deepEqual(inner.terminationCause, r.terminationCause);
          assert(outgoing(r).some(e => e.targets.includes(inner.receiver.pid)));
          assert.equal(inner.leaked, false);
          for (const pid of inner.tracked) assert(!proc.alive(pid), 'inner fixture gone');
        }
        for (const pid of r.tracked) assert(!proc.alive(pid), 'owned fixture gone');
        assert(!proc.alive(child.pid), 'supervisor gone');
        if (!['timeout', 'output-limit', 'eof'].includes(mode)) {
          assert.match(stdout, /fixture stdout/); assert.match(stderr, /fixture stderr/);
        }
        console.log(JSON.stringify({mode, waited, receipt: r, sender: null,
          ...(mode === 'nested' ? {inner: read(dir, 'inner/receipt.json')} : {})}));
      } finally {
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
        await joined; clearTimeout(watchdog);
      }
    }
    console.log('PASS native signal custody (10 groups): sender UNKNOWN, close/EOF observed separately');
  } finally { fs.rmSync(root, {recursive: true, force: true}); }
}

const [role, mode, dir] = process.argv.slice(2);
(role ? fixture(role, mode, dir) : main()).catch(e => { console.error(e); process.exitCode = 1; });
