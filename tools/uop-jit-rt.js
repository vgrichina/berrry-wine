'use strict';
// tl;dr: the runtime µop JIT's translator (benchmark prototype, opt-in, off by
// default; docs/uop-tier-design.md §53). Reads ONE live µop program out of
// guest memory and returns a wasm module whose one function "f" runs it with
// the 07j mailbox contract:
//
//   f(pc, budget) -> rpc, and in the mailbox (07j $uop_jitrt_enter):
//     +0 how: 0 left the program (exit), 3 hand over to $uop_fast at rpc
//     +4 budget, +8 io kind, +12 $eip, +16 set $uop_bexit, +20 dirty bits
//        (1 counters, 2 xwork), +24..+36 counter deltas, +40 xwork, +44 services (BCC)
//     +48..+68 the flag record (flag_op a b res sign_shift saved_cf), in and out
//     +72 df, +76 "RET needs threaded" (thread-return/null/cs/feed), +80
//        seams may be stepped over, +84 a pending observer is armed (in only)
//
// Control flow is structured (Ramsey, "Beyond Relooper", 2022): reverse
// postorder, dominator tree, a `loop` per loop header, a `block` per merge
// node, `br` for every non-inlined edge -- no dispatch per iteration. The
// program's entries (its head and the op after each service op, where
// $uop_run re-enters) hang off a virtual root that switches on $pc; an entry
// inside a loop is reached through a dispatch node in front of each enclosing
// loop's header that tests a label local (one compare per iteration of such
// a loop, none elsewhere). A graph that stays irreducible is refused.
//
// Every op it does not translate (x87, SSE, MMX, bulk, services, ...) hands
// over to $uop_fast at that op (how 3), which runs it and the rest of the
// program exactly as it always does; so does every window miss.
//
// Levels: a0 vregs in memory, operands constant; a1 guest registers and
// temps in wasm locals (live-in loaded at entry, may-written stored at each
// exit); a3 also the flag record in locals.
const { OPS, decodeProgram } = require('./uop-ops');
const { encodeModule } = require('./uop-jit-wasm');

const TRANSLATED = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 27, 28, 29, 30,
  32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65,
  68, 69, 70, 71, 78, 79, 80, 81, 84, 87, 112, 113, 115, 117, 118, 144, 145, 146]);
// ops after which $uop_run re-enters the program (it ran a service there)
const reentersAfter = (op, d) => !d.exit && (d.svc || op === 71 || op === 112 || op === 55 ||
  [57, 108, 109, 110, 122, 123, 124, 125, 126, 128, 129, 132, 141].includes(op));
const FLAGG = ['flag_op', 'flag_a', 'flag_b', 'flag_res', 'flag_sign_shift', 'saved_cf'];
const FOFF = { flag_op: 48, flag_a: 52, flag_b: 56, flag_res: 60, flag_sign_shift: 64, saved_cf: 68 };

