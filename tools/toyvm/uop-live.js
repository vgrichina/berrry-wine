'use strict';

// The µop tier in a live run (run-dos.js `uop`, CLI `--uop`).
//
//   PROFILE  slice ends inside [sampleAfter, sampleAfter + profileFor) are
//            program-counter samples, exactly as run-dos's `sample` takes
//            them, attributed to blocks with trace-jit.js rankSamples.
//   PICK     the hottest blocks (up to `top`, each at least `minShare` of the
//            samples) become µop program heads: uop-ir discover from the
//            guest's CURRENT bytes, uop-opt build, lowered and encoded for E1.
//   INSTALL  the head goes into CodeCache.uopHeads, which the compiler leaves
//            as a handback (compile.js `handbackAt`), and the compiled
//            code that holds it is made to hand back there (hold). The
//            program keeps a copy of the bytes it was built from.
//   RUN      DosSession.step asks `at()` at every handback; standing at a live
//            head, the program runs the slice with the slice's own budget and
//            hands the machine back wherever it exits. Its bytes carry code
//            bits only for the length of the run (guard/unguard).
//
// No wasm is generated: E1's module depends on the engine's op table alone and
// is instantiated once before the run starts; a program is data written into
// the engine page. A program whose bytes no longer match its copy is rebuilt
// from the new bytes the next time the guest stands at its head --
// up to `maxRebuilds`, after which the head goes back to the compiled path.

const IR = require('./uop-ir');
const OPT = require('./uop-opt');
const W = require('./uop-wasm');
const isa = require('./isa');
const { H } = require('./decode');
const { SPIN, PSPIN } = require('./emit');
// The handler indices L1 rewrites a collapsed spin loop INTO (compile.js
// `spinBlocks`): every twin in either table, by value rather than by name, so
// a renumbered handler table cannot make this go quietly stale.
const SPIN_TWINS = new Set([...SPIN.values(), ...PSPIN.values()].map((s) => s.twin));
const { rankSamples } = require('./trace-jit');
const CODE_GEN = require('./code-gen');
// Heads by `key:ip`, their ips counted on the side. at() runs at every slice
// and almost no slice stands at a head: it asks the ip (a number) first and
// builds the string key only at an ip some head has. Building `${key}:${ip}`
// for every slice was most of at()'s cost (DOOM: 420k slices in the window,
// number-to-string, concat and hash each time).
// Every change is written through to the module's head table (onChange:
// UopLive.syncCtl), which is what at() asks at every slice.
class HeadMap extends Map {
  constructor(onChange = null) { super(); this.ips = new Map(); this.gen = 0; this.onChange = onChange; }
  set(k, h) {
    this.gen++;
    if (!this.has(k)) this.ips.set(h.ip, (this.ips.get(h.ip) || 0) + 1);
    const r = super.set(k, h);
    if (this.onChange) this.onChange();
    return r;
  }
  delete(k) {
    this.gen++;
    const h = this.get(k);
    if (h !== undefined) {
      const n = this.ips.get(h.ip) - 1;
      if (n) this.ips.set(h.ip, n); else this.ips.delete(h.ip);
    }
    const r = super.delete(k);
    if (this.onChange) this.onChange();
    return r;
  }
  clear() { this.gen++; this.ips.clear(); super.clear(); if (this.onChange) this.onChange(); }
}
const KIND = (key) => (typeof key === 'string' && key.endsWith('d') ? 2 : typeof key === 'string' && key.endsWith('w') ? 1 : 0);
function envFromKey(key, mask) {
  const d32 = typeof key === 'string' && key.endsWith('d');
  const ip32 = d32 || (typeof key === 'string' && key.endsWith('w'));
  return { codeBase: typeof key === 'number' ? key : parseInt(key, 10), mask, d32, ip32 };
}

class UopLive {
  constructor({ session, vm, sampleAfter = 0, profileFor = 2e6, top = 4, minShare = 0.03,
    maxRebuilds = 16, every = 0, maxHeads = 16, judgeAfter = 256, minPerEntry = 200, bailEvery = 64,
    minBailSteps = 20000, passes = null, resume = true, chain = false, engine = 'e1', coldSteps = null, maxCold = 64,
    ctlLimits = {}, log = () => {} }) {
    this.session = session;
    this.vm = vm;
    this.cache = session.cache;
    this.sampleAfter = sampleAfter;
    this.profileFor = profileFor;
    this.top = top;
    this.minShare = minShare;
    this.maxRebuilds = maxRebuilds;
    this.passes = passes;
    this.resumeExits = resume;
    // chain: every program lives in one E1 arena (uop-wasm.js E1Arena), with
    // its registers resident, and a static exit onto another installed head
    // goes straight on into that program inside the engine.
    this.chain = chain;
    // 'e1' (the universal loop, vregs in memory), 'straight' or 'loopfn'
    // (uop-wasm.js: one wasm function per program; per loop, fast half only).
    this.engine = engine;
    // markLoadImm. Env read guarded: the browser bundle has no process.
    this.immLoad = (typeof process === 'undefined' || !process.env || process.env.TOYVM_UOP_IMMLOAD !== '0');
    this.pending = 0;
    this.arenaE = null;
    this.log = log;
    // Profile windows: the first at sampleAfter, then one every `every`
    // dispatches (0: ten windows' length) while there is room for heads.
    this.every = every || 10 * profileFor;
    this.maxHeads = maxHeads;
    this.judgeAfter = judgeAfter;
    this.minPerEntry = minPerEntry;
    this.bailEvery = bailEvery;
    this.minBailSteps = minBailSteps;
    // COLD HEADS (straight/loopfn only; 0: off, default 30000). A head a window picks is
    // only DISCOVERED: nothing is held, built or compiled, and L1 runs it as
    // if no tier were attached. Every window credits it with the dispatches
    // its block was sampled for (credit()), and once those reach
    // `coldSteps` per body instruction it installs as before, in the same
    // window if that one alone is enough. A build costs about the same per
    // body instruction (DOOM, Duke3D, Tyrian: 0.3-0.5 ms) and pays back per
    // step run in the program (2-3 ns): a head that stays cold never pays for
    // one (DOOM: 7 of 15 built heads ran under 1M steps).
    // 30k: DOOM +10.4% -> +5.7% instructions, Tyrian -34.9% -> -37.4% (box,
    // docs/toyvm-jit-levers.md sixth round); 100k and 300k start losing
    // Tyrian's heads to the delay.
    this.coldSteps = coldSteps !== null ? coldSteps : (engine === 'straight' || engine === 'loopfn') ? 30000 : 0;
    this.maxCold = maxCold;
    this.cold = new Map();         // `key:ip` -> { key, ip, env, insns, est, window }
    this.winSlices = 0;            // slices that ran out of budget in this window, programs' too
    this.lastClose = 0;
    this.nextAt = sampleAfter;
    this.windowEnd = 0;
    this.samples = null;
    this.ranUop = false;
    this.windows = 0;
    this.phase = 'wait';
    this.heads = new HeadMap(() => this.syncCtl());    // `key:ip` -> head record
    this.holdGen = 0;              // bumped when any head's holds change (keepList)
    this.refused = new Set();      // heads a build declined: not retried
    this.run = null;
    this.stats = { installs: 0, buildMs: 0, declined: [], entries: 0, steps: 0, rebuilds: 0, gaveUp: 0, bails: 0, demoted: [], windowLog: [], refusedHeads: [], demotedHeads: [] };
    session.uop = this;
    // The module's side of the per-slice questions (isa.UOP_CTL, emit.js
    // UOP_CTL_FUNCS): empty tables, and the handler a hold patches in.
    this.headArr = [];
    this.keepRecs = [];
    // Heads' images (writeImg), bump-allocated, compacted when full.
    this.imgAt = isa.UOP_IMG;
    this.imaged = new Set();
    // THE CONTROL PAGE'S LIMITS. Every table there has a fixed size, and a
    // game must never stop on one: a head past the head table is not
    // promoted, a head whose held blocks would overflow the held-block table
    // is passed over (and tried again in a later window, when demotions may
    // have made room), and the window's sample list is drained into JS
    // whenever it reaches its length. All three leave the guest on L1,
    // which is exact. `ctlLimits` ({ heads, keep, samples }) lowers them, so
    // a test can reach each one (test-toyvm-uop-limits.js); `evictOnly`
    // skips the checks before an install, so the table writes themselves
    // meet the limit and evict the newest head instead (syncCtl).
    const lim = (v, max, min) => Math.max(min, Math.min(max, v === undefined ? max : v | 0));
    this.ctlHeads = lim(ctlLimits.heads, isa.UOP_HEADS_MAX, 0);
    this.ctlKeep = lim(ctlLimits.keep, isa.UOP_KEEP_MAX, 0);
    this.ctlSamples = lim(ctlLimits.samples, isa.UOP_SLIST_MAX, 1);
    this.ctlPrecheck = !ctlLimits.evictOnly;
    this.stats.ctlFull = { heads: 0, keep: 0, drains: 0, evicted: 0 };
    const w = this.arena;
    w[(isa.UOP_CTL) >> 2] = 0; w[(isa.UOP_CTL + 4) >> 2] = 0;
    w[(isa.UOP_CTL + 8) >> 2] = 0; w[(isa.UOP_CTL + 12) >> 2] = 0;
    w[(isa.UOP_CTL + 16) >> 2] = H.jmp_syn;
    w[(isa.UOP_CTL + 24) >> 2] = this.ctlSamples;
    w.fill(0, isa.UOP_SAMP >> 2, (isa.UOP_SAMP >> 2) + 2 * isa.UOP_SAMP_SLOTS);
  }

