'use strict';

const assert = require('assert/strict');
const { validateInputCommand, createInputCommandClient } = require('../tools/control-input-command.cjs');
const { startControlSession } = require('./control-session.js');

const valid = { cmd: 'dblclick:315:310' };
const malformed = { action: 'input', spec: valid.cmd };
const options = { timeoutMs: 2000 };
function fixture() {
  const writes = [], pending = [];
  return {
    writes, pending,
    send(command) {
      writes.push(command);
      return new Promise((resolve, reject) => pending.push({ resolve, reject }));
    },
  };
}
const turn = () => new Promise(resolve => setImmediate(resolve));
const observe = promise => promise.then(value => ({ value }), error => ({ error }));

async function main() {
  // Causal old failure: independent sends admit step/capture before input ACK.
  const old = fixture();
  const oldResults = [old.send(malformed), old.send({ action: 'step', n: 20 }), old.send({ cmd: 'png:after.png' })].map(observe);
  old.pending[0].reject(new Error('need {cmd:"action:args"}'));
  old.pending[1].resolve('stepped'); old.pending[2].resolve('captured');
  assert.equal((await Promise.all(oldResults))[0].error.message, 'need {cmd:"action:args"}');
  assert.equal(old.writes.length, 3);

  const badValues = [malformed, { ...valid, action: 'input' }, { ...valid, spec: valid.cmd },
    { ...valid, id: 'foreign' }, {}, [], null, valid.cmd, { cmd: 3 }, { cmd: '' },
    { cmd: ' ' }, { cmd: 'click:1:2\n' }, { cmd: 'click:\0' },
    Object.create({ cmd: valid.cmd }), { get cmd() { throw Error('getter must not execute'); } },
    { ...valid, toJSON() { throw Error('must not serialize'); } }, { ...valid, [Symbol('extra')]: 1 }];
  for (const bad of badValues) {
    assert.throws(() => validateInputCommand(bad), /requires exactly/);
    const f = fixture(), c = createInputCommandClient(f, options);
    const results = await Promise.all([c.input(bad), c.step(20), c.capture('after.png')].map(observe));
    assert(results.every(r => r.error === results[0].error));
    assert.equal(f.writes.length, 0, 'malformed envelope must fail before any write');
  }
  console.log('PASS causal old-failure/new-pass; malformed-before-write and queued actions suppressed');

  const f = fixture(), c = createInputCommandClient(f, options);
  const mutable = { ...valid };
  const input = c.input(mutable), step = c.step(20), capture = c.capture('after.png');
  mutable.cmd = 'click:0:0';
  await turn(); assert.deepEqual(f.writes, [valid]);
  f.pending[0].resolve({ queued: true, batch: 1131 });
  assert.deepEqual(await input, { queued: true, batch: 1131 });
  await turn(); assert.deepEqual(f.writes[1], { action: 'step', n: 20 });
  f.pending[1].resolve('stepped'); assert.equal(await step, 'stepped');
  await turn(); assert.deepEqual(f.writes[2], { cmd: 'png:after.png' });
  f.pending[2].resolve('captured'); assert.equal(await capture, 'captured');
  assert.deepEqual(validateInputCommand(Object.assign(Object.create(null), valid)), valid);

  for (const failure of ['rejected ACK', 'timeout', 'cancel', 'pre-cancel', 'sync throw']) {
    const transport = fixture(), controller = new AbortController();
    if (failure === 'pre-cancel') controller.abort();
    const cause = new Error(failure);
    if (failure === 'sync throw') transport.send = command => { transport.writes.push(command); throw cause; };
    const client = createInputCommandClient(transport, { timeoutMs: failure === 'timeout' ? 10 : 2000, signal: controller.signal });
    const results = [client.input(valid), client.step(20), client.capture('late.png')].map(observe);
    await turn();
    if (failure === 'rejected ACK') transport.pending[0].reject(cause);
    if (failure === 'cancel') controller.abort();
    const settled = await Promise.all(results);
    assert(settled[0].error);
    assert(settled.every(r => r.error === settled[0].error));
    const writes = failure === 'pre-cancel' ? 0 : 1;
    assert.equal(transport.writes.length, writes);
    transport.pending[0]?.resolve({ queued: true }); // Late ACK cannot revive it.
    await turn();
    assert.equal((await observe(client.input(valid))).error, settled[0].error);
    assert.equal(transport.writes.length, writes, 'never replay after failure');
  }
  for (const timeoutMs of [undefined, 0, -1, Infinity, NaN, '10']) {
    assert.throws(() => createInputCommandClient(f, { timeoutMs }), /positive and finite/);
  }
  for (const invoke of [client => client.step(0), client => client.capture('')]) {
    const transport = fixture(), client = createInputCommandClient(transport, options);
    await assert.rejects(invoke(client));
    await assert.rejects(client.input(valid)); assert.equal(transport.writes.length, 0);
  }
  console.log('PASS exact dispatch, ACK ordering, rejected ACK, cancellation, timeout, late ACK and no replay');

  // Real maintained framing/ACK API with a fake child, never test/run.js/a game.
  for (const reject of [false, true]) {
    const session = startControlSession(['-e', `
      require('readline').createInterface({input:process.stdin}).on('line', line => {
        const request=JSON.parse(line);
        process.stdout.write('[ctl] '+JSON.stringify({id:request.id,ok:${!reject},
          value:request,error:'fixture refused'})+'\\n');
      });
    `], { ackTimeoutMs: 2000 });
    try {
      const client = createInputCommandClient(session, options);
      if (reject) {
        const results = await Promise.all([client.input(valid), client.step(20), client.capture('blocked.png')].map(observe));
        assert.match(results[0].error.message, /fixture refused/);
        assert(results.every(r => r.error === results[0].error));
        assert.equal((session.output().match(/\[ctl\]/g) || []).length, 1);
      } else {
        assert.deepEqual(await client.input(valid), { ...valid, id: 'ctl-1' });
        assert.deepEqual(await client.step(20), { action: 'step', n: 20, id: 'ctl-2' });
        assert.deepEqual(await client.capture('after.png'), { cmd: 'png:after.png', id: 'ctl-3' });
      }
    } finally { session.child.kill(); await session.exited; }
  }
  console.log('PASS existing control-session fake-child integration and cleanup');
}

const guard = setTimeout(() => { console.error('FAIL input-command test deadline'); process.exit(1); }, 10000);
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => clearTimeout(guard));
