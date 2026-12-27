#!/usr/bin/env node
'use strict';
// The Delphi System RTTI/LStr helper fold (src/10-helpers-delphi-fold.wat,
// threaded handler 395; on by default, set_delphi_fold(0) = --no-delphi-fold).
//
// Spelunky Classic's own System unit bytes (0x401000..0x407000, plus the
// RValue/RToken typeinfo) are placed at their own VAs in two instances, one
// with the fold off and one with it on; the memory manager's FreeMem pointer
// goes to a stub that zeroes the freed block's refcount word so a free is
// visible. Every call runs in both, and registers, EIP, flags and the whole
// working buffer must agree -- under the branch clock with the blocks each run
// retires too, and under the default clock. Native, partial (native up to the
// free, then the body resumes at its CALL) and fallback counts are checked per
// case, so a case meant to stay native cannot silently fall back (or the
// reverse).
//
// Then: every batch budget from 1 to each call's block count stops on the
// same instruction with the same state; a System.Move whose code differs
// makes _CopyRecord fall back; a body patched before its first decode never
// matches; and a GUEST STORE into the middle of a body -- or of a callee the
// native form includes -- after the fold has run makes the next call run the
// patched guest code (the fold registers every byte it rests on for
// code-write invalidation; its block's page-index cover is only the first
// instruction).
//
// _InitializeRecord / _InitializeArray run over the image's RValue and over
// synthetic RTTI (every kind they take, records of static arrays of records,
// three deep, an empty static array) into a buffer of nonzero junk; System.Move
// runs every size class of the FILD form, and of Game Maker 7's REP MOVSD form
// (from Metrojd, placed at a VA of its own), apart and overlapping both ways.
//
// The GM fold (same handler, ids 10-13 and _FinalizeArray over records,
// set_gm_fold mask): Spelunky Classic's Game Maker 8 runner bytes for the
// variable-list scan (0x4a8a46.., placed as a stub that returns at the loop
// exit), the 2-D and 1-D instance-table reads (0x4aee54..0x4aef21, called at
// their own VAs) and _FinalizeArray over RValue arrays (the 16-Value GML
// argument arrays), each element's release shared, literal, nil, last
// (the guest's record loop resumes at that element) or repeated. And the
// Game Maker 8 collision scans' per-instance loops (ids 15/16, line and point,
// entered at their heads with a frame in the buffer): every skip kind, a
// reject at each of the box tests' four compares (equal ones too, both
// min/max orders), notme on and off, a box hit (the loop stops at its head
// and the guest takes that trip), a nil or out-of-row instance, a NaN shape,
// with the x87 state compared too, one register in use and a full stack.
// And the object-filter instance loop (id 24, 0x55cd98): direct matches,
// matches through the recursive parent test, parents past the object table
// or in a hole, a start mid-list.
//
// Needs test/binaries/candidates/spelunky-classic (skips when absent); the
// REP Move cases need candidates/metrojd/metrojd_gm7.exe.

const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const bench = require(path.join(ROOT, 'tools', 'bench-loops.js'));
const EXE = path.join(ROOT, 'test/binaries/candidates/spelunky-classic/extracted/Spelunky.exe');

let fails = 0;
const fail = (m) => { fails++; console.log('FAIL ' + m); };

function peImage(file) {
  const buf = fs.readFileSync(file);
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const pe = dv.getUint32(0x3c, true), n = dv.getUint16(pe + 6, true), opt = dv.getUint16(pe + 20, true);
  const base = dv.getUint32(pe + 52, true);
  const secs = [];
  for (let i = 0; i < n; i++) {
    const s = pe + 24 + opt + i * 40;
    secs.push({ va: base + dv.getUint32(s + 12, true), vs: dv.getUint32(s + 8, true),
      raw: dv.getUint32(s + 20, true), rs: dv.getUint32(s + 16, true) });
  }
  return (va, len) => {
    const out = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      const s = secs.find((x) => va + i >= x.va && va + i < x.va + x.vs);
      const off = s ? va + i - s.va : -1;
      out[i] = s && off < s.rs ? buf[s.raw + off] : 0;
    }
    return out;
  };
}

const REGS = ['eax', 'ecx', 'edx', 'ebx', 'esp', 'ebp', 'esi', 'edi'];
const BUF = 0x00a00000, STACK = 0x00900000, STUB = 0x00980000, POKE = STUB + 0x40;
const RVALUE = 0x5436f4, RTOKEN = 0x543710, ANSI = 0x4010d0;
const H = { clr: 0x405934, asg: 0x405988, frec: 0x4064e8, farr: 0x406534, crec: 0x40674c };
const MOVE = 0x4030a8;
// _InitializeRecord / _InitializeArray
const IR = 0x406418, IA = 0x406448;
const REPMV = STUB + 0x100, DFSTUB = STUB + 0x80;
const MJ = path.join(ROOT, 'test/binaries/candidates/metrojd/metrojd_gm7.exe');
// GM fold: the var scan as a stub (dec esi; cmp esi,0; jl X; the loop; X: ret),
// and the instance-table reads at their own VAs
const VSCAN = STUB + 0x200, VSCAN_HEAD = VSCAN + 6;
const I2W = 0x4aeee0, I2B = 0x4aee7c, I1 = 0x4aee54;
const REP_BODY = fs.existsSync(MJ) ? peImage(MJ)(0x402a90, 0x40) : null;
// GM fold collision scans (Game Maker 8): the line and point loops' heads,
// their exits, the box tests; stubs that load the x87 stack first
const LL = 0x4e3faf, LP = 0x4e396b, LL_OUT = 0x4e40e4, LP_OUT = 0x4e3a84, LTEST = 0x4aceec, PTEST = 0x4ac734;
// GM fold object-filter loop (Game Maker 8, 0x55cd98): its exit JMP target
// (a RET here), the instance read, the parent test and its two helpers
const OFL = 0x55cd98, OFL_OUT = 0x55ce26, OPAR = 0x4b03c0;
const FLD1 = STUB + 0x300, FLD8 = STUB + 0x310, FNINIT = STUB + 0x330;
const FPU_FILE = require(path.join(ROOT, 'lib', 'region-map.generated.js')).REGIONS.FPU_FILE.base;
const le32 = (v) => [v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF];
// delphi_fold_stat keys
const NATIVE = 0, FALLBACK = 1, PARTIAL = 2, SMC_DROPS = 4;

async function delphiInstance(img, on, branchClock, gmMask, wasmPath) {
  const inst = await bench.newInstance(wasmPath);
  const { e, mem, g2w } = inst;
  for (const [va, len] of [[0x401000, 0x6000], [0x5436e0, 0x80], [0x589720, 0x20], [0x4aee40, 0x100],
    [0x4ac000, 0x3000], [0x4e3800, 0x900], [0x4afc00, 0x800], [0x55cd80, 0xC0]]) mem.set(img(va, len), g2w(va));
  mem[g2w(OFL_OUT)] = 0xC3;
  // the collision scans' exits (the loop's fallthrough and the hit both
  // JMP there): a RET
  mem[g2w(LL_OUT)] = 0xC3; mem[g2w(LP_OUT)] = 0xC3;
  // fld1 once / eight times, then ret: x87 stack state before a scan
  mem.set([0xD9, 0xE8, 0xC3], g2w(FLD1));
  mem.set([...Array(8).fill([0xD9, 0xE8]).flat(), 0xC3], g2w(FLD8));
  mem.set([0xDB, 0xE3, 0xC3], g2w(FNINIT));
  mem.set([...img(0x4a8a46, 0x1B), 0xC3], g2w(VSCAN));
  // the collision-event pass; its box test's precise path: xor eax,eax; ret
  mem.set(img(0x539b00, 0x400), g2w(0x539b00));
  mem.set([0x31, 0xC0, 0xC3], g2w(0x4a6458));
  // FreeMem stub: [eax-8] (the AnsiString refcount word) = 0xDEAD, eax = 0
  mem.set([0xC7, 0x40, 0xF8, 0xAD, 0xDE, 0, 0, 0x31, 0xC0, 0xC3], g2w(STUB));
  // poke stub: xor byte [edx], 1 ; ret -- a guest store, so it goes through
  // the code-write path a self-modifying program would
  mem.set([0x80, 0x32, 0x01, 0xC3], g2w(POKE));
  new DataView(e.memory.buffer).setUint32(g2w(0x589730), STUB, true);
  // Game Maker 7's REP MOVSD System.Move, from Metrojd, at a VA of its own
  // (it is matched by its bytes); and `std; call it; cld; ret`
  if (REP_BODY) {
    mem.set(REP_BODY, g2w(REPMV));
    mem.set([0xFD, 0xE8, ...le32(REPMV - (DFSTUB + 6)), 0xFC, 0xC3], g2w(DFSTUB));
  }
  e.set_uop(0);
  e.set_delphi_fold(on ? 1 : 0);
  if (gmMask !== undefined) e.set_gm_fold(gmMask);
  if (e.get_delphi_fold() !== (on ? 1 : 0)) fail('set_delphi_fold did not take');
  e.set_branch_clock(branchClock ? 1 : 0);
  return inst;
}

function layoutBuf(inst, spec) {
  const { mem, g2w } = inst;
  mem.fill(0, g2w(BUF), g2w(BUF) + 0x2000);
  const dv = new DataView(inst.e.memory.buffer);
  const w = (ga, v) => dv.setUint32(g2w(ga), v >>> 0, true);
  const b = (ga, v) => { mem[g2w(ga)] = v & 0xFF; };
  spec(w, b);
}

function call(inst, entry, regs) {
  const { e } = inst;
  for (const r of ['eax', 'ecx', 'edx', 'ebx', 'ebp', 'esi', 'edi']) e['set_' + r]((regs[r] || 0) >>> 0);
  e.set_esp(STACK);
  new DataView(e.memory.buffer).setUint32(inst.g2w(STACK), 0, true);
  e.set_eip(entry);
  let ok = false, blocks = 0;
  for (let i = 0; i < 4096 && !ok; i++) { e.run(0x7FFFFFFF); blocks += e.get_last_run_blocks(); ok = e.get_eip() === 0; }
  const out = { ok, blocks, eip: e.get_eip() >>> 0, flags: e.uop_flags() };
  for (const r of REGS) out[r] = e['get_' + r]() >>> 0;
  out.mem = Buffer.from(inst.mem.subarray(inst.g2w(BUF), inst.g2w(BUF) + 0x2000)).toString('base64');
  out.fpu = fpuState(inst);
  return out;
}
// TOP, the status and tag words, the eight registers and their raw shadows
const fpuState = (inst) => [inst.e.get_fpu_top(), inst.e.get_fpu_sw(), inst.e.get_fpu_tags(),
  Buffer.from(inst.mem.subarray(FPU_FILE, FPU_FILE + 0x80)).toString('base64')].join(',');
