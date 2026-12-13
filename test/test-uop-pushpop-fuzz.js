#!/usr/bin/env node
// Randomized exactness test for the fused push/pop µops (07d 117 PUSH32 /
// 118 POP32, 07e $uc_esp_step, --uop-opt 0x20000000 PPF).
// docs/uop-tier-design.md §44.
//
// Random loops mix PUSH r / PUSH ESP / PUSH imm8 / PUSH imm32 / PUSH m32 /
// POP r with ALU ops on the pushed slots ([esp+d] read and write,
// inside the live depth) and on eax/edx/ebx/ebp. A prologue lowers ESP by a
// random amount, so the pushes and pops cross 4 KB pages (window misses,
// re-guards) at random points. Each loop runs threaded and in the tier
// (installed when hot, and pre-compiled) with PPF off and on, under both
// clocks, in batches of 37 blocks: registers, flags, the buffer, the stack
// pages and every batch stop must match the threaded run. The PPF-on runs
// must actually fuse (uop_opt_stat 28).
//
// usage: node test/test-uop-pushpop-fuzz.js [--cases=N] [--seed=S] [--len=K]
const path = require('path');
const ROOT = path.join(__dirname, '..');
const bench = require(path.join(ROOT, 'tools', 'bench-loops.js'));

const arg = (k, d) => { const m = process.argv.find((x) => x.startsWith(`--${k}=`)); return m ? m.split('=')[1] : d; };
const NCASES = +arg('cases', 60);
const SEED0 = +arg('seed', 1);
const LEN = +arg('len', 18);
const N = 300;
const BATCH = 37;
const PPF = 1 << 29;

const d32 = (v) => [v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF];
function rng(seed) { let x = seed >>> 0 || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0); }; }

const GOOD = [0, 2, 3, 5];   // eax edx ebx ebp: never ecx (counter), esi/edi (pointers), esp
// One loop body: a balanced instruction stream (depth back to 0 at the end).
function gen(r, len) {
  const body = [];
  let depth = 0;
  for (let k = 0; k < len; k++) {
    const t = r() % 14;
    const g = GOOD[r() % 4], h = GOOD[r() % 4];
    if (t < 3 && depth < 24) { body.push(0x50 + g); depth++; }                       // push r
    else if (t === 3 && depth < 24) { body.push(0x54); depth++; }                    // push esp
    else if (t === 4 && depth < 24) { body.push(0x6A, r() & 0xFF); depth++; }       // push imm8
    else if (t === 5 && depth < 24) { body.push(0x68, ...d32(r())); depth++; }      // push imm32
    else if (t === 6 && depth < 24) { body.push(0xFF, 0x76, (r() % 32) * 4); depth++; }   // push [esi+d8]
    else if (t < 9 && depth > 0) { body.push(0x58 + g); depth--; }                 // pop r
    // (POP m32, 8F /0, ends the tier's scan: the loop would never compile)
    else if (t === 9 && depth > 0) { body.push(0x58 + g, 0x89, 0x47 | (g << 3), (r() % 32) * 4); depth--; }   // pop r; mov [edi+d8],r
    else if (t === 10 && depth > 0) { body.push(0x03, 0x44 | (g << 3), 0x24, 4 * (r() % depth)); }   // add r,[esp+d]
    else if (t === 11 && depth > 0) { body.push(0x89, 0x44 | (g << 3), 0x24, 4 * (r() % depth)); }   // mov [esp+d],r
    else if (t === 12) { body.push(0x01, 0xC0 | (g << 3) | h); }                     // add h,g
    else { body.push(0x8D, 0x44 | (g << 3), 0x00 | (h << 3) | g, 1 + (r() & 0x3F)); }  // lea g,[g+h+d]
  }
  while (depth > 0) { body.push(0x58 + GOOD[r() % 4]); depth--; }
  const loop = [...body, 0x83, 0xC6, 0x04, 0x83, 0xC7, 0x04, 0x49];
  const rel = -(loop.length + 6);
  // half the loops put the pushed slots across the page below the stack top
  const K = (r() & 1) ? 0x1000 - 4 * (r() % 24) : (r() % 0x1000) & ~3;
  const pro = [0x81, 0xEC, ...d32(K)];
  const bytes = [...pro, ...loop, 0x0F, 0x85, ...d32(rel), 0x81, 0xC4, ...d32(K), 0xC3];
  return { bytes, head: pro.length };
}

const REGS = ['eax', 'ecx', 'edx', 'ebx', 'ebp', 'esi', 'edi', 'esp'];
function hashRange(mem, g2w, lo, n) {
  let h = 0x811C9DC5;
  for (let k = 0; k < n; k++) h = Math.imul(h ^ mem[g2w(lo + k)], 16777619);
  return h >>> 0;
}

