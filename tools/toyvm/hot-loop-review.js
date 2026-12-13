'use strict';

// Hot-loop review of a DOS game, instruction by instruction, with the guard
// success rate of every speculation a more aggressive region JIT would make.
//
//   node tools/toyvm/dos-app-run.js --app=dos_doom --guest-seconds=17 --input=... \
//     --hook=tools/toyvm/hot-loop-review.js --review-from=12 --review-to=16 \
//     [--review-every=0.1] [--review-burst=20000] [--review-top=10] \
//     [--review-out=DIR] --json=OUT.json
//
// How: inside [from, to) guest seconds, every `every` guest seconds the run is
// single-stepped for `burst` instructions (CodeCache.stepOne, edge lookups
// off, the same one-instruction blocks the trap flag uses), and before each
// instruction the host reads cs:eip, the eight registers, the six segment
// bases and the bytes of every memory operand the instruction is about to
// touch. Between bursts the game runs at full speed. Stepping hands back after
// every instruction, so interrupts land on finer boundaries than in a normal
// run: the guest takes a slightly different path, which is fine for a census
// and is why this is never a timing run. Paged code (Quake, Jazz in play) is
// not stepped: step() never asks the cache for an entry there.
//
// A LOOP is the target of a direct backward branch (jcc/jmp/loop, under 8 KB
// back). An ITERATION is the stretch between two visits of its head (capped at
// 20,000 instructions; longer stretches and burst edges are dropped), and
// every iteration stat counts what a region spanning the iteration would see,
// callees and inner loops included. SELF share charges each executed
// instruction to the innermost loop whose static range [head, last back-edge
// source] contains it: the ranking a profiler gives, by instructions (guest
// work, i.e. L1 dispatches), not host time.
//
// Guards, each per iteration (or per execution of a site):
//   sp       SP at the next head visit equals SP at this one (SP delta 0)
//   seg      all six segment bases unchanged since the last visit
//   code     the loop's code bytes unchanged since the last visit
//   smc      no store into the loop's own code range during the iteration
//   page     no store into a 4 KB page holding the loop's code
//   irq      no hardware interrupt delivered inside the iteration
//   alias    no non-stack-form access (not [SP/BP+k], push/pop/call/ret)
//            touched a dword a stack-form access touched in the iteration
//   ret      a RET went to the fall-through of the CALL that pushed it
//   ind      an indirect jump/call/ret site went to its commonest target
//   ldaddr   a load site read the same address as at its last execution
//   ldval    ...and the same value (a hoistable invariant load)
//   stride   a memory site's address moved by the same delta as last time

const path = require('path');
const fs = require('fs');
const isa = require('./isa');
const H = require('./uop-harness');
const { decodeInsn } = require('./uop-x86');
const { STUB_SEG } = require('./dos');

const PREFIX = new Set([0x26, 0x2E, 0x36, 0x3E, 0x64, 0x65, 0x66, 0x67, 0xF0, 0xF2, 0xF3]);
const REGN = ['eax', 'ecx', 'edx', 'ebx', 'esp', 'ebp', 'esi', 'edi'];
const MAX_ITER = 20000;