  // Write the heads and their held blocks into the module's tables, in the
  // heads' order (at() maps a slot back through headArr). Run whenever a head
  // or a hold comes or goes.
  // Past a table's limit (install checks first, so only with evictOnly or a
  // path that skipped the check) the newest head is demoted -- the one whose
  // install or holds made the overflow -- and its demotion writes the tables
  // again: a demotion is an ordinary, exact way for a head to go.
  syncCtl() {
    const w = this.arena;
    const hs = [...this.heads.values()];
    const { recs, words } = this.keepList();
    if (hs.length > this.ctlHeads || recs.length > this.ctlKeep) {
      let x = hs[hs.length - 1];
      if (hs.length <= this.ctlHeads) for (let i = hs.length - 1; i >= 0; i--) if (hs[i].holds && hs[i].holds.length) { x = hs[i]; break; }
      this.stats.ctlFull.evicted++;
      this.demote(x, hs.length > this.ctlHeads ? 'head table full' : 'held-block table full');
      return;
    }
    for (let i = 0; i < hs.length; i++) {
      const h = hs[i], o = (isa.UOP_HEADS >> 2) + 4 * i;
      w[o] = h.ip | 0; w[o + 1] = h.env.codeBase | 0; w[o + 2] = KIND(h.key); w[o + 3] = h.env.mask | 0;
    }
    this.headArr = hs;
    w.set(words, isa.UOP_KEEP >> 2);
    this.keepRecs = recs;
    w[(isa.UOP_CTL + 4) >> 2] = recs.length;
    w[isa.UOP_CTL >> 2] = hs.length;
  }

  async init() {
    this.run = await W.e1Runner(this.vm);
    if (this.chain) this.arenaE = new W.E1Arena(this.vm, this.run);
    return this;
  }

  // Once per slice. A slice a program ran is not a sample: $ip is the arena
  // address the compiled code last stood at, not where the guest is -- and
  // what is left to find is the time the programs do NOT cover yet.
  sample({ left, dispatched }) {
    const uopSlice = this.ranUop;
    this.ranUop = false;
    if (!this.samples) {
      if (dispatched < this.nextAt || this.heads.size >= this.maxHeads) return;
      this.samples = new Map();
      this.windowEnd = dispatched + this.profileFor;
      if (this.phase === 'wait') this.phase = 'profile';
    }
    // Counted in the module (emit.js uop_sample); the list comes back here
    // when it fills and when the window closes, in first-seen order.
    if (this.vm.exports.uop_sample(left === undefined ? this.vm.raw('left') : left, uopSlice ? 1 : 0)) { this.stats.ctlFull.drains++; this.drain(); }
    if (dispatched >= this.windowEnd) {
      this.drain();
      // The dispatches this window speaks for: since the last one closed
      // (the share is assumed to hold in between), or its own on the first.
      this.span = this.lastClose ? dispatched - this.lastClose : this.profileFor;
      this.lastClose = dispatched;
      this.install();
      this.winSlices = 0;
      this.samples = null;
      this.nextAt = dispatched + this.every;
    }
  }

  // The module's window samples into this.samples (a JS Map: insertion order is
  // first sight, as it was when this Map was counted directly), its slice count
  // into winSlices, and the module's tables emptied for what follows.
  drain() {
    const w = this.arena, n = w[(isa.UOP_CTL + 8) >> 2], S = isa.UOP_SAMP >> 2, L = isa.UOP_SLIST >> 2;
    const m = this.samples;
    for (let i = 0; i < n; i++) {
      const o = S + 2 * w[L + i], at = (w[o] - 1) | 0;   // vm.raw('ip')'s signed read
      m.set(at, (m.get(at) || 0) + w[o + 1]);
      w[o] = 0; w[o + 1] = 0;
    }
    w[(isa.UOP_CTL + 8) >> 2] = 0;
    this.winSlices += w[(isa.UOP_CTL + 12) >> 2];
    w[(isa.UOP_CTL + 12) >> 2] = 0;
  }

