#!/usr/bin/env node
'use strict';
// Reusable scope/launch pair for future route controllers. See docs/tools.md.
const fs = require('node:fs');
const path = require('node:path');
const native = require('./native-supervise.cjs');

function persist(filename, metadata) {
  fs.mkdirSync(path.dirname(filename), {recursive: true});
  fs.writeFileSync(filename, JSON.stringify(metadata, null, 2) + '\n', {flag: 'wx'});
}

// Native supervision already finished its process-tree cleanup before returning.
// Record its complete receipt even when supervise throws with e.receipt attached.
async function runWrapper({run, command, options, record, postflight, cleanup}, deps = {}) {
  const metadata = {receipt: null, error: null};
  try {
    try {
      metadata.receipt = await (deps.supervise || native.supervise)(run, command, options);
    } catch (error) {
      metadata.receipt = error.receipt || null;
      metadata.error = String(error.message || error);
    }
    await (deps.persist || persist)(record, metadata);
    if (postflight) await postflight(metadata);
  } finally {
    if (cleanup) await cleanup(metadata);
  }
  // Do not turn receipt persistence or successful postflight into route success.
  return metadata.error ? 1 : native.exitStatus(metadata.receipt);
}

async function run(mode, config, configPath, deps = {}) {
  if (mode !== 'scope' && mode !== 'launch') throw Error('mode must be scope or launch');
  if (!path.isAbsolute(config.directory) || !path.isAbsolute(configPath))
    throw Error('absolute route directory and config path required');
  const stage = mode === 'scope' ? config.game : config.queue;
  return runWrapper({
    run: path.join(config.directory, mode === 'scope' ? 'game-native' : 'queue-native'),
    command: mode === 'scope' ? config.game.command :
      [process.execPath, __filename, 'scope', configPath],
    options: stage.options,
    record: path.join(config.directory, mode + '-close.json'),
    postflight: stage.postflight,
    cleanup: stage.cleanup,
  }, deps);
}

async function main(argv) {
  if (argv.length !== 2 || !['scope', 'launch'].includes(argv[0]))
    throw Error('usage: node tools/route-scope.cjs launch|scope /absolute/route.config.cjs');
  const configPath = path.resolve(argv[1]);
  return run(argv[0], require(configPath), configPath);
}

module.exports = {runWrapper, run, main};
if (require.main === module) main(process.argv.slice(2)).then(code => {
  process.exitCode = code;
}).catch(error => {
  console.error('route-scope: ' + (error.message || error));
  process.exitCode = 1;
});
