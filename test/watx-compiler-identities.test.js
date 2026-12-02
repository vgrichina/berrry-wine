'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { compile } = require('../tools/watx.js');
const Q = require('../tools/perf-crossbuild-qualify.cjs');
const S = require('../tools/wasm-replay/wasm-sigs.js');

const options = { standardWat: true, mode: 'production', tailCalls: false, runtimeBuiltins: false };
function build(source, extra = {}) {
  const r = compile(source, new Map(), { ...options, ...extra });
  assert(r.success, r.error);
  return Buffer.from(r.wasmBinary);
}
function identities(bytes, kind) {
  const sections = WebAssembly.Module.customSections(new WebAssembly.Module(bytes), 'name');
  assert.equal(sections.length, 1);
  const b = Buffer.from(sections[0]); let p = 0;
  const uint = () => { let n = 0, shift = 0, x; do { x = b[p++]; n |= (x & 127) << shift; shift += 7; } while (x & 128); return n >>> 0; };
  while (p < b.length) {
    const id = b[p++], len = uint(), end = p + len;
    if (id === kind) {
      const count = uint(), rows = [];
      for (let i = 0; i < count; i++) { const index = uint(), n = uint(); rows.push([index, b.subarray(p, p + n).toString('utf8')]); p += n; }
      assert.equal(p, end); return rows;
    }
    p = end;
  }
  assert.fail('missing identity subsection ' + kind);
}

test('resolved index spaces include interleaved imports, runtime builtins, globals and anonymous declarations', () => {
  const source = `(import "h" "first" (func $first (result i32)))
    (import "h" "global" (global $external (mut i32)))
    (import "h" "second" (func $second (result i32)))
    (memory 1 1)
    (global $counter (mut i32) (i32.const 17))
    (global i32 (i32.const 23))
    (func $read (export "read") (result i32) (i32.add (global.get $external) (global.get $counter)))
    (func (export "anonymous") (result i32) (call $second))
    (export "counter" (global $counter))`;
  for (const runtimeBuiltins of [false, true]) {
    const named = build(source, { runtimeBuiltins, nameSection: true, facts: true });
    const funcs = runtimeBuiltins ? ['first', 'second', '__region_enter', '__region_alloc', '__region_exit', 'read', '__anonymous_0'] : ['first', 'second', 'read', '__anonymous_0'];
    const globals = runtimeBuiltins ? ['external', 'bump_ptr', 'region_save', 'counter', '__global_3'] : ['external', 'counter', '__global_1'];
    assert.deepEqual(identities(named, 1), funcs.map((n, i) => [i, n]));
    assert.deepEqual(identities(named, 7), globals.map((n, i) => [i, n]));
    // Builtin execution with imported globals has a pre-existing fixed-operand
    // bug; this test exercises declaration identities and explicit guest reads.
    const x = new WebAssembly.Instance(new WebAssembly.Module(named), { h: { first: () => 4, second: () => 9, global: new WebAssembly.Global({ value: 'i32', mutable: true }, 5) } });
    assert.equal(x.exports.read(), 22); assert.equal(x.exports.anonymous(), 9);
    assert.equal(x.exports.counter.value, 17);
    const plain = build(source, { runtimeBuiltins });
    assert.deepEqual(plain, build(source, { runtimeBuiltins, nameSection: false }));
    assert.deepEqual(Q.parts(named).filter(s => s.id !== 0), Q.parts(plain).filter(s => s.id !== 0));
    assert.deepEqual(named, build(source, { runtimeBuiltins, nameSection: true }));
  }
});

test('named emission refuses overwritten declaration identities without changing default policy', () => {
  for (const source of [
    '(import "a" "f" (func $f)) (import "b" "f" (func $f))',
    '(import "a" "f" (func $f)) (func $f)',
    '(func $__region_enter)',
  ]) {
    const r = compile(source, new Map(), { ...options, runtimeBuiltins: true, nameSection: true });
    assert.equal(r.success, false); assert.match(r.error, /identity|Duplicate/);
  }
});

test('empty global space still has an explicit complete map; nontrivial compiler body edit qualifies structurally', () => {
  const src = '(memory 1 1) (func $run (export "run") (result i32) BODY)';
  const layout = b => require('../tools/region-layout-hash.js').appendSection(b, 'TEST');
  const a = layout(build(src.replace('BODY', '(i32.const 7)'), { nameSection: true }));
  const b = layout(build(src.replace('BODY', '(i32.add (i32.const 3) (i32.const 4))'), { nameSection: true }));
  assert.deepEqual(identities(a, 7), []);
  assert.equal(Q.compatible(a, b).kind, 'named-code-only');
  const unnamed = layout(build(src.replace('BODY', '(i32.const 7)')));
  const unnamedB = layout(build(src.replace('BODY', '(i32.add (i32.const 3) (i32.const 4))')));
  assert.throws(() => Q.compatible(unnamed, unnamedB), /complete function\/global/);
  assert.equal(S.parse(a).globals.length, 0);
});

