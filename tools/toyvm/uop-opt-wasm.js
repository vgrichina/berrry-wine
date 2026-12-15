'use strict';

// The µop optimizer's passes as functions of the L1 module (emit.js includes
// OPT_WAT), over a program's fast half laid out in the optimizer's tables
// (isa.UOP_OPT). The owner's rule for the toy VM is that its logic lives in
// wasm; the host's JS only emits new wasm bytes. This file is the step from
// one to the other: a pass here must leave the program exactly as its JS
// twin in uop-opt.js does (test-toyvm-uop-opt-wasm.js proves it pass by pass,
// field by field, on every build of the corpus).
//
// Moved so far: constprop (uop-opt.js constpropJs: simplifyBlocks, algebra,
// coalesce, dce and the vreg liveness dce reads), the pass that runs most
// often in a build (up to six times).
//
// The JS here is the transitional part, and is all bookkeeping: encode()
// writes the fast half into the tables, the module runs the pass, decode()
// writes back what changed. A program the tables cannot hold, or a value the
// encoding has no form for, runs the JS pass instead (exact either way: the
// JS objects are not touched until the module has finished without a bail).
//
// TABLES (offsets from isa.UOP_OPT; the header names where each one starts):
//   OPS   one 128-byte record per op (slots below); new ops are appended
//   FB    one 96-byte record per fast block: its op-id list and terminator
//   BID   per block id of the whole program: index in FB, or -1
//   NAR   per guest register: its narrow width (B.narrow), 0 for none
//   DEFC/DEFO/DEFB   single-def facts per vreg (tempDefs)
//   USES/OUTS        use counts (useCounts; `outside` in simplifyBlocks)
//   MEMO  bits() per vreg, +1 (0: not computed)
//   GCV/GCL          guestCopy: temp -> guest vreg, and the keys set
//   EQT   eqTemp: guest vreg -> temp
//   DLOG  coalesce's use-count changes, applied after the block
//   LIVE  liveIn per fast block, a bit set of WORDS words; LTMP a scratch set
//   POOL  the blocks' op-id lists (bump-allocated; a list that grows moves)
//
// Absent fields (`undefined` in JS) are NONE, the most negative i32: every
// test the JS makes on a vreg field (>= 0, >= FIRST_TEMP, === another) comes
// out the same for NONE as for undefined. `i`, `k` and `m` carry a repr slot
// as well (0 an int32, 1 a uint32 above 2^31, 2 absent), so a raw copy
// (`i: D.i`) writes back the very number the JS would have copied.

const isa = require('./isa');
const { FIRST_TEMP, NREG } = require('./uop-ir');

const NONE = -2147483648;
// Op record slots.
const S = {
  O: 0, D: 1, A: 2, B: 3, C: 4, S: 5, R: 6, CIN: 7, NZ: 8, FCF: 9, FC: 10, FP: 11, FA: 12, FZ: 13, FS: 14, FO: 15,
  X: 16, N: 17, I: 18, IR: 19, W: 20, DX: 21, CC: 22, K: 23, KR: 24, M: 25, MR: 26, FL: 27, SH: 28,
  AM: 29, AMR: 30, SC: 31,          // ld/st only: the address mask (value, repr) and the index scale
};
const OP_WORDS = 32;
// The vreg fields, by record slot.
const VFIELDS = ['d', 'a', 'b', 'c', 's', 'r', 'cin', 'nz', 'fcf', 'fc', 'fp', 'fa', 'fz', 'fs', 'fo', 'x', 'n'];
const VSLOT = { d: S.D, a: S.A, b: S.B, c: S.C, s: S.S, r: S.R, cin: S.CIN, nz: S.NZ, fcf: S.FCF,
  fc: S.FC, fp: S.FP, fa: S.FA, fz: S.FZ, fs: S.FS, fo: S.FO, x: S.X, n: S.N };
// FL bits.
const FL_PIN = 1, FL_IMPURE_LD = 2, FL_REWRITTEN = 4;
// SH: the shape of the last rewrite (uop-opt.js rewrite's three forms).
const SH_MOVI = 1, SH_MOV = 2, SH_IMM = 3;
// Fast block record slots.
const F = { ID: 0, LP: 1, LN: 2, CAP: 3, TK: 4, TCC: 5, TA: 6, TB: 7, TI: 8, TIR: 9, TW: 10, TT: 11, TF: 12,
  TTX: 13, TFX: 14, TST: 15, TSF: 16, TS: 17, TIPV: 18, TREP: 19 };
const FB_WORDS = 24;
const TK_NONE = 0, TK_BR = 1, TK_BCC = 2, TK_EXIT = 3, TK_OTHER = 4;
// Header words.
const HD = { NOPS: 0, OPCAP: 1, NFAST: 2, NBLK: 3, NV: 4, NVCAP: 5, STACK: 6, POOL: 7, POOLEND: 8,
  TOTAL: 9, SCHG: 10, STATUS: 11, OPS: 12, FB: 13, BID: 14, NAR: 15, DEFC: 16, DEFO: 17, DEFB: 18, USES: 19,
  OUTS: 20, MEMO: 21, GCV: 22, GCL: 23, EQT: 24, LIVE: 25, WORDS: 26, LTMP: 27, DLOG: 28, NOPS0: 29 };
const HEADER_BYTES = 256;

// Op names the passes know, by id. PURE (uop-opt.js) is ids 1..37 exactly.
const OPN = [null, 'movi', 'mov', 'add', 'sub', 'and', 'or', 'xor', 'mul', 'mulhu', 'mulhs', 'imulov', 'eq', 'ne',
  'addi', 'subi', 'andi', 'ori', 'xori', 'shli', 'shri', 'sari', 'sx8', 'sx16', 'merge16', 'merge8l', 'merge8h',
  'ext8h', 'cc', 'getr', 'gets', 'getm', 'getf', 'getfw', 'flagof', 'addi16', 'addi8', 'shift',
  'ld', 'st', 'rec', 'wrec', 'wflags', 'grange', 'putr', 'puts', 'putsel', 'getsel', 'step', 'reload', 'guard',
  'check', 'flush', 'parity', 'addim'];
const OP = Object.fromEntries(OPN.map((n, i) => [n, i]).filter(([n]) => n));
const OP_DYN = 64;               // names past the table: ids from here, per call
// Condition codes, by id (uop-ref.js cond).
const CCN = [null, 'nz', 'z', 'eq', 'ne', 'ltu', 'leu', 'gtu', 'geu', 'lt', 'le', 'gt', 'ge', 's', 'ns', 'p', 'np'];
const CC = Object.fromEntries(CCN.map((n, i) => [n, i]).filter(([n]) => n));
const CC_DYN = 32;

// ---------------------------------------------------------------------------
// The module's side.
// ---------------------------------------------------------------------------
const c = (n) => `(i32.const ${n | 0})`;
const lg = (x) => `(local.get $${x})`;
const ls = (x, v) => `(local.set $${x} ${v})`;
const gg = (x) => `(global.get $oo_${x})`;
const L = (a, s) => `(i32.load offset=${s * 4} ${a})`;
const ST = (a, s, v) => `(i32.store offset=${s * 4} ${a} ${v})`;
const at = (g, v) => `(i32.add ${gg(g)} (i32.shl ${v} (i32.const 2)))`;
const AL = (g, v) => `(i32.load ${at(g, v)})`;
const AS = (g, v, val) => `(i32.store ${at(g, v)} ${val})`;
const OA = (id) => `(call $oo_oa ${id})`;
const FA = (fi) => `(call $oo_fa ${fi})`;
const isOp = (x, ...names) => names.length === 1 ? `(i32.eq ${x} ${c(OP[names[0]])})`
  : names.map((n) => `(i32.eq ${x} ${c(OP[n])})`).reduce((p, q) => `(i32.or ${p} ${q})`);
const isTemp = (v) => `(i32.ge_s ${v} ${c(FIRST_TEMP)})`;
const nonneg = (v) => `(i32.ge_s ${v} (i32.const 0))`;
// defs.has(v): a temp defined exactly once.
const hasDef = (v) => `(i32.and ${isTemp(v)} (i32.eq ${AL('defc', `(select ${v} (i32.const 0) ${isTemp(v)})`)} (i32.const 1)))`;
// Use-slot iteration over an op record: body sees $us (slot address) and $uv (value >= 0).
let LBL = 0;
const forUses = (op, body) => {
  const k = LBL++;
  return `(local.set $um (call $oo_umask ${L(op, S.O)}))
  (block $ue${k} (loop $ul${k}
    (br_if $ue${k} (i32.eqz (local.get $um)))
    (local.set $us (i32.add ${op} (i32.shl (i32.ctz (local.get $um)) (i32.const 2))))
    (local.set $um (i32.and (local.get $um) (i32.sub (local.get $um) (i32.const 1))))
    (local.set $uv (i32.load (local.get $us)))
    (if ${nonneg(lg('uv'))} (then ${body}))
    (br $ul${k})))`;
};
const UL = '(local $um i32) (local $us i32) (local $uv i32)';
const M = (...slots) => slots.reduce((m, s) => m | (1 << s), 0);
const GLOBALS = ['ops', 'fb', 'bid', 'nar', 'defc', 'defo', 'defb', 'uses', 'outs', 'memo', 'gcv', 'gcl', 'gcn', 'eqt',
  'live', 'words', 'ltmp', 'dlog', 'dn', 'nops', 'opcap', 'nfast', 'nblk', 'nv', 'nvcap', 'stack', 'pool', 'poolend',
  'bail', 'kok', 'evok'];

