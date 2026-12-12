'use strict';
// 06's threaded x87 fast arms ($th_fpu_reg / $th_fpu_mem_ro, gated by
// $fpu_direct) must leave exactly what the 06 bodies leave. Random x87
// sequences over the forms the arms take -- FLD/FADD/FMUL/FSUB/FSUBR/FST/FSTP
// m32 and m64 through [ebx+disp32] (op 190) and through absolute and SIB
// operands (op 188), FCOM/FCOMP m32/m64, FILD/FIST/FISTP m32, D8/DC/DE
// register arithmetic, FLD ST(i), FXCH, FST/FSTP ST(i), FRNDINT and FNSTSW
// AX -- mixed with what makes them decline:
// FLD m80 images wider than their f64, FILD m64 exact-integer shadows, NaN
// payloads, infinities, denormals, signed zeros, FFREE'd (empty) slots for
// stack underflow and overflow, and FLDCW to every precision and rounding
// control (PC=24 is Direct3D's). Each sequence runs as one block with the
// arms on and again with --no-fpu-direct (every form through the 06 bodies);
// FNSAVE, FSTP m80, FST m64 and FNSTSW stores plus the final register file,
// image metadata, TOP, tags and status word must be byte-identical.
const { checkLoadPeEntry } = require('../lib/process-boot');
const fs = require('fs'), a = require('assert/strict');
const le = x => [x & 255, x >>> 8 & 255, x >>> 16 & 255, x >>> 24 & 255];
const IN = 0xc10000, OUT = 0xc20000, SAVE = 0xc30000, CODE = 0x1840000;
const CWS = [0x027F, 0x007F, 0x047F, 0x087F, 0x0C7F, 0x037F, 0x0E7F, 0x0272];

function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s; }; }

// [ebx+disp32] ModRM for /reg: mod 10, rm 011 (no SIB, so the decoder emits 190)
const mro = (op, reg, disp) => [op, 0x83 | reg << 3, ...le(disp)];
// The same operand as op 188: absolute [disp32], or SIB [ebx+ebx*1+disp32]
// (EBX = IN, so the disp is IN short)
const m188 = (op, reg, off, sib) => sib ? [op, 0x84 | reg << 3, 0x1b, ...le(off - IN)] : [op, 0x05 | reg << 3, ...le(IN + off)];
// 188 forms: D8 / DC every reg, D9 / DD FLD FST FSTP, DB FILD FIST FISTP
const F188 = [[0xd8, [0, 1, 2, 3, 4, 5, 6, 7]], [0xdc, [0, 1, 2, 3, 4, 5, 6, 7]], [0xd9, [0, 2, 3]], [0xdd, [0, 2, 3]], [0xdb, [0, 2, 3]]];

