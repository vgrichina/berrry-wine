#!/usr/bin/env node
'use strict';
// tl;dr: would a whole-span op pay? -- hot counted loops, their kernel class,
// and how many iterations each ENTRY runs.
//
//   tier-off hist window (block entries per VA)            --hist=F
//     -> hot blocks that reach a backward branch to themselves
//     -> span shape: induction / counter / invariant / stream / table / ALU
//     -> kernel class (COPYw FILLw LUTa>b SHR_AND16 BLEND16 CHAIN) or a
//        near-miss reason ("would match if ...")
//   value-probe JSON at each head, counter expression       --probe=F
//     -> trips per entry by differencing (counter at the head runs N..1, so
//        #entries with exactly k trips = c(k) - c(k+1))
//   tier-on hist windows (uop visits per mask)              --uop-hist=L=F
//     -> visits per guest instruction -> coverage and a labelled estimate
//
// The span proposal (docs/uop-tier-design.md, this census's run notes): a
// single-block counted loop whose values are only induction pointers, one
// counter, invariants, stream loads/stores, table loads and simple ALU becomes
// ONE op that runs all N iterations natively after a one-time setup. Setup is
// a fixed cost per ENTRY, so the trip histogram -- not the mean -- decides it.
//
// Why a tier-off window: with the uop tier on, the handler histogram's block
// list only sees threaded blocks, and the hot loops live inside uop programs.
// Arming any --value-probe holds the tier off (it rides --count's slots), so a
// probe run's --hist-json lists every block entry. Branch-clock keeps the
// guest work identical across tiers, so the trip counts are guest facts.
//
// usage:
//   node tools/span-census.js --hist=H.json --exe=PATH [--pe=NAME=PATH ...]
//     [--probe=VP.json ...] [--uop-hist=LABEL=F ...] [--min-share=0.05]
//     [--emit-probes[=N]] [--setup=8] [--iter=1] [--json]
//
// --emit-probes prints the --value-probe spec (<=16 heads) for the measurable
// candidates; feed it back as --value-probe='...' on the same route.
// --setup/--iter are the cost model in uop-visit equivalents: a span costs
// SETUP once per entry plus ITER per iteration, against U = insns/iter x
// (window uop visits / guest instruction) today. Both are ESTIMATES.

const fs = require('fs');
const path = require('path');
const { readPE } = require(path.join(__dirname, '..', 'lib', 'pe.js'));
const { disasmAt } = require(path.join(__dirname, 'disasm.js'));

// ---------------------------------------------------------------- operands --
const SIZE_KW = { byte: 1, word: 2, dword: 4, qword: 8, ptr: 0, short: 0, near: 0, far: 0 };
const R8 = { al: 'a', ah: 'a', bl: 'b', bh: 'b', cl: 'c', ch: 'c', dl: 'd', dh: 'd' };
const R16 = { ax: 'a', bx: 'b', cx: 'c', dx: 'd', si: 'si', di: 'di', bp: 'bp', sp: 'sp' };
const R32 = { eax: 'a', ebx: 'b', ecx: 'c', edx: 'd', esi: 'si', edi: 'di', ebp: 'bp', esp: 'sp' };
const FULL = { a: 'eax', b: 'ebx', c: 'ecx', d: 'edx', si: 'esi', di: 'edi', bp: 'ebp', sp: 'esp' };

function regOf(t) {
  if (t in R32) return { r: R32[t], size: 4 };
  if (t in R16) return { r: R16[t], size: 2 };
  if (t in R8) return { r: R8[t], size: 1, high: t[1] === 'h' };
  return null;
}

function parseNum(w) {
  const m = /^(-?)(0x[0-9a-f]+|[0-9]+)$/.exec(w);
  if (!m) return null;
  const v = parseInt(m[2], m[2].startsWith('0x') ? 16 : 10);
  return m[1] ? -v : v;
}

function parseOperand(s) {
  let t = s.trim().toLowerCase();
  let size = 0;
  for (;;) {
    const m = /^([a-z]+)\s+/.exec(t);
    if (!m || !(m[1] in SIZE_KW)) break;
    size = SIZE_KW[m[1]] || size;
    t = t.slice(m[0].length);
  }
  t = t.replace(/^[a-z]s:/, '');
  const mem = /^\[([^\]]*)\]$/.exec(t);
  if (mem) {
    const o = { kind: 'mem', size, base: null, index: null, scale: 1, disp: 0, raw: mem[1] };
    for (const term of mem[1].replace(/-/g, '+-').split('+')) {
      const w = term.trim();
      if (!w) continue;
      const sc = /^([a-z]+)\*([0-9]+)$/.exec(w);
      if (sc && regOf(sc[1])) { o.index = regOf(sc[1]).r; o.scale = parseInt(sc[2], 10); continue; }
      const rg = regOf(w);
      if (rg) { if (!o.base) o.base = rg.r; else if (!o.index) o.index = rg.r; else o.bad = true; continue; }
      const n = parseNum(w);
      if (n !== null) { o.disp += n; continue; }
      o.bad = true;
    }
    return o;
  }
  const rg = regOf(t);
  if (rg) return { kind: 'reg', ...rg, name: t };
  const n = parseNum(t);
  if (n !== null) return { kind: 'imm', v: n };
  return { kind: 'other', raw: t };
}

function splitOps(ops) {
  const parts = [];
  let depth = 0, cur = '';
  for (const ch of ops) {
    if (ch === '[') depth++;
    if (ch === ']') depth--;
    if (ch === ',' && depth === 0) { parts.push(cur); cur = ''; continue; }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur);
  return parts.map(parseOperand);
}