function optWat() {
  LBL = 0;
  const H = isa.UOP_OPT;
  const hd = (k) => `(i32.load (i32.const ${H + 4 * HD[k]}))`;
  const hdSet = (k, v) => `(i32.store (i32.const ${H + 4 * HD[k]}) ${v})`;
  // Rewrites (uop-opt.js rewrite): every slot cleared, then the shape's own.
  const clearOp = (op) => [S.A, S.B, S.C, S.S, S.R, S.CIN, S.NZ, S.FCF, S.FC, S.FP, S.FA, S.FZ, S.FS, S.FO, S.X, S.N,
    S.W, S.DX, S.CC, S.K, S.M].map((s) => ST(op, s, c(NONE))).join(' ')
    + ` ${ST(op, S.I, c(0))} ${ST(op, S.IR, c(2))} ${ST(op, S.KR, c(2))} ${ST(op, S.MR, c(2))}`;
  const termUsesInto = (fa, fn) => `
    (if (i32.eq ${L(fa, F.TK)} ${c(TK_BCC)}) (then
      ${fn(L(fa, F.TA))}
      (if ${nonneg(L(fa, F.TB))} (then ${fn(L(fa, F.TB))}))))
    (if (i32.and (i32.eq ${L(fa, F.TK)} ${c(TK_EXIT)}) (i32.ne ${L(fa, F.TIPV)} ${c(NONE)})) (then ${fn(L(fa, F.TIPV))}))`;
  return `
;; ---- uop-opt-wasm.js: the µop optimizer's passes over isa.UOP_OPT ----
${GLOBALS.map((g) => `(global $oo_${g} (mut i32) (i32.const 0))`).join('\n')}
(func $oo_oa (param $id i32) (result i32) (i32.add ${gg('ops')} (i32.shl ${lg('id')} (i32.const 7))))
(func $oo_fa (param $fi i32) (result i32) (i32.add ${gg('fb')} (i32.mul ${lg('fi')} (i32.const ${FB_WORDS * 4}))))
;; uop-opt.js useFields, as a mask of record slots.
(func $oo_umask (param $o i32) (result i32)
  (if (i32.or (i32.or (i32.or ${isOp(lg('o'), 'movi', 'getr', 'gets', 'getsel')} ${isOp(lg('o'), 'getm', 'getf', 'getfw', 'step')})
                      ${isOp(lg('o'), 'reload', 'guard', 'check', 'flush')}) (i32.const 0))
    (then (return (i32.const 0))))
  (if ${isOp(lg('o'), 'putr', 'puts', 'putsel')} (then (return ${c(M(S.A))})))
  (if ${isOp(lg('o'), 'ld')} (then (return ${c(M(S.S, S.A, S.C))})))
  (if ${isOp(lg('o'), 'st')} (then (return ${c(M(S.S, S.A, S.C, S.B))})))
  (if ${isOp(lg('o'), 'rec', 'wrec', 'flagof')} (then (return ${c(M(S.A, S.B, S.S, S.R, S.CIN, S.NZ, S.FCF))})))
  (if ${isOp(lg('o'), 'wflags')} (then (return ${c(M(S.FC, S.FP, S.FA, S.FZ, S.FS, S.FO))})))
  (if ${isOp(lg('o'), 'grange')} (then (return ${c(M(S.S, S.X, S.N))})))
  ${c(M(S.A, S.B, S.C))})
(func $oo_opdef (param $op i32) (result i32)
  (if ${isOp(L(lg('op'), S.O), 'reload')} (then (return (i32.const -1))))
  (select ${L(lg('op'), S.D)} (i32.const -1) ${nonneg(L(lg('op'), S.D))}))
(func $oo_pure (param $op i32) (result i32)
  (local $o i32)
  ${ls('o', L(lg('op'), S.O))}
  (i32.or (i32.and (i32.ge_s ${lg('o')} (i32.const 1)) (i32.le_s ${lg('o')} (i32.const 37)))
          (i32.and ${isOp(lg('o'), 'ld')} (i32.eqz (i32.and ${L(lg('op'), S.FL)} ${c(FL_IMPURE_LD)})))))
(func $oo_get (param $fi i32) (param $i i32) (result i32)
  (i32.load (i32.add ${L(FA(lg('fi')), F.LP)} (i32.shl ${lg('i')} (i32.const 2)))))
(func $oo_len (param $fi i32) (result i32) ${L(FA(lg('fi')), F.LN)})
(func $oo_indexof (param $fi i32) (param $id i32) (result i32)
  (local $i i32) (local $n i32) (local $p i32)
  ${ls('n', `(call $oo_len ${lg('fi')})`)}
  ${ls('p', L(FA(lg('fi')), F.LP))}
  (block $e (loop $l
    (br_if $e (i32.ge_s ${lg('i')} ${lg('n')}))
    (if (i32.eq (i32.load ${lg('p')}) ${lg('id')}) (then (return ${lg('i')})))
    ${ls('p', `(i32.add ${lg('p')} (i32.const 4))`)}
    ${ls('i', `(i32.add ${lg('i')} (i32.const 1))`)}
    (br $l)))
  (i32.const -1))
(func $oo_remove (param $fi i32) (param $i i32)
  (local $f i32) (local $p i32) (local $n i32)
  ${ls('f', FA(lg('fi')))}
  ${ls('n', `(i32.sub ${L(lg('f'), F.LN)} (i32.const 1))`)}
  ${ls('p', `(i32.add ${L(lg('f'), F.LP)} (i32.shl ${lg('i')} (i32.const 2)))`)}
  (block $e (loop $l
    (br_if $e (i32.ge_s ${lg('i')} ${lg('n')}))
    (i32.store ${lg('p')} (i32.load offset=4 ${lg('p')}))
    ${ls('p', `(i32.add ${lg('p')} (i32.const 4))`)}
    ${ls('i', `(i32.add ${lg('i')} (i32.const 1))`)}
    (br $l)))
  ${ST(lg('f'), F.LN, lg('n'))})
;; Insert id before index i, moving the list to the pool's end when full.
(func $oo_insert (param $fi i32) (param $i i32) (param $id i32)
  (local $f i32) (local $n i32) (local $q i32) (local $cap i32) (local $np i32) (local $k i32)
  ${ls('f', FA(lg('fi')))}
  ${ls('n', L(lg('f'), F.LN))}
  (if (i32.ge_s ${lg('n')} ${L(lg('f'), F.CAP)}) (then
    ${ls('cap', `(i32.add (i32.shl ${lg('n')} (i32.const 1)) (i32.const 8))`)}
    ${ls('np', gg('pool'))}
    (if (i32.gt_u (i32.add ${lg('np')} (i32.shl ${lg('cap')} (i32.const 2))) ${gg('poolend')})
      (then (global.set $oo_bail (i32.const 1)) (return)))
    (global.set $oo_pool (i32.add ${lg('np')} (i32.shl ${lg('cap')} (i32.const 2))))
    (block $ce (loop $cl
      (br_if $ce (i32.ge_s ${lg('k')} ${lg('n')}))
      (i32.store (i32.add ${lg('np')} (i32.shl ${lg('k')} (i32.const 2))) (call $oo_get ${lg('fi')} ${lg('k')}))
      ${ls('k', `(i32.add ${lg('k')} (i32.const 1))`)}
      (br $cl)))
    ${ST(lg('f'), F.LP, lg('np'))}
    ${ST(lg('f'), F.CAP, lg('cap'))}))
  ${ls('q', `(i32.add ${L(lg('f'), F.LP)} (i32.shl ${lg('n')} (i32.const 2)))`)}
  ${ls('k', lg('n'))}
  (block $e (loop $l
    (br_if $e (i32.le_s ${lg('k')} ${lg('i')}))
    (i32.store ${lg('q')} (i32.load (i32.sub ${lg('q')} (i32.const 4))))
    ${ls('q', `(i32.sub ${lg('q')} (i32.const 4))`)}
    ${ls('k', `(i32.sub ${lg('k')} (i32.const 1))`)}
    (br $l)))
  (i32.store ${lg('q')} ${lg('id')})
  ${ST(lg('f'), F.LN, `(i32.add ${lg('n')} (i32.const 1))`)})
;; opUses(op).includes(v), v >= 0.
(func $oo_usesv (param $op i32) (param $v i32) (result i32)
  ${UL}
  (if (i32.and ${isOp(L(lg('op'), S.O), 'flush')} (i32.lt_s ${lg('v')} ${c(FIRST_TEMP)})) (then (return (i32.const 1))))
  ${forUses(lg('op'), `(if (i32.eq ${lg('uv')} ${lg('v')}) (then (return (i32.const 1))))`)}
  (i32.const 0))
;; Use counts: arr[v] += sign for every use of the op / the terminator / a block.
(func $oo_count_op (param $op i32) (param $arr i32) (param $sign i32)
  ${UL} (local $r i32) (local $p i32)
  ${forUses(lg('op'), `${ls('p', `(i32.add ${lg('arr')} (i32.shl ${lg('uv')} (i32.const 2)))`)}
    (i32.store ${lg('p')} (i32.add (i32.load ${lg('p')}) ${lg('sign')}))`)}
  (if ${isOp(L(lg('op'), S.O), 'flush')} (then
    (block $e (loop $l
      (br_if $e (i32.ge_s ${lg('r')} ${c(FIRST_TEMP)}))
      ${ls('p', `(i32.add ${lg('arr')} (i32.shl ${lg('r')} (i32.const 2)))`)}
      (i32.store ${lg('p')} (i32.add (i32.load ${lg('p')}) ${lg('sign')}))
      ${ls('r', `(i32.add ${lg('r')} (i32.const 1))`)}
      (br $l))))))
(func $oo_count1 (param $v i32) (param $arr i32) (param $sign i32)
  (local $p i32)
  (if ${nonneg(lg('v'))} (then
    ${ls('p', `(i32.add ${lg('arr')} (i32.shl ${lg('v')} (i32.const 2)))`)}
    (i32.store ${lg('p')} (i32.add (i32.load ${lg('p')}) ${lg('sign')})))))
(func $oo_count_block (param $fi i32) (param $arr i32) (param $sign i32)
  (local $i i32) (local $n i32) (local $fa i32)
  ${ls('n', `(call $oo_len ${lg('fi')})`)}
  (block $e (loop $l
    (br_if $e (i32.ge_s ${lg('i')} ${lg('n')}))
    (call $oo_count_op ${OA(`(call $oo_get ${lg('fi')} ${lg('i')})`)} ${lg('arr')} ${lg('sign')})
    ${ls('i', `(i32.add ${lg('i')} (i32.const 1))`)}
    (br $l)))
  ${ls('fa', FA(lg('fi')))}
  ${termUsesInto(lg('fa'), (v) => `(call $oo_count1 ${v} ${lg('arr')} ${lg('sign')})`)})
;; konst(v): the constant a single-def temp holds ($oo_kok 1), or none.
(func $oo_konst (param $v i32) (result i32)
  (local $op i32)
  (global.set $oo_kok (i32.const 0))
  (if (i32.eqz ${hasDef(lg('v'))}) (then (return (i32.const 0))))
  ${ls('op', OA(AL('defo', lg('v'))))}
  (if (i32.eqz ${isOp(L(lg('op'), S.O), 'movi')}) (then (return (i32.const 0))))
  (global.set $oo_kok (i32.const 1))
  ${L(lg('op'), S.I)})
;; defOp(v): its defining op's record, or 0.
(func $oo_defop (param $v i32) (result i32)
  (if (result i32) ${hasDef(lg('v'))} (then ${OA(AL('defo', lg('v')))}) (else (i32.const 0))))
(func $oo_boc (param $v i32) (result i32)
  (select (i32.const 0) (i32.sub (i32.const 32) (i32.clz ${lg('v')})) (i32.eqz ${lg('v')})))
(func $oo_max (param $a i32) (param $b i32) (result i32) (select ${lg('a')} ${lg('b')} (i32.gt_s ${lg('a')} ${lg('b')})))
(func $oo_min (param $a i32) (param $b i32) (result i32) (select ${lg('a')} ${lg('b')} (i32.lt_s ${lg('a')} ${lg('b')})))
;; bits(v, depth): an upper bound on the value's width (simplifyBlocks),
;; memoized at its first computation as the JS is.
(func $oo_bits (param $v i32) (param $dep i32) (result i32)
  (local $op i32) (local $r i32) (local $o i32) (local $x i64)
  (if (i32.lt_s ${lg('v')} (i32.const 0)) (then (return (i32.const 32))))
  (if (i32.lt_s ${lg('v')} ${c(NREG)}) (then
    ${ls('r', AL('nar', lg('v')))}
    (return (select ${lg('r')} (i32.const 32) ${lg('r')}))))
  (if (i32.lt_s ${lg('v')} ${c(FIRST_TEMP)}) (then (return (i32.const 32))))
  ${ls('r', AL('memo', lg('v')))}
  (if ${lg('r')} (then (return (i32.sub ${lg('r')} (i32.const 1)))))
  ${ls('r', c(32))}
  ${ls('op', `(call $oo_defop ${lg('v')})`)}
  (if (i32.and (i32.ne ${lg('op')} (i32.const 0)) (i32.lt_s ${lg('dep')} (i32.const 8))) (then
    ${ls('o', L(lg('op'), S.O))}
    (if ${isOp(lg('o'), 'movi')} (then ${ls('r', `(call $oo_boc ${L(lg('op'), S.I)})`)})
    (else (if ${isOp(lg('o'), 'andi')} (then ${ls('r', `(call $oo_min (call $oo_boc ${L(lg('op'), S.I)}) (call $oo_bits ${L(lg('op'), S.A)} (i32.add ${lg('dep')} (i32.const 1))))`)})
    (else (if ${isOp(lg('o'), 'and')} (then ${ls('r', `(call $oo_min (call $oo_bits ${L(lg('op'), S.A)} (i32.add ${lg('dep')} (i32.const 1))) (call $oo_bits ${L(lg('op'), S.B)} (i32.add ${lg('dep')} (i32.const 1))))`)})
    (else (if ${isOp(lg('o'), 'ld')} (then ${ls('r', L(lg('op'), S.W))})
    (else (if ${isOp(lg('o'), 'ext8h')} (then ${ls('r', c(8))})
    (else (if ${isOp(lg('o'), 'mov')} (then ${ls('r', `(call $oo_bits ${L(lg('op'), S.A)} (i32.add ${lg('dep')} (i32.const 1)))`)})
    (else (if ${isOp(lg('o'), 'cc', 'eq', 'ne', 'flagof', 'getf', 'imulov', 'parity')} (then ${ls('r', c(1))})
    (else (if ${isOp(lg('o'), 'shri')} (then
      ;; Math.max(0, bits - op.i), op.i as the number it is (a uint32 repr is positive).
      ${ls('x', `(i64.sub (i64.extend_i32_s (call $oo_bits ${L(lg('op'), S.A)} (i32.add ${lg('dep')} (i32.const 1))))
        (if (result i64) (i32.eq ${L(lg('op'), S.IR)} (i32.const 1)) (then (i64.extend_i32_u ${L(lg('op'), S.I)}))
          (else (i64.extend_i32_s ${L(lg('op'), S.I)}))))`)}
      ${ls('r', `(if (result i32) (i64.lt_s ${lg('x')} (i64.const 0)) (then (i32.const 0)) (else (i32.wrap_i64 ${lg('x')})))`)})
    (else (if ${isOp(lg('o'), 'or', 'xor')} (then ${ls('r', `(call $oo_max (call $oo_bits ${L(lg('op'), S.A)} (i32.add ${lg('dep')} (i32.const 1))) (call $oo_bits ${L(lg('op'), S.B)} (i32.add ${lg('dep')} (i32.const 1))))`)})
    (else (if ${isOp(lg('o'), 'merge8l')} (then ${ls('r', `(call $oo_max (i32.const 8) (call $oo_bits ${L(lg('op'), S.A)} (i32.add ${lg('dep')} (i32.const 1))))`)})
    (else (if ${isOp(lg('o'), 'merge8h', 'merge16')} (then ${ls('r', `(call $oo_max (i32.const 16) (call $oo_bits ${L(lg('op'), S.A)} (i32.add ${lg('dep')} (i32.const 1))))`)})
    (else (if ${isOp(lg('o'), 'addim')} (then ${ls('r', `(call $oo_boc ${L(lg('op'), S.M)})`)}))))))))))))))))))))))))))
  ${AS('memo', lg('v'), `(i32.add ${lg('r')} (i32.const 1))`)}
  ${lg('r')})
(func $oo_parity (param $v i32) (result i32)
  (local $x i32)
  ${ls('x', `(i32.and ${lg('v')} (i32.const 0xFF))`)}
  ${ls('x', `(i32.xor ${lg('x')} (i32.shr_u ${lg('x')} (i32.const 4)))`)}
  ${ls('x', `(i32.xor ${lg('x')} (i32.shr_u ${lg('x')} (i32.const 2)))`)}
  ${ls('x', `(i32.xor ${lg('x')} (i32.shr_u ${lg('x')} (i32.const 1)))`)}
  (i32.xor (i32.and ${lg('x')} (i32.const 1)) (i32.const 1)))
;; uop-ref.js cond. An unknown cc throws there: a bail here.
(func $oo_cond (param $cc i32) (param $a i32) (param $b i32) (param $w i32) (result i32)
  (local $m i32) (local $ua i32) (local $ub i32) (local $sh i32) (local $sa i32) (local $sb i32)
  (if (i32.eq ${lg('w')} ${c(NONE)}) (then (global.set $oo_bail (i32.const 1)) (return (i32.const 0))))
  ${ls('m', `(select (i32.const -1) (i32.sub (i32.shl (i32.const 1) ${lg('w')}) (i32.const 1)) (i32.eq ${lg('w')} (i32.const 32)))`)}
  ${ls('ua', `(i32.and ${lg('a')} ${lg('m')})`)}
  ${ls('ub', `(i32.and ${lg('b')} ${lg('m')})`)}
  ${ls('sh', `(i32.sub (i32.const 32) ${lg('w')})`)}
  ${ls('sa', `(i32.shr_s (i32.shl ${lg('a')} ${lg('sh')}) ${lg('sh')})`)}
  ${ls('sb', `(i32.shr_s (i32.shl ${lg('b')} ${lg('sh')}) ${lg('sh')})`)}
  (block $b17 (block $b16 (block $b15 (block $b14 (block $b13 (block $b12 (block $b11 (block $b10 (block $b9
  (block $b8 (block $b7 (block $b6 (block $b5 (block $b4 (block $b3 (block $b2 (block $b1 (block $b0
    (br_table $b0 $b1 $b2 $b3 $b4 $b5 $b6 $b7 $b8 $b9 $b10 $b11 $b12 $b13 $b14 $b15 $b16 $b17 ${lg('cc')}))
    (br $b17))
    (return (i32.ne ${lg('ua')} (i32.const 0))))
    (return (i32.eqz ${lg('ua')})))
    (return (i32.eq ${lg('ua')} ${lg('ub')})))
    (return (i32.ne ${lg('ua')} ${lg('ub')})))
    (return (i32.lt_u ${lg('ua')} ${lg('ub')})))
    (return (i32.le_u ${lg('ua')} ${lg('ub')})))
    (return (i32.gt_u ${lg('ua')} ${lg('ub')})))
    (return (i32.ge_u ${lg('ua')} ${lg('ub')})))
    (return (i32.lt_s ${lg('sa')} ${lg('sb')})))
    (return (i32.le_s ${lg('sa')} ${lg('sb')})))
    (return (i32.gt_s ${lg('sa')} ${lg('sb')})))
    (return (i32.ge_s ${lg('sa')} ${lg('sb')})))
    (return (i32.and (i32.shr_u ${lg('ua')} (i32.sub ${lg('w')} (i32.const 1))) (i32.const 1))))
    (return (i32.eqz (i32.and (i32.shr_u ${lg('ua')} (i32.sub ${lg('w')} (i32.const 1))) (i32.const 1)))))
    (return (call $oo_parity ${lg('ua')})))
    (return (i32.eqz (call $oo_parity ${lg('ua')}))))
  (global.set $oo_bail (i32.const 1))
  (i32.const 0))
;; evalPure: the value ($oo_evok 1), or none.
(func $oo_eval (param $op i32) (param $a i32) (param $b i32) (result i32)
  (local $o i32) (local $i i32)
  (global.set $oo_evok (i32.const 1))
  ${ls('o', L(lg('op'), S.O))}
  ${ls('i', L(lg('op'), S.I))}
  (if ${isOp(lg('o'), 'mov')} (then (return ${lg('a')})))
  (if ${isOp(lg('o'), 'add')} (then (return (i32.add ${lg('a')} ${lg('b')}))))
  (if ${isOp(lg('o'), 'sub')} (then (return (i32.sub ${lg('a')} ${lg('b')}))))
  (if ${isOp(lg('o'), 'and')} (then (return (i32.and ${lg('a')} ${lg('b')}))))
  (if ${isOp(lg('o'), 'or')} (then (return (i32.or ${lg('a')} ${lg('b')}))))
  (if ${isOp(lg('o'), 'xor')} (then (return (i32.xor ${lg('a')} ${lg('b')}))))
  (if ${isOp(lg('o'), 'mul')} (then (return (i32.mul ${lg('a')} ${lg('b')}))))
  (if ${isOp(lg('o'), 'mulhu')} (then (return (i32.wrap_i64 (i64.shr_u (i64.mul (i64.extend_i32_u ${lg('a')}) (i64.extend_i32_u ${lg('b')})) (i64.const 32))))))
  (if ${isOp(lg('o'), 'mulhs')} (then (return (i32.wrap_i64 (i64.shr_s (i64.mul (i64.extend_i32_s ${lg('a')}) (i64.extend_i32_s ${lg('b')})) (i64.const 32))))))
  (if ${isOp(lg('o'), 'eq')} (then (return (i32.eq ${lg('a')} ${lg('b')}))))
  (if ${isOp(lg('o'), 'ne')} (then (return (i32.ne ${lg('a')} ${lg('b')}))))
  (if ${isOp(lg('o'), 'addi')} (then (return (i32.add ${lg('a')} ${lg('i')}))))
  (if ${isOp(lg('o'), 'subi')} (then (return (i32.sub ${lg('a')} ${lg('i')}))))
  (if ${isOp(lg('o'), 'andi')} (then (return (i32.and ${lg('a')} ${lg('i')}))))
  (if ${isOp(lg('o'), 'ori')} (then (return (i32.or ${lg('a')} ${lg('i')}))))
  (if ${isOp(lg('o'), 'xori')} (then (return (i32.xor ${lg('a')} ${lg('i')}))))
  (if ${isOp(lg('o'), 'shli')} (then (return (i32.shl ${lg('a')} ${lg('i')}))))
  (if ${isOp(lg('o'), 'shri')} (then (return (i32.shr_u ${lg('a')} ${lg('i')}))))
  (if ${isOp(lg('o'), 'sari')} (then (return (i32.shr_s ${lg('a')} ${lg('i')}))))
  (if ${isOp(lg('o'), 'sx8')} (then (return (i32.extend8_s ${lg('a')}))))
  (if ${isOp(lg('o'), 'sx16')} (then (return (i32.extend16_s ${lg('a')}))))
  (if ${isOp(lg('o'), 'ext8h')} (then (return (i32.and (i32.shr_u ${lg('a')} (i32.const 8)) (i32.const 0xFF)))))
  (if ${isOp(lg('o'), 'merge16')} (then (return (i32.or (i32.and ${lg('a')} (i32.const 0xFFFF0000)) (i32.and ${lg('b')} (i32.const 0xFFFF))))))
  (if ${isOp(lg('o'), 'merge8l')} (then (return (i32.or (i32.and ${lg('a')} (i32.const 0xFFFFFF00)) (i32.and ${lg('b')} (i32.const 0xFF))))))
  (if ${isOp(lg('o'), 'merge8h')} (then (return (i32.or (i32.and ${lg('a')} (i32.const 0xFFFF00FF)) (i32.shl (i32.and ${lg('b')} (i32.const 0xFF)) (i32.const 8))))))
  (if ${isOp(lg('o'), 'addi16')} (then (return (i32.and (i32.add ${lg('a')} ${lg('i')}) (i32.const 0xFFFF)))))
  (if ${isOp(lg('o'), 'addi8')} (then (return (i32.and (i32.add ${lg('a')} ${lg('i')}) (i32.const 0xFF)))))
  (if ${isOp(lg('o'), 'cc')} (then (return (call $oo_cond ${L(lg('op'), S.CC)} ${lg('a')}
    (select ${lg('b')} ${lg('i')} ${nonneg(L(lg('op'), S.B))}) ${L(lg('op'), S.W)}))))
  (global.set $oo_evok (i32.const 0))
  (i32.const 0))
(func $oo_rw_movi (param $op i32) (param $i i32) (param $ir i32)
  ${clearOp(lg('op'))}
  ${ST(lg('op'), S.O, c(OP.movi))} ${ST(lg('op'), S.I, lg('i'))} ${ST(lg('op'), S.IR, lg('ir'))}
  ${ST(lg('op'), S.FL, c(FL_REWRITTEN))} ${ST(lg('op'), S.SH, c(SH_MOVI))})
(func $oo_rw_mov (param $op i32) (param $a i32)
  ${clearOp(lg('op'))}
  ${ST(lg('op'), S.O, c(OP.mov))} ${ST(lg('op'), S.A, lg('a'))}
  ${ST(lg('op'), S.FL, c(FL_REWRITTEN))} ${ST(lg('op'), S.SH, c(SH_MOV))})
(func $oo_rw_imm (param $op i32) (param $o i32) (param $a i32) (param $i i32) (param $ir i32)
  ${clearOp(lg('op'))}
  ${ST(lg('op'), S.O, lg('o'))} ${ST(lg('op'), S.A, lg('a'))} ${ST(lg('op'), S.I, lg('i'))} ${ST(lg('op'), S.IR, lg('ir'))}
  ${ST(lg('op'), S.W, c(32))} ${ST(lg('op'), S.FL, c(FL_REWRITTEN))} ${ST(lg('op'), S.SH, c(SH_IMM))})
;; fwd(D, [r]) (simplifyBlocks): may the op at index i of block fi read D's
;; operand r in place of D's result?
(func $oo_fwd (param $D i32) (param $r i32) (param $fi i32) (param $i i32) (result i32)
  (local $dd i32) (local $eb i32) (local $did i32) (local $j i32) (local $k i32) (local $x i32) (local $jd i32)
  ${ls('dd', L(lg('D'), S.D))}
  (if (i32.eqz ${hasDef(lg('dd'))}) (then (return (i32.const 0))))
  ${ls('eb', AL('defb', lg('dd')))}
  ${ls('did', `(i32.shr_u (i32.sub ${lg('D')} ${gg('ops')}) (i32.const 7))`)}
  ${ls('j', `(select (call $oo_indexof ${lg('fi')} ${lg('did')}) (i32.const -1) (i32.eq ${lg('eb')} ${lg('fi')}))`)}
  (if (i32.and ${nonneg(lg('j'))} (i32.lt_s ${lg('j')} ${lg('i')})) (then
    ${ls('k', `(i32.add ${lg('j')} (i32.const 1))`)}
    (block $e (loop $l
      (br_if $e (i32.ge_s ${lg('k')} ${lg('i')}))
      ${ls('x', OA(`(call $oo_get ${lg('fi')} ${lg('k')})`))}
      (if (i32.or ${isOp(L(lg('x'), S.O), 'reload')} (i32.eq (call $oo_opdef ${lg('x')}) ${lg('r')}))
        (then (return (i32.const 0))))
      ${ls('k', `(i32.add ${lg('k')} (i32.const 1))`)}
      (br $l)))
    (return (i32.const 1))))
  ${ls('jd', `(call $oo_indexof ${lg('eb')} ${lg('did')})`)}
  (if (i32.eqz ${hasDef(lg('r'))}) (then (return (i32.const 0))))
  (if (i32.ne ${AL('defb', lg('r'))} ${lg('eb')}) (then (return (i32.const 0))))
  (i32.lt_s (call $oo_indexof ${lg('eb')} ${AL('defo', lg('r'))}) ${lg('jd')}))
(func $oo_ismask (param $m i32) (result i32)
  (i32.and (i32.ne ${lg('m')} (i32.const 0)) (i32.eqz (i32.and ${lg('m')} (i32.add ${lg('m')} (i32.const 1))))))
;; algebra (uop-opt.js): 1 when it changed the op at index i of block fi.
(func $oo_algebra (param $op i32) (param $fi i32) (param $i i32) (result i32)
  (local $o i32) (local $kb i32) (local $kbok i32) (local $ka i32) (local $kaok i32) (local $imm i32)
  (local $D i32) (local $E i32) (local $Bd i32) (local $C i32) (local $m i32) (local $t i32) (local $nid i32)
  (local $lim i32) (local $MM i32) (local $n i32)
  ${ls('o', L(lg('op'), S.O))}
  (if ${nonneg(L(lg('op'), S.B))} (then ${ls('kb', `(call $oo_konst ${L(lg('op'), S.B)})`)} ${ls('kbok', gg('kok'))}))
  (if ${nonneg(L(lg('op'), S.A))} (then ${ls('ka', `(call $oo_konst ${L(lg('op'), S.A)})`)} ${ls('kaok', gg('kok'))}))
  ${ls('imm', `(select ${c(OP.addi)} (select ${c(OP.andi)} (select ${c(OP.ori)} (select ${c(OP.xori)} (i32.const 0)
     ${isOp(lg('o'), 'xor')}) ${isOp(lg('o'), 'or')}) ${isOp(lg('o'), 'and')}) ${isOp(lg('o'), 'add')})`)}
  (if (i32.and (i32.ne ${lg('imm')} (i32.const 0)) ${lg('kbok')}) (then
    (call $oo_rw_imm ${lg('op')} ${lg('imm')} ${L(lg('op'), S.A)} ${lg('kb')} (i32.const 0)) (return (i32.const 1))))
  (if (i32.and (i32.ne ${lg('imm')} (i32.const 0)) ${lg('kaok')}) (then
    (call $oo_rw_imm ${lg('op')} ${lg('imm')} ${L(lg('op'), S.B)} ${lg('ka')} (i32.const 0)) (return (i32.const 1))))
  (if (i32.and ${isOp(lg('o'), 'xor', 'sub')} (i32.eq ${L(lg('op'), S.A)} ${L(lg('op'), S.B)})) (then
    (call $oo_rw_movi ${lg('op')} (i32.const 0) (i32.const 0)) (return (i32.const 1))))
  (if (i32.and ${isOp(lg('o'), 'and', 'or')} (i32.eq ${L(lg('op'), S.A)} ${L(lg('op'), S.B)})) (then
    (call $oo_rw_mov ${lg('op')} ${L(lg('op'), S.A)}) (return (i32.const 1))))
  (if (i32.and ${isOp(lg('o'), 'sub')} ${lg('kbok')}) (then
    (call $oo_rw_imm ${lg('op')} ${c(OP.addi)} ${L(lg('op'), S.A)} (i32.sub (i32.const 0) ${lg('kb')}) (i32.const 0)) (return (i32.const 1))))
  (if ${isOp(lg('o'), 'subi')} (then
    (call $oo_rw_imm ${lg('op')} ${c(OP.addi)} ${L(lg('op'), S.A)} (i32.sub (i32.const 0) ${L(lg('op'), S.I)}) (i32.const 0)) (return (i32.const 1))))
  (if (i32.and ${isOp(lg('o'), 'addi', 'ori', 'xori', 'shli', 'shri', 'sari')} (i32.eqz ${L(lg('op'), S.I)})) (then
    (call $oo_rw_mov ${lg('op')} ${L(lg('op'), S.A)}) (return (i32.const 1))))
  (if (i32.and (i32.eqz ${isOp(lg('o'), 'movi')}) ${nonneg(L(lg('op'), S.A))}) (then
    ${ls('D', `(call $oo_defop ${L(lg('op'), S.A)})`)}))
  (if ${isOp(lg('o'), 'andi')} (then
    ${ls('m', L(lg('op'), S.I))}
    (if (i32.eq ${lg('m')} (i32.const -1)) (then (call $oo_rw_mov ${lg('op')} ${L(lg('op'), S.A)}) (return (i32.const 1))))
    (if (call $oo_ismask ${lg('m')}) (then
      (if (i32.le_s (call $oo_bits ${L(lg('op'), S.A)} (i32.const 0)) (call $oo_boc ${lg('m')})) (then
        (call $oo_rw_mov ${lg('op')} ${L(lg('op'), S.A)}) (return (i32.const 1))))))
    (if ${lg('D')} (then (if ${isOp(L(lg('D'), S.O), 'andi')} (then
      (if (call $oo_fwd ${lg('D')} ${L(lg('D'), S.A)} ${lg('fi')} ${lg('i')}) (then
        (call $oo_rw_imm ${lg('op')} ${c(OP.andi)} ${L(lg('D'), S.A)} (i32.and ${L(lg('D'), S.I)} ${L(lg('op'), S.I)}) (i32.const 0))
        (return (i32.const 1))))))))
    (if (i32.and (i32.and ${gg('stack')} (call $oo_ismask ${lg('m')})) (i32.ne ${lg('D')} (i32.const 0))) (then
      (if ${isOp(L(lg('D'), S.O), 'addi')} (then
        ${ls('E', `(call $oo_defop ${L(lg('D'), S.A)})`)}
        (if ${lg('E')} (then (if (i32.and ${isOp(L(lg('E'), S.O), 'andi')} (i32.eq ${L(lg('E'), S.I)} ${lg('m')})) (then
          (if (call $oo_fwd ${lg('E')} ${L(lg('E'), S.A)} ${lg('fi')} ${lg('i')}) (then
            (if (call $oo_fwd ${lg('D')} ${L(lg('D'), S.A)} ${lg('fi')} ${lg('i')}) (then
              ;; B.temp(), and the new op lands just ahead of this one.
              ${ls('t', gg('nv'))}
              (if (i32.ge_s ${lg('t')} ${gg('nvcap')}) (then (global.set $oo_bail (i32.const 1)) (return (i32.const 0))))
              (global.set $oo_nv (i32.add ${lg('t')} (i32.const 1)))
              ${ls('nid', gg('nops'))}
              (if (i32.ge_s ${lg('nid')} ${gg('opcap')}) (then (global.set $oo_bail (i32.const 1)) (return (i32.const 0))))
              (global.set $oo_nops (i32.add ${lg('nid')} (i32.const 1)))
              ${ls('n', OA(lg('nid')))}
              (call $oo_rw_imm ${lg('n')} ${c(OP.addi)} ${L(lg('E'), S.A)} ${L(lg('D'), S.I)} ${L(lg('D'), S.IR)})
              ${ST(lg('n'), S.D, lg('t'))} ${ST(lg('n'), S.FL, c(0))} ${ST(lg('n'), S.SH, c(0))}
              (call $oo_insert ${lg('fi')} ${lg('i')} ${lg('nid')})
              ${ST(lg('op'), S.A, lg('t'))}
              (return (i32.const 1))))))))))))))))
  (if (i32.and ${isOp(lg('o'), 'addi')} (i32.ne ${lg('D')} (i32.const 0))) (then
    (if ${isOp(L(lg('D'), S.O), 'addi')} (then
      (if (call $oo_fwd ${lg('D')} ${L(lg('D'), S.A)} ${lg('fi')} ${lg('i')}) (then
        (call $oo_rw_imm ${lg('op')} ${c(OP.addi)} ${L(lg('D'), S.A)}
          ;; (D.i + op.i) | 0: an absent operand makes it NaN, so 0.
          (select (i32.add ${L(lg('D'), S.I)} ${L(lg('op'), S.I)}) (i32.const 0)
            (i32.and (i32.ne ${L(lg('D'), S.IR)} (i32.const 2)) (i32.ne ${L(lg('op'), S.IR)} (i32.const 2))))
          (i32.const 0))
        (return (i32.const 1))))))))
  (if ${isOp(lg('o'), 'merge16', 'merge8l')} (then
    ${ls('lim', `(select (i32.const 16) (i32.const 8) ${isOp(lg('o'), 'merge16')})`)}
    ${ls('MM', `(select (i32.const 0xFFFF) (i32.const 0xFF) ${isOp(lg('o'), 'merge16')})`)}
    (if (i32.le_s (call $oo_bits ${L(lg('op'), S.A)} (i32.const 0)) ${lg('lim')}) (then
      (if (i32.le_s (call $oo_bits ${L(lg('op'), S.B)} (i32.const 0)) ${lg('lim')}) (then
        (call $oo_rw_mov ${lg('op')} ${L(lg('op'), S.B)}) (return (i32.const 1))))))
    (if (i32.eq ${L(lg('op'), S.A)} ${L(lg('op'), S.B)}) (then
      (call $oo_rw_mov ${lg('op')} ${L(lg('op'), S.A)}) (return (i32.const 1))))
    (if ${lg('D')} (then (if (i32.eq ${L(lg('D'), S.O)} ${lg('o')}) (then
      (if (call $oo_fwd ${lg('D')} ${L(lg('D'), S.A)} ${lg('fi')} ${lg('i')}) (then
        ${ST(lg('op'), S.A, L(lg('D'), S.A))} (return (i32.const 1))))))))
    (if ${nonneg(L(lg('op'), S.B))} (then ${ls('Bd', `(call $oo_defop ${L(lg('op'), S.B)})`)}))
    (if ${lg('Bd')} (then
      (if (i32.and (i32.and ${isOp(L(lg('Bd'), S.O), 'andi')} (i32.eq ${L(lg('Bd'), S.I)} ${lg('MM')}))
                   (i32.eq ${L(lg('Bd'), S.A)} ${L(lg('op'), S.A)})) (then
        (if (call $oo_fwd ${lg('Bd')} ${L(lg('Bd'), S.A)} ${lg('fi')} ${lg('i')}) (then
          (call $oo_rw_mov ${lg('op')} ${L(lg('op'), S.A)}) (return (i32.const 1))))))
      (if (i32.and ${isOp(L(lg('Bd'), S.O), 'xori', 'ori')}
                   (i32.eqz (i32.and ${L(lg('Bd'), S.I)} (i32.xor ${lg('MM')} (i32.const -1))))) (then
        ${ls('C', `(call $oo_defop ${L(lg('Bd'), S.A)})`)}
        (if ${lg('C')} (then
          (if (i32.and (i32.and ${isOp(L(lg('C'), S.O), 'andi')} (i32.eq ${L(lg('C'), S.I)} ${lg('MM')}))
                       (i32.eq ${L(lg('C'), S.A)} ${L(lg('op'), S.A)})) (then
            (if (call $oo_fwd ${lg('C')} ${L(lg('C'), S.A)} ${lg('fi')} ${lg('i')}) (then
              (if (call $oo_fwd ${lg('Bd')} ${L(lg('Bd'), S.A)} ${lg('fi')} ${lg('i')}) (then
                (call $oo_rw_imm ${lg('op')} ${L(lg('Bd'), S.O)} ${L(lg('op'), S.A)} ${L(lg('Bd'), S.I)} ${L(lg('Bd'), S.IR)})
                (return (i32.const 1))))))))))))
      (if (i32.and ${isOp(L(lg('Bd'), S.O), 'andi')} (i32.eq (i32.and ${L(lg('Bd'), S.I)} ${lg('MM')}) ${lg('MM')})) (then
        (if (call $oo_fwd ${lg('Bd')} ${L(lg('Bd'), S.A)} ${lg('fi')} ${lg('i')}) (then
          ${ST(lg('op'), S.B, L(lg('Bd'), S.A))} (return (i32.const 1))))))))))
  (if ${isOp(lg('o'), 'sx8')} (then (if (i32.le_s (call $oo_bits ${L(lg('op'), S.A)} (i32.const 0)) (i32.const 7)) (then
    (call $oo_rw_mov ${lg('op')} ${L(lg('op'), S.A)}) (return (i32.const 1))))))
  (if ${isOp(lg('o'), 'sx16')} (then (if (i32.le_s (call $oo_bits ${L(lg('op'), S.A)} (i32.const 0)) (i32.const 15)) (then
    (call $oo_rw_mov ${lg('op')} ${L(lg('op'), S.A)}) (return (i32.const 1))))))
  (if (i32.and ${isOp(lg('o'), 'getm')} (i32.ne ${L(lg('op'), S.KR)} (i32.const 2))) (then
    (call $oo_rw_movi ${lg('op')} ${L(lg('op'), S.K)} ${L(lg('op'), S.KR)}) (return (i32.const 1))))
  (i32.const 0))
(func $oo_log (param $v i32) (param $delta i32)
  ${AS('dlog', `(i32.shl ${gg('dn')} (i32.const 1))`, lg('v'))}
  ${AS('dlog', `(i32.add (i32.shl ${gg('dn')} (i32.const 1)) (i32.const 1))`, lg('delta'))}
  (global.set $oo_dn (i32.add ${gg('dn')} (i32.const 1))))
;; coalesce (uop-opt.js): \`t = f(...); ...; r = mov t\` -> f writes r. Use
;; counts are read from $oo_outs as they stood before the block's coalescing;
;; what it changes goes to DLOG and is applied after.
(func $oo_coalesce (param $fi i32) (result i32)
  ${UL}
  (local $chg i32) (local $i i32) (local $mv i32) (local $t i32) (local $r i32) (local $j i32) (local $src i32)
  (local $k i32) (local $x i32) (local $ok i32) (local $local i32) (local $redef i32) (local $tu i32) (local $nr i32)
  (local $fa i32)
  ${ls('fa', FA(lg('fi')))}
  (block $done (loop $each
    (br_if $done (i32.ge_s ${lg('i')} (call $oo_len ${lg('fi')})))
    (block $next
      ${ls('mv', OA(`(call $oo_get ${lg('fi')} ${lg('i')})`))}
      (br_if $next (i32.eqz ${isOp(L(lg('mv'), S.O), 'mov')}))
      (br_if $next (i32.lt_s ${L(lg('mv'), S.D)} (i32.const 0)))
      (br_if $next (i32.lt_s ${L(lg('mv'), S.A)} ${c(FIRST_TEMP)}))
      (br_if $next (i32.eq ${L(lg('mv'), S.D)} ${L(lg('mv'), S.A)}))
      ${ls('t', L(lg('mv'), S.A))}
      ${ls('r', L(lg('mv'), S.D))}
      ${ls('j', `(i32.sub ${lg('i')} (i32.const 1))`)}
      (block $fe (loop $fl
        (br_if $fe (i32.lt_s ${lg('j')} (i32.const 0)))
        (br_if $fe (i32.eq (call $oo_opdef ${OA(`(call $oo_get ${lg('fi')} ${lg('j')})`)}) ${lg('t')}))
        ${ls('j', `(i32.sub ${lg('j')} (i32.const 1))`)}
        (br $fl)))
      (br_if $next (i32.lt_s ${lg('j')} (i32.const 0)))
      ${ls('src', OA(`(call $oo_get ${lg('fi')} ${lg('j')})`))}
      (br_if $next (i32.and (i32.eqz (call $oo_pure ${lg('src')})) (i32.eqz ${isOp(L(lg('src'), S.O), 'ld')})))
      ${ls('ok', c(1))}
      ${ls('k', `(i32.add ${lg('j')} (i32.const 1))`)}
      (block $be (loop $bl
        (br_if $be (i32.or (i32.ge_s ${lg('k')} ${lg('i')}) (i32.eqz ${lg('ok')})))
        ${ls('x', OA(`(call $oo_get ${lg('fi')} ${lg('k')})`))}
        (if (i32.or (i32.or (call $oo_usesv ${lg('x')} ${lg('r')}) (i32.eq (call $oo_opdef ${lg('x')}) ${lg('r')}))
                    (call $oo_usesv ${lg('x')} ${lg('t')})) (then ${ls('ok', c(0))}))
        (if (i32.ne ${L(lg('x'), S.DX)} ${c(NONE)}) (then ${ls('ok', c(0))}))
        (if ${isOp(L(lg('x'), S.O), 'reload', 'flush')} (then ${ls('ok', c(0))}))
        ${ls('k', `(i32.add ${lg('k')} (i32.const 1))`)}
        (br $bl)))
      (br_if $next (i32.eqz ${lg('ok')}))
      ${ls('local', c(0))} ${ls('redef', c(0))}
      ${ls('k', `(i32.add ${lg('i')} (i32.const 1))`)}
      (block $ae (loop $al
        (br_if $ae (i32.ge_s ${lg('k')} (call $oo_len ${lg('fi')})))
        ${ls('x', OA(`(call $oo_get ${lg('fi')} ${lg('k')})`))}
        (if (call $oo_usesv ${lg('x')} ${lg('t')}) (then
          (if ${lg('redef')} (then ${ls('ok', c(0))} (br $ae)))
          ${ls('local', `(i32.add ${lg('local')} (i32.const 1))`)}))
        (if (i32.eq (call $oo_opdef ${lg('x')}) ${lg('r')}) (then ${ls('redef', c(1))}))
        ${ls('k', `(i32.add ${lg('k')} (i32.const 1))`)}
        (br $al)))
      (br_if $next (i32.eqz ${lg('ok')}))
      ${ls('tu', c(0))}
      ${termUsesInto(lg('fa'), (v) => `(if (i32.eq ${v} ${lg('t')}) (then ${ls('tu', `(i32.add ${lg('tu')} (i32.const 1))`)}))`)}
      (br_if $next (i32.and (i32.ne ${lg('tu')} (i32.const 0)) ${lg('redef')}))
      (br_if $next (i32.ne ${AL('outs', lg('t'))} (i32.add (i32.add (i32.const 1) ${lg('local')}) ${lg('tu')})))
      ${ST(lg('src'), S.D, lg('r'))}
      ${ls('nr', c(0))}
      ${ls('k', `(i32.add ${lg('i')} (i32.const 1))`)}
      (block $me (loop $ml
        (br_if $me (i32.ge_s ${lg('k')} (call $oo_len ${lg('fi')})))
        ${ls('x', OA(`(call $oo_get ${lg('fi')} ${lg('k')})`))}
        ${forUses(lg('x'), `(if (i32.eq ${lg('uv')} ${lg('t')}) (then (i32.store ${lg('us')} ${lg('r')}) ${ls('nr', `(i32.add ${lg('nr')} (i32.const 1))`)}))`)}
        ${ls('k', `(i32.add ${lg('k')} (i32.const 1))`)}
        (br $ml)))
      ;; mapTermUses: bcc a always, b when >= 0; exit ipv when present.
      (if (i32.eq ${L(lg('fa'), F.TK)} ${c(TK_BCC)}) (then
        (if (i32.eq ${L(lg('fa'), F.TA)} ${lg('t')}) (then ${ST(lg('fa'), F.TA, lg('r'))} ${ls('nr', `(i32.add ${lg('nr')} (i32.const 1))`)}))
        (if (i32.and ${nonneg(L(lg('fa'), F.TB))} (i32.eq ${L(lg('fa'), F.TB)} ${lg('t')})) (then ${ST(lg('fa'), F.TB, lg('r'))} ${ls('nr', `(i32.add ${lg('nr')} (i32.const 1))`)}))))
      (if (i32.and (i32.eq ${L(lg('fa'), F.TK)} ${c(TK_EXIT)}) (i32.eq ${L(lg('fa'), F.TIPV)} ${lg('t')})) (then
        ${ST(lg('fa'), F.TIPV, lg('r'))} ${ls('nr', `(i32.add ${lg('nr')} (i32.const 1))`)}))
      ;; post - pre: the mov's uses go, t's replaced uses become r's.
      ${forUses(lg('mv'), `(call $oo_log ${lg('uv')} (i32.const -1))`)}
      (call $oo_log ${lg('t')} (i32.sub (i32.const 0) ${lg('nr')}))
      (call $oo_log ${lg('r')} ${lg('nr')})
      (call $oo_remove ${lg('fi')} ${lg('i')})
      ${ls('i', `(i32.sub ${lg('i')} (i32.const 1))`)}
      ${ls('chg', `(i32.add ${lg('chg')} (i32.const 1))`)})
    ${ls('i', `(i32.add ${lg('i')} (i32.const 1))`)}
    (br $each)))
  ${lg('chg')})
(func $oo_zero (param $p i32) (param $n i32)
  (block $e (loop $l
    (br_if $e (i32.le_s ${lg('n')} (i32.const 0)))
    (i32.store ${lg('p')} (i32.const 0))
    ${ls('p', `(i32.add ${lg('p')} (i32.const 4))`)}
    ${ls('n', `(i32.sub ${lg('n')} (i32.const 1))`)}
    (br $l))))
(func $oo_fill (param $p i32) (param $n i32) (param $v i32)
  (block $e (loop $l
    (br_if $e (i32.le_s ${lg('n')} (i32.const 0)))
    (i32.store ${lg('p')} ${lg('v')})
    ${ls('p', `(i32.add ${lg('p')} (i32.const 4))`)}
    ${ls('n', `(i32.sub ${lg('n')} (i32.const 1))`)}
    (br $l))))
(func $oo_gc_clear
  (local $k i32)
  (block $e (loop $l
    (br_if $e (i32.ge_s ${lg('k')} ${gg('gcn')}))
    ${AS('gcv', AL('gcl', lg('k')), c(-1))}
    ${ls('k', `(i32.add ${lg('k')} (i32.const 1))`)}
    (br $l)))
  (global.set $oo_gcn (i32.const 0)))
;; simplifyBlocks (uop-opt.js): the number of changes.
(func $oo_simplify (result i32)
  ${UL}
  (local $chg i32) (local $fi i32) (local $i i32) (local $op i32) (local $o i32) (local $d i32) (local $v i32)
  (local $dop i32) (local $ka i32) (local $kaok i32) (local $kb i32) (local $kbok i32) (local $needb i32) (local $val i32)
  (local $r i32) (local $k i32) (local $fa i32) (local $n i32) (local $id i32) (local $isne i32) (local $taken i32)
  ;; tempDefs, useCounts (twice: uses for branch folding, outs for coalesce).
  (call $oo_zero ${gg('defc')} ${gg('nvcap')})
  (call $oo_zero ${gg('uses')} ${gg('nvcap')})
  (call $oo_zero ${gg('memo')} ${gg('nvcap')})
  (block $te (loop $tl
    (br_if $te (i32.ge_s ${lg('fi')} ${gg('nfast')}))
    ${ls('n', `(call $oo_len ${lg('fi')})`)}
    ${ls('i', c(0))}
    (block $oe (loop $ol
      (br_if $oe (i32.ge_s ${lg('i')} ${lg('n')}))
      ${ls('id', `(call $oo_get ${lg('fi')} ${lg('i')})`)}
      ${ls('op', OA(lg('id')))}
      ${ls('d', `(call $oo_opdef ${lg('op')})`)}
      (if ${isTemp(lg('d'))} (then
        ${AS('defc', lg('d'), `(i32.add ${AL('defc', lg('d'))} (i32.const 1))`)}
        ${AS('defo', lg('d'), lg('id'))}
        ${AS('defb', lg('d'), lg('fi'))}))
      (call $oo_count_op ${lg('op')} ${gg('uses')} (i32.const 1))
      ${ls('i', `(i32.add ${lg('i')} (i32.const 1))`)}
      (br $ol)))
    ${ls('fa', FA(lg('fi')))}
    ${termUsesInto(lg('fa'), (v) => `(call $oo_count1 ${v} ${gg('uses')} (i32.const 1))`)}
    ${ls('fi', `(i32.add ${lg('fi')} (i32.const 1))`)}
    (br $tl)))
  ${ls('k', c(0))}
  (block $ce (loop $cl
    (br_if $ce (i32.ge_s ${lg('k')} ${gg('nvcap')}))
    ${AS('outs', lg('k'), AL('uses', lg('k')))}
    ${ls('k', `(i32.add ${lg('k')} (i32.const 1))`)}
    (br $cl)))
  ${ls('fi', c(0))}
  (block $be (loop $bl
    (br_if $be (i32.ge_s ${lg('fi')} ${gg('nfast')}))
    ${ls('fa', FA(lg('fi')))}
    (call $oo_count_block ${lg('fi')} ${gg('outs')} (i32.const -1))
    (call $oo_fill ${gg('eqt')} ${c(NREG)} (i32.const -1))
    (call $oo_gc_clear)
    ${ls('i', c(0))}
    (block $we (loop $wl
      (br_if $we (i32.ge_s ${lg('i')} (call $oo_len ${lg('fi')})))
      ${ls('op', OA(`(call $oo_get ${lg('fi')} ${lg('i')})`))}
      ;; Temp operands that are plain copies of another single-def temp.
      (if (i32.eqz (i32.and ${L(lg('op'), S.FL)} ${c(FL_PIN)})) (then
        ${forUses(lg('op'), `(if ${isTemp(lg('uv'))} (then
          ${ls('dop', `(call $oo_defop ${lg('uv')})`)}
          (if ${lg('dop')} (then (if ${isOp(L(lg('dop'), S.O), 'mov')} (then (if ${hasDef(L(lg('dop'), S.A))} (then
            (i32.store ${lg('us')} ${L(lg('dop'), S.A)})
            ${ls('chg', `(i32.add ${lg('chg')} (i32.const 1))`)}))))))))`)}))
      ;; A copy of a guest vreg made earlier in this block: the guest vreg.
      ${forUses(lg('op'), `(if (i32.ge_s ${AL('gcv', lg('uv'))} (i32.const 0)) (then
          (i32.store ${lg('us')} ${AL('gcv', lg('uv'))})
          ${ls('chg', `(i32.add ${lg('chg')} (i32.const 1))`)}))`)}
      ;; Constant folding.
      ${ls('o', L(lg('op'), S.O))}
      (if (i32.and (i32.and (i32.ge_s ${lg('o')} (i32.const 1)) (i32.le_s ${lg('o')} (i32.const 37)))
                   (i32.eqz ${isOp(lg('o'), 'movi', 'getr', 'gets', 'getm', 'getf', 'getfw', 'flagof')})) (then
        ${ls('ka', c(0))} ${ls('kaok', c(1))}
        (if ${nonneg(L(lg('op'), S.A))} (then ${ls('ka', `(call $oo_konst ${L(lg('op'), S.A)})`)} ${ls('kaok', gg('kok'))}))
        ${ls('needb', `(i32.or ${isOp(lg('o'), 'add', 'sub', 'and', 'or', 'xor', 'mul', 'mulhu', 'mulhs', 'eq', 'ne', 'merge16', 'merge8l', 'merge8h')}
          (i32.and ${isOp(lg('o'), 'cc')} ${nonneg(L(lg('op'), S.B))}))`)}
        ${ls('kb', c(0))} ${ls('kbok', c(1))}
        (if ${lg('needb')} (then ${ls('kb', `(call $oo_konst ${L(lg('op'), S.B)})`)} ${ls('kbok', gg('kok'))}))
        (if (i32.and ${lg('kaok')} ${lg('kbok')}) (then
          ${ls('val', `(call $oo_eval ${lg('op')} ${lg('ka')} ${lg('kb')})`)}
          (if ${gg('bail')} (then (return (i32.const 0))))
          (if ${gg('evok')} (then
            (call $oo_rw_movi ${lg('op')} ${lg('val')} (i32.const 0))
            ${ls('chg', `(i32.add ${lg('chg')} (i32.const 1))`)}))))))
      ${ls('chg', `(i32.add ${lg('chg')} (call $oo_algebra ${lg('op')} ${lg('fi')} ${lg('i')}))`)}
      (if ${gg('bail')} (then (return (i32.const 0))))
      ${ls('d', `(call $oo_opdef ${lg('op')})`)}
      ${ls('o', L(lg('op'), S.O))}
      (if ${isTemp(lg('d'))} (then
        ${ls('r', c(0))}
        (block $qe (loop $ql
          (br_if $qe (i32.ge_s ${lg('r')} ${c(NREG)}))
          (if (i32.eq ${AL('eqt', lg('r'))} ${lg('d')}) (then ${AS('eqt', lg('r'), c(-1))}))
          ${ls('r', `(i32.add ${lg('r')} (i32.const 1))`)}
          (br $ql)))))
      (if ${nonneg(lg('d'))} (then
        ${AS('gcv', lg('d'), c(-1))}
        ${ls('k', c(0))}
        (block $ge (loop $gl
          (br_if $ge (i32.ge_s ${lg('k')} ${gg('gcn')}))
          ${ls('v', AL('gcl', lg('k')))}
          (if (i32.eq ${AL('gcv', lg('v'))} ${lg('d')}) (then ${AS('gcv', lg('v'), c(-1))}))
          ${ls('k', `(i32.add ${lg('k')} (i32.const 1))`)}
          (br $gl)))
        (if (i32.and (i32.and ${isOp(lg('o'), 'mov')} ${isTemp(lg('d'))})
                     (i32.and (i32.lt_s ${L(lg('op'), S.A)} ${c(FIRST_TEMP)}) ${nonneg(L(lg('op'), S.A))})) (then
          ${AS('gcv', lg('d'), L(lg('op'), S.A))}
          ${AS('gcl', gg('gcn'), lg('d'))}
          (global.set $oo_gcn (i32.add ${gg('gcn')} (i32.const 1)))))))
      (if ${isOp(lg('o'), 'reload')} (then (call $oo_gc_clear)))
      (if (i32.and ${nonneg(lg('d'))} (i32.lt_s ${lg('d')} ${c(NREG)})) (then
        ${AS('eqt', lg('d'), c(-1))}
        (if (i32.and ${isOp(lg('o'), 'mov')} ${hasDef(L(lg('op'), S.A))}) (then ${AS('eqt', lg('d'), L(lg('op'), S.A))}))))
      (if ${isOp(lg('o'), 'reload')} (then (call $oo_fill ${gg('eqt')} ${c(NREG)} (i32.const -1))))
      ;; A guest-vreg read whose value is a known temp: the temp.
      (if (i32.and (i32.and ${isOp(lg('o'), 'mov')} ${nonneg(L(lg('op'), S.A))})
                   (i32.and (i32.lt_s ${L(lg('op'), S.A)} ${c(NREG)}) ${isTemp(L(lg('op'), S.D))})) (then
        (if (i32.ge_s ${AL('eqt', L(lg('op'), S.A))} (i32.const 0)) (then
          ${ST(lg('op'), S.A, AL('eqt', L(lg('op'), S.A)))}
          ${ls('chg', `(i32.add ${lg('chg')} (i32.const 1))`)}))))
      ${ls('i', `(i32.add ${lg('i')} (i32.const 1))`)}
      (br $wl)))
    ;; The terminator's uses through guestCopy.
    (if (i32.eq ${L(lg('fa'), F.TK)} ${c(TK_BCC)}) (then
      ${ls('v', L(lg('fa'), F.TA))}
      (if (i32.and ${nonneg(lg('v'))} (i32.lt_s ${lg('v')} ${gg('nvcap')})) (then (if (i32.ge_s ${AL('gcv', lg('v'))} (i32.const 0)) (then
        ${ST(lg('fa'), F.TA, AL('gcv', lg('v')))} ${ls('chg', `(i32.add ${lg('chg')} (i32.const 1))`)}))))
      ${ls('v', L(lg('fa'), F.TB))}
      (if ${nonneg(lg('v'))} (then (if (i32.ge_s ${AL('gcv', lg('v'))} (i32.const 0)) (then
        ${ST(lg('fa'), F.TB, AL('gcv', lg('v')))} ${ls('chg', `(i32.add ${lg('chg')} (i32.const 1))`)}))))))
    (if (i32.eq ${L(lg('fa'), F.TK)} ${c(TK_EXIT)}) (then
      ${ls('v', L(lg('fa'), F.TIPV))}
      (if (i32.and ${nonneg(lg('v'))} (i32.lt_s ${lg('v')} ${gg('nvcap')})) (then (if (i32.ge_s ${AL('gcv', lg('v'))} (i32.const 0)) (then
        ${ST(lg('fa'), F.TIPV, AL('gcv', lg('v')))} ${ls('chg', `(i32.add ${lg('chg')} (i32.const 1))`)}))))))
    (call $oo_count_block ${lg('fi')} ${gg('outs')} (i32.const 1))
    (global.set $oo_dn (i32.const 0))
    ${ls('chg', `(i32.add ${lg('chg')} (call $oo_coalesce ${lg('fi')}))`)}
    ${ls('k', c(0))}
    (block $de (loop $dl
      (br_if $de (i32.ge_s ${lg('k')} ${gg('dn')}))
      (call $oo_count1 ${AL('dlog', `(i32.shl ${lg('k')} (i32.const 1))`)} ${gg('outs')}
        ${AL('dlog', `(i32.add (i32.shl ${lg('k')} (i32.const 1)) (i32.const 1))`)})
      ${ls('k', `(i32.add ${lg('k')} (i32.const 1))`)}
      (br $dl)))
    ${ls('fi', `(i32.add ${lg('fi')} (i32.const 1))`)}
    (br $bl)))
  ;; Branch folding and cc fusion into the terminator.
  ${ls('fi', c(0))}
  (block $fe (loop $fl
    (br_if $fe (i32.ge_s ${lg('fi')} ${gg('nfast')}))
    (block $fn
      ${ls('fa', FA(lg('fi')))}
      (br_if $fn (i32.ne ${L(lg('fa'), F.TK)} ${c(TK_BCC)}))
      ${ls('v', L(lg('fa'), F.TA))}
      ${ls('dop', `(call $oo_defop ${lg('v')})`)}
      ${ls('n', `(if (result i32) (i32.and ${nonneg(lg('v'))} (i32.lt_s ${lg('v')} ${gg('nvcap')})) (then ${AL('uses', lg('v'))}) (else (i32.const 0)))`)}
      (if (i32.and (i32.and (i32.eq ${L(lg('fa'), F.TCC)} ${c(CC.nz)}) (i32.ne ${lg('dop')} (i32.const 0)))
                   (i32.eq ${lg('n')} (i32.const 1))) (then
        (if (i32.and ${isOp(L(lg('dop'), S.O), 'cc')}
                     (i32.and (i32.eq ${L(lg('fa'), F.TW)} (i32.const 32)) (i32.ne ${L(lg('dop'), S.W)} ${c(NONE)}))) (then
          ${ST(lg('fa'), F.TCC, L(lg('dop'), S.CC))}
          ${ST(lg('fa'), F.TA, L(lg('dop'), S.A))}
          ${ST(lg('fa'), F.TB, L(lg('dop'), S.B))}
          ${ST(lg('fa'), F.TI, L(lg('dop'), S.I))}
          ${ST(lg('fa'), F.TIR, L(lg('dop'), S.IR))}
          ${ST(lg('fa'), F.TW, L(lg('dop'), S.W))}
          ${ls('chg', `(i32.add ${lg('chg')} (i32.const 1))`)}
          (br $fn)))))
      (if (i32.and (i32.and (i32.or (i32.eq ${L(lg('fa'), F.TCC)} ${c(CC.nz)}) (i32.eq ${L(lg('fa'), F.TCC)} ${c(CC.z)}))
                            (i32.ne ${lg('dop')} (i32.const 0)))
                   (i32.eq ${lg('n')} (i32.const 1))) (then
        (if ${isOp(L(lg('dop'), S.O), 'eq', 'ne')} (then
          ${ls('isne', `(i32.eq ${isOp(L(lg('dop'), S.O), 'ne')} (i32.eq ${L(lg('fa'), F.TCC)} ${c(CC.nz)}))`)}
          ${ST(lg('fa'), F.TCC, `(select ${c(CC.ne)} ${c(CC.eq)} ${lg('isne')})`)}
          ${ST(lg('fa'), F.TA, L(lg('dop'), S.A))}
          ${ST(lg('fa'), F.TB, L(lg('dop'), S.B))}
          ${ST(lg('fa'), F.TW, c(32))}
          ${ls('chg', `(i32.add ${lg('chg')} (i32.const 1))`)}
          (br $fn)))))
      (if ${nonneg(L(lg('fa'), F.TB))} (then
        ${ls('kb', `(call $oo_konst ${L(lg('fa'), F.TB)})`)}
        (if ${gg('kok')} (then
          ${ST(lg('fa'), F.TI, lg('kb'))} ${ST(lg('fa'), F.TIR, c(0))} ${ST(lg('fa'), F.TB, c(-1))}
          ${ls('chg', `(i32.add ${lg('chg')} (i32.const 1))`)}))))
      ${ls('ka', `(call $oo_konst ${L(lg('fa'), F.TA)})`)}
      (if (i32.and ${gg('kok')} (i32.eqz ${nonneg(L(lg('fa'), F.TB))})) (then
        ${ls('taken', `(call $oo_cond ${L(lg('fa'), F.TCC)} ${lg('ka')} ${L(lg('fa'), F.TI)}
          (select ${L(lg('fa'), F.TW)} (i32.const 32) (i32.and (i32.ne ${L(lg('fa'), F.TW)} ${c(NONE)}) (i32.ne ${L(lg('fa'), F.TW)} (i32.const 0)))))`)}
        (if ${gg('bail')} (then (return (i32.const 0))))
        ${ST(lg('fa'), F.TK, c(TK_BR))}
        ${ST(lg('fa'), F.TREP, c(1))}
        (if ${lg('taken')}
          (then ${ST(lg('fa'), F.TS, L(lg('fa'), F.TST))})
          (else ${ST(lg('fa'), F.TT, L(lg('fa'), F.TF))} ${ST(lg('fa'), F.TTX, L(lg('fa'), F.TFX))} ${ST(lg('fa'), F.TS, L(lg('fa'), F.TSF))}))
        ${ls('chg', `(i32.add ${lg('chg')} (i32.const 1))`)})))
    ${ls('fi', `(i32.add ${lg('fi')} (i32.const 1))`)}
    (br $fl)))
  ${lg('chg')})
;; Liveness (vregLiveness): bit sets of WORDS words.
(func $oo_set (param $s i32) (param $v i32)
  (local $p i32)
  ${ls('p', `(i32.add ${lg('s')} (i32.shl (i32.shr_u ${lg('v')} (i32.const 5)) (i32.const 2)))`)}
  (i32.store ${lg('p')} (i32.or (i32.load ${lg('p')}) (i32.shl (i32.const 1) ${lg('v')}))))
(func $oo_clr (param $s i32) (param $v i32)
  (local $p i32)
  ${ls('p', `(i32.add ${lg('s')} (i32.shl (i32.shr_u ${lg('v')} (i32.const 5)) (i32.const 2)))`)}
  (i32.store ${lg('p')} (i32.and (i32.load ${lg('p')}) (i32.xor (i32.shl (i32.const 1) ${lg('v')}) (i32.const -1)))))
(func $oo_has (param $s i32) (param $v i32) (result i32)
  (i32.and (i32.shr_u (i32.load (i32.add ${lg('s')} (i32.shl (i32.shr_u ${lg('v')} (i32.const 5)) (i32.const 2)))) ${lg('v')}) (i32.const 1)))
(func $oo_or (param $d i32) (param $s i32)
  (local $k i32)
  (block $e (loop $l
    (br_if $e (i32.ge_s ${lg('k')} ${gg('words')}))
    (i32.store ${lg('d')} (i32.or (i32.load ${lg('d')}) (i32.load ${lg('s')})))
    ${ls('d', `(i32.add ${lg('d')} (i32.const 4))`)}
    ${ls('s', `(i32.add ${lg('s')} (i32.const 4))`)}
    ${ls('k', `(i32.add ${lg('k')} (i32.const 1))`)}
    (br $l))))
(func $oo_livein (param $fi i32) (result i32)
  (i32.add ${gg('live')} (i32.mul ${lg('fi')} (i32.shl ${gg('words')} (i32.const 2)))))
;; dst |= liveIn of one successor s of block fi, unless s is slow or one of
;; the block's deopt targets.
(func $oo_succ_in (param $dst i32) (param $fi i32) (param $s i32)
  (local $sf i32) (local $i i32) (local $n i32)
  (if (i32.lt_s ${lg('s')} (i32.const 0)) (then (return)))
  ${ls('sf', AL('bid', lg('s')))}
  (if (i32.eq ${lg('sf')} (i32.const -2)) (then (return)))
  ${ls('n', `(call $oo_len ${lg('fi')})`)}
  (block $e (loop $l
    (br_if $e (i32.ge_s ${lg('i')} ${lg('n')}))
    (if (i32.eq ${L(OA(`(call $oo_get ${lg('fi')} ${lg('i')})`), S.DX)} ${lg('s')}) (then (return)))
    ${ls('i', `(i32.add ${lg('i')} (i32.const 1))`)}
    (br $l)))
  (if (i32.ge_s ${lg('sf')} (i32.const 0)) (then (call $oo_or ${lg('dst')} (call $oo_livein ${lg('sf')})))))
(func $oo_liveout (param $fi i32) (param $dst i32)
  (local $fa i32) (local $i i32) (local $n i32) (local $x i32)
  (call $oo_zero ${lg('dst')} ${gg('words')})
  ${ls('fa', FA(lg('fi')))}
  (if (i32.eq ${L(lg('fa'), F.TK)} ${c(TK_BR)}) (then
    (call $oo_succ_in ${lg('dst')} ${lg('fi')} ${L(lg('fa'), F.TT)})
    (call $oo_succ_in ${lg('dst')} ${lg('fi')} ${L(lg('fa'), F.TTX)})))
  (if (i32.eq ${L(lg('fa'), F.TK)} ${c(TK_BCC)}) (then
    (call $oo_succ_in ${lg('dst')} ${lg('fi')} ${L(lg('fa'), F.TT)})
    (call $oo_succ_in ${lg('dst')} ${lg('fi')} ${L(lg('fa'), F.TF)})
    (call $oo_succ_in ${lg('dst')} ${lg('fi')} ${L(lg('fa'), F.TTX)})
    (call $oo_succ_in ${lg('dst')} ${lg('fi')} ${L(lg('fa'), F.TFX)})))
  ${ls('n', `(call $oo_len ${lg('fi')})`)}
  (block $e (loop $l
    (br_if $e (i32.ge_s ${lg('i')} ${lg('n')}))
    ${ls('x', L(OA(`(call $oo_get ${lg('fi')} ${lg('i')})`), S.DX))}
    (if (i32.ne ${lg('x')} ${c(NONE)}) (then (call $oo_succ_in ${lg('dst')} ${lg('fi')} ${lg('x')})))
    ${ls('i', `(i32.add ${lg('i')} (i32.const 1))`)}
    (br $l))))
;; One op, backwards, over live set s (blockLiveIn's step without the removal).
(func $oo_live_step (param $s i32) (param $op i32)
  ${UL} (local $d i32) (local $r i32) (local $x i32)
  ${ls('d', `(call $oo_opdef ${lg('op')})`)}
  (if ${nonneg(lg('d'))} (then (call $oo_clr ${lg('s')} ${lg('d')})))
  (if ${isOp(L(lg('op'), S.O), 'reload')} (then
    (block $e (loop $l
      (br_if $e (i32.ge_s ${lg('r')} ${c(FIRST_TEMP)}))
      (call $oo_clr ${lg('s')} ${lg('r')})
      ${ls('r', `(i32.add ${lg('r')} (i32.const 1))`)}
      (br $l)))))
  ${forUses(lg('op'), `(call $oo_set ${lg('s')} ${lg('uv')})`)}
  (if ${isOp(L(lg('op'), S.O), 'flush')} (then
    ${ls('r', c(0))}
    (block $e2 (loop $l2
      (br_if $e2 (i32.ge_s ${lg('r')} ${c(FIRST_TEMP)}))
      (call $oo_set ${lg('s')} ${lg('r')})
      ${ls('r', `(i32.add ${lg('r')} (i32.const 1))`)}
      (br $l2)))))
  ${ls('x', L(lg('op'), S.DX))}
  (if (i32.and (i32.ne ${lg('x')} ${c(NONE)}) ${nonneg(lg('x'))}) (then
    (if (i32.ge_s ${AL('bid', lg('x'))} (i32.const 0)) (then
      (call $oo_or ${lg('s')} (call $oo_livein ${AL('bid', lg('x'))})))))))
(func $oo_term_live (param $s i32) (param $fi i32)
  (local $fa i32)
  ${ls('fa', FA(lg('fi')))}
  ${termUsesInto(lg('fa'), (v) => `(if ${nonneg(v)} (then (call $oo_set ${lg('s')} ${v})))`)})
(func $oo_liveness
  (local $fi i32) (local $chg i32) (local $i i32) (local $k i32) (local $t i32) (local $li i32)
  (call $oo_zero ${gg('live')} (i32.mul ${gg('nfast')} ${gg('words')}))
  ${ls('chg', c(1))}
  (block $e (loop $l
    (br_if $e (i32.eqz ${lg('chg')}))
    ${ls('chg', c(0))}
    ${ls('fi', `(i32.sub ${gg('nfast')} (i32.const 1))`)}
    (block $be (loop $bl
      (br_if $be (i32.lt_s ${lg('fi')} (i32.const 0)))
      ${ls('t', gg('ltmp'))}
      (call $oo_liveout ${lg('fi')} ${lg('t')})
      (call $oo_term_live ${lg('t')} ${lg('fi')})
      ${ls('i', `(i32.sub (call $oo_len ${lg('fi')}) (i32.const 1))`)}
      (block $oe (loop $ol
        (br_if $oe (i32.lt_s ${lg('i')} (i32.const 0)))
        (call $oo_live_step ${lg('t')} ${OA(`(call $oo_get ${lg('fi')} ${lg('i')})`)})
        ${ls('i', `(i32.sub ${lg('i')} (i32.const 1))`)}
        (br $ol)))
      ${ls('li', `(call $oo_livein ${lg('fi')})`)}
      ${ls('k', c(0))}
      (block $ce (loop $cl
        (br_if $ce (i32.ge_s ${lg('k')} ${gg('words')}))
        (if (i32.ne (i32.load (i32.add ${lg('t')} (i32.shl ${lg('k')} (i32.const 2))))
                    (i32.load (i32.add ${lg('li')} (i32.shl ${lg('k')} (i32.const 2))))) (then
          (i32.store (i32.add ${lg('li')} (i32.shl ${lg('k')} (i32.const 2)))
                     (i32.load (i32.add ${lg('t')} (i32.shl ${lg('k')} (i32.const 2)))))
          ${ls('chg', c(1))}))
        ${ls('k', `(i32.add ${lg('k')} (i32.const 1))`)}
        (br $cl)))
      ${ls('fi', `(i32.sub ${lg('fi')} (i32.const 1))`)}
      (br $bl)))
    (br $l))))
(func $oo_dce (result i32)
  (local $fi i32) (local $i i32) (local $op i32) (local $d i32) (local $rm i32) (local $t i32)
  (call $oo_liveness)
  (block $e (loop $l
    (br_if $e (i32.ge_s ${lg('fi')} ${gg('nfast')}))
    ${ls('t', gg('ltmp'))}
    (call $oo_liveout ${lg('fi')} ${lg('t')})
    (call $oo_term_live ${lg('t')} ${lg('fi')})
    ${ls('i', `(i32.sub (call $oo_len ${lg('fi')}) (i32.const 1))`)}
    (block $oe (loop $ol
      (br_if $oe (i32.lt_s ${lg('i')} (i32.const 0)))
      (block $nx
        ${ls('op', OA(`(call $oo_get ${lg('fi')} ${lg('i')})`))}
        ${ls('d', `(call $oo_opdef ${lg('op')})`)}
        (if (i32.and (call $oo_pure ${lg('op')}) ${nonneg(lg('d'))}) (then
          (if (i32.eqz (call $oo_has ${lg('t')} ${lg('d')})) (then
            (call $oo_remove ${lg('fi')} ${lg('i')}) ${ls('rm', `(i32.add ${lg('rm')} (i32.const 1))`)} (br $nx)))))
        (if (i32.and ${isOp(L(lg('op'), S.O), 'mov')} (i32.eq ${L(lg('op'), S.D)} ${L(lg('op'), S.A)})) (then
          (call $oo_remove ${lg('fi')} ${lg('i')}) ${ls('rm', `(i32.add ${lg('rm')} (i32.const 1))`)} (br $nx)))
        (call $oo_live_step ${lg('t')} ${lg('op')}))
      ${ls('i', `(i32.sub ${lg('i')} (i32.const 1))`)}
      (br $ol)))
    ${ls('fi', `(i32.add ${lg('fi')} (i32.const 1))`)}
    (br $l)))
  ${lg('rm')})
;; The tables' places, from the header encode() wrote.
(func $oo_setup
${GLOBALS.filter((g) => ['ops', 'fb', 'bid', 'nar', 'defc', 'defo', 'defb', 'uses', 'outs', 'memo', 'gcv', 'gcl', 'eqt',
    'live', 'words', 'ltmp', 'dlog', 'nops', 'opcap', 'nfast', 'nblk', 'nv', 'nvcap', 'stack', 'pool', 'poolend'].includes(g))
    .map((g) => `  (global.set $oo_${g} ${hd(g.toUpperCase())})`).join('\n')}
  (global.set $oo_bail (i32.const 0))
  (global.set $oo_gcn (i32.const 0))
  (call $oo_fill ${gg('gcv')} ${gg('nvcap')} (i32.const -1)))
;; ...and what decode() reads back: the change total, whether simplifyBlocks
;; changed anything (the CFG then needs recomputing), the op and vreg counts,
;; and STATUS 1 for a bail (the JS pass runs instead, on objects nothing has
;; touched).
(func $oo_finish (param $total i32) (param $schg i32) (result i32)
  ${hdSet('TOTAL', lg('total'))}
  ${hdSet('SCHG', lg('schg'))}
  ${hdSet('NOPS', gg('nops'))}
  ${hdSet('NV', gg('nv'))}
  ${hdSet('POOL', gg('pool'))}
  ${hdSet('STATUS', gg('bail'))}
  ${gg('bail')})
;; constprop (uop-opt.js constpropJs).
(func (export "opt_constprop") (result i32)
  (local $round i32) (local $chg i32) (local $s i32) (local $total i32) (local $schg i32)
  (call $oo_setup)
  (block $e (loop $l
    (br_if $e (i32.ge_s ${lg('round')} (i32.const 12)))
    ${ls('s', '(call $oo_simplify)')}
    (br_if $e ${gg('bail')})
    (if ${lg('s')} (then ${ls('schg', c(1))}))
    ${ls('chg', `(i32.add ${lg('s')} (call $oo_dce))`)}
    (br_if $e ${gg('bail')})
    ${ls('total', `(i32.add ${lg('total')} ${lg('chg')})`)}
    (br_if $e (i32.eqz ${lg('chg')}))
    ${ls('round', `(i32.add ${lg('round')} (i32.const 1))`)}
    (br $l)))
  (call $oo_finish ${lg('total')} ${lg('schg')}))
;; addrfold (uop-opt.js): fold the ops that computed a memory op's address.
;; localDef: the index of the op before m in block fi that defines x, or -1.
(func $oo_localdef (param $fi i32) (param $m i32) (param $x i32) (result i32)
  (local $j i32)
  (if (i32.lt_s ${lg('x')} ${c(FIRST_TEMP)}) (then (return (i32.const -1))))
  ${ls('j', `(i32.sub ${lg('m')} (i32.const 1))`)}
  (block $e (loop $l
    (br_if $e (i32.lt_s ${lg('j')} (i32.const 0)))
    (if (i32.eq (call $oo_opdef ${OA(`(call $oo_get ${lg('fi')} ${lg('j')})`)}) ${lg('x')}) (then (return ${lg('j')})))
    ${ls('j', `(i32.sub ${lg('j')} (i32.const 1))`)}
    (br $l)))
  (i32.const -1))
;; clean: nothing between j and m redefines r1 or r2, and no reload.
(func $oo_clean (param $fi i32) (param $j i32) (param $m i32) (param $r1 i32) (param $r2 i32) (result i32)
  (local $k i32) (local $x i32) (local $d i32)
  ${ls('k', `(i32.add ${lg('j')} (i32.const 1))`)}
  (block $e (loop $l
    (br_if $e (i32.ge_s ${lg('k')} ${lg('m')}))
    ${ls('x', OA(`(call $oo_get ${lg('fi')} ${lg('k')})`))}
    ${ls('d', `(call $oo_opdef ${lg('x')})`)}
    (if (i32.or (i32.or (i32.eq ${lg('d')} ${lg('r1')}) (i32.eq ${lg('d')} ${lg('r2')})) ${isOp(L(lg('x'), S.O), 'reload')})
      (then (return (i32.const 0))))
    ${ls('k', `(i32.add ${lg('k')} (i32.const 1))`)}
    (br $l)))
  (i32.const 1))
(func $oo_addrfold (result i32)
  (local $fi i32) (local $m i32) (local $M i32) (local $g i32) (local $did i32) (local $j i32) (local $D i32) (local $o i32)
  (local $n i32)
  (block $fe (loop $fl
    (br_if $fe (i32.ge_s ${lg('fi')} ${gg('nfast')}))
    ${ls('m', c(0))}
    (block $me (loop $ml
      (br_if $me (i32.ge_s ${lg('m')} (call $oo_len ${lg('fi')})))
      ${ls('M', OA(`(call $oo_get ${lg('fi')} ${lg('m')})`))}
      (if ${isOp(L(lg('M'), S.O), 'ld', 'st')} (then
        ${ls('g', c(0))}
        (block $ge (loop $gl
          (br_if $ge (i32.ge_s ${lg('g')} (i32.const 8)))
          ${ls('did', c(0))}
          ${ls('j', `(select (call $oo_localdef ${lg('fi')} ${lg('m')} ${L(lg('M'), S.A)}) (i32.const -1) ${nonneg(L(lg('M'), S.A))})`)}
          (if ${nonneg(lg('j'))} (then
            ${ls('D', OA(`(call $oo_get ${lg('fi')} ${lg('j')})`))}
            ${ls('o', L(lg('D'), S.O))}
            (if (i32.and ${isOp(lg('o'), 'andi', 'addi', 'movi')} (i32.eq ${L(lg('D'), S.IR)} (i32.const 2)))
              (then (global.set $oo_bail (i32.const 1)) (return (i32.const 0))))
            (if (i32.and (i32.and ${isOp(lg('o'), 'andi')} (i32.eqz ${L(lg('M'), S.AM)}))
                         (i32.and (i32.and (i32.eqz ${L(lg('M'), S.I)}) (i32.lt_s ${L(lg('M'), S.C)} (i32.const 0)))
                                  (i32.and (call $oo_ismask ${L(lg('D'), S.I)})
                                           (call $oo_clean ${lg('fi')} ${lg('j')} ${lg('m')} ${L(lg('D'), S.A)} ${L(lg('D'), S.A)}))))
              (then ${ST(lg('M'), S.A, L(lg('D'), S.A))} ${ST(lg('M'), S.AM, L(lg('D'), S.I))} ${ST(lg('M'), S.AMR, L(lg('D'), S.IR))}
                    ${ls('did', c(1))})
            (else (if (i32.and ${isOp(lg('o'), 'addi')} (call $oo_clean ${lg('fi')} ${lg('j')} ${lg('m')} ${L(lg('D'), S.A)} ${L(lg('D'), S.A)}))
              (then ${ST(lg('M'), S.A, L(lg('D'), S.A))} ${ST(lg('M'), S.I, `(i32.add ${L(lg('M'), S.I)} ${L(lg('D'), S.I)})`)}
                    ${ST(lg('M'), S.IR, c(0))} ${ls('did', c(1))})
            (else (if (i32.and ${isOp(lg('o'), 'mov')} (call $oo_clean ${lg('fi')} ${lg('j')} ${lg('m')} ${L(lg('D'), S.A)} ${L(lg('D'), S.A)}))
              (then ${ST(lg('M'), S.A, L(lg('D'), S.A))} ${ls('did', c(1))})
            (else (if (i32.and ${isOp(lg('o'), 'movi')} (i32.lt_s ${L(lg('M'), S.C)} (i32.const 0)))
              (then ${ST(lg('M'), S.A, c(-1))} ${ST(lg('M'), S.I, `(i32.add ${L(lg('M'), S.I)} ${L(lg('D'), S.I)})`)}
                    ${ST(lg('M'), S.IR, c(0))} ${ls('did', c(1))})
            (else (if (i32.and (i32.and ${isOp(lg('o'), 'add')} (i32.lt_s ${L(lg('M'), S.C)} (i32.const 0)))
                               (call $oo_clean ${lg('fi')} ${lg('j')} ${lg('m')} ${L(lg('D'), S.A)} ${L(lg('D'), S.B)}))
              (then ${ST(lg('M'), S.A, L(lg('D'), S.A))} ${ST(lg('M'), S.C, L(lg('D'), S.B))} ${ST(lg('M'), S.SC, c(0))}
                    ${ls('did', c(1))}))))))))))))
          (if (i32.eqz ${lg('did')}) (then
            ${ls('j', `(select (call $oo_localdef ${lg('fi')} ${lg('m')} ${L(lg('M'), S.C)}) (i32.const -1) ${nonneg(L(lg('M'), S.C))})`)}
            (if ${nonneg(lg('j'))} (then
              ${ls('D', OA(`(call $oo_get ${lg('fi')} ${lg('j')})`))}
              ${ls('o', L(lg('D'), S.O))}
              (if (i32.and (i32.and ${isOp(lg('o'), 'shli')} (i32.eqz ${L(lg('M'), S.SC)}))
                           (i32.and (i32.and (i32.eqz ${L(lg('D'), S.IR)}) (i32.le_s ${L(lg('D'), S.I)} (i32.const 3)))
                                    (call $oo_clean ${lg('fi')} ${lg('j')} ${lg('m')} ${L(lg('D'), S.A)} ${L(lg('D'), S.A)})))
                (then ${ST(lg('M'), S.C, L(lg('D'), S.A))} ${ST(lg('M'), S.SC, L(lg('D'), S.I))} ${ls('did', c(1))})
              (else (if (i32.and ${isOp(lg('o'), 'mov')} (call $oo_clean ${lg('fi')} ${lg('j')} ${lg('m')} ${L(lg('D'), S.A)} ${L(lg('D'), S.A)}))
                (then ${ST(lg('M'), S.C, L(lg('D'), S.A))} ${ls('did', c(1))}))))))))
          (br_if $ge (i32.eqz ${lg('did')}))
          ${ls('n', `(i32.add ${lg('n')} (i32.const 1))`)}
          ${ls('g', `(i32.add ${lg('g')} (i32.const 1))`)}
          (br $gl)))))
      ${ls('m', `(i32.add ${lg('m')} (i32.const 1))`)}
      (br $ml)))
    ${ls('fi', `(i32.add ${lg('fi')} (i32.const 1))`)}
    (br $fl)))
  ${lg('n')})
(func (export "opt_addrfold") (result i32)
  (local $n i32)
  (call $oo_setup)
  ${ls('n', '(call $oo_addrfold)')}
  (if (i32.and (i32.ne ${lg('n')} (i32.const 0)) (i32.eqz ${gg('bail')})) (then (drop (call $oo_dce))))
  (call $oo_finish ${lg('n')} (i32.const 0)))
;; dce (uop-opt.js), alone: the build's last one, after sinkCold.
(func (export "opt_dce") (result i32)
  (call $oo_setup)
  (call $oo_finish (call $oo_dce) (i32.const 0)))
`;
}

