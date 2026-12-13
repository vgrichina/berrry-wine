#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const filename = require.resolve('../lib/guest-rpc');
const samples = [], sleeps = [];
let clock = [], reads = 0;
const atomics = Object.create(Atomics);
atomics.wait = (_array, _index, _value, duration) => { sleeps.push(duration); return 'timed-out'; };
const sandbox = { module: { exports: {} }, require: createRequire(filename),
  SharedArrayBuffer, Int32Array, Float64Array, Atomics: atomics,
  Date: { now() { reads++; assert(clock.length, 'unexpected clock read'); return clock.shift(); } } };
vm.runInNewContext(fs.readFileSync(filename, 'utf8'), sandbox, { filename });
const rpc = sandbox.module.exports;
const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
const sync = new Int32Array(memory.buffer, rpc.SYNC_TABLE, rpc.SYNC_OBJECTS * rpc.SYNC_ENTRY_INTS);
function publish(count = 0) { sync.set([42, 2, count, 1, 43, 2, 1, 1]); }
function run(times, diagnostic, handles = [42], all = false, timeout = 5) {
  clock = times.slice(); reads = 0; sleeps.length = 0;
  const result = rpc.waitSharedSyncObjects(memory, handles, all, timeout, diagnostic);
  assert.equal(clock.length, 0, 'all declared samples consumed');
  return { result, reads, sleeps: sleeps.slice(), count: sync[2] };
}
const observer = maxRecords => ({ maxRecords, observe(row) { samples.push(row); } });

publish();
const unobserved = run([100, 102, 105], undefined);
assert.deepEqual(unobserved, { result: 258, reads: 3, sleeps: [3], count: 0 });
publish();
assert.deepEqual(run([100, 102, 105], null), unobserved, 'default and explicit off are equivalent');
publish(1);
assert.deepEqual(run([100], undefined), { result: 0, reads: 1, sleeps: [], count: 0 },
  'disabled successful consume takes no diagnostic clock sample');

publish(); samples.length = 0;
assert.equal(run([100, 101, 102, 105, 105], observer(20)).result, 258);
assert.deepEqual(samples.map(x => [x.kind, x.deadline, x.now, x.consumed, x.result]), [
  ['deadline', 105, 100, null, null], ['consume', 105, 101, false, null],
  ['expiry', 105, 102, false, null], ['consume', 105, 105, false, null],
  ['expiry', 105, 105, false, 258],
]);
assert(samples.every(x => Object.isFrozen(x) && Object.isFrozen(x.handles)));
assert.throws(() => { samples[0].handles[0] = 999; }, TypeError);

publish(1); samples.length = 0;
assert.equal(run([100, 110], observer(20)).result, 0);
assert.equal(samples[1].consumed, true);
assert.equal(samples[1].now, 110);
assert.equal(samples[1].deadline, 105);
assert.equal(samples[1].result, 0, 'consume remains before expiry, even for an observed late sample');

for (const maxRecords of [0, -1, 257, Infinity, NaN, 1.5]) {
  publish(1); samples.length = 0;
  assert.equal(run([100], observer(maxRecords)).result, 0);
  assert.equal(samples.length, 0, 'invalid numeric caps disable observation');
}
const capped = observer(1);
publish(1); samples.length = 0;
run([100], capped);
publish(1); run([200], capped);
assert.equal(samples.length, 1, 'lifetime cap cannot reset between waits');
capped.maxRecords = 256;
publish(1); run([300], capped);
assert.equal(samples.length, 1, 'editing configuration cannot replenish a spent budget');

publish(1);
assert.equal(run([100, 101], { maxRecords: 2, observe() { throw Error('diagnostic failure'); } }).result, 0,
  'observer exceptions cannot replace the actual return');
publish(1);
assert.equal(run([100, 101], { maxRecords: 2, observe() { return 258; } }).result, 0,
  'observer return values cannot replace the actual return');
publish(1); samples.length = 0;
assert.equal(run([100, 101], observer(2), [42, 43], true).result, 0);
assert.equal(sync[2], 0); assert.equal(sync[6], 0);
assert.equal(samples[1].result, 0, 'wait-all observes successful consumption');
publish(0); samples.length = 0;
assert.equal(run([100, 101, 105], observer(3), [42, 43], true).result, 258);
assert.equal(sync[6], 1, 'failed wait-all preserves the other token');
assert.equal(samples[2].kind, 'expiry');
assert.equal(samples[2].result, 258);
publish(1); samples.length = 0;
assert.equal(run([120], observer(2), [42], false, 0xffffffff).result, 0);
assert.equal(samples[0].deadline, Infinity);
assert.equal(samples[0].now, null, 'infinite deadline takes no assignment clock sample');

// Cover the production import adapter, not just its exported wait helper.
publish(1); samples.length = 0; clock = [200, 201]; reads = 0;
const posts = [];
const built = rpc.createWorkerImports(memory,
  { wait_single: { params: ['i32', 'i32'], results: ['i32'] } },
  message => posts.push(message.t),
  { getSyncMsgDepth: () => 1, sharedWaitDiagnostic: observer(2) });
assert.equal(built.imports.host.wait_single(42, 5), 0);
assert.equal(samples[0].deadline, 205);
assert.equal(samples[1].consumed, true);
assert.deepEqual(posts, ['nestedWaitBegin', 'nestedWaitEnd']);
assert.equal(clock.length, 0);
console.log('PASS bounded actual nested-wait deadline/consume/expiry diagnostics; default clock/order preserved');
