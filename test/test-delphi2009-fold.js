#!/usr/bin/env node
'use strict';
// The Delphi 2009+ bodies of the "D" fold (src/10-helpers-delphi2009-fold.wat,
// ids 31-37 run by the native forms of 10-helpers-delphi-fold with op bit 12).
//
// They Came from Verminest's own System unit bytes (a Game Maker 8.1 runner,
// 0x401000..0x40b000) run at their own VAs in two instances, fold off and on.
// Registers, EIP, flags, the working buffer and (branch clock) the blocks
// retired must agree for every case, for every batch budget up to the call's
// block count, for seeded random record arrays, inside compiled uop programs
// (07d DFOLD), and after a guest store into a body or a callee. Counters pin
// each case native / partial / fallback. test-delphi-fold.js is the same for
// the older RTL and the Game Maker ids.
//
// Needs test/binaries/candidates/gm-locomalito-they-came-from-verminest
// (skips when absent).

const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const bench = require(path.join(ROOT, 'tools', 'bench-loops.js'));
const EXE = path.join(ROOT, 'test/binaries/candidates/gm-locomalito-they-came-from-verminest/extracted/Verminest.exe');

let fails = 0;
const fail = (m) => { fails++; console.log('FAIL ' + m); };
const REGS = ['eax', 'ecx', 'edx', 'ebx', 'esp', 'ebp', 'esi', 'edi'];
const BUF = 0x00a00000, BUFLEN = 0x3000, STACK = 0x00900000, STUB = 0x00980000, POKE = STUB + 0x40;
const DRV = STUB + 0x1000, CNT = STUB + 0x3F0;
const H = { clr: 0x4072d8, asg: 0x40732c, frec: 0x4090d0, farr: 0x409120, crec: 0x409360, ir: 0x408ff8, ia: 0x40902c };
const MOVE = 0x404514, FREEMEM = 0x404340, NEWSTR = 0x407388, FROMSTR = 0x4083e8;
const NATIVE = 0, FALLBACK = 1, PARTIAL = 2, SMC_DROPS = 4;
const le32 = (v) => [v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF];

function textBytes(file, va, len) {
  const b = fs.readFileSync(file), pe = b.readUInt32LE(0x3c), s = pe + 24 + b.readUInt16LE(pe + 20);
  const base = b.readUInt32LE(pe + 52), at = va - base - b.readUInt32LE(s + 12) + b.readUInt32LE(s + 20);
  return b.subarray(at, at + len);
}

async function instance(img, on) {
  const inst = await bench.newInstance();
  const { e, mem, g2w } = inst;
  mem.set(img, g2w(0x401000));
  // FreeMem(eax = s-12): the refcount word = 0xDEAD, eax = 0
  mem.set([0xC7, 0x40, 0x04, 0xAD, 0xDE, 0, 0, 0x31, 0xC0, 0xC3], g2w(FREEMEM));
  // a literal source's copy: _NewAnsiString returns a fixed block
  mem.set([0xB8, ...le32(BUF + 0x2F00), 0xC3], g2w(NEWSTR));
  // a source that is not one byte per element: _LStrFromUStr, a RET here
  mem.set([0xC3], g2w(FROMSTR));
  // a guest store: xor byte [edx], 1 ; ret
  mem.set([0x80, 0x32, 0x01, 0xC3], g2w(POKE));
  e.set_uop(0);
  e.set_delphi_fold(on ? 1 : 0);
  return inst;
}
const pairOf = async (img, clock) => {
  const p = [await instance(img, false), await instance(img, true)];
  p.forEach((i) => i.e.set_branch_clock(clock ? 1 : 0));
  return p;
};