// ---------------------------------------------------------------------------
// The host's side: encode, run, decode.
// ---------------------------------------------------------------------------
const isI32 = (v) => typeof v === 'number' && Number.isInteger(v) && v >= -2147483648 && v <= 2147483647;
// i/k/m: [value, repr] or null when the encoding has no form for it.
function encNum(v) {
  if (v === undefined) return [0, 2];
  if (typeof v !== 'number' || !Number.isInteger(v)) return null;
  if (v >= -2147483648 && v <= 2147483647) return [v, 0];
  if (v <= 4294967295) return [v | 0, 1];
  return null;
}
const decNum = (v, r) => (r === 2 ? undefined : r === 1 ? v >>> 0 : v);
const encV = (v) => (v === undefined ? NONE : isI32(v) && v !== NONE ? v : null);
const decV = (v) => (v === NONE ? undefined : v);

// The bytes of isa.UOP_OPT a pass's tables reach (end = their last address);
// stats.peak keeps the largest, false when they do not fit (stats.tooBig).
let tooBig = false, curPass = '';
function need(end) {
  const n = end - isa.UOP_OPT;
  if (n > stats.peak) stats.peak = n;
  if (!(stats.peakBy[curPass] >= n)) stats.peakBy[curPass] = n;
  if (n > isa.UOP_OPT_SIZE) tooBig = true;
  return !tooBig;
}