// --------------------------------------------------------------- one insn --
// Normalised effect of one instruction:
//   reads:  [reg]            registers whose value it uses (address regs too)
//   writes: [{r, size}]      registers it defines (size < 4 = partial write)
//   mem:    [{op, m, size}]  op 'ld' | 'st' | 'rmw'
//   flags:  writes flags?
//   cls:    'ivstep' | 'zero' | 'move' | 'alu' | 'load' | 'store' | 'branch'
//           | 'call' | 'cmp' | 'nop' | 'string' | 'other'
const FLAG_ALU = new Set(['add', 'sub', 'and', 'or', 'xor', 'adc', 'sbb', 'shl', 'sal', 'shr', 'sar',
  'rol', 'ror', 'inc', 'dec', 'neg', 'not', 'imul', 'mul']);
const SPAN_ALU = new Set(['add', 'sub', 'and', 'or', 'xor', 'shl', 'sal', 'shr', 'sar', 'not', 'neg', 'inc', 'dec']);

function decodeInsn(text) {
  const t = text.trim().toLowerCase().replace(/\s+/g, ' ');
  let mnem = t.split(' ')[0];
  let rest = t.slice(mnem.length).trim();
  let rep = false;
  if (mnem === 'rep' || mnem === 'repe' || mnem === 'repne' || mnem === 'repz' || mnem === 'repnz') {
    rep = true; mnem = rest.split(' ')[0]; rest = rest.slice(mnem.length).trim();
  }
  const o = rest ? splitOps(rest) : [];
  const E = { text: t, mnem, o, reads: [], writes: [], mem: [], flags: false, cls: 'other', rep };
  const useMem = m => { if (m.base) E.reads.push(m.base); if (m.index) E.reads.push(m.index); };
  const rd = x => { if (x.kind === 'reg') E.reads.push(x.r); else if (x.kind === 'mem') useMem(x); };
  if (mnem === 'nop') { E.cls = 'nop'; return E; }
  if (/^(j[a-z]+|loop[a-z]*|jecxz)$/.test(mnem)) {
    E.cls = 'branch';
    E.cond = mnem !== 'jmp';
    if (o[0] && o[0].kind === 'imm') E.target = o[0].v >>> 0; else E.indirect = true;
    // `loop` is dec ecx + jnz: ecx steps by -1, so it is the counter, not a carry
    if (mnem.startsWith('loop')) { E.reads.push('c'); E.writes.push({ r: 'c', size: 4, step: -1 }); E.loop = true; }
    if (o[0]) rd(o[0]);
    return E;
  }
  if (mnem === 'call' || mnem === 'ret' || mnem === 'int' || mnem === 'iret') { E.cls = 'call'; return E; }
  if (mnem === 'push' || mnem === 'pop' || mnem === 'pushad' || mnem === 'popad') { E.cls = 'stack'; return E; }
  // string ops: lods/stos/movs/scas/cmps without rep are stream ops
  const sm = /^(lods|stos|movs|scas|cmps)([bwd])$/.exec(mnem);
  if (sm) {
    const size = { b: 1, w: 2, d: 4 }[sm[2]];
    E.cls = rep ? 'rep' : 'string';
    if (sm[1] === 'lods') { E.mem.push({ op: 'ld', m: { base: 'si', index: null, scale: 1, disp: 0 }, size }); E.writes.push({ r: 'a', size }); E.reads.push('si'); E.writes.push({ r: 'si', size: 4, step: size }); }
    if (sm[1] === 'stos') { E.mem.push({ op: 'st', m: { base: 'di', index: null, scale: 1, disp: 0 }, size, srcReg: 'a' }); E.reads.push('a', 'di'); E.writes.push({ r: 'di', size: 4, step: size }); }
    if (sm[1] === 'movs') { E.mem.push({ op: 'ld', m: { base: 'si', index: null, scale: 1, disp: 0 }, size }, { op: 'st', m: { base: 'di', index: null, scale: 1, disp: 0 }, size, copy: true }); E.reads.push('si', 'di'); E.writes.push({ r: 'si', size: 4, step: size }, { r: 'di', size: 4, step: size }); }
    if (sm[1] === 'scas' || sm[1] === 'cmps') { E.cls = 'scan'; E.flags = true; }
    if (rep) { E.reads.push('c'); E.writes.push({ r: 'c', size: 4 }); }
    return E;
  }
  if (mnem === 'cmp' || mnem === 'test') {
    E.cls = 'cmp'; E.flags = true;
    for (const x of o) { rd(x); if (x.kind === 'mem') E.mem.push({ op: 'ld', m: x, size: x.size || 4 }); }
    return E;
  }
  // xor r,r / sub r,r zeroing
  if ((mnem === 'xor' || mnem === 'sub') && o.length === 2 && o[0].kind === 'reg' && o[1].kind === 'reg'
      && o[0].name === o[1].name) {
    E.cls = 'zero'; E.flags = true; E.writes.push({ r: o[0].r, size: o[0].size, high: o[0].high, zero: true });
    return E;
  }
  if (mnem === 'mov' || mnem === 'movzx' || mnem === 'movsx') {
    if (o.length !== 2) return E;
    const [d, s] = o;
    const ext = mnem !== 'mov';
    if (d.kind === 'reg' && s.kind === 'mem') {
      useMem(s); E.cls = 'load';
      E.mem.push({ op: 'ld', m: s, size: s.size || d.size });
      E.writes.push({ r: d.r, size: ext ? 4 : d.size, high: d.high, ext });
      return E;
    }
    if (d.kind === 'mem' && (s.kind === 'reg' || s.kind === 'imm')) {
      useMem(d); rd(s); E.cls = 'store';
      E.mem.push({ op: 'st', m: d, size: d.size || (s.size || 4), srcReg: s.kind === 'reg' ? s.r : null, imm: s.kind === 'imm' });
      return E;
    }
    if (d.kind === 'reg' && (s.kind === 'reg' || s.kind === 'imm')) {
      rd(s); E.cls = 'move';
      E.writes.push({ r: d.r, size: ext ? 4 : d.size, high: d.high, ext, from: s.kind === 'reg' ? s.r : null, imm: s.kind === 'imm' ? s.v : undefined });
      return E;
    }
    return E;
  }
  if (mnem === 'lea' && o.length === 2 && o[0].kind === 'reg' && o[1].kind === 'mem') {
    const m = o[1];
    useMem(m);
    if (m.base === o[0].r && !m.index) { E.cls = 'ivstep'; E.writes.push({ r: o[0].r, size: 4, step: m.disp }); return E; }
    E.cls = 'alu'; E.alu = 'lea'; E.writes.push({ r: o[0].r, size: o[0].size });
    return E;
  }
  if ((mnem === 'inc' || mnem === 'dec') && o.length === 1) {
    E.flags = true;
    if (o[0].kind === 'reg') {
      E.cls = 'ivstep'; E.reads.push(o[0].r);
      E.writes.push({ r: o[0].r, size: o[0].size, step: mnem === 'inc' ? 1 : -1 });
      return E;
    }
    if (o[0].kind === 'mem') { useMem(o[0]); E.cls = 'memstep'; E.mem.push({ op: 'rmw', m: o[0], size: o[0].size || 4 }); E.memStep = mnem === 'inc' ? 1 : -1; return E; }
  }
  if ((mnem === 'add' || mnem === 'sub') && o.length === 2 && o[0].kind === 'reg' && o[1].kind === 'imm' && o[0].size === 4) {
    E.flags = true; E.cls = 'ivstep'; E.reads.push(o[0].r);
    E.writes.push({ r: o[0].r, size: 4, step: mnem === 'add' ? o[1].v : -o[1].v });
    return E;
  }
  if (FLAG_ALU.has(mnem) || mnem === 'imul' || mnem === 'idiv' || mnem === 'div' || mnem === 'cdq'
      || mnem === 'bswap' || mnem === 'xchg' || /^set|^cmov/.test(mnem)) {
    E.flags = FLAG_ALU.has(mnem);
    E.cls = 'alu'; E.alu = mnem;
    if (o.length && o[0].kind === 'reg') {
      // a destination register is read too (two-operand x86), except plain set/cmov forms
      E.reads.push(o[0].r);
      E.writes.push({ r: o[0].r, size: o[0].size, high: o[0].high });
    }
    for (let k = 1; k < o.length; k++) rd(o[k]);
    if (o[0] && o[0].kind === 'mem') { useMem(o[0]); E.mem.push({ op: 'rmw', m: o[0], size: o[0].size || 4 }); }
    for (let k = 1; k < o.length; k++) if (o[k].kind === 'mem') E.mem.push({ op: 'ld', m: o[k], size: o[k].size || (o[0].size || 4), aluSrc: true });
    if (/^(shl|sal|shr|sar|rol|ror)$/.test(mnem) && o[1] && o[1].kind === 'reg') E.varShift = true;
    return E;
  }
  return E;
}

