#!/usr/bin/env node
'use strict';
// Ids 38 and 39 of the "D" fold (src/10-helpers-gm-scan-fold.wat): Delphi's
// _LStrArrayClr and Game Maker's collision scans, found by structure.
//
// Three runners' own code (Game Maker 7: 8bit Killer; 8: Viriax; 8.1: They
// Came from Verminest) runs at its own VAs in two instances, fold off and
// on. All fifteen scan loops of each are entered at their heads over seeded
// random instance tables (every reject, self, deactivated, id mismatch, nil,
// short rows, box hits, NaN shapes); registers, EIP, flags, the x87, the
// buffer and the blocks retired (branch clock) must agree, whole and for
// every batch budget. _LStrArrayClr the same over random string arrays,
// repeated strings and last references included. Then: a code write to a
// callee, x87 stacks with no room, and the --gm-fold bits.
//
// Needs the three games under test/binaries/candidates (skips those absent).

const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const bench = require(path.join(ROOT, 'tools', 'bench-loops.js'));
const FPU_FILE = require(path.join(ROOT, 'lib', 'region-map.generated.js')).REGIONS.FPU_FILE.base;
const CAND = path.join(ROOT, 'test/binaries/candidates');
const GAMES = [
  { name: 'GM7', exe: 'gm-locomalito-8bit-killer/extracted/8bit_killer.exe', K: 0x110, aclr: 0x404fcc, hdr: 8,
    scans: [0x4d6cd9, 0x4d6d76, 0x4d6e09, 0x4d6ecd, 0x4d6f76, 0x4d7019, 0x4d70ed, 0x4d7196, 0x4d7239, 0x4d730d, 0x4d73b6, 0x4d7459, 0x4d75f5, 0x4d7674, 0x4d76e1] },
  { name: 'GM8', exe: 'gm-locomalito-viriax/extracted/Viriax.exe', K: 0x108, aclr: 0x405958, hdr: 8,
    scans: [0x4e38cd, 0x4e396b, 0x4e39ff, 0x4e3ac5, 0x4e3b6f, 0x4e3c13, 0x4e3ce5, 0x4e3d8f, 0x4e3e33, 0x4e3f05, 0x4e3faf, 0x4e4053, 0x4e41ed, 0x4e426c, 0x4e42d9] },
  { name: 'GM8.1', exe: 'gm-locomalito-they-came-from-verminest/extracted/Verminest.exe', K: 0x108, aclr: 0x4072fc, hdr: 12,
    scans: [0x5b66b1, 0x5b674f, 0x5b67e3, 0x5b68a9, 0x5b6953, 0x5b69f7, 0x5b6ac9, 0x5b6b73, 0x5b6c17, 0x5b6ce9, 0x5b6d93, 0x5b6e37, 0x5b6fd1, 0x5b7050, 0x5b70bd] },
];
const REGS = ['eax', 'ecx', 'edx', 'ebx', 'esp', 'ebp', 'esi', 'edi'];
const BUF = 0x00a00000, BUFLEN = 0x3000, STACK = 0x00900000, STUB = 0x00980000;
const POKE = STUB, FNINIT = STUB + 0x10, FLD = STUB + 0x20;
const FR = BUF + 0x200, OBJ = BUF + 0x40, INST = (j) => BUF + 0x1000 + 0x120 * j;
let fails = 0;
const fail = (m) => { fails++; console.log('FAIL ' + m); };

