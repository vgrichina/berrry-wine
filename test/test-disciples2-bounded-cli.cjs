'use strict';
const assert = require('node:assert/strict');
const {createController, credits} = require('../tools/disciples2-bounded-cli.cjs');
const url = 'http://127.0.0.1:19223/ctl';
(async () => {
  let calls = [], terminal = false;
  const mock = async (_url, options) => {
    const cs = JSON.parse(options.body); calls.push(cs);
    return {status: 200, json: async () => cs.map(c => ({ok: true, value: c.action === 'eval' ? 'scope' : {ran: c.n}}))};
  };
  assert.throws(() => createController({url, nonce: 'scope'}), /terminal-scope/);
  assert.throws(() => credits([{action: 'step', n: 3}, {action: 'step', n: 3}]), /five/);
  const ctl = createController({url, nonce: 'scope', isClosed: () => terminal, fetchImpl: mock});
  await assert.rejects(ctl.send([{action: 'step', n: 5}, {action: 'step', n: 1}]), /five/);
  assert.equal(calls.length, 0);
  await ctl.send([{cmd: 'mousedown:480:242'}, {action: 'step', n: 4}, {cmd: 'mouseup:480:242'}, {action: 'step', n: 1}]);
  assert.equal(calls.length, 2);
  terminal = true;
  await assert.rejects(ctl.send({action: 'ping'}), /closed scope/);
  assert.equal(calls.length, 2, 'terminal receipt must prevent even the identity request');
  terminal = false;
  const ended = createController({url, nonce: 'scope', isClosed: () => false, fetchImpl: mock});
  await ended.send({action: 'quit'});
  const atQuit = calls.length;
  await assert.rejects(ended.send({action: 'ping'}), /closed scope/);
  assert.equal(calls.length, atQuit);
  const wrong = createController({url, nonce: 'other', isClosed: () => false, fetchImpl: mock});
  await assert.rejects(wrong.send({action: 'step', n: 1}), /nonce/);
  const atWrong = calls.length;
  await assert.rejects(wrong.send({action: 'ping'}), /closed scope/);
  assert.equal(calls.length, atWrong);
  let lateClosed = false, lateCalls = 0;
  const late = createController({url, nonce: 'scope', isClosed: () => lateClosed,
    fetchImpl: async (...args) => { lateCalls++; const r = await mock(...args); lateClosed = true; return r; }});
  await assert.rejects(late.send({action: 'step', n: 5}), /closed scope/);
  assert.equal(lateCalls, 1, 'closure after nonce must prevent guest credits');
  let failCalls = 0;
  const unknown = createController({url, nonce: 'scope', isClosed: () => false,
    fetchImpl: async () => { failCalls++; throw Error('transport UNKNOWN'); }});
  await assert.rejects(unknown.send({action: 'ping'}), /UNKNOWN/);
  await assert.rejects(unknown.send({action: 'ping'}), /closed scope/);
  assert.equal(failCalls, 1);
  console.log('PASS Disciples II local closure, nonce, grouped credits, quit and sticky UNKNOWN');
})().catch(e => { console.error(e); process.exitCode = 1; });
