#!/usr/bin/env node
'use strict';

// Authored guest only. Run under an emulator slot lock. No game assets.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { makePe } = require('../tools/snapshot-harness-fixtures');
const { startControlSession } = require('./control-session');

const supplied = process.argv.find(a => a.startsWith('--out-dir='));
const dir = supplied ? path.resolve(supplied.slice(10)) :
  fs.mkdtempSync(path.join(os.tmpdir(), 'cli-step-cap-'));
fs.mkdirSync(dir, { recursive: true });
const exe = path.join(dir, 'idle.exe');
// push 0; call [Sleep]; jmp back. A bounded, nonterminating guest.
fs.writeFileSync(exe, makePe(['Sleep'],
  Buffer.from([0x6a, 0, 0xff, 0x15, 0, 0x19, 0x40, 0, 0xeb, 0xf6]), []));

async function check(name, steps, cap, expectedError) {
  const session = startControlSession([
    'test/run.js', '--exe=' + exe, '--no-build', '--control-stdin', '--frozen',
    '--quiet-api', '--quiet-blocks', '--clock=batch', '--batch-size=100',
    '--max-seconds=5', '--max-batches=' + cap,
  ], { cwd: path.resolve(__dirname, '..'), ackTimeoutMs: 10000, idPrefix: name + '-' });
  // Independent finite guard also covers startup and final stdout drain.
  const guard = setTimeout(() => session.child.kill('SIGKILL'), 15000);
  try {
    for (let i = 0; i < steps.length; i++) {
      const last = i === steps.length - 1;
      if (last && expectedError) {
        await assert.rejects(session.step(steps[i]), expectedError);
      } else {
        const reply = await session.step(steps[i]);
        assert.deepEqual(reply, { batch: steps.slice(0, i + 1).reduce((a, b) => a + b, 0),
          ran: steps[i], steps: steps[i], frozen: true });
      }
    }
    assert.equal(await session.exited, 0, session.output());
    assert.match(session.output(), new RegExp('Stats: \\d+ API calls, ' + cap + ' batches\\b'),
      'exclusive cap must execute exactly its budget, without a settlement batch');
    const replies = session.output().split('\n').filter(l => l.startsWith('[ctl] '))
      .map(l => JSON.parse(l.slice(6)));
    assert.equal(replies.length, steps.length, 'each step needs one explicit protocol ACK');
    assert.equal(replies.at(-1).ok, !expectedError);
    console.log('PASS ' + name + ': ' + JSON.stringify(replies.at(-1)));
  } finally {
    // A failed/UNKNOWN scope is closed without further control requests.
    if (session.child.exitCode === null && session.child.signalCode === null)
      session.child.kill('SIGKILL');
    await session.exited;
    clearTimeout(guard);
    fs.writeFileSync(path.join(dir, name + '.log'), session.output());
  }
}

(async () => {
  try {
    await check('exact-cap', [3], 3);
    await check('split-cap', [1, 2], 3);
    await check('past-cap', [4], 3, /exclusive batch cap 3.*3 of 4/);
  } finally {
    if (!supplied) fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
