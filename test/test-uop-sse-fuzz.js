#!/usr/bin/env node
// Randomized exactness test for SSE in the uop tier (07e kind 34, --uop-sse;
// 07d native ops 119-142, --uop-sse-native). docs/uop-tier-design.md §41,
// §44, §48 (native CMPPS/CMPSS/MOVMSKPS/min/max/unpack/sqrt forms).
//
// 1. Form discovery: every (mandatory prefix, 0F opcode) in the SSE opcode
//    space is compiled alone in a one-instruction loop, register and memory
//    r/m; a form the compiler keeps as a kind-34 site joins the table, with
//    whether it takes an imm8 (an imm byte 0x90 that the compiler does not
//    consume decodes as a NOP: one more instruction). So the table is what
//    07e accepts, not a hand list that could miss a form.
// 2. Fuzz: random loops of those forms (xmm0/2/3/5 and eax/edx/ebx/ebp, so a
//    general-register operand never hits the loop counter or a pointer), with
//    memory operands at random unaligned displacements (16-byte accesses
//    straddle 4 KB seams as esi walks), over a pool of NaN payloads (quiet and
//    signalling, both signs), f32/f64 denormals, +-0, +-inf, rounding ties,
//    cvt out-of-range values, and random bits. Each loop runs threaded and in
//    the tier (installed when hot, and pre-compiled), native ops on and off,
//    under both clocks, in batches of 37 blocks: memory (which receives the
//    XMM file at the end), registers, flags and every batch stop must match.
//    MXCSR is not modelled (LDMXCSR is refused by both decoders, 07-decoder
//    and 07e), so DAZ/FTZ and the rounding modes cannot change; a case below
//    proves the tier refuses a loop containing LDMXCSR/STMXCSR.
// 3. A page seam with non-contiguous backing (two guest pages whose wasm
//    pages are apart): MOVUPS/MOVSD/MOVSS loads and stores across it.
//
// usage: node test/test-uop-sse-fuzz.js [--cases=N] [--seed=S] [--len=K]
const path = require('path');
const ROOT = path.join(__dirname, '..');
const bench = require(path.join(ROOT, 'tools', 'bench-loops.js'));

const arg = (k, d) => { const m = process.argv.find((x) => x.startsWith(`--${k}=`)); return m ? m.split('=')[1] : d; };
const NCASES = +arg('cases', 48);
const SEED0 = +arg('seed', 1);
const LEN = +arg('len', 14);
const N = 700;
const BATCH = 37;

const d32 = (v) => [v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF];
function rng(seed) { let x = seed >>> 0 || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0); }; }

// ---- value pool ----
const F32 = [0, 0x80000000, 0x3F800000, 0xBF800000, 0x3FC00000, 0x40200000, 0xC0200000, 0x3F000000,
  0x7F800000, 0xFF800000, 0x7FC00000, 0xFFC00000, 0x7FA12345, 0xFFC0BEEF, 0x7F800001, 0xFF812345, 0x7FBFFFFF,
  0x00000001, 0x80000001, 0x007FFFFF, 0x807FFFFF, 0x00400000, 0x00800000, 0x80800000, 0x7F7FFFFF, 0xFF7FFFFF,
  0x4F000000, 0xCF000000, 0xCF000001, 0x4EFFFFFF, 0x4F32D05E, 0xCF32D05E, 0x3EAAAAAB, 0x4B000001, 0x4B7FFFFF];
const F64 = [0n, 0x8000000000000000n, 0x3FF0000000000000n, 0xBFF0000000000000n, 0x3FF8000000000000n,
  0x4004000000000000n, 0xC004000000000000n, 0x7FF0000000000000n, 0xFFF0000000000000n, 0x7FF8000000000000n,
  0xFFF8000000000000n, 0x7FF4DEADBEEF0001n, 0xFFF0000000000001n, 0x7FF8000012345678n, 0x7FF7FFFFFFFFFFFFn,
  0x0000000000000001n, 0x8000000000000001n, 0x000FFFFFFFFFFFFFn, 0x0010000000000000n, 0x36A0000000000000n,
  0x380FFFFFE0000000n, 0x3810000000000000n, 0x47EFFFFFE0000000n, 0x47EFFFFFF0000000n, 0x41E0000000000000n,
  0xC1E0000000000000n, 0xC1E0000000200000n, 0x41DFFFFFFFC00000n, 0x3FE0000000000000n, 0x3FB999999999999An,
  0x4330000000000001n, 0x7FEFFFFFFFFFFFFFn];