// -------------------------------------------------------------- span shape --
// body: array of insn text from the head to the back edge (inclusive).
// Returns { strict, near: [reasons], kernel, counter, probeExpr, stats }.
const LOG2 = { 1: 0, 2: 1, 4: 2, 8: 3, 16: 4 };

function analyzeSpan(bodyText, opts = {}) {
  const ins = bodyText.map(decodeInsn).filter(e => e.cls !== 'nop');
  const near = new Set();
  const backedge = ins[ins.length - 1];
  const inner = ins.slice(0, -1);
  if (!backedge || backedge.cls !== 'branch') return { strict: false, near: ['no-backedge'], kernel: null };
  if (!backedge.cond) near.add('top-test(jmp back)');
  if (inner.some(e => e.cls === 'branch')) near.add(opts.diamond ? 'internal-branch(diamond)' : 'extra-exit');
  if (inner.some(e => e.cls === 'call')) near.add('call');
  if (inner.some(e => e.cls === 'stack')) near.add('push/pop');
  if (inner.some(e => e.cls === 'rep')) near.add('rep-string');
  if (inner.some(e => e.cls === 'scan')) near.add('scas/cmps');
  if (inner.some(e => e.cls === 'other')) near.add('op:' + inner.find(e => e.cls === 'other').mnem);

  // registers written, and how
  const wr = new Map();          // r -> [{e, w}]
  for (const e of ins) for (const w of e.writes) {
    if (!wr.has(w.r)) wr.set(w.r, []);
    wr.get(w.r).push({ e, w });
  }
  // A register whose only write is a full load from an address built from
  // never-written registers is an invariant VALUE re-read every iteration (a
  // table base spilled to the stack): hoistable, so it addresses like one.
  const hoisted = new Set();
  for (const [r, ws] of wr) {
    if (ws.length === 1 && ws[0].e.cls === 'load' && ws[0].w.size === 4) {
      const m = ws[0].e.mem[0].m;
      if (!m.bad && (!m.base || !wr.has(m.base)) && (!m.index || !wr.has(m.index))) hoisted.add(r);
    }
  }
  const invariant = r => r && (!wr.has(r) || hoisted.has(r));
  // induction: every write is a constant step on the full register
  const iv = new Map();
  for (const [r, ws] of wr) {
    if (ws.every(x => x.w.step !== undefined && x.w.size === 4)) iv.set(r, ws.reduce((s, x) => s + x.w.step, 0));
  }
  // loop-carried non-induction values: a register read before any full write
  // in body order. A partial write over an undefined upper part is reported
  // apart -- the carried bits are the upper ones, which a width analysis can
  // usually prove dead (they never reach a store narrower than them).
  const carried = new Set();
  const partial = new Set();
  const defined = new Set();
  for (const e of ins) {
    for (const r of e.reads) if (wr.has(r) && !iv.has(r) && !hoisted.has(r) && !defined.has(r)) (partial.has(r) ? partial : carried).add(r);
    for (const w of e.writes) {
      if (iv.has(w.r) || hoisted.has(w.r)) continue;
      if (w.size === 4) defined.add(w.r);
      else if (!defined.has(w.r)) partial.add(w.r);
    }
  }
  for (const r of carried) partial.delete(r);
  // the memory ops
  const temp = r => r && wr.has(r) && !iv.has(r) && !hoisted.has(r);
  const memClass = m => {
    if (!m || m.bad) return 'bad';
    const b = m.base, x = m.index;
    if ((b && iv.has(b) && (!x || invariant(x))) || (x && iv.has(x) && (!b || invariant(b)))) return 'stream';
    if ((!b || invariant(b)) && (!x || invariant(x))) return 'inv';
    if ((b && temp(b) && (!x || invariant(x))) || (x && temp(x) && (!b || invariant(b)))) return 'table';
    return 'mixed';
  };
  let sLd = [], sSt = [], tLd = [], invLd = [], invSt = [], bad = 0;
  for (const e of ins) for (const mo of e.mem) {
    const c = memClass(mo.m);
    const rec = { e, ...mo, c };
    if (mo.op === 'rmw') {
      if (c === 'stream') { sLd.push(rec); sSt.push(rec); } else if (c === 'inv') { invLd.push(rec); invSt.push(rec); } else bad++;
      continue;
    }
    if (c === 'stream') (mo.op === 'ld' ? sLd : sSt).push(rec);
    else if (c === 'table' && mo.op === 'ld') tLd.push(rec);
    else if (c === 'inv') (mo.op === 'ld' ? invLd : invSt).push(rec);
    else bad++;
  }
  if (bad) near.add('other-address');
  if (tLd.length === 0 && ins.some(e => e.mem.some(mo => mo.op === 'st' && memClass(mo.m) === 'table'))) near.add('table-store');
  // invariant-address loads are hoistable values (masks, table bases spilled
  // to the stack) -- not in the strict list, but a range check away.
  const invLdOnly = invLd.filter(x => !invSt.includes(x));
  if (invLdOnly.length) near.add('inv-mem-load(hoist)');
  if (invSt.length) near.add(ins.some(e => e.cls === 'memstep') ? 'memory-counter' : 'inv-store(mirror)');
  if (carried.size) near.add('loop-carried:' + [...carried].map(r => FULL[r]).join('+'));
  if (partial.size) near.add('partial-reg-carry:' + [...partial].map(r => FULL[r]).join('+'));

  // ALU census (excluding counter/IV steps and zeroing)
  const alu = ins.filter(e => e.cls === 'alu');
  const badAlu = alu.filter(e => !(SPAN_ALU.has(e.alu) || e.alu === 'lea'));
  if (badAlu.length) near.add('alu:' + [...new Set(badAlu.map(e => e.alu))].join('+'));
  if (alu.some(e => e.varShift)) near.add('variable-shift');

  // the counter: the flag source of the back edge, or -- for a top-tested or
  // unrolled loop whose back edge is a jmp -- of the first exit branch
  let counter = null, probeExpr = null, exitKind = null;
  let beIdx = ins.length - 1;
  if (!backedge.cond) {
    const ex = ins.findIndex(e => e.cls === 'branch' && e.cond);
    if (ex > 0) beIdx = ex;
  }
  const be = ins[beIdx];
  const exitTest = be !== backedge;     // taken = leave the loop
  let fsrc = null;
  for (let k = beIdx - 1; k >= 0; k--) if (ins[k].flags) { fsrc = ins[k]; break; }
  // `dec r / test r,r` reads as the dec
  if (fsrc && fsrc.mnem === 'test' && fsrc.o.length === 2 && fsrc.o[0].kind === 'reg'
      && fsrc.o[1].kind === 'reg' && fsrc.o[0].name === fsrc.o[1].name && iv.has(fsrc.o[0].r)) {
    fsrc = { cls: 'ivstep', writes: [{ r: fsrc.o[0].r }] };
  }
  const jm = exitTest
    ? ({ jle: 'jg', jng: 'jg', jz: 'jnz', je: 'jnz', jbe: 'ja', jna: 'ja', js: 'jns', jl: 'jge', jae: 'jb', jnb: 'jb', jge: 'jl' }[be.mnem] || be.mnem)
    : be.mnem;
  if (be.loop) { counter = 'c'; probeExpr = 'ecx'; exitKind = 'loop'; }
  else if (be.cond && fsrc) {
    if (fsrc.cls === 'ivstep' && fsrc.writes[0] && iv.has(fsrc.writes[0].r)) {
      const r = fsrc.writes[0].r, st = iv.get(r);
      if (st < 0 && /^(jnz|jne|jg|ja|jns)$/.test(jm) && LOG2[-st] !== undefined) {
        counter = r; exitKind = 'dec-jnz';
        probeExpr = LOG2[-st] ? `${FULL[r]}>>${LOG2[-st]}` : FULL[r];
      } else if (st > 0 && /^(jnz|jne|js|jl)$/.test(jm) && LOG2[st] !== undefined) {
        counter = r; exitKind = 'inc-to-0';
        probeExpr = LOG2[st] ? `0-${FULL[r]}>>${LOG2[st]}` : `0-${FULL[r]}`;
      }
    } else if (fsrc.cls === 'cmp' && fsrc.mnem === 'cmp' && fsrc.o.length === 2) {
      const [a, b] = fsrc.o;
      const isIv = x => x.kind === 'reg' && x.size === 4 && iv.has(x.r);
      const isInv = x => (x.kind === 'reg' && x.size === 4 && invariant(x.r)) || x.kind === 'imm';
      const nm = x => x.kind === 'reg' ? FULL[x.r] : String(x.v >>> 0);
      let p = null, end = null, up = true;
      if (isIv(a) && isInv(b)) { p = a; end = b; }
      else if (isIv(b) && isInv(a)) { p = b; end = a; up = false; }
      if (p) {
        const st = iv.get(p.r);
        const stepAfterCmp = ins.slice(ins.indexOf(fsrc) + 1, beIdx).some(e => e.writes.some(w => w.r === p.r));
        const ok = up ? /^(jb|jl|jne|jnz|jbe|jle)$/.test(jm) : /^(ja|jg|jne|jnz|jae|jge)$/.test(jm);
        if (ok && st > 0 && LOG2[st] !== undefined) {
          counter = p.r; exitKind = 'cmp-end';
          let e = `${nm(end)}-${FULL[p.r]}`;
          if (LOG2[st]) e += `>>${LOG2[st]}`;
          if (/^(jbe|jle)$/.test(jm) || stepAfterCmp) e += '+1';
          probeExpr = e;
        } else if (ok && st < 0 && LOG2[-st] !== undefined) {
          counter = p.r; exitKind = 'cmp-end';
          let e = `${FULL[p.r]}-${nm(end)}`;
          if (LOG2[-st]) e += `>>${LOG2[-st]}`;
          probeExpr = e;
        }
      } else if (a.kind === 'mem' || b.kind === 'mem') {
        exitKind = 'cmp-mem';
      } else exitKind = 'cmp-data';
    } else if (fsrc.cls === 'memstep') {
      exitKind = 'memory-counter';
      const m = fsrc.mem[0].m;
      if (fsrc.memStep === -1 && /^(jnz|jne)$/.test(jm)) {
        const terms = [];
        if (m.base) terms.push(FULL[m.base]);
        if (m.index) terms.push(m.scale === 1 ? FULL[m.index] : `${FULL[m.index]}*${m.scale}`);
        let a = terms.join('+') || '0';
        if (m.disp) a += (m.disp < 0 ? `-${-m.disp}` : `+${m.disp}`);
        probeExpr = `[${a}]`;
      }
    } else exitKind = 'data';
  }
  if (!counter && exitKind !== 'memory-counter') near.add(exitKind === 'cmp-data' || exitKind === 'data' || exitKind === 'cmp-mem' ? 'data-exit' : 'no-counter');
  if (exitKind && exitTest) exitKind += '(exit-test)';

  // kernel class
  const w = rec => rec.size || 4;
  const aluOps = alu.length;
  let kernel;
  const stores = sSt.filter(x => x.op !== 'rmw');
  const rmw = sSt.filter(x => x.op === 'rmw');
  if (stores.length + rmw.length === 0) kernel = sLd.length ? 'SCAN/REDUCE' : 'NO-MEM';
  else if (tLd.length) {
    const src = sLd.length ? w(sLd[0]) : 0;
    kernel = `LUT${src ? src * 8 : '?'}>${w(tLd[0]) * 8}` + (stores.length > 1 ? `x${stores.length}` : '');
  } else if (sLd.length === 0 && rmw.length === 0) {
    const st0 = stores[0];
    const srcInv = stores.every(x => x.imm || (x.srcReg && invariant(x.srcReg)));
    kernel = srcInv ? `FILL${w(st0) * 8}` + (stores.length > 1 ? `x${stores.length}` : '') : 'CHAIN';
  } else if (aluOps === 0 && rmw.length === 0 && sLd.length === stores.length
             && stores.every((x, k) => w(x) === w(sLd[k]))) {
    kernel = `COPY${w(stores[0]) * 8}` + (stores.length > 1 ? `x${stores.length}` : '');
  } else {
    const shifts = alu.filter(e => /^(shr|sar)$/.test(e.alu)).length;
    const ands = alu.filter(e => e.alu === 'and').length;
    const adds = alu.filter(e => e.alu === 'add' || e.alu === 'lea').length;
    const sz = w(stores[0] || rmw[0]);
    const inPlace = sLd.length >= 1 && (stores[0] || rmw[0]) && sLd.length === 1;
    if (sz === 2 && inPlace && shifts === 1 && ands === 1 && adds === 0) kernel = 'SHR_AND16';
    else if (sz === 2 && shifts >= 2 && ands >= 2 && adds >= 1) kernel = sLd.length >= 2 ? 'BLEND16(2src)' : 'BLEND16';
    else kernel = aluOps <= 8 ? 'CHAIN' : 'CHAIN>8';
  }
  if (/^(SCAN|NO-MEM)/.test(kernel)) near.add('no-store');
  const strict = near.size === 0 && !!counter;
  return {
    strict, near: [...near], kernel, counter: counter ? FULL[counter] : null, exitKind, probeExpr,
    stats: { insns: ins.length, alu: aluOps, streamLoads: sLd.length, streamStores: sSt.length,
      tableLoads: tLd.length, invLoads: invLd.length,
      iv: Object.fromEntries([...iv].map(([r, s]) => [FULL[r], s])) },
  };
}

