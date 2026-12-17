'use strict';
const assert = require('node:assert/strict');
const P = require('../tools/wasm-replay-profile.cjs');

const options = { ctl: '/task/control', ack: '/task/ack', output: '/task/out',
  counter: '/task/cpurun', executable: '/engine/actual-sm', engineFlags: ['--wasm-compiler=ion'],
  frequency: 997, engineEnvironment: { IONPERF: 'func', PERF_SPEW_DIR: '/task/out' } };
const sampled = P.sampledCommand(options), counted = P.countedCommand(options);
assert.deepEqual(counted.slice(counted.indexOf('--')), sampled.slice(sampled.indexOf('--')),
  'same actual engine child, privilege drop, explicit environment and wait4 counter');
assert.deepEqual(counted.slice(0, 7), ['-n', 'perf', 'stat', '-x,', '-e', 'instructions:u,cycles:u,task-clock', '--delay=-1']);
assert(counted.includes('--control=fifo:/task/control,/task/ack'));
assert(counted.includes('/task/out/perf-stat.csv'));
assert(!counted.includes('record'));
assert.throws(() => P.countedCommand({ ...options, engineEnvironment: { 'bad-key': 'x' } }), /environment/);

const rows = ['1000000,,instructions:u,1234567,100.00,,',
  '2000000,,cycles:u,1234567,100.00,,', '1.234567,msec,task-clock,1234567,100.00,1.000,CPUs utilized'];
const good = '# started on a quiet host\n' + rows.join('\n') + '\n';
const r = P.parsePerfCounters(good);
assert.equal(r.instructions, 1000000); assert.equal(r.cycles, 2000000);
assert.equal(r.taskClockMilliseconds, 1.234567); assert.equal(r.raw.length, 3);
for (const replacement of ['<not supported>', '<not counted>', 'NaN', 'Infinity', '-1', '0', '', '1.5', '9007199254740992']) {
  assert.throws(() => P.parsePerfCounters(good.replace('1000000,,', replacement + ',,')), /counter/);
}
for (const percent of ['99.99', '50.00', '', 'NaN']) {
  assert.throws(() => P.parsePerfCounters(good.replace('100.00', percent)), /counter/);
}
for (const runtime of ['', '0', '-1', 'NaN', '1.5', '9007199254740992']) {
  assert.throws(() => P.parsePerfCounters(good.replace('1234567', runtime)), /counter/);
}
assert.throws(() => P.parsePerfCounters(good.replace('1.234567,msec', '1.234567,seconds')), /counter/);
assert.throws(() => P.parsePerfCounters(rows.slice(0, 2).join('\n')), /missing/);
assert.throws(() => P.parsePerfCounters(good + rows[0]), /counter/);
assert.equal(P.parsePerfCounters(rows.toReversed().join('\r\n')).instructions, 1000000);
console.log('PASS counted native replay command and strict raw hardware-counter receipt controls');
