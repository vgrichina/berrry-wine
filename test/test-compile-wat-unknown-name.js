#!/usr/bin/env node
// A name that does not resolve must fail the build, not warn.
//
// compile-wat used to print "unknown func: $x" and resolve the name to 0.
// Index 0 is the first import ($host_log), so a call to a handler that did not
// exist became a call to that, with the wrong arity, and never popped ESP for
// the guest's stdcall args. It validated anyway: every dispatch arm ends in
// (return), and return is stack-polymorphic, so the leftover operands were
// erased by the unreachable rule. Three handlers were shipping that way, and
// what had actually happened to them was that a bad edit ate the "(func " off
// the front of their definitions -- for weeks, silently.
//
// The full tree is now compiled by the WATX compiler (lib/compile-wat.js's
// compileWat was retired for full-tree builds in 24b79256 and cannot lower
// region operands), so the ghost is injected into the canonical closure through
// test/compile-src.js: exactly what tools/build.sh ships.

const assert = require('assert');
const { compileSrcWasm } = require('./compile-src');

// Inject the bad form into a real build so this exercises the same path the
// build does, rather than a hand-made module that proves nothing about it.
// Fragments are self-balanced (the module wrapper lives in the closure), so
// APPEND to 13-exports.wat.
function build(extra) {
  return compileSrcWasm(extra
    ? (file, source) => (file === '13-exports.wat' ? `${source}\n${extra}\n` : source)
    : undefined);
}

let checks = 0;

build('');
console.log('PASS  the tree as committed still builds');
checks++;

const cases = [
  ['func', `(func (export "test_calls_a_ghost") (call $handle_ThisHandlerDoesNotExist
      (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0)))`,
  /\$handle_ThisHandlerDoesNotExist/],
  ['global', `(func (export "test_reads_a_ghost") (result i32) (global.get $no_such_global))`,
  /\$no_such_global/],
];

for (const [kind, wat, name] of cases) {
  let err = null;
  try {
    build(wat);
  } catch (e) {
    err = e;
  }
  assert(err, `an unknown ${kind} must fail the build, but it compiled`);
  assert(/unknown/i.test(err.message) && name.test(err.message),
    `the error must name the problem, got: ${err.message}`);
  console.log(`PASS  an unknown ${kind} fails the build: ${err.message.trim().slice(0, 200)}`);
  checks++;
}

console.log(`\n${checks}/${checks} checks passed`);