// --------------------------------------------------------- trip histograms --
// Value-probe counts at the head of a counted loop: the counter is N on the
// first iteration of an entry and 1 on the last, so c(v) is the number of
// entries that ran AT LEAST v iterations and the exact-k count is c(k)-c(k+1).
const BUCKETS = [[1, 1], [2, 3], [4, 7], [8, 15], [16, 31], [32, 63], [64, Infinity]];
// entry = true: the probe sits BEFORE the loop (a Duff's-device dispatch block)
// and its value is the trip count of that entry itself, no differencing.
function tripsFromProbe(hist, entry = false) {
  const c = new Map();
  let other = 0;
  for (const [k, n] of Object.entries(hist)) {
    const v = parseInt(k, 16);
    if (!Number.isFinite(v) || v === 0 || v > 0x100000) { other += n; continue; }
    c.set(v, (c.get(v) || 0) + n);
  }
  const vals = [...c.keys()].sort((a, b) => a - b);
  const hitsAll = [...c.values()].reduce((s, n) => s + n, 0);
  // countdown N..1: entries with k trips = c(k) - c(k+1). Count-up to a
  // fixed end E (the head sees start..E): entries starting at s run E-s+1
  // trips and number c(s) - c(s-1). The count-up reading is taken only when
  // the countdown one does not explain the hits and it does.
  const differ = (up) => {
    const trips = new Map();
    let neg = 0;
    const vmax = vals[vals.length - 1];
    for (const v of vals) {
      const d = entry ? c.get(v) : up ? c.get(v) - (c.get(v - 1) || 0) : c.get(v) - (c.get(v + 1) || 0);
      if (d < 0) neg += -d;
      const k = up ? vmax - v + 1 : v;
      if (d > 0) trips.set(k, (trips.get(k) || 0) + d);
    }
    let entries = 0, iters = 0;
    for (const [k, n] of trips) { entries += n; iters += k * n; }
    return { trips, neg, entries, iters };
  };
  let D = differ(false), direction = entry ? 'entry' : 'down';
  if (!entry && vals.length && (D.neg || D.iters !== hitsAll)) {
    const U = differ(true);
    if (!U.neg && U.iters === hitsAll) { D = U; direction = 'up'; }
  }
  const { trips, neg, entries, iters } = D;
  const hits = entry ? iters : hitsAll;
  const buckets = BUCKETS.map(([lo, hi]) => {
    let n = 0, it = 0;
    for (const [k, m] of trips) if (k >= lo && k <= hi) { n += m; it += k * m; }
    return { range: hi === Infinity ? `${lo}+` : lo === hi ? `${lo}` : `${lo}-${hi}`, entries: n, iters: it };
  });
  // consistent when every in-range hit is explained by a monotone countdown
  const consistent = neg === 0 && iters === hits;
  return { trips, entries, iters, hits, other, neg, consistent, direction, mean: entries ? iters / entries : 0, buckets };
}