// One pass's state, between encode and decode.
function encode(B, mem32) {
  const p = B.p, H = isa.UOP_OPT >> 2;
  const fast = B.fastBlocks();
  const ops = [];
  for (const b of fast) for (const op of b.ops) ops.push(op);
  const nOps = ops.length;
  const opCap = 2 * nOps + 64;
  const nv = p.nv, nvCap = nv + nOps + 64;
  const words = (nvCap + 31) >> 5;
  const nBlk = p.blocks.length;
  let at = isa.UOP_OPT + HEADER_BYTES;
  const take = (bytes) => { const a = at; at += (bytes + 15) & ~15; return a; };
  const OPS = take(opCap * OP_WORDS * 4), FB = take(fast.length * FB_WORDS * 4), BID = take(nBlk * 4);
  const NAR = take(NREG * 4), DEFC = take(nvCap * 4), DEFO = take(nvCap * 4), DEFB = take(nvCap * 4);
  const USES = take(nvCap * 4), OUTS = take(nvCap * 4), MEMO = take(nvCap * 4), GCV = take(nvCap * 4);
  const GCL = take(opCap * 4), EQT = take(NREG * 4), DLOG = take(opCap * 48), LTMP = take(words * 4);
  const LIVE = take(fast.length * words * 4);
  const POOL = take(0), POOLEND = isa.UOP_OPT + isa.UOP_OPT_SIZE;
  let poolNeed = 0;
  for (const b of fast) poolNeed += (b.ops.length + 8) * 4;
  if (!need(POOL + 2 * poolNeed)) return null;
  const names = new Map(), ccs = new Map();
  const opId = (o) => {
    if (typeof o !== 'string') return null;
    if (OP[o] !== undefined) return OP[o];
    if (!names.has(o)) names.set(o, OP_DYN + names.size);
    return names.get(o);
  };
  const ccId = (s) => {
    if (s === undefined) return NONE;
    if (typeof s !== 'string') return null;
    if (CC[s] !== undefined) return CC[s];
    if (!ccs.has(s)) ccs.set(s, CC_DYN + ccs.size);
    return ccs.get(s);
  };
  const w = mem32;
  for (let id = 0; id < nOps; id++) {
    const op = ops[id], o = OPS / 4 + id * OP_WORDS;
    const oid = opId(op.o);
    if (oid === null) return null;
    w[o + S.O] = oid;
    for (const f of VFIELDS) { const v = encV(op[f]); if (v === null) return null; w[o + VSLOT[f]] = v; }
    const iv = encNum(op.i); if (!iv) return null;
    w[o + S.I] = iv[0]; w[o + S.IR] = iv[1];
    const wv = encV(op.w); if (wv === null) return null;
    // Fields JS reads as NaN or undefined where the encoding would read 0.
    if (op.o === 'ld' && wv === NONE) return null;
    if (op.o === 'shri' && op.i === undefined) return null;
    if (op.o === 'mov' && op.d === undefined) return null;
    w[o + S.W] = wv;
    const dx = encV(op.dx); if (dx === null) return null;
    w[o + S.DX] = dx;
    let cc = NONE;
    if (op.o === 'cc') { cc = ccId(op.cc); if (cc === null) return null; }
    w[o + S.CC] = cc;
    let kv = [0, 2];
    if (op.o === 'getm') { kv = encNum(op.k); if (!kv) return null; }
    w[o + S.K] = kv[0]; w[o + S.KR] = kv[1];
    let mv = [0, 2];
    if (op.o === 'addim') { mv = encNum(op.m); if (!mv) return null; }
    w[o + S.M] = mv[0]; w[o + S.MR] = mv[1];
    w[o + S.FL] = (op.pin ? FL_PIN : 0) | (op.o === 'ld' && (op.chk === 'full' || op.vga) ? FL_IMPURE_LD : 0);
    w[o + S.SH] = 0;
    w[o + S.AM] = 0; w[o + S.AMR] = 2; w[o + S.SC] = 0;
    if (op.o === 'ld' || op.o === 'st') {
      const am = encNum(op.am); if (!am || am[1] === 2) return null;
      if (!isI32(op.sc) || !isI32(op.c) || iv[1] === 2) return null;
      w[o + S.AM] = am[0]; w[o + S.AMR] = am[1]; w[o + S.SC] = op.sc;
    }
    for (const f of VFIELDS) { const v = w[o + VSLOT[f]]; if (v !== NONE && v >= nvCap) return null; }
  }
  w.fill(-2, BID / 4, BID / 4 + nBlk);
  for (let k = 0; k < nBlk; k++) if (p.blocks[k].fast) w[BID / 4 + k] = -1;
  let pool = POOL, id = 0;
  for (let fi = 0; fi < fast.length; fi++) {
    const b = fast[fi], f = FB / 4 + fi * FB_WORDS;
    w[BID / 4 + b.id] = fi;
    const cap = b.ops.length + 8;
    w[f + F.ID] = b.id; w[f + F.LP] = pool; w[f + F.LN] = b.ops.length; w[f + F.CAP] = cap;
    for (let i = 0; i < b.ops.length; i++) w[pool / 4 + i] = id++;
    pool += cap * 4;
    const t = b.term;
    w.fill(NONE, f + F.TK, f + FB_WORDS);
    w[f + F.TIR] = 2; w[f + F.TI] = 0; w[f + F.TREP] = 0;
    if (!t) { w[f + F.TK] = TK_NONE; continue; }
    if (t.o === 'br' || t.o === 'bcc') {
      w[f + F.TK] = t.o === 'br' ? TK_BR : TK_BCC;
      for (const [k, s] of [['t', F.TT], ['tx', F.TTX], ['f', F.TF], ['fx', F.TFX]]) {
        const v = encV(t[k]); if (v === null) return null;
        if (v !== NONE && v >= nBlk) return null;
        w[f + s] = v;
      }
      if (t.o === 'br') { const st = encV(t.st); if (st === null) return null; w[f + F.TS] = st; continue; }
      for (const [k, s] of [['a', F.TA], ['b', F.TB], ['w', F.TW]]) {
        const v = encV(t[k]); if (v === null) return null;
        w[f + s] = v;
      }
      if (w[f + F.TA] === NONE) return null;
      for (const k of ['sT', 'sF']) if (t[k] !== undefined && !isI32(t[k])) return null;
      w[f + F.TST] = t.sT || 0; w[f + F.TSF] = t.sF || 0;
      const cc = ccId(t.cc); if (cc === null || cc === NONE) return null;
      w[f + F.TCC] = cc;
      const iv = encNum(t.i); if (!iv) return null;
      w[f + F.TI] = iv[0]; w[f + F.TIR] = iv[1];
      for (const s of [F.TA, F.TB]) if (w[f + s] !== NONE && w[f + s] >= nvCap) return null;
    } else if (t.o === 'exit') {
      w[f + F.TK] = TK_EXIT;
      const v = encV(t.ipv); if (v === null) return null;
      if (v !== NONE && v >= nvCap) return null;
      w[f + F.TIPV] = v;
    } else w[f + F.TK] = TK_OTHER;
  }
  for (let r = 0; r < NREG; r++) w[NAR / 4 + r] = (B.narrow && B.narrow.get(r)) || 0;
  const hd = { NOPS: nOps, NOPS0: nOps, OPCAP: opCap, NFAST: fast.length, NBLK: nBlk, NV: nv, NVCAP: nvCap,
    STACK: B.on('stack') ? 1 : 0, POOL: pool, POOLEND, TOTAL: 0, SCHG: 0, STATUS: 0, OPS, FB, BID, NAR, DEFC, DEFO, DEFB,
    USES, OUTS, MEMO, GCV, GCL, EQT, LIVE, WORDS: words, LTMP, DLOG };
  for (const [k, v] of Object.entries(hd)) w[H + HD[k]] = v;
  return { fast, ops, OPS, FB, names: [...names.keys()], ccs: [...ccs.keys()] };
}

