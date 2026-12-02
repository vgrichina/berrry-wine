'use strict';
// No child processes, filesystem persistence, timers, signals or retained runs.
const assert = require('node:assert/strict');
const path = require('node:path');
const {run, runWrapper} = require('../tools/route-scope.cjs');

const receipt = exit => ({exit, signal: null, leaked: false, spawnError: null, disk: null});

async function nested(exit) {
  const events = [], saved = new Map();
  const configPath = path.resolve('route.config.cjs');
  const directory = path.resolve('route-evidence');
  const hooks = name => ({
    options: {deadline: 100, cleanup_deadline: 110},
    postflight: async metadata => {
      assert.deepEqual(saved.get(name + '-close.json'), metadata);
      events.push(name + ':postflight');
    },
    cleanup: async () => { events.push(name + ':cleanup'); },
  });
  const config = {directory, game: {...hooks('scope'), command: ['controller', '--ordinary-route']},
    queue: hooks('launch')};
  const persist = async (filename, metadata) => {
    saved.set(path.basename(filename), structuredClone(metadata));
    events.push(path.basename(filename));
  };
  const game = {...receipt(exit), terminated: null, events: [{kind: 'exit', exit}], tracked: [123]};
  let scopeCode;
  const launchCode = await run('launch', config, configPath, {persist,
    supervise: async (runDir, command, options) => {
      assert.equal(runDir, path.join(directory, 'queue-native'));
      assert.deepEqual(command, [process.execPath, path.resolve(__dirname, '../tools/route-scope.cjs'), 'scope', configPath]);
      assert.equal(options, config.queue.options);
      // Model the scope process exiting with the maintained wrapper's return code.
      scopeCode = await run(command[2], config, command[3], {persist,
        supervise: async (gameDir, gameCommand, gameOptions) => {
          assert.equal(gameDir, path.join(directory, 'game-native'));
          assert.equal(gameCommand, config.game.command);
          assert.equal(gameOptions, config.game.options);
          return game;
        }});
      events.push('scope:exit:' + scopeCode);
      return {...receipt(scopeCode), level: 'injected-queue'};
    }});
  assert.equal(scopeCode, exit);
  assert.equal(launchCode, exit);
  assert.deepEqual(saved.get('scope-close.json'), {receipt: game, error: null});
  assert.deepEqual(saved.get('launch-close.json'), {receipt: {...receipt(exit), level: 'injected-queue'}, error: null});
  assert.deepEqual(events, ['scope-close.json', 'scope:postflight', 'scope:cleanup', 'scope:exit:' + exit,
    'launch-close.json', 'launch:postflight', 'launch:cleanup']);
}

async function failures() {
  const nativeReceipt = {...receipt(null), spawnError: 'injected spawn failure'};
  const events = [];
  assert.equal(await runWrapper({record: 'record',
    postflight: metadata => { assert.equal(metadata.receipt, nativeReceipt); events.push('postflight'); },
    cleanup: () => { events.push('cleanup'); }}, {
    supervise: async () => { throw Object.assign(Error('native failure'), {receipt: nativeReceipt}); },
    persist: (filename, metadata) => {
      assert.equal(metadata.error, 'native failure');
      assert.equal(metadata.receipt, nativeReceipt);
      events.push('record');
    },
  }), 1);
  assert.deepEqual(events, ['record', 'postflight', 'cleanup']);
  for (const failAt of ['persist', 'postflight', 'cleanup']) {
    const calls = [];
    const step = name => async () => { calls.push(name); if (name === failAt) throw Error(name); };
    await assert.rejects(runWrapper({postflight: step('postflight'), cleanup: step('cleanup')}, {
      supervise: async () => receipt(0), persist: step('persist'),
    }), new RegExp(failAt));
    assert.equal(calls.at(-1), 'cleanup');
  }
  // Existing native mappings also survive both wrappers without policy changes.
  for (const r of [{...receipt(0), leaked: [123]}, {...receipt(0), disk: {failure: {message: 'disk'}}},
    {...receipt(null), signal: 'SIGTERM'}]) {
    const {exitStatus} = require('../tools/native-supervise.cjs');
    assert.equal(await runWrapper({}, {supervise: async () => r, persist: () => {}}), exitStatus(r));
  }
}

(async () => {
  await nested(1);
  await nested(0);
  await failures();
  console.log('PASS route-scope: nested failure1/success0, full receipts, postflight/cleanup and error paths');
})().catch(error => { console.error(error); process.exitCode = 1; });
