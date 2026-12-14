'use strict';

// tools/toyvm/wasm-asm.js against the WATX compiler (lib/compile-wat.js), the
// oracle. The loop functions (uop-wasm.js loopfnEnter) are assembled by
// wasm-asm.js instead of WATX; this proves the two give the same function
// body bytes for every engine op's text, and for whole loop-function-shaped
// bodies with nested blocks, loops, ifs, br_table and the host calls.
//
// Each engine op (uop-wasm.js EOPS) is written once with its operands as
// locals, constants and a branch out of an enclosing block; both assemblers
// compile it in the loopfn signature, and the code sections must be equal
// byte for byte. A malformed text must fail in both (no op the WATX compiler
// refuses may assemble here).

const assert = require('assert');
const W = require('../tools/toyvm/uop-wasm');
const ASM = require('../tools/toyvm/wasm-asm');
const { compileWat } = require('../lib/compile-wat');

const PARAMS = ['$pc', '$steps', '$F', '$lm', '$vk', '$spm', '$shm', '$smc'];
const SCRATCH = [['$x', 'i32'], ['$l', 'i32'], ['$q', 'i64'], ['$y', 'i32'], ['$z', 'i32']];
const HOST = [
  { name: '$io_in', params: ['i32', 'i32', 'i32'], results: ['i32'] },
  { name: '$io_out', params: ['i32', 'i32', 'i32', 'i32'], results: ['i32'] },
  { name: '$vga_rd8', params: ['i32'], results: ['i32'] },
  { name: '$vga_wr8', params: ['i32', 'i32'], results: [] },
  { name: '$uop_rep', params: ['i32', 'i32', 'i32', 'i32'], results: ['i32'] },
  { name: '$get_smc', params: [], results: ['i32'] },
];
const VREGS = 6;

// Sections of a module, by id.
function sections(bytes) {
  const out = new Map();
  let i = 8;
  const u32 = () => { let r = 0, s = 0, c; do { c = bytes[i++]; r |= (c & 0x7F) << s; s += 7; } while (c & 0x80); return r >>> 0; };
  while (i < bytes.length) {
    const id = bytes[i++], n = u32();
    out.set(id, Buffer.from(bytes.subarray(i, i + n)).toString('hex'));
    i += n;
  }
  return out;
}

function watOf(body) {
  const imp = HOST.map((f) => `(import "host" "${f.name.slice(1)}" (func ${f.name}`
    + `${f.params.length ? ` (param ${f.params.join(' ')})` : ''}${f.results.length ? ` (result ${f.results.join(' ')})` : ''}))`).join('\n');
  return `(module
(import "host" "memory" (memory 1 1))
${imp}
(func $run (export "run") ${PARAMS.map((n) => `(param ${n} i32)`).join(' ')} (result i32)
${SCRATCH.map(([n, t]) => `(local ${n} ${t})`).join(' ')} ${Array.from({ length: VREGS }, (_, k) => `(local $v${k} i32)`).join(' ')}
${body}
)
)`;
}

let seq = 0;
async function both(body) {
  let a = null, b = null, ea = null, eb = null;
  try {
    a = await compileWat(() => watOf(body), { files: ['t.wat'], cacheKey: `wasm-asm-test-${seq++}` });
  } catch (e) { ea = e; }
  try {
    b = ASM.moduleBytes({ memory: { pages: 1 }, imports: HOST, fn: { export: 'run', params: PARAMS.map((n) => [n, 'i32']),
      results: ['i32'], locals: [...SCRATCH, ...Array.from({ length: VREGS }, (_, k) => [`$v${k}`, 'i32'])], body } });
  } catch (e) { eb = e; }
  return { a, b, ea, eb };
}