// gain in uop-visit equivalents for one head: today N*U, span SETUP + N*ITER.
function spanGain(trips, U, setup, iter) {
  let always = 0, gated = 0, spans = 0;
  for (const [n, m] of trips) {
    const g = n * (U - iter) - setup;
    always += g * m;
    if (g > 0) { gated += g * m; spans += m; }
  }
  return { always, gated, spans };
}

// ------------------------------------------------------------------- loops --
function makeDecoder(pe) {
  const cache = new Map();
  return (va, max = 96) => {
    const key = va + ':' + max;
    if (cache.has(key)) return cache.get(key);
    const off = pe.va2off(va);
    if (off < 0) { cache.set(key, null); return null; }
    const lines = disasmAt(pe.buf, off, va, max, null, { linear: true });
    const out = [];
    for (const ln of lines) {
      const m = /^([0-9a-f]{8})\s{2}((?:[0-9a-f]{2} )+)\s*(.*)$/.exec(ln);
      if (!m) break;
      out.push({ va: parseInt(m[1], 16), len: m[2].trim().split(' ').length, insn: m[3].trim() });
    }
    cache.set(key, out);
    return out;
  };
}

const isBranch = s => /^(j[a-z]+|loop[a-z]*|jecxz|call|ret|iret|int)\b/i.test(s.trim());

