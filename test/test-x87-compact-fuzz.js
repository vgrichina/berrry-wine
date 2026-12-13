'use strict';
// x87 compact side state (docs/uop-tier-design.md §49): one "needs 80" bit per
// slot ($fpu_ext) replaced the exact-integer shadow and the valid/stale image
// mask. Mode A must be bit-exact against the layout it replaced, so this runs
// random x87/MMX sequences on this build and on a reference build of the old
// layout (X87_COMPACT_REF=<wasm>) and compares every guest-visible byte, arm by
// arm: one block run, one run() per instruction, and installed uop loops
// (threaded pre -> tier body x3 -> threaded tail) with native x87 µops on and
// off. Without a reference it checks the arms against each other only.
// Inputs: f64-exact and full 64-bit m80 mantissas, m80/m64 denormals, NaN
// payloads (m80 and m64), Inf, -0, FILD m64 beyond 2^53, 64-bit constants,
// FLDCW over every PC and RC, FNSAVE/FRSTOR/FNSTENV/FLDENV, FSTP m80, FBSTP,
// FIST(P) m16/m32/m64, FXAM, FCOMI, FCMOV, MMX writes and reads of
// x87-written registers (MOVQ m64, mm). FXSAVE/FXRSTOR are not implemented.
// Mode B (set_x87_double) is inexact by design: its arms are only run and
// counted (block vs stepped vs tier), never compared with Mode A.
const fs = require('fs'), a = require('assert/strict');
const { checkLoadPeEntry } = require('../lib/process-boot');
const le = x => [x & 255, x >>> 8 & 255, x >>> 16 & 255, x >>> 24 & 255];
const IN80 = 0xc10000, IN64 = 0xc11000, INI = 0xc12000, CW = 0xc13000, OUT = 0xc20000, SAVE = 0xc30000, CODE = 0x1840000;
const CWS = [0x037f, 0x027f, 0x007f, 0x0f7f, 0x1332, 0x0e7f, 0x077f, 0x0b7f, 0x067f, 0x0a7f];

function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s; }; }

