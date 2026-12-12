'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../lib/guest-worker'), 'utf8');
function fixture(query, fail = false) {
  const rows = [], imports = [];
  const context = { URL, performance, setTimeout, clearTimeout,
    location: { href: 'https://example.invalid/lib/guest-worker.js?v=pinned' + query },
    postMessage: row => rows.push(row),
    importScripts(...urls) { imports.push(urls); if (fail) throw Error('import refused'); },
    GuestRpc: require('../lib/guest-rpc'), RenderWorker: require('../lib/render-worker'),
    ThreadSendWaits: require('../lib/thread-send-waits') };
  context.self = context;
  vm.createContext(context);
  if (fail) assert.throws(() => vm.runInContext(source, context), /import refused/);
  else vm.runInContext(source, context);
  return { rows, imports, context };
}
const ordinary = fixture('');
assert.equal(ordinary.rows.length, 0, 'default emits no startup messages');
const observed = fixture('&startupStages=1');
assert.deepEqual(observed.imports, ordinary.imports, 'same one batched import and versioned URLs');
assert.equal(observed.imports.length, 1);
assert.deepEqual(observed.rows.map(r => r.stage), ['script-enter', 'imports-enter', 'imports-complete']);
assert(observed.rows.every(r => r.sourceURL.endsWith('v=pinned&startupStages=1') && Number.isFinite(r.at)));
const failed = fixture('&startupStages=1', true);
assert.deepEqual(failed.rows.map(r => r.stage), ['script-enter', 'imports-enter']);
vm.runInContext("for(let i=0;i<100;i++) startupStage('probe', 23, 1)", observed.context);
assert.equal(observed.rows.length, 16, 'bounded independently of reinitialization');
assert.deepEqual(observed.rows.map(r => r.sequence), Array.from({length:16}, (_,i) => i+1));
assert.equal(observed.rows.at(-1).endpointIdentity, 23);
assert.equal(fixture('&startupStages=true').rows.length, 0, 'explicit exact opt-in');
console.log('PASS passive startup stages: default off, batch/version preserved, failure boundary, bounded messages');