function decode(B, E, w) {
  const H = isa.UOP_OPT >> 2;
  const nameOf = (id) => (id < OP_DYN ? OPN[id] : E.names[id - OP_DYN]);
  const ccOf = (id) => (id === NONE ? undefined : id < CC_DYN ? CCN[id] : E.ccs[id - CC_DYN]);
  const nOps0 = E.ops.length, nOps = w[H + HD.NOPS];
  const all = E.ops.slice();
  const shapeOf = (o) => {
    const sh = w[o + S.SH], d = decV(w[o + S.D]);
    if (sh === SH_MOVI) return { o: 'movi', d, i: decNum(w[o + S.I], w[o + S.IR]) };
    if (sh === SH_MOV) return { o: 'mov', d, a: decV(w[o + S.A]) };
    return { o: nameOf(w[o + S.O]), d, a: decV(w[o + S.A]), i: decNum(w[o + S.I], w[o + S.IR]), w: decV(w[o + S.W]) };
  };
  for (let id = 0; id < nOps0; id++) {
    const op = E.ops[id], o = E.OPS / 4 + id * OP_WORDS;
    if (w[o + S.FL] & FL_REWRITTEN) { rewrite(op, shapeOf(o)); continue; }
    for (const f of VFIELDS) {
      const v = w[o + VSLOT[f]];
      if (v !== (op[f] === undefined ? NONE : op[f])) op[f] = decV(v);
    }
    if (op.o === 'ld' || op.o === 'st') {
      const i = decNum(w[o + S.I], w[o + S.IR]), am = decNum(w[o + S.AM], w[o + S.AMR]), sc = w[o + S.SC];
      if (i !== op.i) op.i = i;
      if (am !== op.am) op.am = am;
      if (sc !== op.sc) op.sc = sc;
    }
  }
  for (let id = nOps0; id < nOps; id++) {
    const o = E.OPS / 4 + id * OP_WORDS;
    all.push(shapeOf(o));
  }
  for (let fi = 0; fi < E.fast.length; fi++) {
    const b = E.fast[fi], f = E.FB / 4 + fi * FB_WORDS;
    const n = w[f + F.LN], lp = w[f + F.LP] >> 2;
    let same = n === b.ops.length;
    for (let i = 0; same && i < n; i++) if (all[w[lp + i]] !== b.ops[i]) same = false;
    if (!same) { const out = new Array(n); for (let i = 0; i < n; i++) out[i] = all[w[lp + i]]; b.ops = out; }
    const t = b.term;
    if (!t) continue;
    if (w[f + F.TREP]) { b.term = { o: 'br', t: decV(w[f + F.TT]), tx: decV(w[f + F.TTX]), st: w[f + F.TS] }; continue; }
    if (t.o === 'bcc') {
      const cc = ccOf(w[f + F.TCC]);
      if (cc !== t.cc) t.cc = cc;
      for (const [k, s] of [['a', F.TA], ['b', F.TB], ['w', F.TW]]) {
        const v = w[f + s];
        if (v !== (t[k] === undefined ? NONE : t[k])) t[k] = decV(v);
      }
      const i = decNum(w[f + F.TI], w[f + F.TIR]);
      if (i !== t.i) t.i = i;
    } else if (t.o === 'exit') {
      const v = w[f + F.TIPV];
      if (v !== (t.ipv === undefined ? NONE : t.ipv)) t.ipv = decV(v);
    }
  }
  B.p.nv = w[H + HD.NV];
}