// The first section, loaded at its VA.
function text(file) {
  const b = fs.readFileSync(file), pe = b.readUInt32LE(0x3c), s = pe + 24 + b.readUInt16LE(pe + 20);
  const raw = b.readUInt32LE(s + 20);
  return { va: b.readUInt32LE(pe + 52) + b.readUInt32LE(s + 12), code: Buffer.from(b.subarray(raw, raw + b.readUInt32LE(s + 16))) };
}
async function instance(t, on, clock, mask) {
  const inst = await bench.newInstance(), { e, mem, g2w } = inst;
  mem.set(t.code, g2w(t.va));
  mem.set([0x80, 0x32, 0x01, 0xC3], g2w(POKE));          // xor byte [edx],1 ; ret
  mem.set([0xDB, 0xE3, 0xC3], g2w(FNINIT));
  mem.set([...Array(8).fill([0xD9, 0xE8]).flat(), 0xC3], g2w(FLD));   // fld1 x8 (enter at 8-n)
  e.set_uop(0);
  e.set_delphi_fold(on ? 1 : 0);
  if (mask !== undefined) e.set_gm_fold(mask);
  e.set_branch_clock(clock ? 1 : 0);
  return inst;
}
const run = (inst, entry, regs, budget) => {
  const { e } = inst;
  for (const r of REGS) if (r !== 'esp') e['set_' + r]((regs[r] || 0) >>> 0);
  e.set_esp(STACK);
  new DataView(e.memory.buffer).setUint32(inst.g2w(STACK), 0, true);
  e.set_eip(entry);
  if (budget) { e.run(budget); return e.get_last_run_blocks(); }
  let blocks = 0;
  for (let i = 0; i < 4096; i++) { e.run(0x7FFFFFFF); blocks += e.get_last_run_blocks(); if (e.get_eip() === 0) return blocks; }
  fail(`${entry.toString(16)} did not return, at ${(e.get_eip() >>> 0).toString(16)}`);
  return blocks;
};
function go(inst, c, budget) {
  const { e, mem, g2w } = inst, dv = new DataView(e.memory.buffer);
  mem.fill(0, g2w(BUF), g2w(BUF) + BUFLEN);
  c.buf((ga, v) => dv.setUint32(g2w(ga), v >>> 0, true), (ga, v) => { mem[g2w(ga)] = v & 0xFF; },
    (ga, v) => dv.setFloat64(g2w(ga), v, true));
  run(inst, FNINIT, {});
  mem.fill(0, FPU_FILE, FPU_FILE + 0x80);
  if (c.fld) run(inst, FLD + 2 * (8 - c.fld), {});
  const o = { blocks: run(inst, c.entry, c.regs, budget), eip: e.get_eip() >>> 0, flags: e.uop_flags() };
  for (const r of REGS) o[r] = e['get_' + r]() >>> 0;
  o.top = e.get_fpu_top(); o.sw = e.get_fpu_sw(); o.tags = e.get_fpu_tags();
  o.x87 = Buffer.from(mem.subarray(FPU_FILE, FPU_FILE + 0x80)).toString('hex');
  o.mem = Buffer.from(mem.subarray(g2w(BUF), g2w(BUF) + BUFLEN)).toString('base64');
  return o;
}
const diff = (a, b, clock) => Object.keys(a).filter((k) => a[k] !== b[k] && (clock || k !== 'blocks'))
  .map((k) => (k === 'mem' ? 'memory' : `${k} ${typeof a[k] === 'number' ? a[k].toString(16) + '/' + b[k].toString(16) : a[k] + ' / ' + b[k]}`)).join(', ');

let seed = 1;
const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
const some = (p) => rnd(100) < p;