  install() {
    this.phase = 'live';
    this.windows++;
    const rank = rankSamples({ ipSamples: this.samples, ipSampleLog: [], regions: this.cache.regions });
    const sampled = rank.ranked.reduce((s, b) => s + b.samples, 0);
    const total = sampled || 1;
    // What this window saw, whether or not it installs anything: a program
    // that never installs a head has to say which gate stopped it, and every
    // gate before build() leaves nothing in `declined` (see outcome()).
    this.stats.windowLog.push({ samples: sampled, best: rank.ranked.length ? rank.ranked[0].samples / total : 0,
      over: rank.ranked.slice(0, this.top).filter((b) => b.samples / total >= this.minShare).length });
    const mask = this.vm.exports.get_linmask() >>> 0;
    const gate = this.coldSteps && (this.engine === 'straight' || this.engine === 'loopfn') && !this.chain;
    const warm = gate ? this.warm(rank, mask) : [];   // before this window's picks join the cold set
    const picks = [...warm, ...rank.ranked.slice(0, this.top).filter((b) => b.samples / total >= this.minShare)];
    for (let b of picks) {
      if (this.heads.size >= this.maxHeads) break;
      const hk = `${b.cs}:${b.bip}`;
      if (this.heads.has(hk) || this.refused.has(hk)) continue;
      const env = envFromKey(b.cs, mask);
      const h = { hk, key: b.cs, ip: b.bip, env, share: b.share !== undefined ? b.share : b.samples / total, prog: null, enter: null, rebuilds: 0 };
      if (gate && !b.warm) {
        // A new pick: discovered and credited now; it installs at once if
        // this window alone pays for its build.
        if (this.cold.has(hk)) continue;
        if (!this.coldPick(h, b, rank)) { this.refuse(h); continue; }
        const c = this.cold.get(hk);
        if (!c || !this.hot(c)) continue;
        this.cold.delete(hk);
        b = { ...b, warm: true, est: c.est, window: c.window };
      }
      if (b.warm) { h.coldEst = b.est; h.coldWindow = b.window; this.stats.coldPromoted = (this.stats.coldPromoted || 0) + 1; }
      // A paged program's key names its space (dos-loop.js entryFor, fix 30).
      // The tier never enters paged code (at/resume decline under CR0.PG),
      // and a held paged block is worse than idle: hold's jump-table check
      // compares the bare cs against a jcs that carries the space, so the slot
      // keeps the patched block's address, and its `jmp_syn` finds itself
      // there and loops in wasm with the step refunded (Jazz hung at 8 guest
      // seconds).
      if (/p\d+$/.test(String(b.cs))) { h.why = 'paged code: the tier runs unpaged code only'; }
      else if (this.spinCollapsed(h)) { h.why = 'L1 collapses this spin loop'; }
      else if (this.ctlPrecheck && this.heads.size >= this.ctlHeads) { this.stats.ctlFull.heads++; break; }
      else if (this.ctlPrecheck && this.keepRecs.length + this.holdCount(h) > this.ctlKeep) {
        // Not refused: a later window may find room.
        this.stats.ctlFull.keep++;
        continue;
      }
      else if (!this.build(h)) { /* h.why set by build */ }
      if (h.why) { this.refuse(h); continue; }
      this.heads.set(hk, h);
      // Evicted at once (syncCtl, evictOnly): nothing was held yet.
      if (this.heads.get(hk) !== h) continue;
      this.cache.uopHeads.add(hk);
      // No linked edge may carry the guest past the head: the compiled code
      // that holds it is made to hand back there (hold), and the next
      // compile leaves it a handback on its own.
      this.hold(h);
      // Evicted by its holds (syncCtl, evictOnly): demote put them back.
      if (this.heads.get(hk) !== h) continue;
      // ...and no resident volatile compile made before the install (dos-loop
      // volatileResident) may either: they are not in byPara, so hold cannot
      // see them. Emptying the table drops them all; the next jump-table miss
      // rebuilds whatever is still wanted, with the head left a handback.
      if (this.cache.volReset && this.cache.volResHeap !== isa.VOL_HEAP) this.cache.volReset();
      this.stats.installs++;
      this.log(`uop: window ${this.windows}: head ${hk} (${(h.share * 100).toFixed(1)}% of samples) installed`
        + ` [${h.shape.insns} insns, ${h.shape.per.toFixed(2)} uop/insn, ${h.shape.bail} bail block(s)]`);
    }
  }

  refuse(h) {
    this.refused.add(h.hk);
    this.cold.delete(h.hk);
    this.stats.declined.push(`${h.hk} ${h.why}`);
    // With its share of the window's samples, so a census can weigh a
    // refusal by the time it leaves on the table (uop-coverage.js).
    this.stats.refusedHeads.push({ head: h.hk, share: h.share, window: this.windows, why: h.why });
  }

  // A window's new pick under the cold gate: the gates the bytes alone can
  // answer (paged, spin, not a loop, self-patching), and what warm() needs
  // to credit it -- the body's byte ranges and its size. False with h.why.
  coldPick(h, b, rank) {
    if (/p\d+$/.test(String(b.cs))) { h.why = 'paged code: the tier runs unpaged code only'; return false; }
    if (this.spinCollapsed(h)) { h.why = 'L1 collapses this spin loop'; return false; }
    let reg;
    try { reg = IR.discover((lin) => this.vm.mem[lin], h.env, h.ip, { benign: this.cache.benign }); }
    catch (e) { h.why = String(e && e.message || e).slice(0, 80); return false; }
    if (!reg.body.size) { h.why = `head unsupported: ${reg.nodes.get(reg.headKey).unsupported}`; return false; }
    if (!reg.cyclic) { h.why = `not a loop: ${this.cutOf(reg)}`; return false; }
    const covered = [];
    for (const k of reg.body) {
      const n = reg.nodes.get(k);
      const lin = (h.env.codeBase + n.ip) & h.env.mask;
      covered.push([lin, lin + n.d.len]);
    }
    const selfStore = this.patchesItself(reg, covered);
    if (selfStore) { h.why = `patches its own code at ${selfStore}`; return false; }
    const c = { key: b.cs, ip: b.bip, env: h.env, insns: reg.body.size, est: 0, window: this.windows, hk: h.hk };
    this.credit(c, rank);
    this.cold.set(h.hk, c);
    this.stats.coldPicks = (this.stats.coldPicks || 0) + 1;
    // Bounded: the coldest goes.
    if (this.cold.size > this.maxCold) {
      let low = null;
      for (const x of this.cold.values()) if (!low || x.est < low.est) low = x;
      this.cold.delete(low.hk);
    }
    return true;
  }

  // The dispatches a cold head is credited with for this window: its own
  // block's samples over every slice that ran out of budget (the programs'
  // too), times the span since the last window closed. Samples are slice
  // ends taken on the budget, spread evenly over dispatches.
  //
  // The head's block, not the loop's: a large region's blocks are sampled
  // for code the guest runs without going round this loop (DOOM's 0x18eb9b:
  // 154 instructions, every one on a cycle through the head, its blocks
  // sampled for 18M dispatches; built, 3 entries and 206 steps).
  credit(c, rank) {
    let n = 0;
    for (const b of rank.ranked) if (b.bip === c.ip && `${b.cs}` === `${c.key}`) n += b.samples;
    c.est += n / Math.max(1, this.winSlices) * this.span;
    return n;
  }

  hot(c) { return c.est >= this.coldSteps * c.insns; }

  // Every older cold head credited with this window; those now worth their
  // build come back as picks (ahead of the window's own), the warmest first.
  warm(rank, mask) {
    const out = [];
    for (const c of this.cold.values()) {
      this.credit(c, rank);
      if (c.env.mask !== mask || !this.hot(c)) continue;
      this.cold.delete(c.hk);
      out.push({ cs: c.key, bip: c.ip, warm: true, est: c.est, window: c.window, share: 0 });
    }
    return out.sort((x, y) => y.est - x.est);
  }

  // L1 ALREADY RUNS THIS LOOP IN ONE DISPATCH, so a micro-op program at the
  // same head can only lose it, however fast the engine is. compile.js
  // rewrites a block that is one branch back to its own head into a `_spin`
  // twin, and that twin spends the WHOLE remaining budget in a single
  // dispatch (emit.js jccSpinArm) instead of going round the loop. A program
  // installed over it goes round the loop for real.
  //
  // This is DEMO5.EXE, the corpus's worst regression at x1.38 (v8) / x1.54
  // (sm): its hot head at 4352:a5c is `jmp short $`, a one-instruction spin
  // waiting for an interrupt, and 78.6% of its dispatches were being spent
  // inside a micro-op program running it. The program was not bailing, was
  // entered only 934 times for 21,279 steps each, and was still 1.47x slower
  // than L1 on the stretch it covered -- because L1's stretch is one handler
  // call and the program's is 19.8M iterations of a two-micro-op loop.
  //
  // Asked of the COMPILED CODE rather than of the region, because the rule is
  // L1's and reading its answer cannot drift from it: the twin is in the
  // arena word, put there by the same pass that decides a block is eligible.
  spinCollapsed(h) {
    const lin = (h.env.codeBase + h.ip) & h.env.mask;
    for (const prog of (this.cache.byPara.get(lin >>> 4) || [])) {
      if (!prog.live || `${prog.key}` !== `${h.key}`) continue;
      const addr = prog.blocks.get(h.ip);
      if (addr === undefined) continue;
      if (SPIN_TWINS.has(prog.words[(addr - prog.arenaBase) >> 2])) return true;
    }
    return false;
  }