const poke = (inst, ga) => call(inst, POKE, { edx: ga });
// a clean x87 (FNINIT, and the register file zeroed) for the cases that
// compare it
const resetFpu = (inst) => { call(inst, FNINIT, {}); inst.mem.fill(0, FPU_FILE, FPU_FILE + 0x80); };

const str = (w, ga, rc, text) => {
  w(ga, rc); w(ga + 4, text.length);
  for (let i = 0; i < text.length; i += 4) {
    let v = 0;
    for (let k = 0; k < 4 && i + k < text.length; k++) v |= text.charCodeAt(i + k) << (8 * k);
    w(ga + 8 + i, v);
  }
  return ga + 8;
};

// RValue: {kind:i32, real:f64, string at +0x10, pad} size 0x18
const CASES = [
  { name: 'LStrClr shared', entry: H.clr, want: 'n',
    buf: (w) => { w(BUF, str(w, BUF + 0x100, 2, 'abc')); }, regs: { eax: BUF } },
  { name: 'LStrClr nil', entry: H.clr, want: 'n', buf: () => {}, regs: { eax: BUF } },
  { name: 'LStrClr literal', entry: H.clr, want: 'n',
    buf: (w) => { w(BUF, str(w, BUF + 0x100, -1, 'lit')); }, regs: { eax: BUF } },
  { name: 'LStrClr last ref', entry: H.clr, want: 'p',
    buf: (w) => { w(BUF, str(w, BUF + 0x100, 1, 'abc')); }, regs: { eax: BUF } },
  { name: 'LStrAsg shared', entry: H.asg, want: 'n',
    buf: (w) => { w(BUF, str(w, BUF + 0x100, 3, 'old')); w(BUF + 4, str(w, BUF + 0x200, 2, 'new!')); },
    regs: { eax: BUF, edx: BUF + 0x208 } },
  { name: 'LStrAsg nil dest', entry: H.asg, want: 'n',
    buf: (w) => { str(w, BUF + 0x200, 1, 'new'); }, regs: { eax: BUF, edx: BUF + 0x208 } },
  { name: 'LStrAsg nil src', entry: H.asg, want: 'n',
    buf: (w) => { w(BUF, str(w, BUF + 0x100, 2, 'old')); }, regs: { eax: BUF, edx: 0 } },
  { name: 'LStrAsg same', entry: H.asg, want: 'n',
    buf: (w) => { w(BUF, str(w, BUF + 0x100, 2, 'xy')); }, regs: { eax: BUF, edx: BUF + 0x108 } },
  { name: 'LStrAsg both nil', entry: H.asg, want: 'n', buf: () => {}, regs: { eax: BUF, edx: 0 } },
  { name: 'LStrAsg literal src', entry: H.asg, want: 'f',
    buf: (w) => { w(BUF, str(w, BUF + 0x100, 2, 'old')); str(w, BUF + 0x200, -1, 'lit'); },
    regs: { eax: BUF, edx: BUF + 0x208 } },
  { name: 'LStrAsg frees old', entry: H.asg, want: 'p',
    buf: (w) => { w(BUF, str(w, BUF + 0x100, 1, 'old')); str(w, BUF + 0x200, 1, 'new'); },
    regs: { eax: BUF, edx: BUF + 0x208 } },
  { name: 'LStrAsg frees old, nil src', entry: H.asg, want: 'p',
    buf: (w) => { w(BUF, str(w, BUF + 0x100, 1, 'old')); }, regs: { eax: BUF, edx: 0 } },
  { name: 'LStrAsg unaligned slot', entry: H.asg, want: 'f',
    buf: (w) => { str(w, BUF + 0x200, 2, 'new'); }, regs: { eax: BUF + 2, edx: BUF + 0x208 } },
  { name: 'FinalizeArray 0', entry: H.farr, want: 'n', buf: () => {}, regs: { eax: BUF, edx: ANSI, ecx: 0 } },
  { name: 'FinalizeArray 1 str', entry: H.farr, want: 'n',
    buf: (w) => { w(BUF, str(w, BUF + 0x100, 5, 's')); }, regs: { eax: BUF, edx: ANSI, ecx: 1 } },
  { name: 'FinalizeArray 1 str last', entry: H.farr, want: 'p',
    buf: (w) => { w(BUF, str(w, BUF + 0x100, 1, 's')); }, regs: { eax: BUF, edx: ANSI, ecx: 1 } },
  { name: 'FinalizeArray 3 str', entry: H.farr, want: 'f',
    buf: (w) => { w(BUF, str(w, BUF + 0x100, 5, 's')); }, regs: { eax: BUF, edx: ANSI, ecx: 3 } },
  { name: 'FinalizeRecord RValue', entry: H.frec, want: 'n',
    buf: (w) => { w(BUF, 1); w(BUF + 0x10, str(w, BUF + 0x100, 4, 'rv')); }, regs: { eax: BUF, edx: RVALUE } },
  { name: 'FinalizeRecord RValue nil', entry: H.frec, want: 'n',
    buf: (w) => { w(BUF, 1); }, regs: { eax: BUF, edx: RVALUE } },
  { name: 'FinalizeRecord RValue last', entry: H.frec, want: 'p',
    buf: (w) => { w(BUF, 1); w(BUF + 0x10, str(w, BUF + 0x100, 1, 'rv')); }, regs: { eax: BUF, edx: RVALUE } },
  { name: 'FinalizeRecord RToken', entry: H.frec, want: 'f',
    buf: (w) => { w(BUF + 0x20, str(w, BUF + 0x100, 4, 'tk')); }, regs: { eax: BUF, edx: RTOKEN } },
  { name: 'CopyRecord RValue', entry: H.crec, want: 'n',
    buf: (w) => {
      for (let k = 0; k < 6; k++) { w(BUF + k * 4, 0x11111111 * (k + 1)); w(BUF + 0x40 + k * 4, 0x0A0B0C00 + k); }
      w(BUF + 0x10, str(w, BUF + 0x100, 2, 'dst')); w(BUF + 0x50, str(w, BUF + 0x200, 3, 'src'));
    }, regs: { eax: BUF, edx: BUF + 0x40, ecx: RVALUE } },
  { name: 'CopyRecord RValue nil src', entry: H.crec, want: 'n',
    buf: (w) => { w(BUF + 0x10, str(w, BUF + 0x100, 2, 'dst')); w(BUF + 0x40, 7); },
    regs: { eax: BUF, edx: BUF + 0x40, ecx: RVALUE } },
  { name: 'CopyRecord RValue frees', entry: H.crec, want: 'f',
    buf: (w) => { w(BUF + 0x10, str(w, BUF + 0x100, 1, 'dst')); w(BUF + 0x50, str(w, BUF + 0x200, 3, 'src')); },
    regs: { eax: BUF, edx: BUF + 0x40, ecx: RVALUE } },
  { name: 'CopyRecord RValue overlap', entry: H.crec, want: 'f',
    buf: (w) => { w(BUF + 0x18, str(w, BUF + 0x200, 3, 'src')); },
    regs: { eax: BUF, edx: BUF + 0x8, ecx: RVALUE } },
  { name: 'CopyRecord RToken', entry: H.crec, want: 'f',
    buf: (w) => { w(BUF + 0x60, str(w, BUF + 0x200, 3, 'src')); },
    regs: { eax: BUF, edx: BUF + 0x40, ecx: RTOKEN } },
];

// Synthetic RTTI at TI (inside the compared buffer, outside every zeroed
// span): [kind, L, name(L)] then, from +2+L, the kind's data. Record (0x0E):
// size, field count, {PPTypeInfo, offset} per field. Static array (0x0D):
// element stride, count, PPTypeInfo. Each typeinfo X has a PPTypeInfo cell.
const TI = BUF + 0x1800;
const T = { ansi: ANSI };
const PP = {};
function rtti(w, b) {
  let at = TI;
  const cell = (name, ti) => { PP[name] = at; w(at, ti); at += 4; };
  const head = (name, kind, label) => {
    at = (at + 3) & ~3;
    T[name] = at; b(at, kind); b(at + 1, label.length);
    for (let i = 0; i < label.length; i++) b(at + 2 + i, label.charCodeAt(i));
    at += 2 + label.length;
    return at;
  };
  const rec = (name, size, fields) => {
    const d = head(name, 0x0E, name.toUpperCase());
    w(d, size); w(d + 4, fields.length);
    fields.forEach(([t, off], i) => { w(d + 8 + 8 * i, PP[t]); w(d + 12 + 8 * i, off); });
    at = d + 8 + 8 * fields.length;
    cell(name, T[name]);
  };
  const arr = (name, stride, count, el) => {
    const d = head(name, 0x0D, name);
    w(d, stride); w(d + 4, count); w(d + 8, PP[el]);
    at = d + 12;
    cell(name, T[name]);
  };
  const leaf = (name, kind) => { head(name, kind, name); cell(name, T[name]); };
  cell('ansi', ANSI);
  leaf('wstr', 0x0B); leaf('var', 0x0C); leaf('intf', 0x0F); leaf('dyn', 0x11);
  rec('r1', 0x10, [['ansi', 4], ['ansi', 0xC]]);
  arr('a1', 0x20, 2, 'r1');                       // two r1 per element
  arr('a0', 0x08, 0, 'ansi');                     // an empty static array
  rec('r2', 0x60, [['ansi', 0], ['a1', 8], ['var', 0x28], ['intf', 0x38], ['wstr', 0x3C], ['dyn', 0x40], ['a0', 0x44]]);
  arr('a2', 0x60, 2, 'r2');                       // array of records of arrays of records
  rec('value', 24, [['ansi', 16]]);
  rec('small', 12, [['ansi', 4]]);
  rec('r3', 0xC8, [['a2', 0], ['ansi', 0xC4]]);
}
rtti(() => {}, () => {});   // T/PP addresses only
// the buffer the Init cases zero: every byte nonzero first
const junk = (w, b) => { for (let k = 0; k < 0x400; k += 4) w(BUF + k, 0x5A000000 + k); rtti(w, b); };
const INIT = [
  ['InitRecord RValue', IR, { edx: RVALUE }, 'n'],
  ['InitRecord r1', IR, { edx: T.r1 }, 'n'],
  ['InitRecord r2 (all kinds, nested)', IR, { edx: T.r2 }, 'n'],
  ['InitRecord r3 (3 deep)', IR, { edx: T.r3 }, 'n'],
  ['InitArray ansi 0', IA, { edx: ANSI, ecx: 0 }, 'n'],
  ['InitArray ansi 1', IA, { edx: ANSI, ecx: 1 }, 'n'],
  ['InitArray ansi 7', IA, { edx: ANSI, ecx: 7 }, 'n'],
  ['InitArray ansi -1', IA, { edx: ANSI, ecx: -1 }, 'f'],
  ['InitArray wstr 2', IA, { edx: T.wstr, ecx: 2 }, 'n'],
  ['InitArray variant 3', IA, { edx: T.var, ecx: 3 }, 'n'],
  ['InitArray intf 1', IA, { edx: T.intf, ecx: 1 }, 'n'],
  ['InitArray dynarray 4', IA, { edx: T.dyn, ecx: 4 }, 'n'],
  ['InitArray RValue 16', IA, { edx: RVALUE, ecx: 16 }, 'n'],
  ['InitArray small 7', IA, { edx: T.small, ecx: 7 }, 'n'],
  ['InitArray RValue 3', IA, { edx: RVALUE, ecx: 3 }, 'n'],
  ['InitArray r2 2', IA, { edx: T.r2, ecx: 2 }, 'n'],
  ['InitArray a1 3 (static, nested)', IA, { edx: T.a1, ecx: 3 }, 'n'],
  ['InitArray a0 2 (empty elements)', IA, { edx: T.a0, ecx: 2 }, 'n'],
];
// (A kind the bodies do not take, or a record with no managed field, runs
// the guest's RunError path / a do-while over garbage: declined natively,
// not exercised here.)
for (const [name, entry, regs, want] of INIT) CASES.push({ name, entry, want, buf: junk, regs: { eax: BUF + 0x10, ...regs } });
// a typeinfo inside the span it would zero: the guest body re-reads it
CASES.push({ name: 'InitArray zeroes its typeinfo', entry: IA, want: 'f',
  buf: (w, b) => { junk(w, b); b(BUF + 0x18, 0x0A); b(BUF + 0x19, 0); }, regs: { eax: BUF + 0x10, edx: BUF + 0x18, ecx: 4 } });

