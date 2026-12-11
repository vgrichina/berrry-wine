'use strict';
const assert = require('node:assert/strict');
const { cliRegisterFingerprint } = require('../lib/cli-register-fingerprint');
const { createServiceClock } = require('../lib/batch-clock');
const names = ['eax', 'ecx', 'edx', 'ebx', 'esi', 'edi', 'ebp', 'esp'];
// Retain the former fold as the independent oracle, including signed i32
// coercion and the equal-register case that a plain XOR incorrectly hides.
function original(ex) {
  let fp = 0;
  for (const v of [ex.get_eax(), ex.get_ecx(), ex.get_edx(), ex.get_ebx(),
    ex.get_esi(), ex.get_edi(), ex.get_ebp(), ex.get_esp()]) {
    fp = (Math.imul(fp, 0x01000193) ^ (v | 0)) | 0;
  }
  return fp;
}
function exportsFor(values, reads = []) {
  return Object.fromEntries(names.map((n, i) => ['get_' + n, () => { reads.push(n); return values[i]; }]));
}
let seed = 0xdeadbeef;
for (let row = 0; row < 10000; row++) {
  const values = names.map(() => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0));
  const reads = [];
  assert.equal(cliRegisterFingerprint(exportsFor(values, reads)), original(exportsFor(values)));
  assert.deepEqual(reads, names, 'one live read per register, in original order');
}
for (const value of [0, -1, 0x7fffffff, 0x80000000, 0xffffffff]) {
  const values = Array(8).fill(value);
  assert.equal(cliRegisterFingerprint(exportsFor(values)), original(exportsFor(values)));
}
assert.notEqual(cliRegisterFingerprint(exportsFor(Array(8).fill(1))),
  cliRegisterFingerprint(exportsFor(Array(8).fill(2))), 'equal registers must not cancel');
// No cached data: writes in the same memory, a grown/replaced buffer, an
// in-place facade replacement and another process's exports all read afresh.
const memory = new WebAssembly.Memory({initial:1, maximum:2});
let buffer = memory.buffer;
let source = Object.fromEntries(names.map((n,i)=>['get_'+n,()=>new Int32Array(buffer)[i]]));
const checkLive = () => assert.equal(cliRegisterFingerprint(source), original(source));
new Int32Array(buffer).set([1,2,3,4,5,6,7,8]); checkLive();
const first = cliRegisterFingerprint(source);
new Int32Array(buffer)[0] = 100; checkLive();
assert.notEqual(cliRegisterFingerprint(source), first);
memory.grow(1); buffer = memory.buffer;
new Int32Array(buffer)[7] = -2147483648; checkLive();
source.get_ecx = () => 123456; checkLive();
source = exportsFor(Array(8).fill(-1)); checkLive();
// Exercise the real service-clock facades, including a getter re-entering
// the clock while its export is active. The fold must preserve all calls,
// retired work, clock readings and nested publication/input side effects.
function schedule(fold) {
  const clock = createServiceClock(5000), events = [];
  let blocks = 0, pendingInput = 1, publications = 0;
  const native = {get_blocks_now:()=>blocks, run(n) { blocks += n; pendingInput--; publications++; },
    ...Object.fromEntries(names.map((n,i)=>['get_'+n,()=>{
      events.push([n, blocks, clock.getTicks(), pendingInput, publications]);
      return (blocks + i * 0x3456789) | 0;
    }]))};
  const ex = clock.wrapInstance({exports:native}).exports;
  const result = [];
  for (const budget of [1000,1000,0,640,1024]) {
    ex.run(budget);
    result.push([fold(ex),String(clock.retiredBlocks()),clock.getTicks(),pendingInput,publications]);
  }
  return {events,result};
}
assert.deepEqual(schedule(cliRegisterFingerprint), schedule(original));
// Count the removed iterable work without depending on engine allocation
// elimination. The old path necessarily enters Array's iterator once;
// the replacement never enters it (nor any guest iterable).
const ex = exportsFor([1,2,3,4,5,6,7,8]);
const iterator = Array.prototype[Symbol.iterator];
let iterations = 0, before, after;
try {
  Array.prototype[Symbol.iterator] = function() { iterations++; return iterator.call(this); };
  before = original(ex); assert.equal(iterations,1);
  iterations = 0; after = cliRegisterFingerprint(ex); assert.equal(iterations,0);
} finally { Array.prototype[Symbol.iterator] = iterator; }
assert.equal(after,before);
console.log('PASS 10000 i32 folds; ordered live reads; memory/facade/process replacement; exact service work/clock/input/publication trace; register iterable removed');