  // Why discovery found no cycle through the head: everything that ended an
  // explored path. Exploration stops at an instruction outside uop-x86.js's
  // subset (`unsupported`), at a ret with no inlined caller to return to
  // (`ret`: the head is in a function and the loop runs through its caller),
  // at the inlining depth (`call depth`) and at the node cap (`node cap`).
  // With none of those, every path left the explored code (`exits`): the
  // head really is not on a loop. Kinds only, most frequent first, so the
  // corpus census (uop-coverage.js) can group heads by what to build next.
  cutOf(reg) {
    const cut = new Map();
    const bump = (k) => cut.set(k, (cut.get(k) || 0) + 1);
    for (const n of reg.nodes.values()) {
      if (n.unsupported === 'call depth') bump('call depth');
      else if (n.unsupported) bump(`unsupported ${n.unsupported}`);
      else if (n.d.kind === 'ret' && !n.ctx.length) bump('ret');
    }
    if (reg.nodes.size >= 400) bump('node cap');
    if (!cut.size) return 'exits';
    return [...cut].sort((a, b) => b[1] - a[1]).map(([k]) => k).join(', ');
  }

  // Discover, optimize, lower and encode the program at a head from the bytes
  // there now. False (with h.why) when the region or the engine declines it.
  build(h) {
    // The arm's build cost (tools/toyvm/arm-bench.js), apart from its running.
    const t0 = performance.now();
    try { return this.buildOne(h); } finally {
      const ms = performance.now() - t0;
      this.stats.buildMs += ms;
      this.stats.builds = (this.stats.builds || 0) + 1;
      // Per head: what its builds cost, and the window that first built it.
      h.buildMs = (h.buildMs || 0) + ms;
      h.builds = (h.builds || 0) + 1;
      if (h.window === undefined) h.window = this.windows;
    }
  }

  buildOne(h) {
    try {
      const vm = this.vm;
      const part = this.stats.buildParts || (this.stats.buildParts = { discover: 0, opt: 0, lower: 0, optN: 0 });
      let tp = performance.now();
      const reg = IR.discover((lin) => vm.mem[lin], h.env, h.ip, { benign: this.cache.benign });
      part.discover += performance.now() - tp;
      if (!reg.body.size) { h.why = `head unsupported: ${reg.nodes.get(reg.headKey).unsupported}`; return false; }
      // A straight line is entered, runs a few instructions and hands back:
      // it costs a host round trip and saves nothing. Loops only.
      if (!reg.cyclic) { h.why = `not a loop: ${this.cutOf(reg)}`; return false; }
      h.claims = this.markLoadImm(reg, h.loadImm);
      // The head is not a stop when L1 falls into it (dos-loop.js uopChain).
      if (this.session.uopAlign) reg.fallIn = true;
      const covered = [];
      for (const k of reg.body) {
        const n = reg.nodes.get(k);
        const lin = (h.env.codeBase + n.ip) & h.env.mask;
        covered.push([lin, lin + n.d.len]);
      }
      // With planar mode on, at() builds the head again on its first entry,
      // standing at the head (builtAtHead): uop-opt's VGA predictor reads the
      // loop's own registers then. Whatever a window-time build optimized
      // would be thrown away, so the window only discovers the loop and
      // checks what the bytes alone can refuse; the optimizer, the lowering
      // and the compile run once, at that first entry (DOOM: every head was
      // optimized twice, half of the tier's build time). A refusal the
      // optimized program would have given (a bail block in the body) comes
      // at that entry instead, and the head is given back there.
      if ((this.engine === 'straight' || this.engine === 'loopfn') && !this.chain && !h.builtAtHead && this.planarOn()) {
        const selfStore = this.patchesItself(reg, covered);
        if (selfStore) { h.why = `patches its own code at ${selfStore}`; return false; }
        h.deferred = true;
        h.enter = null;
        h.pending = null;
        h.prog = { covered };
        h.snap = this.snapshot(covered);
        this.writeImg(h);
        h.st = { bailAt: new Map(), sideAt: new Map(), bails: 0 };
        h.shape = { insns: reg.body.size, blocks: 0, uops: 0, bail: 0, per: 0, deferred: true };
        return true;
      }
      const passes = this.passes || OPT.ablationConfigs().find(([n]) => n === (this.chain ? 'allRP' : 'all'))[1];
      tp = performance.now();
      if (!this.passMs) this.passMs = new Map();
      const prog = OPT.build(reg, { passes, env: h.env, vm, timing: this.passMs });
      part.opt += performance.now() - tp; part.optN++;
      tp = performance.now();
      const st = {};
      if (this.chain) {
        if (h.rec) this.arenaE.dropHead(h.rec, h.ip);
        h.rec = null;
        const rec = this.arenaE.add(prog, `${h.key}|${h.env.mask}`, st);
        rec.h = h;
        h.rec = rec;
        h.enter = (vm2, left) => this.arenaE.enter(rec, left);
      } else if (this.engine === 'straight' || this.engine === 'loopfn') {
        // engine 'straight' (jit-lever-bench lever 1): the program as its own
        // wasm function, every vreg a wasm local (uop-wasm.js straightWat).
        // Compiled in the background: the head stays L1's until it lands.
        h.enter = null;
        // The lowering now, for shapeOf; loopfn's function reuses it.
        Object.assign(st, { low: W.lowerProgram(prog), prog, bails: 0, bailAt: new Map(), sideAt: new Map() });
        h.deferred = false;
        const p = W.makeEnter(vm, prog, this.engine, st, { run: this.run, low: st.low });
        h.pending = p;
        if (p) this.pending++;
        if (p) p.then((e) => { if (h.pending === p) { h.enter = e; h.pending = null; } this.pending--; this.stats.landed = (this.stats.landed || 0) + 1; },
          (err) => { if (h.pending === p) { h.why = `straight compile: ${err.message}`; h.pending = null; } this.pending--; (this.stats.compileErrors = this.stats.compileErrors || []).push(err.message); });
      } else h.enter = W.e1Enter(vm, prog, this.run, st);
      h.st = st;
      part.lower += performance.now() - tp;
      h.prog = { covered };
      // A loop that patches ITSELF through a fixed address. In the program the
      // store lands on bytes only the program's guard marks, so the run goes
      // on to the next header; pure L1 has those bytes compiled, takes the
      // self-modify break at its next transfer, and the two hand back at
      // different instructions from then on (ZOKDTPLN.COM's `mov dword
      // [0x551]` into the immediate of an `add` further down its own body).
      // Left to L1, which is exact. Seen at build with the segment bases of
      // the moment: a fixed-address store names one byte range per base.
      const selfStore = this.patchesItself(reg, covered);
      if (selfStore) { h.why = `patches its own code at ${selfStore}`; return this.unbuilt(h); }
      h.snap = this.snapshot(covered);
      this.writeImg(h);
      h.shape = this.shapeOf(reg, h.st);
      // A BLOCK IN THE LOOP'S BODY THE ENGINE CANNOT RUN is a hand-off to the
      // JS reference interpreter on EVERY iteration -- the engine's setup and
      // write-back paid in full, and then the slow path. Measured: do.exe's
      // three heads each carry two of them (an `op 8e`, `mov sreg,r/m`, that
      // the lowering does not have) and bail 47 times per 1000 steps against
      // a winner's 0.05, for x1.35 (v8) / x1.81 (sm) over the whole program.
      // A bail somewhere off the loop -- a deopt arm, an exit -- is fine and
      // is not counted here; this is the body alone.
      if (h.shape.bail) { h.why = `bail block(s) in the loop body (${h.shape.bail})`; return this.unbuilt(h); }
      if (h.rec) this.arenaE.setHead(h.rec, h.ip);
      return true;
    } catch (e) {
      h.why = String(e && e.message || e).slice(0, 80);
      return this.unbuilt(h);
    }
  }