function poke(dv, base, bytes, r) {
  for (let k = 0; k < bytes; k += 8) {
    const t = r() % 8;
    if (t < 3) { dv.setUint32(base + k, F32[r() % F32.length], true); dv.setUint32(base + k + 4, F32[r() % F32.length], true); }
    else if (t < 6) dv.setBigUint64(base + k, F64[r() % F64.length], true);
    else if (t < 7) { dv.setUint32(base + k, r(), true); dv.setUint32(base + k + 4, r(), true); }
    else { dv.setUint32(base + k, r() % 2000 - 1000, true); dv.setUint32(base + k + 4, (r() & 1) ? 0x7FFFFFFF : 0x80000000, true); }
  }
}

// ---- form discovery ----
const PFX = [[], [0x66], [0xF3], [0xF2]];
const OPS = [];
for (let o = 0x10; o <= 0x17; o++) OPS.push(o);
for (let o = 0x28; o <= 0x2F; o++) OPS.push(o);
for (let o = 0x50; o <= 0x7F; o++) OPS.push(o);
for (const o of [0xC2, 0xC4, 0xC5, 0xC6]) OPS.push(o);
for (let o = 0xD0; o <= 0xFF; o++) OPS.push(o);
const GOOD = [0, 2, 3, 5];   // xmm0/2/3/5, eax/edx/ebx/ebp

function discover(inst, a) {
  const { e, mem, g2w } = inst;
  const forms = [];
  let slot = 0;
  e.set_uop(1); e.set_uop_sse(1); e.set_uop_sse_native(1);
  for (let pi = 0; pi < PFX.length; pi++) {
    for (const op of OPS) {
      // no prefix + 60-7F / C4 / C5 / D0-FF are MMX (kind 27), not SSE;
      // C2 CMPPS and C6 SHUFPS are SSE (this skipped them until §44)
      if (pi === 0 && op >= 0x60 && op !== 0xC2 && op !== 0xC6) continue;
      for (const regs of [0, 2, 4, 6]) {           // the group opcodes (66 0F 71-73) read the reg field as a subop
        for (const memForm of [false, true]) {
          const modrm = memForm ? [0x46 | (regs << 3), 0x10] : [0xC0 | (regs << 3) | 3];
          const insn = [...PFX[pi], 0x0F, op, ...modrm];
          const code = [...insn, 0x90, 0x49, 0x75, (-(insn.length + 4)) & 0xFF, 0xC3];
          const at = a.code + 0x100 * slot++;
          mem.set(code, g2w(at));
          const s0 = e.uop_cstat(37), i0 = e.uop_cstat(2), n0 = e.uop_cstat(38);
          const pc = e.uop_compile(at);
          if (!pc) continue;
          if (e.uop_cstat(37) - s0 !== 1) continue;
          const n = e.uop_cstat(2) - i0;
          forms.push({ pfx: PFX[pi], op, reg: regs, mem: memForm, imm: n === 3, group: false, native: e.uop_cstat(38) - n0 === 1 });
        }
      }
    }
  }
  e.uop_flush();
  // a group opcode is one whose reg field changes what compiles; others
  // take any reg field (the fuzz picks one of GOOD)
  const key = (f) => `${f.pfx.join('.')}:${f.op}:${f.mem}`;
  const byKey = new Map();
  for (const f of forms) { if (!byKey.has(key(f))) byKey.set(key(f), []); byKey.get(key(f)).push(f.reg); }
  const out = [];
  for (const f of forms) {
    const regsOk = byKey.get(key(f));
    if (regsOk.length === 4) { if (f.reg === 0) out.push({ ...f, group: false }); }
    else out.push({ ...f, group: true });
  }
  return out;
}

