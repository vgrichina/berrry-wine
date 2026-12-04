#!/usr/bin/env node
'use strict';

// One authored guest, one ordinary step. Run under an emulator slot lock.
// ExitProcess is the emulated Windows API; no original game assets are used.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { makePe } = require('../tools/snapshot-harness-fixtures');
const { startControlSession } = require('./control-session');

const supplied = process.argv.find(arg => arg.startsWith('--out-dir='));
const dir = supplied ? path.resolve(supplied.slice(10)) :
  fs.mkdtempSync(path.join(os.tmpdir(), 'cli-step-guest-exit-'));
fs.mkdirSync(dir, { recursive: true });
const exe = path.join(dir, 'exit-zero.exe');
// push 0; call [ExitProcess]. IAT is in this authored PE, not a WASM region.
fs.writeFileSync(exe, makePe(['ExitProcess'],
  Buffer.from([0x6a, 0, 0xff, 0x15, 0, 0x19, 0x40, 0]), []));

(async () => {
  const session = startControlSession([
    'test/run.js', '--exe=' + exe, '--no-build', '--control-stdin', '--frozen',
    '--quiet-api', '--quiet-blocks', '--clock=batch', '--batch-size=100',
    '--max-seconds=5', '--max-batches=10',
  ], {
    cwd: path.resolve(__dirname, '..'), idPrefix: 'guest-exit-',
    spawnOptions: { detached: true },
    // Deliberately omit ackTimeoutMs: this checks close rejection itself.
  });
  let guardFired = false;
  const killGroup = () => {
    try { process.kill(-session.child.pid, 'SIGKILL'); }
    catch (error) { if (error.code !== 'ESRCH') throw error; }
  };
  // Independent of the CLI's timer, covering startup and final stdio drain.
  let guard;
  const guardedOut = new Promise((_, reject) => {
    guard = setTimeout(() => {
      guardFired = true;
      killGroup();
      reject(new Error('independent 15s process/client settlement guard fired'));
    }, 15000);
  });
  try {
    const [outcome, code] = await Promise.race([
      Promise.all([
        session.step(4).then(
          value => ({ value }), error => ({ error: error.message, code: error.code })),
        session.exited,
      ]),
      guardedOut,
    ]);
    assert.equal(guardFired, false, 'independent 15s process guard must not fire');
    assert.equal(code, 0, session.output());
    assert.equal(session.child.signalCode, null, 'normal process close, no signal');
    assert.deepEqual(outcome, {
      error: 'run.js exited before replying to guest-exit-1 (exit 0)', code: undefined,
    }, 'unanswered step must reject explicitly at client close');
    const output = session.output();
    assert.equal((output.match(/\[Exit\] code=0\b/g) || []).length, 1,
      'actual guest ExitProcess(0) must be observed exactly once');
    assert.match(output, /Stats: \d+ API calls, 1 batches\b/,
      'one batch ran, fewer than the four requested and the exclusive cap ten');
    assert.doesNotMatch(output, /WASM trap|RuntimeError|unimplemented|\[eip-zero\]/i);
    const replies = output.split(/\r?\n/).filter(line => line.startsWith('[ctl] '))
      .map(line => JSON.parse(line.slice(6)));
    assert.deepEqual(replies, [],
      'early guest exit produces no protocol reply, including no false full-step/cap ACK');
    console.log('PASS guest ExitProcess(0): ran 1 of 4 requested batches (cap 10); ' +
      'no protocol ACK; ' + outcome.error);
  } finally {
    // Close a failed/UNKNOWN scope without issuing another control command.
    if (session.child.exitCode === null && session.child.signalCode === null) killGroup();
    await session.exited;
    clearTimeout(guard);
    fs.writeFileSync(path.join(dir, 'guest-exit.log'), session.output());
    if (!supplied) fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