// uop-opt.js rewrite, the same (fields set to undefined, never deleted).
function rewrite(op, n) {
  for (const k in op) if (k !== 'ip' && k !== 'node' && !(k in n)) op[k] = undefined;
  Object.assign(op, n);
}

// Pass counts: run in the module (wasm) or in JS, and why JS: tooBig (the
// tables do not fit isa.UOP_OPT_SIZE), noForm (a value the encoding has no
// form for), bails (the module gave up). peak: the most bytes any pass's
// tables needed. by: the same per pass.
const stats = { wasm: 0, js: 0, bails: 0, tooBig: 0, noForm: 0, diffs: 0, peak: 0, peakBy: {}, by: {} };
function count(name, k) {
  stats[k]++;
  if (k !== 'wasm') stats.js++;
  const p = stats.by[name] || (stats.by[name] = { wasm: 0, js: 0 });
  p[k === 'wasm' ? 'wasm' : 'js']++;
}

// A pass through the module's export `name`, or the JS pass when it cannot.
// Returns the change total, or the JS pass's own return.
function viaModule(name, B, jsPass) {
  const ex = B.vm && B.vm.exports;
  if (!ex || !ex[name]) { stats.js++; return jsPass(B); }
  const w = new Int32Array(B.vm.mem.buffer);
  tooBig = false; curPass = name;
  const E = encode(B, w);
  if (!E) { count(name, tooBig ? 'tooBig' : 'noForm'); return jsPass(B); }
  if (ex[name]()) { count(name, 'bails'); return jsPass(B); }
  const H = isa.UOP_OPT >> 2;
  decode(B, E, w);
  if (w[H + HD.SCHG]) B.cfg();
  count(name, 'wasm');
  return w[H + HD.TOTAL];
}
function constprop(B, jsPass) {
  const n = viaModule('opt_constprop', B, (b) => { jsPass(b); return null; });
  if (n !== null) B.stats.constprop = (B.stats.constprop || 0) + n;
}
const dce = (B, jsPass) => viaModule('opt_dce', B, jsPass);
// addrfold: the JS pass sets B.stats.addrfold and runs dce itself.
function addrfold(B, jsPass) {
  const n = viaModule('opt_addrfold', B, (b) => { jsPass(b); return null; });
  if (n !== null) B.stats.addrfold = n;
}