  // A build that did not end installed leaves nothing in the arena to link to.
  unbuilt(h) {
    if (h.rec) { this.arenaE.dropHead(h.rec, h.ip); h.rec = null; }
    return false;
  }

  // WHAT A HEAD IS, BEFORE IT HAS RUN ONCE. Three numbers, all of them free
  // (the lowering has already computed everything they read), and all three
  // measured to separate the corpus's winners from its losers:
  //
  //   insns  x86 instructions in the region's body. A body of one or two is a
  //          spin loop, and the engine cannot win one: L1 dispatches one
  //          handler per instruction and the engine runs `per` micro-ops.
  //   per    micro-ops in the FAST body per x86 instruction of it. ANARCHY
  //          (x0.40) is 1.20; DEMO5 (x1.38) is 2.00 over a one-instruction
  //          body; do.exe (x1.35) is 2.03.
  //   bail   fast body blocks the engine cannot run natively. One of these in
  //          the body is a hand-off to the JS reference interpreter EVERY
  //          iteration, which is the shape do.exe and acme-sns lose on -- 47
  //          and 23 bails per 1000 steps against a winner's 0.05.
  shapeOf(reg, st) {
    let uops = 0, bail = 0, body = 0;
    for (const [id, b] of st.low.blocks) {
      const pb = st.prog.blocks[id];
      if (!pb || !pb.fast || pb.kind !== 'body') continue;
      body++;
      if (b.native) uops += b.ops.length; else bail++;
    }
    return { insns: reg.body.size, blocks: body, uops, bail,
      per: uops / Math.max(1, reg.body.size) };
  }

  snapshot(covered) {
    const mem = this.vm.mem, out = [];
    for (const [from, to] of covered) for (let l = from; l < to; l++) out.push(mem[l]);
    return Uint8Array.from(out);
  }

  // The head's image in the module (isa.UOP_IMG): its ranges, the bytes it
  // was built from (h.snap) and which of them count (not an immediate it reads
  // from memory, h.claims). uop_current and uop_guard read it at every entry.
  // A head whose image does not fit keeps the JS paths below (img -1).
  writeImg(h, compact = true) {
    const covered = h.prog.covered;
    let nb = 0;
    for (const [from, to] of covered) nb += to - from;
    const size = (8 + 8 * covered.length + 2 * nb + 3) & ~3;
    // uop_guard lists every bit it sets in UOP_ADDED: an image with more
    // bytes than that list holds would trap there, so such a head keeps the
    // JS guard (guardAll).
    if (size > isa.UOP_IMG_END - isa.UOP_IMG || nb > isa.UOP_ADDED_MAX) { h.img = -1; return; }
    if (this.imgAt + size > isa.UOP_IMG_END) {
      if (!compact) { h.img = -1; return; }
      // Full: every live head's image again from the start, then this one.
      const live = [...this.heads.values()].filter((x) => x !== h && x.img >= 0);
      for (const x of this.imaged) x.img = -1;
      this.imaged.clear();
      this.imgAt = isa.UOP_IMG;
      for (const x of live) this.writeImg(x, false);
      if (this.imgAt + size > isa.UOP_IMG_END) { h.img = -1; return; }
    }
    const at = this.imgAt, w = this.arena, mem = this.vm.mem, cl = h.claims;
    w[at >> 2] = covered.length;
    w[(at >> 2) + 1] = nb;
    for (let i = 0; i < covered.length; i++) { w[(at >> 2) + 2 + 2 * i] = covered[i][0]; w[(at >> 2) + 3 + 2 * i] = covered[i][1]; }
    const sb = at + 8 + 8 * covered.length;
    mem.set(h.snap, sb);
    let i = 0;
    for (const [from, to] of covered) for (let l = from; l < to; l++, i++) mem[sb + nb + i] = cl && cl.has(l) ? 0 : 1;
    h.img = at;
    this.imgAt += size;
    this.imaged.add(h);
  }

  // The bytes a program was built from are still the bytes there, less the
  // immediates it reads from memory (markLoadImm). The module's uop_current
  // over the head's image; the loop below for a head without one.
  current(h) {
    if (h.img >= 0) return this.vm.exports.uop_current(h.img) === 1;
    const mem = this.vm.mem, snap = h.snap, cl = h.claims;
    let i = 0;
    for (const [from, to] of h.prog.covered) {
      for (let l = from; l < to; l++, i++) if (mem[l] !== snap[i] && !(cl && cl.has(l))) return false;
    }
    return true;
  }

  // Which bytes changed since the build: a rebuild learns from them which
  // immediates the guest rewrites between entries.
  changedBytes(h) {
    const mem = this.vm.mem, snap = h.snap, out = [];
    let i = 0;
    for (const [from, to] of h.prog.covered) for (let l = from; l < to; l++, i++) if (mem[l] !== snap[i]) out.push(l);
    return out;
  }

  // PATCHED IMMEDIATES AS LOADS. DOOM's span and column drawers rewrite the
  // immediates of their own inner loops (`add ebp, 0x18d00000`, the step)
  // before every call: each entry found different bytes, rebuilt, and after
  // maxRebuilds the head was given up (0x174018, a quarter of the samples).
  // An immediate whose bytes have changed once is read from memory from then
  // on (Lowerer.immLoad), and its bytes leave the build's compare. Anything
  // else that changes still rebuilds. Off: TOYVM_UOP_IMMLOAD=0.
  markLoadImm(reg, want) {
    if (!want || !want.size) return null;
    const claims = new Set();
    for (const k of reg.body) {
      const d = reg.nodes.get(k).d;
      for (const x of [d.src, d.imm]) {
        if (!x || x.t !== 'i' || x.lin === undefined) continue;
        let hit = false;
        for (let b = 0; b < x.size; b++) if (want.has(x.lin + b)) hit = true;
        if (!hit) continue;
        x.load = true;
        for (let b = 0; b < x.size; b++) claims.add(x.lin + b);
      }
    }
    if (claims.size) this.stats.immLoads = (this.stats.immLoads || 0) + 1;
    return claims.size ? claims : null;
  }

  demote(h, why) {
    if (h.rec) { this.arenaE.dropHead(h.rec, h.ip); h.rec = null; }
    this.heads.delete(h.hk);
    this.refused.add(h.hk);
    this.cache.uopHeads.delete(h.hk);
    this.stats.demoted.push(`${h.hk} ${why}`);
    this.stats.demotedHeads.push({ head: h.hk, share: h.share, why });
    this.release(h);
  }

