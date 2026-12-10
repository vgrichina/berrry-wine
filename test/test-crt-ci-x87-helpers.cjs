'use strict';

// MSVC's x87-stack math helpers (_CIsqrt, _CIsin, _CIcos, _CItan, _CIatan,
// _CIasin, _CIacos, _CIlog, _CIlog10, _CIexp, _CIatan2) when msvcrt.dll is not
// loaded as a real PE and the imports bind to the built-in CRT.
//
// Regression: Spelunky Classic's supersound.dll (Vorbis decoder) calls
// _CIlog/_CIexp/_CIsqrt/_CIsin/_CIcos/_CIatan/_CIacos. None had a handler, so
// a launch where msvcrt.dll was not served (the browser page fetches it from
// binaries/dlls/, which is gitignored) trapped the guest at the import thunk
// with "Unreachable code should not be executed" as the title music opened.
//
// https://learn.microsoft.com/en-us/cpp/c-runtime-library/ci-helpers
// /Oi code FLDs the operand(s) and calls the helper with no integer-stack
// arguments; a unary helper replaces ST(0), _CIatan2 takes ST(1)=y, ST(0)=x
// and leaves one result. The callee pops only its return address.
const assert = require('node:assert/strict');
const { compileSrcWasm } = require('./compile-src');
const { createHostImports } = require('../lib/host-imports');

const extra = `
(func (export "test_seed") (param $top i32)
 (call $fpu_reset (i32.const 0x037f))
 (global.set $fpu_top (local.get $top)))
(func (export "test_put") (param $i i32) (param $v f64)
 (call $fpu_set (local.get $i) (local.get $v)))
(func (export "test_st") (param $i i32) (result f64) (call $fpu_get (local.get $i)))
`;

const HELPERS = [
  // name, arity, reference
  ['_CIsqrt', 1, Math.sqrt], ['_CIsin', 1, Math.sin], ['_CIcos', 1, Math.cos],
  ['_CItan', 1, Math.tan], ['_CIatan', 1, Math.atan], ['_CIasin', 1, Math.asin],
  ['_CIacos', 1, Math.acos], ['_CIlog', 1, Math.log], ['_CIlog10', 1, Math.log10],
  ['_CIexp', 1, Math.exp], ['_CIatan2', 2, Math.atan2],
];

// One .text section at RVA 0x1000: a 16-byte stub per helper at 0x1000+16*i,
// then the import descriptor (0x1100), ILT (0x1140), IAT (0x1180), the DLL
// name (0x11c0) and hint/name entries (0x11d0 + 16*i).
function makePe() {
  const b = Buffer.alloc(0x600), pe = 0x80, opt = pe + 24, section = opt + 0xe0;
  const u16 = (p, v) => b.writeUInt16LE(v, p), u32 = (p, v) => b.writeUInt32LE(v, p);
  u16(0, 0x5a4d); u32(0x3c, pe); u32(pe, 0x4550);
  u16(pe + 4, 0x14c); u16(pe + 6, 1); u16(pe + 20, 0xe0); u16(pe + 22, 0x10f);
  u16(opt, 0x10b); u32(opt + 4, 0x400); u32(opt + 16, 0x1000);
  u32(opt + 20, 0x1000); u32(opt + 28, 0x400000);
  u32(opt + 32, 0x1000); u32(opt + 36, 0x200);
  u32(opt + 56, 0x2000); u32(opt + 60, 0x200); u32(opt + 92, 16);
  u32(opt + 104, 0x1100); u32(opt + 108, 40);
  b.write('.text\0\0\0', section, 'ascii');
  u32(section + 8, 0x400); u32(section + 12, 0x1000);
  u32(section + 16, 0x400); u32(section + 20, 0x200); u32(section + 36, 0xe0000060);
  const file = rva => rva - 0x1000 + 0x200;
  HELPERS.forEach(([name, arity], i) => {
    const iat = 0x401180 + 4 * i, code = [0xdd, 0x44, 0x24, 4]; // fld qword [esp+4]
    if (arity === 2) code.push(0xdd, 0x44, 0x24, 12); // fld qword [esp+12]
    code.push(0xff, 0x15, iat & 0xff, (iat >> 8) & 0xff, (iat >> 16) & 0xff, 0, 0xc3);
    b.set(code, file(0x1000 + 16 * i));
    const hint = 0x11d0 + 16 * i;
    b.write(name + '\0', file(hint) + 2, 'ascii');
    u32(file(0x1140 + 4 * i), hint); u32(file(0x1180 + 4 * i), hint);
  });
  u32(file(0x1100), 0x1140); u32(file(0x110c), 0x11c0); u32(file(0x1110), 0x1180);
  b.write('MSVCRT.dll\0', file(0x11c0), 'ascii');
  return b;
}

const view = new DataView(new ArrayBuffer(8));
const bits = v => { view.setFloat64(0, v); return view.getBigUint64(0).toString(16).padStart(16, '0'); };
function close(actual, expected) {
  if (Number.isNaN(expected)) return Number.isNaN(actual);
  if (!Number.isFinite(expected) || expected === 0) return Object.is(actual, expected);
  return Math.abs(actual - expected) <= Math.abs(expected) * 1e-14;
}