function layout(inst, spec) {
  const { mem, g2w } = inst, dv = new DataView(inst.e.memory.buffer);
  mem.fill(0, g2w(BUF), g2w(BUF) + BUFLEN);
  const w = (ga, v) => dv.setUint32(g2w(ga), v >>> 0, true), b = (ga, v) => { mem[g2w(ga)] = v & 0xFF; };
  rtti(w, b);
  spec(w, b);
}
const enter = (inst, entry, regs) => {
  for (const r of REGS) if (r !== 'esp') inst.e['set_' + r]((regs[r] || 0) >>> 0);
  inst.e.set_esp(STACK);
  new DataView(inst.e.memory.buffer).setUint32(inst.g2w(STACK), 0, true);
  inst.e.set_eip(entry);
};
const state = (inst, blocks) => {
  const { e } = inst, o = { eip: e.get_eip() >>> 0, flags: e.uop_flags(), blocks };
  for (const r of REGS) o[r] = e['get_' + r]() >>> 0;
  o.mem = Buffer.from(inst.mem.subarray(inst.g2w(BUF), inst.g2w(BUF) + BUFLEN)).toString('base64');
  return o;
};
function call(inst, entry, regs) {
  enter(inst, entry, regs);
  let blocks = 0;
  for (let i = 0; i < 4096; i++) {
    inst.e.run(0x7FFFFFFF); blocks += inst.e.get_last_run_blocks();
    if (inst.e.get_eip() === 0) return state(inst, blocks);
  }
  fail(`${entry.toString(16)} did not return`);
  return state(inst, blocks);
}
const once = (inst, entry, regs, budget) => { enter(inst, entry, regs); inst.e.run(budget); return state(inst, inst.e.get_last_run_blocks()); };
const diff = (a, b, clock) => Object.keys(a).filter((k) => a[k] !== b[k] && (clock || k !== 'blocks'))
  .map((k) => (k === 'mem' ? 'memory' : `${k} ${a[k].toString(16)}/${b[k].toString(16)}`)).join(', ');

// Synthetic typeinfo at BUF+0x2000 (see test-delphi-fold.js)
const T = {}, PP = {};
function rtti(w, b) {
  let at = BUF + 0x2000;
  const cell = (n) => { PP[n] = at; w(at, T[n]); at += 4; };
  const head = (n, kind) => {
    at = (at + 3) & ~3; T[n] = at; b(at, kind); b(at + 1, n.length);
    for (let i = 0; i < n.length; i++) b(at + 2 + i, n.charCodeAt(i));
    at += 2 + n.length;
  };
  const leaf = (n, kind) => { head(n, kind); cell(n); };
  const rec = (n, size, fields) => {
    head(n, 0x0E); w(at, size); w(at + 4, fields.length);
    fields.forEach(([t, off], i) => { w(at + 8 + 8 * i, PP[t]); w(at + 12 + 8 * i, off); });
    at += 8 + 8 * fields.length; cell(n);
  };
  const arr = (n, size, count, el) => { head(n, 0x0D); w(at, size); w(at + 4, count); w(at + 8, PP[el]); at += 12; cell(n); };
  leaf('ansi', 0x0A); leaf('wide', 0x0B); leaf('vari', 0x0C); leaf('intf', 0x0F); leaf('dyn', 0x11); leaf('ustr', 0x12); leaf('bad', 0x07);
  rec('value', 24, [['ansi', 16]]);                 // {kind, real, string, pad}: an RValue
  rec('tail0', 20, [['ansi', 16]]);                 // nothing after the string
  rec('lead0', 12, [['ansi', 0]]);                  // nothing before it
  rec('uval', 24, [['ustr', 16]]);
  rec('two', 16, [['ansi', 4], ['ansi', 12]]);
  rec('none', 8, []);
  arr('a2', 32, 2, 'two');
  rec('deep', 0x60, [['ansi', 0], ['a2', 8], ['vari', 0x28], ['intf', 0x38], ['ustr', 0x3C], ['dyn', 0x40], ['wide', 0x44]]);
}
rtti(() => {}, () => {});