function gen(r, k) {
  const R = n => r() % n, st = () => R(8), mm = () => R(8);
  const out = OUT + k * 16, save = SAVE + k * 128;
  const i80 = IN80 + R(16) * 16, i64 = IN64 + R(16) * 8, ii = INI + R(8) * 8;
  const mv = [
    () => [0xd9, 0xc0 | st()],                       // FLD ST(i)
    () => [0xd9, 0xc8 | st()],                       // FXCH ST(i)
    () => [0xdd, 0xd0 | st()],                       // FST ST(i)
    () => [0xdd, 0xd8 | st()],                       // FSTP ST(i)
  ];
  const forms = [
    ...mv, ...mv, ...mv,                               // weighted: the moves
    () => [0xdb, 0x2d, ...le(i80)],                    // FLD m80
    () => [0xdb, 0x2d, ...le(i80)],
    () => [0xdb, 0x3d, ...le(out)],                    // FSTP m80
    () => [0xdd, 0x05, ...le(i64)],                    // FLD m64
    () => [0xdd, 0x15, ...le(out)],                    // FST m64
    () => [0xd9, 0x15, ...le(out)],                    // FST m32
    () => [0xd9, 0x05, ...le(i64)],                    // FLD m32
    () => [0xdf, 0x2d, ...le(ii)],                     // FILD m64
    () => [0xdb, 0x05, ...le(ii)],                     // FILD m32
    () => [0xdf, 0x3d, ...le(out)],                    // FISTP m64
    () => [0xdb, 0x1d, ...le(out)],                    // FISTP m32
    () => [0xdf, 0x1d, ...le(out)],                    // FISTP m16
    () => [0xdb, 0x15, ...le(out)],                    // FIST m32
    () => [0xdf, 0x35, ...le(out)],                    // FBSTP m80
    () => [0xd9, 0xe8], () => [0xd9, 0xee],            // FLD1, FLDZ
    () => [0xd9, 0xeb], () => [0xd9, 0xe9],            // FLDPI, FLDL2T
    () => [0xd8, 0xc0 | st()],                         // FADD ST, ST(i)
    () => [0xd8, 0xc8 | st()],                         // FMUL ST, ST(i)
    () => [0xd8, 0xe0 | st()],                         // FSUB ST, ST(i)
    () => [0xd8, 0xf0 | st()],                         // FDIV ST, ST(i)
    () => [0xde, 0xc0 | st()],                         // FADDP ST(i), ST
    () => [0xdc, 0x05, ...le(i64)],                    // FADD m64
    () => [0xd8, 0xd0 | st()],                         // FCOM ST(i)
    () => [0xdd, 0xe0 | st()],                         // FUCOM ST(i)
    () => [0xdb, 0xf0 | st()],                         // FCOMI ST, ST(i)
    () => [0xda, 0xc0 | st()],                         // FCMOVB ST, ST(i)
    () => [0xd9, 0xe5],                                // FXAM
    () => [0xd9, 0xe0], () => [0xd9, 0xe1],            // FCHS, FABS
    () => [0xd9, 0xfa], () => [0xd9, 0xfc],            // FSQRT, FRNDINT
    () => [0xdd, 0xc0 | st()],                         // FFREE ST(i)
    () => [0xdf, 0xe0],                                // FNSTSW AX
    () => [0xd9, 0x2d, ...le(CW + R(CWS.length) * 2)], // FLDCW (PC / RC)
    () => [0xdd, 0x35, ...le(save)],                   // FNSAVE
    () => [0xdd, 0x25, ...le(SAVE + R(Math.max(1, k)) * 128)], // FRSTOR (an earlier save)
    () => [0xd9, 0x35, ...le(save)],                   // FNSTENV
    () => { const at = SAVE + R(Math.max(1, k)) * 128, tw = R(0x10000);   // FLDENV, random tags
      return [0x66, 0xc7, 0x05, ...le(at + 8), tw & 0xff, tw >> 8, 0xd9, 0x25, ...le(at)]; },
    () => [0x0f, 0x6f, 0x05 | mm() << 3, ...le(i64)],  // MOVQ mm, m64
    () => [0x0f, 0x7f, 0x05 | mm() << 3, ...le(out)],  // MOVQ m64, mm (an x87 register read as MMX)
    () => [0x0f, 0x7f, 0x05 | mm() << 3, ...le(out)],
    () => [0x0f, 0xd4, 0xc0 | mm() << 3 | mm()],       // PADDQ mm, mm
    () => [0x0f, 0x77],                                // EMMS
  ];
  return forms[R(forms.length)]();
}

// The input areas: m80 kinds, m64 kinds, FILD integers, control words.
function fill(r, dv, g) {
  const w64 = (at, hi, lo) => { dv.setUint32(g(at), lo >>> 0, true); dv.setUint32(g(at) + 4, hi >>> 0, true); };
  for (let i = 0; i < 16; i++) {
    const at = IN80 + i * 16, sg = r() & 0x8000, kind = i % 8;
    let hi = r() | 0x80000000, lo = r(), se = (0x3fff + (r() % 64) - 32) | sg;
    if (kind === 0) lo &= ~0x7ff;                                  // f64-exact
    if (kind === 2) { se = sg; hi &= 0x7fffffff; }                 // m80 denormal
    if (kind === 3) { se = 0x7fff | sg; hi = 0xc0000000 | (r() & 0xfff); } // NaN payload
    if (kind === 4) { se = 0x3fff + 0x500 | sg; }                  // beyond f64 range
    if (kind === 5) { se = 0x3fff - 0x420 | sg; lo &= ~0xff; }     // f64-denormal range
    if (kind === 6) { se = 0x7fff | sg; hi = 0x80000000; lo = 0; } // Inf
    if (kind === 7) { se = 0x3fff + 60 | sg; }                     // integer-ish, > 2^53
    w64(at, hi, lo); dv.setUint16(g(at) + 8, se, true);
  }
  const k64 = [() => [0x3ff00000 | (r() & 0xfffff), r()], () => [0x00000000 | (r() & 0xfffff), r()],
    () => [0x7ff00000, 0x123], () => [0xfff80000, 0x456], () => [0x7ff00000, 0], () => [0x80000000, 0],
    () => [0x40000000 | (r() & 0xfffff), r() & ~0xff], () => [0x41e00000, 0]];
  for (let i = 0; i < 16; i++) { const [hi, lo] = k64[i % 8](); w64(IN64 + i * 8, hi, lo); }
  const ki = [[0, 5], [-1, -7 >>> 0], [0x200000, 1], [0x7fffffff, 0xffffffff], [0x80000000, 0], [0x1fffff, 0xffffffff], [r() & 0xfff, r()], [0x40000000, 3]];
  ki.forEach(([hi, lo], i) => w64(INI + i * 8, hi, lo));
  CWS.forEach((c, i) => dv.setUint16(g(CW + i * 2), c, true));
}

