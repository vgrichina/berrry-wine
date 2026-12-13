#!/usr/bin/env node
'use strict';
// tl;dr: read a tools/uop-prog-dump-preload.cjs dump, rank the µop programs by
// executed µops in the window, and for the top N print the guest x86 and the
// µop program side by side with execution counts, plus per-program annotations
// and the ceiling census for the JIT levers (docs/uop-tier-design.md §41):
//
//   A0 dispatch+decode  every executed µop: 1 dispatch + its operand-word loads
//   A1 regs in locals   executed vreg reads/writes of guest regs and temps,
//                       minus the entry loads/exit stores a region pays
//   A2 stack slots      executed loads/stores whose base is ESP or EBP
//   A3 flags as values  executed REC/RECF/SETSS/SETMULF/ROTF records
//   B  loop shape       back edges per entry, ESP/EBP writes in the loop,
//                       stores through other bases (alias risk for A2)
//
// usage: node tools/uop-hot-review.js DUMP.json [--top=10] [--json=OUT] [--quiet]
const fs = require('fs');
const { OPS, decodeProgram, fmtUop } = require('./uop-ops');
const { disasmAt } = require('./disasm');

const args = process.argv.slice(2);
const opt = k => { const a = args.find(x => x.startsWith('--' + k + '=')); return a ? a.split('=').slice(1).join('=') : undefined; };
const file = args.find(a => !a.startsWith('--'));
if (!file) { console.error('usage: uop-hot-review.js DUMP.json [--top=10] [--json=OUT] [--quiet]'); process.exit(2); }
const D = JSON.parse(fs.readFileSync(file, 'utf8'));
const TOP = +(opt('top') || 10), QUIET = args.includes('--quiet');
const L0 = D.layout;
const ESP = L0.regBase + 16, EBP = L0.regBase + 20;
const isReg = v => v >= L0.regBase && v < L0.regBase + 32;
const isTemp = v => v >= L0.temps && v < L0.temps + 0x4000;

function analyse(p) {
  const words = Buffer.from(p.words, 'hex');
  const code = p.addr + 64;
  // A DataView over a sparse image addressed by absolute wasm address.
  const img = new ArrayBuffer(words.length); new Uint8Array(img).set(words);
  const dv0 = new DataView(img);
  const dv = { getUint32: (a, le) => dv0.getUint32(a - code, le), getInt32: (a, le) => dv0.getInt32(a - code, le) };
  const end = code + words.length;
  const { uops, codeEnd } = decodeProgram(dv, code, end);
  const L = { ...L0, code, wins: p.wins, constLo: codeEnd, constHi: end };
  const cnt = u => p.counts[u.pc - code] || 0;
  const a = { prog: p.addr, head: p.head, enters: p.enters, uops: p.uops, nuops: uops.length, born: p.born,
    dispatch: 0, opwords: 0, vregReg: 0, vregTemp: 0, vregConst: 0, vregOther: 0,
    memLd: 0, memSt: 0, stackLd: 0, stackSt: 0, otherSt: 0, rec: 0, br: 0, back: 0, clock: 0, exits: 0,
    svc: 0, x87: 0, mmx: 0, sse: 0, espW: 0, ebpW: 0, icg: 0, ret: 0, bulk: 0, cls: {}, regsR: new Set(), regsW: new Set(),
    stackSlots: {}, bases: {} };
  for (const u of uops) {
    const n = cnt(u); if (!u.d) continue;
    a.dispatch += n; a.opwords += n * u.args.length;
    const cls = u.d.mem ? 'mem' : u.d.br ? 'br' : u.d.rec ? 'rec' : u.d.x87 ? 'x87' : u.d.mmx ? 'mmx' : u.d.sse ? 'sse' : u.d.exit ? 'exit' : u.d.svc ? 'svc' : u.d.clock ? 'clock' : 'alu';
    a.cls[cls] = (a.cls[cls] || 0) + n;
    u.d.kinds.split('').forEach((k, j) => {
      if (k !== 'a' && k !== 'd' && k !== 'm') return;
      const v = u.args[j];
      if (isReg(v)) { a.vregReg += n * (k === 'm' ? 2 : 1); (k === 'a' ? a.regsR : a.regsW).add((v - L0.regBase) >> 2); }
      else if (isTemp(v)) a.vregTemp += n * (k === 'm' ? 2 : 1);
      else if (v >= codeEnd && v < end) a.vregConst += n;
      else a.vregOther += n;
      if ((k === 'd' || k === 'm') && v === ESP) a.espW += n;
      if ((k === 'd' || k === 'm') && v === EBP) a.ebpW += n;
    });
    if (u.d.mem) {
      const base = u.args[1];
      const disp = u.d.kinds[2] === 'i' ? u.args[2] | 0 : u.args[4] | 0;
      const idx0 = u.d.kinds[2] === 'a' ? u.args[2] : 0;
      const idx = idx0 && idx0 >= codeEnd && idx0 < end && dv.getUint32(idx0, true) === 0 ? 0 : idx0;
      const st = u.d.mem === 'st';
      if (st) a.memSt += n; else a.memLd += n;
      const stack = (base === ESP || base === EBP) && !idx;
      const bn = isReg(base) ? ['EAX', 'ECX', 'EDX', 'EBX', 'ESP', 'EBP', 'ESI', 'EDI'][(base - L0.regBase) >> 2] : isTemp(base) ? 'tmp' : 'other';
      a.bases[bn] = (a.bases[bn] || 0) + n;
      if (stack) {
        if (st) a.stackSt += n; else a.stackLd += n;
        const key = (base === ESP ? 'esp' : 'ebp') + (disp >= 0 ? '+' : '') + disp;
        a.stackSlots[key] = (a.stackSlots[key] || 0) + n;
      } else if (st) a.otherSt += n;
    }
    if (u.d.rec) a.rec += n;
    if (u.d.br) { a.br += n; const t = u.args[u.d.kinds.indexOf('t')]; if (t !== undefined && t <= u.pc) a.back += n; }
    if (u.op === 62 || u.op === 64) { const t = u.args[u.d.kinds.indexOf('t')]; if (t <= u.pc) a.back += n; }
    if (u.d.clock) a.clock += n;
    if (u.d.exit) a.exits += n;
    if (u.d.svc) a.svc += n;
    if (u.d.x87) a.x87 += n; if (u.d.mmx) a.mmx += n; if (u.d.sse) a.sse += n;
    if (u.op === 71 || u.op === 149) a.icg += n;
    if (u.d.ret) a.ret += n;
    if (u.d.bulk) a.bulk += n;
  }
  a.regsR = [...a.regsR].sort(); a.regsW = [...a.regsW].sort();
  a.iterPerEnter = a.enters ? +(a.back / a.enters).toFixed(2) : null;
  return { a, uops, L, dv, cnt };
}

