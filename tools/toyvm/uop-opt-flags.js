'use strict';

// forwardFlags (uop-opt.js) as a function of the L1 module: export
// opt_flags, over the optimizer's tables (isa.UOP_OPT) in the op and block
// records uop-opt-wasm.js lays out for constprop. The pass must leave the
// program exactly as its JS twin does; TOYVM_OPT_DIFF=1 runs both and throws
// at the first difference (test-toyvm-uop-opt-wasm.js).
//
// What the JS pass does, and how it is held here:
//   flagLiveness   live flags per op, as ORDERED sets: the order a JS Set
//                  iterates in decides which temp each flag gets later. An
//                  ordered set of the six flags packs into one i32: the count
//                  in bits 0-2, flag k of the order in bits 3+3k..5+3k (flags
//                  in ALL6 order: c p a z s o = 0..5).
//   the shift prelude   an inline SHIFT record for a constant-count shift
//                  helper (guards on), with the input copied when clobbered.
//   sources        per program point, each flag's source set and the dirty
//                  set, as bit sets over the program's records plus L1 (bit
//                  nrec). A block keeps its in-state and out-state; an op's
//                  "before" state is the block's in-state run forward to it.
//   the rewrite    fuseCC, composeCC, flagof, getf, wrec, wflags: the six
//                  shapes the eighth round named.
// A flush's need comes from B.liveAt, which decodes guest code in JS: the
// encoder passes it in as an ordered set per flush (op slot M). That is the
// only flag decision made outside the module, and it is a lookup of guest
// code the module has no decoder state for.

const isa = require('./isa');
const IR = require('./uop-ir');
const OW = require('./uop-opt-wasm');
const { S, OP_WORDS, F, FB_WORDS, TK_NONE, TK_BR, TK_BCC, OP, OPN, OP_DYN, CC, CCN, HEADER_BYTES,
  FL_PIN, FL_REWRITTEN, VFIELDS, VSLOT, encNum, decNum, encV, decV, rewrite, need, count, shadow, canon } = OW.shared;
const { FIRST_TEMP, ALL6, CC_READS, CC_NAMES } = IR;
const NONE = OW.NONE;

// Extra op slots (29-31 are free in the record).
const X = { RK: 29, SHN: 30, XF: 31 };
// Extra block slots.
const FX = { KIND: 20, PP: 21, PN: 22 };
const FL_ADC = 8;
// Record kinds.
const KN = [null, 'add', 'sub', 'add32', 'sub32', 'logic', 'inc', 'dec', 'inc32', 'dec32', 'mul', 'dsh', 'shift'];
const RK = Object.fromEntries(KN.map((n, i) => [n, i]).filter(([n]) => n));
// Shift names the pass tests; others are interned per call from SH_DYN.
const SHN0 = [null, 'rol', 'ror', 'rcl', 'rcr', 'clc', 'stc', 'cmc'];
const SH = Object.fromEntries(SHN0.map((n, i) => [n, i]).filter(([n]) => n));
const SH_DYN = 16;
const FI = Object.fromEntries(ALL6.map((f, i) => [f, i]));
// Header words.
const FH = { NOPS: 0, OPCAP: 1, NFAST: 2, NBLK: 3, NV: 4, GUARDS: 5, SHMASK: 6, POOL: 7, POOLEND: 8, STATUS: 9,
  OPS: 10, FB: 11, BID: 12, LA: 13, SRC: 14, NODE: 15, RIDX: 16, RECS: 17, LIVEIN: 18, REACH: 19, OUTL: 20,
  ST: 21, WMAX: 22, NEEDFV: 23, FUSED: 24, COMPOSED: 25, FV: 26 /* ..31 */ };

// Ordered flag sets.
const pack = (list) => list.reduce((s, f, k) => s | (FI[f] << (3 + 3 * k)), list.length);
const unpack = (s) => Array.from({ length: s & 7 }, (_, k) => ALL6[(s >>> (3 + 3 * k)) & 7]);
const ALL6P = pack(ALL6);

// ---------------------------------------------------------------------------
// The module's side.
// ---------------------------------------------------------------------------
const c = (n) => `(i32.const ${n | 0})`;
const lg = (x) => `(local.get $${x})`;
const ls = (x, v) => `(local.set $${x} ${v})`;
const gg = (x) => `(global.get $of_${x})`;
const gs = (x, v) => `(global.set $of_${x} ${v})`;
const L = (a, s) => `(i32.load offset=${s * 4} ${a})`;
const ST = (a, s, v) => `(i32.store offset=${s * 4} ${a} ${v})`;
const W4 = (base, i) => `(i32.add ${base} (i32.shl ${i} (i32.const 2)))`;
const AL = (g, i) => `(i32.load ${W4(gg(g), i)})`;
const AS = (g, i, v) => `(i32.store ${W4(gg(g), i)} ${v})`;
const OA = (id) => `(call $oo_oa ${id})`;
const FA = (fi) => `(call $oo_fa ${fi})`;
const isOp = (x, ...names) => names.map((n) => `(i32.eq ${x} ${c(OP[n])})`).reduce((p, q) => `(i32.or ${p} ${q})`);
const inc = (x, n = 1) => ls(x, `(i32.add ${lg(x)} (i32.const ${n}))`);
let LBL = 0;
// for (x = from; x < to; x++) body
const forUp = (x, from, to, body) => {
  const k = LBL++;
  return `${ls(x, from)}
  (block $fe${k} (loop $fl${k}
    (br_if $fe${k} (i32.ge_s ${lg(x)} ${to}))
    ${body}
    ${inc(x)}
    (br $fl${k})))`;
};
// Each item k of ordered set s (a local): body sees $x the flag.
const forItems = (s, k, x, body) => forUp(k, c(0), `(i32.and ${s} (i32.const 7))`,
  `${ls(x, `(i32.and (i32.shr_u ${s} (i32.add (i32.const 3) (i32.mul ${lg(k)} (i32.const 3)))) (i32.const 7))`)} ${body}`);
// A table lookup as a chain of compares (16 entries at most per use here).
const table = (x, entries, dflt) => entries.reduceRight((acc, [k, v]) =>
  `(if (result i32) (i32.eq ${x} ${c(k)}) (then ${c(v)}) (else ${acc}))`, c(dflt));
const GL = ['ops', 'fb', 'bid', 'la', 'src', 'node', 'ridx', 'recs', 'livein', 'reach', 'outl', 'st', 'w', 'nrec',
  'nops', 'opcap', 'nfast', 'nblk', 'nv', 'guards', 'shmask', 'on', 'fvl', 'fused', 'composed',
  'getcc', 'callh', 'shift', 'getf', 'wrec', 'wflags'];
// Slots as a mask (flagOperands).
const SLOTS6 = [S.A, S.B, S.S, S.R, S.CIN, S.NZ];
const sm = (...ns) => ns.reduce((m, n) => m | (1 << { a: 0, b: 1, s: 2, r: 3, cin: 4, nz: 5 }[n]), 0);

