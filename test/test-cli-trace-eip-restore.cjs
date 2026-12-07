'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, 'run.js'), 'utf8');
const start = source.indexOf('    // Apply the requested window after restore,');
const end = source.indexOf('    // Hit counters:', start);
assert(start >= 0 && end > start);
const body = source.slice(start, end);
function run({ from = 0, to = -1, requested = true, resolved = true, batches }) {
  const calls = [];
  const tick = new Function('setEntryRange', 'instance', 'threadManager', 'traceEipOn',
    'traceEipArmed', 'TRACE_EIP_FROM', 'TRACE_TO', 'traceEipLo', 'traceEipHi',
    'let traceEipLoopInitialized = false; return batch => {' + body + '};')(
    (...args) => calls.push(args), { exports: 'main' }, 'threads', requested,
    resolved, from, to, 0x400000, 0x480000);
  for (const batch of batches) tick(batch);
  return calls;
}
const states = options => run(options).map(call => call[2]);
assert.deepEqual(states({ batches: [1162, 1163, 1164] }), [true]);
assert.deepEqual(states({ from: 1162, batches: [1162, 1163] }), [true]);
assert.deepEqual(states({ from: 1164, to: 1165, batches: [1162, 1163, 1164, 1165, 1166, 1167] }), [false, true, false]);
assert.deepEqual(states({ to: 1161, batches: [1162, 1163] }), [false]);
assert.deepEqual(states({ from: 1162, to: 1162, batches: [1162, 1163] }), [true, false]);
assert.deepEqual(states({ requested: false, batches: [0, 1162, 1163] }), []);
assert.deepEqual(states({ resolved: false, batches: [1162, 1163] }), [false]);
assert.deepEqual(run({ batches: [1162] })[0], ['main', 'threads', true, 0x400000, 0x480000]);
const restore = source.indexOf('await require(\'../lib/snapshot/run-wiring\').armRunLoop');
assert(restore >= 0 && restore < start,
  'window application must follow strict snapshot restore');
console.log('PASS CLI trace EIP resumed window: late/equal/future/expired/no-option/unresolved/once');