function gen(r, k) {
  const R = n => r() % n, st = () => R(8);
  const inp = R(32) * 16, out = OUT - IN + k * 16, save = SAVE - IN + k * 112;
  const forms = [
    () => mro(0xd9, 0, inp), () => mro(0xd9, 0, inp),          // FLD m32
    () => mro(0xdd, 0, inp),                                    // FLD m64
    () => mro(0xd8, [0, 1, 4, 5][R(4)], inp),                   // FADD/FMUL/FSUB/FSUBR m32
    () => mro(0xdc, [0, 1, 4, 5][R(4)], inp),                   // ... m64
    () => mro(0xd8, [2, 3, 6, 7][R(4)], inp),                   // FCOM/FCOMP/FDIV/FDIVR m32 (06)
    () => mro(0xd9, 2 + R(2), out), () => mro(0xd9, 3, out),    // FST/FSTP m32
    () => mro(0xdd, 2 + R(2), out),                             // FST/FSTP m64
    () => [0xd8, 0xc0 | [0, 1, 4, 5][R(4)] << 3 | st()],        // D8 arith ST, ST(i)
    () => [0xdc, 0xc0 | [0, 1, 4, 5][R(4)] << 3 | st()],        // DC arith ST(i), ST
    () => [0xde, 0xc0 | [0, 1, 4, 5][R(4)] << 3 | st()],        // DE arith-and-pop
    () => [0xde, 0xc0 | [0, 1, 4, 5][R(4)] << 3 | 1],           // FADDP ST(1) etc.
    () => [0xd9, 0xc0 | st()], () => [0xd9, 0xc0 | st()],       // FLD ST(i)
    () => [0xd9, 0xc8 | st()],                                  // FXCH ST(i)
    () => [0xdd, 0xd0 | st()], () => [0xdd, 0xd8 | st()],       // FST / FSTP ST(i)
    () => [0xdd, 0xc0 | st()],                                  // FFREE ST(i)
    () => mro(0xdb, 5, inp + 0x200),                            // FLD m80 (wide image, specials)
    () => mro(0xdf, 5, inp),                                    // FILD m64 (raw shadow)
    () => mro(0xdb, 0, inp),                                    // FILD m32
    () => mro(0xd9, 5, 0x400 + R(CWS.length) * 2),              // FLDCW
    () => [0xd9, 0xe0], () => [0xd9, 0xe8], () => [0xd9, 0xee], // FCHS, FLD1, FLDZ
    () => mro(0xdb, 7, out),                                    // FSTP m80
    () => mro(0xdd, 6, save),                                   // FNSAVE (then FRSTOR it back)
    () => [0xdf, 0xe0], () => [0xdf, 0xe0],                     // FNSTSW AX
    () => [0xd9, 0xfc], () => [0xd9, 0xfc],                     // FRNDINT
    () => mro(0xdb, 2 + R(2), out), () => mro(0xdb, 3, out),    // FIST / FISTP m32
    () => mro(0xdc, 2 + R(2), inp),                             // FCOM / FCOMP m64
    () => mro(0xd8, 2 + R(2), inp),                             // FCOM / FCOMP m32
    () => { const [op, regs] = F188[R(F188.length)], reg = regs[R(regs.length)];   // op 188
            return m188(op, reg, (op === 0xd9 || op === 0xdd || op === 0xdb) && reg ? out : inp, R(2)); },
    () => { const [op, regs] = F188[R(F188.length)], reg = regs[R(regs.length)];
            return m188(op, reg, (op === 0xd9 || op === 0xdd || op === 0xdb) && reg ? out : inp, R(2)); },
    () => [0x0f, 0x6f, 0xc0 | R(8) << 3 | R(8)],                // MOVQ mm, mm: an MMX write pends
    () => [0x0f, 0x77],                                         // EMMS
  ];
  const f = forms[R(forms.length)]();
  // FNSAVE reinitializes; restore what it saved so the sequence keeps its stack
  return f[0] === 0xdd && (f[1] & 0x38) === 0x30 ? [...f, ...mro(0xdd, 4, save)] : f;
}