function flagsWat() {
  LBL = 0;
  const H = isa.UOP_OPT;
  const hd = (k) => `(i32.load (i32.const ${H + 4 * FH[k]}))`;
  const hdSet = (k, v) => `(i32.store (i32.const ${H + 4 * FH[k]}) ${v})`;
  const fv = (f) => `(i32.load (i32.add (i32.const ${H + 4 * FH.FV}) (i32.shl ${f} (i32.const 2))))`;
  // A state: 7 bit sets (six flags, then dirty) of W words each.
  const setAt = (st, f) => `(i32.add ${st} (i32.mul ${f} (i32.shl ${gg('w')} (i32.const 2))))`;
  const DIRTY = 6;
  const stBytes = `(i32.mul ${gg('w')} (i32.const 28))`;
  // CC_READS as ordered sets; recDefs per kind.
  const ccReads = CC_READS.map((l, i) => [i, pack(l)]);
  const subMap = { b: 'ltu', ae: 'geu', e: 'eq', ne: 'ne', be: 'leu', a: 'gtu', l: 'lt', ge: 'ge', le: 'le', g: 'gt' };
  const onRMap = { e: 'z', ne: 'nz', s: 's', ns: 'ns', p: 'p', np: 'np' };
  const logicMap = { e: 'z', ne: 'nz', s: 's', ns: 'ns', be: 'z', a: 'nz', l: 's', ge: 'ns', p: 'p', np: 'np' };
  const ccTab = (m) => CC_NAMES.map((n, i) => [i, m[n] ? CC[m[n]] : 0]).filter(([, v]) => v);
  // flagOperands(rec, f) as a mask over a b s r cin nz, per kind and flag.
  const fops = (k, f) => {
    switch (k) {
      case 'add': case 'sub': return (f === 'a' || f === 'o') ? sm('a', 'b', 's') : sm('s');
      case 'add32': return f === 'c' ? sm('a', 'r', 'cin') : (f === 'a' || f === 'o') ? sm('a', 'b', 'r') : sm('r');
      case 'sub32': return f === 'c' ? sm('a', 'b', 'cin') : (f === 'a' || f === 'o') ? sm('a', 'b', 'r') : sm('r');
      case 'logic': return sm('r');
      case 'inc': case 'dec': case 'inc32': case 'dec32': return sm('a', 's', 'r');
      case 'mul': return sm('nz');
      case 'shift': return sm('a');
      case 'dsh': return f === 'c' ? sm('a') : f === 'o' ? sm('a', 'r') : sm('r');
      default: return sm('a', 'b', 's', 'r', 'cin', 'nz');
    }
  };
  const fopsTab = [];
  for (let k = 1; k < KN.length; k++) for (let f = 0; f < 6; f++) fopsTab.push([k * 6 + f, fops(KN[k], ALL6[f])]);
  return `
;; ---- uop-opt-flags.js: forwardFlags over isa.UOP_OPT ----
${GL.map((g) => `(global $of_${g} (mut i32) (i32.const 0))`).join('\n')}
;; Ordered flag sets.
(func $ol_has (param $s i32) (param $f i32) (result i32)
  (local $k i32) (local $x i32)
  ${forItems(lg('s'), 'k', 'x', `(if (i32.eq ${lg('x')} ${lg('f')}) (then (return (i32.const 1))))`)}
  (i32.const 0))
(func $ol_add (param $s i32) (param $f i32) (result i32)
  (if (call $ol_has ${lg('s')} ${lg('f')}) (then (return ${lg('s')})))
  (i32.add (i32.or ${lg('s')} (i32.shl ${lg('f')} (i32.add (i32.const 3) (i32.mul (i32.and ${lg('s')} (i32.const 7)) (i32.const 3)))))
    (i32.const 1)))
(func $ol_del (param $s i32) (param $f i32) (result i32)
  (local $k i32) (local $x i32) (local $r i32)
  ${forItems(lg('s'), 'k', 'x', `(if (i32.ne ${lg('x')} ${lg('f')}) (then ${ls('r', `(call $ol_add ${lg('r')} ${lg('x')})`)}))`)}
  ${lg('r')})
(func $ol_mask (param $s i32) (result i32)
  (local $k i32) (local $x i32) (local $m i32)
  ${forItems(lg('s'), 'k', 'x', ls('m', `(i32.or ${lg('m')} (i32.shl (i32.const 1) ${lg('x')}))`))}
  ${lg('m')})
(func $of_ccreads (param $cc i32) (result i32) ${table(lg('cc'), ccReads, 0)})
;; recDefs(op), ordered.
(func $of_recdefs (param $op i32) (result i32)
  (local $k i32) (local $sh i32)
  ${ls('k', L(lg('op'), X.RK))}
  (if (i32.and (i32.ge_s ${lg('k')} ${c(RK.add)}) (i32.le_s ${lg('k')} ${c(RK.logic)})) (then (return ${c(ALL6P)})))
  (if (i32.and (i32.ge_s ${lg('k')} ${c(RK.inc)}) (i32.le_s ${lg('k')} ${c(RK.dec32)})) (then (return ${c(pack(['p', 'a', 'z', 's', 'o']))})))
  (if (i32.eq ${lg('k')} ${c(RK.mul)}) (then (return ${c(pack(['c', 'o']))})))
  (if (i32.eq ${lg('k')} ${c(RK.dsh)}) (then (return ${c(pack(['c', 'o', 'p', 'z', 's']))})))
  ${ls('sh', L(lg('op'), X.SHN))}
  (if (i32.or (i32.eq ${lg('sh')} ${c(SH.rol)}) (i32.eq ${lg('sh')} ${c(SH.ror)})) (then (return ${c(pack(['c', 'o']))})))
  ${c(pack(['c', 'o', 'p', 'z', 's']))})
;; The shift count a helper certainly applies (nconst & shmask), 0 for none.
(func $of_nconst (param $op i32) (result i32)
  (if (i32.eq ${L(lg('op'), S.KR)} (i32.const 2)) (then (return (i32.const 0))))
  (i32.and ${L(lg('op'), S.K)} ${gg('shmask')}))
;; callhDefs(op), as a mask.
(func $of_callhdefs (param $op i32) (result i32)
  (local $sh i32)
  ${ls('sh', L(lg('op'), X.SHN))}
  (if (i32.or (i32.or (i32.eq ${lg('sh')} ${c(SH.clc)}) (i32.eq ${lg('sh')} ${c(SH.stc)})) (i32.eq ${lg('sh')} ${c(SH.cmc)}))
    (then (return (i32.const 1))))
  (if (i32.eqz (call $of_nconst ${lg('op')})) (then (return (i32.const 0))))
  (if (i32.and (i32.ge_s ${lg('sh')} ${c(SH.rol)}) (i32.le_s ${lg('sh')} ${c(SH.rcr)})) (then (return ${c(0b100001)})))
  ${c(0b111011)})
(func $of_callhreads (param $op i32) (result i32)
  (local $sh i32)
  ${ls('sh', L(lg('op'), X.SHN))}
  (i32.or (i32.or (i32.eq ${lg('sh')} ${c(SH.rcl)}) (i32.eq ${lg('sh')} ${c(SH.rcr)})) (i32.eq ${lg('sh')} ${c(SH.cmc)})))
(func $of_len (param $fi i32) (result i32) (call $oo_len ${lg('fi')}))
(func $of_id (param $fi i32) (param $i i32) (result i32) (call $oo_get ${lg('fi')} ${lg('i')}))
;; Does block fi have an op whose deopt target is block id s?
(func $of_hasdx (param $fi i32) (param $s i32) (result i32)
  (local $i i32)
  ${forUp('i', c(0), `(call $of_len ${lg('fi')})`,
    `(if (i32.eq ${L(OA(`(call $of_id ${lg('fi')} ${lg('i')})`), S.DX)} ${lg('s')}) (then (return (i32.const 1))))`)}
  (i32.const 0))

;; ---- flagLiveness ----
;; out |= liveIn of successor s of block fi (unless slow, dead, or one of fi's deopt targets).
(func $of_succ (param $out i32) (param $fi i32) (param $s i32) (result i32)
  (local $sf i32) (local $li i32) (local $k i32) (local $x i32)
  (if (i32.or (i32.lt_s ${lg('s')} (i32.const 0)) (i32.ge_s ${lg('s')} ${gg('nblk')})) (then (return ${lg('out')})))
  ${ls('sf', AL('bid', lg('s')))}
  (if (i32.eq ${lg('sf')} (i32.const -2)) (then (return ${lg('out')})))
  (if (call $of_hasdx ${lg('fi')} ${lg('s')}) (then (return ${lg('out')})))
  (if (i32.lt_s ${lg('sf')} (i32.const 0)) (then (return ${lg('out')})))
  ${ls('li', AL('livein', lg('sf')))}
  ${forItems(lg('li'), 'k', 'x', ls('out', `(call $ol_add ${lg('out')} ${lg('x')})`))}
  ${lg('out')})
;; One block backwards from live-out: liveAfter per op (LA), returns live-in.
(func $of_lstep (param $fi i32) (param $live i32) (result i32)
  (local $i i32) (local $id i32) (local $op i32) (local $o i32) (local $dx i32) (local $sf i32) (local $li i32)
  (local $k i32) (local $x i32) (local $m i32)
  ${ls('i', `(i32.sub (call $of_len ${lg('fi')}) (i32.const 1))`)}
  (block $e (loop $l
    (br_if $e (i32.lt_s ${lg('i')} (i32.const 0)))
    ${ls('id', `(call $of_id ${lg('fi')} ${lg('i')})`)}
    ${ls('op', OA(lg('id')))}
    ${ls('dx', L(lg('op'), S.DX))}
    (if (i32.and (i32.ge_s ${lg('dx')} (i32.const 0)) (i32.lt_s ${lg('dx')} ${gg('nblk')})) (then
      ${ls('sf', AL('bid', lg('dx')))}
      (if (i32.ge_s ${lg('sf')} (i32.const 0)) (then
        ${ls('li', AL('livein', lg('sf')))}
        ${forItems(lg('li'), 'k', 'x', ls('live', `(call $ol_add ${lg('live')} ${lg('x')})`))}))))
    ${AS('la', lg('id'), lg('live'))}
    ${ls('o', L(lg('op'), S.O))}
    (if ${isOp(lg('o'), 'rec')} (then
      ${ls('m', `(call $of_recdefs ${lg('op')})`)}
      ${forItems(lg('m'), 'k', 'x', ls('live', `(call $ol_del ${lg('live')} ${lg('x')})`))})
    (else (if (i32.eq ${lg('o')} ${gg('getcc')}) (then
      ${ls('m', `(call $of_ccreads ${L(lg('op'), S.CC)})`)}
      ${forItems(lg('m'), 'k', 'x', ls('live', `(call $ol_add ${lg('live')} ${lg('x')})`))})
    (else (if (i32.eq ${lg('o')} ${gg('callh')}) (then
      ${ls('m', `(call $of_callhdefs ${lg('op')})`)}
      ${forUp('x', c(0), c(6), `(if (i32.and (i32.shr_u ${lg('m')} ${lg('x')}) (i32.const 1)) (then ${ls('live', `(call $ol_del ${lg('live')} ${lg('x')})`)}))`)}
      (if (call $of_callhreads ${lg('op')}) (then ${ls('live', `(call $ol_add ${lg('live')} (i32.const 0))`)})))
    (else (if ${isOp(lg('o'), 'flush')} (then
      ${ls('m', L(lg('op'), S.M))}
      ${forItems(lg('m'), 'k', 'x', ls('live', `(call $ol_add ${lg('live')} ${lg('x')})`))})
    (else (if ${isOp(lg('o'), 'reload')} (then ${ls('live', c(0))}))))))))))
    ${ls('i', `(i32.sub ${lg('i')} (i32.const 1))`)}
    (br $l)))
  ${lg('live')})
(func $of_liveness
  (local $fi i32) (local $chg i32) (local $fa i32) (local $tk i32) (local $out i32) (local $li i32) (local $x i32)
  ${forUp('fi', c(0), gg('nfast'), AS('livein', lg('fi'), c(0)))}
  ${ls('chg', c(1))}
  (block $e (loop $l
    (br_if $e (i32.eqz ${lg('chg')}))
    ${ls('chg', c(0))}
    ${ls('fi', `(i32.sub ${gg('nfast')} (i32.const 1))`)}
    (block $be (loop $bl
      (br_if $be (i32.lt_s ${lg('fi')} (i32.const 0)))
      ${ls('out', c(0))}
      ${ls('fa', FA(lg('fi')))}
      ${ls('tk', L(lg('fa'), F.TK))}
      (if (i32.eq ${lg('tk')} ${c(TK_BR)}) (then
        ${ls('out', `(call $of_succ ${lg('out')} ${lg('fi')} ${L(lg('fa'), F.TT)})`)}
        (if (i32.ge_s ${L(lg('fa'), F.TTX)} (i32.const 0)) (then ${ls('out', `(call $of_succ ${lg('out')} ${lg('fi')} ${L(lg('fa'), F.TTX)})`)}))))
      (if (i32.eq ${lg('tk')} ${c(TK_BCC)}) (then
        ${ls('out', `(call $of_succ ${lg('out')} ${lg('fi')} ${L(lg('fa'), F.TT)})`)}
        ${ls('out', `(call $of_succ ${lg('out')} ${lg('fi')} ${L(lg('fa'), F.TF)})`)}
        (if (i32.ge_s ${L(lg('fa'), F.TTX)} (i32.const 0)) (then ${ls('out', `(call $of_succ ${lg('out')} ${lg('fi')} ${L(lg('fa'), F.TTX)})`)}))
        (if (i32.ge_s ${L(lg('fa'), F.TFX)} (i32.const 0)) (then ${ls('out', `(call $of_succ ${lg('out')} ${lg('fi')} ${L(lg('fa'), F.TFX)})`)}))))
      ;; (a deopt target is a successor too, but always one of the block's own: skipped)
      ${ls('li', `(call $of_lstep ${lg('fi')} ${lg('out')})`)}
      (if (i32.ne (call $ol_mask ${lg('li')}) (call $ol_mask ${AL('livein', lg('fi'))})) (then
        ${AS('livein', lg('fi'), lg('li'))}
        ${ls('chg', c(1))}))
      ${ls('fi', `(i32.sub ${lg('fi')} (i32.const 1))`)}
      (br $bl)))
    (br $l))))

;; ---- new ops ----
(func $of_new (param $o i32) (result i32)
  (local $id i32) (local $a i32) (local $k i32)
  (if (i32.ge_s ${gg('nops')} ${gg('opcap')}) (then (global.set $oo_bail (i32.const 1)) (return (i32.const 0))))
  ${ls('id', gg('nops'))}
  ${gs('nops', `(i32.add ${lg('id')} (i32.const 1))`)}
  ${ls('a', OA(lg('id')))}
  ${forUp('k', c(0), c(OP_WORDS), `(i32.store ${W4(lg('a'), lg('k'))} ${c(NONE)})`)}
  ${ST(lg('a'), S.O, lg('o'))}
  ${ST(lg('a'), S.I, c(0))} ${ST(lg('a'), S.IR, c(2))} ${ST(lg('a'), S.K, c(0))} ${ST(lg('a'), S.KR, c(2))}
  ${ST(lg('a'), S.M, c(0))} ${ST(lg('a'), S.MR, c(2))} ${ST(lg('a'), S.FL, c(0))} ${ST(lg('a'), S.SH, c(0))}
  ${AS('la', lg('id'), c(-1))} ${AS('src', lg('id'), c(-1))} ${AS('node', lg('id'), c(NONE))} ${AS('ridx', lg('id'), c(-1))}
  ${lg('id')})
(func $of_temp (result i32)
  ${gs('nv', `(i32.add ${gg('nv')} (i32.const 1))`)}
  (i32.sub ${gg('nv')} (i32.const 1)))

;; ---- the shift prelude (guards on) ----
(func $of_prelude
  (local $fi i32) (local $i i32) (local $j i32) (local $n i32) (local $id i32) (local $op i32) (local $sh i32)
  (local $src i32) (local $clob i32) (local $k i32) (local $mv i32) (local $rec i32) (local $node i32)
  ${forUp('fi', c(0), gg('nfast'), `
    ${ls('i', c(0))}
    (block $be (loop $bl
      (br_if $be (i32.ge_s ${lg('i')} (call $of_len ${lg('fi')})))
      (block $nx
        ${ls('id', `(call $of_id ${lg('fi')} ${lg('i')})`)}
        ${ls('op', OA(lg('id')))}
        (br_if $nx (i32.ne ${L(lg('op'), S.O)} ${gg('callh')}))
        (br_if $nx (i32.eq ${L(lg('op'), S.KR)} (i32.const 2)))
        ${ls('sh', L(lg('op'), X.SHN))}
        (br_if $nx (i32.or (i32.eq ${lg('sh')} ${c(SH.rcl)}) (i32.eq ${lg('sh')} ${c(SH.rcr)})))
        ${ls('n', `(call $of_nconst ${lg('op')})`)}
        (br_if $nx (i32.eqz ${lg('n')}))
        ${ls('node', AL('node', lg('id')))}
        ${ls('j', `(i32.add ${lg('i')} (i32.const 1))`)}
        (block $je (loop $jl
          (br_if $je (i32.ge_s ${lg('j')} (call $of_len ${lg('fi')})))
          (br_if $je (i32.ne ${AL('node', `(call $of_id ${lg('fi')} ${lg('j')})`)} ${lg('node')}))
          ${inc('j')}
          (br $jl)))
        ${ls('src', L(lg('op'), S.A))}
        ${ls('clob', `(i32.eq ${L(lg('op'), S.D)} ${L(lg('op'), S.A)})`)}
        ${forUp('k', `(i32.add ${lg('i')} (i32.const 1))`, lg('j'),
          `(if (i32.eq (call $oo_opdef ${OA(`(call $of_id ${lg('fi')} ${lg('k')})`)}) ${L(lg('op'), S.A)}) (then ${ls('clob', c(1))}))`)}
        (if ${lg('clob')} (then
          ${ls('src', '(call $of_temp)')}
          ${ls('mv', `(call $of_new ${c(OP.mov)})`)}
          (if (global.get $oo_bail) (then (return)))
          ${ST(OA(lg('mv')), S.D, lg('src'))} ${ST(OA(lg('mv')), S.A, L(lg('op'), S.A))} ${ST(OA(lg('mv')), S.W, c(32))}
          ${AS('src', lg('mv'), lg('id'))} ${AS('node', lg('mv'), lg('node'))}
          (call $oo_insert ${lg('fi')} ${lg('i')} ${lg('mv')})
          (if (global.get $oo_bail) (then (return)))
          ${inc('i')} ${inc('j')}))
        ${ls('rec', `(call $of_new ${c(OP.rec)})`)}
        (if (global.get $oo_bail) (then (return)))
        ${ST(OA(lg('rec')), X.RK, c(RK.shift))} ${ST(OA(lg('rec')), X.SHN, lg('sh'))} ${ST(OA(lg('rec')), S.W, L(lg('op'), S.W))}
        ${ST(OA(lg('rec')), S.A, lg('src'))} ${ST(OA(lg('rec')), S.I, lg('n'))} ${ST(OA(lg('rec')), S.IR, c(0))}
        ${ST(OA(lg('rec')), S.R, L(lg('op'), S.D))}
        ${AS('src', lg('rec'), lg('id'))} ${AS('node', lg('rec'), lg('node'))}
        ;; rewrite(op, {o: 'shift', d, a, sh, w, i: n}): d a sh w stay, the rest go.
        ${[S.B, S.C, S.S, S.R, S.CIN, S.NZ, S.FCF, S.FC, S.FP, S.FA, S.FZ, S.FS, S.FO, S.X, S.N, S.DX, S.CC, S.K, S.M, X.RK, X.XF]
          .map((s) => ST(lg('op'), s, c(NONE))).join(' ')}
        ${ST(lg('op'), S.KR, c(2))} ${ST(lg('op'), S.MR, c(2))}
        ${ST(lg('op'), S.O, gg('shift'))} ${ST(lg('op'), S.I, lg('n'))} ${ST(lg('op'), S.IR, c(0))}
        ${ST(lg('op'), S.FL, c(FL_REWRITTEN))}
        (call $oo_insert ${lg('fi')} ${lg('j')} ${lg('rec')})
        (if (global.get $oo_bail) (then (return))))
      ${inc('i')}
      (br $bl)))`)})

;; ---- source sets ----
(func $of_zero (param $p i32) (param $bytes i32) (memory.fill ${lg('p')} (i32.const 0) ${lg('bytes')}))
(func $of_copy (param $d i32) (param $s i32) (memory.copy ${lg('d')} ${lg('s')} ${stBytes}))
(func $of_join (param $d i32) (param $s i32)
  (local $k i32) (local $n i32)
  ${ls('n', `(i32.mul ${gg('w')} (i32.const 7))`)}
  ${forUp('k', c(0), lg('n'), `(i32.store ${W4(lg('d'), lg('k'))} (i32.or (i32.load ${W4(lg('d'), lg('k'))}) (i32.load ${W4(lg('s'), lg('k'))})))`)})
(func $of_eq (param $d i32) (param $s i32) (result i32)
  (local $k i32) (local $n i32)
  ${ls('n', `(i32.mul ${gg('w')} (i32.const 7))`)}
  ${forUp('k', c(0), lg('n'), `(if (i32.ne (i32.load ${W4(lg('d'), lg('k'))}) (i32.load ${W4(lg('s'), lg('k'))})) (then (return (i32.const 0))))`)}
  (i32.const 1))
(func $of_bit (param $set i32) (param $r i32) (result i32)
  (i32.and (i32.shr_u (i32.load ${W4(lg('set'), `(i32.shr_u ${lg('r')} (i32.const 5))`)}) ${lg('r')}) (i32.const 1)))
(func $of_bset (param $set i32) (param $r i32)
  (local $p i32)
  ${ls('p', W4(lg('set'), `(i32.shr_u ${lg('r')} (i32.const 5))`))}
  (i32.store ${lg('p')} (i32.or (i32.load ${lg('p')}) (i32.shl (i32.const 1) ${lg('r')}))))
(func $of_bclr (param $set i32) (param $r i32)
  (local $p i32)
  ${ls('p', W4(lg('set'), `(i32.shr_u ${lg('r')} (i32.const 5))`))}
  (i32.store ${lg('p')} (i32.and (i32.load ${lg('p')}) (i32.xor (i32.shl (i32.const 1) ${lg('r')}) (i32.const -1)))))
;; s[f] = { r }
(func $of_only (param $st i32) (param $f i32) (param $r i32)
  (call $of_zero ${setAt(lg('st'), lg('f'))} (i32.shl ${gg('w')} (i32.const 2)))
  (call $of_bset ${setAt(lg('st'), lg('f'))} ${lg('r')}))
;; Does record r read vreg x (x = -2: any guest register)?
(func $of_reads (param $r i32) (param $x i32) (result i32)
  (local $op i32) (local $v i32)
  ${ls('op', OA(AL('recs', lg('r'))))}
  ${SLOTS6.map((s) => `${ls('v', L(lg('op'), s))}
  (if (i32.ge_s ${lg('v')} (i32.const 0)) (then
    (if (select (i32.lt_s ${lg('v')} ${c(FIRST_TEMP)}) (i32.eq ${lg('v')} ${lg('x')}) (i32.eq ${lg('x')} (i32.const -2)))
      (then (return (i32.const 1))))))`).join('\n  ')}
  (i32.const 0))
;; A write of x dirties every producer in any source set that read it.
(func $of_clobbers (param $st i32) (param $x i32)
  (local $k i32) (local $m i32) (local $f i32) (local $r i32)
  ${forUp('k', c(0), gg('w'), `
    ${ls('m', c(0))}
    ${forUp('f', c(0), c(6), ls('m', `(i32.or ${lg('m')} (i32.load ${W4(setAt(lg('st'), lg('f')), lg('k'))}))`))}
    (block $me (loop $ml
      (br_if $me (i32.eqz ${lg('m')}))
      ${ls('r', `(i32.add (i32.shl ${lg('k')} (i32.const 5)) (i32.ctz ${lg('m')}))`)}
      ${ls('m', `(i32.and ${lg('m')} (i32.sub ${lg('m')} (i32.const 1)))`)}
      (if (i32.ne ${lg('r')} ${gg('nrec')}) (then
        (if (call $of_reads ${lg('r')} ${lg('x')}) (then (call $of_bset ${setAt(lg('st'), c(DIRTY))} ${lg('r')})))))
      (br $ml)))`)})
(func $of_transfer (param $st i32) (param $id i32)
  (local $op i32) (local $o i32) (local $d i32) (local $m i32) (local $k i32) (local $x i32) (local $f i32)
  ${ls('op', OA(lg('id')))}
  ${ls('o', L(lg('op'), S.O))}
  ${ls('d', `(call $oo_opdef ${lg('op')})`)}
  (if (i32.ge_s ${lg('d')} (i32.const 0)) (then (call $of_clobbers ${lg('st')} ${lg('d')})))
  (if ${isOp(lg('o'), 'reload')} (then (call $of_clobbers ${lg('st')} (i32.const -2))))
  (if ${isOp(lg('o'), 'rec')} (then
    ${ls('m', `(call $of_recdefs ${lg('op')})`)}
    ${forItems(lg('m'), 'k', 'x', `(call $of_only ${lg('st')} ${lg('x')} ${AL('ridx', lg('id'))})`)}
    (call $of_bclr ${setAt(lg('st'), c(DIRTY))} ${AL('ridx', lg('id'))})
    (return)))
  (if (i32.or (i32.eq ${lg('o')} ${gg('callh')}) ${isOp(lg('o'), 'reload')}) (then
    ${forUp('f', c(0), c(6), `(call $of_only ${lg('st')} ${lg('f')} ${gg('nrec')})`)})))
(func $of_in (param $fi i32) (result i32) (i32.add ${gg('st')} (i32.mul (i32.add (i32.shl ${lg('fi')} (i32.const 1)) (i32.const 3)) ${stBytes})))
(func $of_out (param $fi i32) (result i32) (i32.add (call $of_in ${lg('fi')}) ${stBytes}))
(func $of_run (param $fi i32) (param $st i32)
  (local $i i32)
  ${forUp('i', c(0), `(call $of_len ${lg('fi')})`, `(call $of_transfer ${lg('st')} (call $of_id ${lg('fi')} ${lg('i')}))`)})
(func $of_flow
  (local $fi i32) (local $chg i32) (local $acc i32) (local $t i32) (local $have i32) (local $fa i32) (local $k i32)
  (local $q i32) (local $qf i32) (local $bid i32) (local $i i32) (local $id i32)
  ${ls('acc', gg('st'))}
  ${ls('t', `(i32.add ${gg('st')} ${stBytes})`)}
  ${forUp('fi', c(0), gg('nfast'), AS('reach', lg('fi'), c(0)))}
  ${ls('chg', c(1))}
  (block $e (loop $l
    (br_if $e (i32.eqz ${lg('chg')}))
    ${ls('chg', c(0))}
    ${forUp('fi', c(0), gg('nfast'), `
      (block $nx
        (call $of_zero ${lg('acc')} ${stBytes})
        ${ls('fa', FA(lg('fi')))}
        ${ls('bid', L(lg('fa'), F.ID))}
        ${ls('have', `(i32.eq ${L(lg('fa'), FX.KIND)} (i32.const 1))`)}
        ${forUp('k', c(0), L(lg('fa'), FX.PN), `
          ${ls('q', `(i32.load ${W4(L(lg('fa'), FX.PP), lg('k'))})`)}
          (if (i32.and (i32.ge_s ${lg('q')} (i32.const 0)) (i32.lt_s ${lg('q')} ${gg('nblk')})) (then
            ${ls('qf', AL('bid', lg('q')))}
            (if (i32.ge_s ${lg('qf')} (i32.const 0)) (then
              (if (call $of_hasdx ${lg('qf')} ${lg('bid')})
                (then
                  (if ${AL('reach', lg('qf'))} (then
                    (call $of_copy ${lg('t')} (call $of_in ${lg('qf')}))
                    ${forUp('i', c(0), `(call $of_len ${lg('qf')})`, `
                      ${ls('id', `(call $of_id ${lg('qf')} ${lg('i')})`)}
                      (if (i32.eq ${L(OA(lg('id')), S.DX)} ${lg('bid')}) (then
                        (call $of_join ${lg('acc')} ${lg('t')}) ${ls('have', c(1))}))
                      (call $of_transfer ${lg('t')} ${lg('id')})`)})))
                (else
                  (if ${AL('reach', lg('qf'))} (then
                    (call $of_join ${lg('acc')} (call $of_out ${lg('qf')})) ${ls('have', c(1))}))))))))`)}
        (br_if $nx (i32.eqz ${lg('have')}))
        (br_if $nx (i32.and (i32.ne ${AL('reach', lg('fi'))} (i32.const 0)) (call $of_eq (call $of_in ${lg('fi')}) ${lg('acc')})))
        (call $of_copy (call $of_in ${lg('fi')}) ${lg('acc')})
        ${AS('reach', lg('fi'), c(1))}
        (call $of_copy ${lg('t')} ${lg('acc')})
        (call $of_run ${lg('fi')} ${lg('t')})
        (call $of_copy (call $of_out ${lg('fi')}) ${lg('t')})
        ${ls('chg', c(1))})`)}
    (br $l))))
;; The one source of flag f in state st, or -1 when there are none or several.
(func $of_single (param $st i32) (param $f i32) (result i32)
  (local $s i32) (local $k i32) (local $v i32) (local $r i32)
  ${ls('s', setAt(lg('st'), lg('f')))}
  ${ls('r', c(-1))}
  ${forUp('k', c(0), gg('w'), `
    ${ls('v', `(i32.load ${W4(lg('s'), lg('k'))})`)}
    (if ${lg('v')} (then
      (if (i32.or (i32.ge_s ${lg('r')} (i32.const 0)) (i32.ne (i32.popcnt ${lg('v')}) (i32.const 1))) (then (return (i32.const -1))))
      ${ls('r', `(i32.add (i32.shl ${lg('k')} (i32.const 5)) (i32.ctz ${lg('v')}))`)}))`)}
  ${lg('r')})
(func $of_direct (param $st i32) (param $f i32) (result i32)
  (local $r i32)
  ${ls('r', `(call $of_single ${lg('st')} ${lg('f')})`)}
  (if (i32.lt_s ${lg('r')} (i32.const 0)) (then (return (i32.const 0))))
  (if (i32.eq ${lg('r')} ${gg('nrec')}) (then (return (i32.const 1))))
  (i32.eqz (call $of_bit ${setAt(lg('st'), c(DIRTY))} ${lg('r')})))
;; needOf(op): an ordered set, or -1 (not a consumer).
(func $of_needof (param $id i32) (result i32)
  (local $op i32) (local $o i32) (local $live i32) (local $defs i32) (local $r i32) (local $k i32) (local $x i32)
  ${ls('op', OA(lg('id')))}
  ${ls('o', L(lg('op'), S.O))}
  (if (i32.eq ${lg('o')} ${gg('getcc')}) (then (return (call $of_ccreads ${L(lg('op'), S.CC)}))))
  (if ${isOp(lg('o'), 'flush')} (then (return ${L(lg('op'), S.M)})))
  (if (i32.ne ${lg('o')} ${gg('callh')}) (then (return (i32.const -1))))
  ${ls('live', AL('la', lg('id')))}
  (if (i32.eq ${lg('live')} (i32.const -1)) (then ${ls('live', c(ALL6P))}))
  ${ls('defs', `(call $of_callhdefs ${lg('op')})`)}
  ${forItems(lg('live'), 'k', 'x', `(if (i32.eqz (i32.and (i32.shr_u ${lg('defs')} ${lg('x')}) (i32.const 1)))
    (then ${ls('r', `(call $ol_add ${lg('r')} ${lg('x')})`)}))`)}
  (if (call $of_callhreads ${lg('op')}) (then ${ls('r', `(call $ol_add ${lg('r')} (i32.const 0))`)}))
  ${lg('r')})
;; Every flag some consumer reads through a merge, in first-seen order.
(func $of_needfv
  (local $fi i32) (local $t i32) (local $i i32) (local $id i32) (local $need i32) (local $k i32) (local $x i32)
  ${ls('t', gg('st'))}
  ${forUp('fi', c(0), gg('nfast'), `
    (if ${AL('reach', lg('fi'))} (then
      (call $of_copy ${lg('t')} (call $of_in ${lg('fi')}))
      ${forUp('i', c(0), `(call $of_len ${lg('fi')})`, `
        ${ls('id', `(call $of_id ${lg('fi')} ${lg('i')})`)}
        ${ls('need', `(call $of_needof ${lg('id')})`)}
        (if (i32.ne ${lg('need')} (i32.const -1)) (then
          ${forItems(lg('need'), 'k', 'x', `(if (i32.eqz (call $of_direct ${lg('t')} ${lg('x')}))
            (then ${gs('fvl', `(call $ol_add ${gg('fvl')} ${lg('x')})`)}))`)}))
        (call $of_transfer ${lg('t')} ${lg('id')})`)}))`)})

;; ---- the rewrite ----
(func $of_push (param $id i32)
  (if (i32.ge_s ${gg('on')} ${gg('opcap')}) (then (global.set $oo_bail (i32.const 1)) (return)))
  ${AS('outl', gg('on'), lg('id'))}
  ${gs('on', `(i32.add ${gg('on')} (i32.const 1))`)})
(func $of_fops (param $k i32) (param $f i32) (result i32)
  ${table(`(i32.add (i32.mul ${lg('k')} (i32.const 6)) ${lg('f')})`, fopsTab, sm('a', 'b', 's', 'r', 'cin', 'nz'))})
;; flagOf(rec r, f): a flagof op carrying the operands f reads.
(func $of_flagof (param $r i32) (param $f i32) (result i32)
  (local $rec i32) (local $d i32) (local $n i32) (local $a i32) (local $m i32) (local $k i32)
  ${ls('rec', OA(AL('recs', lg('r'))))}
  ${ls('d', '(call $of_temp)')}
  ${ls('n', `(call $of_new ${c(OP.flagof)})`)}
  ${ls('a', OA(lg('n')))}
  ${ST(lg('a'), S.D, lg('d'))} ${ST(lg('a'), X.XF, lg('f'))} ${ST(lg('a'), X.RK, L(lg('rec'), X.RK))}
  ${ST(lg('a'), S.W, L(lg('rec'), S.W))} ${ST(lg('a'), S.FL, c(FL_PIN))}
  ${ls('k', L(lg('rec'), X.RK))}
  ${ls('m', `(call $of_fops ${lg('k')} ${lg('f')})`)}
  ${SLOTS6.map((s, j) => `(if (i32.and (i32.ne (i32.and ${lg('m')} ${c(1 << j)}) (i32.const 0)) (i32.ge_s ${L(lg('rec'), s)} (i32.const 0)))
    (then ${ST(lg('a'), s, L(lg('rec'), s))}))`).join('\n  ')}
  (if (i32.or (i32.eq ${lg('k')} ${c(RK.shift)}) (i32.eq ${lg('k')} ${c(RK.dsh)})) (then
    ${ST(lg('a'), X.SHN, L(lg('rec'), X.SHN))} ${ST(lg('a'), S.I, L(lg('rec'), S.I))} ${ST(lg('a'), S.IR, L(lg('rec'), S.IR))}))
  (call $of_push ${lg('n')})
  ${lg('d')})
(func $of_mkgetf (param $d i32) (param $f i32)
  (local $n i32)
  ${ls('n', `(call $of_new ${gg('getf')})`)}
  ${ST(OA(lg('n')), S.D, lg('d'))} ${ST(OA(lg('n')), X.XF, lg('f'))}
  (call $of_push ${lg('n')}))
(func $of_value (param $st i32) (param $f i32) (result i32)
  (local $r i32) (local $d i32)
  (if (i32.eqz (call $of_direct ${lg('st')} ${lg('f')})) (then (return ${fv(lg('f'))})))
  ${ls('r', `(call $of_single ${lg('st')} ${lg('f')})`)}
  (if (i32.eq ${lg('r')} ${gg('nrec')}) (then
    ${ls('d', '(call $of_temp)')}
    (call $of_mkgetf ${lg('d')} ${lg('f')})
    (return ${lg('d')})))
  (call $of_flagof ${lg('r')} ${lg('f')}))
(func $of_reloadfv
  (local $f i32)
  ${forUp('f', c(0), c(6), `(if (i32.ne ${fv(lg('f'))} ${c(NONE)}) (then (call $of_mkgetf ${fv(lg('f'))} ${lg('f')})))`)})
;; materialize(need): the live flags into L1's record.
(func $of_materialize (param $st i32) (param $need i32)
  (local $own i32) (local $k i32) (local $x i32) (local $p i32) (local $ok i32) (local $s i32) (local $rec i32) (local $rk i32)
  (local $n i32) (local $a i32) (local $fcf i32) (local $v0 i32) (local $v1 i32) (local $v2 i32) (local $v3 i32) (local $v4 i32) (local $v5 i32)
  ${forItems(lg('need'), 'k', 'x', `(if (i32.eqz (i32.and (call $of_direct ${lg('st')} ${lg('x')})
      (i32.eq (call $of_single ${lg('st')} ${lg('x')}) ${gg('nrec')})))
    (then ${ls('own', `(call $ol_add ${lg('own')} ${lg('x')})`)}))`)}
  (if (i32.eqz (i32.and ${lg('own')} (i32.const 7))) (then (return)))
  ${ls('p', c(-1))} ${ls('ok', c(1))}
  ${forItems(lg('own'), 'k', 'x', `
    (if (i32.eqz (call $of_direct ${lg('st')} ${lg('x')})) (then ${ls('ok', c(0))})
    (else
      ${ls('s', `(call $of_single ${lg('st')} ${lg('x')})`)}
      (if (i32.lt_s ${lg('p')} (i32.const 0)) (then ${ls('p', lg('s'))})
      (else (if (i32.ne ${lg('s')} ${lg('p')}) (then ${ls('ok', c(0))}))))))`)}
  (if ${lg('ok')} (then
    ${ls('rec', OA(AL('recs', lg('p'))))}
    ${ls('rk', L(lg('rec'), X.RK))}
    (if (i32.and (i32.and (i32.ne ${lg('rk')} ${c(RK.mul)}) (i32.ne ${lg('rk')} ${c(RK.shift)}))
                 (i32.and (i32.ne ${lg('rk')} ${c(RK.dsh)})
                          (i32.eqz (i32.and (call $ol_mask ${lg('own')}) (i32.xor (call $ol_mask (call $of_recdefs ${lg('rec')})) (i32.const -1))))))
      (then
        ${ls('fcf', c(-2))}
        (if (i32.and (i32.and (i32.ge_s ${lg('rk')} ${c(RK.inc)}) (i32.le_s ${lg('rk')} ${c(RK.dec32)})) (call $ol_has ${lg('need')} (i32.const 0)))
          (then ${ls('fcf', `(call $of_value ${lg('st')} (i32.const 0))`)}))
        ${ls('n', `(call $of_new ${gg('wrec')})`)}
        ${ls('a', OA(lg('n')))}
        ${ST(lg('a'), X.RK, lg('rk'))} ${ST(lg('a'), S.W, L(lg('rec'), S.W))}
        ${[S.A, S.B, S.S, S.R, S.CIN].map((s) => ST(lg('a'), s, L(lg('rec'), s))).join(' ')}
        ${ST(lg('a'), S.FCF, lg('fcf'))} ${ST(lg('a'), S.FL, c(FL_PIN))}
        (call $of_push ${lg('n')})
        (return)))))
  ${[0, 1, 2, 3, 4, 5].map((f) => ls(`v${f}`, c(-1))).join(' ')}
  ${forItems(lg('own'), 'k', 'x', [0, 1, 2, 3, 4, 5].map((f) =>
    `(if (i32.eq ${lg('x')} ${c(f)}) (then ${ls(`v${f}`, `(call $of_value ${lg('st')} ${lg('x')})`)}))`).join(' '))}
  ${ls('n', `(call $of_new ${gg('wflags')})`)}
  ${ls('a', OA(lg('n')))}
  ${[S.FC, S.FP, S.FA, S.FZ, S.FS, S.FO].map((s, f) => ST(lg('a'), s, lg(`v${f}`))).join(' ')}
  (call $of_push ${lg('n')}))
(func $of_op3 (param $o i32) (param $d i32) (param $a i32) (param $b i32)
  (local $n i32)
  ${ls('n', `(call $of_new ${lg('o')})`)}
  ${ST(OA(lg('n')), S.D, lg('d'))} ${ST(OA(lg('n')), S.A, lg('a'))} ${ST(OA(lg('n')), S.B, lg('b'))}
  (call $of_push ${lg('n')}))
;; composeCC(cc, v, d): v the six flag values (only the ones cc reads are set).
(func $of_compose (param $cc i32) (param $d i32) (param $vc i32) (param $vp i32) (param $vz i32) (param $vs i32) (param $vo i32)
  (local $r i32) (local $x i32) (local $h i32) (local $n i32)
  ${ls('h', `(i32.shr_u ${lg('cc')} (i32.const 1))`)}
  (if (i32.eq ${lg('h')} (i32.const 0)) (then ${ls('r', lg('vo'))})
  (else (if (i32.eq ${lg('h')} (i32.const 1)) (then ${ls('r', lg('vc'))})
  (else (if (i32.eq ${lg('h')} (i32.const 2)) (then ${ls('r', lg('vz'))})
  (else (if (i32.eq ${lg('h')} (i32.const 3)) (then
    ${ls('r', '(call $of_temp)')} (call $of_op3 ${c(OP.or)} ${lg('r')} ${lg('vc')} ${lg('vz')}))
  (else (if (i32.eq ${lg('h')} (i32.const 4)) (then ${ls('r', lg('vs'))})
  (else (if (i32.eq ${lg('h')} (i32.const 5)) (then ${ls('r', lg('vp'))})
  (else (if (i32.eq ${lg('h')} (i32.const 6)) (then
    ${ls('r', '(call $of_temp)')} (call $of_op3 ${c(OP.xor)} ${lg('r')} ${lg('vs')} ${lg('vo')}))
  (else
    ${ls('x', '(call $of_temp)')} (call $of_op3 ${c(OP.xor)} ${lg('x')} ${lg('vs')} ${lg('vo')})
    ${ls('r', '(call $of_temp)')} (call $of_op3 ${c(OP.or)} ${lg('r')} ${lg('vz')} ${lg('x')})))))))))))))))
  (if (i32.and ${lg('cc')} (i32.const 1))
    (then
      ${ls('n', `(call $of_new ${c(OP.xori)})`)}
      ${ST(OA(lg('n')), S.D, lg('d'))} ${ST(OA(lg('n')), S.A, lg('r'))}
      ${ST(OA(lg('n')), S.I, c(1))} ${ST(OA(lg('n')), S.IR, c(0))} ${ST(OA(lg('n')), S.W, c(32))})
    (else
      ${ls('n', `(call $of_new ${c(OP.mov)})`)}
      ${ST(OA(lg('n')), S.D, lg('d'))} ${ST(OA(lg('n')), S.A, lg('r'))}))
  (call $of_push ${lg('n')}))
;; fuseCC(rec r, cc): one op in place of getcc op gid, or -1.
(func $of_fuse (param $r i32) (param $cc i32) (param $gid i32) (result i32)
  (local $rec i32) (local $k i32) (local $nci i32) (local $m i32) (local $n i32) (local $a i32) (local $b i32)
  (local $w i32) (local $mv i32) (local $sh i32)
  ${ls('rec', OA(AL('recs', lg('r'))))}
  ${ls('k', L(lg('rec'), X.RK))}
  ${ls('nci', `(i32.and (i32.lt_s ${L(lg('rec'), S.CIN)} (i32.const 0)) (i32.eqz (i32.and ${L(lg('rec'), S.FL)} ${c(FL_ADC)})))`)}
  ${ls('w', L(lg('rec'), S.W))}
  ${ls('mv', c(-1))}
  (block $done
    (if (i32.or (i32.eq ${lg('k')} ${c(RK.sub)}) (i32.eq ${lg('k')} ${c(RK.sub32)})) (then
      (br_if $done (i32.eqz ${lg('nci')}))
      ${ls('m', `(call $of_tab_sub ${lg('cc')})`)}
      (if ${lg('m')} (then ${ls('a', L(lg('rec'), S.A))} ${ls('b', L(lg('rec'), S.B))}
        (if (i32.eq ${lg('b')} ${c(NONE)}) (then ${ls('b', c(-1))})) (br $done)))
      ${ls('m', `(call $of_tab_onr_sub ${lg('cc')})`)}
      (if ${lg('m')} (then ${ls('a', L(lg('rec'), S.R))} ${ls('b', c(-1))} (br $done)))
      (return (i32.const -1))))
    (if (i32.or (i32.eq ${lg('k')} ${c(RK.add)}) (i32.eq ${lg('k')} ${c(RK.add32)})) (then
      (br_if $done (i32.eqz ${lg('nci')}))))
    (if (i32.or (i32.or (i32.eq ${lg('k')} ${c(RK.add)}) (i32.eq ${lg('k')} ${c(RK.add32)}))
                (i32.or (i32.eq ${lg('k')} ${c(RK.dsh)}) (i32.and (i32.ge_s ${lg('k')} ${c(RK.inc)}) (i32.le_s ${lg('k')} ${c(RK.dec32)})))) (then
      ${ls('m', `(call $of_tab_onr ${lg('cc')})`)}
      (if ${lg('m')} (then ${ls('a', L(lg('rec'), S.R))} ${ls('b', c(-1))} (br $done)))
      (return (i32.const -1))))
    (if (i32.eq ${lg('k')} ${c(RK.shift)}) (then
      ${ls('sh', L(lg('rec'), X.SHN))}
      (br_if $done (i32.or (i32.eq ${lg('sh')} ${c(SH.rol)}) (i32.eq ${lg('sh')} ${c(SH.ror)})))
      ${ls('m', `(call $of_tab_onr ${lg('cc')})`)}
      (if ${lg('m')} (then ${ls('a', L(lg('rec'), S.R))} ${ls('b', c(-1))} (br $done)))
      (return (i32.const -1))))
    (if (i32.eq ${lg('k')} ${c(RK.logic)}) (then
      ${ls('m', `(call $of_tab_logic ${lg('cc')})`)}
      (if ${lg('m')} (then ${ls('a', L(lg('rec'), S.R))} ${ls('b', c(-1))} (br $done)))
      (if (i32.eq ${lg('cc')} ${c(CC_NAMES.indexOf('le'))}) (then ${ls('m', c(CC.le))} ${ls('a', L(lg('rec'), S.R))} ${ls('b', c(-1))} (br $done)))
      (if (i32.eq ${lg('cc')} ${c(CC_NAMES.indexOf('g'))}) (then ${ls('m', c(CC.gt))} ${ls('a', L(lg('rec'), S.R))} ${ls('b', c(-1))} (br $done)))
      (if (i32.or (i32.eq ${lg('cc')} ${c(CC_NAMES.indexOf('b'))}) (i32.eq ${lg('cc')} ${c(CC_NAMES.indexOf('o'))})) (then ${ls('mv', c(0))} (br $done)))
      (if (i32.or (i32.eq ${lg('cc')} ${c(CC_NAMES.indexOf('ae'))}) (i32.eq ${lg('cc')} ${c(CC_NAMES.indexOf('no'))})) (then ${ls('mv', c(1))} (br $done)))
      (return (i32.const -1))))
    (if (i32.eq ${lg('k')} ${c(RK.mul)}) (then
      ${ls('w', c(32))}
      (if (i32.or (i32.eq ${lg('cc')} ${c(CC_NAMES.indexOf('o'))}) (i32.eq ${lg('cc')} ${c(CC_NAMES.indexOf('b'))}))
        (then ${ls('m', c(CC.nz))} ${ls('a', L(lg('rec'), S.NZ))} ${ls('b', c(-1))} (br $done)))
      (if (i32.or (i32.eq ${lg('cc')} ${c(CC_NAMES.indexOf('no'))}) (i32.eq ${lg('cc')} ${c(CC_NAMES.indexOf('ae'))}))
        (then ${ls('m', c(CC.z))} ${ls('a', L(lg('rec'), S.NZ))} ${ls('b', c(-1))} (br $done)))
      (return (i32.const -1))))
    (return (i32.const -1)))
  (if (i32.and (i32.eqz ${lg('m')}) (i32.lt_s ${lg('mv')} (i32.const 0))) (then (return (i32.const -1))))
  (if (i32.ge_s ${lg('mv')} (i32.const 0))
    (then
      ${ls('n', `(call $of_new ${c(OP.movi)})`)}
      ${ST(OA(lg('n')), S.I, lg('mv'))} ${ST(OA(lg('n')), S.IR, c(0))})
    (else
      ${ls('n', `(call $of_new ${c(OP.cc)})`)}
      ${ST(OA(lg('n')), S.CC, lg('m'))} ${ST(OA(lg('n')), S.A, lg('a'))} ${ST(OA(lg('n')), S.B, lg('b'))}
      ${ST(OA(lg('n')), S.I, c(0))} ${ST(OA(lg('n')), S.IR, c(0))} ${ST(OA(lg('n')), S.W, lg('w'))}))
  ${ST(OA(lg('n')), S.D, L(OA(lg('gid')), S.D))} ${ST(OA(lg('n')), S.FL, c(FL_PIN))}
  ${AS('src', lg('n'), lg('gid'))}
  ${lg('n')})
(func $of_tab_sub (param $cc i32) (result i32) ${table(lg('cc'), ccTab(subMap), 0)})
(func $of_tab_onr_sub (param $cc i32) (result i32) ${table(lg('cc'), ccTab({ s: 's', ns: 'ns', p: 'p', np: 'np' }), 0)})
(func $of_tab_onr (param $cc i32) (result i32) ${table(lg('cc'), ccTab(onRMap), 0)})
(func $of_tab_logic (param $cc i32) (result i32) ${table(lg('cc'), ccTab(logicMap), 0)})
(func $of_rewrite
  (local $fi i32) (local $t i32) (local $i i32) (local $id i32) (local $op i32) (local $o i32) (local $reach i32)
  (local $live i32) (local $m i32) (local $k i32) (local $x i32) (local $need i32) (local $s0 i32) (local $all i32)
  (local $n i32) (local $cc i32) (local $p i32) (local $fa i32)
  (local $vc i32) (local $vp i32) (local $vz i32) (local $vs i32) (local $vo i32)
  ${ls('t', gg('st'))}
  ${forUp('fi', c(0), gg('nfast'), `
    ${gs('on', c(0))}
    ${ls('reach', AL('reach', lg('fi')))}
    (if ${lg('reach')} (then (call $of_copy ${lg('t')} (call $of_in ${lg('fi')}))))
    ${forUp('i', c(0), `(call $of_len ${lg('fi')})`, `
      (block $nx
        ${ls('id', `(call $of_id ${lg('fi')} ${lg('i')})`)}
        ${ls('op', OA(lg('id')))}
        ${ls('o', L(lg('op'), S.O))}
        (if (i32.eqz ${lg('reach')}) (then
          (if (i32.eqz ${isOp(lg('o'), 'rec')}) (then (call $of_push ${lg('id')})))
          (br $nx)))
        (if ${isOp(lg('o'), 'rec')} (then
          ${ls('live', AL('la', lg('id')))}
          (if (i32.eq ${lg('live')} (i32.const -1)) (then ${ls('live', c(ALL6P))}))
          ${ls('m', `(call $of_recdefs ${lg('op')})`)}
          ${forItems(lg('m'), 'k', 'x', `
            (if (i32.and (i32.ne ${fv(lg('x'))} ${c(NONE)}) (call $ol_has ${lg('live')} ${lg('x')})) (then
              (call $of_op3 ${c(OP.mov)} ${fv(lg('x'))} (call $of_flagof ${AL('ridx', lg('id'))} ${lg('x')}) ${c(NONE)})))`)}
          (br $nx)))
        (if (i32.eq ${lg('o')} ${gg('getcc')}) (then
          ${ls('cc', L(lg('op'), S.CC))}
          ${ls('need', `(call $of_ccreads ${lg('cc')})`)}
          ;; srcs: every flag's direct source; fused when all are one record.
          ${ls('s0', c(-1))} ${ls('all', c(1))}
          ${forItems(lg('need'), 'k', 'x', `
            ${ls('p', `(select (call $of_single ${lg('t')} ${lg('x')}) (i32.const -1) (call $of_direct ${lg('t')} ${lg('x')}))`)}
            (if (i32.eqz ${lg('k')}) (then ${ls('s0', lg('p'))}) (else (if (i32.ne ${lg('p')} ${lg('s0')}) (then ${ls('all', c(0))}))))`)}
          (if (i32.and (i32.and (i32.ge_s ${lg('s0')} (i32.const 0)) (i32.ne ${lg('s0')} ${gg('nrec')})) ${lg('all')}) (then
            ${ls('n', `(call $of_fuse ${lg('s0')} ${lg('cc')} ${lg('id')})`)}
            (if (i32.ge_s ${lg('n')} (i32.const 0)) (then
              (call $of_push ${lg('n')})
              ${gs('fused', `(i32.add ${gg('fused')} (i32.const 1))`)}
              (br $nx)))))
          ${['vc', 'vp', 'vz', 'vs', 'vo'].map((v) => ls(v, c(NONE))).join(' ')}
          ${forItems(lg('need'), 'k', 'x', `
            ${ls('p', `(call $of_value ${lg('t')} ${lg('x')})`)}
            (if (i32.eq ${lg('x')} (i32.const 0)) (then ${ls('vc', lg('p'))}))
            (if (i32.eq ${lg('x')} (i32.const 1)) (then ${ls('vp', lg('p'))}))
            (if (i32.eq ${lg('x')} (i32.const 3)) (then ${ls('vz', lg('p'))}))
            (if (i32.eq ${lg('x')} (i32.const 4)) (then ${ls('vs', lg('p'))}))
            (if (i32.eq ${lg('x')} (i32.const 5)) (then ${ls('vo', lg('p'))}))`)}
          (call $of_compose ${lg('cc')} ${L(lg('op'), S.D)} ${lg('vc')} ${lg('vp')} ${lg('vz')} ${lg('vs')} ${lg('vo')})
          ${gs('composed', `(i32.add ${gg('composed')} (i32.const 1))`)}
          (br $nx)))
        (if (i32.eq ${lg('o')} ${gg('callh')}) (then
          (call $of_materialize ${lg('t')} (call $of_needof ${lg('id')}))
          (call $of_push ${lg('id')})
          (call $of_reloadfv)
          (br $nx)))
        (if ${isOp(lg('o'), 'flush')} (then
          (call $of_materialize ${lg('t')} (call $of_needof ${lg('id')}))
          (call $of_push ${lg('id')})
          (br $nx)))
        (call $of_push ${lg('id')})
        (if ${isOp(lg('o'), 'reload')} (then (call $of_reloadfv))))
      (if (global.get $oo_bail) (then (return)))
      (if ${lg('reach')} (then (call $of_transfer ${lg('t')} ${lg('id')})))`)}
    ;; the block's new list, from the pool
    ${ls('p', '(global.get $oo_pool)')}
    (if (i32.gt_u (i32.add ${lg('p')} (i32.shl ${gg('on')} (i32.const 2))) (global.get $oo_poolend))
      (then (global.set $oo_bail (i32.const 2)) (return)))
    (memory.copy ${lg('p')} ${gg('outl')} (i32.shl ${gg('on')} (i32.const 2)))
    (global.set $oo_pool (i32.add ${lg('p')} (i32.shl ${gg('on')} (i32.const 2))))
    ${ls('fa', FA(lg('fi')))}
    ${ST(lg('fa'), F.LP, lg('p'))} ${ST(lg('fa'), F.LN, gg('on'))} ${ST(lg('fa'), F.CAP, gg('on'))}`)})
;; forwardFlags (uop-opt.js).
(func (export "opt_flags") (result i32)
  (local $fi i32) (local $i i32) (local $id i32) (local $r i32) (local $k i32) (local $f i32) (local $op i32) (local $need i32)
  (global.set $oo_ops ${hd('OPS')})
  (global.set $oo_fb ${hd('FB')})
  (global.set $oo_bid ${hd('BID')})
  (global.set $oo_pool ${hd('POOL')})
  (global.set $oo_poolend ${hd('POOLEND')})
  (global.set $oo_bail (i32.const 0))
  ${['bid', 'la', 'src', 'node', 'ridx', 'recs', 'livein', 'reach', 'outl', 'st', 'nops', 'opcap', 'nfast', 'nblk', 'nv',
    'guards', 'shmask'].map((g) => gs(g, hd(g.toUpperCase()))).join('\n  ')}
  ${gs('fvl', c(0))} ${gs('fused', c(0))} ${gs('composed', c(0))}
  ;; the op ids of names past the fixed table (per call: the encoder's)
  ${['getcc', 'callh', 'shift', 'getf', 'wrec', 'wflags'].map((n, k) =>
    gs(n, `(i32.load (i32.const ${H + 4 * (FH.FV + 6 + k)}))`)).join('\n  ')}
  (call $of_liveness)
  (if ${gg('guards')} (then (call $of_prelude)))
  (if (global.get $oo_bail) (then (return (call $of_finish))))
  ;; inc/dec: the operand is the result less one, and the producer keeps only r.
  ${forUp('fi', c(0), gg('nfast'), forUp('i', c(0), `(call $of_len ${lg('fi')})`, `
    ${ls('id', `(call $of_id ${lg('fi')} ${lg('i')})`)}
    ${ls('op', OA(lg('id')))}
    (if ${isOp(L(lg('op'), S.O), 'rec')} (then
      (if (i32.and (i32.ge_s ${L(lg('op'), X.RK)} ${c(RK.inc)}) (i32.le_s ${L(lg('op'), X.RK)} ${c(RK.dec32)})) (then
        ${ST(lg('op'), S.A, c(-1))} ${ST(lg('op'), S.S, c(-1))}))
      ${AS('ridx', lg('id'), lg('r'))} ${AS('recs', lg('r'), lg('id'))}
      ${inc('r')}))`))}
  ${gs('nrec', lg('r'))}
  ${gs('w', `(i32.shr_u (i32.add ${lg('r')} (i32.const 32)) (i32.const 5))`)}
  (if (i32.gt_s ${gg('w')} ${hd('WMAX')}) (then (global.set $oo_bail (i32.const 3)) (return (call $of_finish))))
  (call $of_flow)
  (call $of_needfv)
  ;; FV temps, in the order the flags were first needed.
  ${forUp('f', c(0), c(6), `(i32.store (i32.add (i32.const ${H + 4 * FH.FV}) (i32.shl ${lg('f')} (i32.const 2))) ${c(NONE)})`)}
  ${ls('need', gg('fvl'))}
  ${forItems(lg('need'), 'k', 'f', `(i32.store (i32.add (i32.const ${H + 4 * FH.FV}) (i32.shl ${lg('f')} (i32.const 2))) (call $of_temp))`)}
  (call $of_rewrite)
  (call $of_finish))
(func $of_finish (result i32)
  ${hdSet('NOPS', gg('nops'))}
  ${hdSet('NV', gg('nv'))}
  ${hdSet('NEEDFV', gg('fvl'))}
  ${hdSet('FUSED', gg('fused'))}
  ${hdSet('COMPOSED', gg('composed'))}
  ${hdSet('STATUS', '(global.get $oo_bail)')}
  (global.get $oo_bail))
`;
}