// System.Move(eax = src, edx = dst, ecx = n): every size class of both
// forms, forward, backward and overlapping both ways, odd alignments.
const pattern = (w) => { for (let k = 0; k < 0x800; k += 4) w(BUF + k, (0x01020304 * (k + 1)) ^ 0xA5C3E10F); };
const MOVES = [];
for (const n of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 15, 16, 17, 24, 25, 32, 33, 40, 64, 100, 257]) {
  MOVES.push([`${n} apart`, 0x100, 0x500 + (n & 3), n]);
}
for (const n of [3, 8, 12, 20, 40, 100, 257]) {
  MOVES.push([`${n} dst=src-3`, 0x203, 0x200, n]);
  MOVES.push([`${n} dst=src+5`, 0x200, 0x205, n]);
  MOVES.push([`${n} dst=src+9`, 0x201, 0x20A, n]);
}
MOVES.push(['40 dst<src far', 0x600, 0x101, 40], ['0 same', 0x100, 0x100, 0], ['50 same', 0x100, 0x100, 50]);
for (const [label, s, d, n] of MOVES) {
  CASES.push({ name: `Move ${label}`, entry: MOVE, want: 'n', buf: pattern, regs: { eax: BUF + s, edx: BUF + d, ecx: n } });
  if (REP_BODY) CASES.push({ name: `REP Move ${label}`, entry: REPMV, want: 'n', buf: pattern, regs: { eax: BUF + s, edx: BUF + d, ecx: n } });
}
CASES.push({ name: 'Move -1', entry: MOVE, want: 'n', buf: pattern, regs: { eax: BUF, edx: BUF + 0x100, ecx: -1 } });
if (REP_BODY) {
  CASES.push({ name: 'REP Move -1', entry: REPMV, want: 'f', buf: pattern, regs: { eax: BUF, edx: BUF + 0x100, ecx: -1 } });
  CASES.push({ name: 'REP Move under DF=1', entry: DFSTUB, want: 'f', buf: pattern, regs: { eax: BUF + 0x300, edx: BUF + 0x100, ecx: 8 } });
}

// ---- GM fold cases ----
// Var list at BUF: [+4] rows, [+8] count; rows of 40 bytes, id at +0. The
// stub enters with esi = count, eax = list, edx = id, ecx = -1.
const vlist = (base, ids) => (w) => {
  w(BUF + 4, base); w(BUF + 8, ids.length);
  ids.forEach((id, i) => { w(base + 40 * i, id); w(base + 40 * i + 8, 0x1000 + i); });
};
const ids = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const VS = [
  ['varscan hit middle', ids(50, (i) => 100000 + i), 100020, BUF + 0x100],
  ['varscan hit duplicate (last wins)', ids(50, (i) => (i === 5 || i === 30 ? 777 : 100000 + i)), 777, BUF + 0x100],
  ['varscan hit top row', ids(50, (i) => 100000 + i), 100049, BUF + 0x100],
  ['varscan hit row 0', ids(150, (i) => 100000 + i), 100000, BUF + 0x100],
  ['varscan miss', ids(150, (i) => 100000 + i), 5, BUF + 0x100],
  ['varscan one row hit', [42], 42, BUF + 0x100],
  ['varscan one row miss', [42], 43, BUF + 0x100],
  ['varscan row id straddles a page', ids(30, (i) => 100000 + i), 100003, BUF + 0xFFD - 40 * 10],
  ['varscan miss across pages', ids(60, (i) => 100000 + i), 9, BUF + 0xFFD - 40 * 10],
];
for (const [name, list, id, base] of VS) {
  CASES.push({ name, entry: VSCAN, want: 'n', buf: vlist(base, list), regs: { eax: BUF, edx: id, ecx: -1, esi: list.length } });
}
CASES.push({ name: 'varscan empty list', entry: VSCAN, want: '-', buf: vlist(BUF + 0x100, []), regs: { eax: BUF, edx: 1, ecx: -1, esi: 0 } });
// Instance table at BUF: 2-D counts A = [+C], rows B = [+D] (C/D 0x84/0x80
// or 0x7C/0x78); A is a dynarray (length at A-4) of per-row counts.
const itab = (C, D, nil) => (w) => {
  const A = BUF + 0x208, B = BUF + 0x300;
  if (!nil) { w(BUF + C, A); w(A - 4, 3); }
  w(BUF + D, B);
  [2, 0, 4].forEach((c, i) => { w(A + 4 * i, c); w(B + 4 * i, BUF + 0x400 + 0x40 * i); });
  for (let k = 0; k < 0x30; k += 4) w(BUF + 0x400 + k * 4, 0xC0DE0000 + k);
};
for (const [label, entry, C, D] of [['inst2w', I2W, 0x84, 0x80], ['inst2b', I2B, 0x7C, 0x78], ['inst1', I1, 0x7C, 0x78]]) {
  const two = entry !== I1;
  const pts = two ? [[-1, 0], [3, 0], [7, 1], [0, -1], [0, 2], [1, 0], [0, 1], [2, 3], [2, 0]] : [[-1, 0], [3, 0], [0, 0], [2, 0]];
  for (const [i, j] of pts) CASES.push({ name: `${label} [${i}][${j}]`, entry, want: 'n', buf: itab(C, D), regs: { eax: BUF, edx: i, ecx: j } });
  CASES.push({ name: `${label} nil table`, entry, want: 'n', buf: itab(C, D, true), regs: { eax: BUF, edx: 0, ecx: 0 } });
}
// _FinalizeArray over RValue (0x18 bytes, string at +0x10): per element a
// release kind -- null nil, 's' shared (rc 3), 'l' literal, 'f' last ref (rc
// 1), 'd' rc 2, or a number naming an earlier element whose string it repeats.
const rvals = (spec) => (w) => {
  const at = [];
  spec.forEach((k, i) => {
    w(BUF + 0x18 * i, 1); w(BUF + 0x18 * i + 8, 0x3FF00000 + i);
    let p = 0;
    if (k === 's') p = str(w, BUF + 0x1000 + 0x20 * i, 3, 'sh' + i);
    if (k === 'l') p = str(w, BUF + 0x1000 + 0x20 * i, -1, 'lt' + i);
    if (k === 'f') p = str(w, BUF + 0x1000 + 0x20 * i, 1, 'fr' + i);
    if (k === 'd') p = str(w, BUF + 0x1000 + 0x20 * i, 2, 'du' + i);
    if (typeof k === 'number') p = at[k];
    at.push(p);
    w(BUF + 0x18 * i + 0x10, p);
  });
};
const sixteen = (f) => Array.from({ length: 16 }, (_, i) => f(i));
for (const [name, spec, want] of [
  ['FinalizeArray RValue x16 nil', sixteen(() => null), 'n'],
  ['FinalizeArray RValue x16 mixed', sixteen((i) => ['s', null, 'l', null][i & 3]), 'n'],
  ['FinalizeArray RValue x16 one string 16 times', sixteen((i) => (i ? 0 : 's')), 'p'],
  ['FinalizeArray RValue x1', ['s'], 'n'],
  ['FinalizeArray RValue x16 last ref at 5', sixteen((i) => (i === 5 ? 'f' : i & 1 ? 's' : null)), 'p'],
  ['FinalizeArray RValue x16 last ref at 15', sixteen((i) => (i === 15 ? 'f' : null)), 'p'],
  ['FinalizeArray RValue last ref at 0', ['f', 's', null], 'f'],
  ['FinalizeArray RValue repeated rc 2', [null, 's', 'd', 2, null], 'p'],
  ['FinalizeArray RValue repeated rc 3 and a literal', ['s', null, 0, 'l', 3], 'n'],
  ['FinalizeArray RValue x100 nil', Array.from({ length: 100 }, () => null), 'n'],
]) CASES.push({ name, entry: H.farr, want, buf: rvals(spec), regs: { eax: BUF, edx: RVALUE, ecx: spec.length } });
CASES.push({ name: 'FinalizeArray RToken x2', entry: H.farr, want: 'f',
  buf: (w) => { w(BUF + 0x20, str(w, BUF + 0x1000, 4, 'tk')); }, regs: { eax: BUF, edx: RTOKEN, ecx: 2 } });