// A scan's form, read off its head, and its exits made RETs.
function scanForm(t, va) {
  const at = (v) => v - t.va, b = t.code, notme = b.readUInt32LE(at(va)) === 0x00087d80;
  let n = at(va);
  while (b.readUInt16LE(n) !== 0x4e43 || (b[n + 2] === 0x75 ? n + 4 + b.readInt8(n + 3) : b.readUInt16LE(n + 2) === 0x850f ? n + 8 + b.readInt32LE(n + 4) : -1) !== at(va)) n++;
  const end = n + (b[n + 2] === 0x75 ? 4 : 8), body = b.subarray(at(va), end);
  const hit = b[n - 2] === 0xeb ? n + b.readInt8(n - 1) : n + b.readInt32LE(n - 4);
  const g = b.readUInt32LE(at(va) + (notme ? 7 : 1));
  const pushes = body.toString('latin1').split('\xff\x75').length - 1;
  return { va, notme, g, end: end + t.va, outs: [end, hit], box: pushes === 8, table: body.indexOf(Buffer.from('8bcb8bd7', 'hex')) >= 0,
    test: null, label: `${pushes === 8 ? 'box' : 'point'} ${body.indexOf(Buffer.from('8bcb8bd7', 'hex')) >= 0 ? 'table' : 'list'}${notme ? ' notme' : ''}${body.indexOf(Buffer.from('3b7804', 'hex')) >= 0 ? ' id' : ''}` };
}
function scanCase(f, K, o = {}) {
  const n = o.n || 1 + rnd(12), cmp = [0, 100, 100, 101, 99, 50, 150, 200, -1][rnd(9)];
  const near = () => (some(25) ? cmp : rnd(300) - 50);
  const inst = Array.from({ length: n }, () => {
    // mostly rejected boxes, at each of the four edges
    const [l, tp] = [near(), near()];
    return { l, t: tp, r: some(80) ? l + rnd(40) - 1 : near(), b: some(80) ? tp + rnd(40) - 1 : near(), off: some(15), id: some(50) ? 7 : 5 + rnd(5), nil: some(2), prec: some(10) && o.sprites };
  });
  const nb = some(75), self = some(60) ? rnd(n) : -1, prec = rnd(2) * (some(80) ? 1 : 0x55);
  const from = some(30) ? rnd(n) : 0, rem = some(5) ? n - from + 1 : n - from, edi = f.table ? 1 : 7;
  const shape = Array.from({ length: 4 }, () => (some(3) ? NaN : some(30) ? cmp : some(30) ? -0 : rnd(3000) / 10 - 50));
  const rowc = some(90) ? n : n - 1;
  return { name: f.label, entry: f.va, fld: o.fld || 0,
    regs: { eax: 0x11, ecx: 0x22, edx: 0x33, ebx: from, esi: rem, edi, ebp: FR },
    buf: (w, b, d) => {
      const A = BUF + 0x108, R = BUF + 0x180, ROW = BUF + 0x400;
      w(f.g, BUF + 0x10); w(BUF + 0x10, OBJ);
      w(OBJ + 0x68, rowc); w(OBJ + 0x6C, ROW);
      w(OBJ + 0x84, A); w(A - 4, 3); w(A + 4, rowc); w(OBJ + 0x80, R); w(R + 4, ROW);
      inst.forEach((v, j) => {
        const p = INST(j), B = p + K - 0x50;
        w(ROW + 4 * j, v.nil ? 0 : p); w(p + 4, v.id); w(p + 0x44, -1);
        w(B, v.l); w(B + 4, v.t); w(B + 8, v.r); w(B + 12, v.b); b(p + K, v.off ? 1 : 0);
      });
      if (f.notme) { b(FR + 8, nb ? 1 : 0); w(FR - 4, self >= 0 ? INST(self) : 0x5E1F0000); }
      b(FR - 5, prec);
      shape.forEach((v, k) => d(FR + (f.notme ? 0xC : 8) + 8 * k, v));
    } };
}
function strCase(g, entry, head, n) {
  const S = (i) => BUF + 0x1000 + 0x20 * i;
  const el = Array.from({ length: n }, (_, i) => (some(45) ? null : i && some(15) ? S(rnd(i)) + g.hdr : S(i) + g.hdr));
  const rc = Array.from({ length: n }, () => (some(20) ? -1 : some(25) ? 1 : 2 + rnd(3)));
  const regs = { eax: BUF, ecx: 0x44, edx: n, ebx: 0x1b, esi: 0x51, edi: 0xd1, ebp: 0xb9 };
  return { name: `_LStrArrayClr${head ? ' head' : ''}`, entry, regs: head ? { ...regs, edx: 0x99, ebx: BUF, esi: n } : regs,
    buf: (w) => {
      for (let i = 0; i < n; i++) { w(S(i) + g.hdr - 8, rc[i]); w(S(i) + g.hdr - 4, 3); w(S(i) + g.hdr, 0x636261); w(BUF + 4 * i, el[i] === null ? 0 : el[i]); }
    } };
}