function translate(dv, hdr, L, level) {
  const LV = { a0: 0, a1: 1, a3: 3 }[level];
  if (LV === undefined) throw new Error('bad level ' + level);
  const MB = L.mb;
  const code = hdr + 64, end = dv.getUint32(hdr + 12, true);
  if (!(end > code && end - code < 0x100000)) throw new Error('bad window slot address');
  const { uops, codeEnd } = decodeProgram(dv, code, end);
  const bad = uops.find(u => u.bad);
  if (bad) throw new Error(`unknown op ${bad.op}`);
  const isReg = v => v >= L.regBase && v < L.regBase + 32 && !(v & 3);
  const isTemp = v => v >= L.temps && v < L.temps + 0x4000 && !(v & 3);
  const ESP = L.regBase + 16;
  const at = new Map(uops.map((u, i) => [u.pc, i]));
  const isConst = v => v >= codeEnd && v < end;
  const local = v => LV >= 1 && (isReg(v) || isTemp(v));
  const tr = u => TRANSLATED.has(u.op);
  // ---- basic blocks
  const leaders = new Set([code]);
  const entries = [code];
  uops.forEach((u, i) => {
    const d = u.d, next = uops[i + 1] ? uops[i + 1].pc : null;
    d.kinds.split('').forEach((k, j) => { if (k === 't') leaders.add(u.args[j]); });
    if ([27, 58, 70, 112, 81].includes(u.op)) d.kinds.split('').forEach((k, j) => { if (k === 'x') leaders.add(u.args[j]); });
    if (u.op === 112) leaders.add(u.args[3]);
    if (u.op === 81) for (let k = 0; k < u.args[1]; k++) leaders.add(dv.getUint32(u.pc + 16 + 8 * k + 4, true));
    const term = d.br || d.exit || [27, 58, 62, 64, 70, 71, 79, 80, 81, 87, 112].includes(u.op) || !tr(u);
    if (term && next !== null) leaders.add(next);
    if (reentersAfter(u.op, d) && next !== null) entries.push(next);
  });
  for (const l of leaders) if (!at.has(l)) throw new Error(`label +0x${(l - code).toString(16)} is not an op`);
  const lead = [...leaders].sort((a, b) => a - b);
  const blockOf = new Map(lead.map((pc, i) => [pc, i]));
  const blocks = lead.map((pc, i) => {
    const s = at.get(pc), e = i + 1 < lead.length ? at.get(lead[i + 1]) : uops.length;
    return { pc, i, ops: uops.slice(s, e), kind: 'b' };
  });
  const nb = blocks.length;
  // ---- successors of a real block (edge multiplicity kept)
  const tgt = (u, k) => u.args[u.d.kinds.indexOf(k)];
  const fallsThrough = b => {
    const last = b.ops[b.ops.length - 1];
    if (!tr(last)) return false;
    if (last.d.exit || [25, 62, 81, 112].includes(last.op)) return false;
    return b.i + 1 < nb;
  };
  const realSucc = b => {
    const out = [], last = b.ops[b.ops.length - 1], o = last.op;
    if (tr(last)) {
      if (last.d.br || o === 62 || o === 64) out.push(blockOf.get(tgt(last, 't')));
      if (o === 27 || o === 58 || o === 70) out.push(blockOf.get(last.args[last.d.kinds.indexOf('x')]));
      if (o === 112) out.push(blockOf.get(last.args[2]), blockOf.get(last.args[3]));
      if (o === 81) { out.push(blockOf.get(last.args[2])); for (let k = 0; k < last.args[1]; k++) out.push(blockOf.get(dv.getUint32(last.pc + 16 + 8 * k + 4, true))); }
    }
    if (fallsThrough(b)) out.push(b.i + 1);
    return out;
  };
  const nodes = blocks.slice();
  for (const b of blocks) b.succ = realSucc(b);
  // ---- graph helpers
  const dfsRpo = (root, succOf) => {
    const seen = new Set([root]), post = [], st = [[root, 0]];
    while (st.length) {
      const top = st[st.length - 1], ss = succOf(top[0]);
      if (top[1] < ss.length) { const y = ss[top[1]++]; if (!seen.has(y)) { seen.add(y); st.push([y, 0]); } }
      else { post.push(top[0]); st.pop(); }
    }
    return post.reverse();
  };
  const doms = (rpo, preds) => {
    const num = new Map(rpo.map((x, k) => [x, k]));
    const idom = new Map([[rpo[0], rpo[0]]]);
    const inter = (a, b) => { while (a !== b) { while (num.get(a) > num.get(b)) a = idom.get(a); while (num.get(b) > num.get(a)) b = idom.get(b); } return a; };
    let ch = true;
    while (ch) {
      ch = false;
      for (const x of rpo.slice(1)) {
        let nd = null;
        for (const p of preds(x)) if (idom.has(p)) nd = nd === null ? p : inter(p, nd);
        if (nd !== null && idom.get(x) !== nd) { idom.set(x, nd); ch = true; }
      }
    }
    return { num, idom, dominates: (a, b) => { for (let x = b; ; x = idom.get(x)) { if (x === a) return true; if (x === rpo[0]) return false; } } };
  };
  // ---- loops of the graph rooted at the head (block 0)
  const predsOf = () => { const p = nodes.map(() => []); nodes.forEach((n, i) => n.succ.forEach(s => p[s].push(i))); return p; };
  let P = predsOf();
  const rpo0 = dfsRpo(0, x => nodes[x].succ);
  const D0 = doms(rpo0, x => P[x]);
  const loopOf = new Map(); // header -> Set of members
  for (const x of rpo0) for (const y of nodes[x].succ) {
    if (!D0.num.has(y) || D0.num.get(y) > D0.num.get(x)) continue;
    if (!D0.dominates(y, x)) throw new Error('irreducible');
    const body = loopOf.get(y) || new Set([y]);
    const st = [x];
    while (st.length) { const z = st.pop(); if (body.has(z)) continue; body.add(z); for (const q of P[z]) if (D0.num.has(q)) st.push(q); }
    loopOf.set(y, body);
  }
  // ---- entries: the virtual root, and a dispatch node per loop holding a secondary entry
  const entryIdx = new Map(); // block -> label value (1..)
  const sec = [...new Set(entries.slice(1).map(pc => blockOf.get(pc)))].filter(x => x !== undefined && x !== 0 && D0.num.has(x));
  sec.forEach((x, k) => entryIdx.set(x, k + 1));
  const headersOf = x => [...loopOf.entries()].filter(([, s]) => s.has(x)).map(([h, s]) => [h, s.size]).sort((a, b) => b[1] - a[1]).map(([h]) => h);
  const disp = new Map(); // header -> dispatch node index
  const routes = new Map(); // dispatch node -> [[labelValue, next node]]
  const V = nodes.length;
  nodes.push({ i: V, kind: 'V', succ: [], cases: [] });
  for (const e of sec) {
    const hs = headersOf(e).filter(h => h !== e);
    let prev = V;
    for (const h of hs) {
      if (!disp.has(h)) {
        const d = nodes.length;
        nodes.push({ i: d, kind: 'D', succ: [h], cases: [], header: h });
        disp.set(h, d);
      }
      const d = disp.get(h);
      if (prev === V) nodes[V].cases.push([entryIdx.get(e), d]);
      else nodes[prev].cases.push([entryIdx.get(e), d]);
      prev = d;
    }
    if (prev === V) nodes[V].cases.push([entryIdx.get(e), e]);
    else nodes[prev].cases.push([entryIdx.get(e), e]);
  }
  // dedupe cases per node (several entries route through the same next node)
  for (const n of nodes) if (n.cases) {
    const m = new Map(); for (const [v, t] of n.cases) { if (!m.has(t)) m.set(t, []); m.get(t).push(v); }
    n.cases = [...m.entries()].map(([t, vs]) => [vs, t]);
  }
  // every edge into a header with a dispatch node goes to that node instead,
  // except the dispatch node's own default edge
  const target = (x, y) => (disp.has(y) && disp.get(y) !== x ? disp.get(y) : y);
  for (const n of nodes) {
    const raw = n.kind === 'b' ? n.succ : [...n.cases.map(c => c[1]), n.kind === 'V' ? 0 : n.header];
    n.succ = raw.map(y => target(n.i, y));
  }
  // ---- structure from V
  P = predsOf();
  const rpo = dfsRpo(V, x => nodes[x].succ);
  const DD = doms(rpo, x => P[x]);
  const reach = DD.num;
  const isBack = (x, y) => reach.get(y) <= reach.get(x);
  const loopHdr = new Set(), fpreds = new Map();
  for (const x of rpo) for (const y of nodes[x].succ) {
    if (isBack(x, y)) { if (!DD.dominates(y, x)) throw new Error('irreducible after entry dispatch'); loopHdr.add(y); }
    else fpreds.set(y, (fpreds.get(y) || 0) + 1);
  }
  const isMerge = y => (fpreds.get(y) || 0) >= 2;
  const domKids = new Map();
  for (const x of rpo.slice(1)) { const p = DD.idom.get(x); if (!domKids.has(p)) domKids.set(p, []); domKids.get(p).push(x); }
  // ---- dataflow (over reachable nodes): liveness of locals, may/must-written for flushes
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
  const FW = { 28: FLAGG.slice(0, 5), 56: FLAGG, 65: ['flag_sign_shift'], 69: ['flag_op', 'flag_b', 'flag_res'], 144: FLAGG.slice(0, 5), 145: FLAGG.slice(0, 5), 146: FLAGG.slice(0, 5) };
  const FRd = { 55: FLAGG, 57: FLAGG };
  const vrefsF = u => {
    const x = vrefs(u);
    if (LV >= 3 && tr(u)) { for (const g of FW[u.op] || []) x.w.push('f_' + g); for (const g of FRd[u.op] || []) x.r.push('f_' + g); }
    return x;
  };
  const leaves = u => !tr(u) || u.d.exit || [71, 79, 80, 87, 112].includes(u.op) || !!u.d.mem;
  const allLocals = new Set();
  for (const u of uops) { const { r, w } = vrefs(u); r.forEach(v => allLocals.add(v)); w.forEach(v => allLocals.add(v)); }
  const keys = new Set(); for (const u of uops) vrefsF(u).w.forEach(v => keys.add(v));
  const regsAll = [...allLocals].filter(isReg);
  const exitLive = [...regsAll, ...(LV >= 3 ? FLAGG.map(g => 'f_' + g) : [])];
  for (const n of nodes) {
    n.use = new Set(); n.def = new Set();
    if (n.kind !== 'b') continue;
    for (const u of n.ops) {
      const { r, w } = vrefsF(u);
      if (leaves(u)) for (const v of exitLive) if (!n.def.has(v)) n.use.add(v);
      for (const v of r) if (!n.def.has(v)) n.use.add(v);
      for (const v of w) n.def.add(v);
    }
  }
  for (const n of nodes) n.liveIn = new Set(n.use);
  let changed = true;
  while (changed) {
    changed = false;
    for (let k = rpo.length - 1; k >= 0; k--) {
      const n = nodes[rpo[k]];
      for (const s of n.succ) for (const v of nodes[s].liveIn) if (!n.def.has(v) && !n.liveIn.has(v)) { n.liveIn.add(v); changed = true; }
    }
  }
  const load = new Set(nodes[V].liveIn);
  const mayIn = new Map(), mustIn = new Map();
  for (const x of rpo) { mayIn.set(x, new Set()); mustIn.set(x, x === V ? new Set() : new Set(keys)); }
  const outOf = (S, x) => { const s = new Set(S.get(x)); for (const v of nodes[x].def) s.add(v); return s; };
  changed = true;
  while (changed) {
    changed = false;
    for (const x of rpo) {
      if (x === V) continue;
      const ps = P[x].filter(p => reach.has(p));
      const may = new Set(mayIn.get(x)); for (const p of ps) for (const v of outOf(mayIn, p)) may.add(v);
      let must = !ps.length ? new Set() : ps.map(p => outOf(mustIn, p)).reduce((a, s) => new Set([...a].filter(v => s.has(v))));
      if (may.size !== mayIn.get(x).size) { mayIn.set(x, may); changed = true; }
      if (must.size !== mustIn.get(x).size) { mustIn.set(x, must); changed = true; }
    }
  }
  const siteFlush = new Map();
  for (const x of rpo) {
    const n = nodes[x];
    if (n.kind !== 'b') continue;
    const may = new Set(mayIn.get(x)), must = new Set(mustIn.get(x));
    for (const u of n.ops) {
      if (leaves(u)) {
        const fsx = [...may].sort();
        siteFlush.set(u.pc, fsx);
        for (const v of fsx) if (!must.has(v)) load.add(v);
      }
      for (const v of vrefsF(u).w) { may.add(v); must.add(v); }
    }
  }
  // ---- code
  const I = n => `(i32.const ${n | 0})`;
  const ln = v => isReg(v) ? '$r' + ((v - L.regBase) >> 2) : '$t' + ((v - L.temps) >> 2);
  const RD = v => local(v) ? `(local.get ${ln(v)})` : isConst(v) ? I(dv.getInt32(v, true)) : `(i32.load ${I(v)})`;
  const WR = (v, e) => local(v) ? `(local.set ${ln(v)} ${e})` : `(i32.store ${I(v)} ${e})`;
  const FS = (g, e) => LV >= 3 ? `(local.set $f_${g} ${e})` : `(i32.store ${I(MB + FOFF[g])} ${e})`;
  const FR = g => LV >= 3 ? `(local.get $f_${g})` : `(i32.load ${I(MB + FOFF[g])})`;
  const MBR = o => `(i32.load ${I(MB + o)})`;
  const MBW = (o, e) => `(i32.store ${I(MB + o)} ${e})`;
  const bump = (o, bit) => `${MBW(o, `(i32.add ${MBR(o)} (i32.const 1))`)} ${MBW(20, `(i32.or ${MBR(20)} (i32.const ${bit}))`)}`;
  const groups = new Map();
  const site = (pc, how, pre) => {
    const fsx = siteFlush.get(pc) || [];
    const key = fsx.join(',');
    if (!groups.has(key)) groups.set(key, groups.size);
    return `${pre ? pre + ' ' : ''}(local.set $rpc ${I(pc)}) (local.set $how (i32.const ${how})) (br $F${groups.get(key)})`;
  };
  const histAt = (r, op) => I(L.hist + 4 * (256 * r + (op & 255)));
  const deopt = (pc, r = 0, op = 0) => site(pc, 3, L.hist ? `(i32.store ${histAt(r, op)} (i32.add (i32.load ${histAt(r, op)}) (i32.const 1)))` : undefined);
  const exitTo = (pc, pre) => site(pc, 0, pre);
  const win = (w, k) => `(i32.load offset=${4 * k} ${I(w)})`;
  const stats = { native: 0, deopt: 0, dops: {} };
  let out = null;
  const emit = s => out.push(s);
  const memop = (u, ga, size, body) => {
    const w = u.args[u.d.kinds.indexOf('w')];
    const chk = size === 1
      ? `(i32.ge_u (i32.sub (local.get $ga) ${win(w, 0)}) ${win(w, 1)})`
      : `(i32.gt_u (i32.sub (local.get $ga) ${win(w, 0)}) (i32.sub ${win(w, 1)} ${I(size)}))`;
    emit(`(local.set $ga ${ga})`);
    emit(`(if ${chk} (then ${deopt(u.pc, 1, u.op)}))`);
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
  const charge = `(local.set $budget (i32.sub (local.get $budget) (i32.const 1)))`;
  const rec5 = (op, a, b, res, ss) => `${FS('flag_op', op)} ${FS('flag_a', a)} ${FS('flag_b', b)} ${FS('flag_res', res)} ${FS('flag_sign_shift', ss)}`;
  const cfExpr = () => `(if (result i32) (i32.eq ${FR('flag_op')} (i32.const 1)) (then (i32.lt_u ${FR('flag_res')} ${FR('flag_a')}))` +
    ` (else (if (result i32) (i32.eq ${FR('flag_op')} (i32.const 2)) (then (i32.lt_u ${FR('flag_a')} ${FR('flag_b')}))` +
    ` (else (if (result i32) (i32.lt_u (i32.sub ${FR('flag_op')} (i32.const 4)) (i32.const 2)) (then ${FR('saved_cf')})` +
    ` (else (if (result i32) (i32.lt_u (i32.sub ${FR('flag_op')} (i32.const 6)) (i32.const 2)) (then ${FR('flag_b')})` +
    ` (else (if (result i32) (i32.eq ${FR('flag_op')} (i32.const 8)) (then ${FR('flag_a')})` +
    ` (else (if (result i32) (i32.eq ${FR('flag_op')} (i32.const 9)) (then (i32.and ${FR('flag_a')} (i32.const 1))) (else (i32.const 0)))))))))))))`;
  // $eval_cc (03-registers.wat) of the flag record, for one condition code
  const ss = v => `(i32.and (i32.shr_u ${FR(v)} ${FR('flag_sign_shift')}) (i32.const 1))`;
  const opIs = (...ks) => ks.map(k => `(i32.eq ${FR('flag_op')} (i32.const ${k}))`).reduce((a, c) => `(i32.or ${a} ${c})`);
  const zfE = () => `(i32.eqz ${FR('flag_res')})`;
  const sfE = () => `(if (result i32) ${opIs(9)} (then (i32.and (i32.shr_u ${FR('flag_a')} (i32.const 3)) (i32.const 1))) (else ${ss('flag_res')}))`;
  const ofE = () => `(if (result i32) ${opIs(6, 8, 9)} (then ${FR('flag_b')})` +
    ` (else (if (result i32) ${opIs(1, 4)} (then (i32.and (i32.eq ${ss('flag_a')} ${ss('flag_b')}) (i32.ne ${ss('flag_a')} ${ss('flag_res')})))` +
    ` (else (if (result i32) ${opIs(2, 5)} (then (i32.and (i32.ne ${ss('flag_a')} ${ss('flag_b')}) (i32.eq ${ss('flag_b')} ${ss('flag_res')}))) (else (i32.const 0)))))))`;
  const pfE = () => `(if (result i32) ${opIs(9)} (then (i32.and (i32.shr_u ${FR('flag_a')} (i32.const 1)) (i32.const 1)))` +
    ` (else (i32.eqz (i32.and (i32.popcnt (i32.and ${FR('flag_res')} (i32.const 255))) (i32.const 1)))))`;
  const ccExpr = cc => {
    const n = e => `(i32.eqz ${e})`;
    switch (cc) {
      case 0: return ofE(); case 1: return n(ofE()); case 2: return cfExpr(); case 3: return n(cfExpr());
      case 4: return zfE(); case 5: return n(zfE());
      case 6: return `(i32.or ${cfExpr()} ${zfE()})`; case 7: return `(i32.and ${n(cfExpr())} ${n(zfE())})`;
      case 8: return sfE(); case 9: return n(sfE()); case 10: return pfE(); case 11: return n(pfE());
      case 12: return `(i32.ne ${sfE()} ${ofE()})`; case 13: return `(i32.eq ${sfE()} ${ofE()})`;
      case 14: return `(i32.or ${zfE()} (i32.ne ${sfE()} ${ofE()}))`;
      case 15: return `(i32.and ${n(zfE())} (i32.eq ${sfE()} ${ofE()}))`;
    }
    throw new Error('bad cc ' + cc);
  };
  // go(x, y): Ramsey's doBranch
  let go;
  function op(b, u) {
    const o = u.op, to = t => go(b.i, blockOf.get(t));
    if (!tr(u)) { stats.deopt++; stats.dops[OPS[u.op] ? OPS[u.op].name : u.op] = (stats.dops[OPS[u.op] ? OPS[u.op].name : u.op] || 0) + 1; emit(deopt(u.pc, 0, u.op)); return; }
    stats.native++;
    if (L.hist) emit(`(i64.store ${I(L.hist + 5120)} (i64.add (i64.load ${I(L.hist + 5120)}) (i64.const 1)))`);
    if (bin[o]) return emit(WR(u.args[0], `(${bin[o]} ${A(u, 1)} ${A(u, 2)})`));
    if (bini[o]) return emit(WR(u.args[0], `(${bini[o]} ${A(u, 1)} ${IM(u, 2)})`));
    if (brc[o]) { emit(charge); return emit(`(if (${brc[o]} ${A(u, 0)} ${A(u, 1)}) (then ${to(u.args[2])}))`); }
    if (ldk[o]) return memop(u, `(i32.add ${A(u, 1)} ${IM(u, 2)})`, ldk[o][1], a => WR(u.args[0], `(${ldk[o][0]} ${a})`));
    if (ldx[o]) return memop(u, `(i32.add (i32.add ${A(u, 1)} (i32.shl ${A(u, 2)} ${IM(u, 3)})) ${IM(u, 4)})`, ldx[o][1], a => WR(u.args[0], `(${ldx[o][0]} ${a})`));
    if (stk[o]) return memop(u, `(i32.add ${A(u, 1)} ${IM(u, 2)})`, stk[o][1], a => `(${stk[o][0]} ${a} ${A(u, 0)})`);
    if (stx[o]) return memop(u, `(i32.add (i32.add ${A(u, 1)} (i32.shl ${A(u, 2)} ${IM(u, 3)})) ${IM(u, 4)})`, stx[o][1], a => `(${stx[o][0]} ${a} ${A(u, 0)})`);
    switch (o) {
      case 0: return emit(exitTo(u.pc, `${MBW(12, IM(u, 0))} ${MBW(8, I(0))} ${MBW(16, I(0))}`));
      case 1: return emit(WR(u.args[0], IM(u, 1)));
      case 2: return emit(WR(u.args[0], A(u, 1)));
      case 15: return memop(u, `(i32.add (i32.add ${A(u, 1)} ${A(u, 2)}) ${IM(u, 3)})`, 1, a => WR(u.args[0], `(i32.load8_u ${a})`));
      case 16: return memop(u, `(i32.add (i32.add ${A(u, 1)} (i32.shl ${A(u, 2)} (i32.const 1))) ${IM(u, 3)})`, 2, a => WR(u.args[0], `(i32.load16_u ${a})`));
      case 20: return emit(WR(u.args[0], `(i32.or (i32.and ${A(u, 1)} (i32.const 0xFFFFFF00)) (i32.and ${A(u, 2)} (i32.const 0xFF)))`));
      case 21: emit(charge); return emit(`(if ${A(u, 0)} (then ${to(u.args[1])}))`);
      case 22: emit(charge); return emit(`(if (i32.eqz ${A(u, 0)}) (then ${to(u.args[1])}))`);
      case 25: emit(charge); return emit(to(u.args[0]));
      case 27: emit(`(local.set $budget (i32.sub (local.get $budget) ${IM(u, 0)}))`); return emit(`(if (i32.le_s (local.get $budget) (i32.const 0)) (then ${to(u.args[1])}))`);
      case 28: return emit(rec5(IM(u, 0), A(u, 1), A(u, 2), A(u, 3), IM(u, 4)));
      case 32: return emit(WR(u.args[0], `(i32.add (i32.add ${A(u, 1)} (i32.shl ${A(u, 2)} ${IM(u, 3)})) ${IM(u, 4)})`));
      case 47: return emit(WR(u.args[0], `(i32.extend8_s ${A(u, 1)})`));
      case 48: return emit(WR(u.args[0], `(i32.extend16_s ${A(u, 1)})`));
      case 49: return emit(WR(u.args[0], `(i32.or (i32.and ${A(u, 1)} (i32.const 0xFFFF0000)) (i32.and ${A(u, 2)} (i32.const 0xFFFF)))`));
      case 50: return emit(WR(u.args[0], `(i32.or (i32.and ${A(u, 1)} (i32.const 0xFFFF00FF)) (i32.shl (i32.and ${A(u, 2)} (i32.const 0xFF)) (i32.const 8)))`));
      case 55: return emit(WR(u.args[0], cfExpr()));
      // 57 BCC cc t: what $uop_run does with it (a counted service, a charge, $eval_cc), with no budget check
      case 57: emit(charge); emit(bump(44, 1)); return emit(`(if ${ccExpr(u.args[0])} (then ${to(u.args[1])}))`);
      case 56: return emit(`(local.set $v ${A(u, 5)}) ${rec5(IM(u, 0), A(u, 1), A(u, 2), A(u, 3), IM(u, 4))} ${FS('saved_cf', '(local.get $v)')}`);
      case 58: return emit(`(if (i32.le_s (local.get $budget) (i32.const 0)) (then ${to(u.args[0])}))`);
      case 59: return emit(`(local.set $v (i32.mul ${A(u, 1)} ${A(u, 2)})) ${WR(u.args[0], `(i64.ne (i64.mul (i64.extend_i32_s ${A(u, 1)}) (i64.extend_i32_s ${A(u, 2)})) (i64.extend_i32_s (local.get $v)))`)}`);
      case 60: return emit(WR(u.args[0], `(i32.and (i32.shr_u ${A(u, 1)} (i32.const 8)) (i32.const 0xFF))`));
      case 62: return emit(to(u.args[0]));
      case 63: return emit(exitTo(u.pc, `${MBW(12, IM(u, 0))} ${MBW(8, I(0))} ${MBW(16, I(1))} (local.set $budget (i32.const 0))`));
      case 64: return emit(`(if ${A(u, 0)} (then ${to(u.args[1])}))`);
      case 65: return emit(FS('flag_sign_shift', IM(u, 0)));
      case 68: return emit(`(local.set $x (i64.extend_i32_u ${A(u, 2)})) (local.set $y (i64.extend_i32_u ${A(u, 3)}))` +
        (u.args[4] ? `(local.set $x (i64.extend_i32_s (i32.wrap_i64 (local.get $x)))) (local.set $y (i64.extend_i32_s (i32.wrap_i64 (local.get $y))))` : '') +
        `(local.set $q (i64.mul (local.get $x) (local.get $y))) ${WR(u.args[0], '(i32.wrap_i64 (local.get $q))')} ${WR(u.args[1], '(i32.wrap_i64 (i64.shr_u (local.get $q) (i64.const 32)))')}`);
      case 69: return emit(`(local.set $v ${A(u, 1)}) ${FS('flag_op', '(i32.const 6)')} ${FS('flag_b', `(i32.ne ${A(u, 2)} ${u.args[0] ? '(i32.shr_s (local.get $v) (i32.const 31))' : '(i32.const 0)'})`)} ${FS('flag_res', '(local.get $v)')}`);
      case 70: {
        const s = u.args[5];
        emit(`(local.set $x (i64.or (i64.extend_i32_u ${A(u, 2)}) (i64.shl (i64.extend_i32_u ${A(u, 3)}) (i64.const 32))))`);
        emit(`(local.set $v ${A(u, 4)})`);
        emit(`(block $dk (block $de (br_if $de (i32.eqz (local.get $v)))`);
        if (s) emit(`(local.set $y (i64.extend_i32_s (local.get $v))) (br_if $de (i32.and (i32.eq (local.get $v) (i32.const -1)) (i64.eq (local.get $x) (i64.const 0x8000000000000000)))) (local.set $q (i64.div_s (local.get $x) (local.get $y))) (br_if $de (i64.gt_u (i64.add (local.get $q) (i64.const 0x80000000)) (i64.const 0xFFFFFFFF))) (local.set $y (i64.rem_s (local.get $x) (local.get $y)))`);
        else emit(`(local.set $y (i64.extend_i32_u (local.get $v))) (br_if $de (i64.ge_u (i64.shr_u (local.get $x) (i64.const 32)) (local.get $y))) (local.set $q (i64.div_u (local.get $x) (local.get $y))) (local.set $y (i64.rem_u (local.get $x) (local.get $y)))`);
        emit(`${WR(u.args[0], '(i32.wrap_i64 (local.get $q))')} ${WR(u.args[1], '(i32.wrap_i64 (local.get $y))')} (br $dk))`);
        emit(`${bump(36, 1)} ${to(u.args[6])})`);
        return;
      }
      case 71: return emit(`(if (i32.ne ${A(u, 0)} ${IM(u, 1)}) (then ${deopt(u.pc, 2, u.op)})) ${bump(u.args[2] ? 28 : 24, 1)}`);
      case 78: return emit(`(local.set $v (select (i32.const -4) (i32.const 4) ${MBR(72)})) ${WR(u.args[0], `(i32.add ${A(u, 0)} (local.get $v))`)} ${WR(u.args[1], `(i32.add ${A(u, 1)} (local.get $v))`)}`);
      case 79: case 80: case 87:
        return emit(`(if (i32.eqz ${MBR(80)}) (then ${deopt(u.pc, 3, u.op)})) ${bump(32, 1)}`);
      case 81: {
        const n = u.args[1];
        const ts = []; for (let k = 0; k < n; k++) ts.push(dv.getUint32(u.pc + 16 + 8 * k + 4, true));
        const id = `${b.i}_${u.pc - code}`;
        let s = `(block $jd${id} ${ts.map((_, k) => `(block $j${id}_${n - 1 - k}`).join(' ')} (br_table ${ts.map((_, k) => `$j${id}_${k}`).join(' ')} $jd${id} ${A(u, 0)})`;
        ts.forEach(t => { s += `) ${to(t)}`; });
        s += `) ${to(u.args[2])}`;
        return emit(s);
      }
      case 84: return emit(`${MBW(40, IM(u, 0))} ${MBW(20, `(i32.or ${MBR(20)} (i32.const 2))`)}`);
      case 112: {
        emit(`(local.set $v ${A(u, 0)})`);
        emit(`(if (i32.or (i32.eqz (local.get $v)) ${MBR(76)}) (then ${to(u.args[2])}))`);
        emit(`(if ${MBR(84)} (then ${deopt(u.pc, 4, u.op)}))`);
        emit(WR(ESP, `(i32.add ${RD(ESP)} ${I(4 + u.args[1])})`));
        return emit(to(u.args[3]));
      }
      case 113: return emit(exitTo(u.pc, `${MBW(12, A(u, 0))} (if (i32.gt_s (local.get $budget) (i32.const 0)) (then ${MBW(8, I(3))} ${MBW(16, I(0))} ${charge}) (else ${MBW(8, I(0))} ${MBW(16, I(1))} (local.set $budget (i32.const 0))))`));
      case 115: return emit(`(local.set $v ${A(u, 1)}) ${WR(u.args[0], '(i32.or (i32.and (i32.rotl (local.get $v) (i32.const 8)) (i32.const 0x00FF00FF)) (i32.and (i32.rotr (local.get $v) (i32.const 8)) (i32.const 0xFF00FF00)))')}`);
      case 117: { // PUSH32 s esp - - - w x
        const s = u.args[0], esp = u.args[1];
        return memop(u, `(i32.sub ${RD(esp)} (i32.const 4))`, 4, a => `(i32.store ${a} ${RD(s)}) ${WR(esp, '(local.get $ga)')}`);
      }
      case 118: { // POP32 d esp - - - w x
        const d = u.args[0], esp = u.args[1];
        return memop(u, RD(esp), 4, a => `(local.set $v (i32.load ${a})) ${WR(esp, '(i32.add (local.get $ga) (i32.const 4))')} ${WR(d, '(local.get $v)')}`);
      }
      case 144: return emit(`(local.set $v ${A(u, 0)}) (local.set $v2 ${A(u, 1)}) ${rec5('(i32.const 2)', '(local.get $v)', '(local.get $v2)', `(i32.and (i32.sub (local.get $v) (local.get $v2)) ${IM(u, 3)})`, IM(u, 2))}`);
      case 145: return emit(`(local.set $v ${A(u, 0)}) (local.set $v2 ${A(u, 1)}) ${rec5('(i32.const 1)', `(i32.and (i32.sub (local.get $v) (local.get $v2)) ${IM(u, 3)})`, '(local.get $v2)', '(local.get $v)', IM(u, 2))}`);
      case 146: return emit(rec5('(i32.const 3)', '(i32.const 0)', '(i32.const 0)', `(i32.and ${A(u, 0)} ${A(u, 1)})`, IM(u, 2)));
    }
    throw new Error('untranslated op ' + o);
  }
  const codeOf = x => {
    const n = nodes[x];
    const save = out; out = [];
    if (n.kind === 'b') {
      if (entryIdx.has(x)) emit('(local.set $lbl (i32.const 0))');
      for (const u of n.ops) op(n, u);
      if (fallsThrough(n)) emit(go(x, n.i + 1));
    } else {
      for (const [vs, t] of n.cases) emit(`(if ${vs.map(v => `(i32.eq (local.get $lbl) ${I(v)})`).reduce((a, c) => `(i32.or ${a} ${c})`)} (then ${go(x, t)}))`);
      emit(go(x, n.kind === 'V' ? 0 : n.header));
    }
    const s = out.join(' ');
    out = save;
    return s;
  };
  const doTree = x => {
    const ys = (domKids.get(x) || []).filter(isMerge).sort((a, b) => reach.get(b) - reach.get(a));
    const within = k => k === ys.length ? codeOf(x) : `(block $B${ys[k]} ${within(k + 1)}) ${doTree(ys[k])}`;
    const inner = within(0);
    return loopHdr.has(x) ? `(loop $P${x} ${inner})` : inner;
  };
  go = (x, y0) => {
    const y = target(x, y0);
    if (!nodes[x].succ.includes(y)) throw new Error(`edge ${x}->${y} is not in the graph`);
    if (isBack(x, y)) return `(br $P${y})`;
    if (isMerge(y)) return `(br $B${y})`;
    return doTree(y);
  };
  const lblInit = sec.length ? `(local.set $lbl ${sec.map(e => [blocks[e].pc, entryIdx.get(e)]).reduceRight((acc, [pc, v]) => `(select ${I(v)} ${acc} (i32.eq (local.get $pc) ${I(pc)}))`, I(0))})` : '';
  const bodyS = doTree(V);
  // ---- assemble
  const flushStmt = v => typeof v === 'string' ? `(i32.store ${I(MB + FOFF[v.slice(2)])} (local.get $${v}))` : `(i32.store ${I(v)} (local.get ${ln(v)}))`;
  const groupList = [...groups.keys()];
  const fl = LV >= 3 ? FLAGG.filter(g => keys.has('f_' + g) || load.has('f_' + g)) : [];
  const locals = [['$lbl', 'i32'], ['$rpc', 'i32'], ['$how', 'i32'], ['$ga', 'i32'], ['$v', 'i32'], ['$v2', 'i32'],
    ...[...allLocals].filter(local).sort((a, b) => a - b).map(v => [ln(v), 'i32']), ...fl.map(g => ['$f_' + g, 'i32']),
    ['$x', 'i64'], ['$y', 'i64'], ['$q', 'i64']];
  const init = [
    ...[...load].filter(v => typeof v === 'number' && local(v)).sort((a, b) => a - b).map(v => `(local.set ${ln(v)} (i32.load ${I(v)}))`),
    ...[...load].filter(v => typeof v === 'string').sort().map(v => `(local.set $${v} (i32.load ${I(MB + FOFF[v.slice(2)])}))`)].join(' ');
  let body = `${init} ${lblInit} (block $tail ${groupList.map((_, k) => `(block $F${groupList.length - 1 - k}`).join(' ')} ${bodyS} (unreachable))`;
  groupList.forEach(g => { body += ` ${(g ? g.split(',').map(x => (/^f_/.test(x) ? x : +x)) : []).map(flushStmt).join(' ')} (br $tail))`; });
  body += ` ${MBW(0, '(local.get $how)')} ${MBW(4, '(local.get $budget)')} (local.get $rpc)`;
  let bytes;
  try { bytes = encodeModule({ locals, body, memMax: L.memMax }); } catch (e) { e.wat = body; throw e; }
  return {
    bytes, entries: [code, ...sec.map(e => blocks[e].pc)], stats, nblocks: nb, nloops: loopHdr.size, ndisp: disp.size,
    nlocals: locals.length, nload: load.size, ngroups: groupList.length, uops: uops.length, wat: L.keepWat ? body : undefined,
  };
}

module.exports = { translate, TRANSLATED };