function run(inst, a, prog, codeAt, mode, mask, dataSeed) {
  const { e, mem, g2w } = inst;
  const r = rng(dataSeed);
  for (let k = 0; k < 0x4000; k++) mem[g2w(a.buf + k)] = r() & 0xFF;
  for (let k = 0; k < 0x3000; k++) mem[g2w(a.stackTop - 0x3000 + k)] = 0xA5;
  mem.set(prog.bytes, g2w(codeAt));
  e.set_uop_opt(mask >>> 0);
  e.set_uop(mode === 'off' ? 0 : 1);
  const init = { eax: 0x12345678, ecx: N, edx: 0x9ABCDEF0, ebx: 0x0F0F0F0F, ebp: 7, esi: a.buf, edi: a.buf + 0x2000 };
  for (const rr of REGS.slice(0, 7)) e['set_' + rr](init[rr] >>> 0);
  const f0 = e.uop_opt_stat(28), en0 = e.uop_stats(4);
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
  const m = new Uint8Array(e.memory.buffer);
  const st = { ok, err, stops: stops.join(','), flags: e.uop_flags() | (e.uop_af ? e.uop_af() << 5 : 0),
    buf: hashRange(m, g2w, a.buf, 0x4000), stack: hashRange(m, g2w, a.stackTop - 0x3000, 0x3000),
    regs: REGS.map((rr) => e['get_' + rr]() >>> 0), fused: e.uop_opt_stat(28) - f0, enters: e.uop_stats(4) - en0 };
  e.set_uop(0);
  return st;
}

async function main() {
  bench.ensureBuilt();
  const inst = await bench.newInstance();
  const { e } = inst;
  const a = bench.layout(inst.imageBase, 0x20000);
  const base = (e.get_uop_opt() >>> 0) & ~PPF;
  let slot = 64;
  const nextCode = () => { const at = a.code + 0x1000 * (64 + (slot++ - 64) % 3000); e.invalidate_code_range(at, 0x1000); return at; };
  let fails = 0, fused = 0, enters = 0, cases = 0, cold = 0;
  for (const clock of [0, 1]) {
    e.set_branch_clock(clock);
    for (let c = 0; c < NCASES; c++) {
      const seed = (SEED0 * 7919 + c * 104729 + clock) >>> 0;
      const r = rng(seed);
      const prog = gen(r, 4 + (r() % LEN));
      const dataSeed = r();
      const off = run(inst, a, prog, nextCode(), 'off', base, dataSeed);
      const bad = [];
      if (!off.ok) bad.push('threaded did not return');
      for (const ppf of [0, PPF]) {
        for (const mode of ['hot', 'pre']) {
          const st = run(inst, a, prog, nextCode(), mode, base | ppf, dataSeed);
          const tag = `${mode}/${ppf ? 'ppf' : 'base'}`;
          if (st.err) { bad.push(`${tag}: ${st.err}`); continue; }
          if (!st.ok) bad.push(`${tag}: did not return`);
          // a hot run that never entered is the hot gate's call (its state
          // carries across runs), not an exactness failure: counted, bounded below
          if (!st.enters) { if (mode === 'pre') bad.push(`${tag}: never entered`); else cold++; }
          if (st.buf !== off.buf) bad.push(`${tag}: buffer differs`);
          if (st.stack !== off.stack) bad.push(`${tag}: stack differs`);
          if (st.flags !== off.flags) bad.push(`${tag}: flags ${st.flags.toString(2)} vs ${off.flags.toString(2)}`);
          REGS.forEach((rr, k) => { if (st.regs[k] !== off.regs[k]) bad.push(`${tag}: ${rr} ${st.regs[k].toString(16)} vs ${off.regs[k].toString(16)}`); });
          if ((mode === 'hot' || clock) && st.stops !== off.stops) bad.push(`${tag}: batch stops differ`);
          if (!ppf && st.fused) bad.push(`${tag}: fused with PPF off`);
          if (ppf) fused += st.fused;
          enters += st.enters;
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
  e.set_uop_opt(base);
  console.log(`fuzz: ${cases} loops x 4 tier runs, push/pop pairs fused ${fused}, enters ${enters}, hot runs never entered ${cold}`);
  if (cold > cases / 10) { console.log('FAIL: too many hot runs never entered'); process.exit(1); }
  if (fused < cases) { console.log('FAIL: PPF fused too few pairs'); process.exit(1); }
  if (fails) { console.log(`FAIL: ${fails}`); process.exit(1); }
  console.log('PASS');
}

main().catch((err) => { console.error(err.stack || String(err)); process.exit(1); });