// Operand pool: 32 slots of 16 bytes. Slot words hold f32/f64/int specials;
// +0x200 holds 80-bit images, some wider than f64, NaN payloads, unnormals.
function fill(r, dv, g) {
  // with ties and the FIST m32 range edges (+-0.5, 1.5, 2.5, -0.75, 0.25, +-2^31, 2^31 - 2^7)
  const f32s = [0x7fc12345, 0xffa00001, 0x7f800000, 0xff800000, 0x00000001, 0x807fffff, 0x80000000, 0, 0x3f800001, 0x7f7fffff, 0x00800000, 0x0d000001,
    0x3f000000, 0xbf000000, 0x3fc00000, 0x40200000, 0xbf400000, 0x3e800000, 0x4f000000, 0xcf000000, 0x4effffff];
  // with 2^31 - 0.5, -2^31 - 0.5, +-2^31, -2^31 + 0.5, 2^53 + 2
  const f64s = [[0x7ff80000, 0x00012345], [0xfff40000, 1], [0x7ff00000, 0], [0x00000000, 1], [0x800fffff, 0xffffffff], [0x80000000, 0], [0x47efffff, 0xe0000000], [0x38100000, 0], [0x36a00000, 1],
    [0x41dfffff, 0xffe00000], [0xc1e00000, 0x00100000], [0x41e00000, 0], [0xc1e00000, 0], [0xc1dfffff, 0xffe00000], [0x43400000, 1]];
  for (let i = 0; i < 32; i++) {
    const at = g(IN + i * 16), c = i % 8;
    if (c < 4) { dv.setUint32(at, r(), true); dv.setUint32(at + 4, (r() & 0x3fffffff) | 0x3e000000 | (r() & 0x80000000), true); }
    else if (c === 4) { dv.setUint32(at, f32s[r() % f32s.length], true); dv.setUint32(at + 4, r(), true); }
    else if (c === 5) { const v = f64s[r() % f64s.length]; dv.setUint32(at, v[1], true); dv.setUint32(at + 4, v[0], true); }
    else if (c === 6) { dv.setUint32(at, r() % 2000, true); dv.setUint32(at + 4, r() & 1 ? 0xffffffff : 0, true); }
    else { dv.setUint32(at, r(), true); dv.setUint32(at + 4, r(), true); }
    // 80-bit images at +0x200: normals with low mantissa bits (wider than f64),
    // f64-exact normals, NaN payloads, infinities, denormals, zeros
    const x = g(IN + 0x200 + i * 16), k = r() % 6, e = 0x3fff + (r() % 40) - 20, s = r() & 1 ? 0x8000 : 0;
    const hi = (r() | 0x80000000) >>> 0, lo = k === 1 ? r() & ~0x7ff : r();
    if (k <= 1) { dv.setUint32(x, lo, true); dv.setUint32(x + 4, hi, true); dv.setUint16(x + 8, s | e, true); }
    else if (k === 2) { dv.setUint32(x, r(), true); dv.setUint32(x + 4, 0xc0000000 | r() & 0x3fffffff, true); dv.setUint16(x + 8, s | 0x7fff, true); }
    else if (k === 3) { dv.setUint32(x, 0, true); dv.setUint32(x + 4, 0x80000000, true); dv.setUint16(x + 8, s | 0x7fff, true); }
    else if (k === 4) { dv.setUint32(x, r(), true); dv.setUint32(x + 4, r() & 0x7fffffff, true); dv.setUint16(x + 8, s, true); }
    else { dv.setUint32(x, 0, true); dv.setUint32(x + 4, 0, true); dv.setUint16(x + 8, s, true); }
  }
  CWS.forEach((cw, i) => dv.setUint16(g(IN + 0x400 + i * 2), cw, true));
}