// an AnsiString: codepage/element size word at -12, refcount -8, length -4
const str = (w, slot, rc, len = 3, elem = 1) => {
  w(slot, (elem << 16) | 1252); w(slot + 4, rc); w(slot + 8, len); w(slot + 12, 0x64636261);
  return slot + 12;
};
const S = (i) => BUF + 0x1000 + 0x20 * i;
const recs = (n, f, size = 24, off = 16) => (w) => {
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < size; k += 4) w(BUF + i * size + k, 0x11110000 + i * 64 + k);
    const rc = f(i);
    w(BUF + i * size + off, rc === null ? 0 : str(w, S(i), rc));
  }
};
const DST = BUF + 0x800;
const copy = (srcRc, dstRc, size = 24, off = 16, elem = 1) => (w) => {
  for (let k = 0; k < size; k += 4) { w(BUF + k, 0x22220000 + k); w(DST + k, 0x33330000 + k); }
  w(BUF + off, srcRc === null ? 0 : str(w, S(0), srcRc, 5, elem));
  w(DST + off, dstRc === null ? 0 : str(w, S(1), dstRc));
};
const junk = (w) => { for (let k = 0; k < 0x600; k += 4) w(BUF + k, 0x5A000000 + k); };

const CASES = [];
const add = (name, entry, want, buf, regs) => CASES.push({ name, entry, want, buf, regs: { ebx: 0x1b, esi: 0x51, edi: 0xd1, ebp: 0xb9, ...regs } });
for (const [n, rc, want] of [['nil', null, 'n'], ['shared', 2, 'n'], ['literal', -1, 'n'], ['last', 1, 'p']]) {
  const one = (w) => w(BUF, rc === null ? 0 : str(w, S(0), rc));
  add(`LStrClr ${n}`, H.clr, want, one, { eax: BUF });
  add(`FinalizeArray 1 str ${n}`, H.farr, want, one, { eax: BUF, edx: T.ansi, ecx: 1 });
  add(`FinalizeRecord ${n}`, H.frec, want, recs(1, () => rc), { eax: BUF, edx: T.value });
  for (const [m, src, elem] of [['nil', null, 1], ['counted', 4, 1], ['wide', 4, 2], ['literal', -1, 1]]) {
    const w2 = m === 'wide' || m === 'literal' ? 'f' : want;
    add(`LStrAsg ${m} over ${n}`, H.asg, w2, (w) => { one(w); if (src !== null) str(w, S(2), src, 3, elem); }, { eax: BUF, edx: src === null ? 0 : S(2) + 12 });
    for (const [t, size, off] of [['value', 24, 16], ['tail0', 20, 16], ['lead0', 12, 0]]) {
      add(`CopyRecord ${t} ${m} over ${n}`, H.crec, w2 === 'f' || rc === 1 ? 'f' : 'n', copy(src, rc, size, off, elem), { eax: DST, edx: BUF, ecx: T[t] });
    }
  }
}
add('LStrAsg same', H.asg, 'n', (w) => w(BUF, str(w, S(0), 2)), { eax: BUF, edx: S(0) + 12 });
add('CopyRecord onto itself', H.crec, 'n', copy(2, 2), { eax: BUF, edx: BUF, ecx: T.value });
add('CopyRecord two fields', H.crec, 'f', copy(2, 2, 16, 12), { eax: DST, edx: BUF, ecx: T.two });
add('FinalizeArray 0', H.farr, 'n', () => {}, { eax: BUF, edx: T.ansi, ecx: 0 });
add('FinalizeArray 16 nil', H.farr, 'n', recs(16, () => null), { eax: BUF, edx: T.value, ecx: 16 });
add('FinalizeArray 16 mixed', H.farr, 'n', recs(16, (i) => [null, 2, -1, 5][i % 4]), { eax: BUF, edx: T.value, ecx: 16 });
add('FinalizeArray 5, third last', H.farr, 'm', recs(5, (i) => (i === 2 ? 1 : 3)), { eax: BUF, edx: T.value, ecx: 5 });
add('FinalizeArray 3, first last', H.farr, 'm', recs(3, (i) => (i ? 3 : 1)), { eax: BUF, edx: T.value, ecx: 3 });
add('FinalizeRecord no fields', H.frec, 'f', () => {}, { eax: BUF, edx: T.none });
add('InitArray 0', H.ia, 'n', junk, { eax: BUF, edx: T.value, ecx: 0 });
for (const t of ['ansi', 'wide', 'vari', 'intf', 'dyn', 'ustr']) add(`InitArray ${t} 3`, H.ia, 'n', junk, { eax: BUF, edx: T[t], ecx: 3 });
for (const n of [1, 2, 3, 16, 17]) add(`InitArray value ${n}`, H.ia, 'n', junk, { eax: BUF, edx: T.value, ecx: n });
add('InitArray uval 16', H.ia, 'n', junk, { eax: BUF, edx: T.uval, ecx: 16 });
add('InitArray deep 2', H.ia, 'n', junk, { eax: BUF, edx: T.deep, ecx: 2 });
add('InitArray a2 2', H.ia, 'n', junk, { eax: BUF, edx: T.a2, ecx: 2 });
add('InitArray no fields', H.ia, 'f', junk, { eax: BUF, edx: T.none, ecx: 2 });
for (const t of ['value', 'uval', 'two', 'deep']) add(`InitRecord ${t}`, H.ir, 'n', junk, { eax: BUF, edx: T[t] });
add('InitRecord no fields', H.ir, 'f', junk, { eax: BUF, edx: T.none });

