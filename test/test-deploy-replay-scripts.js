'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const deploy = require('../tools/deploy-berrry');
const { pageScripts } = require('./browser-runtime-scripts');

const scripts = deploy.collectReplayScripts();
assert.deepEqual(scripts.map(f => f.name), pageScripts.filter(s => s.startsWith('tools/')));
for (const { name, content } of scripts) {
  assert.match(name, /^tools\/wasm-replay\/[\w-]+\.js$/);
  assert.equal(deploy.neverPublish(name), false);
  assert.equal(deploy.shipsAsSiteText(name), true);
  assert.equal(deploy.deployStage(name), 'runtime');
  assert.equal(content, fs.readFileSync(path.join(__dirname, '..', name), 'utf8'));
}
assert.equal(deploy.shipsAsSiteText('tools/wasm-replay/observe-globals.cjs'), false);
assert.equal(deploy.shipsAsSiteText('tools/wasm-replay/unused.js'), false);
assert.equal(require('../tools/wasm-replay/observe-globals.cjs'),
  require('../tools/wasm-replay/observe-globals.js'));
console.log('Replay script deployment OK');