const KEYS = [80, 81, 82, 83, 84, 85, 86, 87, 45, 46, 65, 66];
const stat = (inst) => KEYS.map((k) => inst.e.delphi_fold_stat(k));
function check(label, off, on, cases, clock, budgets) {
  let bad = 0, cuts = 0;
  const s0 = stat(on);
  for (const c of cases) {
    const a = go(off, c), d = diff(a, go(on, c), clock);
    if (d && bad++ < 2) console.log(`  ${label} ${c.name}: ${d.slice(0, 400)}`);
    if (!d && clock && budgets && a.blocks < 400) {
      for (let k = 1; k <= a.blocks + 1; k++) {
        cuts++;
        const x = diff(go(off, c, k), go(on, c, k), true);
        if (x) { if (bad++ < 2) console.log(`  ${label} ${c.name}, budget ${k} of ${a.blocks}: ${x.slice(0, 400)}`); break; }
      }
    }
  }
  const s = stat(on).map((v, i) => v - s0[i]);
  if (bad) fail(`${label}: ${bad} of ${cases.length} cases`);
  return { s, cuts };
}

async function game(g) {
  const exe = path.join(CAND, g.exe);
  if (!fs.existsSync(exe)) { console.log(`skip ${g.name}: no ${g.exe}`); return 0; }
  const t = text(exe), forms = g.scans.map((va) => scanForm(t, va));
  if (forms.length !== 15) fail(`${g.name}: ${forms.length} scans`);
  for (const f of forms) for (const o of f.outs) t.code[o] = 0xC3;
  // FreeMem (eax = the block): mark its first dword, eax = 0
  const fm = g.aclr - t.va + 0x21;
  const free = fm + 5 + t.code.readInt32LE(fm + 1);
  if (t.code[fm] !== 0xE8) fail(`${g.name}: no CALL FreeMem`);
  Buffer.from([0xC7, 0x00, 0xAD, 0xDE, 0, 0, 0x31, 0xC0, 0xC3]).copy(t.code, free);

  for (const clock of [true, false]) {
    const off = await instance(t, false, clock), on = await instance(t, true, clock);
    let trips = 0, cuts = 0, ends = 0, heads = 0, falls = 0;
    for (const f of forms) {
      const r = check(`${g.name} ${f.va.toString(16)}`, off, on, Array.from({ length: clock ? 60 : 25 }, () => scanCase(f, g.K)), clock, false);
      const q = check(`${g.name} ${f.va.toString(16)} budgets`, off, on, clock ? Array.from({ length: 4 }, () => scanCase(f, g.K)) : [], clock, true);
      const ran = r.s[0] + r.s[2] + r.s[8] + r.s[9] + r.s[10] + r.s[11];
      if (!ran) fail(`${g.name} ${f.va.toString(16)} ${f.label}: never folded`);
      ends += r.s[0]; heads += r.s[2]; falls += r.s[1]; trips += r.s[3]; cuts += q.cuts;
    }
    console.log(`ok? ${g.name} ${clock ? 'branch' : 'default'} clock: 15 scans, ends=${ends} heads=${heads} fallbacks=${falls} trips=${trips}, ${cuts} budgets`);
    const strs = (k) => Array.from({ length: k }, (_, i) => strCase(g, g.aclr + (i & 1 ? 6 : 0), i & 1, 1 + rnd(18)));
    const r = check(`${g.name} _LStrArrayClr`, off, on, strs(150), clock, false);
    const q = check(`${g.name} _LStrArrayClr budgets`, off, on, clock ? strs(24) : [], clock, true);
    if (!r.s[4] || !r.s[5] || !r.s[6]) fail(`${g.name} _LStrArrayClr: finished=${r.s[4]} fallbacks=${r.s[5]} stopped=${r.s[6]}`);
    console.log(`ok? ${g.name} _LStrArrayClr: finished=${r.s[4]} fallbacks=${r.s[5]} stopped=${r.s[6]} elements=${r.s[7]}, ${q.cuts} budgets`);
    if (stat(off).some((v) => v)) fail(`${g.name}: folded with the fold off`);

    if (!clock) continue;
    // x87: one, six, seven and eight slots in use
    for (const fld of [1, 6, 7, 8]) check(`${g.name} x87 ${fld} in use`, off, on, forms.slice(0, 15).flatMap((f) => [0, 1, 2].map(() => scanCase(f, g.K, { fld }))), clock, false);
    // the same with the uop tier on, hot enough to be compiled
    {
      const hot = await instance(t, true, true);
      hot.e.set_uop(1);
      const cs = [...forms.map((f) => scanCase(f, g.K)), ...strs(6)];
      const r3 = check(`${g.name} uop tier on`, off, hot, Array.from({ length: 12 }, () => cs).flat(), true, false);
      if (!(r3.s[0] + r3.s[2]) || !r3.s[4]) fail(`${g.name} uop tier on: never folded (${r3.s})`);
    }
    // a code write into a body or a callee: no longer folded, still right;
    // written back, folded again
    for (const f of [forms[3], forms[12]]) {
      const c = scanCase(f, g.K, { n: 6 });
      go(on, c);
      let call = f.va - t.va; while (t.code[call] !== 0xE8) call++;
      const read = t.va + call + 5 + t.code.readInt32LE(call + 1);
      for (const where of [read + 0x13, f.va + 1]) {
        for (const i of [off, on]) run(i, POKE, { edx: where });
        // the store alone must forget the fold; the poked byte is put back
        // before the body runs, so both instances run the real code
        for (const i of [off, on]) run(i, POKE, { edx: where });
        const d = diff(go(off, c), go(on, c), true);
        if (d) fail(`${g.name} after a code write at ${where.toString(16)}: ${d.slice(0, 200)}`);
      }
    }
    if (!on.e.delphi_fold_stat(4)) fail(`${g.name}: a code write dropped no group`);
    // a changed callee: the scan must not fold
    {
      const f = forms[12], c = scanCase(f, g.K, { n: 6 });
      let call = f.va - t.va; while (t.code[call] !== 0xE8) call++;
      const read = t.va + call + 5 + t.code.readInt32LE(call + 1);
      const nop = t.code.subarray(read - t.va, read - t.va + 2);     // xor ecx,ecx: 33 C9 or 31 C9
      if (nop[0] !== 0x33) fail(`${g.name}: read starts ${nop.toString('hex')}`);
      for (const i of [off, on]) { run(i, POKE, { edx: read }); run(i, POKE, { edx: read }); }
      on.mem[on.g2w(read)] = 0x31; off.mem[off.g2w(read)] = 0x31;
      for (const i of [off, on]) { run(i, POKE, { edx: read + 0x13 }); run(i, POKE, { edx: read + 0x13 }); }
      const s0 = stat(on), d = diff(go(off, c), go(on, c), true), s = stat(on).map((v, i) => v - s0[i]);
      if (d) fail(`${g.name} changed read: ${d.slice(0, 200)}`);
      if (s[0] + s[1] + s[2]) fail(`${g.name}: folded over a changed read`);
    }
    for (const [mask, keys] of [[0x7F, [0, 1, 2, 4, 5, 6]], [0x47F, [4, 5, 6]], [0x87F, [0, 1, 2]]]) {
      const m = await instance(t, true, true, mask);
      const r2 = check(`${g.name} mask ${mask.toString(16)}`, off.e ? await instance(t, false, true) : off, m,
        [...forms.slice(12).map((f) => scanCase(f, g.K)), ...strs(6)], true, false);
      if (keys.some((k) => r2.s[k])) fail(`${g.name} set_gm_fold(${mask.toString(16)}): ${r2.s}`);
    }
  }
  return 1;
}

(async () => {
  let ran = 0;
  for (const g of GAMES) ran += await game(g);
  if (!ran) { console.log('SKIP no Game Maker runner present'); return; }
  console.log(fails ? `FAILED ${fails}` : 'PASS');
  process.exitCode = fails ? 1 : 0;
})();
