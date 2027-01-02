#!/usr/bin/env node
'use strict';
// Ids 40 and 41 of the "D" fold (src/10-helpers-gms-scan-fold.wat): the Game
// Maker: Studio 1.x runner's event pass and collision scan.
//
// The runners' own code runs at its own VAs in two instances, fold off and
// on: the event passes of the corpus's Studio programs (Verminian Trap's only one
// has its type built in, and is not folded), and both forms
// of Spelunky Classic HD's collision scan. Each loop is entered at its head
// over seeded random instances (every skip, parent chains, hash collisions,
// missing and nil parents, events that are found; for the scan every edge,
// notme, stale boxes, skeletons, bad sprites, NaN points). Registers, EIP,
// flags, the x87, XMM0-7, the buffer and the blocks retired (branch clock)
// must agree, whole and for every batch budget, in the direct window and in
// sparse pages. Then: a code write to a callee, a full x87 stack, the tier,
// and the --gm-fold bits.
//
// Needs the games under test/binaries/candidates (skips those absent).

const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const bench = require(path.join(ROOT, 'tools', 'bench-loops.js'));
const { REGIONS } = require(path.join(ROOT, 'lib', 'region-map.generated.js'));
const FPU_FILE = REGIONS.FPU_FILE.base, XMM = REGIONS.XMM_FILE.base;
const CAND = path.join(ROOT, 'test/binaries/candidates');
const HD = 'spelunky-classic-hd/extracted-1.1.7/SpelunkyClassicHD.exe';
// scans: [head, notme]; the scan's globals are read from its callees
const GAMES = [
  { name: 'Spelunky HD', exe: HD, ev: 0x453720, loops: 2, scans: [[0x4c4609, true], [0x4c4acc, false]] },
  { name: "L'Abbaye", exe: 'gm-locomalito-abbaye-des-morts/extracted/Abbaye_des_morts.exe', ev: 0x440180, loops: 2 },
  { name: 'Maldita Castilla', exe: 'gm-locomalito-maldita-castilla/extracted/maldita_castilla_arcade_cabinet.exe', ev: 0x4413a0, loops: 2 },
  { name: 'Curse of Issyos', exe: 'gm-locomalito-the-curse-of-issyos/extracted/Curse of Issyos.exe', ev: 0x444170, loops: 2 },
  { name: 'Verminian Trap', exe: 'gm-locomalito-verminian-trap/extracted/Verminian Trap.exe', ev: 0x43a4e0, loops: 0 },
  { name: 'Gaurodan', exe: 'gm-locomalito-gaurodan-2013/extracted/Gaurodan.exe', ev: 0x43dd40, loops: 2 },
];
const REGS = ['eax', 'ecx', 'edx', 'ebx', 'esp', 'ebp', 'esi', 'edi'];
const LOW = 0x00c00000, BUFLEN = 0x8000, STACK = 0x00d00000, STUB = 0x00d80000, TEB = 0x00da0000;
const POKE = STUB, FNINIT = STUB + 0x10, FLD = STUB + 0x20;
let BUF = LOW;
let fails = 0;
const fail = (m) => { fails++; console.log('FAIL ' + m); };

function text(file) {
  const b = fs.readFileSync(file), pe = b.readUInt32LE(0x3c), s = pe + 24 + b.readUInt16LE(pe + 20);
  const raw = b.readUInt32LE(s + 20);
  return { va: b.readUInt32LE(pe + 52) + b.readUInt32LE(s + 12), code: Buffer.from(b.subarray(raw, raw + b.readUInt32LE(s + 16))) };
}
const rel = (t, va) => va + 4 + t.code.readInt32LE(va - t.va);
const u32 = (t, va) => t.code.readUInt32LE(va - t.va);
const u8 = (t, va) => t.code[va - t.va];

