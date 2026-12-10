'use strict';
// The x87 side of an MMX write is owed lazily (06c $mmx_pend) and paid before
// anything can observe it. That must be invisible: a random MMX/x87
// interleaving run as ONE block (laziness live across every instruction) has
// to leave exactly the bytes it leaves when each instruction is its own run()
// (every return to the host flushes, i.e. the eager contract). The same
// sequence is also run as an installed uop loop body (07d MX ops and native
// x87 arms) against the same loop stepped one instruction at a time.
// Observation points in the sequences: FNSAVE/FRSTOR/FNSTENV/FLDENV, FSTP m80,
// (FPU_FILE +64.. is the FILD shadow, dead unless its raw tag is set: not digested.)
// FST m64, FISTP m64, MOVQ m64 stores, FNSTSW, x87 ops with no EMMS after MMX,
// EMMS then x87, FILD shadows overwritten by MMX.
const { checkLoadPeEntry } = require('../lib/process-boot');
const fs = require('fs'), a = require('assert/strict');
const le = x => [x & 255, x >>> 8 & 255, x >>> 16 & 255, x >>> 24 & 255];
const IN = 0xc10000, OUT = 0xc20000, SAVE = 0xc30000, CODE = 0x1840000;

function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s; }; }

// One instruction: bytes; k is the instruction's index (its private output / save slot).
function gen(r, k) {
  const R = n => r() % n, mm = () => R(8), st = () => R(8);
  const out = OUT + k * 16, save = SAVE + k * 128, inp = IN + R(16) * 16;
  const forms = [
    () => [0x0f, 0x6f, 0x05 | mm() << 3, ...le(inp)],                     // MOVQ mm, m64
    () => [0x0f, 0x6e, 0xc0 | mm() << 3],                                  // MOVD mm, eax
    () => [0x0f, 0x7f, 0x05 | mm() << 3, ...le(out)],                      // MOVQ m64, mm
    () => [0x0f, 0x7e, 0xc0 | mm() << 3],                                  // MOVD eax, mm
    () => [0x0f, 0xfd, 0xc0 | mm() << 3 | mm()],                           // PADDW
    () => [0x0f, 0xef, 0xc0 | mm() << 3 | mm()],                           // PXOR (often self)
    () => { const m = mm(); return [0x0f, 0xfa, 0xc0 | m << 3 | m]; },     // PSUBD self
    () => [0x0f, 0x60, 0xc0 | mm() << 3 | mm()],                           // PUNPCKLBW
    () => [0x0f, 0x73, 0xf0 | mm(), R(64)],                                // PSLLQ mm, imm
    () => [0x0f, 0x77],                                                    // EMMS
    () => [0x0f, 0x77],                                                    // EMMS (weighted)
    () => [0xd9, 0xe8],                                                    // FLD1
    () => [0xd9, 0xee],                                                    // FLDZ
    () => [0xdb, 0x2d, ...le(inp)],                                        // FLD m80
    () => [0xdb, 0x3d, ...le(out)],                                        // FSTP m80
    () => [0xdd, 0x15, ...le(out)],                                        // FST m64
    () => [0xdf, 0x2d, ...le(inp)],                                        // FILD m64
    () => [0xdf, 0x3d, ...le(out)],                                        // FISTP m64
    () => [0xd9, 0xc0 | st()],                                             // FLD ST(i)
    () => [0xd9, 0xc8 | st()],                                             // FXCH ST(i)
    () => [0xd8, 0xc0 | st()],                                             // FADD ST, ST(i)
    () => [0xdd, 0xd8 | st()],                                             // FSTP ST(i)
    () => [0xd9, 0xe0],                                                    // FCHS
    () => [0xdd, 0x05, ...le(inp)],                                        // FLD m64 (06 direct form)
    () => [0xd9, 0x05, ...le(inp)],                                        // FLD m32 (direct)
    () => [0xdc, 0x05, ...le(inp)],                                        // FADD m64 (direct)
    () => [0xd8, 0x0d, ...le(inp)],                                        // FMUL m32 (direct)
    () => [0xdc, 0x1d, ...le(inp)],                                        // FCOMP m64 (direct)
    () => [0xdf, 0xe0],                                                    // FNSTSW AX
    () => [0xdd, 0x35, ...le(save)],                                       // FNSAVE
    () => [0xdd, 0x25, ...le(SAVE + R(Math.max(1, k)) * 128)],             // FRSTOR (an earlier save)
    () => [0xd9, 0x35, ...le(save)],                                       // FNSTENV
    () => [0xdb, 0xe3],                                                    // FNINIT
  ];
  return forms[R(forms.length)]();
}