  // Make every compiled program that holds the head as a block hand back
  // there, WITHOUT dropping it. The head block's first three arena words
  // become `jmp_syn 0, head`: a synthetic jump refunds its own step, and an
  // edge with no arena address asks the jump table and otherwise hands back
  // for free (emit.js HALT_FIRST, GO) -- exactly what an edge into a head
  // that a fresh compile left unresolved does. So the clock sees the same
  // code as before the install, less the one block.
  //
  // Dropping the programs instead is not clock-neutral, whatever it does
  // with the shadow return stack. With the stack reset, every `ret` it turns
  // into a miss takes a different path (cw2.com: -2 over 44M); without it,
  // the recompile still re-forms the blocks around the head, and where the
  // slice's last budget check lands moves with them (ZOKDTPLN.COM: +1, -2
  // or +1 at three budgets, with no µop program ever entered). A program that
  // has the head inside a block, or a block too short to take the jump, is
  // still dropped: there is no other way to stop it running past.
  //
  // The held block is taken out of the block index (entryFor must never
  // resume at it: a slice would hand straight back) and out of the jump
  // table. Everything goes back as it was on release.
  hold(h) {
    const cache = this.cache, arena = this.arena;
    const lin = (h.env.codeBase + h.ip) & h.env.mask;
    h.holds = [];
    const drop = new Set();
    for (const prog of (cache.byPara.get(lin >>> 4) || [])) {
      if (!prog.live || !prog.covered.some(([a, b]) => lin >= a && lin < b)) continue;
      // Another key over the same bytes never stands at this head.
      if (prog.key !== h.key) continue;
      const addr = prog.blocks.get(h.ip);
      if (addr === undefined) { drop.add(prog); continue; }
      const q = (addr - prog.arenaBase) >> 2;
      let end = prog.words.length;
      for (const a of prog.blocks.values()) if (a > addr) end = Math.min(end, (a - prog.arenaBase) >> 2);
      if (end - q < 3) { drop.add(prog); continue; }
      const rec = { prog, q, addr, para: lin >>> 4, resets: cache.arenaResets, indexed: false, jslot: -1 };
      const idx = cache.blockIndex.get(prog.key);
      if (idx && idx.get(h.ip) === prog) { idx.delete(h.ip); rec.indexed = true; }
      const slot = isa.jhash(prog.cs, h.ip) * 4;
      if (cache.jtab[slot] === h.ip && cache.jtab[slot + 1] === (prog.cs & 0xFFFF) && cache.jtab[slot + 2] === addr) {
        cache.jtab[slot + 2] = 0;
        rec.jslot = slot;
      }
      this.patch(rec, h.ip, arena);
      h.holds.push(rec);
    }
    if (drop.size) cache.dropProgs(drop);
    this.holdGen++;
    this.syncCtl();
  }

  // How many blocks hold(h) would patch, with nothing changed: hold's own
  // tests, read only.
  holdCount(h) {
    const cache = this.cache;
    const lin = (h.env.codeBase + h.ip) & h.env.mask;
    let n = 0;
    for (const prog of (cache.byPara.get(lin >>> 4) || [])) {
      if (!prog.live || !prog.covered.some(([a, b]) => lin >= a && lin < b)) continue;
      if (prog.key !== h.key) continue;
      const addr = prog.blocks.get(h.ip);
      if (addr === undefined) continue;
      const q = (addr - prog.arenaBase) >> 2;
      let end = prog.words.length;
      for (const a of prog.blocks.values()) if (a > addr) end = Math.min(end, (a - prog.arenaBase) >> 2);
      if (end - q >= 3) n++;
    }
    return n;
  }

  patch(rec, ip, arena) {
    const at = rec.addr >> 2;
    arena[at] = H.jmp_syn;
    arena[at + 1] = 0;
    arena[at + 2] = ip;
  }

  // The held program still stands where it stood, in arena that has not been
  // recycled: dropProgs clears `live`, a flush empties byPara, an arena reset
  // counts itself.
  held(rec) {
    return rec.prog.live && rec.resets === this.cache.arenaResets
      && (this.cache.byPara.get(rec.para) || []).includes(rec.prog);
  }

  // A repair plan patches operand words in place, and the head instruction's
  // may be among the three a hold overwrote. The repair lands in prog.words
  // too, which is what release restores from, so here it is only undone in
  // the arena. Once per slice, before the slice runs.
  // The arena as words. ONE view, not one per call: `keep()` below runs at
  // every slice for as long as any head is installed, and a
  // `new Int32Array(buffer)` there is an allocation on the per-slice path of
  // every program that ever installs anything -- including the ones whose
  // heads the guest hardly ever stands at. The toy VM's memory is created with
  // initial === maximum and never grows, so the view cannot go stale.
  // (A view of a buffer that was detached has length 0: asking `.buffer`
  // instead is a runtime call, once per slice.)
  get arena() {
    if (!this._arena || this._arena.length === 0) this._arena = new Int32Array(this.vm.mem.buffer);
    return this._arena;
  }

  // Every held block of every head, flat: [word index, head ip] pairs and the
  // records beside them, made again only when a head or a hold comes or goes
  // (HeadMap.gen, holdGen). keep() runs at every slice; walking the heads'
  // Map and hold arrays there was a measurable share of DOOM's tier cost.
  keepList() {
    if (this._keep && this._keep.gen === this.heads.gen && this._keep.hold === this.holdGen) return this._keep;
    const recs = [], words = [];
    for (const h of this.heads.values()) for (const rec of h.holds || []) { recs.push(rec); words.push(rec.addr >> 2, h.ip); }
    this._keep = { gen: this.heads.gen, hold: this.holdGen, recs, words: Int32Array.from(words) };
    return this._keep;
  }

  // Only when the module's uop_at found a held block's words changed: patch
  // the ones still held, and take the rest out of the module's list for good
  // (a block that is not held never is again: dropProgs clears `live`, a
  // flush clears every program's, and arena resets only count up).
  keep() {
    const recs = this.keepRecs;
    if (!recs.length) return;
    const arena = this.arena, syn = H.jmp_syn, K = isa.UOP_KEEP >> 2;
    for (let i = 0; i < recs.length; i++) {
      const at = arena[K + 2 * i], ip = arena[K + 2 * i + 1];
      if (at < 0) continue;
      if (arena[at] === syn && arena[at + 1] === 0 && arena[at + 2] === ip) continue;
      if (this.held(recs[i])) this.patch(recs[i], ip, arena);
      else arena[K + 2 * i] = -1;
    }
  }

  // The head goes back to the compiled path: every held block as it was.
  release(h) {
    const cache = this.cache, arena = this.arena;
    for (const rec of h.holds || []) {
      if (!this.held(rec)) continue;
      const { prog, q, addr } = rec;
      for (let k = 0; k < 3; k++) arena[(addr >> 2) + k] = prog.words[q + k];
      const idx = cache.blockIndex.get(prog.key);
      if (rec.indexed && idx && !idx.has(h.ip)) idx.set(h.ip, prog);
      if (rec.jslot >= 0 && cache.jtab[rec.jslot] === h.ip && cache.jtab[rec.jslot + 1] === (prog.cs & 0xFFFF)
        && cache.jtab[rec.jslot + 2] === 0) cache.jtab[rec.jslot + 2] = addr;
    }
    h.holds = null;
    this.holdGen++;
    this.syncCtl();
  }

