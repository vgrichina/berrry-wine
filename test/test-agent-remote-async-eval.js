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
    ]), [
      { id: 4, ok: false, error: 'observer retired' },
      { id: 5, ok: false, error: 'sync failure' },
      { id: 6, ok: true, value: { thenable: true } },
      { id: 7, ok: true, value: null },
      { id: 8, ok: false, error: 'then lookup' },
      { id: 9, ok: true, value: 'still running' },
    ]);

    const before = calls.slice();
    assert.deepEqual(await remote.runCommands([
      command(10, `${fixture}.calls.push('forbidden'); Promise.resolve('bad')`),
    ], cmd => remote.commandNeeds(cmd) === 'eval' ? 'eval denied' : null), [
      { id: 10, ok: false, error: 'eval denied' },
    ]);
    assert.deepEqual(calls, before, 'permission denial must precede evaluation');
    console.log('PASS agent-remote async eval: values, ordering, rejection, thenables, permissions');
  } finally {
    delete globalThis[fixture];
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