async function instance(file) {
  const bytes = fs.readFileSync(file), mod = await WebAssembly.compile(bytes);
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true }), imports = {};
  for (const i of WebAssembly.Module.imports(mod)) (imports[i.module] ||= {})[i.name] = i.kind === 'memory' ? memory : i.name === 'math_log2' ? Math.log2 : i.name === 'math_pow2' ? x => 2 ** x : () => 0;
  const e = (await WebAssembly.instantiate(mod, imports)).exports, mem = new Uint8Array(memory.buffer), dv = new DataView(memory.buffer), g = x => e.guest_to_wasm(x) >>> 0;
  const pe = fs.readFileSync(process.env.X87_FUZZ_PE || require('path').join(__dirname, 'binaries/notepad.exe')); mem.set(pe, e.get_staging()); a(checkLoadPeEntry(e.load_pe(pe.length))); e.set_fault_unmapped(2); e.set_uop(0);
  const FP = e.get_fpu_file_addr() >>> 0, META = e.get_fpu_image_addr() >>> 0, MMX = e.get_mmx_file_addr() >>> 0;
  const wr = (at, b) => b.forEach((v, i) => e.guest_write8(at + i, v));
  const step = (at, budget = 1) => { e.clear_yield(); e.set_eip(at); e.run(budget); };
  // Guest-visible state. The image bytes as run() left them in memory (the
  // sign/exponent words, not the old layout's mask word after them, and the
  // mantissas) are read before get_mmx, which would materialize them.
  const digest = () => ({
    se: Buffer.from(mem.subarray(META, META + 16)).toString('hex'), mant: Buffer.from(mem.subarray(MMX, MMX + 64)).toString('hex'),
    out: Buffer.from(mem.subarray(g(OUT), g(OUT) + 64 * 16)).toString('hex'),
    save: Buffer.from(mem.subarray(g(SAVE), g(SAVE) + 64 * 128)).toString('hex'),
    mmx: Array.from({ length: 8 }, (_, i) => BigInt.asUintN(64, e.get_mmx(i)).toString(16)).join(),
    fpu: Buffer.from(mem.subarray(FP, FP + 64)).toString('hex'),
    top: e.get_fpu_top(), tags: e.get_fpu_tags(), sw: e.get_fpu_sw(), eax: e.get_eax() >>> 0, eflags: e.get_eflags ? e.get_eflags() & 0x8d5 : 0,
  });
  // Every register as m80 through the guest (FNSAVE), after the sequence.
  const regs = () => { wr(CODE + 0xa000, [0xdd, 0x35, ...le(SAVE + 0x3f00), 0xdd, 0x25, ...le(SAVE + 0x3f00), 0xeb, 0xfe]); step(CODE + 0xa000, 4); return Buffer.from(mem.subarray(g(SAVE + 0x3f00), g(SAVE + 0x3f00) + 108)).toString('hex'); };
  function reset(r, dbl) {
    e.set_uop(0); e.set_uop_x87_native(0); e.set_esp(0x1108000);
    if (e.set_x87_double) e.set_x87_double(dbl ? 1 : 0);
    mem.fill(0, g(OUT), g(OUT) + 64 * 16); mem.fill(0, g(SAVE), g(SAVE) + 64 * 128);
    fill(r, dv, g);
    // Same start in every arm: eight FLDZ + FNINIT (FNSAVE stores empty
    // registers too), a mixed stack, MMX writes + EMMS.
    const pre = [0xdb, 0xe3, ...Array(8).fill([0xd9, 0xee]).flat(), 0xdb, 0xe3, 0xdd, 0x05, ...le(IN64), 0xdb, 0x2d, ...le(IN80 + 16), 0xdf, 0x2d, ...le(INI + 16), 0xd9, 0xeb];
    for (let m = 0; m < 3; m++) pre.push(0x0f, 0x6f, 0x05 | m << 3, ...le(IN64 + (8 + m) * 8));
    pre.push(0x0f, 0x77, 0xdb, 0x2d, ...le(IN80), 0xdd, 0x05, ...le(IN64 + 48));
    wr(CODE + 0x8000, [...pre, 0xeb, 0xfe]); step(CODE + 0x8000, 400);
    a.equal(e.get_eip() >>> 0, CODE + 0x8000 + pre.length, 'reset sequence did not finish'); e.set_eax(r());
  }
  return { e, wr, step, digest, regs, reset };
}