test('maintained qualifier rejects missing, duplicate and changed index identities', () => {
  const u = n => { const a = []; do { let b = n & 127; n >>>= 7; if (n) b |= 128; a.push(b); } while (n); return a; };
  const sec = (id, b) => Buffer.from([id, ...u(b.length), ...b]);
  const src = '(memory 1 1) (global $one i32 (i32.const 1)) (global $two i32 (i32.const 2)) (func $run (export "run") (result i32) BODY)';
  const layout = b => require('../tools/region-layout-hash.js').appendSection(b, 'TEST');
  const a = layout(build(src.replace('BODY', '(i32.const 7)'), { nameSection: true }));
  const b = layout(build(src.replace('BODY', '(i32.add (i32.const 3) (i32.const 4))'), { nameSection: true }));
  const mutate = (bytes, edit) => Buffer.concat([bytes.subarray(0, 8), ...Q.parts(bytes).map(s => sec(s.id, s.id === 0 && s.body.subarray(1, 5).toString() === 'name' ? edit(Buffer.from(s.body)) : s.body))]);
  // Deliberately corrupt only synthetic newly compiled test modules.
  const duplicate = x => { x.set(Buffer.from('one'), x.indexOf(Buffer.from('two'))); return x; };
  assert.throws(() => Q.compatible(mutate(a, duplicate), mutate(b, duplicate)), /incomplete global identities/);
  const wrong = x => { x.set(Buffer.from('two'), x.indexOf(Buffer.from('one'))); return x; };
  assert.throws(() => Q.compatible(a, mutate(b, wrong)), /custom section mismatch/);
  const missing = x => {
    // Drop global subsection 7, leaving module/function names intact.
    const tail = Buffer.from([7, 11, 2, 0, 3, ...Buffer.from('one'), 1, 3, ...Buffer.from('two')]);
    const at = x.indexOf(tail); assert(at >= 0); return x.subarray(0, at);
  };
  assert.throws(() => Q.compatible(mutate(a, missing), mutate(b, missing)), /complete function\/global/);
});

test('snapshot transform preserves compiler identities and names only its appended declarations', () => {
  const W = require('../lib/snapshot/wasm-state.js');
  const source = `(import "h" "f" (func $imported))
    (import "h" "g" (global $external (mut i32)))
    (memory 1 1)
    (global $__snap_run_depth (mut i32) (i32.const 5))
    (func $__snap_run_wrapper (export "run"))`;
  const named = build(source, { nameSection: true }), plain = build(source);
  const twin = W.prepareModuleBytes(named), ordinary = W.prepareModuleBytes(plain);
  assert.deepEqual(identities(twin, 1), [[0, 'imported'], [1, '__snap_run_wrapper'], [2, '__snap_run_wrapper$1']]);
  assert.deepEqual(identities(twin, 7), [[0, 'external'], [1, '__snap_run_depth'], [2, '__snap_run_depth$1']]);
  assert.deepEqual(twin, W.prepareModuleBytes(named));
  assert.deepEqual(Q.parts(twin).filter(s => s.id !== 0), Q.parts(ordinary).filter(s => s.id !== 0));
  assert.equal(WebAssembly.Module.customSections(new WebAssembly.Module(ordinary), 'name').length, 0);
  // Function-only legacy names remain partial: no inferred global identities.
  const u = n => { const a = []; do { let b = n & 127; n >>>= 7; if (n) b |= 128; a.push(b); } while (n); return a; };
  const sec = (id, b) => Buffer.from([id, ...u(b.length), ...b]);
  const partial = Buffer.concat([named.subarray(0, 8), ...Q.parts(named).map(s => {
    if (s.id !== 0) return sec(s.id, s.body);
    const b = Buffer.from(s.body); let p = 5;
    const uint = () => { let n = 0, shift = 0, x; do { x = b[p++]; n |= (x & 127) << shift; shift += 7; } while (x & 128); return n; };
    while (p < b.length) { const start = p, id = b[p++], len = uint(); if (id === 7) return sec(0, b.subarray(0, start)); p += len; }
    assert.fail('global map absent');
  })]);
  const before = WebAssembly.Module.customSections(new WebAssembly.Module(partial), 'name');
  const after = WebAssembly.Module.customSections(new WebAssembly.Module(W.prepareModuleBytes(partial)), 'name');
  assert.deepEqual(after, before);
});
