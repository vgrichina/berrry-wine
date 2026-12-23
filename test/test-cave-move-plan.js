'use strict';
const assert = require('node:assert/strict');
const {createMoveSubmitter} = require('../tools/cave-move-plan.cjs');

(async () => {
  const published = [], send = createMoveSubmitter(async command => {
    published.push(command);
    return {accepted: true};
  });
  const plan = steps => ({action: 'move', segments: steps.map(steps => ({keys: [], steps}))});
  for (const steps of [[60, 35, 30], [60, 60, 1], [61], [0], [-1], [1.5], [NaN], []]) {
    const reply = await send(plan(steps));
    assert.equal(reply.local, true);
    assert.equal(reply.published, false);
  }
  for (const command of [
    {action: 'move', segments: null},
    {action: 'move', segments: [null]},
    {action: 'move', steps: 3, keys: ['unsupported']},
    {action: 'move', steps: 3, until: {field: 'health', op: 'eq', value: 0}},
    {action: 'move', steps: 3, until: {field: 'x', op: 'eq', value: Infinity}},
  ]) assert.equal((await send(command)).published, false);
  assert.equal(published.length, 0);
  const legal = plan([60, 60]);
  assert.deepEqual(await send(legal), {accepted: true});
  assert.equal(published[0], legal);
  assert.equal((await send(plan([60, 35, 30]))).published, false);
  const next = {action: 'move', keys: ['z'], steps: 1};
  assert.deepEqual(await send(next), {accepted: true});
  assert.deepEqual(await send({action: 'state'}), {accepted: true});
  assert.deepEqual(published, [legal, next, {action: 'state'}]);
  console.log('PASS local invalid move refusal, exact 120 boundary and healthy continuation');
})().catch(error => { console.error(error); process.exitCode = 1; });
