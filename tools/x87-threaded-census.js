#!/usr/bin/env node
'use strict';
// tl;dr: which x87 instructions run THREADED (outside the µop tier), how
// often, in which form, and why the tier did not take them.
//
//   cen = run.js --uop-census --handler-hist-thread=0 --hist-json=CEN.json
//         --hist-json-blocks=0 [window flags]        (blocks left threaded)
//   node tools/uop-census.js CEN.log --hist=CEN.json --json > CEN.census.json
//   node tools/x87-threaded-census.js --cen=CEN.json [--census=CEN.census.json]
//        --pe-dir=DIR[,DIR] [--exe=FILE] [--exe-base=0x400000] [--top=N] [--json=OUT]
//
// Every threaded block is decoded from the PE files to its first control
// transfer (as interp-census.js does) and each D8-DF instruction is weighed by
// the block's entries. Forms are classified from the opcode and ModRM bytes,
// not from tools/disasm.js's text, whose operand sizes are wrong for several
// x87 encodings (DB /5 m80, DF /7 m64, D9 /5 m16). Reported:
//
//   by form     group/reg with operand size, and the threaded op the decoder
//               emits for it: 190 th_fpu_mem_ro (base+disp), 188 th_fpu_mem
//               (absolute or SIB), 189 th_fpu_reg. For memory forms, whether
//               06's threaded fast arm takes it ("fast", ops 188-190),
//               else whether $fpu_exec_mem's --fpu-direct entry takes it
//               ("direct"), falls to $fpu_exec_mem_plain ("plain") or to
//               $fpu_exec_reg ("reg");
//   by verdict  the µop census verdict on the block when it is itself a
//               head, else "not-a-head" (straight-line code reached by calls
//               and jumps only: the tier never sees it as a loop candidate);
//   top blocks  the hottest threaded blocks holding x87, with their forms.
//
// Shares are of x87 instructions executed threaded in the window, and of all
// threaded guest instructions. Block entries count a block once per entry
// even if a fault or yield cut it short, so these are upper bounds by a hair.
const fs = require('fs');
const path = require('path');
const { readHist, makeAttributor } = require('./hist-blocks');
const { disasmAt } = require('./disasm');
const { readPE } = require('../lib/pe');