// The collision scans (Game Maker 8 line / point), entered at the loop head
// with EDI = object 1, EBX = first instance, ESI = instances left, EBP = a
// frame in BUF: [ebp+8] notme, [ebp+0xC..] the shape's doubles A B (C D),
// [ebp-4] self, [ebp-5] precise. Instance table: [[0x58fac4]] = OBJ, rows at
// [OBJ+0x80], per-row counts (a dynarray) at [OBJ+0x84]; instances 0x120
// apart with the bbox at +0xB8 +0xBC +0xC0 +0xC4 (l t r b) and the
// deactivated byte at +0x108. The exits RET.
const FR = BUF + 0x800, OBJ = BUF + 0x40, INST = (j) => BUF + 0x1000 + 0x120 * j;
const f64w = (w, ga, v) => {
  const d = new DataView(new ArrayBuffer(8)); d.setFloat64(0, v, true);
  w(ga, d.getUint32(0, true)); w(ga + 4, d.getUint32(4, true));
};
const collBuf = ({ nb = 1, self = -1, prec = 0, shape, inst, rowc, nil = [] }) => (w, b) => {
  w(0x58fac4, BUF + 0x10); w(BUF + 0x10, OBJ);
  const A = BUF + 0x108, R = BUF + 0x180, ROW = BUF + 0x200;
  w(OBJ + 0x84, A); w(A - 4, 3); w(A + 4, rowc === undefined ? inst.length : rowc);
  w(OBJ + 0x80, R); w(R + 4, ROW);
  inst.forEach(([l, t, r, bt, off], j) => {
    const p = INST(j);
    w(ROW + 4 * j, nil.includes(j) ? 0 : p);
    w(p + 0xB8, l); w(p + 0xBC, t); w(p + 0xC0, r); w(p + 0xC4, bt); b(p + 0x108, off ? 1 : 0);
  });
  b(FR + 8, nb); b(FR - 5, prec); w(FR - 4, self >= 0 ? INST(self) : 0x5E1F0000);
  shape.forEach((v, k) => f64w(w, FR + 0xC + 8 * k, v));
};
// line shape 1: B=100 < D=150, A=50 > C=20 (min/max: no JMP, JMP, JMP, no
// JMP); shape 2 the other way round. Instances [l, t, r, b, deactivated]
// rejected at each of the four compares (and on an equal one), a box hit
// (the line clip then runs in the guest), deactivated.
const LS1 = [50, 100, 20, 150], LS2 = [20, 150, 50, 100];
const LI = { s1: [0, 0, 50, 0], s1eq: [0, 0, 99, 0], s2: [160, 0, 200, 0], s3: [120, 0, 200, 10],
  s4: [120, 60, 200, 100], hit: [120, 30, 200, 100], off: [0, 0, 50, 0, 1] };
const LI2 = { s1: [0, 0, 50, 0], s2: [160, 0, 200, 0], s3: [120, 0, 200, 10], s4: [120, 60, 200, 100], hit: [120, 30, 200, 100] };
// point shape A=50, B=100; c0+1 and b8 against B, c4+1 and bc against A
const PS = [50, 100];
const PI = { s1: [0, 0, 50, 0], s1eq: [0, 0, 99, 0], s2: [101, 0, 200, 0], s3: [90, 0, 200, 10], s4: [90, 60, 200, 100],
  hit: [90, 30, 200, 100], off: [90, 30, 200, 100, 1] };
const coll = (name, entry, want, o, regs = {}) => CASES.push({ name, entry, want, fpu: true, buf: collBuf(o),
  regs: { edi: 1, ebx: 0, esi: o.rem === undefined ? o.inst.length : o.rem, ebp: FR, ...regs } });
const pick = (T, ks) => ks.map((k) => T[k]);
const MIX = ['s1', 's2', 'self', 's3', 's4', 'off', 's1eq', 's2'];
const mix = (T) => MIX.map((k) => (k === 'self' ? T.s1 : T[k]));
coll('line scan mixed, notme', LL, 'n', { shape: LS1, inst: mix(LI), self: 2 });
coll('line scan mixed, notme off', LL, 'n', { shape: LS1, inst: mix(LI), self: 2, nb: 0 });
coll('line scan shape 2', LL, 'n', { shape: LS2, inst: pick(LI2, ['s1', 's2', 's3', 's4', 's4', 's1']) });
coll('line scan shape 2, notme off', LL, 'n', { shape: LS2, inst: pick(LI2, ['s4', 's3', 's2', 's1']), nb: 0 });
coll('line scan one instance', LL, 'n', { shape: LS1, inst: [LI.s3] });
coll('line scan ends on self', LL, 'n', { shape: LS1, inst: pick(LI, ['s1', 's2']), self: 1 });
coll('line scan from instance 2', LL, 'n', { shape: LS1, inst: pick(LI, ['s1', 's1', 's2', 's3', 's4']), rem: 3 }, { ebx: 2 });
coll('line scan box hit in the middle', LL, 'm', { shape: LS1, inst: pick(LI, ['s1', 's2', 'hit', 's3']) });
coll('line scan box hit first', LL, 'f', { shape: LS1, inst: pick(LI, ['hit', 's1']) });
coll('line scan NaN shape', LL, 'f', { shape: [50, NaN, 20, 150], inst: pick(LI, ['s1', 's2']) });
coll('line scan nil instance', LL, 'm', { shape: LS1, inst: pick(LI, ['s1', 's2', 's3']), nil: [1] });
coll('line scan past the row', LL, 'm', { shape: LS1, inst: pick(LI, ['s1', 's2', 's3']), rowc: 2 });
coll('point scan mixed, notme', LP, 'n', { shape: PS, inst: mix(PI), self: 2 });
coll('point scan mixed, notme off', LP, 'n', { shape: PS, inst: mix(PI), self: 2, nb: 0 });
coll('point scan each compare', LP, 'n', { shape: PS, inst: pick(PI, ['s4', 's3', 's2', 's1', 's1eq']) });
coll('point scan hit in the middle', LP, 'm', { shape: PS, inst: pick(PI, ['s1', 's3', 'hit', 's2']) });
coll('point scan hit first', LP, 'f', { shape: PS, inst: pick(PI, ['hit', 's2']) });
coll('point scan deactivated hit', LP, 'n', { shape: PS, inst: pick(PI, ['off', 's2']) });
coll('point scan NaN shape', LP, 'f', { shape: [NaN, 100], inst: pick(PI, ['s1']) });

// The collision-event pass (0x539bb4), called from its start: the pair count
// [[0x58fc00]], the pair list [[0x58f550]] (a, b; 8 bytes each), the
// instance table [[0x58fac4]] = OBJ with per-object counts (a dynarray) at
// [OBJ+0x7C] and rows at [OBJ+0x78]. Its loop heads are entered on their back
// edges. The box test's precise path calls 0x4a6458, stubbed `xor eax,eax;
// ret` (no sprite: the test fails, no event fires).
const CEV = 0x539bb4, CTEST = 0x4ad1a0, CPREC = 0x4a6458;
const cevBuf = ({ objs, pairs, insts, nil = [] }) => (w, b) => {
  w(0x58fc00, BUF + 0x20); w(BUF + 0x20, pairs.length);
  w(0x58f550, BUF + 0x28); w(BUF + 0x28, BUF + 0x600);
  pairs.forEach(([pa, pb], k) => { w(BUF + 0x600 + 8 * k, pa); w(BUF + 0x604 + 8 * k, pb); });
  w(0x58fac4, BUF + 0x10); w(BUF + 0x10, OBJ);
  const CT = BUF + 0x108, RT = BUF + 0x180;
  w(OBJ + 0x7C, CT); w(CT - 4, objs.length); w(OBJ + 0x78, RT);
  objs.forEach((list, x) => {
    const row = BUF + 0x200 + 0x40 * x;
    w(CT + 4 * x, list.length); w(RT + 4 * x, row);
    list.forEach((j, k) => w(row + 4 * k, nil.includes(j) ? 0 : INST(j)));
  });
  insts.forEach(([l, t, r, bt, off], j) => {
    const p = INST(j);
    w(p + 0xB8, l); w(p + 0xBC, t); w(p + 0xC0, r); w(p + 0xC4, bt); b(p + 0x108, off ? 1 : 0);
  });
};
// object 0: four boxes rejected against each other at compares 1-3 (and
// itself at 5); object 1: one rejected at 4 against instance 0, one
// deactivated overlapping it (7, and skipped as A); object 2 empty; object
// 3 one box overlapping instance 0 (a box hit: the precise test, the guest's)
const CI = [[0, 0, 10, 10], [20, 0, 30, 10], [0, 20, 10, 30], [-30, -30, -20, -20],
  [0, -30, 10, -20], [5, 5, 15, 15, 1], [5, 5, 15, 15]];
const COBJ = [[0, 1, 2, 3], [4, 5], [], [6]];
// delphi_fold_stat keys: run to the exit / fallen back / stopped at a head,
// by the head entered (outer, middle, inner)
const CEV_KEYS = [[49, 50, 51], [59, 60, 61], [69, 70, 71]];
const cev = (name, want, o) => CASES.push({ name, entry: CEV, want, keys: CEV_KEYS,
  buf: cevBuf({ objs: COBJ, insts: CI, ...o }), regs: {} });
cev('event pass mixed', 'n', { pairs: [[0, 1], [0, 0], [1, 0], [2, 0], [0, 2], [1, 1]] });
cev('event pass same object', 'n', { pairs: [[0, 0]] });
cev('event pass object out of range', 'n', { pairs: [[0, 1], [-1, 0], [7, 0], [0, -1], [0, 9], [1, 0]] });
cev('event pass deactivated first', 'n', { pairs: [[1, 0], [1, 1], [0, 1]] });
cev('event pass box hit in the middle', 'm', { pairs: [[0, 1], [1, 0], [0, 3], [0, 0]] });
cev('event pass box hit first', 'f', { pairs: [[3, 3]], objs: [[0, 1, 2, 3], [4, 5], [], [6, 7]], insts: [...CI, [6, 6, 14, 14]] });
cev('event pass nil instance', 'm', { pairs: [[0, 0], [0, 1]], nil: [5] });
cev('event pass no pairs', '-', { pairs: [] });
cev('event pass one empty pair', 'n', { pairs: [[0, 2]] });

