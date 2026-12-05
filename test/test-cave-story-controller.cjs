'use strict';
const assert = require('node:assert/strict');
const {requestCredits, createController} = require('../tools/cave-story-controller.cjs');

(async () => {
  assert.equal(requestCredits([{action: 'step', n: 2}, {action: 'step', n: 3}]), 5);
  for (const n of [0, -1, 1.5, 6, '5', undefined, Infinity])
    assert.throws(() => requestCredits([{action: 'step', n}]));
  const calls = [];
  const mock = async (url, opts) => {
    const commands = JSON.parse(opts.body); calls.push(commands);
    return {status: 200, json: async () => commands.map(c => ({ok: true,
      value: c.action === 'eval' ? 'test-nonce' : {batch: 5}}))};
  };
  const ctl = createController({url: 'http://fixture.invalid/ctl', nonce: 'test-nonce', fetchImpl: mock});
  // The actual request boundary must reject grouped credits BEFORE guest fetch.
  for (const commands of [[{action: 'step', n: 5}, {action: 'step', n: 1}],
    Array.from({length: 8}, () => ({action: 'step', n: 5})),
    [{action: 'frozen', mode: 'off'}], [{cmd: 'step:40'}]]) {
    await assert.rejects(ctl.send(commands));
    assert.equal(calls.length, 0);
  }
  await ctl.pulse([39, 90], 4);
  assert.equal(calls.length, 2);
  assert.equal(requestCredits(calls[1]), 5);
  assert.deepEqual(calls[1].filter(c => c.cmd).map(c => c.cmd),
    ['keydown:39', 'keydown:90', 'keyup:39', 'keyup:90']);
  await ctl.move([39, 90], 20);
  assert.equal(calls.length, 12);
  assert(calls.every(c => requestCredits(c) <= 5));
  assert.deepEqual(calls.at(-1).filter(c => c.cmd).map(c => c.cmd), ['keyup:39', 'keyup:90']);
  let closed = true;
  const ended = createController({url: '', nonce: 'test-nonce', isClosed: () => closed, fetchImpl: mock});
  await assert.rejects(ended.send({action: 'step', n: 1}));
  assert.equal(calls.length, 12);
  let wrongCalls = 0;
  const wrong = createController({url: '', nonce: 'expected', fetchImpl: async () => {
    wrongCalls++; return {status: 200, json: async () => [{ok: true, value: 'wrong'}]};
  }});
  await assert.rejects(wrong.send({action: 'step', n: 1}), /nonce/);
  await assert.rejects(wrong.send({action: 'step', n: 1}), /closed/);
  assert.equal(wrongCalls, 1, 'wrong nonce must never grant guest credits');
  let release;
  const waiting = createController({url: '', nonce: 'test-nonce', fetchImpl: async (...args) => {
    await new Promise(r => { release = r; }); return mock(...args);
  }});
  const first = waiting.send({action: 'step', n: 1});
  await assert.rejects(waiting.send({action: 'step', n: 5}), /pending/);
  release(); await new Promise(r => setImmediate(r)); release(); await first;
  await ctl.send({action: 'quit'});
  await assert.rejects(ctl.send({action: 'step', n: 1}), /closed/);
  console.log('Cave Story controller: grouped rejection before transport, nonce, balance, ACK serialization and closure PASS');
})().catch(e => { console.error(e); process.exitCode = 1; });
