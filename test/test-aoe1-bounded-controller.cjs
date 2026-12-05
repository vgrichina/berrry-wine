'use strict';
const assert = require('node:assert/strict');
const { advance } = require('../tools/aoe1-bounded-controller.cjs');

(async () => {
  let batch = 1260, time = 0;
  const steps = [], progress = [];
  const send = async c => {
    if (c.action === 'ping') return { pong: true, batch, frozen: true };
    steps.push(c.n); time += c.n * 100;
    return { batch: batch += c.n, ran: c.n, frozen: true };
  };
  const result = await advance(send, 450, { now: () => time, progress: x => progress.push(x) });
  assert.deepEqual(result, { batch: 1710, ran: 450 });
  assert.equal(steps.length, 90); assert.equal(Math.max(...steps), 5);
  assert.equal(progress.length, 90); assert.equal(time, 45000);
  // The old single request would exceed 30s; each new request retires <=5.
  batch = 1260; time = 0; steps.length = 0;
  await assert.rejects(advance(send, 450, { now: () => time, budgetMs: 30000 }), /total deadline/);
  assert(steps.length < 90, 'successful chunks cannot renew total allowance');
  for (const bad of [{ batch: 1260, ran: 5, frozen: true },
    { batch: 1265, ran: 4, frozen: true }, { batch: 1265, ran: 5, frozen: false }]) {
    let calls = 0;
    await assert.rejects(advance(async () => ++calls === 1
      ? { pong: true, batch: 1260, frozen: true } : bad, 450), /liveness/);
    assert.equal(calls, 2, 'never retry a failed chunk');
  }
  await assert.rejects(advance(async c => c.action === 'ping'
    ? { pong: true, batch: 0, frozen: true } : new Promise(() => {}), 16,
  { budgetMs: 20 }), /total deadline/);
  await assert.rejects(advance(send, 0), /positive/);
  for (const chunk of [6, 8, 16, 32, 450]) await assert.rejects(advance(send, 10, { chunk }), /positive/);
  console.log('PASS: chunked450, exact batch liveness, fixed total deadline, stalled ACK, no retry');
})().catch(e => { console.error(e); process.exitCode = 1; });
