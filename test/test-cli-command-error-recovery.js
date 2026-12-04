#!/usr/bin/env node
'use strict';

// One real compiled-guest session. Run under an emulator slot lock.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { makePe } = require('../tools/snapshot-harness-fixtures');
const { startControlSession } = require('./control-session');

const supplied = process.argv.find(arg => arg.startsWith('--out-dir='));
const dir = supplied ? path.resolve(supplied.slice(10)) :
  fs.mkdtempSync(path.join(os.tmpdir(), 'cli-command-error-recovery-'));
fs.mkdirSync(dir, { recursive: true });
const exe = path.join(dir, 'idle.exe');
// Reuse test-cli-step-exclusive-cap.js's authored continuing guest:
// push 0; call [Sleep]; jmp back. This IAT address belongs to the PE.
fs.writeFileSync(exe, makePe(['Sleep'],
  Buffer.from([0x6a, 0, 0xff, 0x15, 0, 0x19, 0x40, 0, 0xeb, 0xf6]), []));

(async () => {
  const started = performance.now();
  const session = startControlSession([
    'test/run.js', '--exe=' + exe, '--no-build', '--control-stdin', '--frozen',
    '--quiet-api', '--quiet-blocks', '--clock=batch', '--batch-size=100',
    '--max-seconds=5', '--max-batches=10',
  ], {
    cwd: path.resolve(__dirname, '..'), idPrefix: 'recovery-',
    ackTimeoutMs: 10000, spawnOptions: { detached: true },
  });
  let closed = false;
  session.exited.then(() => { closed = true; });
  let guardFired = false;
  const killGroup = () => {
    try { process.kill(-session.child.pid, 'SIGKILL'); }
    catch (error) { if (error.code !== 'ESRCH') throw error; }
  };
  let guard;
  // Independent of both the CLI timer and per-request ACK deadlines; includes
  // startup, the complete sequence, process close and final stdio drain.
  const deadline = new Promise((_, reject) => {
    guard = setTimeout(() => {
      guardFired = true;
      killGroup();
      reject(new Error('independent 15s process/client settlement guard fired'));
    }, 15000);
  });
  try {
    await Promise.race([deadline, (async () => {
      // Supported step handler throws synchronously before changing credits
      // or installing a waiter. This is argument validation, not a guest fault.
      await assert.rejects(session.step(0), {
        name: 'Error', message: 'step needs a positive integer n',
      });
      assert.equal(closed, false, 'ordinary command rejection must not close the session');
      assert.equal(session.child.exitCode, null);
      assert.equal(session.child.signalCode, null);
      assert.equal(process.kill(session.child.pid, 0), true, 'same CLI process remains alive');

      assert.deepEqual(await session.step(2),
        { batch: 2, ran: 2, steps: 2, frozen: true });
      assert.equal(closed, false, 'valid step must finish in the live session');
      assert.equal(await session.quit(), 0, session.output());
      assert.equal(await session.exited, 0);
      assert.equal(session.child.signalCode, null, 'normal close without a signal');
      const output = session.output();
      const replies = output.split(/\r?\n/).filter(line => line.startsWith('[ctl] '))
        .map(line => JSON.parse(line.slice(6)));
      assert.deepEqual(replies, [
        { ok: false, id: 'recovery-1', error: 'step needs a positive integer n' },
        { ok: true, id: 'recovery-2',
          value: { batch: 2, ran: 2, steps: 2, frozen: true } },
        { ok: true, id: 'recovery-3', value: { quitting: true } },
      ], 'only the invalid request rejects; valid step and normal quit each ACK once');
      assert.match(output, /Stats: \d+ API calls, 2 batches\b/);
      assert.doesNotMatch(output, /WASM trap|RuntimeError|unimplemented|\[eip-zero\]|\[Exit\]/i);
      assert.equal(guardFired, false);
      console.log('PASS one live CLI: recovery-1 step(0) rejected; recovery-2 step(2) ' +
        'ACK at batch 2; recovery-3 quit ACK; normal close 0; ' +
        Math.round(performance.now() - started) + 'ms (independent limit 15000ms)');
    })()]);
  } finally {
    // Close failed/UNKNOWN scopes without sending more commands.
    if (session.child.exitCode === null && session.child.signalCode === null) killGroup();
    await session.exited;
    clearTimeout(guard);
    fs.writeFileSync(path.join(dir, 'session.log'), session.output());
    if (!supplied) fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
