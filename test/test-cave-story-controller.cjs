'use strict';
const assert = require('node:assert/strict');
const {requestCredits, createController, drainReleasedInput} = require('../tools/cave-story-controller.cjs');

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
  const releases = [{msg: 257, key: 90}, {msg: 257, key: 37}];
  let steps = 0;
  const drainSend = async c => {
    if (c.action === 'step') { steps++; return {frozen:true, ran:1, steps:1}; }
    assert(!/check_input|checkInput|shift\(|splice\(/.test(c.code));
    const queued = steps < 2 ? releases : releases.slice(1);
    // Same eval visibility as the CLI: renderer, not its private inputQueue binding.
    const renderer = {inputQueue:queued.map(e=>({msg:e.msg,wParam:e.key})),_physicalKeys:{37:false,90:false}};
    return new Function('renderer', 'return eval('+JSON.stringify(c.code)+')')(renderer);
  };
  // Two batches without a consumer, then one release, then the remaining one.
  const eventual = async c => {
    const r = await drainSend(c);
    return c.action === 'eval' && steps >= 3 ? {...r, pending:0, releases:[]} : r;
  };
  assert.equal((await drainReleasedInput({send:eventual})).steps, 3);
  steps = 0;
  await assert.rejects(drainReleasedInput({send:drainSend, maxSteps:4}), /did not drain/);
  assert.equal(steps, 4, 'stuck queue must exhaust only its reserved credits');
  for (const n of [-1, 6, NaN, Infinity, 1.5])
    await assert.rejects(drainReleasedInput({send:drainSend, maxSteps:n}), /reserve/);
  const empty = {pending:0, releases:[], physicalKeys:{}};
  assert.equal((await drainReleasedInput({send:async()=>empty, maxSteps:0})).steps, 0);
  await assert.rejects(drainReleasedInput({send:async()=>({...empty,physicalKeys:{90:true}})}), /held/);
  await assert.rejects(drainReleasedInput({send:async()=>({...empty,pending:1,releases:[{msg:256,key:90}]})}), /other than/);
  await assert.rejects(drainReleasedInput({send:async c=>c.action==='step' ? {ran:0} :
    {...empty,pending:2,releases}}), /acknowledgment/);
  let observations = 0;
  await assert.rejects(drainReleasedInput({send:async c=>c.action==='step' ? {frozen:true,ran:1,steps:1} :
    {...empty,pending:2,releases:++observations===1 ? releases : [...releases].reverse()}}), /FIFO/);
  let unknownCalls = 0;
  await assert.rejects(drainReleasedInput({send:async()=>{unknownCalls++;throw Error('UNKNOWN');}}), /UNKNOWN/);
  assert.equal(unknownCalls, 1, 'failed observation must not retry or grant credits');
  let httpSteps = 0, httpCalls = 0;
  const http = createController({url:'',nonce:'closure',fetchImpl:async(_url,opts)=>{
    httpCalls++;
    const commands=JSON.parse(opts.body);
    return {status:200,json:async()=>commands.map(c=>({ok:true,value:
      c.code==='globalThis.__caveTaskNonce' ? 'closure' : c.action==='step' ?
        (httpSteps++,{frozen:true,ran:1,steps:1}) :
        {...empty,pending:httpSteps ? 0 : 2,releases:httpSteps ? [] : releases}}))};
  }});
  await assert.rejects(http.drainReleasedInput({maxSteps:0}), /did not drain/);
  const failedCalls=httpCalls;
  await assert.rejects(http.send({action:'ping'}), /closed/);
  assert.equal(httpCalls,failedCalls,'failed HTTP closure must never contact its old endpoint');
  console.log('Cave Story controller: grouped rejection before transport, nonce, balance, ACK serialization and closure PASS');
})().catch(e => { console.error(e); process.exitCode = 1; });