// instructions in the block starting at va: to and including its first
// branch, or up to the next address that is itself a block entry in the
// window (the threaded decoder cuts a block at a known entry -- an unrolled
// Duff's-device body is a chain of such cuts, and counting it to the next
// branch would bill every jump-in for the whole tail)
function blockInsns(decode, va, starts) {
  const ins = decode(va, 64);
  if (!ins) return null;
  const out = [];
  for (const i of ins) {
    if (out.length && starts && starts.has(i.va)) break;
    out.push(i);
    if (isBranch(i.insn)) break;
  }
  return out;
}

// From a hot block, follow fall-through (past conditional branches) looking
// for a branch back to the block within maxInsns. Returns the loop body.
function findLoop(decode, head, maxInsns = 64) {
  const ins = decode(head, maxInsns);
  if (!ins) return null;
  const body = [];
  for (const i of ins) {
    body.push(i);
    const e = decodeInsn(i.insn);
    if (e.cls === 'call' && /^(ret|iret)/.test(e.mnem)) return null;
    if (e.cls !== 'branch') continue;
    if (e.target === head) return { body, single: body.filter(x => isBranch(x.insn)).length === 1 };
    if (!e.cond) return null;                 // unconditional jump away
  }
  return null;
}

// ------------------------------------------------------------------- main --
function main(argv) {
  const flag = (n, d) => { const h = argv.find(a => a.startsWith(`--${n}=`)); return h ? h.slice(n.length + 3) : d; };
  const flags = n => argv.filter(a => a.startsWith(`--${n}=`)).map(a => a.slice(n.length + 3));
  const has = n => argv.includes(`--${n}`) || argv.some(a => a.startsWith(`--${n}=`));
  const HIST = flag('hist'), EXE = flag('exe');
  if (!HIST || !EXE) {
    console.error('usage: span-census.js --hist=H.json --exe=PATH [--pe=NAME=PATH ...] [--probe=VP.json ...] '
      + '[--uop-hist=LABEL=F ...] [--min-share=0.05] [--emit-probes[=16]] [--setup=8] [--iter=1] [--json]');
    process.exit(2);
  }
  const MIN_SHARE = parseFloat(flag('min-share', '0.05'));
  const SETUP = parseFloat(flag('setup', '8')), ITER = parseFloat(flag('iter', '1'));
  const { readWindows } = require('./hist-blocks');
  const peByMod = new Map([['exe', EXE]]);
  for (const s of flags('pe')) { const q = s.indexOf('='); peByMod.set(s.slice(0, q).toLowerCase(), s.slice(q + 1)); }
  const decoders = new Map();
  const decoderFor = mod => {
    const k = mod.toLowerCase();
    if (decoders.has(k)) return decoders.get(k);
    const p = peByMod.get(k) || peByMod.get(k.replace(/\.dll$/, ''));
    const d = p ? makeDecoder(readPE(p)) : null;
    decoders.set(k, d);
    return d;
  };
  const [win] = readWindows(HIST, 0x400000);
  const blocks = win.blocks;
  const byKey = new Map(blocks.map(b => [`${b.mod}:${b.va}`, b]));
  const listed = blocks.reduce((s, b) => s + b.hits, 0);
  // the probe's block list can be capped (run.js --hist-json-blocks=0 keeps
  // all); the unlisted tail is billed at the listed mean below
  const totalBlocks = Math.max(listed, win.hist.blockHits || 0);
  const startsByMod = new Map();
  for (const b of blocks) {
    if (!startsByMod.has(b.mod)) startsByMod.set(b.mod, new Set());
    startsByMod.get(b.mod).add(b.va);
  }
  // guest instructions in the window, from each block's static length
  let guestInsns = 0, undecoded = 0;
  for (const b of blocks) {
    const d = decoderFor(b.mod);
    const bi = d ? blockInsns(d, b.va, startsByMod.get(b.mod)) : null;
    b.insns = bi ? bi.length : 0;
    if (bi) guestInsns += b.insns * b.hits; else undecoded += b.hits;
  }
  // undecoded (no PE given) and unlisted entries at the decoded mean
  const decodedHits = listed - undecoded;
  const tail = totalBlocks - decodedHits;
  if (decodedHits && tail > 0) guestInsns += Math.round(tail * guestInsns / decodedHits);
  // tier-on windows: visits per guest instruction in the uop part
  const masks = [];
  for (const spec of flags('uop-hist')) {
    const q = spec.indexOf('=');
    const label = spec.slice(0, q), file = spec.slice(q + 1);
    const h = JSON.parse(fs.readFileSync(file, 'utf8'));
    const u = h.uop || {};
    const total = (u.internal && u.internal.total) || 0;
    const ublocks = u.blocks || 0, tblocks = h.blockHits || 0;
    const uopShare = ublocks + tblocks ? ublocks / (ublocks + tblocks) : 0;
    masks.push({ label, file, total, ublocks, tblocks, uopShare, r: guestInsns && uopShare ? total / (guestInsns * uopShare) : 0 });
  }
  // probes by head
  const probes = new Map();
  for (const f of flags('probe')) {
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    for (const p of j.probes || []) probes.set(parseInt(p.addr, 16) >>> 0, { ...p, file: f });
  }
  // --entry=PROBEADDR=HEAD: that probe's values are per-entry trip counts of
  // the loop at HEAD (a dispatch block ahead of a Duff's device)
  const entryOf = new Map();
  for (const s of flags('entry')) {
    const [pa, hd] = s.split('=').map(x => parseInt(x, 16) >>> 0);
    entryOf.set(hd, pa);
  }
  // candidate loops
  const minHits = totalBlocks * MIN_SHARE / 100;
  const seen = new Set();
  const loops = [];
  for (const b of [...blocks].sort((x, y) => y.hits - x.hits)) {
    if (b.hits < minHits) break;
    const d = decoderFor(b.mod);
    if (!d) continue;
    const L = findLoop(d, b.va);
    if (!L) continue;
    const key = `${b.mod}:${b.va}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const lo = b.va, last = L.body[L.body.length - 1], hi = last.va + last.len;
    // block entries inside the body other than the head: an extra entry (a
    // Duff's device jump-in, a fall-in) or a block cut by an internal branch
    let interior = 0, bodyBlockHits = 0, bodyInsns = 0;
    const interiorVas = [];
    for (const x of blocks) {
      if (x.mod !== b.mod || x.va < lo || x.va >= hi) continue;
      bodyBlockHits += x.hits; bodyInsns += x.hits * x.insns;
      if (x.va !== lo) { interior += x.hits; interiorVas.push(x.va); }
    }
    // a block that starts right after an internal conditional branch is the
    // branch's fall-through, not an extra entry
    const afterBranch = new Set();
    for (let k = 0; k < L.body.length - 1; k++) if (isBranch(L.body[k].insn)) afterBranch.add(L.body[k].va + L.body[k].len);
    const jumpIn = interiorVas.filter(v => !afterBranch.has(v) && (v & 0xfff) !== 0);
    const A = analyzeSpan(L.body.map(x => x.insn), { diamond: L.body.some(x => { const e = decodeInsn(x.insn); return e.cls === 'branch' && e.cond && e.target > lo && e.target < hi; }) });
    const near = [...A.near];
    if (jumpIn.length) {
      near.push('jump-in(' + jumpIn.map(v => '0x' + v.toString(16)).join(',') + ')');
      // a head value no longer counts down by one per visit: needs --entry
      A.probeExpr = null;
    }
    const rec = {
      mod: b.mod, head: '0x' + b.va.toString(16), headHits: b.hits, single: L.single,
      bodyInsns: L.body.length, bodyText: L.body.map(x => `${x.va.toString(16)}  ${x.insn}`),
      bodyBlockHits, guestInsns: bodyInsns,
      shareBlocks: 100 * bodyBlockHits / totalBlocks, shareInsns: guestInsns ? 100 * bodyInsns / guestInsns : 0,
      strict: A.strict && !jumpIn.length, near, kernel: A.kernel, counter: A.counter, exitKind: A.exitKind,
      probeExpr: A.probeExpr, stats: A.stats,
    };
    const isEntry = entryOf.has(b.va);
    const pr = probes.get(isEntry ? entryOf.get(b.va) : b.va);
    if (pr) {
      const T = tripsFromProbe(pr.hist, isEntry);
      // an entry probe counts elements, which the hist cannot cross-check:
      // its own window is the scale
      const scale = isEntry ? 1 : (T.hits ? b.hits / T.hits : 1);
      rec.probe = { spec: pr.spec, file: pr.file, entryProbe: isEntry, hits: T.hits, entries: T.entries, mean: T.mean,
        consistent: isEntry ? T.neg === 0 : T.consistent, direction: T.direction, neg: T.neg, other: T.other, scale, buckets: T.buckets };
      if (isEntry) rec.elements = T.iters;
      // a histogram that does not explain the head's hits (wrong probe
      // expression, or not a countdown) carries no estimate
      if (!rec.probe.consistent) { rec.est = []; rec.estWithheld = true; }
      else rec.est = masks.map(M => {
        // U from the loop's own instructions per iteration (every iteration
        // runs bodyInsns/headHits instructions on average; per element for
        // an entry probe)
        const per = isEntry ? T.iters : b.hits;
        const insPerIter = per ? bodyInsns / per : L.body.length;
        const U = insPerIter * M.r;
        const G = spanGain(T.trips, U, SETUP, ITER);
        return { mask: M.label, U, insPerIter, visits: bodyInsns * M.r,
          visitsPct: M.total ? 100 * bodyInsns * M.r * M.uopShare / M.total : 0,
          gainAlwaysPct: M.total ? 100 * G.always * scale * M.uopShare / M.total : 0,
          gainGatedPct: M.total ? 100 * G.gated * scale * M.uopShare / M.total : 0,
          spanEntriesGated: Math.round(G.spans * scale) };
      });
    }
    loops.push(rec);
  }
  const out = { hist: HIST, window: win.hist.window, totalBlocks, listedBlocks: listed, guestInsns, undecodedBlockHits: undecoded,
    minShare: MIN_SHARE, cost: { setup: SETUP, iter: ITER }, masks, loops };
  if (has('json')) { console.log(JSON.stringify(out, null, 1)); return out; }
  printReport({ ...out, brief: has('brief') });
  if (has('emit-probes')) {
    const n = parseInt(flag('emit-probes', '16'), 10) || 16;
    const specs = loops.filter(l => l.probeExpr && l.mod === 'exe').slice(0, n)
      .map(l => `${l.head.slice(2)}@${l.probeExpr}`);
    const dll = loops.filter(l => l.probeExpr && l.mod !== 'exe');
    console.log(`\n--value-probe='${specs.join(';')}'`);
    if (dll.length) console.log(`(DLL heads need runtime addresses: ${dll.map(l => `${l.mod}+${l.head}@${l.probeExpr}`).join(' ')})`);
  }
  return out;
}

function printReport(o) {
  const f = (x, d = 2) => x.toFixed(d);
  console.log(`window ${JSON.stringify(o.window)}  block entries ${o.totalBlocks.toLocaleString()}  guest insns ~${o.guestInsns.toLocaleString()}` +
    (o.listedBlocks < o.totalBlocks ? `  (unlisted ${(o.totalBlocks - o.listedBlocks).toLocaleString()})` : '') +
    (o.undecodedBlockHits ? `  (no PE for ${o.undecodedBlockHits.toLocaleString()}; both billed at the decoded mean)` : ''));
  for (const M of o.masks) {
    console.log(`  uop ${M.label}: ${M.total.toLocaleString()} visits, uop share of blocks ${f(100 * M.uopShare, 1)}%, ${f(M.r, 3)} visits/guest insn`);
  }
  console.log(`cost model (ESTIMATE): span = ${o.cost.setup} visit-eq setup per entry + ${o.cost.iter} per iteration; today U = insns/iter x visits/insn`);
  console.log(`\nloops with a head >= ${o.minShare}% of block entries:`);
  let sumStrict = 0, sumNear = 0;
  for (const l of o.loops) {
    if (l.strict) sumStrict += l.shareInsns; else sumNear += l.shareInsns;
    console.log(`\n${l.mod}+${l.head}  ${l.strict ? 'STRICT' : 'near-miss'}  ${l.kernel}  counter=${l.counter || '-'} (${l.exitKind || '-'})` +
      `  blocks ${f(l.shareBlocks)}%  insns ${f(l.shareInsns)}%  iters ${l.headHits.toLocaleString()}  ${l.bodyInsns} insns${l.single ? '' : ' multi-block'}`);
    if (l.near.length) console.log(`    would match if: ${l.near.join('; ')}`);
    if (!o.brief) for (const t of l.bodyText) console.log(`      ${t}`);
    if (l.probe) {
      const P = l.probe;
      console.log(`    trips/entry (${P.spec}${P.entryProbe ? ' entry probe' : ''}${P.consistent ? '' : `, INCONSISTENT neg=${P.neg} other=${P.other}`}): entries ${Math.round(P.entries * P.scale).toLocaleString()}  mean ${f(P.mean)}` +
        (P.entryProbe ? `  (elements ${P.hits.toLocaleString()}, head visits/entry ${f(l.headHits / P.entries)})` : `  (cross-check iters/entries ${f(l.headHits / (P.entries * P.scale))})`));
      console.log('      ' + P.buckets.map(b => `${b.range}:${b.entries}(${f(P.entries ? 100 * b.entries / P.entries : 0, 1)}% ent, ${f(P.hits ? 100 * b.iters / P.hits : 0, 1)}% it)`).join('  '));
      if (l.estWithheld) console.log(`    est: withheld -- the histogram does not explain the head's hits${l.probeExpr ? ` (expected probe ${l.head.slice(2)}@${l.probeExpr})` : ''}`);
      for (const E of l.est || []) {
        console.log(`    est ${E.mask}: U=${f(E.U, 1)} visits/iter, loop = ${f(E.visitsPct)}% of visits; span gain always ${f(E.gainAlwaysPct)}% / N-gated ${f(E.gainGatedPct)}% of window visits`);
      }
    } else if (l.probeExpr) console.log(`    probe: ${l.head.slice(2)}@${l.probeExpr}`);
  }
  console.log(`\nshare of guest insns in listed loops: strict ${f(sumStrict)}%, near-miss ${f(sumNear)}%`);
}

module.exports = { decodeInsn, analyzeSpan, tripsFromProbe, spanGain, findLoop, BUCKETS };
if (require.main === module) main(process.argv.slice(2));
