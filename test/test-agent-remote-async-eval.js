'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Import the real browser module unchanged. Eval needs no DOM; a data URL
// lets this CommonJS test exercise its ES-module exports directly in Node.
async function main() {
  const source = fs.readFileSync(path.join(__dirname, '../lib/agent-remote.js'), 'utf8');
  const remote = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
  const fixture = '__agentRemoteAsyncEvalTest';
  const calls = [];
  let release;
  globalThis[fixture] = {
    calls,
    gate: new Promise(resolve => { release = resolve; }),
  };
  const command = (id, code) => ({ id, action: 'eval', code });
  try {
    assert.deepEqual(await remote.runCommands([
      command(1, '({ value: 7, tick: 42n })'),
      command(2, 'undefined'),
      command(3, 'Promise.resolve({ records: [{ sequence: 1 }], tick: 42n })'),
    ]), [
      { id: 1, ok: true, value: { value: 7, tick: '0x2a' } },
      { id: 2, ok: true, value: null },
      { id: 3, ok: true, value: { records: [{ sequence: 1 }], tick: '0x2a' } },
    ]);

    const pending = remote.runCommands([
      command('first', `${fixture}.calls.push('started'); ${fixture}.gate.then(value => { ${fixture}.calls.push('resolved'); return value; })`),
      command('second', `${fixture}.calls.push('second'); 'done'`),
    ]);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(calls, ['started'], 'later commands must wait for async eval');
    release({ observed: true });
    assert.deepEqual(await pending, [
      { id: 'first', ok: true, value: { observed: true } },
      { id: 'second', ok: true, value: 'done' },
    ]);
    assert.deepEqual(calls, ['started', 'resolved', 'second']);

    assert.deepEqual(await remote.runCommands([
      command(4, 'Promise.reject(new Error("observer retired"))'),
      command(5, 'throw new Error("sync failure")'),
      command(6, '({ then(resolve) { resolve({ thenable: true }); } })'),
      command(7, 'Promise.resolve(undefined)'),
      command(8, '({ get then() { throw new Error("then lookup"); } })'),
      command(9, '"still running"'),
      command('cycle', '(() => { const v = {}; v.self = v; return Promise.resolve(v); })()'),
      command('json-throw', 'Promise.resolve({ toJSON() { throw new Error("cannot encode"); } })'),
      command('string-throw', 'Promise.resolve({ toJSON() { throw new Error("cannot encode"); }, toString() { throw new Error("cannot print"); } })'),
      command('after-serialization', '"batch continues"'),
    ]), [
      { id: 4, ok: false, error: 'observer retired' },
      { id: 5, ok: false, error: 'sync failure' },
      { id: 6, ok: true, value: { thenable: true } },
      { id: 7, ok: true, value: null },
      { id: 8, ok: false, error: 'then lookup' },
      { id: 9, ok: true, value: 'still running' },
      { id: 'cycle', ok: true, value: '[object Object]' },
      { id: 'json-throw', ok: true, value: '[object Object]' },
      { id: 'string-throw', ok: false, error: 'cannot print' },
      { id: 'after-serialization', ok: true, value: 'batch continues' },
    ]);

    const before = calls.slice();
    assert.deepEqual(await remote.runCommands([
      command(10, `${fixture}.calls.push('forbidden'); Promise.resolve('bad')`),
    ], cmd => remote.commandNeeds(cmd) === 'eval' ? 'eval denied' : null), [
      { id: 10, ok: false, error: 'eval denied' },
    ]);
    assert.deepEqual(calls, before, 'permission denial must precede evaluation');
    assert.deepEqual(await remote.runCommands([
      command('reject-null', 'Promise.reject(null)'),
      command('reject-unprintable', 'Promise.reject(Object.create(null))'),
      command('reject-getter', 'Promise.reject({ get message() { throw new Error("message getter"); } })'),
      command('after-rejection', '"batch survives rejected values"'),
    ]), [
      { id: 'reject-null', ok: false, error: 'null' },
      { id: 'reject-unprintable', ok: false, error: 'unprintable error' },
      { id: 'reject-getter', ok: false, error: 'unprintable error' },
      { id: 'after-rejection', ok: true, value: 'batch survives rejected values' },
    ]);
    console.log('PASS agent-remote async eval: values, ordering, rejection, thenables, permissions');
  } finally {
    delete globalThis[fixture];
  }
  await testTransportLifetime(source);
}

