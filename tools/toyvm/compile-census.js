'use strict';
// Why the cached-code compiler keeps compiling (dos-app-run.js --compile-census).
//
// Every cached compile (CodeCache.entryFor) is noted with what its blocks were
// before it: already held by a LIVE program (a duplicate decode), decoded in
// this arena epoch but since dropped (invalidation), decoded in an earlier
// epoch (lost to an arena recycle), or never decoded (cold). Words are
// attributed per block from the program's arena layout. Off unless a caller
// sets `cache.census`; nothing in the hot path asks for it otherwise.

class CompileCensus {
  constructor() {
    this.on = false;          // counting starts when the caller says so (window)
    this.epoch = 0;
    this.seen = new Map();    // key -> Map(block ip -> epoch last decoded)
    this.cls = { live: [0, 0], deadSameEpoch: [0, 0], prevEpoch: [0, 0], cold: [0, 0] };  // [blocks, words]
    this.compiles = 0;
    this.words = 0;
    this.entryCls = { live: 0, deadSameEpoch: 0, prevEpoch: 0, cold: 0 };
    this.sizes = [];           // words per compile
    this.entries = new Map();  // key:ip -> [compiles, words]
    this.drops = 0; this.droppedWords = 0;
    this.resets = 0;
    this.perEpoch = [];        // { compiles, words, uniqueBlocks }
    this.epochUnique = new Set();
    this.epochCompiles = 0; this.epochWords = 0;
  }

  // Before the program is published: `idx` is the key's live block index.
  note(prog, key, ip, idx) {
    const addrs = [...prog.blocks].sort((a, b) => a[1] - b[1]);
    const end = prog.arenaBase + prog.words.length * 4;
    let seen = this.seen.get(key);
    if (!seen) this.seen.set(key, seen = new Map());
    const clsOf = (bip) => {
      if (idx && idx.get(bip) !== undefined && idx.get(bip).blocks.has(bip)) return 'live';
      const e = seen.get(bip);
      if (e === undefined) return 'cold';
      return e === this.epoch ? 'deadSameEpoch' : 'prevEpoch';
    };
    if (this.on) {
      this.compiles++;
      this.words += prog.words.length;
      this.epochCompiles++; this.epochWords += prog.words.length;
      this.sizes.push(prog.words.length);
      this.entryCls[clsOf(ip >>> 0)]++;
      const ek = `${key}:${(ip >>> 0).toString(16)}`;
      const e = this.entries.get(ek) || [0, 0];
      e[0]++; e[1] += prog.words.length;
      this.entries.set(ek, e);
      for (let i = 0; i < addrs.length; i++) {
        const [bip, a] = addrs[i];
        const w = ((i + 1 < addrs.length ? addrs[i + 1][1] : end) - a) >> 2;
        const c = this.cls[clsOf(bip)];
        c[0]++; c[1] += w;
        this.epochUnique.add(`${key}:${bip}`);
      }
    }
    for (const [bip] of addrs) seen.set(bip, this.epoch);
  }

  drop(prog) {
    if (!this.on) return;
    this.drops++;
    this.droppedWords += prog.words ? prog.words.length : 0;
  }

  reset() {
    if (this.on) {
      this.resets++;
      this.perEpoch.push({ compiles: this.epochCompiles, words: this.epochWords, uniqueBlocks: this.epochUnique.size });
    }
    this.epoch++;
    this.epochUnique = new Set();
    this.epochCompiles = 0; this.epochWords = 0;
  }

  report() {
    const sizes = [...this.sizes].sort((a, b) => a - b);
    const q = (f) => sizes.length ? sizes[Math.min(sizes.length - 1, Math.floor(f * sizes.length))] : 0;
    const top = [...this.entries].sort((a, b) => b[1][1] - a[1][1]).slice(0, 25)
      .map(([k, [n, w]]) => ({ entry: k, compiles: n, words: w }));
    return {
      compiles: this.compiles, words: this.words, resets: this.resets,
      blocksByPriorState: this.cls, entryByPriorState: this.entryCls,
      wordsPerCompile: { p10: q(0.1), p50: q(0.5), p90: q(0.9), p99: q(0.99), max: sizes[sizes.length - 1] || 0 },
      distinctEntries: this.entries.size,
      drops: this.drops, droppedWords: this.droppedWords,
      perEpoch: this.perEpoch,
      topEntries: top,
    };
  }
}

module.exports = { CompileCensus };