// ---------------------------------------------------------------------------
// The host's side: encode, run, decode.
// ---------------------------------------------------------------------------
function encode(B, w) {
  const p = B.p, H = isa.UOP_OPT >> 2;
  const fast = B.fastBlocks();
  const ops = [];
  for (const b of fast) for (const op of b.ops) ops.push(op);
  const nOps = ops.length, nBlk = p.blocks.length;
  const opCap = 3 * nOps + 64;
  let nRec = 0, nCallh = 0, nPred = 0, poolNeed = 0;
  for (const op of ops) { if (op.o === 'rec') nRec++; else if (op.o === 'callh') nCallh++; }
  for (const b of fast) { nPred += (b.preds || []).length; poolNeed += (b.ops.length + 8) * 4; }
  const wMax = (nRec + nCallh + 32) >> 5;
  let at = isa.UOP_OPT + HEADER_BYTES;
  const take = (bytes) => { const a = at; at += (bytes + 15) & ~15; return a; };
  const OPS = take(opCap * OP_WORDS * 4), FB = take(fast.length * FB_WORDS * 4), BID = take(nBlk * 4);
  const LA = take(opCap * 4), SRC = take(opCap * 4), NODE = take(opCap * 4), RIDX = take(opCap * 4), RECS = take(opCap * 4);
  const LIVEIN = take(fast.length * 4), REACH = take(fast.length * 4), OUTL = take(opCap * 4), PREDS = take(nPred * 4);
  const STA = take((2 * fast.length + 3) * 28 * wMax);
  const POOL = take(0);
  const POOLEND = POOL + 2 * poolNeed + opCap * 4 + fast.length * 16;
  if (!need(POOLEND)) return null;
  const names = new Map(), shs = new Map(), nodes = new Map();
  const opId = (o) => {
    if (typeof o !== 'string') return null;
    if (OP[o] !== undefined) return OP[o];
    if (!names.has(o)) names.set(o, OP_DYN + names.size);
    return names.get(o);
  };
  const shId = (s) => {
    if (s === undefined) return NONE;
    if (typeof s !== 'string') return null;
    if (SH[s] !== undefined) return SH[s];
    if (!shs.has(s)) shs.set(s, SH_DYN + shs.size);
    return shs.get(s);
  };
  const nodeId = (n) => {
    if (n === undefined) return NONE;
    if (!nodes.has(n)) nodes.set(n, nodes.size);
    return nodes.get(n);
  };
  for (let id = 0; id < nOps; id++) {
    const op = ops[id], o = OPS / 4 + id * OP_WORDS;
    w.fill(NONE, o, o + OP_WORDS);
    const oid = opId(op.o);
    if (oid === null) return null;
    w[o + S.O] = oid;
    for (const f of VFIELDS) { const v = encV(op[f]); if (v === null) return null; w[o + VSLOT[f]] = v; }
    const wv = encV(op.w); if (wv === null) return null;
    w[o + S.W] = wv;
    const dx = encV(op.dx); if (dx === null) return null;
    if (dx !== NONE && dx >= nBlk) return null;
    w[o + S.DX] = dx;
    w[o + S.I] = 0; w[o + S.IR] = 2; w[o + S.K] = 0; w[o + S.KR] = 2; w[o + S.M] = 0; w[o + S.MR] = 2;
    w[o + S.SH] = 0;
    w[o + S.FL] = (op.pin ? FL_PIN : 0) | (op.adc ? FL_ADC : 0);
    if (op.o === 'rec') {
      if (RK[op.k] === undefined) return null;
      w[o + X.RK] = RK[op.k];
      const sh = shId(op.sh); if (sh === null) return null;
      w[o + X.SHN] = sh;
      const iv = encNum(op.i); if (!iv) return null;
      w[o + S.I] = iv[0]; w[o + S.IR] = iv[1];
    } else if (op.o === 'callh') {
      const sh = shId(op.sh); if (sh === null) return null;
      w[o + X.SHN] = sh;
      if (op.nconst !== null && op.nconst !== undefined) {
        const kv = encNum(op.nconst); if (!kv) return null;
        w[o + S.K] = kv[0]; w[o + S.KR] = kv[1];
      }
    } else if (op.o === 'getcc') {
      if (!Number.isInteger(op.cc) || op.cc < 0 || op.cc > 15) return null;
      w[o + S.CC] = op.cc;
    } else if (op.o === 'flush') {
      const live = op.dyn ? ALL6 : [...B.liveAt(op.exitIp)];
      w[o + S.M] = pack(live);
    }
    w[LA / 4 + id] = -1; w[SRC / 4 + id] = -1; w[NODE / 4 + id] = nodeId(op.node); w[RIDX / 4 + id] = -1;
  }
  w.fill(-2, BID / 4, BID / 4 + nBlk);
  for (let k = 0; k < nBlk; k++) if (p.blocks[k].fast) w[BID / 4 + k] = -1;
  let pool = POOL, id = 0, pp = PREDS;
  for (let fi = 0; fi < fast.length; fi++) {
    const b = fast[fi], f = FB / 4 + fi * FB_WORDS;
    w[BID / 4 + b.id] = fi;
    const cap = b.ops.length + 8;
    w.fill(NONE, f, f + FB_WORDS);
    w[f + F.ID] = b.id; w[f + F.LP] = pool; w[f + F.LN] = b.ops.length; w[f + F.CAP] = cap;
    for (let i = 0; i < b.ops.length; i++) w[pool / 4 + i] = id++;
    pool += cap * 4;
    w[f + FX.KIND] = b.kind === 'fenter' ? 1 : 0;
    const preds = b.preds || [];
    w[f + FX.PP] = pp; w[f + FX.PN] = preds.length;
    for (const q of preds) { if (!Number.isInteger(q)) return null; w[pp / 4] = q; pp += 4; }
    const t = b.term;
    if (!t) { w[f + F.TK] = TK_NONE; continue; }
    if (t.o === 'br' || t.o === 'bcc') {
      w[f + F.TK] = t.o === 'br' ? TK_BR : TK_BCC;
      for (const [k, s] of [['t', F.TT], ['tx', F.TTX], ['f', F.TF], ['fx', F.TFX]]) {
        const v = encV(t[k]); if (v === null) return null;
        w[f + s] = v;
      }
    } else w[f + F.TK] = 4;
  }
  const hd = { NOPS: nOps, OPCAP: opCap, NFAST: fast.length, NBLK: nBlk, NV: p.nv, GUARDS: B.on('guards') ? 1 : 0,
    SHMASK: B.shmask, POOL: pool, POOLEND, STATUS: 0, OPS, FB, BID, LA, SRC, NODE, RIDX, RECS, LIVEIN, REACH, OUTL,
    ST: STA, WMAX: wMax, NEEDFV: 0, FUSED: 0, COMPOSED: 0 };
  for (const [k, v] of Object.entries(hd)) w[H + FH[k]] = v;
  ['getcc', 'callh', 'shift', 'getf', 'wrec', 'wflags'].forEach((n, k) => { w[H + FH.FV + 6 + k] = opId(n); });
  return { fast, ops, OPS, SRC, names: [...names.keys()], shs: [...shs.keys()] };
}