async function testTransportLifetime(source) {
  const saved = new Map(['fetch', 'location', 'navigator', 'window'].map(key =>
    [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const requests = [];
  const calls = [];
  let release;
  globalThis.__agentLifetime = { calls, gate: new Promise(resolve => { release = resolve; }) };
  Object.defineProperty(globalThis, 'location', { configurable: true, value: { href: 'http://page/' } });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'authored-fixture' } });
  globalThis.window = { addEventListener() {}, dispatchEvent() {} };
  globalThis.fetch = (url, options) => new Promise(resolve => {
    requests.push({ url, options, reply: (body, status = 200) => resolve({ status, json: async () => body }) });
  });
  const remote = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64') + '#lifetime');
  const drain = async () => { for (let i = 0; i < 10; i++) await new Promise(resolve => setImmediate(resolve)); };
  try {
    const first = remote.connect('http://old-hub');
    requests[0].reply({ sessionId: 'old' });
    await first;
    requests[1].reply([
      { id: 'old-eval', action: 'eval', code: '__agentLifetime.calls.push("started"); __agentLifetime.gate' },
      { id: 'old-tail', action: 'eval', code: '__agentLifetime.calls.push("stale-tail")' },
    ]);
    await drain();
    assert.deepEqual(calls, ['started']);
    remote.disconnect();
    const second = remote.connect('http://new-hub');
    requests[2].reply({ sessionId: 'new' });
    await second;
    release({ completed: true });
    await drain();
    // Completing a former endpoint's eval cannot run its queued commands or
    // send its result to a replacement endpoint (or start another poller).
    assert.deepEqual(calls, ['started'], 'disconnect must retire the rest of the old batch');
    assert.equal(requests.length, 4, 'old eval must not post or poll the replacement session');
    assert.match(requests[3].url, /^http:\/\/new-hub\/api\/agent\/poll\?s=new$/);
    remote.disconnect();
    requests[3].reply([{ id: 'late-poll', action: 'eval', code: '__agentLifetime.calls.push("late-poll")' }]);
    await drain();
    assert.deepEqual(calls, ['started'], 'a poll response arriving after disconnect must be inert');
    assert.equal(requests.length, 4);
    console.log('PASS agent-remote endpoint lifetime: pending eval, batch tail, reconnect, late poll');

    // A disconnected handshake must not bring the endpoint back to life.
    const retiredHello = remote.connect('http://retired-hub');
    remote.disconnect();
    requests[4].reply({ sessionId: 'retired' });
    assert.equal(await retiredHello, null);
    await drain();
    assert.equal(requests.length, 5, 'retired hello must not start a poll loop');

    // A replacement may connect before the former handshake's JSON arrives.
    const olderHello = remote.connect('http://older-hub');
    const latestHello = remote.connect('http://latest-hub');
    requests[6].reply({ sessionId: 'latest' });
    assert.equal(await latestHello, 'latest');
    requests[5].reply({ sessionId: 'older' });
    assert.equal(await olderHello, null);
    await drain();
    assert.equal(requests.length, 8);
    assert.match(requests[7].url, /^http:\/\/latest-hub\/api\/agent\/poll\?s=latest$/);
    requests[7].reply([{ id: 'fresh', action: 'eval', code: 'Promise.resolve({ current: true })' }]);
    await drain();
    assert.match(requests[8].url, /^http:\/\/latest-hub\/api\/agent\/result\?s=latest$/);
    assert.deepEqual(JSON.parse(requests[8].options.body), {
      s: 'latest', results: [{ id: 'fresh', ok: true, value: { current: true } }],
    });
    remote.disconnect();
    requests[8].reply({ ok: true });
    await drain();
    assert.equal(requests.length, 9, 'a retired result POST must not resume polling');
    console.log('PASS agent-remote endpoint lifetime: retired/overlapping hello, fresh result, retired POST');
  } finally {
    remote.disconnect();
    delete globalThis.__agentLifetime;
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}

main().catch(error => {
  console.error(String(error.stack || error).replace(/data:text\/javascript;base64,[A-Za-z0-9+/=]+(?:#[^:\n]+)?/g,
    'agent-remote.production-module'));
  process.exitCode = 1;
});