// Control and flag class from the raw bytes; uop-x86 answers operands only for
// its subset, and the census has to see every instruction.
function classify(rd, lin, mask) {
  let n = 0, b = rd(lin), op0 = -1;
  while (PREFIX.has(b) && n < 8) { n++; b = rd((lin + n) & mask); }
  const op = b, m = rd((lin + n + 1) & mask), reg = (m >> 3) & 7;
  const c = { ctl: null, fw: false, fr: false, fpu: false, str: false };
  if (op === 0xE8) c.ctl = 'call';
  else if (op === 0x9A) c.ctl = 'callf';
  else if (op === 0xC3 || op === 0xC2) c.ctl = 'ret';
  else if (op === 0xCB || op === 0xCA) c.ctl = 'retf';
  else if (op === 0xCF) c.ctl = 'iret';
  else if (op === 0xCD || op === 0xCC || op === 0xCE) c.ctl = 'int';
  else if (op === 0xE9 || op === 0xEB) c.ctl = 'jmp';
  else if (op === 0xEA) c.ctl = 'jmpf';
  else if (op >= 0x70 && op <= 0x7F) { c.ctl = 'jcc'; c.fr = true; }
  else if (op >= 0xE0 && op <= 0xE3) { c.ctl = 'loop'; c.fr = op === 0xE0 || op === 0xE1; }
  else if (op === 0xFF && (reg === 2 || reg === 3 || reg === 4 || reg === 5)) c.ctl = ['icall', 'icallf', 'ijmp', 'ijmpf'][reg - 2];
  else if (op === 0x0F) {
    op0 = m;
    if (m >= 0x80 && m <= 0x8F) { c.ctl = 'jcc'; c.fr = true; }
    else if (m >= 0x90 && m <= 0x9F) c.fr = true;                 // setcc
    else if (m >= 0x40 && m <= 0x4F) c.fr = true;                 // cmovcc
    else if ([0xA3, 0xAB, 0xB3, 0xBB, 0xBA, 0xBC, 0xBD, 0xAF, 0xA4, 0xA5, 0xAC, 0xAD].includes(m)) c.fw = true;
  }
  else if (op < 0x40 && (op & 7) < 6) { c.fw = true; c.fr = (op >> 3) === 2 || (op >> 3) === 3; }
  else if (op >= 0x40 && op <= 0x4F) c.fw = true;
  else if (op >= 0x80 && op <= 0x85) { c.fw = true; c.fr = op <= 0x83 && (reg === 2 || reg === 3); }
  else if (op === 0xA8 || op === 0xA9 || op === 0x69 || op === 0x6B) c.fw = true;
  else if ((op >= 0xC0 && op <= 0xC1) || (op >= 0xD0 && op <= 0xD3)) { c.fw = true; c.fr = reg === 2 || reg === 3; }
  else if ((op === 0xF6 || op === 0xF7) && reg !== 2) c.fw = true;   // test/neg/mul/imul/div (not: no flags)
  else if (op === 0xFE || (op === 0xFF && reg < 2)) c.fw = true;
  else if (op === 0x9C || op === 0x9F) c.fr = true;                   // pushf, lahf
  else if (op === 0x9D || op === 0x9E) c.fw = true;                   // popf, sahf
  else if (op >= 0xF5 && op <= 0xFD && op !== 0xF6 && op !== 0xF7) c.fw = true; // cmc clc stc cli sti cld std
  else if (op === 0xA6 || op === 0xA7 || op === 0xAE || op === 0xAF) { c.fw = true; c.str = true; }
  else if (op >= 0xA4 && op <= 0xAD) c.str = true;
  else if (op >= 0xD8 && op <= 0xDF) c.fpu = true;
  c.op = op; c.op2 = op0;
  return c;
}

// Memory operands of a decoded instruction: [operand, read, write].
function memOps(d) {
  const out = [];
  const m = (o) => o && o.t === 'm';
  switch (d.kind) {
    case 'mov': case 'movfromseg': case 'setcc':
      if (m(d.dst)) out.push([d.dst, false, true]);
      if (m(d.src)) out.push([d.src, true, false]);
      break;
    case 'alu': case 'test':
      if (m(d.dst)) out.push([d.dst, true, d.kind === 'alu' && d.alu !== 'cmp']);
      if (m(d.src)) out.push([d.src, true, false]);
      break;
    case 'shift': case 'incdec': case 'not': case 'neg': case 'xchg': case 'dshift':
      if (m(d.dst)) out.push([d.dst, true, true]);
      if (m(d.src)) out.push([d.src, true, d.kind === 'xchg']);
      break;
    case 'lea': break;
    case 'pop': if (m(d.dst)) out.push([d.dst, false, true]); break;
    case 'push': if (m(d.src)) out.push([d.src, true, false]); break;
    default:
      if (m(d.src)) out.push([d.src, true, false]);
      if (m(d.dst)) out.push([d.dst, true, true]);
  }
  return out;
}