  // The arena address to resume at, standing at `ip` right after a µop
  // program left there, or 0. The program stands in for the loop of the
  // compiled programs it holds, and where one of those has a block at the
  // exit, its own edge would have gone there: so the guest goes there too,
  // not to a fresh entryFor. The difference is not only the clock. A fresh
  // entry at a volatile ip is an uncached compile, and that compile follows a
  // straight line wherever it goes: ZOKDTPLN.COM's loop at 593 leaves for 5d6,
  // whose line runs through 60d `mov [0x641],bl` into 640 `mov cl,imm` --
  // the immediate that store rewrites -- and ran the old one. The held
  // program was compiled before 5d6 turned volatile and cuts that line at
  // 630, as L1 alone does. Only the step right after the exit, and only at
  // the exit's own ip (an interrupt delivered in between moves it).
  resume(ip, codeBase, d32, ip32) {
    // Asked at every slice, and set only after a program ran: the exit first
    // (no exit, nothing to clear either way).
    const x = this.exit;
    if (!x) return 0;
    if (this.vm.exports.get_cr0() < 0) { this.exit = null; return 0; }
    if (!this.resumeExits) return 0;
    this.exit = null;
    if (x.gip !== (ip >>> 0) || !this.heads.has(x.h.hk) || ip === x.h.ip) return 0;
    const key = d32 ? `${codeBase}d` : (ip32 ? `${codeBase}w` : codeBase);
    if (`${key}` !== `${x.h.key}`) return 0;
    for (const rec of x.h.holds || []) {
      if (!this.held(rec)) continue;
      const addr = rec.prog.blocks.get(ip);
      if (addr !== undefined) { this.stats.resumes = (this.stats.resumes || 0) + 1; return addr; }
    }
    return 0;
  }

  planarOn() { return this.arena[isa.VGA_CTL_KEY >> 2] !== 0; }

  // The program to run standing at (codeBase, ip), or null.
  // The lookup and the held blocks' check are the module's (emit.js uop_at).
  at(ip, codeBase, mask, d32, ip32) {
    const ex = this.vm.exports, kind = d32 ? 2 : ip32 ? 1 : 0;
    let s = ex.uop_at(ip, codeBase, kind, mask);
    if (s === -1) { this.keep(); s = ex.uop_at(ip, codeBase, kind, mask); }
    if (s === -2) { this.exit = null; return null; }
    if (s <= 0) return null;
    const h = this.headArr[s - 1];
    // A head is built when its window closes, wherever the guest happens to
    // be; uop-opt's VGA predictor reads the registers to tell which accesses
    // land in planar memory, so with planar mode on, the program is built
    // once more on its first entry, standing at the head with the loop's own
    // registers (DOOM's 0x171e0f store loop deopted on every iteration).
    const atHead = !h.builtAtHead && (h.deferred || this.planarOn());
    h.builtAtHead = true;
    if (atHead) this.stats.headBuilds = (this.stats.headBuilds || 0) + 1;
    if (atHead || !this.current(h)) {
      if (!atHead && this.immLoad) {
        if (!h.loadImm) h.loadImm = new Set();
        for (const l of this.changedBytes(h)) h.loadImm.add(l);
      }
      // The guest wrote into the program's bytes since it was built. Rebuild
      // from the new bytes, or give the head back to the compiler.
      if ((!atHead && ++h.rebuilds > this.maxRebuilds) || !this.build(h)) {
        if (h.rec) { this.arenaE.dropHead(h.rec, h.ip); h.rec = null; }
        this.heads.delete(h.hk);
        // Refused, not merely dropped: code rewritten this often is not a
        // loop to hold. Reinstalled, BARTI.COM's 0xb5b gave up a second
        // time and the run went wrong soon after (not yet understood).
        this.refused.add(h.hk);
        this.cache.uopHeads.delete(h.hk);
        this.release(h);
        this.stats.gaveUp++;
        this.stats.demotedHeads.push({ head: h.hk, share: h.share, why: `gave up: ${h.why || 'rebuilds'}` });
        return null;
      }
      if (!atHead) this.stats.rebuilds++;
    }
    if (!h.enter) return null;
    // Every program a chain from here can reach runs on bytes it was built
    // from, or is unlinked: it rebuilds when the guest next stands at its own
    // head, and its links come back with it. A program whose bytes came back
    // is linked again here.
    let reach = null;
    if (h.rec) {
      const A = this.arenaE;
      if (A.heads.get(`${h.rec.key}:${h.ip}`) !== h.rec) A.setHead(h.rec, h.ip);
      for (const r of A.closure(h.rec)) if (r !== h.rec && r.h && !this.current(r.h)) A.dropHead(r, r.h.ip, false);
      reach = A.closure(h.rec).map((r) => r.h);
    }
    const self = this;
    return (vm, left) => {
      self.stats.entries++;
      h.entries = (h.entries || 0) + 1;
      self.ranUop = true;
      const b0 = h.st.bails, f0 = h.st.fnSteps || 0, x0 = h.st.sides || 0;
      const added = reach ? self.guardAll(reach) : self.guard(h);
      const out = h.enter(vm, left);
      // Whether it left through a straight line (no transfer, so no budget
      // test in L1): dos-loop.js uopChain runs L1 on from there.
      self.lineExit = reach ? !!self.arenaE.lineExit : !!h.st.lineExit;
      self.unguardAny(added);
      self.exit = { h: reach && self.arenaE.last && self.arenaE.last.h ? self.arenaE.last.h : h, gip: vm.get('gip') >>> 0 };
      self.stats.steps += left - out;
      self.stats.bails += h.st.bails - b0;
      h.steps = (h.steps || 0) + left - out;
      h.bails = (h.bails || 0) + h.st.bails - b0;
      // loopfn only: steps inside the loop function, and side exits into E1.
      h.fnSteps = (h.fnSteps || 0) + (h.st.fnSteps || 0) - f0;
      h.sides = (h.sides || 0) + (h.st.sides || 0) - x0;
      // Judged every judgeAfter entries. A loop that leaves after a few
      // iterations every time buys less than the round trip each entry costs,
      // and one that keeps bailing to the reference interpreter (a VGA
      // window, a straddle, an op the engine lacks) runs slower than L1: give
      // the head back to the compiler.
      //
      // THE BAIL RATE IS READ AS SOON AS IT MEANS ANYTHING, not at the 256th
      // entry. It is a ratio, and it is stable from the start: acme-sns.exe's
      // two heads sit at 22 bails per 1000 steps from their first entries and
      // the worst WINNER in the corpus (CLASH.EXE) is 1.17, so `minBailSteps`
      // of them is already a decided question. Waiting for `judgeAfter`
      // entries bought acme-sns 3.9M and 4.0M steps of running slowly before
      // either head was given back -- 17.9% of its dispatches, and its whole
      // x1.28. The short-entry test still waits, because that one is a
      // statement about how the GUEST uses the loop and a handful of entries
      // says nothing about it.
      if (h.steps >= self.minBailSteps && h.bails * self.bailEvery > h.steps) {
        self.demote(h, `bails ${h.bails} in ${h.steps}`);
      } else if (h.entries % self.judgeAfter === 0 && h.steps < self.minPerEntry * h.entries) {
        self.demote(h, 'short entries');
      }
      return out;
    };
  }

  // The first memory-destination instruction of the region whose address is a
  // constant and lands in its own bytes, as "ip->lin", or null.
  patchesItself(reg, covered) {
    const dv = new DataView(this.vm.mem.buffer);
    for (const k of reg.body) {
      const d = reg.nodes.get(k).d;
      const m = d.dst;
      if (!m || m.t !== 'm' || m.base >= 0 || (m.index !== undefined && m.index >= 0)) continue;
      const lin = (dv.getUint32(isa.REGFILE_SEGB + 4 * m.seg, true) + m.disp) >>> 0;
      const w = (m.w || d.w || 32) >> 3;
      for (const [from, to] of covered) {
        if (lin < to && lin + w > from) return `${d.ip.toString(16)}->${lin.toString(16)}`;
      }
    }
    return null;
  }