// The object-filter loop (0x55cd98), entered at its head with EBX = the
// object, ESI = the first index, EDI = instances left: the instance list
// [[0x58fac4]] (count at +0x70, array at +0x74), each instance's object
// index at +0xCC and object at +0xD0; objects' parent index at +0x14; the
// object table [0x58d4c0] with its count [0x58d4c8]. A match (the instance's
// own object, or an ancestor through the parent test's recursion) clears the
// instance's +0x109 byte. objs: parent per object (-1 none; 'nil' = a table
// hole); insts: object index per instance.
const OFL_KEYS = [[72], [73], [74]];
const oflBuf = ({ objs, insts, cnt, count }) => (w, b) => {
  const LST = BUF + 0x40, ARR = BUF + 0x100, OTAB = BUF + 0x500, OB = (k) => BUF + 0x600 + 0x20 * k;
  w(0x58fac4, BUF + 0x10); w(BUF + 0x10, LST);
  w(LST + 0x70, count === undefined ? insts.length : count); w(LST + 0x74, ARR);
  w(0x58d4c0, OTAB); w(0x58d4c8, cnt === undefined ? objs.length : cnt);
  objs.forEach((p, k) => { w(OTAB + 4 * k, p === 'nil' ? 0 : OB(k)); w(OB(k) + 0x14, p === 'nil' ? -1 : p); });
  insts.forEach((k, j) => {
    const v = INST(j);
    w(ARR + 4 * j, v); w(v + 0xCC, k); w(v + 0xD0, OB(k)); b(v + 0x109, 0x5A);
  });
};
// objects: 0 root, 1 child of 0, 2 child of 1 (grandchild of 0), 3 root,
// 4 parent past the table count, 5 parent a table hole, 6 the hole, 7 child of 2
const OOBJ = [-1, 0, 1, -1, 12, 6, 'nil', 2];
const ofl = (name, want, t, o, regs = {}) => CASES.push({ name, entry: OFL, want, keys: OFL_KEYS,
  buf: oflBuf({ objs: OOBJ, ...o }), regs: { ebx: t, esi: 0, edi: o.rem === undefined ? o.insts.length : o.rem, ...regs } });
ofl('object filter direct', 'n', 3, { insts: [3, 0, 3, 1] });
ofl('object filter by parent', 'n', 0, { insts: [1, 2, 3, 7, 0, 4, 5] });
ofl('object filter no match', 'n', 0, { insts: [3, 4, 5] });
ofl('object filter target 1', 'n', 1, { insts: [0, 1, 2, 7, 3] });
ofl('object filter past count', 'n', 0, { insts: [4, 1], cnt: 5 });
ofl('object filter one instance', 'n', 2, { insts: [7] });
ofl('object filter from index 2', 'n', 0, { insts: [3, 3, 2, 1, 3], rem: 3 }, { esi: 2 });

// Counted AnsiString comparison: embedded NUL, unsigned high bytes, every
// dword/tail exit, nil versus an allocated zero-length string, and literals.
const LCMP = 0x405d44;
function cmpCase(name, a, b, same = false, refs = [-1, 17]) {
  CASES.push({ name: 'LStrCmp ' + name, entry: LCMP, want: 'n', keys: [[76], [77], [PARTIAL]],
    buf: w => { if (a !== null) str(w, BUF + 0x100, refs[0], a); if (b !== null) str(w, BUF + 0x200, refs[1], b); },
    regs: { eax: a === null ? 0 : BUF + 0x108, edx: same ? BUF + 0x108 : b === null ? 0 : BUF + 0x208, ecx: 0x76543210, ebx: 0x13572468, esi: 0x12344321, edi: 0x23455432 } });
}
cmpCase('nil/nil', null, null); cmpCase('nil/zero', null, '');
cmpCase('zero/nil', '', null); cmpCase('zero/zero', '', '');
cmpCase('nil/high', null, '\xff'); cmpCase('high/nil', '\xff', null);
cmpCase('zero refcounts', 'a\0\xff', 'a\0\x80', false, [0, 0]);
cmpCase('unique refcounts', 'a\0\xff', 'a\0\xff', false, [1, 1]);
// A valid early difference with a large counted extent must use the guest
// body rather than enter an unbounded native scan. The first dword suffices.
CASES.push({ name:'LStrCmp scan bound fallback', entry:LCMP, want:'f', keys:[[76],[77],[PARTIAL]],
  buf:w=>{str(w,BUF+0x100,-1,'abcd');str(w,BUF+0x200,1,'zbcd');w(BUF+0x104,0x10001);w(BUF+0x204,0x10001);},
  regs:{eax:BUF+0x108,edx:BUF+0x208,ecx:0x76543210} });
for (let n = 1; n <= 19; n++) {
  const a = Array.from({ length:n }, (_, i) => String.fromCharCode([0, 0x7f, 0x80, 0xff, 65][i % 5])).join('');
  cmpCase(n + ' equal', a, a); cmpCase(n + ' pointer', a, a, true);
  cmpCase(n + ' prefix<', a, a + '\x80'); cmpCase(n + ' prefix>', a + '\x80', a);
  for (let k = 0; k < n; k++) {
    const b = a.slice(0,k) + String.fromCharCode(a.charCodeAt(k) ^ 0xff) + a.slice(k+1);
    cmpCase(n + ' diff' + k, a, b);
  }
}

// withFpu: the x87 state too (the collision scans reproduce it; the FILD
// Move's scratch registers are not)
function compare(a, b, withBlocks, withFpu) {
  const diffs = [];
  if (!a.ok || !b.ok) diffs.push('did not return');
  for (const k of ['eip', 'flags', ...(withBlocks ? ['blocks'] : []), ...REGS]) {
    if (a[k] !== b[k]) diffs.push(`${k} ${a[k].toString(16)} vs ${b[k].toString(16)}`);
  }
  if (a.mem !== b.mem) diffs.push('memory differs');
  if (withFpu && a.fpu !== b.fpu) {
    const [x, y] = [a.fpu, b.fpu].map((f) => f.split(','));
    const bx = Buffer.from(x[3], 'base64'), by = Buffer.from(y[3], 'base64');
    const at = bx.findIndex((v, i) => v !== by[i]);
    diffs.push(`x87 ${x.slice(0, 3).join('/')} vs ${y.slice(0, 3).join('/')}` +
      (at >= 0 ? `, file +0x${at.toString(16)}: ${bx.subarray(at & ~7, (at & ~7) + 8).toString('hex')} vs ${by.subarray(at & ~7, (at & ~7) + 8).toString('hex')}` : ''));
  }
  return diffs;
}

async function casesUnder(img, branchClock) {
  const tag = branchClock ? 'branch clock' : 'default clock';
  const off = await delphiInstance(img, false, branchClock);
  const on = await delphiInstance(img, true, branchClock);
  for (const c of CASES) {
    layoutBuf(off, c.buf); layoutBuf(on, c.buf);
    if (c.fpu) { resetFpu(off); resetFpu(on); }
    // a case with its own keys counts that fold alone (the event pass's
    // guest trips call the instance reads, which fold on their own)
    const K = c.keys || [[NATIVE], [FALLBACK], [PARTIAL]];
    const sum = (ks) => ks.reduce((t, k) => t + on.e.delphi_fold_stat(k), 0);
    const s0 = K.map(sum);
    const a = call(off, c.entry, c.regs), b = call(on, c.entry, c.regs);
    const [dn, df, dp] = K.map((ks, i) => sum(ks) - s0[i]);
    const diffs = compare(a, b, branchClock, c.fpu);
    if (c.want === 'm' && dn + df + dp < 1) diffs.push('want the fold to run, it did not');
    if (c.want === 'n' && (dn < 1 || df || dp)) diffs.push(`want native, got native=${dn} partial=${dp} fallback=${df}`);
    if (c.want === 'f' && df < 1) diffs.push(`want fallback, got native=${dn} fallback=${df}`);
    if (c.want === 'p' && (dp < 1 || df)) diffs.push(`want partial, got partial=${dp} fallback=${df}`);
    if (c.want === '-' && (dn || df || dp)) diffs.push(`want no fold, got native=${dn} partial=${dp} fallback=${df}`);
    if (off.e.delphi_fold_stat(NATIVE) + off.e.delphi_fold_stat(FALLBACK) + off.e.delphi_fold_stat(PARTIAL)) {
      diffs.push('the fold fired with set_delphi_fold(0)');
    }
    console.log(`[${tag}] ${c.name.padEnd(28)} ${diffs.length ? 'FAIL ' + diffs.join(', ') : 'ok'} (native=${dn} partial=${dp} fallback=${df})`);
    if (diffs.length) fails++;
  }
  return { off, on };
}

// Every batch budget from 1 to a call's block count: a batch that runs out
// inside a helper must stop on the instruction, with the state, the threaded
// body stops at -- the fold pays for a path only when the budget covers it.
function everyBudget(off, on, tag, cases = CASES) {
  let cut = 0;
  const bad = [];
  for (const c of cases) {
    layoutBuf(off, c.buf);
    const full = call(off, c.entry, c.regs).blocks;
    // the same full call in `on` too, so both start every budget from the
    // same lazy flags (a stub whose first block writes none shows them)
    layoutBuf(on, c.buf);
    call(on, c.entry, c.regs);
    for (let b = 1; b <= full + 1; b++) {
      const st = [];
      for (const inst of [off, on]) {
        layoutBuf(inst, c.buf);
        if (c.fpu) resetFpu(inst);
        const { e } = inst;
        for (const r of ['eax', 'ecx', 'edx', 'ebx', 'ebp', 'esi', 'edi']) e['set_' + r]((c.regs[r] || 0) >>> 0);
        e.set_esp(STACK);
        new DataView(e.memory.buffer).setUint32(inst.g2w(STACK), 0, true);
        e.set_eip(c.entry);
        e.run(b);
        const o = [e.get_eip() >>> 0, e.get_last_run_blocks(), e.uop_flags(), ...REGS.map((r) => e['get_' + r]() >>> 0)];
        if (c.fpu) o.push(fpuState(inst));
        o.push(Buffer.from(inst.mem.subarray(inst.g2w(BUF), inst.g2w(BUF) + 0x2000)).toString('base64'));
        st.push(o.join(','));
      }
      cut++;
      if (st[0] !== st[1]) bad.push(`${c.name} budget ${b}: ${st[0].slice(0, 90)} / ${st[1].slice(0, 90)}`);
    }
  }
  if (bad.length) fail(`[${tag}] every budget: ${bad.length} of ${cut} differ; ${bad.slice(0, 2).join(' | ')}`);
  else console.log(`${`[${tag}] every budget`.padEnd(43)} ok (${cut} batches)`);
}