// GPRs read and written (bit masks), implicit ones included where it matters.
function regUse(d) {
  let r = 0, w = 0;
  const rd = (o) => { if (!o) return; if (o.t === 'r') r |= 1 << (o.w === 8 ? o.r & 3 : o.r); else if (o.t === 'm') { if (o.base >= 0) r |= 1 << o.base; if (o.index >= 0) r |= 1 << o.index; } };
  const wr = (o) => { if (o && o.t === 'r') w |= 1 << (o.w === 8 ? o.r & 3 : o.r); };
  const partial = (o) => o && o.t === 'r' && o.w < 32;
  switch (d.kind) {
    case 'mov': case 'movzx': case 'movsx': case 'lea': case 'movfromseg': case 'setcc':
      rd(d.src); wr(d.dst); if (d.dst && d.dst.t === 'm') rd(d.dst); if (partial(d.dst)) rd(d.dst); break;
    case 'alu': rd(d.src); rd(d.dst); if (d.alu !== 'cmp') wr(d.dst); break;
    case 'test': rd(d.src); rd(d.dst); break;
    case 'push': rd(d.src); r |= 1 << 4; w |= 1 << 4; break;
    case 'pop': wr(d.dst); r |= 1 << 4; w |= 1 << 4; break;
    case 'pushseg': case 'popseg': r |= 1 << 4; w |= 1 << 4; break;
    case 'call': case 'ret': case 'callf': case 'retf': r |= 1 << 4; w |= 1 << 4; break;
    case 'leave': r |= (1 << 5); w |= (1 << 4) | (1 << 5); break;
    case 'mul1': case 'div1': rd(d.src); r |= 1; w |= 1 | 4; if (d.kind === 'div1') r |= 4; break;
    case 'cwd': r |= 1; w |= 4; break;
    case 'cbw': r |= 1; w |= 1; break;
    case 'loop': case 'jcxz': r |= 2; if (d.kind === 'loop') w |= 2; break;
    default: rd(d.src); rd(d.dst); if (d.kind !== 'jcc' && d.kind !== 'jmp' && d.kind !== 'out') wr(d.dst);
  }
  return [r, w];
}

class Iter {
  constructor(head, at) {
    this.head = head; this.n = 0; this.at = at;
    this.stackA = new Set(); this.otherA = new Set();
    this.liveIn = 0; this.wrote = 0;
    this.stackOps = 0; this.push = 0; this.pop = 0; this.call = 0; this.ret = 0; this.int = 0;
    this.fw = 0; this.fr = 0; this.dead = 0; this.loads = 0; this.stores = 0;
    this.smc = false; this.page = false; this.unsup = 0; this.fpu = 0; this.str = 0; this.ind = 0;
    this.segs = 0;
  }
}