const argv = process.argv.slice(2);
const flag = (n, d) => { const a = argv.find(x => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
if (!flag('cen')) {
  console.error('usage: x87-threaded-census.js --cen=CEN.json [--census=CEN.census.json] --pe-dir=DIR[,DIR] [--exe=FILE] [--top=N] [--json=OUT]');
  process.exit(2);
}
const TOP = parseInt(flag('top', '25'), 10);
const EXE_BASE = parseInt(flag('exe-base', '0x400000'), 16) >>> 0;
const PE_DIR = flag('pe-dir', null);
const EXE = flag('exe', null);
const hex = v => '0x' + (v >>> 0).toString(16);
const pct = (a, b) => b ? (100 * a / b).toFixed(1) + '%' : '-';
const cen = readHist(flag('cen'));
const census = flag('census') ? JSON.parse(fs.readFileSync(flag('census'), 'utf8')) : null;
const attribute = makeAttributor(cen, EXE_BASE);

const peCache = new Map();
function peFor(name) {
  if (peCache.has(name)) return peCache.get(name);
  let pe = null;
  if (name === 'exe' && EXE) pe = readPE(EXE);
  else if (PE_DIR) {
    const want = name.toLowerCase();
    for (const dir of PE_DIR.split(',')) {
      const f = fs.readdirSync(dir).find(x => x.toLowerCase() === want);
      if (f) { try { pe = readPE(path.join(dir, f)); break; } catch (_) { pe = null; } }
    }
  }
  peCache.set(name, pe);
  return pe;
}

const LINE = /^\s*([0-9a-f]+)\s+((?:[0-9a-f]{2} )+)\s*(.*)$/i;
const CT = /^(j[a-z]+|call|ret|retn|retf|loop[a-z]*|int|iret[a-z]*|hlt|ud2)\b/;
const mnem = t => t.replace(/^(fs|gs|es|ds|ss|cs|lock|rep[a-z]*): ?/, '').split(' ')[0];
const cache = new Map();
function block(addr) {
  if (cache.has(addr)) return cache.get(addr);
  const at = attribute(addr);
  const pe = peFor(at.name);
  const out = [];
  if (pe) {
    const off = pe.va2off(at.va);
    let lines = [];
    if (off != null && off >= 0) { try { lines = disasmAt(pe.buf, off, at.va, 64); } catch (_) { lines = []; } }
    for (const l of lines) {
      const m = LINE.exec(l);
      if (!m) break;
      const t = m[3].trim().replace(/\s+/g, ' ');
      if (/decode error|\?\?/.test(t)) break;
      out.push({ bytes: m[2].trim().split(' ').map(b => parseInt(b, 16)), t, va: parseInt(m[1], 16) >>> 0 });
      if (CT.test(mnem(t))) break;
    }
  }
  const r = { mod: at.name, va: at.va, ins: out };
  cache.set(addr, r);
  return r;
}

// ---- x87 form from bytes ------------------------------------------------------
const MEM = [
  // D8: m32fp arith
  ['fadd m32', 'fmul m32', 'fcom m32', 'fcomp m32', 'fsub m32', 'fsubr m32', 'fdiv m32', 'fdivr m32'],
  // D9
  ['fld m32', '(d9 /1)', 'fst m32', 'fstp m32', 'fldenv', 'fldcw m16', 'fnstenv', 'fnstcw m16'],
  // DA: m32int arith
  ['fiadd m32i', 'fimul m32i', 'ficom m32i', 'ficomp m32i', 'fisub m32i', 'fisubr m32i', 'fidiv m32i', 'fidivr m32i'],
  // DB
  ['fild m32i', 'fisttp m32i', 'fist m32i', 'fistp m32i', '(db /4)', 'fld m80', '(db /6)', 'fstp m80'],
  // DC: m64fp arith
  ['fadd m64', 'fmul m64', 'fcom m64', 'fcomp m64', 'fsub m64', 'fsubr m64', 'fdiv m64', 'fdivr m64'],
  // DD
  ['fld m64', 'fisttp m64i', 'fst m64', 'fstp m64', 'frstor', '(dd /5)', 'fnsave', 'fnstsw m16'],
  // DE: m16int arith
  ['fiadd m16i', 'fimul m16i', 'ficom m16i', 'ficomp m16i', 'fisub m16i', 'fisubr m16i', 'fidiv m16i', 'fidivr m16i'],
  // DF
  ['fild m16i', 'fisttp m16i', 'fist m16i', 'fistp m16i', 'fbld', 'fild m64i', 'fbstp', 'fistp m64i'],
];
// Mirrors 06 $fpu_exec_mem's --fpu-direct entry.
function directForm(g, r) {
  if ((g & 3) === 0 && ((0xCE >> r) & 1) === 0) return true;          // D8/DC add, sub, subr
  if ((g & 3) === 0 && r >= 2 && r <= 3) return true;                  // D8/DC com, comp
  if (r === 0 && (g === 5 || g === 1 || g === 3)) return true;         // fld m64/m32, fild m32
  return false;
}
// Mirrors 06's threaded fast arms: $th_fpu_mem_ro (190) and $th_fpu_mem (188)
// share them: FLD/FST/FSTP, FADD/FMUL/FSUB/FSUBR and FCOM/FCOMP with m32/m64
// operands, FILD/FIST/FISTP m32; $th_fpu_reg (189) takes D8/DC/DE
// add/mul/sub/subr, FLD ST(i), FXCH, FST/FSTP ST(i), FRNDINT and FNSTSW AX.
const ARITH = r => r === 0 || r === 1 || r === 4 || r === 5;
function fastMem(g, r) { return ((g === 0 || g === 4) && (ARITH(r) || r === 2 || r === 3)) || ((g === 1 || g === 5 || g === 3) && (r === 0 || r === 2 || r === 3)); }
function fastReg(g, r, modrm) { return ((g === 0 || g === 4 || g === 6) && ARITH(r)) || (g === 1 && r <= 1) || (g === 5 && (r === 2 || r === 3)) || modrm === 0xfc && g === 1 || modrm === 0xe0 && g === 7; }
const REG = {
  0: ['fadd st,st(i)', 'fmul st,st(i)', 'fcom st(i)', 'fcomp st(i)', 'fsub st,st(i)', 'fsubr st,st(i)', 'fdiv st,st(i)', 'fdivr st,st(i)'],
  2: ['fcmovb', 'fcmove', 'fcmovbe', 'fcmovu', '(da /4)', 'fucompp', '(da /6)', '(da /7)'],
  3: ['fcmovnb', 'fcmovne', 'fcmovnbe', 'fcmovnu', 'fnclex/fninit', 'fucomi', 'fcomi', '(db /7)'],
  4: ['fadd st(i),st', 'fmul st(i),st', '(dc /2)', '(dc /3)', 'fsubr st(i),st', 'fsub st(i),st', 'fdivr st(i),st', 'fdiv st(i),st'],
  5: ['ffree', '(dd /1)', 'fst st(i)', 'fstp st(i)', 'fucom', 'fucomp', '(dd /6)', '(dd /7)'],
  6: ['faddp', 'fmulp', '(de /2)', 'fcompp', 'fsubrp', 'fsubp', 'fdivrp', 'fdivp'],
  7: ['ffreep', '(df /1)', '(df /2)', '(df /3)', 'fnstsw ax', 'fucomip', 'fcomip', '(df /7)'],
};
const D9REG = ['fld st(i)', 'fxch', 'fnop', '(d9 d8+)', null, null, null, null];
const D9E = { 0xe0: 'fchs', 0xe1: 'fabs', 0xe4: 'ftst', 0xe5: 'fxam', 0xe8: 'fld1', 0xe9: 'fldl2t', 0xea: 'fldl2e',
  0xeb: 'fldpi', 0xec: 'fldlg2', 0xed: 'fldln2', 0xee: 'fldz', 0xf0: 'f2xm1', 0xf1: 'fyl2x', 0xf2: 'fptan', 0xf3: 'fpatan',
  0xf4: 'fxtract', 0xf5: 'fprem1', 0xf6: 'fdecstp', 0xf7: 'fincstp', 0xf8: 'fprem', 0xf9: 'fyl2xp1', 0xfa: 'fsqrt',
  0xfb: 'fsincos', 0xfc: 'frndint', 0xfd: 'fscale', 0xfe: 'fsin', 0xff: 'fcos' };

function classify(bytes) {
  let k = 0;
  while (k < bytes.length && [0x26, 0x2e, 0x36, 0x3e, 0x64, 0x65, 0x66, 0x67, 0xf0, 0xf2, 0xf3, 0x9b].includes(bytes[k])) k++;
  const op = bytes[k];
  if (op < 0xd8 || op > 0xdf || k + 1 >= bytes.length) return null;
  const g = op - 0xd8;
  const modrm = bytes[k + 1];
  const mod = modrm >> 6, r = (modrm >> 3) & 7, rm = modrm & 7;
  if (mod === 3) {
    let name;
    if (g === 1) name = D9REG[r] || D9E[modrm] || `(d9 ${modrm.toString(16)})`;
    else if (g === 7 && modrm === 0xe0) name = 'fnstsw ax';
    else name = REG[g][r];
    return { form: name, path: fastReg(g, r, modrm) ? 'fast' : 'reg', handler: 189 };
  }
  // memory: base+disp (no SIB index) -> 190, absolute or SIB -> 188
  let simple;
  if (rm === 4) {
    const sib = bytes[k + 2];
    const index = (sib >> 3) & 7, base = sib & 7;
    simple = index === 4 && !(base === 5 && mod === 0);   // [esp+disp] style: no index
  } else simple = !(rm === 5 && mod === 0);               // disp32 absolute -> 188
  if (fastMem(g, r)) return { form: MEM[g][r], path: 'fast', handler: simple ? 190 : 188 };
  return { form: MEM[g][r], path: directForm(g, r) ? 'direct' : 'plain', handler: simple ? 190 : 188 };
}

// ---- verdicts -------------------------------------------------------------------
const headV = new Map();
if (census) {
  for (const h of census.heads) {
    const v = h.live ? 'live' : (h.poor && h.poor.length) ? 'poor'
      : Object.keys(h.declines || {}).length ? `declined:${h.last}` : h.installs ? 'installed' : (h.last || 'seen');
    headV.set(h.eip >>> 0, v);
  }
}

// ---- tally ----------------------------------------------------------------------
let totI = 0, x87I = 0, undecoded = 0;
const byForm = new Map(), byVerdict = new Map(), byMod = new Map(), byHandler = new Map(), byPath = new Map();
const blocks = [];
const bump = (m, k, n) => m.set(k, (m.get(k) || 0) + n);
for (const [h, n] of cen.blocks) {
  const a = parseInt(h, 16) >>> 0;
  const b = block(a);
  if (!b.ins.length) { undecoded += n; continue; }
  totI += n * b.ins.length;
  const forms = [];
  for (const i of b.ins) {
    const c = classify(i.bytes);
    if (!c) continue;
    forms.push(c.form);
    x87I += n;
    const key = `${c.form}|${c.handler}|${c.path}`;
    bump(byForm, key, n);
    bump(byHandler, c.handler, n);
    bump(byPath, c.path, n);
    bump(byMod, b.mod, n);
    bump(byVerdict, headV.get(a) || (census ? 'not-a-head' : 'no-census'), n);
  }
  if (forms.length) blocks.push({ a, n, mod: b.mod, va: b.va, len: b.ins.length, forms, w: n * forms.length,
    v: headV.get(a) || (census ? 'not-a-head' : 'no-census') });
}

const sorted = m => [...m.entries()].sort((x, y) => y[1] - x[1]);
const say = s => console.log(s);
say(`window ${JSON.stringify(cen.window || {})}  threaded guest instructions ${totI}  undecoded block entries ${undecoded}`);
// Histograms from before 04 $hot_block_hist_unrecord (no `tierEnters`) count
// every µop enter as a threaded entry of its head block, so the live and
// installed rows below hold x87 the tier already ran (docs/uop-tier-design.md §40.1).
if (cen.tierEnters === undefined)
  say('NOTE: histogram predates tierEnters: µop enters are counted as threaded head entries; the live/installed verdict rows are mostly tier work');
say(`x87 instructions executed threaded: ${x87I} (${pct(x87I, totI)} of threaded instructions)`);
say(`by threaded op: ${sorted(byHandler).map(([k, v]) => `${k}=${v} (${pct(v, x87I)})`).join('  ')}`);
say(`by 06 path: ${sorted(byPath).map(([k, v]) => `${k}=${v} (${pct(v, x87I)})`).join('  ')}`);
say('\nby form (form | threaded op | 06 path):');
for (const [k, v] of sorted(byForm).slice(0, 40)) say(`  ${k.padEnd(34)} ${String(v).padStart(11)}  ${pct(v, x87I).padStart(6)}`);
say('\nby µop verdict of the block (as a head):');
for (const [k, v] of sorted(byVerdict)) say(`  ${k.padEnd(34)} ${String(v).padStart(11)}  ${pct(v, x87I).padStart(6)}`);
say('\nby module:');
for (const [k, v] of sorted(byMod)) say(`  ${k.padEnd(34)} ${String(v).padStart(11)}  ${pct(v, x87I).padStart(6)}`);
say(`\ntop ${TOP} threaded blocks by x87 instructions executed:`);
blocks.sort((x, y) => y.w - x.w);
for (const b of blocks.slice(0, TOP)) {
  say(`  ${b.mod}+${hex(b.va)}  entries ${b.n}  insns ${b.len}  x87 ${b.forms.length}  ${pct(b.w, x87I)}  [${b.v}]  ${b.forms.join('; ')}`);
}
const out = flag('json');
if (out) {
  fs.writeFileSync(out, JSON.stringify({ window: cen.window, totI, x87I, undecoded,
    byForm: Object.fromEntries(byForm), byHandler: Object.fromEntries(byHandler), byPath: Object.fromEntries(byPath),
    byVerdict: Object.fromEntries(byVerdict), byMod: Object.fromEntries(byMod),
    top: blocks.slice(0, 200).map(b => ({ ...b, a: hex(b.a), va: hex(b.va) })) }, null, 1));
}