  // A program's bytes carry code bits only while it runs, so a store into
  // them ends the run (the guest may be rewriting the loop it is in) -- and
  // outside a run the bitmap is exactly what the compiled path alone would
  // have made it. Bits the program shares with compiled code stay theirs.
  //
  // This is for the clock. The cache's own self-modify handling -- repair
  // plans, the volatility count, the drop plus the shadow-return-stack reset
  // -- does not come out clock-identical along its different paths, so a
  // break that only the µop tier's bits caused, or a bit that outlived the
  // compiled code it would have shadowed, moved L1's dispatch count with no
  // program even entered (cw2.com: -1 over 44M).
  // One head, its image in the module: uop_guard sets the bits and keeps the
  // list (a count comes back); without an image, guardAll's array.
  guard(h) {
    if (!(h.img >= 0)) return this.guardAll([h]);
    const n = this.vm.exports.uop_guard(h.img);
    if (n) CODE_GEN.bump();
    return n;
  }

  unguardAny(added) {
    if (typeof added === 'number') { if (added) this.vm.exports.uop_unguard(); }
    else if (added.length) this.unguard(added);
  }

  // A chained run's bytes are every program it can reach.
  guardAll(hs) {
    const bits = this.cache.codeBits, added = [];
    for (const h of hs) for (const [from, to] of h.prog.covered) {
      for (let l = from; l < to; l++) {
        const m = 1 << (l & 7);
        if (!(bits[l >>> 3] & m)) { bits[l >>> 3] |= m; added.push(l); }
      }
    }
    if (added.length) CODE_GEN.bump();
    return added;
  }

  // Take the run's own bits down again, and leave a break only as the compiled
  // path would have seen it: none at all when every byte it hit was the
  // program's alone, otherwise narrowed to the compiled code's bytes. The
  // program itself is rebuilt at its next entry if its bytes changed.
  unguard(added) {
    const bits = this.cache.codeBits, ex = this.vm.exports;
    for (const l of added) bits[l >>> 3] &= ~(1 << (l & 7));
    if (!ex.get_smc()) return;
    const lo = ex.get_smclo() >>> 0, hi = ex.get_smchi() >>> 0;
    if (hi - lo > 4096) return;
    let a = -1, b = -1;
    for (let l = lo; l <= hi; l++) if ((bits[l >>> 3] >> (l & 7)) & 1) { if (a < 0) a = l; b = l; }
    if (a < 0) ex.set_smc(0);
    else { ex.set_smclo(a); ex.set_smchi(b); }
  }

  // Why this run did or did not end with a µop program, as the FIRST gate in
  // the install chain that stopped it. `declined` alone cannot answer this:
  // only heads that reached spinCollapsed/build are recorded there, so a run
  // that never finished a profile window, or never saw a block at minShare,
  // leaves it empty and looks identical to one that was never asked.
  //
  //   no-window    the run ended before the first window opened (sampleAfter)
  //   window-open  the run ended inside the first window
  //   no-samples   every window closed with zero samples: no slice ran out of
  //                budget in guest code (the time went to halts, host calls,
  //                or slices a program already covered)
  //   no-hot-head  samples, but no block reached minShare in any window
  //   declined     candidates reached the install chain and every one was
  //                refused (the reasons are in `declined`)
  //   dropped      heads installed, and all were later demoted or given up
  //   installed    at least one head still live at the end
  outcome() {
    if (this.heads.size) return 'installed';
    if (this.stats.installs) return 'dropped';
    if (this.stats.declined.length) return 'declined';
    if (this.phase === 'wait') return 'no-window';
    if (!this.windows) return 'window-open';
    if (this.stats.windowLog.every((w) => !w.samples)) return 'no-samples';
    return 'no-hot-head';
  }

  // Where chained runs left the arena, most frequent first, and what stands
  // at each exit: an installed head (the link was not taken: budget or SMC),
  // an instruction the µop tier has no form for (L1's, by design), or code a
  // program could be built at -- which is what linking cannot reach yet.
  exitCensus(top = 8) {
    const A = this.arenaE, mask = this.vm.exports.get_linmask() >>> 0;
    let total = 0;
    for (const n of A.exits.values()) total += n;
    const head = `early ${total} of ${total + A.dueExits}`;
    return [head, ...[...A.exits].sort((a, b) => b[1] - a[1]).slice(0, top).map(([k, n]) => {
      const [id, gip] = k.split(':').map(Number);
      const rec = A.progs[id], h = rec.h;
      let what;
      if (!h) what = 'orphan';
      else if (A.heads.has(`${rec.key}:${gip}`)) what = 'head';
      else {
        try {
          const reg = IR.discover((lin) => this.vm.mem[lin], envFromKey(h.key, mask), gip, { benign: this.cache.benign });
          what = !reg.body.size ? `unsupported ${reg.nodes.get(reg.headKey).unsupported}` : reg.cyclic ? 'loop' : `line ${reg.body.size}i`;
        } catch (e) { what = `? ${String(e.message).slice(0, 30)}`; }
      }
      return `${(100 * n / total).toFixed(1)}% ${h ? h.hk : id}->${gip} ${what}`;
    })];
  }

  report() {
    const log = this.stats.windowLog;
    return { phase: this.phase, outcome: this.outcome(), windows: this.windows, engine: this.engine, landed: this.stats.landed || 0, compileErrors: (this.stats.compileErrors || []).slice(0, 3),
      bestShare: log.reduce((m, w) => Math.max(m, w.best), 0), samples: log.reduce((s, w) => s + w.samples, 0),
      coldSteps: this.coldSteps, coldLeft: [...this.cold.values()].map((c) => ({ head: c.hk, insns: c.insns, est: Math.round(c.est), window: c.window })),
      heads: [...this.heads.values()].map((h) => ({ head: h.hk, share: h.share, window: h.window, coldEst: h.coldEst !== undefined ? Math.round(h.coldEst) : undefined, coldWindow: h.coldWindow, builds: h.builds || 0, buildMs: Math.round(h.buildMs || 0), rebuilds: h.rebuilds, entries: h.entries || 0, steps: h.steps || 0, bails: h.bails || 0, sides: h.sides || 0, fnSteps: h.fnSteps || 0, shape: h.shape,
      bailAt: [...(h.st.bailAt || [])].sort((a, b) => b[1] - a[1]).slice(0, 3)
        .map(([bid, n]) => `${n}x B${bid} ${h.st.prog.blocks[bid].kind} ${h.st.low.blocks.get(bid).why || 'native'}`),
      // loopfn: the blocks its side exits continue at in E1 (kind@ip).
      sideAt: [...(h.st.sideAt || [])].sort((a, b) => b[1] - a[1]).slice(0, 3)
        .map(([bid, n]) => { const b = h.st.prog && h.st.prog.blocks[bid]; return `${n}x B${bid} ${b ? `${b.kind}@${(b.ip >>> 0).toString(16)}` : '?'}`; }) })),
      chains: this.arenaE ? this.arenaE.chains : 0, exitsAt: this.arenaE ? this.exitCensus() : [], arenaBytes: this.arenaE ? this.arenaE.at - this.arenaE.progs[0]?.codeFrom || 0 : 0,
      loopfnCost: this.engine === 'loopfn' ? { ...W.loopfnCost } : undefined,
      passMs: this.passMs ? Object.fromEntries([...this.passMs].map(([k, v]) => [k, Math.round(v)])) : undefined,
      ...this.stats };
  }
}

module.exports = { UopLive };