const stats = (inst) => [NATIVE, FALLBACK, PARTIAL].map((k) => inst.e.delphi_fold_stat(k));

async function cases(img, clock) {
  const [off, on] = await pairOf(img, clock);
  let bad = 0;
  for (const c of CASES) {
    layout(off, c.buf); layout(on, c.buf);
    const s0 = stats(on), a = call(off, c.entry, c.regs), b = call(on, c.entry, c.regs);
    const [n, f, p] = stats(on).map((v, i) => v - s0[i]);
    let why = diff(a, b, clock);
    const ok = { n: n > 0 && !f && !p, f: f > 0, p: p > 0, m: n + p > 0 }[c.want];
    if (!ok) why += ` want ${c.want}, got native=${n} partial=${p} fallback=${f}`;
    if (stats(off).some((v) => v)) why += ' the fold ran in the off instance';
    if (why) { bad++; console.log(`${c.name}: FAIL ${why}`); }
  }
  if (bad) fail(`${clock ? 'branch' : 'default'} clock: ${bad} of ${CASES.length} cases`);
  else console.log(`ok ${CASES.length} cases, ${clock ? 'branch' : 'default'} clock`);
  return [off, on];
}

function budgets([off, on]) {
  let cuts = 0, bad = 0;
  for (const c of CASES) {
    layout(off, c.buf); layout(on, c.buf);
    const full = call(off, c.entry, c.regs).blocks; call(on, c.entry, c.regs);
    for (let k = 1; k <= full + 1; k++) {
      layout(off, c.buf); layout(on, c.buf); cuts++;
      const d = diff(once(off, c.entry, c.regs, k), once(on, c.entry, c.regs, k), true);
      if (d) { bad++; console.log(`${c.name} budget ${k}: FAIL ${d}`); break; }
    }
  }
  if (bad) fail(`every budget: ${bad} cases`); else console.log(`ok every budget (${cuts} batches)`);
}

function fuzz([off, on]) {
  let seed = 0x2009, bad = 0;
  const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 16) % n; };
  const N = 1500, s0 = stats(on);
  for (let i = 0; i < N && bad < 5; i++) {
    const n = 1 + rnd(20), rcs = Array.from({ length: n }, () => [null, null, 2, 3, -1, 1][rnd(rnd(3) ? 5 : 6)]);
    const c = [
      { entry: H.farr, buf: recs(n, (k) => rcs[k]), regs: { eax: BUF, edx: T.value, ecx: n } },
      { entry: H.ia, buf: junk, regs: { eax: BUF + 4 * rnd(8), edx: T[['value', 'uval', 'two', 'deep', 'ansi'][rnd(5)]], ecx: 1 + rnd(12) } },
      { entry: H.crec, buf: copy(rcs[0], rcs[n - 1]), regs: { eax: DST, edx: BUF, ecx: T.value } },
    ][rnd(3)];
    layout(off, c.buf); layout(on, c.buf);
    const k = rnd(2) ? 0x7FFFFFFF : 1 + rnd(200);
    const d = diff(once(off, c.entry, c.regs, k), once(on, c.entry, c.regs, k), true);
    if (d) { bad++; console.log(`random ${i} entry ${c.entry.toString(16)} n=${n} budget ${k}: FAIL ${d}`); }
  }
  if (bad) fail(`random calls: ${bad}`);
  else console.log(`ok ${N} random calls (native/fallback/partial ${stats(on).map((v, i) => v - s0[i]).join('/')})`);
}