async function instance(t, on, clock, mask) {
  const inst = await bench.newInstance(), { e, mem, g2w } = inst;
  mem.set(t.code, g2w(t.va));
  mem.set([0x80, 0x32, 0x01, 0xC3], g2w(POKE));          // xor byte [edx],1 ; ret
  mem.set([0xDB, 0xE3, 0xC3], g2w(FNINIT));
  mem.set([...Array(8).fill([0xD9, 0xE8]).flat(), 0xC3], g2w(FLD));   // fld1 x8 (enter at 8-n)
  e.set_fs_base(TEB);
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
  const at = BUF;
  if (inst.sparse) BUF = inst.sparse;
  try {
    const b0 = g2w(BUF);
    mem.fill(0, b0, b0 + BUFLEN);
    c.buf((ga, v) => dv.setUint32(g2w(ga), v >>> 0, true), (ga, v) => { mem[g2w(ga)] = v & 0xFF; },
      (ga, v) => dv.setFloat32(g2w(ga), v, true));
    run(inst, FNINIT, {});
    mem.fill(0, FPU_FILE, FPU_FILE + 0x80);
    if (c.fld) run(inst, FLD + 2 * (8 - c.fld), {});
    for (let i = 0; i < 0x80; i++) mem[XMM + i] = (i * 37 + 11) & 0xFF;
    const o = { blocks: run(inst, c.entry, c.regs(), budget), eip: e.get_eip() >>> 0, flags: e.uop_flags() };
    for (const r of REGS) o[r] = e['get_' + r]() >>> 0;
    o.top = e.get_fpu_top(); o.sw = e.get_fpu_sw(); o.tags = e.get_fpu_tags();
    o.x87 = Buffer.from(mem.subarray(FPU_FILE, FPU_FILE + 0x80)).toString('hex');
    o.xmm = Buffer.from(mem.subarray(XMM, XMM + 0x80)).toString('hex');
    o.mem = Buffer.from(mem.subarray(b0, b0 + BUFLEN)).toString('base64');
    return o;
  } finally { BUF = at; }
}
const diff = (a, b, clock) => Object.keys(a).filter((k) => a[k] !== b[k] && (clock || k !== 'blocks'))
  .map((k) => (k === 'mem' ? 'memory' : `${k} ${typeof a[k] === 'number' ? a[k].toString(16) + '/' + b[k].toString(16) : a[k] + ' / ' + b[k]}`)).join(', ');

let seed = 1;
const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
const some = (p) => rnd(100) < p;

// The event pass around a CALL of EXISTS at `call`: its head, offsets and
// registers, or null. Its exits are made RETs.
function evLoop(t, call) {
  for (const p32 of [false, true]) {
    const L = call - (p32 ? 30 : 27);
    if (u8(t, L) !== 0x80 || u8(t, L + 1) !== 0x7E || u8(t, L + 4) !== 0x75 || u8(t, L + 18) !== 0x8B || u8(t, L + 19) !== (p32 ? 0x8E : 0x4E)) continue;
    const N = L + 6 + t.code.readInt8(L + 5 - t.va);
    let end = N + 8;
    end += u8(t, end) === 0x75 ? 2 : 6;
    const hit = call + 9;
    return { va: L, a: u8(t, L + 2), p: p32 ? u32(t, L + 20) : t.code.readInt8(L + 20 - t.va), n: u32(t, N + 2), ebp: u8(t, call - 1) === 0x55, end, outs: [end, hit] };
  }
  return null;
}
function evCase(t, g, f, o = {}) {
  const n = o.n || 1 + rnd(14), type = rnd(12), sub = rnd(4), objs = 1 + rnd(10), mask = [1, 3, 7][rnd(3)];
  const tab = u32(t, rel(t, g.ev + 0x36) + 1);
  const rate = o.hit === undefined ? 4 : o.hit;
  const ob = Array.from({ length: objs }, (_, i) => ({
    parent: some(60) && i ? rnd(i) : some(8) ? 40 + rnd(20) : -1 - rnd(300), missing: some(4), nil: some(4),
    cnt: some(25) ? sub + 1 + rnd(2) : sub - rnd(3), arr: some(85), el: some(85), ev: some(rate) ? 0x1234 : 0 }));
  const inst = Array.from({ length: n }, () => ({ off: some(10) ? 1 + rnd(255) : 0, mark: some(10), act: some(90), nobj: some(5), obj: some(40) ? 0 : rnd(objs) }));
  const O = (i) => BUF + 0x3000 + 0x200 * i, NODE = (i) => BUF + 0x2000 + 0x10 * i, I = (i) => BUF + 0x4800 + 0x280 * i;
  const EV = BUF + 0x1800, ARR = (i) => BUF + 0x1900 + 0x40 * i, off = f.a;
  return { name: 'events', entry: f.va, fld: 0,
    regs: () => ({ eax: 0x11223344, ecx: 0x22, edx: 0x33445566, ebx: f.ebp ? 0xb : type, ebp: f.ebp ? type : 0xb9, esi: I(0), edi: sub }),
    buf: (w, b) => {
      w(tab, BUF + 0x10); w(BUF + 0x10, BUF + 0x100); w(BUF + 0x14, mask);
      for (let k = 0; k <= mask; k++) {
        let at = BUF + 0x100 + 8 * k;
        ob.forEach((v, i) => {
          if (v.missing || (i & mask) !== k) return;
          w(at, NODE(i)); at = NODE(i) + 4;
          w(NODE(i) + 8, i); w(NODE(i) + 0xC, v.nil ? 0 : O(i));
        });
      }
      ob.forEach((v, i) => {
        w(O(i) + 0xC, v.parent); w(O(i) + type * 8 + 0x4C, v.cnt); w(O(i) + type * 8 + 0x50, v.arr ? ARR(i) : 0);
        w(ARR(i) + 4 * sub, v.el ? EV + 0x10 * i : 0); w(EV + 0x10 * i + 8, v.ev);
      });
      inst.forEach((v, i) => {
        b(I(i) + off, v.off); b(I(i) + off + 1, v.mark ? 1 : 0); b(I(i) + off - 3, v.act ? 1 : 0);
        w(I(i) + f.p, v.nobj ? 0 : O(v.obj)); w(I(i) + f.n, i + 1 < n ? I(i + 1) : 0);
      });
    } };
}