// --uop-opt 0x10000000 (07d DFOLD): every case's helper called from a µop
// program. A driver per case at its own address -- load the case's
// registers, CALL the helper, dec dword [CNT], jnz back, ret -- is compiled
// and installed as a program, so the helper entry is a record inside it (not
// its head). The off instance runs the same driver threaded with the fold
// off: registers, EIP, flags, the buffer and (branch clock) the blocks must
// agree after N trips, and after every budget from 1 to two trips' blocks
// for the cases DFOLD_BUDGET names. The service op must run natively at
// least once over the cases (uop_dfold_stat 0).
const DRV = STUB + 0x1000, CNT = STUB + 0x3F0, DFOLD_BUDGET = /^(CopyRecord|FinalizeRecord|InitRecord|FinalizeArray|LStr)/;
function driverBytes(at, c) {
  const regs = c.regs || {};
  const b = [];
  // mov r32, imm32 (B8+r; 4 is ESP, left alone)
  [['eax', 0], ['ecx', 1], ['edx', 2], ['ebx', 3], ['ebp', 5], ['esi', 6], ['edi', 7]]
    .forEach(([r, k]) => b.push(0xB8 + k, ...le32(regs[r] || 0)));
  b.push(0xE8, ...le32(c.entry - (at + b.length + 5)));
  b.push(0xFF, 0x0D, ...le32(CNT));
  b.push(0x0F, 0x85, ...le32(at - (at + b.length + 6)));
  b.push(0xC3);
  return b;
}
async function tierCases(img) {
  const off = await delphiInstance(img, false, true), on = await delphiInstance(img, true, true);
  on.e.set_uop(1);
  on.e.set_uop_opt((on.e.get_uop_opt() | 0x10000000) >>> 0);
  const dv = (inst) => new DataView(inst.e.memory.buffer);
  const runs0 = on.e.uop_dfold_stat(0);
  let bad = 0, compiled = 0, slot = 0, cuts = 0;
  const N = 6;
  const setup = (inst, c, at, trips) => {
    layoutBuf(inst, c.buf);
    if (c.fpu) resetFpu(inst);
    dv(inst).setUint32(inst.g2w(CNT), trips, true);
  };
  for (const c of CASES) {
    const at = DRV + 0x40 * slot++;
    const bytes = driverBytes(at, c);
    for (const inst of [off, on]) inst.mem.set(bytes, inst.g2w(at));
    const pc = on.e.uop_compile(at) >>> 0;
    if (pc) { on.e.uop_install(at, pc); compiled++; }
    const r0 = on.e.uop_dfold_stat(0);
    setup(off, c, at, N); setup(on, c, at, N);
    const a = call(off, at, {}), b = call(on, at, {});
    const diffs = compare(a, b, true, c.fpu);
    if (diffs.length) { bad++; console.log(`[uop DFOLD] ${c.name.padEnd(28)} FAIL ${diffs.join(', ')}`); }
    // every budget over two trips (the program, its DFOLD and the exits
    // a batch end takes inside it)
    if (DFOLD_BUDGET.test(c.name) && !diffs.length) {
      setup(off, c, at, 2);
      const full = call(off, at, {}).blocks;
      for (let k = 1; k <= full + 1; k++) {
        const st = [];
        for (const inst of [off, on]) {
          setup(inst, c, at, 2);
          const { e } = inst;
          e.set_esp(STACK);
          dv(inst).setUint32(inst.g2w(STACK), 0, true);
          e.set_eip(at);
          e.run(k);
          const o = [e.get_eip() >>> 0, e.get_last_run_blocks(), e.uop_flags(), ...REGS.map((r) => e['get_' + r]() >>> 0)];
          o.push(Buffer.from(inst.mem.subarray(inst.g2w(BUF), inst.g2w(BUF) + 0x2000)).toString('base64'));
          st.push(o.join(','));
        }
        cuts++;
        if (st[0] !== st[1]) { bad++; console.log(`[uop DFOLD] ${c.name} budget ${k} FAIL ${st[0].slice(0, 90)} / ${st[1].slice(0, 90)}`); break; }
      }
    }
    if (process.env.DFOLD_VERBOSE) console.log(`[uop DFOLD] ${c.name.padEnd(28)} pc=${pc ? 'y' : 'n'} runs=${on.e.uop_dfold_stat(0) - r0}`);
  }
  const runs = on.e.uop_dfold_stat(0) - runs0;
  const line = `${CASES.length} cases, ${compiled} drivers compiled, DFOLD runs=${runs} outs=${on.e.uop_dfold_stat(1)} ` +
    `declines=${on.e.uop_dfold_stat(2)}, ${cuts} budgets`;
  if (bad) fail(`[uop DFOLD] ${bad} differ; ${line}`);
  else if (runs < 1) fail(`[uop DFOLD] the service op never ran; ${line}`);
  else console.log(`${'[uop DFOLD] helpers inside programs'.padEnd(43)} ok (${line})`);
}

// Run `c` in an off and an on instance after `prep` (which may poke code
// through a guest store in both); the on instance must match and its counters
// move as `check` says.
async function pair(img, label, c, prep, check) {
  const off = await delphiInstance(img, false, true), on = await delphiInstance(img, true, true);
  if (c.fpu) { resetFpu(off); resetFpu(on); }
  await prep(off, false); await prep(on, true);
  layoutBuf(off, c.buf); layoutBuf(on, c.buf);
  const s = (k) => on.e.delphi_fold_stat(k);
  const before = [NATIVE, FALLBACK, PARTIAL, SMC_DROPS].map(s);
  const a = call(off, c.entry, c.regs), b = call(on, c.entry, c.regs);
  const d = [NATIVE, FALLBACK, PARTIAL, SMC_DROPS].map((k, i) => s(k) - before[i]);
  const diffs = compare(a, b, true, c.fpu);   // pair() instances run the branch clock
  const why = check({ native: d[0], fallback: d[1], partial: d[2], drops: d[3], on });
  if (why) diffs.push(why);
  console.log(`${label.padEnd(43)} ${diffs.length ? 'FAIL ' + diffs.join(', ') : 'ok'} (native=${d[0]} partial=${d[2]} fallback=${d[1]})`);
  if (diffs.length) fails++;
}

// Exercise the real gl32 routes: disjoint sparse backing and authority-backed
// shared strings. Source writes during the comparison are forbidden, including
// refcount/header writes. This also covers a length dword split across pages.
function compareMemoryCases(off, on) {
  const authority = require('../lib/shared-heap');
  const heap = authority.systemOperation(1, 0, 0, 0, 0).value;
  const shared = authority.systemOperation(3, heap, 8, 128, 0).value + 8;
  const page = 0x30000000;
  for (const inst of [off, on]) {
    const e = inst.e;
    e.test_virtual_map_commit(page, 0x1000);
    e.test_virtual_map_commit(0x28000000, 0x3000);
    e.test_virtual_map_commit(page + 0x1000, 0x1000);
    if (inst.g2w(page + 0xfff) + 1 === inst.g2w(page + 0x1000)) fail('LStrCmp split fixture backing is contiguous');
    inst.ctx.sharedHeapOperation = (...args) => authority.systemOperation(...args);
  }
  let calls = 0;
  for (const branch of [0, 1]) for (const tier of [0, 1]) {
    for (const inst of [off, on]) {
      inst.e.set_branch_clock(branch); inst.e.set_uop(tier);
      inst.e.invalidate_code_range(LCMP, 0xa2);
    }
    for (const left of [page + 0xff9, page + 0xffd, page + 0x1001, shared]) {
      for (let len = 0; len < 20; len++) for (const diff of [-1, 0, len - 1]) {
        const a = Array.from({length:len}, (_,i) => [0, 0x80, 0xff, 65, 127][i % 5]);
        const b = a.map((v,i) => i === diff ? v ^ 255 : v);
        const right = BUF + 0x808;
        let immutable = false, writes = 0, reads = 0;
        const sharedOp = (op, ...args) => {
          if (immutable && op !== 10) { writes++; throw Error('LStrCmp wrote its read-only shared source'); }
          if (immutable) reads++;
          return authority.systemOperation(op, ...args);
        };
        const snapshots = [];
        for (const inst of [off, on]) {
          const e = inst.e;
          inst.ctx.sharedHeapOperation = sharedOp;
          for (const [p, text] of [[left,a],[right,b]]) {
            e.guest_write32(p - 8, -1); e.guest_write32(p - 4, len);
            for (let i=0;i<24;i++) e.guest_write8(p+i, text[i] ?? 0x99);
          }
          const source = p => Array.from({length:32},(_,i)=>e.guest_read8(p-8+i));
          const before = [source(left), source(right)];
          const n = on.e.delphi_fold_stat(76);
          immutable = true;
          const result = call(inst, LCMP, {eax:left, edx:right, ecx:0x76543210, ebx:0x13572468, esi:1234, edi:5678});
          immutable = false;
          if (JSON.stringify(before) !== JSON.stringify([source(left),source(right)])) fail('LStrCmp modified source/header bytes');
          if (inst === on && on.e.delphi_fold_stat(76) !== n+1) fail('LStrCmp memory route silently fell back');
          snapshots.push(result);
        }
        const differences = compare(snapshots[0], snapshots[1], !!branch, false);
        if (differences.length || writes || (left === shared && !reads)) fail('LStrCmp memory route ' + [branch,tier,left.toString(16),len,diff] + ': ' + differences.join(', '));
        calls += 2;
      }
    }
  }
  authority.systemOperation(4, heap, 0, shared-8, 0);
  console.log('LStrCmp sparse/split/shared/read-only exact: ' + calls + ' calls');
  for (const inst of [off,on]) { inst.e.set_branch_clock(1); inst.e.set_uop(0); }
}