// The program's fast half as canonical text: what the differential compares.
function canon(B) {
  const key = (o) => {
    if (o === null || typeof o !== 'object') return JSON.stringify(o);
    if (Array.isArray(o)) return `[${o.map(key).join(',')}]`;
    return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${k}:${key(o[k])}`).join(',')}}`;
  };
  const out = [`nv ${B.p.nv} cp ${B.stats.constprop || 0}`];
  for (const b of B.p.blocks) {
    if (!b.fast) { out.push(`${b.id} slow ${b.kind} preds ${(b.preds || []).join(',')}`); continue; }
    out.push(`${b.id} ${b.kind} preds ${(b.preds || []).join(',')} succs ${(b.succs || []).join(',')} term ${key(b.term)}`);
    for (const op of b.ops) out.push(`  ${key(op)}`);
  }
  return out.join('\n');
}

// A copy of what constprop reads and writes, for the JS twin to run on.
function shadow(B) {
  const blocks = B.p.blocks.map((b) => ({ ...b, ops: b.ops.map((o) => ({ ...o })), term: b.term ? { ...b.term } : b.term,
    preds: b.preds ? [...b.preds] : b.preds, succs: b.succs ? [...b.succs] : b.succs }));
  const S2 = Object.create(B);
  S2.p = Object.create(B.p);
  S2.p.blocks = blocks;
  S2.p.nv = B.p.nv;
  S2.stats = { ...B.stats };
  return S2;
}