function x86(p) {
  const out = [];
  for (const r of p.ranges || []) {
    const buf = Buffer.from(r.bytes, 'hex');
    try { out.push(...disasmAt(buf, 0, r.lo, 400, {}, { linear: true }).filter(l => parseInt(l.slice(0, 8), 16) < r.lo + buf.length && !l.includes('<decode error>'))); }
    catch (e) { out.push(`  <disasm ${r.lo.toString(16)}: ${e.message}>`); }
    out.push('  --');
  }
  return out;
}

const progs = D.progs.slice().sort((x, y) => y.uops - x.uops);
const total = D.pccTotal || progs.reduce((s, p) => s + p.uops, 0);
const rows = [];
let cum = 0;
for (const p of progs) {
  const r = analyse(p); rows.push(r.a); cum += p.uops;
  if (rows.length <= TOP && !QUIET) {
    const a = r.a;
    console.log(`\n=== #${rows.length} prog 0x${p.addr.toString(16)} head 0x${p.head.toString(16)}  ${p.uops} uops (${(100 * p.uops / total).toFixed(1)}%, cum ${(100 * cum / total).toFixed(1)}%)  enters ${p.enters}  iters/enter ${a.iterPerEnter}  static ${a.nuops} uops${p.born ? '  [born in window]' : ''}`);
    console.log(`  classes ${JSON.stringify(a.cls)}`);
    console.log(`  vreg traffic: reg ${a.vregReg} temp ${a.vregTemp} const ${a.vregConst} other ${a.vregOther}; regs read ${a.regsR} written ${a.regsW}; ESP writes ${a.espW} EBP writes ${a.ebpW}`);
    console.log(`  mem: ld ${a.memLd} st ${a.memSt}; stack ld ${a.stackLd} st ${a.stackSt}; other-base st ${a.otherSt}; bases ${JSON.stringify(a.bases)}`);
    console.log(`  stack slots ${JSON.stringify(Object.entries(a.stackSlots).sort((x, y) => y[1] - x[1]).slice(0, 12))}`);
    console.log(`  rec ${a.rec} br ${a.br} back ${a.back} exits ${a.exits} svc ${a.svc} x87 ${a.x87} mmx ${a.mmx} sse ${a.sse} icg ${a.icg} ret ${a.ret} bulk ${a.bulk}`);
    console.log('  -- x86');
    for (const l of x86(p)) console.log('  ' + l);
    console.log('  -- uops (count  offset  op)');
    for (const u of r.uops) console.log(`  ${String(r.cnt(u)).padStart(9)}  ${(u.pc - r.L.code).toString(16).padStart(4)}  ${fmtUop(u, r.L, r.dv)}`);
  }
}
// Totals over every program: the ceiling census.
const sum = k => rows.reduce((s, a) => s + (a[k] || 0), 0);
const enters = sum('enters');
const T = { programs: rows.length, uops: total, inPrograms: sum('uops'), enters, dispatch: sum('dispatch'), opwords: sum('opwords'),
  vregReg: sum('vregReg'), vregTemp: sum('vregTemp'), vregConst: sum('vregConst'), memLd: sum('memLd'), memSt: sum('memSt'),
  stackLd: sum('stackLd'), stackSt: sum('stackSt'), otherSt: sum('otherSt'), rec: sum('rec'), br: sum('br'), back: sum('back'),
  exits: sum('exits'), svc: sum('svc'), x87: sum('x87'), mmx: sum('mmx'), sse: sum('sse'), icg: sum('icg'), ret: sum('ret'),
  espW: sum('espW'), hist: D.hist };
T.top10share = +(rows.slice(0, 10).reduce((s, a) => s + a.uops, 0) / total).toFixed(3);
T.top50share = +(rows.slice(0, 50).reduce((s, a) => s + a.uops, 0) / total).toFixed(3);
T.per = { uopsPerEnter: +(total / Math.max(1, enters)).toFixed(1), vregPerUop: +((T.vregReg + T.vregTemp + T.vregConst) / total).toFixed(2),
  opwordsPerUop: +(T.opwords / total).toFixed(2), stackMemShare: +((T.stackLd + T.stackSt) / Math.max(1, T.memLd + T.memSt)).toFixed(3),
  recPerUop: +(T.rec / total).toFixed(3), backPerEnter: +(T.back / Math.max(1, enters)).toFixed(2) };
console.log('\n=== totals ' + JSON.stringify(T));
if (opt('json')) fs.writeFileSync(opt('json'), JSON.stringify({ file, totals: T, programs: rows.slice(0, 200) }, null, 1));