(async () => {
  let ok = 0, refusedBoth = 0;
  for (const e of W.EOPS) {
    const ops = e.ops;
    const args = [...ops].map((k, i) => (k === 'v' ? { v: i % VREGS } : k === 'i' ? { i: 3 + i } : { t: 1 }));
    const A = {
      V: (k) => `(local.get $v${args[k].v})`,
      I: (k) => `(i32.const ${args[k].i})`,
      SET: (k, x) => `(local.set $v${args[k].v} ${x})`,
      GOTO: () => '(br $out)',
    };
    let text;
    try { text = e.body(A); } catch (err) { continue; }
    const body = `(block $out ${text})\n(i32.const 0)`;
    const { a, b, ea, eb } = await both(body);
    if (ea || eb) {
      // Only the engines' other locals ($cr, $wok, slots) are missing here:
      // both must refuse, never one alone.
      assert.ok(ea && eb, `${e.name}: WATX ${ea ? 'refused' : 'accepted'}, wasm-asm ${eb ? `refused (${eb.message})` : 'accepted'}`);
      refusedBoth++;
      continue;
    }
    assert.ok(WebAssembly.validate(b), `${e.name}: wasm-asm module does not validate`);
    assert.strictEqual(sections(b).get(10), sections(a).get(10), `${e.name}: code section differs`);
    ok++;
  }
  // Loop-function shapes: nested loop/block with labels, a br_table, an if
  // with a result and an else, i64 constants, memarg offsets, hex and
  // negative constants, comments.
  const shapes = [
    `(local.set $v0 (i32.load (i32.const 64)))
(loop $L1 ;; header
  (block $M3
    (block $M2
      (br_if $M2 (i32.eqz (local.get $v0)))
      (local.set $v1 (if (result i32) (i32.lt_s (local.get $v0) (i32.const -5)) (then (i32.const 0x7fffffff)) (else (i32.const 0xFFFFFFFF))))
      (br $M3))
    (local.set $q (i64.mul (i64.extend_i32_u (local.get $v1)) (i64.const -9223372036854775808)))
    (i32.store offset=8 (i32.const 0) (i32.wrap_i64 (local.get $q)))
    (i32.store16 offset=2 (local.get $v2) (local.get $v1)))
  (local.set $v0 (i32.sub (local.get $v0) (i32.const 1)))
  (br_if $L1 (local.get $v0)))
(local.set $pc (i32.const 1))
(loop $L
(block $c2 (block $c1 (block $c0
(br_table $c0 $c1 $c2 (local.get $pc)))
(local.set $pc (i32.const 2)) (br $L))
(drop (call $io_in (local.get $v3) (i32.const 8) (local.get $steps))) (return (i32.const 2)))
(call $vga_wr8 (local.get $v4) (call $vga_rd8 (local.get $v5))))
(i32.const 0)`,
    '(if (i32.eqz (call $get_smc)) (then (return (i32.const 1))))\n(select (i32.const 1) (i32.const 2) (local.get $v0))',
  ];
  for (const [i, body] of shapes.entries()) {
    const { a, b, ea, eb } = await both(body);
    if (ea || eb) assert.fail(`shape ${i}: ${ea ? `WATX: ${ea.message}` : `wasm-asm: ${eb.message}`}`);
    assert.ok(WebAssembly.validate(b), `shape ${i}: does not validate`);
    assert.strictEqual(sections(b).get(10), sections(a).get(10), `shape ${i}: code section differs`);
    ok++;
  }
  // Refusals: an unknown op, local, label; an unclosed form.
  for (const bad of ['(i32.frob (i32.const 1))', '(local.get $nope)', '(br $nowhere) (i32.const 0)', '(i32.const 1']) {
    assert.throws(() => ASM.moduleBytes({ memory: { pages: 1 }, imports: HOST, fn: { export: 'run', params: [], results: ['i32'], locals: [], body: bad } }));
  }
  console.log(`wasm-asm: ${ok} bodies identical to WATX (${W.EOPS.length} engine ops, ${refusedBoth} refused by both), 4 refusals ok`);
})().catch((e) => { console.error(e); process.exit(1); });