const D = x => JSON.stringify(x);
function firstDiff(w, h) {
  return Object.keys(w).filter(k => D(w[k]) !== D(h[k])).map(k => { const p = String(w[k]), q = String(h[k]); let i = 0; while (i < p.length && p[i] === q[i]) i++; i &= ~1; return { k, at: i / 2, want: p.slice(Math.max(0, i - 8), i + 24), got: q.slice(Math.max(0, i - 8), i + 24) }; });
}

async function run(file = process.env.WINE_ASSEMBLY_WASM || 'build/wine-assembly.wasm', cases = +(process.env.FUZZ_CASES || 300)) {
  const I = await instance(file), ref = process.env.X87_COMPACT_REF ? await instance(process.env.X87_COMPACT_REF) : null;
  a(I.e.set_x87_double && I.e.get_fpu_ext, 'build lacks the §49 exports');
  const rows = []; let failures = 0, compared = 0, extSeen = 0, modeB = { cases: 0, split: 0 };
  const blockArm = (X, seed, seq, dbl) => { X.reset(rng(seed + 1), dbl); X.wr(CODE, [...seq.flat(), 0xeb, 0xfe]); X.step(CODE, 400); const d = X.digest(); d.regs = X.regs(); return d; };
  const stepArm = (X, seed, seq, dbl) => { X.reset(rng(seed + 1), dbl); let at = CODE + 0x1000; for (const ins of seq) { X.wr(at, [...ins, 0xeb, 0xfe]); X.step(at, 4); at += ins.length + 2; } const d = X.digest(); d.regs = X.regs(); return d; };
  const fail = (row) => { failures++; rows.push(row); };
  for (let c = 0; c < cases; c++) {
    const seed = 0x6a09e667 ^ (c * 2654435761), r0 = rng(seed);
    const n = 4 + r0() % 36, seq = Array.from({ length: n }, (_, k) => gen(r0, k));
    const hx = seq.map(b => Buffer.from(b).toString('hex'));
    const blk = blockArm(I, seed, seq, 0); if (I.e.get_fpu_ext()) extSeen++;
    const stp = stepArm(I, seed, seq, 0);
    if (ref) {
      compared++;
      const rb = blockArm(ref, seed, seq, 0), rs = stepArm(ref, seed, seq, 0);
      if (D(rb) !== D(blk)) fail({ c, seed, arm: 'block', seq: hx, diff: firstDiff(rb, blk) });
      else if (D(rs) !== D(stp)) fail({ c, seed, arm: 'stepped', seq: hx, diff: firstDiff(rs, stp) });
    }
    if (c % 3 === 0) { modeB.cases++; if (D(blockArm(I, seed, seq, 1)) !== D(stepArm(I, seed, seq, 1))) modeB.split++; }
  }
  // Installed uop loops: threaded pre -> tier body x3 -> threaded tail.
  let loops = 0, entered = 0;
  for (let c = 0; c < Math.min(200, cases); c++) {
    const seed = 0x3c6ef372 ^ (c * 2246822519), r0 = rng(seed);
    const pre = Array.from({ length: 1 + r0() % 4 }, (_, k) => gen(r0, 40 + k));
    const seq = Array.from({ length: 3 + r0() % 12 }, (_, k) => gen(r0, k % 8));
    const tail = Array.from({ length: 1 + r0() % 4 }, (_, k) => gen(r0, 48 + k));
    const body = [...seq.flat(), 0x49]; if (body.length + 2 > 128) continue;
    const at = CODE + 0x4000, loopAt = at + pre.flat().length;
    const code = [...pre.flat(), ...body, 0x75, (256 - (body.length + 2)) & 255, ...tail.flat(), 0xeb, 0xfe];
    const tier = (X, native, dbl) => {
      X.reset(rng(seed + 1), dbl); X.wr(at, code);
      X.e.set_uop(1); X.e.set_uop_x87_native(native); const prog = X.e.uop_compile(loopAt);
      if (!prog) { X.e.set_uop(0); return null; }
      X.e.uop_install(loopAt, prog); X.e.set_ecx(3); const before = X.e.uop_stats(4);
      X.step(at, 200); const ent = X.e.uop_stats(4) > before;
      const d = X.digest(); d.regs = X.regs(); X.e.set_uop(0); X.e.set_uop_x87_native(0); delete d.eax; return { d, ent };
    };
    const t1 = tier(I, 1, 0); if (!t1) continue;
    loops++; if (t1.ent) entered++;
    const t0 = tier(I, 0, 0);
    const lseq = [pre, seq, tail].map(s => s.map(b => Buffer.from(b).toString('hex')));
    if (ref) {
      const r1 = tier(ref, 1, 0), r0d = tier(ref, 0, 0);
      if (r1 && D(r1.d) !== D(t1.d)) fail({ loop: c, seed, arm: 'tier-native', seq: lseq, diff: firstDiff(r1.d, t1.d) });
      else if (r0d && t0 && D(r0d.d) !== D(t0.d)) fail({ loop: c, seed, arm: 'tier', seq: lseq, diff: firstDiff(r0d.d, t0.d) });
    }
    if (c % 3 === 0) { modeB.cases++; const b1 = tier(I, 1, 1), b0 = tier(I, 0, 1); if (b1 && b0 && D(b1.d) !== D(b0.d)) modeB.split++; }
  }
  if (I.e.set_x87_double) I.e.set_x87_double(0);
  return { module: file, ref: process.env.X87_COMPACT_REF || null, cases, compared, extSeen, loops, entered, modeB, failures, rows };
}
module.exports = { run, instance, rng, gen, CODE };
if (require.main === module) run(process.argv[2]).then(r => {
  const { rows, ...head } = r; console.log(JSON.stringify(head));
  for (const row of rows.slice(0, 5)) console.log(JSON.stringify(row));
  a(r.extSeen > 0, 'the needs-80 bit must be reached');
  a(r.loops > 20 && r.entered > 20, 'too few tier loops entered');
  if (r.failures) process.exitCode = 1;
  else console.log(r.ref ? 'PASS x87 compact state: bit-exact against the reference in block, stepped, tier (native and not)' : 'PASS x87 compact fuzz ran (no X87_COMPACT_REF: nothing compared)');
}).catch(err => { console.error(err); process.exitCode = 2; });
