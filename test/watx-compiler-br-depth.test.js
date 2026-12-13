// test/watx-compiler-br-depth.test.js -- a `$label` branch that crosses an UNNAMED
// block or loop must count that scope.
//
// Bug (fixed 2026-12-13, tools/watx-src/CHANGELOG.md): codegen resolves `$label` by its
// position in func.blockLabels, and only labeled block/loop (and `if`, via a sentinel)
// pushed an entry. `(block $out (block (br $out)))` emitted `br 0`; the uop AOT JIT
// generator's `(block $F0 (loop $top (block (if c (then (br $F0))))))` landed on `$top`.
//
// Expected values below are what wat2wasm's encoding of the same text returns
// (scratch/runs/20261213-watx-brdepth). Each case returns 1 when the branch stops one
// scope short, 2 when it reaches the label, 99 when a loop guard trips.
//
// Run: node test/watx-compiler-br-depth.test.js
'use strict';
const path = require('path');
const { compile } = require(path.join(__dirname, '..', 'tools', 'watx.js'));

let pass = 0, fail = 0;
function ck(name, ok, got) {
  if (ok) { pass++; console.log(`  PASS ${name}`); }
  else { fail++; console.log(`  FAIL ${name}${got === undefined ? '' : ` (${got})`}`); }
}

const P = '(param $c i32) (result i32) (local $n i32)';
const guard = '(local.set $n (i32.add (local.get $n) (i32.const 1))) (if (i32.gt_u (local.get $n) (i32.const 5)) (then (return (i32.const 99))))';
const macroDef = '(defmacro (exit-when $x) (block (if $x (then (br $out)))))';
// name: [body, result(c=0), result(c=1)]
const cases = {
  ctrl_if_only:  [`(block $out (if (local.get $c) (then (br $out))) (return (i32.const 1))) (i32.const 2)`, 1, 2],
  blk_if_then:   [`(block $out (block (if (local.get $c) (then (br $out)))) (return (i32.const 1))) (i32.const 2)`, 1, 2],
  blk_flat_br:   [`(block $out (block (br $out)) (return (i32.const 1))) (i32.const 2)`, 2, 2],
  blk_if_else:   [`(block $out (block (if (local.get $c) (then (nop)) (else (br $out)))) (return (i32.const 1))) (i32.const 2)`, 2, 1],
  blk_br_if:     [`(block $out (block (br_if $out (local.get $c))) (return (i32.const 1))) (i32.const 2)`, 1, 2],
  blk_br_table:  [`(block $out (block (block $a (br_table $a $out (local.get $c))) (return (i32.const 3))) (return (i32.const 1))) (i32.const 2)`, 3, 2],
  blk_nested2:   [`(block $out (block (block (br $out))) (return (i32.const 1))) (i32.const 2)`, 2, 2],
  blk_typed_val: [`(block $out (drop (block (result i32) (if (local.get $c) (then (br $out))) (i32.const 0))) (return (i32.const 1))) (i32.const 2)`, 1, 2],
  loop_unnamed:  [`(block $out (loop ${guard} (br $out)) (return (i32.const 1))) (i32.const 2)`, 2, 2],
  loop_if_br:    [`(block $out (loop ${guard} (if (local.get $c) (then (br $out))) (br 0)) (return (i32.const 1))) (i32.const 2)`, 99, 2],
  gen_shape:     [`(block $F0 (loop $top ${guard} (block (if (local.get $c) (then (br $F0)))) (br $top))) (i32.const 2)`, 99, 2],
  numeric_br:    [`(block $out (block (if (local.get $c) (then (br 2)))) (return (i32.const 1))) (i32.const 2)`, 1, 2],
  inner_named:   [`(block $out (block (block $in (br $in)) (if (local.get $c) (then (br $out)))) (return (i32.const 1))) (i32.const 2)`, 1, 2],
  macro_block:   [`(block $out (exit-when (local.get $c)) (return (i32.const 1))) (i32.const 2)`, 1, 2],
};

for (const [name, [body, want0, want1]] of Object.entries(cases)) {
  const src = `${macroDef}\n(func $${name} ${P} ${body})\n(wasm-export "${name}" $${name})`;
  let fn;
  try {
    const r = compile(src, new Map(), { runtimeBuiltins: false, standardWat: true, tailCalls: false });
    fn = new WebAssembly.Instance(new WebAssembly.Module(r.wasmBinary), {}).exports[name];
  } catch (e) {
    ck(name, false, e.message);
    continue;
  }
  const got0 = fn(0), got1 = fn(1);
  ck(name, got0 === want0 && got1 === want1, `c=0 -> ${got0} want ${want0}, c=1 -> ${got1} want ${want1}`);
}

// Encoding: the shortest shape must emit `br 1`, i.e. 0x0C 0x01, not `br 0`.
{
  const r = compile('(func $f (block $out (block (br $out))))\n(wasm-export "f" $f)', new Map(),
    { runtimeBuiltins: false, standardWat: true, tailCalls: false });
  const b = Buffer.from(r.wasmBinary);
  const body = Buffer.from([0x02, 0x40, 0x02, 0x40, 0x0c, 0x01, 0x0b, 0x0b]);
  ck('encoding: (block $out (block (br $out))) -> block block br 1 end end', b.indexOf(body) >= 0, b.toString('hex'));
}

// A label no open scope carries, or a numeric depth that does not parse or is out of
// range, must fail the compile for every branch form. br_table used to resolve all
// of these to depth 0 (the innermost scope) silently (2026-12-13).
const rejects = {
  br_unknown:          ['(block $out (br $nope))', /Unknown branch label '\$nope'/],
  br_if_unknown:       ['(block $out (br_if $nope (local.get $c)))', /Unknown branch label '\$nope'/],
  br_table_unk_target: ['(block $out (br_table $nope $out (local.get $c)))', /Unknown branch label '\$nope'/],
  br_table_unk_dflt:   ['(block $out (br_table $out $nope (local.get $c)))', /Unknown branch label '\$nope'/],
  br_table_grouped:    ['(block $out (br_table (labels $out $nope) $out (local.get $c)))', /Unknown branch label '\$nope'/],
  br_table_out_scope:  ['(block $out (nop)) (block (br_table $out 0 (local.get $c)))', /Unknown branch label '\$out'/],
  br_table_depth_big:  ['(block $out (br_table 0 7 (local.get $c)))', /Invalid branch depth '7'/],
  br_table_depth_junk: ['(block $out (br_table 0 x1 (local.get $c)))', /Invalid branch depth 'x1'/],
};
for (const [name, [body, re]] of Object.entries(rejects)) {
  const src = `(func $${name} (param $c i32) ${body})\n(wasm-export "${name}" $${name})`;
  let msg = null;
  try {
    const r = compile(src, new Map(), { runtimeBuiltins: false, standardWat: true, tailCalls: false });
    if (!r.success) msg = String(r.error);
  } catch (e) { msg = e.message; }
  ck(`rejects ${name}`, msg !== null && re.test(msg), msg === null ? 'compiled' : msg);
}

// The valid numeric spellings keep working: br_table to the function scope (depth 1 here).
{
  const r = compile('(func $f (param $c i32) (block (br_table 0 1 (local.get $c))))\n(wasm-export "f" $f)', new Map(),
    { runtimeBuiltins: false, standardWat: true, tailCalls: false });
  const b = Buffer.from(r.wasmBinary);
  ck('encoding: br_table 0 1 -> 0e 01 00 01', b.indexOf(Buffer.from([0x0e, 0x01, 0x00, 0x01])) >= 0, b.toString('hex'));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
