#!/usr/bin/env node
'use strict';
// tl;dr: the AOT region-JIT ceiling generator (docs/uop-tier-design.md §41).
// Reads a tools/uop-prog-dump-preload.cjs dump, takes the hottest µop
// programs, and writes src/07k-uop-jit-gen.wat: one wasm function per program
// with $uop_fast's contract, plus $uop_jit_dispatch (07j). Benchmark builds
// only; never commit a generated 07k.
//
//   node tools/uop-aot-jit.js DUMP.json [--top=N | --cover=0.9] [--level=a0|a1|a3|a3w]
//        [--out=src/07k-uop-jit-gen.wat] [--report=FILE.json]
//
// Levels (each includes the previous):
//   a0   operands are constants (no dispatch, no operand-word loads); every
//        vreg still lives in memory: (i32.load (i32.const addr))
//   a1   guest registers and temps in wasm locals: loaded at entry when live,
//        stored back at every exit / service / hand-over to $uop_fast
//   a3   the lazy flag record (flag_op/a/b/res/sign_shift, saved_cf) in
//        locals, written to the globals only at exits
//   a3w  plus each window slot's lo/span/delta in locals, loaded at entry
//        (nothing inside a generated function can move a window)
//
// Shape of a generated function: the program's basic blocks in layout order
// inside `(loop $top (block $Ln ... (block $L0 (br_table ... lbl)) B0) B1 ...)`.
// A forward transfer to block j is `br $Lj`; a backward one sets lbl and
// branches to $top (one br_table per loop iteration, none per µop). Entries
// are the program start and the op after each service op (where $uop_run
// re-enters after the service). A window miss, and any op not translated,
// flushes and return_calls $uop_fast at that op, which then runs it exactly
// as it always does (TLB refill, reguard, its deopt stub).
const fs = require('fs');
const path = require('path');
const { OPS, decodeProgram } = require('./uop-ops');

const argv = process.argv.slice(2);
const opt = k => { const a = argv.find(x => x.startsWith('--' + k + '=')); return a ? a.split('=').slice(1).join('=') : undefined; };
const file = argv.find(a => !a.startsWith('--'));
if (!file) { console.error('usage: uop-aot-jit.js DUMP.json [--top=N|--cover=F] [--level=a0|a1|a3|a3w] [--out=F]'); process.exit(2); }
const LEVEL = opt('level') || 'a1';
const LV = { a0: 0, a1: 1, a3: 3, a3w: 4 }[LEVEL];
if (LV === undefined) throw new Error('bad --level');
const OUT = opt('out') || path.join(__dirname, '..', 'src', '07k-uop-jit-gen.wat');
const D = JSON.parse(fs.readFileSync(file, 'utf8'));
const L0 = D.layout;
const isReg = v => v >= L0.regBase && v < L0.regBase + 32 && !(v & 3);
const isTemp = v => v >= L0.temps && v < L0.temps + 0x4000 && !(v & 3);
const ESP = L0.regBase + 16;

// Ops $uop_fast sends to $svc unconditionally: the JIT returns io kind 1 at them.
const SVC = new Set([26, 31, 55, 57, 66, 67, 88, 89, 90, 106, 111, 147, 148, 149, 150, 151]);
// Ops translated natively.
const NATIVE = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 27, 28, 29, 30,
  32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 56, 58, 59, 60, 61, 62, 63, 64, 65,
  68, 69, 70, 71, 78, 79, 80, 81, 84, 86, 87, 112, 113, 115, 144, 145, 146]);
const FLAGG = ['flag_op', 'flag_a', 'flag_b', 'flag_res', 'flag_sign_shift', 'saved_cf'];

function loadProgram(p) {
  const words = Buffer.from(p.words, 'hex');
  const code = p.addr + 64, end = code + words.length;
  const dv0 = new DataView(words.buffer, words.byteOffset, words.byteLength);
  const dv = { getUint32: (a, le) => dv0.getUint32(a - code, le), getInt32: (a, le) => dv0.getInt32(a - code, le) };
  const { uops, codeEnd } = decodeProgram(dv, code, end);
  return { p, code, end, codeEnd, dv, uops, words };
}

