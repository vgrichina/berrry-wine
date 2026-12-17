'use strict';

// Generated, bounded correctness fixtures. No game, timing or performance claim.
// --emit=NEW_DIRECTORY writes the actual fixture used by native shells; caller
// owns native supervision, weighted slots and complete stream/process custody.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const Effects = require('../tools/wasm-export-memory-effects.cjs');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

// Serialized unchanged into V8 and SpiderMonkey. A reference observation hashes
// ALL memory at both sides; a comparison observation reuses only that call's
// before digest, and still reads ALL globals at both sides. This is a fixture
// comparison, not a consumer integration or permission to cache across calls.
function nativeControls(moduleBytes, reference, analysis, hash) {
  let checks = 0;
  const check = (v, label) => { if (!v) throw Error(label); checks++; };
  const word = v => typeof v === 'bigint' ? 'i64:' + v : Object.is(v, -0) ? '-0' : v === undefined ? null : v;
  const arg = v => typeof v === 'string' && v.startsWith('i64:') ? BigInt(v.slice(4)) : v;
  const memory = new WebAssembly.Memory({ initial: 2, maximum: 3 });
  const bytes = new Uint8Array(memory.buffer);
  for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 73 + 19) & 255;
  check(hash(new Uint8Array(moduleBytes)) === analysis.module.sha256, 'exact fixture module');
  const ex = new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array(moduleBytes)), { host: { memory } }).exports;
  const globals = () => reference.globalNames.map(n => word(ex[n].value));
  check(JSON.stringify(globals()) === JSON.stringify(reference.initialGlobals), 'all initial globals');
  let referenceChain = '', comparisonChain = '', crossings = 0;
  const observations = [];
  function record(phase, name, value, digest, allGlobals, comparisonDigest) {
    const text = JSON.stringify([phase, name, value, digest, allGlobals]);
    const comparison = JSON.stringify([phase, name, value, comparisonDigest, allGlobals]);
    // Both paths retain the same event, value and complete global observation.
    check(text === comparison, 'complete crossing observations'); crossings++;
    referenceChain += text + '\n'; comparisonChain += comparison + '\n';
  }
  for (const [name, args, expected, changed] of reference.calls) {
    const effect = analysis.exports.find(e => e.name === name);
    check(effect.memoryReadonly === true, 'static proof ' + name);
    const before = globals(), beforeDigest = hash(bytes), length = memory.buffer.byteLength;
    check(beforeDigest === reference.initialMemorySha256, 'reference before SHA');
    record('call', name, args, beforeDigest, before, beforeDigest);
    let result, trapped = false;
    try { result = ex[name](...args.map(arg)); } catch (e) {
      check(e instanceof WebAssembly.RuntimeError && name === 'trap', 'declared native trap'); trapped = true;
    }
    check(memory.buffer.byteLength === length, 'no growth');
    for (let i = 0; i < bytes.length; i++) check(bytes[i] === ((i * 73 + 19) & 255), 'whole memory byte ' + i);
    const after = globals(), afterDigest = hash(bytes), value = trapped ? 'trap' : word(result);
    check(value === expected, 'return reference ' + name);
    check(afterDigest === beforeDigest, 'reference after SHA');
    const actualChanges = after.map((v,i) => JSON.stringify(v) !== JSON.stringify(before[i]) ? i : -1).filter(i => i >= 0);
    check(JSON.stringify(actualChanges) === JSON.stringify(changed), 'exact declared global changes ' + name);
    check(actualChanges.every(i => effect.globalWrites.includes(i)), 'transitive global effect bound');
    record(trapped ? 'throw' : 'return', name, value, afterDigest, after, beforeDigest);
    observations.push({ name, value, before, after, changed: actualChanges, memorySha256: afterDigest });
  }
  check(referenceChain === comparisonChain && crossings === reference.calls.length * 2, 'crossings retained');
  // A refused guest write and a host JS write demonstrate why a static proof
  // never authorizes retaining the digest over an intervening operation.
  check(!analysis.exports.find(e => e.name === 'write').memoryReadonly, 'writer refused');
  ex.write(); check(bytes[131071] === 42 && hash(bytes) !== reference.initialMemorySha256, 'guest write control');
  bytes[131071] = (131071 * 73 + 19) & 255;
  bytes[0] ^= 128; check(hash(bytes) !== reference.initialMemorySha256, 'host write outside proof');
  bytes[0] ^= 128;
  check(hash(bytes) === reference.initialMemorySha256, 'control restoration');
  return { passed: true, checks, crossings, observations, allMemoryBytes: bytes.length,
    allGlobals: reference.globalNames.length, cpu: null, fps: null };
}