function decode(B, E, w) {
  const H = isa.UOP_OPT >> 2;
  const nameOf = (id) => (id < OP_DYN ? OPN[id] : E.names[id - OP_DYN]);
  const shOf = (id) => (id === NONE ? undefined : id < SH_DYN ? SHN0[id] : E.shs[id - SH_DYN]);
  const nOps0 = E.ops.length, nOps = w[H + FH.NOPS];
  const all = E.ops.slice();
  for (let id = 0; id < nOps0; id++) {
    const op = E.ops[id], o = E.OPS / 4 + id * OP_WORDS;
    if (w[o + S.FL] & FL_REWRITTEN) {
      rewrite(op, { o: 'shift', d: decV(w[o + S.D]), a: decV(w[o + S.A]), sh: shOf(w[o + X.SHN]), w: decV(w[o + S.W]),
        i: decNum(w[o + S.I], w[o + S.IR]) });
      continue;
    }
    for (const f of VFIELDS) {
      const v = w[o + VSLOT[f]];
      if (v !== (op[f] === undefined ? NONE : op[f])) op[f] = decV(v);
    }
  }
  const OPF = ['a', 'b', 's', 'r', 'cin', 'nz', 'fcf', 'fc', 'fp', 'fa', 'fz', 'fs', 'fo'];
  for (let id = nOps0; id < nOps; id++) {
    const o = E.OPS / 4 + id * OP_WORDS;
    const n = { o: nameOf(w[o + S.O]) };
    if (w[o + S.D] !== NONE) n.d = w[o + S.D];
    for (const f of OPF) if (w[o + VSLOT[f]] !== NONE) n[f] = w[o + VSLOT[f]];
    if (w[o + S.CC] !== NONE) n.cc = CCN[w[o + S.CC]];
    if (w[o + X.XF] !== NONE) n.f = ALL6[w[o + X.XF]];
    if (w[o + X.RK] !== NONE) n.k = KN[w[o + X.RK]];
    if (w[o + X.SHN] !== NONE) n.sh = shOf(w[o + X.SHN]);
    if (w[o + S.IR] !== 2) n.i = decNum(w[o + S.I], w[o + S.IR]);
    if (w[o + S.W] !== NONE) n.w = w[o + S.W];
    if (w[o + S.FL] & FL_PIN) n.pin = true;
    const src = w[E.SRC / 4 + id];
    if (src >= 0) { n.ip = all[src].ip; n.node = all[src].node; }
    all.push(n);
  }
  for (let fi = 0; fi < E.fast.length; fi++) {
    const b = E.fast[fi];
    const fb = (w[H + FH.FB] >> 2) + fi * FB_WORDS;
    const n = w[fb + F.LN], lp = w[fb + F.LP] >> 2;
    const out = new Array(n);
    for (let i = 0; i < n; i++) out[i] = all[w[lp + i]];
    b.ops = out;
  }
  B.p.nv = w[H + FH.NV];
  B.stats.flagMerge = unpack(w[H + FH.NEEDFV]).join('') || '-';
  B.stats.flagFused = w[H + FH.FUSED];
  B.stats.flagComposed = w[H + FH.COMPOSED];
}

