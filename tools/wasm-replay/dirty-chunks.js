'use strict';

// Visit exactly the differing chunks in [lo, hi), in ascending order. Clean
// groups need one native equality check rather than sixteen JS/native calls.
// An unequal group is checked chunk by chunk; no chunk is trusted or omitted.
// Keep groups small so dense changes add at most one comparison per 16 chunks.
module.exports = function dirtyChunks(mem, shadow, chunk, lo, hi, visit) {
  for (let first = lo; first < hi; first += 16) {
    const last = Math.min(hi, first + 16);
    const start = first * chunk, end = last * chunk;
    if (mem.compare(shadow, start, end, start, end) === 0) continue;
    if (last === first + 1) { visit(first); continue; }
    for (let c = first; c < last; c++) {
      const off = c * chunk;
      if (mem.compare(shadow, off, off + chunk, off, off + chunk) !== 0) visit(c);
    }
  }
};