async function main() {
  const { compile: compileWat } = require('../tools/watx.js');
  let checks = 0;
  const check = (v, message) => { assert(v, message); checks++; };
  function compile(wat) {
    // WATX takes module fields, without the standard WAT module wrapper.
    const m = compileWat(wat.trim().slice('(module'.length, -1), new Map(), { mode: 'production', runtimeBuiltins: false,
      standardWat: true, tailCalls: true });
    assert(m.wasmBinary, m.error);
    return Buffer.from(m.wasmBinary);
  }
  function classify(wat, expected, reason) {
    const bytes = compile(wat);
    check(WebAssembly.validate(bytes), 'generated fixture must be engine-valid');
    const report = Effects.analyze(bytes), ex = report.exports.find(x => x.name === 'f');
    check((report.supported && !!ex?.memoryReadonly) === expected, JSON.stringify(report));
    if (expected) check(Effects.readonlyExportProof(report, 'f', sha(bytes))?.export === ex);
    if (reason) check(new RegExp(reason).test(ex?.reason || report.refusal), JSON.stringify(report));
    return { bytes, report, ex };
  }
  function rawMemoryFunction(ops, { shared = false, data = false, table = false } = {}) {
    const leb = n => { const out = []; do { const b = n & 127; n >>>= 7; out.push(b | (n ? 128 : 0)); } while (n); return out; };
    const section = (id, payload) => [id, ...leb(payload.length), ...payload];
    const body = [0, ...ops, 0x0b];
    return Buffer.from([0,97,115,109,1,0,0,0,
      ...section(1, [1,0x60,0,0]), ...section(3, [1,0]), ...(table ? section(4, [1,0x70,0,1]) : []),
      ...section(5, shared ? [1,3,1,1] : [1,0,1]),
      ...section(7, [1,1,102,0,0]), ...(data ? section(12, [1]) : []),
      ...section(10, [1,...leb(body.length),...body]), ...(data ? section(11, [1,1,1,120]) : [])]);
  }
  function rawRefusal(ops, options, reason) {
    const bytes = rawMemoryFunction(ops, options);
    check(WebAssembly.validate(bytes), 'raw fixture must be engine-valid');
    const r = Effects.analyze(bytes);
    check(!r.supported || !r.exports[0].memoryReadonly);
    check(new RegExp(reason).test(r.refusal || r.exports[0].reason));
  }

  const fixtureWat = `(module
    (import "host" "memory" (memory 2 3))
    (global $counter (mut i32) (i32.const 77))
    (global $token (mut i64) (i64.const -1))
    (global $single (mut f32) (f32.const -0))
    (global $double (mut f64) (f64.const 17.25))
    (global $fixed i32 (i32.const 19)) (export "__wrg4" (global $fixed))
    (export "__wrg0" (global $counter)) (export "__wrg1" (global $token))
    (export "__wrg2" (global $single)) (export "__wrg3" (global $double))
    (func $leaf (result i32) (global.get $counter))
    (func $middle (result i32) (call $leaf))
    (func (export "get_yield_reason") (result i32) (call $middle))
    (func (export "get_eip") (result i32) (i32.load8_u (i32.const 65535)))
    (func $take (result i32) (local $v i32)
      (local.set $v (global.get $counter)) (global.set $counter (i32.const 0)) (local.get $v))
    (func (export "get_sleep_yielded") (result i32) (call $take))
    (func (export "set_token") (param $v i64) (global.set $token (local.get $v)))
    (func (export "read_token") (result i64) (global.get $token))
    (func (export "numeric") (result i32)
      (local $a i32) (local $b i64) (local $c f32) (local $d f64)
      (local.set $a (i32.const 18))
      (block $out (loop $again (br_if $out (i32.eqz (local.get $a)))
        (local.set $a (i32.sub (local.get $a) (i32.const 1))) (br $again)))
      (local.set $b (i64.const -9223372036854775808))
      (local.set $c (f32.const 1.5)) (local.set $d (f64.const 2.25))
      (i32.extend8_s (i32.add
        (i32.add (select (i32.wrap_i64 (local.get $b)) (i32.const 1) (i32.const 0))
          (i32.trunc_sat_f32_s (local.get $c))) (i32.trunc_f64_s (local.get $d)))))
    (func (export "branch") (param $v i32) (result i32)
      (block $out (block $inner (br_table $inner $out $out (local.get $v))))
      (if (result i32) (local.get $v) (then (i32.const 12)) (else (i32.const 19))))
    (func (export "trap") (unreachable))
    (func (export "write") (i32.store8 (i32.const 131071) (i32.const 42)))
    (func (export "grow") (result i32) (memory.grow (i32.const 0)))
  )`;
  const bytes = compile(fixtureWat), report = Effects.analyze(bytes);
  check(report.supported);
  for (const n of ['get_yield_reason', 'get_eip', 'get_sleep_yielded', 'set_token', 'read_token', 'numeric', 'branch', 'trap'])
    check(!!Effects.readonlyExportProof(report, n, sha(bytes)), n);
  assert.deepEqual(report.exports.find(x => x.name === 'get_sleep_yielded').globalWrites, [0]); checks++;
  assert.deepEqual(report.exports.find(x => x.name === 'set_token').globalWrites, [1]); checks++;
  for (const n of ['write', 'grow', 'missing']) check(Effects.readonlyExportProof(report, n, sha(bytes)) === null);
  assert.throws(() => Effects.readonlyExportProof(JSON.parse(JSON.stringify(report)), 'get_eip', sha(bytes)), /live analysis/); checks++;
  assert.throws(() => Effects.readonlyExportProof(report, 'get_eip', '0'.repeat(64)), /exact module/); checks++;
  assert.throws(() => Effects.readonlyExportProof(report, 'get_eip'), /exact module/); checks++;
  check(Object.isFrozen(report) && Object.isFrozen(report.exports[0].globalWrites));
  const alias = Buffer.from(bytes), original = sha(alias), snap = Effects.analyze(alias);
  alias[0] ^= 1; check(snap.module.sha256 === original && !Effects.analyze(alias).supported);
  const withCustom = Buffer.concat([bytes, Buffer.from([0, 2, 1, 120])]);
  check(Effects.analyze(withCustom).module.sha256 !== report.module.sha256, 'custom bytes are part of identity');
  check(Effects.analyze(withCustom).supported);
  assert.throws(() => Effects.analyze(new Uint8Array(new SharedArrayBuffer(8))), /shared/); checks++;

  // Every scalar load/store width, float immediates and signed LEB boundary.
  for (const op of ['i32.load','i64.load','f32.load','f64.load','i32.load8_s','i32.load8_u','i32.load16_s','i32.load16_u',
    'i64.load8_s','i64.load8_u','i64.load16_s','i64.load16_u','i64.load32_s','i64.load32_u'])
    classify(`(module (memory 1) (func (export "f") (drop (${op} offset=18 (i32.const 0)))))`, true);
  for (const op of ['i32.store','i64.store','f32.store','f64.store','i32.store8','i32.store16','i64.store8','i64.store16','i64.store32']) {
    const type = op.split('.')[0];
    classify(`(module (memory 1) (func (export "f") (${op} offset=19 (i32.const 0) (${type}.const 18))))`, false, 'scalar memory store');
  }
  classify('(module (memory 1) (func (export "f") (drop (memory.size))))', true);
  for (const n of [-2147483648, -65, -1, 0, 18, 19, 127, 128, 2147483647])
    classify(`(module (func (export "f") (result i32) (i32.const ${n})))`, true);
  for (const n of ['-9223372036854775808', '-65', '18', '9223372036854775807'])
    classify(`(module (func (export "f") (result i64) (i64.const ${n})))`, true);
  classify('(module (func (export "f") (drop (f32.const 18.125)) (drop (f64.const 19.25))))', true);
  classify('(module (func $a (result i32) (i32.const 1)) (func (export "f") (result i32) (return_call $a)))', false, 'tail call');
  classify('(module (type $t (func)) (table 1 funcref) (func (export "f") (call_indirect (type $t) (i32.const 0))))', false, 'indirect');
  classify('(module (type $t (func)) (table 1 funcref) (func (export "f") (return_call_indirect (type $t) (i32.const 0))))', false, 'indirect');
  classify('(module (func $a (call $b)) (func $b (call $a)) (func (export "f") (call $a)))', false, 'cycle');
  classify('(module (func $f (export "f") (call $f)))', false, 'cycle');
  classify('(module (import "safe" "get_eip" (func $host)) (func $a (call $host)) (func (export "f") (call $a)))', false, 'unsafe imported call');
  classify('(module (import "host" "f" (func $f)) (export "f" (func $f)))', false, 'unsafe imported call');
  classify('(module (memory 1) (func $write (i32.store (i32.const 0) (i32.const 1))) (func $a (call $write)) (func (export "f") (call $a)))', false, 'store');
  classify('(module (memory 1) (func (export "f") (if (i32.const 0) (then (i32.store (i32.const 0) (i32.const 1))))))', false, 'store');
  classify('(module (memory 1) (func (export "f") (return) (i32.store (i32.const 0) (i32.const 1))))', false, 'store');
  for (const code of ['(drop (memory.grow (i32.const 0)))', '(memory.copy (i32.const 0) (i32.const 0) (i32.const 0))',
    '(memory.fill (i32.const 0) (i32.const 0) (i32.const 0))'])
    classify(`(module (memory 1) (func (export "f") ${code}))`, false, 'grow|bulk');
  rawRefusal([0x41,0,0x41,0,0x41,0,0xfc,8,0,0], { data: true }, 'bulk'); // memory.init
  rawRefusal([0xfc,9,0], { data: true }, 'bulk'); // data.drop also refused
  for (const code of ['(drop (v128.const i32x4 18 19 252 253))', '(drop (v128.load (i32.const 0)))',
    '(v128.store (i32.const 0) (v128.const i32x4 1 2 3 4))', '(v128.store8_lane 0 (i32.const 0) (v128.const i32x4 1 2 3 4))'])
    classify(`(module (memory 1) (func (export "f") ${code}))`, false, 'SIMD');
  for (const name of ['i32.atomic.load', 'i64.atomic.load', 'i32.atomic.load8_u', 'i32.atomic.load16_u',
    'i64.atomic.load8_u', 'i64.atomic.load16_u', 'i64.atomic.load32_u'])
    classify(`(module (memory 1 1 shared) (func (export "f") (drop (${name} offset=252 (i32.const 0)))))`, true);
  for (const [type,widths] of [['i32',['','8','16']],['i64',['','8','16','32']]])for(const width of widths){
    classify(`(module (memory 1 1 shared) (func (export "f")
      (${type}.atomic.store${width} (i32.const 0) (${type}.const 1))))`, false, 'atomic');
    const narrow=width?'_u':'';
    classify(`(module (memory 1 1 shared) (func (export "f")
      (drop (${type}.atomic.rmw${width}.add${narrow} (i32.const 0) (${type}.const 1)))))`, false, 'atomic');
  }
  for (const code of ['(i32.atomic.store (i32.const 0) (i32.const 1))',
    '(drop (i32.atomic.rmw.add (i32.const 0) (i32.const 1)))', '(drop (i32.atomic.rmw.cmpxchg (i32.const 0) (i32.const 1) (i32.const 2)))',
    '(drop (memory.atomic.notify (i32.const 0) (i32.const 0)))', '(atomic.fence)'])
    classify(`(module (memory 1 1 shared) (func (export "f") ${code}))`, false, 'atomic');
  // Decode the COMPLETE memarg, then continue scanning real instructions.
  classify('(module (memory 1 1 shared) (func (export "f") (drop (i32.atomic.load offset=252 (i32.const 4))) (i32.store8 (i32.const 0) (i32.const 1))))', false, 'store');
  for(const ops of [
    [0x41,0,0xfe,0x10,0,0,0x1a], // invalid natural alignment
    [0x41,0,0xfe,0x10,2,0x80], // truncated offset, END is not an instruction here
    [0x41,0,0xfe,0x7f,2,0,0x1a], // unknown atomic subopcode
  ])check(!Effects.analyze(rawMemoryFunction(ops,{shared:true})).supported,'invalid atomic encoding refused');
  rawRefusal([0x41,0,0xd0,0x70,0x26,0], { table: true }, 'unsupported'); // ref.null/table.set

  // Unknown, malformed and unsupported input cannot yield even one proof.
  for (const b of [Buffer.alloc(0), bytes.subarray(0, -1), Buffer.from([0,97,115,109,2,0,0,0]),
    Buffer.concat([bytes, Buffer.from([10,255,255,255,255,15])])]) {
    const r = Effects.analyze(b); check(!r.supported && r.exports.length === 0);
  }
  const simple = compile('(module (func (export "f") (nop)))');
  // Last expression is locals=0,nop,end: replace actual opcode, not a byte grep.
  check(simple[simple.length - 2] === 1);
  for (const op of [0x06,0x14,0x15,0xc5,0xfb,0xff]) {
    const unknown = Buffer.from(simple); unknown[unknown.length - 2] = op;
    check(!Effects.analyze(unknown).supported);
  }

  // Import names cannot certify host code: this host writes and reenters Wasm.
  const reentrant = classify(`(module (import "host" "get_eip" (func $host))
    (memory 1) (export "memory" (memory 0)) (func (export "write") (i32.store8 (i32.const 0) (i32.const 9)))
    (func (export "f") (call $host)))`, false, 'unsafe imported');
  let ex;
  ex = new WebAssembly.Instance(new WebAssembly.Module(reentrant.bytes), { host: { get_eip() { ex.write(); } } }).exports;
  ex.f(); check(new Uint8Array(ex.memory.buffer)[0] === 9);

  const emit = process.argv.find(a => a.startsWith('--emit='))?.slice(7);
  if (emit) {
    fs.mkdirSync(emit); // never overwrite a historical fixture
    fs.writeFileSync(path.join(emit, 'fixture.wat'), fixtureWat);
    fs.writeFileSync(path.join(emit, 'fixture.wasm'), bytes);
    fs.writeFileSync(path.join(emit, 'analysis.json'), JSON.stringify(report, null, 2));
    const calls = [
      ['get_yield_reason', [], 77, []], ['get_eip', [], (65535 * 73 + 19) & 255, []],
      ['get_sleep_yielded', [], 77, [0]], ['get_sleep_yielded', [], 0, []],
      ['set_token', ['i64:123456789012345'], undefined, [1]], ['read_token', [], 'i64:123456789012345', []],
      ['numeric', [], 4, []], ['branch', [0], 19, []], ['branch', [1], 12, []],
      ['trap', [], 'trap', []],
    ];
    // Independent whole-memory SHA reference, plus every global including the
    // immutable one. The native script also compares every byte on each call.
    const initial = Buffer.from(Array.from({ length: 131072 }, (_,i) => (i * 73 + 19) & 255));
    const reference = { initialMemorySha256: sha(initial), calls,
      globalNames: ['__wrg0','__wrg1','__wrg2','__wrg3','__wrg4'],
      initialGlobals: [77, 'i64:-1', '-0', 17.25, 19] };
    fs.writeFileSync(path.join(emit, 'reference.json'), JSON.stringify(reference, null, 2));
    // Portable SHA is read unchanged from the current observer. Node crypto
    // independently supplies the expected module and whole-memory digests.
    const hash = require('../tools/perf-compressed-endpoint-consumer.cjs').portableSha;
    const script = 'print("MEMORY-EFFECTS " + JSON.stringify((' + nativeControls.toString() + ')(' +
      JSON.stringify([...bytes]) + ',' + JSON.stringify(reference) + ',' + JSON.stringify(report) + ',(' + hash.toString() + '))));\n';
    fs.writeFileSync(path.join(emit, 'native-controls.js'), script);
    // Execute the exact serialized body in Node before any native admission.
    const vm = require('node:vm');
    let output;
    vm.runInNewContext(script, { WebAssembly, Uint8Array, print: value => { output = value; } }, { timeout: 30000 });
    const result = JSON.parse(output.slice('MEMORY-EFFECTS '.length));
    check(result.passed && result.crossings === 20 && result.allGlobals === 5);
    fs.writeFileSync(path.join(emit, 'serialized-node-controls.json'), JSON.stringify(result, null, 2));
  }
  console.log(JSON.stringify({ passed: true, checks, fixtureSha256: sha(bytes), cpu: null, fps: null }));
}
main().catch(e => { console.error(e); process.exitCode = 1; });