async function run(file = process.env.WINE_ASSEMBLY_WASM || 'build/wine-assembly.wasm', cases = +(process.env.FUZZ_CASES || 120)) {
  const bytes = fs.readFileSync(file), mod = await WebAssembly.compile(bytes);
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true }), imports = {};
  for (const i of WebAssembly.Module.imports(mod)) (imports[i.module] ||= {})[i.name] = i.kind === 'memory' ? memory : i.name === 'math_log2' ? Math.log2 : i.name === 'math_pow2' ? x => 2 ** x : () => 0;
  const e = (await WebAssembly.instantiate(mod, imports)).exports, mem = new Uint8Array(memory.buffer), dv = new DataView(memory.buffer), g = x => e.guest_to_wasm(x) >>> 0;
  const pe = fs.readFileSync('test/binaries/notepad.exe'); mem.set(pe, e.get_staging()); a(checkLoadPeEntry(e.load_pe(pe.length))); e.set_fault_unmapped(2); e.set_uop(0);
  const wr = (at, b) => b.forEach((v, i) => e.guest_write8(at + i, v));
  const step = (at, budget = 1) => { e.clear_yield(); e.set_eip(at); e.run(budget); };
  const map = require('../tools/region-layout').layout().regions, base = n => { const x = map.find(r => r.name === '$' + n); a(x, n); return x.base; };
  const FP = base('FPU_FILE'), META = base('FPU_IMAGE_META');
  // A state digest: guest output/save areas, the eager register bytes, the x87 control state.
  const digest = () => ({
    out: Buffer.from(mem.subarray(g(OUT), g(OUT) + 64 * 16)).toString('hex'),
    save: Buffer.from(mem.subarray(g(SAVE), g(SAVE) + 64 * 128)).toString('hex'),
    mmx: Array.from({ length: 8 }, (_, i) => BigInt.asUintN(64, e.get_mmx(i)).toString(16)).join(),
    meta: Buffer.from(mem.subarray(META, META + 20)).toString('hex'),
    fpu: Buffer.from(mem.subarray(FP, FP + 64)).toString('hex'),
    top: e.get_fpu_top(), tags: e.get_fpu_tags(), eax: e.get_eax() >>> 0,
  });
  function reset(r) {
    e.set_uop(0); e.set_esp(0x1108000);
    mem.fill(0, g(OUT), g(OUT) + 64 * 16); mem.fill(0, g(SAVE), g(SAVE) + 64 * 128);
    for (let i = 0; i < 16; i++) { dv.setUint32(g(IN + i * 16), r(), true); dv.setUint32(g(IN + i * 16) + 4, r() | (i & 1 ? 0x80000000 : 0), true); dv.setUint16(g(IN + i * 16) + 8, 0x3fff + (r() % 64) - 32 | (i & 2 ? 0x8000 : 0), true); }
    // Same start for both arms, through guest instructions: FNINIT, a stack of
    // x87 values, eight MMX registers, EMMS, then a few more x87 values.
    const pre = [0xdb, 0xe3]; for (let i = 0; i < 4; i++) pre.push(0xdb, 0x2d, ...le(IN + i * 16));
    for (let m = 0; m < 8; m++) pre.push(0x0f, 0x6f, 0x05 | m << 3, ...le(IN + (8 + m) * 16));
    pre.push(0x0f, 0x77); for (let i = 0; i < 3; i++) pre.push(0xdf, 0x2d, ...le(IN + (4 + i) * 16));
    wr(CODE + 0x8000, [...pre, 0xeb, 0xfe]); step(CODE + 0x8000, 40); e.set_eax(r());
  }
  const rows = [], all = []; let failures = 0;
  for (let c = 0; c < cases; c++) {
    const seed = 0x9e3779b9 ^ (c * 2654435761), r0 = rng(seed);
    const n = 4 + r0() % 28, seq = Array.from({ length: n }, (_, k) => gen(r0, k));
    // arm 1: one block
    reset(rng(seed + 1)); wr(CODE, [...seq.flat(), 0xeb, 0xfe]); step(CODE, 200); const whole = digest();
    // arm 2: one instruction per run()
    reset(rng(seed + 1)); let at = CODE + 0x1000;
    for (const ins of seq) { wr(at, [...ins, 0xeb, 0xfe]); step(at, 4); at += ins.length + 2; }
    const stepped = digest(); all.push(whole, stepped);
    const ok = JSON.stringify(whole) === JSON.stringify(stepped);
    if (!ok) { failures++; const diff = Object.keys(whole).filter(k => whole[k] !== stepped[k]); rows.push({ c, seed, seq: seq.map(b => Buffer.from(b).toString("hex")), diff, w: diff.map(k => whole[k]), s: diff.map(k => stepped[k]) }); }
  }
  // Installed uop loop: the same random body three times round, against the
  // threaded body stepped one instruction at a time.
  let loops = 0, entered = 0;
  for (let c = 0; c < Math.min(120, cases); c++) {
    const seed = 0x51ed270b ^ (c * 2246822519), r0 = rng(seed);
    const n = 3 + r0() % 12, seq = Array.from({ length: n }, (_, k) => gen(r0, k % 8));
    const body = [...seq.flat(), 0x49], loopAt = CODE + 0x4000;
    reset(rng(seed + 1)); wr(loopAt, [...body, 0x75, (256 - (body.length + 2)) & 255, 0xc3]);
    if (body.length + 2 > 128) continue;
    e.set_uop(1); e.set_uop_x87_native(c & 1); const prog = e.uop_compile(loopAt);
    if (!prog) { continue; }
    loops++; e.uop_install(loopAt, prog); e.set_ecx(3); e.set_esp(0x1108000); e.guest_write32(0x1108000, 0);
    const before = e.uop_stats(4); step(loopAt, 100); if (e.uop_stats(4) > before) entered++;
    const tier = digest(); e.set_uop(0); e.set_uop_x87_native(0);
    reset(rng(seed + 1)); e.set_ecx(3);
    for (let it = 0; it < 3; it++) { let p = CODE + 0x6000; for (const ins of seq) { wr(p, [...ins, 0xeb, 0xfe]); step(p, 4); p += ins.length + 2; } e.set_ecx(e.get_ecx() - 1); }
    const ref = digest(); delete tier.eax; delete ref.eax; all.push(tier, ref);
    if (JSON.stringify(tier) !== JSON.stringify(ref)) { failures++; rows.push({ loop: c, seed, seq: seq.map(b => Buffer.from(b).toString('hex')), diff: Object.keys(tier).filter(k => tier[k] !== ref[k]) }); }
  }
  return { module: file, cases, loops, entered, failures, rows, all };
}
module.exports = { run };
if (require.main === module) run(process.argv[2]).then(r => {
  console.log(JSON.stringify({ module: r.module, cases: r.cases, loops: r.loops, entered: r.entered, failures: r.failures }));
  for (const row of r.rows.slice(0, 5)) console.log(JSON.stringify(row));
  if (process.env.FUZZ_DUMP) fs.writeFileSync(process.env.FUZZ_DUMP, JSON.stringify(r.all));
  if (r.failures) process.exitCode = 1;
}).catch(err => { console.error(err); process.exitCode = 2; });