function scanCase(t, [va, notme], o = {}) {
  const box = rel(t, va + (notme ? 0x43 : 0x36)), query = rel(t, box + 9), ok = rel(t, query + 0x2D);
  const CNT = u32(t, ok + 0xA), SPR = u32(t, ok + 0x12), COOKIE = u32(t, query + 0x12);
  const n = o.n || 1 + rnd(14), c = [0, 100, -1, 50, 16777217][rnd(5)];
  const near = () => (some(25) ? c : c + rnd(200) - 100);
  const inst = Array.from({ length: n }, () => {
    const [l, tp] = [near(), near()];
    return { l, t: tp, r: some(80) ? l + rnd(40) - 1 : near(), b: some(80) ? tp + rnd(40) - 1 : near(),
      off: some(8) ? 1 + rnd(255) : 0, mark: some(8), stale: some(o.odd ? 10 : 0), skel: some(o.odd ? 5 : 0),
      spr: some(70) ? 1 : [-1, 0, 2, 3, 4, 99][rnd(o.odd ? 6 : 5)], };
  });
  const nb = some(70) ? 1 : 0, self = some(60) ? rnd(n) : -1, nil = some(8);
  const pt = () => (o.odd && some(5) ? NaN : some(50) ? c : c + rnd(400) / 2 - 100 + (some(30) ? 0.1 : 0));
  const px = pt(), py = pt(), prec = rnd(2);
  const I = (i) => BUF + 0x3000 + 0x280 * i, ND = (i) => BUF + 0x1000 + 0x10 * i, FR = BUF + 0x800, S = BUF + 0x400;
  return { name: notme ? 'scan notme' : 'scan', entry: va, fld: o.fld || 0,
    regs: () => ({ eax: 0x11, ecx: 0x22, edx: 0x33, ebx: 0x44, ebp: FR, esi: 0x55, edi: o.n === 0 ? 0 : ND(0) }),
    buf: (w, b, fl) => {
      w(COOKIE, 0xBB40E64E); w(CNT, 4); w(SPR, S); w(S, S + 0x20); w(S + 4, S + 0x20); w(S + 8, 0); w(S + 12, o.odd ? S + 0xA0 : S + 0x20);
      w(S + 0x20 + 0x74, 0); w(S + 0xA0 + 0x74, 2);
      if (notme) { w(FR + 8, self >= 0 ? I(self) : 0x5E1F0000); b(FR + 0x1C, nb); w(FR + 0x18, prec); fl(FR + 0xC, px); fl(FR + 0x10, py); }
      else { fl(FR + 8, px); fl(FR + 0xC, py); }
      inst.forEach((v, i) => {
        w(ND(i), i + 1 < n ? ND(i + 1) : nil ? ND(n) : 0); w(ND(i) + 8, I(i));
        b(I(i) + 0x68, v.off); b(I(i) + 0x69, v.mark ? 1 : 0); b(I(i) + 0x64, v.stale ? 1 : 0);
        w(I(i) + 0x88, v.skel ? 0x1000 : 0); w(I(i) + 0x8C, v.spr);
        w(I(i) + 0xE8, v.l); w(I(i) + 0xEC, v.t); w(I(i) + 0xF0, v.r); w(I(i) + 0xF4, v.b);
      });
    } };
}