function attach({ run, s, m, now, arg }) {
  const vm = run.vm;
  const from = Number(arg('review-from', 0)), to = Number(arg('review-to', 1e9));
  const every = Number(arg('review-every', 0.1)), burst = Number(arg('review-burst', 20000));
  const top = Number(arg('review-top', 10));
  const outDir = arg('review-out', null);
  const dv = new DataView(vm.mem.buffer);
  const mem = vm.mem;
  const RB = isa.REGFILE_BASE, SB = isa.REGFILE_SEGB;

  let nextBurst = from, left = 0, stepping = false;
  const saved = {};
  const execs = new Map();          // lin -> count
  const decoded = new Map();        // lin -> { bytes, d, c }
  const heads = new Map();          // headLin -> head record
  const sites = new Map();          // site key -> { addr, val, delta, n, sameA, sameV, stride, ... }
  const indSites = new Map();       // lin -> { kind, targets: Map }
  const open = new Map();           // headLin -> Iter
  const callStack = [];
  let prev = null;                  // the previous instruction record
  let pendingFlag = false;          // a flag write not yet read
  let stats = { insns: 0, bursts: 0, stub: 0, paged: 0, unsupported: new Map(), retMatch: 0, retAll: 0, irqGaps: 0 };
  const segb = new Uint32Array(6), regs = new Uint32Array(8);
  // --review-snap=KEY,KEY --review-snap-dir=DIR: the machine standing at each
  // named loop head (the first time a burst reaches it), as uop-harness.js
  // snapshot() takes it, for jit-lever-bench.js. Memory deflated.
  const snapWant = new Set(String(arg('review-snap', '')).split(',').filter(Boolean));
  const snapDir = arg('review-snap-dir', outDir);
  const snapsSaved = [];
  function saveSnap(k) {
    const zlib = require('zlib');
    const sn = H.snapshot(vm, { key: k });
    fs.mkdirSync(snapDir, { recursive: true });
    const file = path.join(snapDir, `${k.replace(/:/g, '_')}.snap.gz`);
    const head = Buffer.from(JSON.stringify({ key: k, regs: sn.regs, machine: sn.machine, env: sn.env, at: now(),
      cpu: run.cpu, repFast: run.repFast !== false }));
    const len = Buffer.alloc(4); len.writeUInt32LE(head.length);
    fs.writeFileSync(file, zlib.gzipSync(Buffer.concat([len, head, Buffer.from(sn.mem.buffer, sn.mem.byteOffset, sn.mem.length)]), { level: 1 }));
    snapsSaved.push(file);
  }

  const startBurst = () => {
    stepping = true; left = burst; stats.bursts++;
    saved.entryFor = s.cache.entryFor;
    saved.edge = s.edgeLookup;
    s.edgeLookup = false;
    s.cache.entryFor = function (cs, ip, codeBase, mask, d32, ip32) { return this.stepOne(cs, ip, codeBase, mask, d32, ip32); };
    s.hooks.beforeSlice = record;
    prev = null; open.clear(); callStack.length = 0; pendingFlag = false;
  };
  const endBurst = () => {
    stepping = false;
    delete s.cache.entryFor;          // back to the prototype method
    s.edgeLookup = saved.edge;
    s.hooks.beforeSlice = null;
    open.clear(); prev = null;
  };

  const decode = (lin, env, ip) => {
    const hit = decoded.get(lin);
    if (hit) {
      let same = true;
      for (let k = 0; k < hit.bytes.length; k++) if (mem[(lin + k) & env.mask] !== hit.bytes[k]) { same = false; break; }
      if (same) return hit;
    }
    const rd = (a) => mem[a];
    const d = decodeInsn(rd, env.codeBase, env.mask, ip, env.d32, env.ip32);
    const c = classify(rd, lin, env.mask);
    const len = Math.max(1, Math.min(15, d.len || 1));
    const bytes = new Uint8Array(len);
    for (let k = 0; k < len; k++) bytes[k] = mem[(lin + k) & env.mask];
    const ru = d.kind === 'unsupported' ? [0, 0] : regUse(d);
    const e = { bytes, d, c, len, mops: d.kind === 'unsupported' ? [] : memOps(d), rr: ru[0], rw: ru[1] };
    decoded.set(lin, e);
    return e;
  };

  const ea = (o, env) => {
    let a = o.disp | 0;
    if (o.base >= 0) a += o.a32 ? regs[o.base] : regs[o.base] & 0xFFFF;
    if (o.index >= 0) a += (o.a32 ? regs[o.index] : regs[o.index] & 0xFFFF) << o.scale;
    if (!o.a32) a &= 0xFFFF;
    return ((segb[o.seg] + a) & env.mask) >>> 0;
  };
  const readVal = (a, w, mask) => {
    let v = 0;
    for (let k = 0; k < w / 8; k++) v |= mem[(a + k) & mask] << (8 * k);
    return v >>> 0;
  };

  function headOf(lin) {
    let h = heads.get(lin);
    if (!h) {
      h = { lin, key: null, end: lin, visits: 0, iters: 0, insns: [], sp: [0, 0], seg: [0, 0], code: [0, 0],
        smc: [0, 0], page: [0, 0], irq: [0, 0], alias: [0, 0], liveIn: new Map(), wrote: new Map(),
        sum: { stackOps: 0, push: 0, pop: 0, call: 0, ret: 0, int: 0, fw: 0, fr: 0, dead: 0, loads: 0, stores: 0, unsup: 0, fpu: 0, str: 0, ind: 0 },
        segsUsed: 0, last: null, codeCopy: null, sites: new Set(), self: 0,
        entries: 0, eseg: [0, 0], ecode: [0, 0], lastEntry: null };
      heads.set(lin, h);
    }
    return h;
  }

  // An arrival at the head by its own back edge closes an ITERATION, and the
  // per-iteration guards are counted on those only. An arrival from anywhere
  // else is an ENTRY: the region would be entered afresh there, so only the
  // entry guards (segments, code bytes since the previous entry) apply.
  function closeIter(h, it, env, viaBack) {
    const snap = { sp: regs[4], seg: Array.from(segb), irqs: s.irqs };
    if (!viaBack) {
      h.entries++;
      const E = h.lastEntry;
      if (E) {
        h.eseg[0]++; if (snap.seg.every((v, i) => v === E.seg[i])) h.eseg[1]++;
        h.ecode[0]++;
        const len = Math.min(4096, h.end - h.lin + 16);
        let same = !!E.code && E.code.length === len;
        for (let k = 0; same && k < len; k++) if (mem[(h.lin + k) & env.mask] !== E.code[k]) same = false;
        if (same) h.ecode[1]++;
      }
      const len = Math.min(4096, h.end - h.lin + 16);
      const code = new Uint8Array(len);
      for (let k = 0; k < len; k++) code[k] = mem[(h.lin + k) & env.mask];
      h.lastEntry = { seg: snap.seg, code };
    }
    if (viaBack && h.last && it && it.n <= MAX_ITER) {
      h.iters++;
      h.insns.push(it.n);
      const L = h.last;
      h.sp[0]++; if (snap.sp === L.sp) h.sp[1]++;
      h.seg[0]++; if (snap.seg.every((v, i) => v === L.seg[i])) h.seg[1]++;
      h.irq[0]++; if (snap.irqs === L.irqs) h.irq[1]++;
      h.smc[0]++; if (!it.smc) h.smc[1]++;
      h.page[0]++; if (!it.page) h.page[1]++;
      h.alias[0]++;
      let alias = false;
      for (const a of it.otherA) if (it.stackA.has(a)) { alias = true; break; }
      if (!alias) h.alias[1]++;
      // code bytes of [head, end]
      const len = Math.min(4096, h.end - h.lin + 16);
      h.code[0]++;
      if (h.codeCopy && h.codeCopy.length === len) {
        let same = true;
        for (let k = 0; k < len; k++) if (mem[(h.lin + k) & env.mask] !== h.codeCopy[k]) { same = false; break; }
        if (same) h.code[1]++;
      } else h.code[1]++;
      for (let r = 0; r < 8; r++) {
        if (it.liveIn & (1 << r)) h.liveIn.set(r, (h.liveIn.get(r) || 0) + 1);
        if (it.wrote & (1 << r)) h.wrote.set(r, (h.wrote.get(r) || 0) + 1);
      }
      for (const k of Object.keys(h.sum)) h.sum[k] += it[k];
      h.segsUsed |= it.segs;
    }
    const len = Math.min(4096, h.end - h.lin + 16);
    h.codeCopy = new Uint8Array(len);
    for (let k = 0; k < len; k++) h.codeCopy[k] = mem[(h.lin + k) & env.mask];
    h.last = snap;
  }

  function record() {
    if (!stepping) return;
    if (vm.exports.get_cr0() < 0) { stats.paged++; return; }
    const cs = vm.get('cs');
    if (cs === STUB_SEG) { stats.stub++; for (const it of open.values()) it.int++; return; }
    const env = H.envOf(vm);
    const ip = vm.raw('gip') >>> 0;
    const lin = ((env.codeBase + ip) & env.mask) >>> 0;
    for (let r = 0; r < 8; r++) regs[r] = dv.getUint32(RB + 4 * r, true);
    for (let k = 0; k < 6; k++) segb[k] = dv.getUint32(SB + 4 * k, true);
    stats.insns++;
    execs.set(lin, (execs.get(lin) || 0) + 1);
    const irqs = s.irqs;

    // The previous instruction's transfer, now that its target is known.
    if (prev && prev.irqs === irqs) {
      const c = prev.e.c;
      if (c.ctl === 'jcc' || c.ctl === 'jmp' || c.ctl === 'loop') {
        if (lin < prev.lin && prev.lin - lin < 8192 && lin !== ((prev.lin + prev.e.len) >>> 0)) {
          const h = headOf(lin);
          if (h.end < prev.lin) h.end = prev.lin;
          if (!h.key) h.key = `${env.cs.toString(16)}:${ip.toString(16)}${env.d32 ? 'd' : ''}`;
        }
      }
      if (c.ctl === 'ret' || c.ctl === 'icall' || c.ctl === 'ijmp' || c.ctl === 'retf' || c.ctl === 'icallf' || c.ctl === 'ijmpf') {
        let st = indSites.get(prev.lin);
        if (!st) { st = { kind: c.ctl, key: prev.key, targets: new Map(), n: 0, samePrev: 0, last: -1 }; indSites.set(prev.lin, st); }
        st.n++; st.targets.set(lin, (st.targets.get(lin) || 0) + 1);
        if (st.last === lin) st.samePrev++;
        st.last = lin;
        if (c.ctl === 'ret') {
          stats.retAll++;
          const want = callStack.pop();
          if (want === lin) stats.retMatch++;
        }
      }
    } else if (prev) stats.irqGaps++;

    // Head visit: close the open iteration, open the next.
    const h = heads.get(lin);
    if (h && snapWant.size) {
      const k = `${env.cs.toString(16)}:${ip.toString(16)}${env.d32 ? 'd' : ''}`;
      if (snapWant.has(k)) { snapWant.delete(k); saveSnap(k); }
    }
    if (h) {
      h.visits++;
      const pc = prev && prev.irqs === irqs ? prev.e.c.ctl : null;
      const viaBack = !!prev && (pc === 'jcc' || pc === 'jmp' || pc === 'loop') && prev.lin >= h.lin && prev.lin <= h.end
        && lin !== ((prev.lin + prev.e.len) >>> 0);
      closeIter(h, open.get(lin), env, viaBack);
      open.set(lin, new Iter(h, stats.insns));
    }
    for (const [hl, it] of open) if (stats.insns - it.at > MAX_ITER) { open.delete(hl); heads.get(hl).last = null; }

    const e = decode(lin, env, ip);
    const c = e.c, d = e.d;
    if (d.kind === 'unsupported') {
      const why = c.fpu ? 'fpu' : c.str ? 'string' : d.why;
      stats.unsupported.set(why, (stats.unsupported.get(why) || 0) + 1);
    }
    // Flags: a write still unread when the next write comes is dead.
    let dead = 0;
    if (c.fr) pendingFlag = false;
    if (c.fw) { if (pendingFlag) dead = 1; pendingFlag = true; }

    // Memory accesses with their linear addresses.
    const accs = [];
    let segs = 0;
    for (const [o, r, w] of e.mops) {
      const a = ea(o, env);
      const stackForm = o.base === 4 || o.base === 5 || (!o.a32 && o.base === 5);
      accs.push([a, o.w, r, w, stackForm]);
      segs |= 1 << o.seg;
      const sk = `${lin}:${accs.length}`;
      let st = sites.get(sk);
      if (!st) { st = { lin, key: `${env.cs.toString(16)}:${ip.toString(16)}`, r, n: 0, sameA: 0, sameV: 0, stride: 0, addr: -1, val: -1, delta: null }; sites.set(sk, st); }
      const val = r ? readVal(a, o.w, env.mask) : 0;
      st.n++;
      if (a === st.addr) { st.sameA++; if (r && val === st.val) st.sameV++; }
      const delta = st.addr < 0 ? null : (a - st.addr) | 0;
      if (delta !== null && st.delta !== null && delta === st.delta) st.stride++;
      st.delta = delta; st.addr = a; st.val = val;
      for (const it of open.values()) it.head.sites.add(sk);
    }
    // Implicit stack traffic.
    const sp = d.asize === 32 || env.d32 ? regs[4] : regs[4] & 0xFFFF;
    const ssb = segb[2];
    const opw = d.opsize || (env.d32 ? 32 : 16);
    const stk = (off, w, r, wr) => accs.push([((ssb + ((env.d32 ? sp + off : (sp + off) & 0xFFFF))) & env.mask) >>> 0, w, r, wr, true]);
    let push = 0, pop = 0;
    if (d.kind === 'push' || d.kind === 'pushseg' || c.ctl === 'call' || c.ctl === 'icall') { stk(-opw / 8, opw, false, true); push = 1; }
    else if (d.kind === 'pop' || d.kind === 'popseg' || c.ctl === 'ret') { stk(0, opw, true, false); pop = 1; }
    if (c.ctl === 'call' || c.ctl === 'icall') callStack.push((lin + e.len) >>> 0);
    if (callStack.length > 256) callStack.shift();

    // Charge the open iterations.
    for (const it of open.values()) {
      it.n++;
      if (d.kind === 'unsupported') { it.unsup++; if (c.fpu) it.fpu++; if (c.str) it.str++; }
      it.liveIn |= e.rr & ~it.wrote;
      it.wrote |= e.rw;
      it.fw += c.fw ? 1 : 0; it.fr += c.fr ? 1 : 0; it.dead += dead;
      it.push += push; it.pop += pop;
      if (c.ctl === 'call' || c.ctl === 'icall' || c.ctl === 'callf' || c.ctl === 'icallf') it.call++;
      if (c.ctl === 'ret' || c.ctl === 'retf') it.ret++;
      if (c.ctl === 'int') it.int++;
      if (c.ctl === 'icall' || c.ctl === 'ijmp' || c.ctl === 'icallf' || c.ctl === 'ijmpf') it.ind++;
      it.segs |= segs;
      const hh = it.head;
      for (const [a, w, r, wr, stackForm] of accs) {
        if (r) it.loads++;
        if (wr) {
          it.stores++;
          if (a + w / 8 > hh.lin && a < hh.end + 16) it.smc = true;
          if ((a >>> 12) === (hh.lin >>> 12) || (a >>> 12) === ((hh.end + 15) >>> 12)) it.page = true;
        }
        if (stackForm) { it.stackOps++; it.stackA.add(a >>> 2); if (w === 32 && (a & 3)) it.stackA.add((a >>> 2) + 1); }
        else { it.otherA.add(a >>> 2); if (w === 32 && (a & 3)) it.otherA.add((a >>> 2) + 1); }
      }
    }
    prev = { lin, e, irqs, key: `${env.cs.toString(16)}:${ip.toString(16)}` };
    if (--left <= 0) endBurst();
  }

  const step = () => {
    const t = now();
    if (!stepping && t >= nextBurst && t < to) { startBurst(); nextBurst = t + every; }
  };

  const pct = (p) => (p[0] ? +(100 * p[1] / p[0]).toFixed(2) : null);
  const median = (a) => { if (!a.length) return 0; const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };

  const report = () => {
    if (stepping) endBurst();
    // Self share: innermost static range.
    const ranges = [...heads.values()].filter((h) => h.iters > 0).sort((a, b) => (a.end - a.lin) - (b.end - b.lin));
    let attributed = 0;
    for (const [lin, n] of execs) {
      const h = ranges.find((r) => lin >= r.lin && lin <= r.end);
      if (h) { h.self += n; attributed += n; }
    }
    const total = stats.insns || 1;
    const loops = ranges.sort((a, b) => b.self - a.self).slice(0, top).map((h) => {
      const it = Math.max(1, h.iters);
      const per = Object.fromEntries(Object.entries(h.sum).map(([k, v]) => [k, +(v / it).toFixed(2)]));
      // The loop's own memory sites: those inside its static range.
      const ss = [...sites.values()].filter((x) => x.lin >= h.lin && x.lin <= h.end);
      const ld = ss.filter((x) => x.r);
      const agg = (arr, f) => { let n = 0, y = 0; for (const x of arr) { n += x.n; y += f(x); } return n ? +(100 * y / n).toFixed(2) : null; };
      const indIn = [...indSites.entries()].filter(([l]) => l >= h.lin && l <= h.end).map(([l, x]) => {
        const best = Math.max(...x.targets.values());
        return { at: x.key, kind: x.kind, n: x.n, targets: x.targets.size, top: +(100 * best / x.n).toFixed(2), samePrev: +(100 * x.samePrev / x.n).toFixed(2) };
      });
      const regs = (mp) => [...mp].filter(([, n]) => n / it >= 0.5).map(([r]) => REGN[r]).join(' ');
      return {
        head: h.key, lin: h.lin, bytes: h.end - h.lin + 1, self: +(100 * h.self / total).toFixed(2),
        iters: h.iters, entries: h.entries, itersPerEntry: +(h.iters / Math.max(1, h.entries)).toFixed(1),
        entryGuards: { seg: pct(h.eseg), code: pct(h.ecode) },
        insnsPerIter: median(h.insns), meanInsnsPerIter: +(h.insns.reduce((a, b) => a + b, 0) / it).toFixed(1),
        liveIn: regs(h.liveIn), written: regs(h.wrote),
        segsUsed: ['es', 'cs', 'ss', 'ds', 'fs', 'gs'].filter((_, i) => h.segsUsed & (1 << i)).join(' '),
        perIter: per,
        guards: { sp: pct(h.sp), seg: pct(h.seg), code: pct(h.code), smc: pct(h.smc), page: pct(h.page), irq: pct(h.irq), alias: pct(h.alias),
          ldaddr: agg(ld, (x) => x.sameA), ldval: agg(ld, (x) => x.sameV), stride: agg(ss, (x) => x.stride) },
        indirect: indIn,
      };
    });
    if (outDir) listings(loops);
    const ind = [...indSites.values()].sort((a, b) => b.n - a.n).slice(0, 12).map((x) => ({
      at: x.key, kind: x.kind, n: x.n, targets: x.targets.size,
      top: +(100 * Math.max(...x.targets.values()) / x.n).toFixed(2), samePrev: +(100 * x.samePrev / x.n).toFixed(2) }));
    return {
      window: [from, to], every, burst, insns: stats.insns, bursts: stats.bursts, stubSteps: stats.stub, pagedSteps: stats.paged,
      attributedToLoops: +(100 * attributed / total).toFixed(2),
      retMatch: stats.retAll ? +(100 * stats.retMatch / stats.retAll).toFixed(2) : null, rets: stats.retAll,
      irqs: stats.irqGaps, insnsPerIrq: Math.round(total / Math.max(1, stats.irqGaps)),
      unsupported: Object.fromEntries([...stats.unsupported].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, n]) => [k, +(100 * n / total).toFixed(2)])),
      loops, indirectSites: ind, snaps: snapsSaved, snapsMissed: [...snapWant],
    };
  };

  // x86 next to the µops the tier would build, for each top loop, from the
  // bytes standing in memory at the end of the run.
  function listings(loops) {
    fs.mkdirSync(outDir, { recursive: true });
    const { disasmAt } = require(path.join(__dirname, '..', 'disasm.js'));
    const IR = require('./uop-ir');
    const OPT = require('./uop-opt');
    const env0 = H.envOf(vm);
    loops.forEach((L, i) => {
      const lines = [`loop ${i + 1}: ${L.head} lin=${L.lin.toString(16)} self ${L.self}% insns/iter ${L.insnsPerIter}`, JSON.stringify(L), '', '-- x86 --'];
      const d32 = /d$/.test(L.head);
      const [csHex, ipHex] = L.head.replace(/d$/, '').split(':');
      const ip = parseInt(ipHex, 16), codeBase = (L.lin - ip) >>> 0;
      try {
        const n = Math.min(400, Math.max(8, L.bytes / 2 | 0));
        const out = disasmAt(Buffer.from(mem.buffer), L.lin, ip, n, null, { bits: d32 ? 32 : 16 });
        for (const l of out) {
          const t = typeof l === 'string' ? l : `${(l.va || l.addr || 0).toString(16)}  ${l.text || l.mnemonic || JSON.stringify(l)}`;
          lines.push('  ' + t);
          const va = typeof l === 'object' ? (l.va || l.addr) : null;
          if (va !== null && va > ip + L.bytes + 8) break;
        }
      } catch (e) { lines.push(`  (disasm failed: ${e.message})`); }
      lines.push('', '-- µops (uop-ir discover + uop-opt build, config all) --');
      try {
        const env = { codeBase, mask: env0.mask, d32, ip32: d32 || env0.ip32 };
        const reg = IR.discover((a) => mem[a], env, ip);
        const unsup = [...reg.nodes.values()].filter((x) => x.unsupported).map((x) => x.unsupported);
        lines.push(`  body ${reg.body.size} insns${reg.cyclic ? '' : ' (not a loop through the head)'}; unsupported: ${unsup.join(', ') || 'none'}`);
        const all = OPT.ablationConfigs().find(([n]) => n === 'all')[1];
        const prog = OPT.build(reg, { passes: all, env, vm });
        IR.dump(prog, (t) => lines.push('  ' + t));
      } catch (e) { lines.push(`  (µop build refused: ${e.message})`); }
      fs.writeFileSync(path.join(outDir, `loop${String(i + 1).padStart(2, '0')}.txt`), lines.join('\n') + '\n');
    });
  }

  return { step, report };
}

module.exports = { attach, classify };