function gen(P, fname) {
  const { code, end, codeEnd, dv, uops } = P;
  const at = new Map(uops.map((u, i) => [u.pc, i]));
  const isConst = v => v >= codeEnd && v < end;
  const cval = v => dv.getInt32(v, true);
  const bad = uops.find(u => u.bad);
  if (bad) throw new Error(`undecodable op ${bad.op} at +0x${(bad.pc - code).toString(16)}`);
  // ---- vreg classes
  const local = v => LV >= 1 && (isReg(v) || isTemp(v));
  // ---- basic blocks
  const leaders = new Set([code]);
  const tgt = (u, k) => u.args[u.d.kinds.indexOf(k)];
  const entries = [code];
  uops.forEach((u, i) => {
    const d = u.d, next = uops[i + 1] ? uops[i + 1].pc : null;
    d.kinds.split('').forEach((k, j) => { if (k === 't') leaders.add(u.args[j]); });
    if ([27, 58, 70, 112, 81].includes(u.op)) d.kinds.split('').forEach((k, j) => { if (k === 'x') leaders.add(u.args[j]); });
    if (u.op === 112) leaders.add(u.args[3]);
    if (u.op === 81) for (let k = 0; k < u.args[1]; k++) { const g = u.pc + 16 + 8 * k; leaders.add(dv.getUint32(g + 4, true)); }
    const term = d.br || d.exit || [27, 58, 62, 64, 70, 71, 81, 112].includes(u.op) || SVC.has(u.op) || !NATIVE.has(u.op);
    if (term && next !== null) leaders.add(next);
    if ((SVC.has(u.op) || u.op === 71 || u.op === 79 || u.op === 80 || u.op === 87 || u.op === 112) && next !== null) entries.push(next);
  });
  for (const l of leaders) if (!at.has(l)) throw new Error(`label +0x${(l - code).toString(16)} is not an op`); // refuse
  const lead = [...leaders].sort((a, b) => a - b);
  const blockOf = new Map(lead.map((pc, i) => [pc, i]));
  const blocks = lead.map((pc, i) => {
    const s = at.get(pc), e = i + 1 < lead.length ? at.get(lead[i + 1]) : uops.length;
    return { pc, i, ops: uops.slice(s, e) };
  });
  // ---- dataflow over blocks: successors, use/def
  const succ = b => {
    const out = [], last = b.ops[b.ops.length - 1], d = last.d;
    const fall = blocks[b.i + 1] ? b.i + 1 : null;
    for (const u of b.ops) {
      if (u === last) break;
    }
    const tg = k => blockOf.get(tgt(last, k));
    if (!NATIVE.has(last.op) || SVC.has(last.op) || d.exit) return out;
    if (last.op === 25 || last.op === 62) return [tg('t')];
    if (d.br || last.op === 64) { out.push(tg('t')); if (fall !== null) out.push(fall); return out; }
    if (last.op === 27 || last.op === 58 || last.op === 70) { out.push(blockOf.get(last.args[last.d.kinds.indexOf('x')])); if (fall !== null) out.push(fall); return out; }
    if (last.op === 71) { if (fall !== null) out.push(fall); return out; }
    if (last.op === 112) return [blockOf.get(last.args[2]), blockOf.get(last.args[3])];
    if (last.op === 81) { out.push(blockOf.get(last.args[2])); for (let k = 0; k < last.args[1]; k++) out.push(blockOf.get(dv.getUint32(last.pc + 16 + 8 * k + 4, true))); return out; }
    if (fall !== null) out.push(fall);
    return out;
  };
  const vrefs = u => {
    const r = [], w = [];
    u.d.kinds.split('').forEach((k, j) => {
      const v = u.args[j];
      if (!local(v)) return;
      if (k === 'a') r.push(v); else if (k === 'd') w.push(v); else if (k === 'm') { r.push(v); w.push(v); }
    });
    if (u.op === 112 && LV >= 1) { r.push(ESP); w.push(ESP); }
    return { r, w };
  };
  // flag record fields an op writes (a3 keeps them in locals: keys 'f_<global>')
  const FW = { 28: FLAGG.slice(0, 5), 56: FLAGG, 65: ['flag_sign_shift'], 69: ['flag_op', 'flag_b', 'flag_res'], 144: FLAGG.slice(0, 5), 145: FLAGG.slice(0, 5), 146: FLAGG.slice(0, 5) };
  const vrefsF = u => { const x = vrefs(u); if (LV >= 3 && FW[u.op]) for (const g of FW[u.op]) x.w.push('f_' + g); return x; };
  const allLocals = new Set();
  for (const u of uops) { const { r, w } = vrefs(u); r.forEach(v => allLocals.add(v)); w.forEach(v => allLocals.add(v)); }
  const regsAll = [...allLocals].filter(isReg);
  // Liveness: the guest registers are live at every exit; a hand-over to
  // $uop_fast or $uop_run continues the same program, so needs exactly what
  // is live at that op (ordinary liveness); temps are dead at exits.
  const flushAt = u => u.d.mem || SVC.has(u.op) || !NATIVE.has(u.op) || u.d.exit || [71, 79, 80, 87, 112, 113].includes(u.op);
  for (const b of blocks) {
    b.succ = succ(b).filter(s => s !== undefined);
    b.use = new Set(); b.def = new Set();
    for (const u of b.ops) {
      const { r, w } = vrefsF(u);
      if (u.d.exit || SVC.has(u.op) || !NATIVE.has(u.op)) for (const v of regsAll) if (!b.def.has(v)) b.use.add(v);
      for (const v of r) if (!b.def.has(v)) b.use.add(v);
      for (const v of w) b.def.add(v);
    }
  }
  for (const b of blocks) b.liveIn = new Set(b.use);
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = blocks.length - 1; i >= 0; i--) {
      const b = blocks[i];
      for (const s of b.succ) for (const v of blocks[s].liveIn) if (!b.def.has(v) && !b.liveIn.has(v)) { b.liveIn.add(v); changed = true; }
    }
  }
  const entryBlocks = entries.map(pc => blockOf.get(pc)).filter(x => x !== undefined);
  const isEntry = new Set(entryBlocks);
  const load = new Set();
  for (const e of entryBlocks) for (const v of blocks[e].liveIn) load.add(v);
  // A flush stores what MAY have been written on the way to it; each of those
  // must hold its right value there: MUST-written, or loaded at entry.
  const preds = blocks.map(() => []);
  blocks.forEach(b => b.succ.forEach(s => preds[s].push(b.i)));
  const keys = new Set(); for (const u of uops) vrefsF(u).w.forEach(v => keys.add(v));
  const mayIn = blocks.map(() => new Set());
  const mustIn = blocks.map((b, i) => isEntry.has(i) ? new Set() : new Set(keys));
  const outOf = (S, i) => { const s = new Set(S[i]); for (const v of blocks[i].def) s.add(v); return s; };
  changed = true;
  while (changed) {
    changed = false;
    for (const b of blocks) {
      const ins = preds[b.i].map(p => [outOf(mayIn, p), outOf(mustIn, p)]);
      const may = new Set(mayIn[b.i]); for (const [m] of ins) for (const v of m) may.add(v);
      let must = isEntry.has(b.i) || !ins.length ? new Set() : ins.map(x => x[1]).reduce((a, s) => new Set([...a].filter(v => s.has(v))));
      if (may.size !== mayIn[b.i].size) { mayIn[b.i] = may; changed = true; }
      if (must.size !== mustIn[b.i].size) { mustIn[b.i] = must; changed = true; }
    }
  }
  const siteFlush = new Map();
  for (const b of blocks) {
    const may = new Set(mayIn[b.i]), must = new Set(mustIn[b.i]);
    for (const u of b.ops) {
      if (flushAt(u)) {
        const fsx = [...may].sort();
        siteFlush.set(u.pc, fsx);
        for (const v of fsx) if (!must.has(v)) load.add(v);
      }
      for (const v of vrefsF(u).w) { may.add(v); must.add(v); }
    }
  }
  const flushSet = [...keys];
  // ---- names
  const ln = v => isReg(v) ? '$r' + ((v - L0.regBase) >> 2) : '$t' + ((v - L0.temps) >> 2);
  const RD = v => {
    if (local(v)) return `(local.get ${ln(v)})`;
    if (isConst(v)) return `(i32.const ${cval(v)})`;
    return `(i32.load (i32.const ${v}))`;
  };
  const WR = (v, e) => local(v) ? `(local.set ${ln(v)} ${e})` : `(i32.store (i32.const ${v}) ${e})`;
  const FS = (g, e) => LV >= 3 ? `(local.set $f_${g} ${e})` : `(global.set $${g} ${e})`;
  const flagsWritten = new Set();
  const winsUsed = new Set();
  const I = n => `(i32.const ${n | 0})`;
  const out = [];
  const emit = s => out.push(s);
  // ---- transfers
  const go = (from, toPc) => {
    const j = blockOf.get(toPc);
    if (j === undefined) throw new Error('no block at ' + toPc);
    if (j > from) return `(br $L${j})`;
    backTargets.add(j);
    return `(local.set $lbl ${I(j)}) (br $top)`;
  };
  const backTargets = new Set(entryBlocks);
  const groups = new Map();
  const site = (pc, how, pre) => {
    const fsx = siteFlush.get(pc) || [];
    const key = fsx.join(',');
    if (!groups.has(key)) groups.set(key, fsx);
    const k = [...groups.keys()].indexOf(key);
    return `${pre ? pre + ' ' : ''}(local.set $rpc ${I(pc)}) (local.set $how (i32.const ${how})) (br $F${k})`;
  };
  const deopt = pc => site(pc, 3);
  const svc = pc => site(pc, 2);
  const win = (w, k) => {
    winsUsed.add(w);
    if (LV >= 4) return `(local.get $w${w}_${k})`;
    return `(i32.load offset=${4 * k} (i32.const ${w}))`;
  };
  const memop = (u, ga, size, body) => {
    const w = u.args[u.d.kinds.indexOf('w')];
    const chk = size === 1
      ? `(i32.ge_u (i32.sub (local.get $ga) ${win(w, 0)}) ${win(w, 1)})`
      : `(i32.gt_u (i32.sub (local.get $ga) ${win(w, 0)}) (i32.sub ${win(w, 1)} ${I(size)}))`;
    emit(`(local.set $ga ${ga})`);
    emit(`(if ${chk} (then ${deopt(u.pc)}))`);
    emit(body(`(i32.add (local.get $ga) ${win(w, 2)})`));
  };
  const A = (u, j) => RD(u.args[j]);
  const IM = (u, j) => I(u.args[j]);
  const bin = { 3: 'i32.add', 4: 'i32.sub', 5: 'i32.and', 6: 'i32.or', 7: 'i32.xor', 43: 'i32.shl', 44: 'i32.shr_u', 45: 'i32.shr_s', 46: 'i32.mul', 54: 'i32.lt_u', 61: 'i32.lt_s' };
  const bini = { 8: 'i32.add', 9: 'i32.and', 10: 'i32.shl', 11: 'i32.shr_u', 12: 'i32.shr_s', 41: 'i32.or', 42: 'i32.xor' };
  const brc = { 23: 'i32.ne', 24: 'i32.lt_u', 30: 'i32.ge_u', 51: 'i32.eq', 52: 'i32.lt_s', 53: 'i32.ge_s' };
  const ldk = { 13: ['i32.load', 4], 14: ['i32.load8_u', 1], 29: ['i32.load16_u', 2] };
  const ldx = { 33: ['i32.load', 4], 34: ['i32.load16_u', 2], 35: ['i32.load16_s', 2], 36: ['i32.load8_u', 1], 37: ['i32.load8_s', 1] };
  const stk = { 17: ['i32.store', 4], 18: ['i32.store8', 1], 19: ['i32.store16', 2] };
  const stx = { 38: ['i32.store', 4], 39: ['i32.store16', 2], 40: ['i32.store8', 1] };
  const exitTo = (pc, pre) => site(pc, 1, pre);
  let stats = { native: 0, deopt: 0, svc: 0 };
  function op(b, u) {
    const o = u.op, nxt = () => '';
    if (SVC.has(o)) { stats.svc++; emit(svc(u.pc)); return; }
    if (!NATIVE.has(o)) { stats.deopt++; emit(deopt(u.pc)); return; }
    stats.native++;
    if (bin[o]) return emit(WR(u.args[0], `(${bin[o]} ${A(u, 1)} ${A(u, 2)})`));
    if (bini[o]) return emit(WR(u.args[0], `(${bini[o]} ${A(u, 1)} ${IM(u, 2)})`));
    if (brc[o]) {
      emit(`(local.set $budget (i32.sub (local.get $budget) (i32.const 1)))`);
      return emit(`(if (${brc[o]} ${A(u, 0)} ${A(u, 1)}) (then ${go(b.i, u.args[2])}))`);
    }
    if (ldk[o]) return memop(u, `(i32.add ${A(u, 1)} ${IM(u, 2)})`, ldk[o][1], a => WR(u.args[0], `(${ldk[o][0]} ${a})`));
    if (ldx[o]) return memop(u, `(i32.add (i32.add ${A(u, 1)} (i32.shl ${A(u, 2)} ${IM(u, 3)})) ${IM(u, 4)})`, ldx[o][1], a => WR(u.args[0], `(${ldx[o][0]} ${a})`));
    if (stk[o]) return memop(u, `(i32.add ${A(u, 1)} ${IM(u, 2)})`, stk[o][1], a => `(${stk[o][0]} ${a} ${A(u, 0)})`);
    if (stx[o]) return memop(u, `(i32.add (i32.add ${A(u, 1)} (i32.shl ${A(u, 2)} ${IM(u, 3)})) ${IM(u, 4)})`, stx[o][1], a => `(${stx[o][0]} ${a} ${A(u, 0)})`);
    switch (o) {
      case 0: emit(exitTo(u.pc, `(call $uop_jit_eip ${IM(u, 0)}) (global.set $uop_io_kind (i32.const 0)) (global.set $uop_io_budget (local.get $budget))`)); return;
      case 1: return emit(WR(u.args[0], IM(u, 1)));
      case 2: return emit(WR(u.args[0], A(u, 1)));
      case 15: return memop(u, `(i32.add (i32.add ${A(u, 1)} ${A(u, 2)}) ${IM(u, 3)})`, 1, a => WR(u.args[0], `(i32.load8_u ${a})`));
      case 16: return memop(u, `(i32.add (i32.add ${A(u, 1)} (i32.shl ${A(u, 2)} (i32.const 1))) ${IM(u, 3)})`, 2, a => WR(u.args[0], `(i32.load16_u ${a})`));
      case 20: return emit(WR(u.args[0], `(i32.or (i32.and ${A(u, 1)} (i32.const 0xFFFFFF00)) (i32.and ${A(u, 2)} (i32.const 0xFF)))`));
      case 21: emit(`(local.set $budget (i32.sub (local.get $budget) (i32.const 1)))`); return emit(`(if ${A(u, 0)} (then ${go(b.i, u.args[1])}))`);
      case 22: emit(`(local.set $budget (i32.sub (local.get $budget) (i32.const 1)))`); return emit(`(if (i32.eqz ${A(u, 0)}) (then ${go(b.i, u.args[1])}))`);
      case 25: emit(`(local.set $budget (i32.sub (local.get $budget) (i32.const 1)))`); return emit(go(b.i, u.args[0]));
      case 27: emit(`(local.set $budget (i32.sub (local.get $budget) ${IM(u, 0)}))`); return emit(`(if (i32.le_s (local.get $budget) (i32.const 0)) (then ${go(b.i, u.args[1])}))`);
      case 28: ['flag_op', 'flag_a', 'flag_b', 'flag_res', 'flag_sign_shift'].forEach(g => flagsWritten.add(g));
        return emit(`${FS('flag_op', IM(u, 0))} ${FS('flag_a', A(u, 1))} ${FS('flag_b', A(u, 2))} ${FS('flag_res', A(u, 3))} ${FS('flag_sign_shift', IM(u, 4))}`);
      case 32: return emit(WR(u.args[0], `(i32.add (i32.add ${A(u, 1)} (i32.shl ${A(u, 2)} ${IM(u, 3)})) ${IM(u, 4)})`));
      case 47: return emit(WR(u.args[0], `(i32.extend8_s ${A(u, 1)})`));
      case 48: return emit(WR(u.args[0], `(i32.extend16_s ${A(u, 1)})`));
      case 49: return emit(WR(u.args[0], `(i32.or (i32.and ${A(u, 1)} (i32.const 0xFFFF0000)) (i32.and ${A(u, 2)} (i32.const 0xFFFF)))`));
      case 50: return emit(WR(u.args[0], `(i32.or (i32.and ${A(u, 1)} (i32.const 0xFFFF00FF)) (i32.shl (i32.and ${A(u, 2)} (i32.const 0xFF)) (i32.const 8)))`));
      case 56: FLAGG.forEach(g => flagsWritten.add(g));
        return emit(`${FS('flag_op', IM(u, 0))} ${FS('flag_a', A(u, 1))} ${FS('flag_b', A(u, 2))} ${FS('flag_res', A(u, 3))} ${FS('flag_sign_shift', IM(u, 4))} ${FS('saved_cf', A(u, 5))}`);
      case 58: return emit(`(if (i32.le_s (local.get $budget) (i32.const 0)) (then ${go(b.i, u.args[0])}))`);
      case 59: return emit(`(local.set $v (i32.mul ${A(u, 1)} ${A(u, 2)})) ${WR(u.args[0], `(i64.ne (i64.mul (i64.extend_i32_s ${A(u, 1)}) (i64.extend_i32_s ${A(u, 2)})) (i64.extend_i32_s (local.get $v)))`)}`);
      case 60: return emit(WR(u.args[0], `(i32.and (i32.shr_u ${A(u, 1)} (i32.const 8)) (i32.const 0xFF))`));
      case 62: return emit(go(b.i, u.args[0]));
      case 63: emit(exitTo(u.pc, `(call $uop_jit_eip ${IM(u, 0)}) (global.set $uop_bexit (i32.const 1)) (global.set $uop_io_kind (i32.const 0)) (global.set $uop_io_budget (i32.const 0))`)); return;
      case 64: return emit(`(if ${A(u, 0)} (then ${go(b.i, u.args[1])}))`);
      case 65: flagsWritten.add('flag_sign_shift'); return emit(FS('flag_sign_shift', IM(u, 0)));
      case 68: return emit(`(local.set $x (i64.extend_i32_u ${A(u, 2)})) (local.set $y (i64.extend_i32_u ${A(u, 3)}))` +
        (u.args[4] ? `(local.set $x (i64.extend_i32_s (i32.wrap_i64 (local.get $x)))) (local.set $y (i64.extend_i32_s (i32.wrap_i64 (local.get $y))))` : '') +
        `(local.set $q (i64.mul (local.get $x) (local.get $y))) ${WR(u.args[0], '(i32.wrap_i64 (local.get $q))')} ${WR(u.args[1], '(i32.wrap_i64 (i64.shr_u (local.get $q) (i64.const 32)))')}`);
      case 69: ['flag_op', 'flag_b', 'flag_res'].forEach(g => flagsWritten.add(g));
        return emit(`(local.set $v ${A(u, 1)}) ${FS('flag_op', '(i32.const 6)')} ${FS('flag_b', `(i32.ne ${A(u, 2)} ${u.args[0] ? '(i32.shr_s (local.get $v) (i32.const 31))' : '(i32.const 0)'})`)} ${FS('flag_res', '(local.get $v)')}`);
      case 70: {
        const s = u.args[5];
        emit(`(local.set $x (i64.or (i64.extend_i32_u ${A(u, 2)}) (i64.shl (i64.extend_i32_u ${A(u, 3)}) (i64.const 32))))`);
        emit(`(local.set $v ${A(u, 4)})`);
        emit(`(block $ok (block $de (br_if $de (i32.eqz (local.get $v)))`);
        if (s) emit(`(local.set $y (i64.extend_i32_s (local.get $v))) (br_if $de (i32.and (i32.eq (local.get $v) (i32.const -1)) (i64.eq (local.get $x) (i64.const 0x8000000000000000)))) (local.set $q (i64.div_s (local.get $x) (local.get $y))) (br_if $de (i64.gt_u (i64.add (local.get $q) (i64.const 0x80000000)) (i64.const 0xFFFFFFFF))) (local.set $y (i64.rem_s (local.get $x) (local.get $y)))`);
        else emit(`(local.set $y (i64.extend_i32_u (local.get $v))) (br_if $de (i64.ge_u (i64.shr_u (local.get $x) (i64.const 32)) (local.get $y))) (local.set $q (i64.div_u (local.get $x) (local.get $y))) (local.set $y (i64.rem_u (local.get $x) (local.get $y)))`);
        emit(`${WR(u.args[0], '(i32.wrap_i64 (local.get $q))')} ${WR(u.args[1], '(i32.wrap_i64 (local.get $y))')} (br $ok))`);
        emit(`(global.set $uop_div_exits (i32.add (global.get $uop_div_exits) (i32.const 1))) ${go(b.i, u.args[6])})`);
        return;
      }
      case 71: return emit(`(if (i32.ne ${A(u, 0)} ${IM(u, 1)}) (then ${svc(u.pc)})) ` + (u.args[2]
        ? '(global.set $uop_icg_pass1 (i32.add (global.get $uop_icg_pass1) (i32.const 1)))'
        : '(global.set $uop_icg_pass0 (i32.add (global.get $uop_icg_pass0) (i32.const 1)))'));
      case 78: return emit(`(local.set $v (select (i32.const -4) (i32.const 4) (global.get $df))) ${WR(u.args[0], `(i32.add ${A(u, 0)} (local.get $v))`)} ${WR(u.args[1], `(i32.add ${A(u, 1)} (local.get $v))`)}`);
      case 79: case 80: case 87:
        return emit(`(if (i32.or (i32.eqz (i32.and (global.get $uop_opt) (i32.const 4))) (i32.ne (i32.or (global.get $dao_status) (global.get $pending_armed)) (i32.const 0))) (then ${svc(u.pc)})) (global.set $uop_opt_seams (i32.add (global.get $uop_opt_seams) (i32.const 1)))`);
      case 81: {
        const n = u.args[1];
        const ts = []; for (let k = 0; k < n; k++) ts.push(dv.getUint32(u.pc + 16 + 8 * k + 4, true));
        let s = `(block $jd ${ts.map((_, k) => `(block $j${n - 1 - k}`).join(' ')} (br_table ${ts.map((_, k) => '$j' + k).join(' ')} $jd ${A(u, 0)})`;
        ts.forEach((t, k) => { s += `) ${go(b.i, t)}`; });
        s += `) ${go(b.i, u.args[2])}`;
        return emit(s);
      }
      case 84: return emit(`(global.set $uop_xwork ${IM(u, 0)})`);
      case 86: return emit(`(global.set $fpu_top (i32.const 0)) (global.set $fpu_tag (i32.const 0))`);
      case 112: {
        const esp = LV >= 1 ? '$r4' : null;
        emit(`(local.set $v ${A(u, 0)})`);
        emit(`(if (i32.or (i32.or (i32.eqz (local.get $v)) (i32.ne (global.get $thread_return_slot) (i32.const 0))) (i32.or (i32.ne (global.get $null_transfer_on) (i32.const 0)) (i32.or (i32.ne (global.get $cs_enabled) (i32.const 0)) (i32.ne (global.get $callback_feed_enabled) (i32.const 0))))) (then ${go(b.i, u.args[2])}))`);
        emit(`(if (i32.or (global.get $dao_status) (global.get $pending_armed)) (then ${svc(u.pc)}))`);
        if (esp) emit(`(local.set $r4 (i32.add (local.get $r4) ${I(4 + u.args[1])}))`);
        else emit(`(i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) ${I(4 + u.args[1])}))`);
        return emit(go(b.i, u.args[3]));
      }
      case 113: emit(exitTo(u.pc, `(call $uop_jit_eip ${A(u, 0)}) (if (i32.gt_s (local.get $budget) (i32.const 0)) (then (global.set $uop_io_kind (i32.const 3)) (global.set $uop_io_budget (i32.sub (local.get $budget) (i32.const 1)))) (else (global.set $uop_io_kind (i32.const 0)) (global.set $uop_bexit (i32.const 1)) (global.set $uop_io_budget (i32.const 0))))`)); return;
      case 115: return emit(`(local.set $v ${A(u, 1)}) ${WR(u.args[0], '(i32.or (i32.and (i32.rotl (local.get $v) (i32.const 8)) (i32.const 0x00FF00FF)) (i32.and (i32.rotr (local.get $v) (i32.const 8)) (i32.const 0xFF00FF00)))')}`);
      case 144: ['flag_op', 'flag_a', 'flag_b', 'flag_res', 'flag_sign_shift'].forEach(g => flagsWritten.add(g));
        return emit(`(local.set $v ${A(u, 0)}) (local.set $v2 ${A(u, 1)}) ${FS('flag_op', '(i32.const 2)')} ${FS('flag_a', '(local.get $v)')} ${FS('flag_b', '(local.get $v2)')} ${FS('flag_res', `(i32.and (i32.sub (local.get $v) (local.get $v2)) ${IM(u, 3)})`)} ${FS('flag_sign_shift', IM(u, 2))}`);
      case 145: ['flag_op', 'flag_a', 'flag_b', 'flag_res', 'flag_sign_shift'].forEach(g => flagsWritten.add(g));
        return emit(`(local.set $v ${A(u, 0)}) (local.set $v2 ${A(u, 1)}) ${FS('flag_op', '(i32.const 1)')} ${FS('flag_a', `(i32.and (i32.sub (local.get $v) (local.get $v2)) ${IM(u, 3)})`)} ${FS('flag_b', '(local.get $v2)')} ${FS('flag_res', '(local.get $v)')} ${FS('flag_sign_shift', IM(u, 2))}`);
      case 146: ['flag_op', 'flag_a', 'flag_b', 'flag_res', 'flag_sign_shift'].forEach(g => flagsWritten.add(g));
        return emit(`${FS('flag_op', '(i32.const 3)')} ${FS('flag_a', '(i32.const 0)')} ${FS('flag_b', '(i32.const 0)')} ${FS('flag_res', `(i32.and ${A(u, 0)} ${A(u, 1)})`)} ${FS('flag_sign_shift', IM(u, 2))}`);
    }
    throw new Error('untranslated op ' + o);
  }
  // body
  const body = [];
  for (const b of blocks) {
    out.length = 0;
    for (const u of b.ops) op(b, u);
    body.push(out.join('\n      '));
  }
  // flush groups: one tail per distinct may-written set
  const flushStmt = v => typeof v === 'string' ? `(global.set $${v.slice(2)} (local.get $${v}))` : `(i32.store (i32.const ${v}) (local.get ${ln(v)}))`;
  const groupList = [...groups.keys()];
  const fl = LV >= 3 ? FLAGG.filter(g => keys.has('f_' + g)) : [];
  const W = [...winsUsed].sort((a, b) => a - b);
  const decl = [
    '(local $lbl i32) (local $rpc i32) (local $how i32) (local $ga i32) (local $v i32) (local $v2 i32) (local $x i64) (local $y i64) (local $q i64)',
    ...[...allLocals].filter(local).sort((a, b) => a - b).map(v => `(local ${ln(v)} i32)`),
    ...fl.map(g => `(local $f_${g} i32)`),
    ...(LV >= 4 ? W.flatMap(w => [0, 1, 2].map(k => `(local $w${w}_${k} i32)`)) : [])].join(' ');
  const init = [
    ...[...load].filter(v => typeof v === 'number' && local(v)).sort((a, b) => a - b).map(v => `(local.set ${ln(v)} (i32.load (i32.const ${v})))`),
    ...[...load].filter(v => typeof v === 'string').sort().map(v => `(local.set $${v} (global.get $${v.slice(2)}))`),
    ...(LV >= 4 ? W.flatMap(w => [0, 1, 2].map(k => `(local.set $w${w}_${k} (i32.load offset=${4 * k} (i32.const ${w})))`)) : [])].join('\n    ');
  const entryMap = entries.map(pc => [pc, blockOf.get(pc)]).filter(([, j]) => j !== undefined);
  const lblInit = entryMap.slice(1).reduceRight((acc, [pc, j]) => `(if (result i32) (i32.eq (local.get $pc) ${I(pc)}) (then ${I(j)}) (else ${acc}))`, '(i32.const 0)');
  const nb = blocks.length;
  const tableTargets = blocks.map((b, j) => backTargets.has(j) ? `$L${j}` : `$L0`);
  let wat = `  (func ${fname} (param $pc i32) (param $budget i32) (result i32)\n    ${decl}\n    ${init}\n`;
  wat += `    (local.set $lbl ${lblInit})\n`;
  const RING = argv.includes('--ring');
  if (RING) wat += `    (global.set $uop_jit_hits (i32.add (global.get $uop_jit_hits) (i32.const 1))) (local.set $ga (i32.add (global.get $UOP_ARENA) (i32.shl (i32.and (global.get $uop_jit_hits) (i32.const 1023)) (i32.const 4)))) (i32.store (local.get $ga) (local.get $pc)) (i32.store offset=4 (local.get $ga) (local.get $budget))\n`;
  if (argv.includes('--count')) wat += `    (global.set $uop_jit_hits (i32.add (global.get $uop_jit_hits) (i32.const 1)))\n`;
  wat += `    (block $tail ${groupList.map((_, k) => `(block $F${groupList.length - 1 - k}`).join(' ')}\n    (loop $top\n`;
  if (opt('trap-after')) wat += `      (global.set $uop_jit_hits (i32.add (global.get $uop_jit_hits) (i32.const 1))) (if (i32.gt_u (global.get $uop_jit_hits) (i32.const ${+opt('trap-after')})) (then (unreachable)))\n`;
  wat += `      ${blocks.map((_, j) => `(block $L${nb - 1 - j}`).join(' ')}\n`;
  wat += `      (br_table ${tableTargets.join(' ')} (local.get $lbl)))\n`;
  for (let j = 0; j < nb; j++) wat += `      ${body[j]}\n      ${j + 1 < nb ? `)` : ''}\n`;
  wat += `      (unreachable))\n`;
  groupList.forEach((g, k) => { wat += `    ) ${groups.get(g).map(flushStmt).join(' ')} (br $tail)\n`; });
  wat += `    )\n${RING ? `    (local.set $ga (i32.add (global.get $UOP_ARENA) (i32.shl (i32.and (global.get $uop_jit_hits) (i32.const 1023)) (i32.const 4)))) (i32.store offset=8 (local.get $ga) (local.get $rpc)) (i32.store offset=12 (local.get $ga) (i32.or (local.get $how) (i32.shl (global.get $uop_io_kind) (i32.const 8))))\n` : ''}    (if (i32.eq (local.get $how) (i32.const 2)) (then (global.set $uop_io_kind (i32.const 1)) (global.set $uop_io_budget (local.get $budget)) (return (local.get $rpc))))\n`;
  wat += `    (if (i32.eq (local.get $how) (i32.const 3)) (then (return_call $uop_fast (local.get $rpc) (local.get $budget))))\n    (local.get $rpc))\n`;
  return { wat, entries: entryMap.map(([pc]) => pc), stats, nblocks: nb, nlocals: allLocals.size, nload: load.size, nflush: keys.size, ngroups: groupList.length, nwins: W.length };
}

// ---- select programs
const progs = D.progs.slice().sort((a, b) => b.uops - a.uops);
const total = D.pccTotal || progs.reduce((s, p) => s + p.uops, 0);
let pick = [];
if (opt('cover')) { let c = 0; for (const p of progs) { if (c / total >= +opt('cover')) break; pick.push(p); c += p.uops; } }
else pick = progs.slice(0, +(opt('top') || 50));
const fns = [], report = [];
let covered = 0;
for (const p of pick) {
  const P = loadProgram(p);
  let g = null, err = null;
  try { g = gen(P, `$uop_jit_${fns.length}`); } catch (e) { err = e.message; }
  if (!g) { report.push({ addr: p.addr, head: p.head, uops: p.uops, refused: err || 'shape' }); continue; }
  // guard words: head eip, and 4 code words spread over the program
  const n = P.words.length >> 2;
  const sample = [0, n >> 2, n >> 1, (3 * n) >> 2].map(k => [P.code + 4 * k, P.dv.getUint32(P.code + 4 * k, true)]);
  fns.push({ name: `$uop_jit_${fns.length}`, p, g, sample });
  covered += p.uops;
  report.push({ addr: p.addr, head: p.head, uops: p.uops, entries: g.entries.length, ...g.stats, nblocks: g.nblocks, nlocals: g.nlocals, nload: g.nload, nflush: g.nflush, nwins: g.nwins });
}
// dispatch: binary search over entry pcs
const ents = [];
fns.forEach((f, k) => f.g.entries.forEach(pc => ents.push({ pc, k })));
ents.sort((a, b) => a.pc - b.pc);
const guard = f => [`(i32.eq (i32.load (i32.const ${f.p.addr + 4})) (i32.const ${f.p.head | 0}))`,
  ...f.sample.map(([a, v]) => `(i32.eq (i32.load (i32.const ${a})) (i32.const ${v | 0}))`)].reduce((acc, c) => `(i32.and ${acc} ${c})`);
function tree(lo, hi) {
  if (hi - lo <= 2) {
    return ents.slice(lo, hi).map(e => `(if (i32.eq (local.get $pc) (i32.const ${e.pc})) (then (if ${guard(fns[e.k])} (then (return_call ${fns[e.k].name} (local.get $pc) (local.get $budget))))))`).join(' ');
  }
  const mid = (lo + hi) >> 1;
  return `(if (i32.lt_u (local.get $pc) (i32.const ${ents[mid].pc})) (then ${tree(lo, mid)}) (else ${tree(mid, hi)}))`;
}
let wat = `  ;; ===================================================================\n  ;; 07k: GENERATED by tools/uop-aot-jit.js (§41) from ${path.basename(file)}, level ${LEVEL}.\n  ;; ${fns.length} programs, ${(100 * covered / total).toFixed(1)}% of the window's µops. Benchmark builds only: never commit.\n  ;; ===================================================================\n`;
wat += `  (func $uop_jit_dispatch (param $pc i32) (param $budget i32) (result i32)\n    ${ents.length ? tree(0, ents.length) : ''}\n    (return_call $uop_fast (local.get $pc) (local.get $budget)))\n`;
for (const f of fns) wat += `  ;; program 0x${f.p.addr.toString(16)} head 0x${f.p.head.toString(16)}: ${f.p.uops} window µops\n` + f.g.wat;
const parts = [];
{
  const LIM = 3500000, cuts = wat.split(/(?=^  ;; program 0x)/m);
  let cur = '';
  for (const c of cuts) { if (cur && cur.length + c.length > LIM) { parts.push(cur); cur = ''; } cur += c; }
  parts.push(cur);
}
const partName = k => k ? OUT.replace(/\.wat$/, `-${k}.wat`) : OUT;
parts.forEach((t, k) => fs.writeFileSync(partName(k), t));
{
  const mainW = path.join(path.dirname(OUT), 'main.watx'), base = path.basename(OUT);
  if (fs.existsSync(mainW) && path.basename(path.dirname(OUT)) === 'src') {
    const lines = parts.map((_, k) => path.basename(partName(k))).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).map(n => `(include "${n}")`).join('\n');
    const m = fs.readFileSync(mainW, 'utf8');
    const re = new RegExp(`\\(include "${base.replace(/\.wat$/, '')}(-\\d+)?\\.wat"\\)(\\n\\(include "${base.replace(/\.wat$/, '')}-\\d+\\.wat"\\))*`);
    if (!re.test(m)) throw new Error('main.watx has no include of ' + base);
    fs.writeFileSync(mainW, m.replace(re, lines));
  }
  if (parts.length > 1) console.log(`uop-aot-jit: ${parts.length} parts (WATX's 4 MB file cap); main.watx lists them -- benchmark trees only`);
}
const rep = { dump: file, level: LEVEL, programs: fns.length, refused: report.filter(r => r.refused).length, coveredUops: covered, totalUops: total,
  coverage: +(covered / total).toFixed(4), bytes: wat.length, report };
if (opt('report')) fs.writeFileSync(opt('report'), JSON.stringify(rep, null, 1));
console.log(`uop-aot-jit: ${fns.length} programs (${rep.refused} refused), ${(100 * rep.coverage).toFixed(1)}% of window µops, level ${LEVEL}, ${wat.length} bytes -> ${OUT}`);