const KEYS = [88, 89, 90, 91, 92, 93, 94, 95];
const stat = (inst) => KEYS.map((k) => inst.e.delphi_fold_stat(k));
function check(label, off, on, cases, clock, budgets) {
  let bad = 0, cuts = 0;
  const s0 = stat(on);
  for (const c of cases) {
    const a = go(off, c), d = diff(a, go(on, c), clock);
    if (d && bad++ < 2) console.log(`  ${label} ${c.name}: ${d.slice(0, 700)}`);
    if (!d && clock && budgets && a.blocks < 700) {
      for (let k = 1; k <= a.blocks + 1; k++) {
        cuts++;
        const x = diff(go(off, c, k), go(on, c, k), true);
        if (x) { if (bad++ < 2) console.log(`  ${label} ${c.name}, budget ${k} of ${a.blocks}: ${x.slice(0, 700)}`); break; }
      }
    }
  }
  if (bad) fail(`${label}: ${bad} of ${cases.length} cases`);
  return { s: stat(on).map((v, i) => v - s0[i]), cuts };
}
const many = (n, f) => Array.from({ length: n }, f);

async function game(g) {
  const exe = path.join(CAND, g.exe);
  if (!fs.existsSync(exe)) { console.log(`skip ${g.name}: no ${g.exe}`); return 0; }
  const t = text(exe), loops = [];
  for (let i = 0; i + 5 < t.code.length; i++) {
    if (t.code[i] === 0xE8 && i + 5 + t.code.readInt32LE(i + 1) + t.va === g.ev) { const f = evLoop(t, t.va + i); if (f) loops.push(f); }
  }
  if (loops.length !== g.loops) fail(`${g.name}: ${loops.length} event passes, want ${g.loops}`);
  if (!loops.length) return 1;
  for (const f of loops) for (const v of f.outs) t.code[v - t.va] = 0xC3;
  for (const [va, notme] of g.scans || []) { t.code[va + 2 + 4 + u32(t, va + 4) + 2 - t.va] = 0xC3; t.code[va + (notme ? 0x4B : 0x3E) - t.va] = 0xC3; }

  let fallbacks = 0, heads = 0; // the rarer stops are required per runner, not per random batch
  for (const clock of [true, false]) {
    for (const sparse of [false, true]) {
      const off = await instance(t, false, clock), on = await instance(t, true, clock);
      if (sparse) for (const i of [off, on]) if (!(i.sparse = i.e.guest_map_alloc(BUFLEN) >>> 0)) fail('no sparse pages');
      const where = `${g.name} ${clock ? 'branch' : 'default'} clock${sparse ? ' sparse' : ''}`;
      for (const f of loops) {
        const r = check(`${where} ${f.va.toString(16)}`, off, on, many(120, (_, i) => evCase(t, g, f, { hit: [0, 8, 3, 40][i & 3] })), clock, false);
        const q = clock ? check(`${where} ${f.va.toString(16)} budgets`, off, on, many(6, () => evCase(t, g, f)), clock, true) : { cuts: 0 };
        if (!r.s[0]) fail(`${where} ${f.va.toString(16)}: never folded to the end`);
        fallbacks += r.s[1]; heads += r.s[2];
        console.log(`ok? ${where} events ${f.va.toString(16)}: ends=${r.s[0]} fallbacks=${r.s[1]} heads=${r.s[2]} trips=${r.s[3]}, ${q.cuts} budgets`);
      }
      for (const sc of g.scans || []) {
        const r = check(`${where} ${sc[0].toString(16)}`, off, on, many(240, (_, i) => scanCase(t, sc, { odd: i % 3 === 0 })), clock, false);
        const q = clock ? check(`${where} ${sc[0].toString(16)} budgets`, off, on, many(8, () => scanCase(t, sc)), clock, true) : { cuts: 0 };
        if (!r.s[4] || !r.s[5] || !r.s[6]) fail(`${where} ${sc[0].toString(16)}: ends=${r.s[4]} fallbacks=${r.s[5]} heads=${r.s[6]}`);
        console.log(`ok? ${where} scan ${sc[0].toString(16)}: ends=${r.s[4]} fallbacks=${r.s[5]} heads=${r.s[6]} trips=${r.s[7]}, ${q.cuts} budgets`);
      }
      if (stat(off).some((v) => v)) fail(`${g.name}: folded with the fold off`);
      if (!clock || sparse) continue;

      const mix = () => [...loops.flatMap((f) => many(3, () => evCase(t, g, f))), ...(g.scans || []).flatMap((s) => many(3, () => scanCase(t, s)))];
      for (const fld of g.scans ? [1, 7, 8] : []) check(`${g.name} x87 ${fld} in use`, off, on, g.scans.flatMap((s) => many(8, () => scanCase(t, s, { fld }))), clock, false);
      {
        // the uop tier on, hot enough to be compiled: folds on, then off
        for (const fold of [true, false]) {
          const hot = await instance(t, fold, true), cs = mix();
          hot.e.set_uop(1);
          const r = check(`${g.name} uop tier, fold ${fold ? 'on' : 'off'}`, off, hot, many(12, () => cs).flat(), true, false);
          if (fold !== !!(r.s[0] + r.s[2])) fail(`${g.name} uop tier on: ${r.s}`);
        }
      }
      // a code write into a callee, and back: dropped, still right
      const calls = [g.ev + 0x10, rel(t, g.ev + 0x46) + 0xE, ...(g.scans ? [rel(t, g.scans[0][0] + 0x43) + 0x98] : [])];
      for (const at of calls) {
        for (const i of [off, on]) { run(i, POKE, { edx: at }); run(i, POKE, { edx: at }); }
        check(`${g.name} after a code write at ${at.toString(16)}`, off, on, mix(), true, false);
      }
      if (!on.e.delphi_fold_stat(4)) fail(`${g.name}: a code write dropped no group`);
      // a changed lookup (8B C8+.. -> the other MOV form): the pass must not fold
      {
        const x = rel(t, g.ev + 0x36) + 0xE;                     // and edx,ecx: 23 D1 or 21 CA
        if (u8(t, x) !== 0x23) fail(`${g.name}: lookup has ${u8(t, x).toString(16)}`);
        for (const i of [off, on]) { run(i, POKE, { edx: x }); run(i, POKE, { edx: x }); i.mem[i.g2w(x)] = 0x21; i.mem[i.g2w(x) + 1] = 0xCA; run(i, POKE, { edx: x + 0x20 }); run(i, POKE, { edx: x + 0x20 }); }
        const r = check(`${g.name} changed lookup`, off, on, loops.map((f) => evCase(t, g, f)), true, false);
        if (r.s[0] + r.s[1] + r.s[2]) fail(`${g.name}: folded over a changed lookup`);
      }
      const off2 = await instance(t, false, true);
      for (const [mask, keys] of [[0xC7F, [0, 1, 2, 4, 5, 6]], [0x1C7F, [4, 5, 6]], [0x2C7F, [0, 1, 2]]]) {
        const m = await instance(t, true, true, mask);
        const r = check(`${g.name} mask ${mask.toString(16)}`, off2, m, mix(), true, false);
        if (keys.some((k) => r.s[k])) fail(`${g.name} set_gm_fold(${mask.toString(16)}): ${r.s}`);
      }
    }
  }
  if (!fallbacks || !heads) fail(`${g.name}: fallbacks=${fallbacks} heads=${heads}`);
  return 1;
}

(async () => {
  let ran = 0;
  for (const g of GAMES) ran += await game(g);
  if (!ran) { console.log('SKIP no Game Maker: Studio runner present'); return; }
  console.log(fails ? `FAILED ${fails}` : 'PASS');
  process.exitCode = fails ? 1 : 0;
})();