// One module instance; arm(on, seed, code) runs a sequence from the seeded start
// with $fpu_direct = on and returns the digest.
async function instance(file) {
  const bytes = fs.readFileSync(file), mod = await WebAssembly.compile(bytes);
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true }), imports = {};
  for (const i of WebAssembly.Module.imports(mod)) (imports[i.module] ||= {})[i.name] = i.kind === 'memory' ? memory : i.name === 'math_log2' ? Math.log2 : i.name === 'math_pow2' ? x => 2 ** x : () => 0;
  const e = (await WebAssembly.instantiate(mod, imports)).exports, mem = new Uint8Array(memory.buffer), dv = new DataView(memory.buffer), g = x => e.guest_to_wasm(x) >>> 0;
  const pe = fs.readFileSync('test/binaries/notepad.exe'); mem.set(pe, e.get_staging()); a(checkLoadPeEntry(e.load_pe(pe.length))); e.set_fault_unmapped(2); e.set_uop(0);
  a(typeof e.set_fpu_direct === 'function', 'set_fpu_direct export');
  const wr = (at, b) => b.forEach((v, i) => e.guest_write8(at + i, v));
  const step = (at, budget) => { e.clear_yield(); e.set_eip(at); e.run(budget); };
  const map = require('../tools/region-layout').layout().regions, base = n => { const x = map.find(r => r.name === '$' + n); a(x, n); return x.base; };
  const FP = base('FPU_FILE'), META = base('FPU_IMAGE_META');
  const digest = () => ({
    out: Buffer.from(mem.subarray(g(OUT), g(OUT) + 64 * 16)).toString('hex'),
    save: Buffer.from(mem.subarray(g(SAVE), g(SAVE) + 64 * 112)).toString('hex'),
    mmx: Array.from({ length: 8 }, (_, i) => BigInt.asUintN(64, e.get_mmx(i)).toString(16)).join(),
    meta: Buffer.from(mem.subarray(META, META + 20)).toString('hex'),
    fpu: Buffer.from(mem.subarray(FP, FP + 64)).toString('hex'),
    top: e.get_fpu_top(), tags: e.get_fpu_tags(), eax: e.get_eax() >>> 0,
  });
  function reset(r) {
    e.set_esp(0x1108000);
    mem.fill(0, g(OUT), g(OUT) + 64 * 16); mem.fill(0, g(SAVE), g(SAVE) + 64 * 112);
    fill(r, dv, g);
    // FNINIT, a random control word, then a stack: m80 images, FILD m64
    // shadows and f64 values, leaving one to three slots empty
    // FNINIT keeps the slots' values and MMX bytes, which an empty slot's
    // read and a MOVQ see: overwrite all of them first so no run leaks into
    // the next.
    const pre = [0xdb, 0xe3, 0xbb, ...le(IN)];
    for (let m = 0; m < 8; m++) pre.push(0x0f, 0x6f, 0x83 | m << 3, ...le(r() % 32 * 16));
    pre.push(0x0f, 0x77);
    for (let i = 0; i < 8; i++) pre.push(...mro(0xdd, 0, r() % 32 * 16));
    pre.push(0xdb, 0xe3, ...mro(0xd9, 5, 0x400 + r() % CWS.length * 2));
    const n = 4 + r() % 4;
    for (let i = 0; i < n; i++) pre.push(...[mro(0xdb, 5, 0x200 + r() % 32 * 16), mro(0xdf, 5, r() % 32 * 16), mro(0xdd, 0, r() % 32 * 16)][r() % 3]);
    wr(CODE + 0x8000, [...pre, 0xeb, 0xfe]); step(CODE + 0x8000, 60); e.set_eax(r());
  }
  return (on, seed, code) => { e.set_fpu_direct(on); reset(rng(seed + 1)); wr(CODE, code); step(CODE, 400); const d = digest(); e.set_fpu_direct(1); return d; };
}

// REF_WASM (or a second argument) names an older module whose 06 bodies are
// the reference: the fast arms here against --no-fpu-direct THERE, which
// also covers this build's $fpu_pc24 against the one before it.
async function run(file = process.env.WINE_ASSEMBLY_WASM || 'build/wine-assembly.wasm', ref = process.env.REF_WASM || null, cases = +(process.env.FUZZ_CASES || 400)) {
  const armF = await instance(file), armP = ref ? await instance(ref) : armF;
  const rows = []; let failures = 0, compared = 0;
  for (let c = 0; c < cases; c++) {
    const seed = 0x2545f491 ^ (c * 2654435761), r0 = rng(seed);
    const n = 4 + r0() % 40, seq = Array.from({ length: n }, (_, k) => gen(r0, k % 64));
    const code = [...seq.flat(), 0xeb, 0xfe];
    const fast = armF(1, seed, code), plain = armP(0, seed, code);
    compared++;
    if (JSON.stringify(fast) !== JSON.stringify(plain)) {
      failures++;
      const diff = Object.keys(fast).filter(k => fast[k] !== plain[k]);
      rows.push({ c, seed, seq: seq.map(b => Buffer.from(b).toString('hex')), diff, fast: diff.map(k => fast[k].toString().slice(0, 160)), plain: diff.map(k => plain[k].toString().slice(0, 160)) });
    }
  }
  return { module: file, ref, cases: compared, failures, rows };
}
module.exports = { run };
if (require.main === module) run(process.argv[2], process.argv[3]).then(r => {
  console.log(JSON.stringify({ module: r.module, ref: r.ref, cases: r.cases, failures: r.failures }));
  for (const row of r.rows.slice(0, 5)) console.log(JSON.stringify(row));
  if (r.failures) process.exitCode = 1;
  else console.log('PASS x87 fast arms == 06 bodies');
}).catch(err => { console.error(err); process.exitCode = 2; });