// Use independent caller addresses and synthetic RTTI. Mutating the ADD
// after warm-up must also stop grouping, even with the helper still cached.
async function scriptArrays(img) {
  const off = await delphiInstance(img, false, true);
  const on = await delphiInstance(img, true, true, 0x37F);
  const entry = STUB + 0x600, alt = STUB + 0x700;
  for (const t of [off, on]) {
    for (const pc of [entry, alt]) {
      const code = [0x8B, 0xC3, 0x8B, 0xD6, 0x8B, 0x0D, ...le32(PP.value),
        0xE8, ...le32(H.crec - pc - 15), 0x83, 0xC3, 24, 0x83, 0xC6, 24, 0x4F, 0x75, 0xE8, 0xC3];
      t.mem.set(code, t.g2w(pc));
    }
  }
  const cases = [];
  for (const branch of [1, 0]) for (const tier of [0, 1]) {
    for (const t of [off, on]) {
      t.e.set_uop(tier);
      t.e.set_branch_clock(branch);
    }
    for (const kind of ['save', 'restore', 'short', 'alias', 'source', 'destination', 'changed']) {
      const pc = kind === 'restore' ? alt : entry;
      const dst = pc === alt ? BUF + 512 : BUF;
      const src = kind === 'alias' ? dst + 24 : pc === alt ? BUF : BUF + 512;
      const regs = { ebx: dst, esi: src, edi: kind === 'short' ? 15 : 16 };
      const buf = (w, b) => {
        rtti(w, b);
        for (const p of [dst, src]) for (let i = 0; i < 384; i += 4) {
          w(p + i, i % 24 === 16 ? 0 : p + i * 913);
        }
        if (kind === 'source' || kind === 'destination') {
          w((kind === 'source' ? src : dst) + 24 * 14 + 16, BUF + 1200);
          w(BUF + 1192, 20);
        }
      };
      if (kind === 'changed') {
        // Change ADD ESI,24 to ADD ESI,25
        // on a zero source so that the unaligned accesses stay harmless.
        for (const t of [off, on]) poke(t, pc + 20);
      }
      const setup = (w, b) => {
        buf(w, b);
        if (kind === 'changed') for (let i = 0; i < 408; i += 4) w(src + i, 0);
      };
      for (const t of [off, on]) layoutBuf(t, setup);
      const before = on.e.delphi_fold_stat(15);
      const diffs = compare(call(off, pc, regs), call(on, pc, regs), branch, false);
      const count = on.e.delphi_fold_stat(15) - before;
      if ((kind === 'save' || kind === 'restore') ? count !== 1 : count === 1) diffs.push('CopyRecord folds ' + count);
      if (diffs.length) fail('script ' + kind + ' ' + branch + '/' + tier + ' ' + diffs.join(', '));
      if (kind === 'changed') for (const t of [off, on]) poke(t, pc + 20);
      if (branch && !tier && (kind === 'save' || kind === 'restore')) cases.push({ name: kind, entry: pc, regs, buf });
    }
  }
  for (const t of [off, on]) { t.e.set_branch_clock(1); t.e.set_uop(0); }
  everyBudget(off, on, 'relocated script loops', cases.concat(CASES.filter(c => c.entry === IA)));
}

