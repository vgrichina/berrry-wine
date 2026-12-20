'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { compile } = require('../tools/watx');

// Exercise the actual compiler readers with an unmapped probe which would
// raise if it reached the architectural byte reader. Formation must decline
// without executing or faulting an untaken guest successor.
const source = fs.readFileSync(path.join(__dirname, '../src/07e-uop-compiler.wat'), 'utf8')
  .replace(/;;[^\n]*/g, '');
function func(name) {
  const start = source.indexOf('(func $' + name + ' ');
  assert(start >= 0, name);
  let depth = 0;
  for (let i = start; i < source.length; i++) {
    if (source[i] === '(') depth++;
    if (source[i] === ')' && --depth === 0) return source.slice(start, i + 1);
  }
  throw Error('unclosed ' + name);
}
const result = compile(`
  (import "host" "mapped" (func $guest_addr_mapped (param i32) (result i32)))
  (import "host" "read" (func $gl8 (param i32) (result i32)))
  (global $uc_err (mut i32) (i32.const 0))
  ${func('uc_fail')} ${func('uc_rd8')} ${func('uc_rd32')}
  (export "byte" (func $uc_rd8)) (export "word" (func $uc_rd32))
  (func (export "error") (result i32) (global.get $uc_err))
  (func (export "reset") (param i32) (global.set $uc_err (local.get 0)))
`, new Map(), { mode: 'production', standardWat: true, runtimeBuiltins: false });
assert(result.success, result.error);
const reads = [], data = new Map([[0x1000, 0x80], [0x1001, 0xff], [0x1002, 0x34], [0x1003, 0x12]]);
const e = new WebAssembly.Instance(new WebAssembly.Module(result.wasmBinary), { host: {
  mapped: address => data.has(address) ? 1 : 0,
  read: address => { assert(data.has(address), 'speculative access reached architectural fault'); reads.push(address); return data.get(address); },
} }).exports;
assert.equal(e.byte(0x1000), 0x80);
assert.equal(e.word(0x1000) >>> 0, 0x1234ff80);
assert.equal(e.error(), 0);
reads.length = 0;
assert.equal(e.byte(0x8fc09c7), 0xcc);
assert.equal(e.error(), 3);
assert.deepEqual(reads, []);
e.reset(0);
e.word(0x1002);
assert.equal(e.error(), 3, 'an operand crossing the mapping edge declines too');
assert.deepEqual(reads, [0x1002, 0x1003]);
e.reset(26);
e.byte(0xffffffff);
assert.equal(e.error(), 26, 'preserve an earlier formation failure');
console.log('PASS speculative compiler byte/word probes: mapped data, unmapped successor, operand boundary, prior failure');

// The full-module control also exercises formation's helper recognizers after
// a byte probe declines. Explicit mode keeps the default reader test portable.
if (process.argv.includes('--full')) {
  (async () => {
    const bench = require('../tools/bench-loops');
    const { e } = await bench.newInstance();
    const absent = 0x08fc09c7;
    e.set_uop(1);
    e.set_fault_unmapped(2); // a stray architectural access traps immediately
    assert.equal(e.uop_compile(absent), 0, 'unmapped speculative head declines');
    assert.throws(() => e.guest_read8(absent), WebAssembly.RuntimeError,
      'an actual architectural read of the same byte must still fault');
    console.log('PASS full compiler formation declines unmapped code; actual read still faults');
  })().catch(error => { console.error(error.stack); process.exitCode = 1; });
}