// Exact rows pin the values a decoder leans on (log 1, exp 0, sqrt 4, ...),
// the domain edges (log 0, log of a negative, asin 2) and infinities.
const EXACT = {
  _CIsqrt: [[4, 2], [0, 0], [-0, -0], [-1, NaN], [Infinity, Infinity]],
  _CIsin: [[0, 0], [-0, -0], [Infinity, NaN]],
  _CIcos: [[0, 1], [Infinity, NaN]],
  _CItan: [[0, 0]],
  _CIatan: [[0, 0], [Infinity, Math.PI / 2], [-Infinity, -Math.PI / 2]],
  _CIasin: [[0, 0], [1, Math.PI / 2], [-1, -Math.PI / 2], [2, NaN]],
  _CIacos: [[1, 0], [-1, Math.PI], [2, NaN]],
  _CIlog: [[1, 0], [0, -Infinity], [-0, -Infinity], [-1, NaN], [Infinity, Infinity]],
  _CIlog10: [[1, 0], [100, 2], [0, -Infinity], [-1, NaN]],
  _CIexp: [[0, 1], [-Infinity, 0], [Infinity, Infinity]],
};
const SAMPLES = [0.5, -0.25, 0.75, 1.5, 3, 10, 128, 1e-3, -2.5, 0.0078125];

async function main() {
  const bytes = compileSrcWasm((file, source) => file === '13-exports.wat' ? source + extra : source);
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const ctx = { exports: null, getMemory: () => memory.buffer };
  const { host } = createHostImports(ctx);
  Object.assign(host, { memory, log: () => {}, log_i32: () => {}, exit: () => {},
    crash_unimplemented: () => { throw Error('unexpected unimplemented API'); },
    wait_multiple: () => 0, shell_execute: () => 33 });
  const { instance } = await WebAssembly.instantiate(bytes, { host });
  const e = ctx.exports = instance.exports, mem = new Uint8Array(memory.buffer);
  const dv = new DataView(memory.buffer), pe = makePe();
  mem.set(pe, e.get_staging()); assert.equal(e.load_pe(pe.length) >>> 0, 0x401000);
  const thunkBase = e.get_thunk_base() >>> 0;
  HELPERS.forEach(([name], i) => {
    const thunk = e.guest_read32(0x401180 + 4 * i) >>> 0;
    assert(thunk >= thunkBase && thunk < thunkBase + 0x40000, name + ' IAT resolved to a built-in thunk');
  });

  const g = a => e.guest_to_wasm(a) >>> 0, stack = 0x700000;
  const regs = ['eax', 'ecx', 'edx', 'ebx', 'ebp', 'esi', 'edi'];
  const bank = [19.25, -20.5, 21.75, -22.25, 23.5, -24.75];
  const failures = [];
  let calls = 0;
  function call(i, args, top) {
    const [name, arity] = HELPERS[i];
    e.test_seed(top);
    bank.forEach((v, k) => e.test_put(k, v));
    regs.forEach((r, k) => e['set_' + r](0x12345000 + k * 0x101));
    dv.setUint32(g(stack), 0, true);
    dv.setFloat64(g(stack + 4), args[0], true);
    dv.setFloat64(g(stack + 12), arity === 2 ? args[1] : 0, true);
    e.set_esp(stack); e.set_eip(0x401000 + 16 * i); e.run(10000);
    const label = `${name}(${args.slice(0, arity).map(v => Object.is(v, -0) ? '-0' : v)}) TOP${top}`;
    assert.equal(e.get_eip(), 0, label + ' returned through the stub');
    assert.equal(e.get_esp(), stack + 4, label + ' callee popped only its return address');
    assert.deepEqual(regs.map(r => e['get_' + r]() >>> 0),
      regs.map((r, k) => 0x12345000 + k * 0x101), label + ' GPRs preserved');
    // The stub pushes `arity` values; the helper leaves exactly one.
    assert.equal(e.get_fpu_top(), (top + 7) & 7, label + ' one result left on the x87 stack');
    bank.forEach((v, k) => assert.equal(bits(e.test_st(k + 1)), bits(v), label + ' ST' + (k + 1) + ' untouched'));
    calls++;
    return { label, actual: e.test_st(0) };
  }

  for (let i = 0; i < HELPERS.length; i++) {
    const [name, arity, ref] = HELPERS[i];
    const rows = [];
    for (const [x, want] of EXACT[name] || []) rows.push([[x], want, true]);
    if (arity === 1) {
      for (const x of SAMPLES) rows.push([[x], ref(x), false]);
    } else {
      for (const y of [1, -1, 0.5, 3, -2]) for (const x of [1, -1, 2, -0.25]) rows.push([[y, x], ref(y, x), false]);
      rows.push([[0, 1], 0, true], [[1, 0], Math.PI / 2, true], [[0, -1], Math.PI, true]);
    }
    for (const top of [0, 3, 7]) for (const [args, want, exact] of rows) {
      const { label, actual } = call(i, args, top);
      const ok = exact
        ? (Number.isNaN(want) ? Number.isNaN(actual) : close(actual, want))
        : close(actual, want);
      if (!ok) failures.push({ label, actual, want });
    }
  }
  console.log(JSON.stringify({ calls, mismatchCount: failures.length, firstMismatches: failures.slice(0, 20) }, null, 2));
  assert.deepEqual(failures.slice(0, 20), [], '_CI helper results');
  console.log('PASS _CI x87 helpers: 11 MSVCRT imports bind to built-in handlers; x86 FLD/CALL [IAT]/RET, ESP+4, one result on ST(0), GPRs and ST(1..6) preserved');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