async function main() {
  bench.ensureBuilt();
  if (!fs.existsSync(EXE)) { console.log('SKIP: ' + path.relative(ROOT, EXE) + ' absent'); return; }
  const img = peImage(EXE);
  const { off, on } = await casesUnder(img, true);
  everyBudget(off, on, 'branch clock');
  compareMemoryCases(off, on);
  await tierCases(img);
  await scriptArrays(img);
  // the event pass was entered at each of its three heads, and stopped at one
  {
    const st = (k) => on.e.delphi_fold_stat(k);
    const by = [0, 1, 2].map((h) => [49 + h, 59 + h, 69 + h].map(st));
    const line = `heads ${by.map((x) => x.join('/')).join(' ')}; units ${st(52)} middle ${st(53)} pairs ${st(54)}`;
    if (by.some((x) => x[0] + x[1] + x[2] < 1) || by.every((x) => x[2] < 1)) fail(`event pass heads: ${line}`);
    else console.log(`${'event pass heads (native/fallback/stopped)'.padEnd(43)} ok (${line})`);
  }
  // The default clock counts threaded block cuts, which the fold does not
  // model (any decode-time tier moves that clock: A/Bs use --branch-clock).
  // Its cases still must agree on registers, flags and memory.
  await casesUnder(img, false);
  const byName = (n) => CASES.find((x) => x.name === n);

  for (const after of [false, true]) {
    await pair(img, 'LStrCmp code write ' + (after ? 'after decode' : 'before decode'), byName('LStrCmp 4 equal'),
      inst => {
        if (after) { layoutBuf(inst, byName('LStrCmp 4 equal').buf); call(inst, LCMP, byName('LStrCmp 4 equal').regs); }
        poke(inst, LCMP + 0x78);
      }, d => d.native ? 'stale compare fold ran after code change' : '');
  }

  // Another System.Move (one byte of its code changed before any decode):
  // CopyRecord with bytes before its string field cannot vouch for that
  // Move's branches, so it runs the body -- exactly, blocks included.
  await pair(img, 'CopyRecord, other Move', byName('CopyRecord RValue'),
    (inst) => { inst.mem[inst.g2w(MOVE + 0x1A)] ^= 0x01; },
    (d) => (d.fallback < 1 ? 'did not fall back' : ''));

  // A body patched before its first decode is not the System unit.
  await pair(img, 'patched LStrClr never matches', byName('LStrClr shared'),
    (inst) => { inst.mem[inst.g2w(H.clr + 0x10)] ^= 0x01; },
    (d) => (d.native + d.fallback + d.partial ? `still matched (${d.native + d.fallback + d.partial} calls)` : ''));

  // Self-modifying code: run the helper (decoded as the fold, cover = first
  // instruction), then a guest store flips a byte in the MIDDLE of the body,
  // outside that cover. The next call must run the patched guest code. The
  // patched byte (+0x10 of _LStrClr) turns its `jl` at +0xF into another
  // condition, which an off/on mismatch would show.
  const ID = { [H.clr]: 1, [H.asg]: 2, [H.frec]: 3, [H.farr]: 4, [H.crec]: 5, [IR]: 6, [IA]: 7, [MOVE]: 8, [REPMV]: 9,
    [VSCAN]: 10, [I2W]: 11, [I2B]: 12, [I1]: 13, [LL]: 15, [LP]: 16, [OFL]: 24 };
  // delphi_fold_stat keys: 11-19 / 21-29 native / fallback for 1-9, 30-33 /
  // 40-43 for the GM ids 10-13, 45/46 / 55/56 for the collision scans
  // 72/73 for the object-filter loop (24)
  const NK = (id) => (id === 24 ? 72 : id < 10 ? 10 + id : id < 14 ? 20 + id : 30 + id);
  const FK = (id) => (id === 24 ? 73 : id < 10 ? 20 + id : id < 14 ? 30 + id : 40 + id);
  const smcPair = (label, name, target, matchOk = false) => {
    const c = byName(name), id = ID[c.entry];
    return pair(img, label, c, async (inst, isOn) => {
      layoutBuf(inst, c.buf);
      call(inst, c.entry, c.regs);
      if (isOn && inst.e.delphi_fold_stat(NK(id)) < 1 && inst.e.delphi_fold_stat(PARTIAL) < 1) fail(`${label}: warm-up was not folded`);
      const d0 = inst.e.delphi_fold_stat(SMC_DROPS);
      poke(inst, target);
      inst.smcDrops = inst.e.delphi_fold_stat(SMC_DROPS) - d0;
      inst.nativeBefore = inst.e.delphi_fold_stat(NK(id));
      inst.fallbackBefore = inst.e.delphi_fold_stat(FK(id));
    }, (d) => {
      // The patched helper (the call's own entry) must not run natively; an
      // intact helper it calls may (_CopyRecord's guest body calls _LStrAsg).
      // matchOk: the entry still matches and must fall back (a patched Move
      // leaves _CopyRecord's own bytes intact).
      const e = d.on.e;
      if (!d.on.smcDrops) return 'the poke dropped no range group';
      if (e.delphi_fold_stat(NK(id)) !== d.on.nativeBefore) return 'the patched helper still ran natively';
      if (!matchOk && e.delphi_fold_stat(FK(id)) !== d.on.fallbackBefore) return 'the patched helper still matched';
      if (matchOk && e.delphi_fold_stat(FK(id)) === d.on.fallbackBefore) return 'did not fall back';
      return '';
    });
  };
  await smcPair('SMC mid-body: LStrClr +0x10', 'LStrClr shared', H.clr + 0x10);
  await smcPair('SMC mid-body: CopyRecord +0x90', 'CopyRecord RValue', H.crec + 0x90);
  // A callee: _FinalizeArray's native form includes _LStrClr; patching
  // _LStrClr's middle must unclaim _FinalizeArray too.
  await smcPair('SMC callee: FinalizeArray via LStrClr', 'FinalizeArray 1 str', H.clr + 0x10);
  // System.Move, which _CopyRecord's native form assumes for its leading copy.
  await smcPair('SMC Move: CopyRecord', 'CopyRecord RValue', MOVE + 0x1A, true);
  // _InitializeRecord's mov ecx,1 -> 0; _InitializeArray's flat-loop stride
  // 4 -> 5, directly and as _InitializeRecord's callee; System.Move's cmp
  // ecx,8 -> cmp cl,8 and its jump table; the REP form's and ecx,3 -> 2
  await smcPair('SMC mid-body: InitRecord +0x1D', 'InitRecord RValue', IR + 0x1D);
  await smcPair('SMC mid-body: InitArray +0x44', 'InitArray ansi 7', IA + 0x44);
  await smcPair('SMC callee: InitRecord via InitArray', 'InitRecord r1', IA + 0x44);
  await smcPair('SMC callee: InitArray via InitRecord', 'InitArray RValue 3', IR + 0x1D);
  await smcPair('SMC mid-body: Move +0x1A', 'Move 16 apart', MOVE + 0x1A);
  await smcPair('SMC jump table: Move +0x3C', 'Move 9 apart', MOVE + 0x3C);
  if (REP_BODY) await smcPair('SMC mid-body: REP Move +0x19', 'REP Move 7 apart', REPMV + 0x19);
  // Move fold off by a changed byte, CopyRecord falls back with it.
  await pair(img, 'patched Move never matches', byName('Move 24 apart'),
    (inst) => { inst.mem[inst.g2w(MOVE + 0x1A)] ^= 0x01; },
    (d) => (d.native + d.fallback + d.partial ? `still matched (${d.native + d.fallback + d.partial} calls)` : ''));
  // CopyRecord over the REP form: its leading Move is that form's branches.
  if (REP_BODY) {
    await pair(img, 'CopyRecord over the REP Move', byName('CopyRecord RValue'),
      (inst) => {
        const dv = new DataView(inst.e.memory.buffer);
        dv.setInt32(inst.g2w(H.crec + 0x28), REPMV - (H.crec + 0x2C), true);
        dv.setInt32(inst.g2w(H.crec + 0x111), REPMV - (H.crec + 0x115), true);
      },
      (d) => (d.native < 1 || d.fallback ? `want native, got native=${d.native} fallback=${d.fallback}` : ''));
  }
  // GM fold: the var scan's cmp edx,[edi+ebx*8] -> cmp edx,[edi+ebx*8+..]
  // (its jnz at +9 -> jz), an instance read's jge, _FinalizeRecord under the
  // record loop (FinalizeArray still matches and must fall back).
  await smcPair('SMC mid-loop: varscan +0x9', 'varscan hit middle', VSCAN_HEAD + 0x9);
  await smcPair('SMC mid-body: inst2w +0x1D', 'inst2w [1][0]', I2W + 0x1D);
  // the object filter's cmp ebx,[eax+0xCC] -> [eax+0xCD]; its parent test's
  // jl -> jge (a callee the native form includes)
  await smcPair('SMC mid-loop: object filter +0x10', 'object filter by parent', OFL + 0x10);
  await smcPair('SMC callee: object filter via parent test', 'object filter by parent', OPAR + 0xF);
  await smcPair('SMC mid-body: inst1 +0x17', 'inst1 [2][0]', I1 + 0x17);
  await smcPair('SMC callee: record FinalizeArray via FinalizeRecord', 'FinalizeArray RValue x16 mixed', H.frec + 0x1D, true);
  // the collision scans: the loop's cmp byte [eax+0x108],0 -> ,1; the box
  // tests' first jbe -> ja; the instance read they call (its jge)
  await smcPair('SMC mid-loop: line scan +0x31', 'line scan mixed, notme', LL + 0x31);
  await smcPair('SMC mid-loop: point scan +0x31', 'point scan mixed, notme', LP + 0x31);
  await smcPair('SMC callee: line scan via its box test', 'line scan mixed, notme', LTEST + 0x3E);
  await smcPair('SMC callee: point scan via its box test', 'point scan each compare', PTEST + 0x20);
  await smcPair('SMC callee: line scan via the instance read', 'line scan shape 2', I2W + 0x1D);
  // the instance read's DynArray length (System unit, another range group):
  // its jz -> jnz
  await smcPair('SMC callee: inst2w via DynArray length', 'inst2w [1][0]', 0x406d64 + 0x2);
  // the collision-event pass: its middle loop's cmp byte [esi+0x108],0 ->
  // ,1; its inner loop's jnz -> jz; the box test's first jle -> jg; the two
  // instance reads' jge / jl; the DynArray length they call (System unit).
  // The poke drops the groups and the next decode finds no event head.
  const ALL_CEV = CEV_KEYS.flat();
  for (const [label, target] of [['SMC mid-loop: event pass +0x89', CEV + 0x89], ['SMC mid-loop: event pass +0xB6', CEV + 0xB6],
    ['SMC callee: event pass via its box test', CTEST + 0x1B], ['SMC callee: event pass via inst1', I1 + 0x17],
    ['SMC callee: event pass via inst2b', I2B + 0x1E], ['SMC callee: event pass via DynArray length', 0x406d64 + 0x2]]) {
    const c = byName('event pass mixed');
    await pair(img, label, c, async (inst, isOn) => {
      layoutBuf(inst, c.buf);
      call(inst, c.entry, c.regs);
      const sum = () => ALL_CEV.reduce((t, k) => t + inst.e.delphi_fold_stat(k), 0);
      if (isOn && sum() < 1) fail(`${label}: warm-up was not folded`);
      const d0 = inst.e.delphi_fold_stat(SMC_DROPS);
      poke(inst, target);
      inst.smcDrops = inst.e.delphi_fold_stat(SMC_DROPS) - d0;
      inst.cev0 = sum();
      inst.cevSum = sum;
    }, (d) => {
      if (!d.on.smcDrops) return 'the poke dropped no range group';
      if (d.on.cevSum() !== d.on.cev0) return 'the event pass still matched';
      return '';
    });
  }
  // set_gm_fold without bit 5: the event pass is left alone, the rest folds
  {
    const off = await delphiInstance(img, false, true), on = await delphiInstance(img, true, true, 0x1F);
    const c = byName('event pass mixed');
    layoutBuf(off, c.buf); layoutBuf(on, c.buf);
    const sum = () => ALL_CEV.reduce((t, k) => t + on.e.delphi_fold_stat(k), 0);
    const s0 = sum(), r0 = on.e.delphi_fold_stat(33);
    const diffs = compare(call(off, c.entry, c.regs), call(on, c.entry, c.regs), true, false);
    if (sum() !== s0) diffs.push('the event pass folded under set_gm_fold(0x1F)');
    if (on.e.delphi_fold_stat(33) === r0) diffs.push('the instance reads stopped folding');
    if (on.e.get_gm_fold() !== 0x1F) diffs.push(`get_gm_fold ${on.e.get_gm_fold()}`);
    if (diffs.length) fail(`set_gm_fold(0x1F): ${diffs.join(', ')}`);
    else console.log(`${'set_gm_fold(0x1F) leaves the event pass alone'.padEnd(43)} ok`);
    const dflt = await delphiInstance(img, true, true);
    if (dflt.e.get_gm_fold() !== 0x7F) fail(`default gm_fold ${dflt.e.get_gm_fold().toString(16)}, want 7f`);
    // eight bits since the GML evaluator (bit 7, 5037fad9d, off by default):
    // a ninth is dropped, bit 7 is kept
    dflt.e.set_gm_fold(0x7FF);
    if (dflt.e.get_gm_fold() !== 0x3FF) fail(`set_gm_fold(0x7FF) kept ${dflt.e.get_gm_fold().toString(16)}, want 3ff`);
  }
  // x87: one register in use (the scans push into the next, ST0 must
  // survive); a full stack (the first trip's push overflows, IE|SF: that
  // trip is the guest's; its pop frees the slot, so later ones may fold)
  for (const [label, stub, want] of [['one x87 register in use', FLD1, 'n'], ['x87 stack full', FLD8, 'f']]) {
    for (const n of ['line scan mixed, notme', 'point scan mixed, notme']) {
      const id = ID[byName(n).entry];
      await pair(img, `${n.split(' ')[0]} scan, ${label}`, byName(n), (inst) => {
        call(inst, stub, {});
        inst.n0 = inst.e.delphi_fold_stat(NK(id)); inst.f0 = inst.e.delphi_fold_stat(FK(id));
      }, (d) => {
        const dn = d.on.e.delphi_fold_stat(NK(id)) - d.on.n0, df = d.on.e.delphi_fold_stat(FK(id)) - d.on.f0;
        if (want === 'n' && (dn < 1 || df)) return `want native, got native=${dn} fallback=${df}`;
        if (want === 'f' && df < 1) return `want fallback, got native=${dn} fallback=${df}`;
        return '';
      });
    }
  }
  // set_gm_fold(0): the GM ids are left alone and the record arrays fall
  // back, while the Delphi helpers still fold
  {
    const off = await delphiInstance(img, false, true), on = await delphiInstance(img, true, true, 0);
    let bad = 0;
    const KEYS = [30, 31, 33, 34, 45, 46, 55, 56, 0];
    for (const n of ['varscan hit middle', 'inst2w [1][0]', 'inst1 [2][0]', 'FinalizeArray RValue x16 mixed',
      'line scan mixed, notme', 'point scan mixed, notme', 'LStrClr shared']) {
      const c = byName(n);
      layoutBuf(off, c.buf); layoutBuf(on, c.buf);
      const st = KEYS.map((k) => on.e.delphi_fold_stat(k));
      const a = call(off, c.entry, c.regs), b = call(on, c.entry, c.regs);
      const moved = KEYS.map((k, i) => on.e.delphi_fold_stat(k) - st[i]);
      const diffs = compare(a, b, true, c.fpu);
      if (moved.slice(0, -1).some((x) => x)) diffs.push('a GM fold ran under set_gm_fold(0): ' + moved.join(','));
      if (n === 'LStrClr shared' && moved[moved.length - 1] < 1) diffs.push('the Delphi fold stopped too');
      if (diffs.length) { bad++; console.log(`gm_fold 0: ${n} FAIL ${diffs.join(', ')}`); }
    }
    if (bad) fails++; else console.log(`${'set_gm_fold(0) leaves the GM ids alone'.padEnd(43)} ok`);
  }
  // set_gm_fold(8): the line scan alone
  {
    const off = await delphiInstance(img, false, true), on = await delphiInstance(img, true, true, 8);
    const diffs = [];
    for (const [n, k, want] of [['line scan mixed, notme', 45, 1], ['point scan mixed, notme', 46, 0], ['varscan hit middle', 30, 0]]) {
      const c = byName(n);
      layoutBuf(off, c.buf); layoutBuf(on, c.buf);
      const st = on.e.delphi_fold_stat(k);
      diffs.push(...compare(call(off, c.entry, c.regs), call(on, c.entry, c.regs), true, c.fpu));
      if ((on.e.delphi_fold_stat(k) - st > 0) !== !!want) diffs.push(`${n}: ${want ? 'did not fold' : 'folded'} under set_gm_fold(8)`);
    }
    if (diffs.length) fail(`set_gm_fold(8): ${diffs.join(', ')}`);
    else console.log(`${'set_gm_fold(8) folds the line scan alone'.padEnd(43)} ok`);
  }
  const smc = (target, name) => async (inst) => {
    const c = byName(name);
    layoutBuf(inst, c.buf);
    call(inst, c.entry, c.regs);
    poke(inst, target);
  };
  // A write outside every registered range drops nothing.
  await pair(img, 'unrelated store keeps the fold', byName('LStrClr shared'), smc(0x401000 + 0x20, 'LStrClr shared'),
    (d) => (d.drops ? `dropped ${d.drops} group(s)` : d.native < 1 ? 'no longer native' : ''));

  if (fails) { console.log(`FAIL: ${fails}`); process.exit(1); }
  console.log('PASS');
}
if (require.main === module) main().catch((err) => { console.error(err.stack || String(err)); process.exit(1); });
// Reuse the original-byte fixture in focused program-entry regressions.
module.exports = { EXE, peImage, delphiInstance, layoutBuf, call, CASES,
  driverBytes, DRV, CNT, STACK, BUF, REGS, le32 };