// ---- program generation ----
// prologue: xmm0..7 from [esi+0x8000+16k]; body: random forms; flags read
// after (U)COMIS*; tail: esi += 4, edi += 16, loop; epilogue: xmm0..7 to the
// last edi window.
const XMM_LOAD = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [0x0F, 0x10, 0x86 | (k << 3), ...d32(0x8000 + 16 * k)]).flat();
const XMM_SAVE = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [0x0F, 0x11, 0x47 | (k << 3), 16 * k]).flat();
function gen(forms, r, len) {
  const body = [];
  for (let k = 0; k < len; k++) {
    const f = forms[r() % forms.length];
    const reg = f.group ? f.reg : GOOD[r() % 4];
    let modrm;
    if (f.mem) {
      // loads from esi (source buffer), stores to edi; disp32 so the
      // displacement can be anything up to 0x7F0, unaligned
      const disp = r() % 0x7F0;
      const st = f.op === 0x11 || f.op === 0x13 || f.op === 0x17 || f.op === 0x29 || f.op === 0x2B
        || f.op === 0x7F || f.op === 0xD6 || f.op === 0xE7 || (f.op === 0x7E && f.pfx[0] === 0x66);
      modrm = [0x80 | (reg << 3) | (st ? 7 : 6), ...d32(disp)];
    } else modrm = [0xC0 | (reg << 3) | GOOD[r() % 4]];
    body.push(...f.pfx, 0x0F, f.op, ...modrm);
    if (f.imm) body.push(r() & 0xFF);
    if (f.op === 0x2E || f.op === 0x2F) body.push(0x0F, 0x92, 0xC2, 0x0F, 0x9A, 0xC6, 0x0F, 0x94, 0xC0, 0x01, 0xD5, 0x01, 0xC3);
  }
  const loop = [...body, 0x83, 0xC6, 0x04, 0x83, 0xC7, 0x10, 0x49];
  const rel = -(loop.length + 6);
  const bytes = [...XMM_LOAD, ...loop, 0x0F, 0x85, ...d32(rel), ...XMM_SAVE, 0xC3];
  return { bytes, head: XMM_LOAD.length };
}

const REGS = ['eax', 'ecx', 'edx', 'ebx', 'ebp', 'esi', 'edi'];
function hashBuf(mem, g2w, a) {
  let h = 0x811C9DC5;
  const s = g2w(a.buf);
  for (let k = 0; k < 0x20000; k++) h = Math.imul(h ^ mem[s + k], 16777619);
  return h >>> 0;
}

function run(inst, a, prog, codeAt, mode, native, dataSeed) {
  const { e, mem, g2w } = inst;
  const dv = new DataView(mem.buffer, mem.byteOffset);
  poke(dv, g2w(a.buf), 0x10000, rng(dataSeed));
  mem.fill(0x5A, g2w(a.buf + 0x10000), g2w(a.buf + 0x10000) + 0x10000);
  mem.set(prog.bytes, g2w(codeAt));
  e.set_uop(mode === 'off' ? 0 : 1);
  e.set_uop_sse(mode === 'off' ? 0 : 1);
  e.set_uop_sse_native(mode === 'off' ? 0 : native);
  const init = { eax: 0x12345678, ecx: N, edx: 0x9ABCDEF0, ebx: 0x0F0F0F0F, ebp: 7, esi: a.buf, edi: a.buf + 0x10000 };
  for (const rr of REGS) e['set_' + rr](init[rr] >>> 0);
  const s0 = e.uop_cstat(37), n0 = e.uop_cstat(38), en0 = e.uop_stats(4);
  let err = null;
  if (mode === 'pre') {
    const pc = e.uop_compile(codeAt + prog.head);
    if (!pc) err = 'pre-compile declined';
    else e.uop_install(codeAt + prog.head, pc);
  }
  e.set_esp(a.stackTop);
  new DataView(e.memory.buffer).setUint32(g2w(a.stackTop), 0, true);
  e.set_eip(codeAt);
  const stops = [];
  let ok = false;
  for (let k = 0; k < 40000; k++) {
    e.run(BATCH);
    const eip = e.get_eip() >>> 0;
    if (eip === 0) { ok = true; break; }
    stops.push((eip - codeAt).toString(16));
  }
  const st = { ok, err, stops: stops.join(','), flags: e.uop_flags() | (e.uop_af ? e.uop_af() << 5 : 0),
    mem: hashBuf(new Uint8Array(e.memory.buffer), g2w, a), regs: REGS.map((rr) => e['get_' + rr]() >>> 0),
    sites: e.uop_cstat(37) - s0, native: e.uop_cstat(38) - n0, enters: e.uop_stats(4) - en0 };
  e.set_uop(0); e.set_uop_sse(0); e.set_uop_sse_native(0);
  return st;
}