// Differential: the JS pass on a copy, the module on the program; any
// difference (or in the pass's return) throws.
const differential = (pass, name, keys = []) => (B, jsPass) => {
  const twin = shadow(B);
  const rj = jsPass(twin);
  const rw = pass(B, jsPass);
  const ks = (x) => keys.map((k) => `${k} ${x.stats[k]}`).join(' ');
  const a = `${canon(twin)}\nreturns ${rj} ${ks(twin)}`, b = `${canon(B)}\nreturns ${rw} ${ks(B)}`;
  if (a !== b) {
    stats.diffs++;
    const dump = process.env.TOYVM_OPT_DIFF_DUMP;
    if (dump && stats.diffs === 1) {
      require('fs').writeFileSync(`${dump}/${name}-js.txt`, a);
      require('fs').writeFileSync(`${dump}/${name}-wasm.txt`, b);
    }
    const la = a.split('\n'), lb = b.split('\n');
    let k = 0;
    while (k < la.length && la[k] === lb[k]) k++;
    throw new Error(`uop-opt-wasm: ${name} differs from the JS pass at line ${k}:\n  js:   ${la[k]}\n  wasm: ${lb[k]}`);
  }
  return rw;
};
const constpropDiff = differential(constprop, 'constprop');
const dceDiff = differential(dce, 'dce');
const addrfoldDiff = differential(addrfold, 'addrfold', ['addrfold']);

// For uop-opt-flags.js (forwardFlags), which shares the op and block records.
const shared = { S, OP_WORDS, F, FB_WORDS, TK_NONE, TK_BR, TK_BCC, TK_EXIT, TK_OTHER, OP, OPN, OP_DYN, CC, CCN, HEADER_BYTES,
  FL_PIN, FL_REWRITTEN, VFIELDS, VSLOT, encNum, decNum, encV, decV, rewrite, need, count, shadow, canon,
  resetBig: (name) => { tooBig = false; curPass = name; }, wasBig: () => tooBig };
module.exports = { optWat, constprop, constpropDiff, dce, dceDiff, addrfold, addrfoldDiff, stats, encode, decode, canon, NONE, shared };