function forwardFlags(B, jsPass) {
  const ex = B.vm && B.vm.exports;
  if (!ex || !ex.opt_flags) { OW.stats.js++; return jsPass(B); }
  const w = new Int32Array(B.vm.mem.buffer);
  OW.shared.resetBig('flags');
  const E = encode(B, w);
  if (!E) { count('flags', OW.shared.wasBig() ? 'tooBig' : 'noForm'); return jsPass(B); }
  if (ex.opt_flags()) { count('flags', 'bails'); return jsPass(B); }
  const grow = (w[(isa.UOP_OPT >> 2) + FH.NOPS] - E.ops.length) / Math.max(1, E.ops.length);
  if (!(OW.stats.flagsGrow >= grow)) OW.stats.flagsGrow = +grow.toFixed(3);
  decode(B, E, w);
  count('flags', 'wasm');
}

// The differential: the JS pass on a copy, the module on the program.
function forwardFlagsDiff(B, jsPass) {
  const twin = shadow(B);
  jsPass(twin);
  forwardFlags(B, jsPass);
  const st = (x) => `flags ${x.stats.flagMerge} ${x.stats.flagFused} ${x.stats.flagComposed}`;
  const a = `${canon(twin)}\n${st(twin)}`, b = `${canon(B)}\n${st(B)}`;
  if (a !== b) {
    OW.stats.diffs++;
    const dump = process.env.TOYVM_OPT_DIFF_DUMP;
    if (dump && OW.stats.diffs === 1) {
      require('fs').writeFileSync(`${dump}/flags-js.txt`, a);
      require('fs').writeFileSync(`${dump}/flags-wasm.txt`, b);
    }
    const la = a.split('\n'), lb = b.split('\n');
    let k = 0;
    while (k < la.length && la[k] === lb[k]) k++;
    throw new Error(`uop-opt-flags: forwardFlags differs from the JS pass at line ${k}:\n  js:   ${la[k]}\n  wasm: ${lb[k]}`);
  }
}

module.exports = { flagsWat, forwardFlags, forwardFlagsDiff, pack, unpack };