// each case called six times from a compiled uop program, the helper a DFOLD op in it
async function tier(img) {
  const [off, on] = await pairOf(img, true);
  on.e.set_uop(1); on.e.set_uop_opt((on.e.get_uop_opt() | 0x10000000) >>> 0);
  let bad = 0, compiled = 0;
  CASES.forEach((c, i) => {
    const at = DRV + 0x40 * i, code = [];
    [0, 1, 2, 3, 5, 6, 7].forEach((k) => code.push(0xB8 + k, ...le32(c.regs[REGS[[0, 1, 2, 3, 4, 5, 6, 7][k]]] || 0)));
    code.push(0xE8, ...le32(c.entry - (at + code.length + 5)), 0xFF, 0x0D, ...le32(CNT));
    code.push(0x0F, 0x85, ...le32(-(code.length + 6)), 0xC3);
    for (const inst of [off, on]) {
      inst.mem.set(code, inst.g2w(at)); layout(inst, c.buf);
      new DataView(inst.e.memory.buffer).setUint32(inst.g2w(CNT), 6, true);
    }
    const pc = on.e.uop_compile(at) >>> 0;
    if (pc) { on.e.uop_install(at, pc); compiled++; }
    const d = diff(call(off, at, {}), call(on, at, {}), true);
    if (d) { bad++; console.log(`[uop] ${c.name}: FAIL ${d}`); }
  });
  const runs = on.e.uop_dfold_stat(0), line = `${compiled} programs, DFOLD runs=${runs} declines=${on.e.uop_dfold_stat(2)}`;
  if (bad || runs < 1) fail(`[uop] ${bad} differ; ${line}`); else console.log(`ok inside uop programs (${line})`);
}

// a guest store into a body, or a callee its native form includes, after it ran
async function smc(img) {
  for (const [label, name, at] of [['LStrClr', 'LStrClr shared', H.clr + 0x10], ['LStrAsg', 'LStrAsg counted over shared', H.asg + 0x1B],
    ['FinalizeRecord via LStrClr', 'FinalizeRecord shared', H.clr + 0x10], ['record FinalizeArray via FinalizeRecord', 'FinalizeArray 16 mixed', H.frec + 0x20],
    ['CopyRecord', 'CopyRecord value counted over shared', H.crec + 0x120], ['CopyRecord via LStrAsg', 'CopyRecord value counted over shared', H.asg + 0x1B],
    ['InitArray via InitRecord', 'InitArray value 16', H.ir + 0x20], ['InitRecord via InitArray', 'InitRecord value', H.ia + 0x47],
    ['CopyRecord via Move', 'CopyRecord value counted over shared', MOVE + 0x1A]]) {
    const c = CASES.find((x) => x.name === name), [off, on] = await pairOf(img, true);
    for (const inst of [off, on]) { layout(inst, c.buf); call(inst, c.entry, c.regs); }
    let why = stats(on)[0] < 1 ? 'warm-up did not fold ' : '';
    for (const inst of [off, on]) { call(inst, POKE, { edx: at }); layout(inst, c.buf); }
    if (on.e.delphi_fold_stat(SMC_DROPS) < 1) why += 'the store dropped nothing ';
    why += diff(once(off, c.entry, c.regs, 400), once(on, c.entry, c.regs, 400), true);
    if (why) fail(`code write: ${label}: ${why}`); else console.log(`ok code write: ${label}`);
  }
}

(async () => {
  bench.ensureBuilt();
  if (!fs.existsSync(EXE)) { console.log('SKIP: ' + path.relative(ROOT, EXE) + ' absent'); return; }
  const img = textBytes(EXE, 0x401000, 0xA000);
  const p = await cases(img, true);
  budgets(p); fuzz(p);
  await cases(img, false);
  await tier(img); await smc(img);
  if (fails) { console.log(`FAIL: ${fails}`); process.exit(1); }
  console.log('PASS');
})().catch((err) => { console.error(err.stack || String(err)); process.exit(1); });