// Non-contiguous page seam: SSE loads and stores whose 16 / 8 / 4 bytes
// straddle two guest pages with backing far apart (as movsd-sparse in
// test-uop-compiler.js).
function sparseCase(inst, a, nextCode) {
  const { e, g2w } = inst;
  const errs = [];
  const src = 0x26400000, dst = 0x26600000;
  for (const [i, ad] of [src, src + 4096, dst, dst + 4096].entries()) {
    if ((e.test_virtual_map_commit(ad, 4096) >>> 0) !== ad) return ['sparse commit failed'];
    if ((e.test_virtual_map_commit(0x28800000 + i * 0x100000, 4096) >>> 0) !== (0x28800000 + i * 0x100000)) return ['filler commit failed'];
  }
  if (g2w(src + 4096) === g2w(src) + 4096 || g2w(dst + 4096) === g2w(dst) + 4096) return ['fixture did not create noncontiguous backing'];
  // movups xmm0,[esi]; movsd xmm2,[esi+5]; movss xmm3,[esi+9]; addps xmm0,[esi+3];
  // movups [edi],xmm0; movsd [edi+7],xmm2; movss [edi+13],xmm3; inc esi; inc edi; dec ecx; jnz
  const body = [0x0F, 0x10, 0x06, 0xF2, 0x0F, 0x10, 0x56, 0x05, 0xF3, 0x0F, 0x10, 0x5E, 0x09, 0x0F, 0x58, 0x46, 0x03,
    0x0F, 0x11, 0x07, 0xF2, 0x0F, 0x11, 0x57, 0x07, 0xF3, 0x0F, 0x11, 0x5F, 0x0D, 0x46, 0x47, 0x49];
  const code = [...body, 0x75, (-(body.length + 2)) & 0xFF, 0xC3];
  const seed = () => {
    const m = new Uint8Array(e.memory.buffer);
    for (let i = 0; i < 8192; i++) { m[g2w(src + i)] = (i * 37 + 11) & 255; m[g2w(dst + i)] = 0xCC; }
  };
  const snap = () => { const m = new Uint8Array(e.memory.buffer); return Uint8Array.from({ length: 8192 }, (_, i) => m[g2w(dst + i)]); };
  for (const native of [0, 1]) {
    const res = [];
    for (const mode of ['off', 'pre']) {
      const at = nextCode();
      new Uint8Array(e.memory.buffer).set(code, g2w(at));
      seed();
      e.set_uop(mode === 'off' ? 0 : 1); e.set_uop_sse(mode === 'off' ? 0 : 1); e.set_uop_sse_native(mode === 'off' ? 0 : native);
      if (mode === 'pre') { const pc = e.uop_compile(at); if (!pc) { errs.push('sparse SSE loop declined'); break; } e.uop_install(at, pc); }
      const en0 = e.uop_stats(4);
      for (const [k, v] of Object.entries({ eax: 0, ecx: 40, edx: 0, ebx: 0, ebp: 0, esi: src + 4096 - 24, edi: dst + 4096 - 28 })) e['set_' + k](v >>> 0);
      e.set_esp(a.stackTop); new DataView(e.memory.buffer).setUint32(g2w(a.stackTop), 0, true); e.set_eip(at);
      let ok = false;
      for (let k = 0; k < 20000 && !ok; k++) { e.run(BATCH); ok = (e.get_eip() >>> 0) === 0; }
      if (!ok) errs.push(`sparse ${mode} did not return`);
      if (mode === 'pre' && e.uop_stats(4) === en0) errs.push('sparse program never entered');
      res.push({ bytes: snap(), regs: REGS.map((rr) => e['get_' + rr]() >>> 0) });
      e.set_uop(0); e.set_uop_sse(0); e.set_uop_sse_native(0);
    }
    if (res.length === 2) {
      if (!res[0].bytes.every((v, i) => v === res[1].bytes[i])) errs.push(`sparse seam bytes differ (native=${native})`);
      if (res[0].regs.join() !== res[1].regs.join()) errs.push(`sparse regs differ (native=${native})`);
    }
  }
  return errs;
}

// LDMXCSR / STMXCSR (0F AE /2, /3): no decoder models MXCSR, and the tier must
// refuse the loop rather than take it.
function mxcsrCase(inst, a, nextCode) {
  const { e, mem, g2w } = inst;
  const errs = [];
  e.set_uop(1); e.set_uop_sse(1); e.set_uop_sse_native(1);
  for (const r of [2, 3]) {
    const at = nextCode();
    mem.set([0x0F, 0xAE, 0x46 | (r << 3), 0x10, 0xF3, 0x0F, 0x58, 0xC1, 0x49, 0x75, 0xF5, 0xC3], g2w(at));
    if (e.uop_compile(at)) errs.push(`${r === 2 ? 'LDMXCSR' : 'STMXCSR'} loop compiled`);
  }
  e.set_uop(0); e.set_uop_sse(0); e.set_uop_sse_native(0);
  return errs;
}

