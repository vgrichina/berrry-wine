'use strict';
// Machine.xmsAlloc's 4K-aligned path (a low-water mark instead of sorting
// every live page, fix 33) must hand out exactly what the sorted first fit
// (xmsAllocSorted) would: random interleavings of VCPI pages (vcpi.js
// allocPage/DE05), XMS blocks (AH=09h/0Ah) and EMS homes (16K, 4K-aligned)
// against the same machine, each request answered both ways.
const assert = require('node:assert/strict');
const { Machine } = require('../tools/toyvm/dos');
const isa = require('../tools/toyvm/isa');

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 2 ** 32; };
}

function run(seed, sabotage) {
  const m = new Machine(new Uint8Array(isa.GUEST_RAM_SIZE));
  const rand = rng(seed);
  const pages = [], blocks = [], homes = [];
  let h = 1, checked = 0;
  const both = (kb, align) => {
    const want = m.xmsAllocSorted(kb, align);
    const got = m.xmsAlloc(kb, align);
    assert.equal(got, want, `seed ${seed}: xmsAlloc(${kb}, ${align}) ${got.toString(16)} vs ${want.toString(16)}`);
    checked++;
    return got;
  };
  for (let step = 0; step < 3000; step++) {
    const x = rand();
    if (x < 0.55) {
      const base = both(4, 4096);
      if (base >= 0) { m.vcpiPages.add(base); pages.push(base); }
    } else if (x < 0.7 && pages.length) {
      const [p] = pages.splice(Math.floor(rand() * pages.length), 1);
      m.vcpiPages.delete(p);
      if (!sabotage) m.xmsGen = (m.xmsGen | 0) + 1;
    } else if (x < 0.78) {
      const kb = 1 + Math.floor(rand() * 40);
      const base = both(kb, 1);
      if (base >= 0) { m.xmsBlocks.set(h, { kb, base, locks: 0 }); blocks.push(h++); }
    } else if (x < 0.84 && blocks.length) {
      const [b] = blocks.splice(Math.floor(rand() * blocks.length), 1);
      m.xmsBlocks.delete(b);
      if (!sabotage) m.xmsGen = (m.xmsGen | 0) + 1;
    } else if (x < 0.93) {
      const base = both(16, 4096);
      if (base >= 0) { const k = `9:${h++}`; m.emsHomes.set(k, { base, kb: 16 }); homes.push(k); }
    } else if (homes.length) {
      const [k] = homes.splice(Math.floor(rand() * homes.length), 1);
      m.emsHomes.delete(k);
      if (!sabotage) m.xmsGen = (m.xmsGen | 0) + 1;
    }
  }
  return checked;
}

let n = 0;
for (let seed = 1; seed <= 20; seed++) n += run(seed, false);
// The test of the test: a free that forgets to drop the mark must show.
assert.throws(() => { for (let seed = 1; seed <= 20; seed++) run(seed, true); }, /xmsAlloc/);
console.log(`PASS xmsAlloc page fit = sorted first fit: ${n} requests over 20 seeds; a stale mark is caught`);