// Forms uop-tier-design 48 lowers to native 133 / 119 (with section 44's):
// "pfx:op:r|m". A form that silently drops back to the handler-calling
// 108/109 still passes the fuzz, so name them.
const MUST_NATIVE = [
  ':14:r', ':14:m', ':12:r', ':16:r', ':50:r', ':51:r', ':51:m', ':52:r', ':52:m', ':53:r', ':53:m',
  ':5d:r', ':5d:m', ':5f:r', ':5f:m', ':c2:r', ':c2:m', ':c6:r', ':c6:m', ':54:m', ':55:m', ':56:m', ':57:m',
  'f3:51:r', 'f3:52:r', 'f3:53:r', 'f3:5d:r', 'f3:5f:r', 'f3:c2:r',
  ':58:r', ':58:m', ':59:r', ':59:m', ':5c:r', ':5c:m', ':5e:r', ':5e:m', ':12:m', ':16:m'];
const formKey = (f) => `${f.pfx.map((b) => b.toString(16)).join('.')}:${f.op.toString(16)}:${f.mem ? 'm' : 'r'}`;

async function main() {
  bench.ensureBuilt();
  const inst = await bench.newInstance();
  const { e } = inst;
  const a = bench.layout(inst.imageBase, 0x20000);
  const forms = discover(inst, a);
  const nMem = forms.filter((f) => f.mem).length;
  console.log(`forms: ${forms.length} kind-34 forms (${nMem} memory, ${forms.filter((f) => f.imm).length} with imm8, ${forms.filter((f) => f.group).length} group)`);
  if (forms.length < 60) { console.log('FAIL: form discovery found too few forms'); process.exit(1); }
  const nat = new Set(forms.filter((f) => f.native).map(formKey));
  const missing = MUST_NATIVE.filter((k) => !nat.has(k));
  console.log(`native forms: ${nat.size}${missing.length ? ' MISSING ' + missing.join(' ') : ''}`);
  if (missing.length) { console.log('FAIL: forms not lowered native'); process.exit(1); }
  // code pages are a ring inside the arena below the stack (3584 pages): a
  // reused page is written, then invalidated as a guest code write would be
  let slot = 64;
  const nextCode = () => { const at = a.code + 0x1000 * (64 + (slot++ - 64) % 3000); e.invalidate_code_range(at, 0x1000); return at; };
  let fails = 0, sites = 0, natives = 0, enters = 0, cases = 0;
  for (const clock of [0, 1]) {
    e.set_branch_clock(clock);
    for (let c = 0; c < NCASES; c++) {
      const seed = (SEED0 * 7919 + c * 104729 + clock) >>> 0;
      const r = rng(seed);
      const prog = gen(forms, r, 4 + (r() % LEN));
      const dataSeed = r();
      const off = run(inst, a, prog, nextCode(), 'off', 0, dataSeed);
      const bad = [];
      if (!off.ok) bad.push('threaded did not return');
      for (const native of [0, 1]) {
        for (const mode of ['hot', 'pre']) {
          const st = run(inst, a, prog, nextCode(), mode, native, dataSeed);
          const tag = `${mode}/n${native}`;
          if (st.err) { bad.push(`${tag}: ${st.err}`); continue; }
          if (!st.ok) bad.push(`${tag}: did not return`);
          if (!st.enters) bad.push(`${tag}: never entered`);
          if (st.mem !== off.mem) bad.push(`${tag}: memory/XMM differs`);
          if (st.flags !== off.flags) bad.push(`${tag}: flags ${st.flags.toString(2)} vs ${off.flags.toString(2)}`);
          REGS.forEach((rr, k) => { if (st.regs[k] !== off.regs[k]) bad.push(`${tag}: ${rr} ${st.regs[k].toString(16)} vs ${off.regs[k].toString(16)}`); });
          if ((mode === 'hot' || clock) && st.stops !== off.stops) bad.push(`${tag}: batch stops differ`);
          sites += st.sites; natives += st.native; enters += st.enters;
        }
      }
      cases++;
      if (bad.length) {
        fails++;
        console.log(`case clock=${clock} seed=${seed} FAIL ${bad.slice(0, 6).join('; ')}`);
        console.log(`  bytes ${prog.bytes.map((b) => b.toString(16).padStart(2, '0')).join(' ')}`);
      }
    }
  }
  e.set_branch_clock(0);
  for (const [name, fn] of [['sparse-seam', sparseCase], ['mxcsr-refused', mxcsrCase]]) {
    const errs = fn(inst, a, nextCode);
    if (errs.length) fails++;
    console.log(`${name.padEnd(14)} ${errs.length ? 'FAIL ' + errs.join(', ') : 'ok'}`);
  }
  console.log(`fuzz: ${cases} loops x 4 tier runs, kind-34 sites ${sites}, native ${natives}, enters ${enters}`);
  if (fails) { console.log(`FAIL: ${fails}`); process.exit(1); }
  console.log('PASS');
}

main().catch((err) => { console.error(err.stack || String(err)); process.exit(1); });
