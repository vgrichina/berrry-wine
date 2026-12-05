'use strict';

// Return the first unequal byte in [start,end), or end. Short gaps stay on
// the byte path. Long equal spans use native comparisons, bounded to 4 KiB
// so separated writes cannot cause repeated scans of a whole 64 KiB chunk.
module.exports = function firstDifference(mem, shadow, start, end) {
  while (start < end) {
    const shortEnd = Math.min(end, start + 32);
    for (; start < shortEnd; start++) if (mem[start] !== shadow[start]) return start;
    const limit = Math.min(end, start + 4096);
    if (start === limit) return end;
    if (mem.compare(shadow, start, limit, start, limit) === 0) {
      start = limit;
      continue;
    }
    // At least one byte differs. Prefix equality is monotonic even when
    // values alternate, aliases overlap, or the buffers were refreshed after
    // growth; comparison sign is deliberately ignored.
    let lo = start, hi = limit - 1;
    while (lo < hi) {
      const mid = lo + ((hi - lo) >>> 1);
      if (mem.compare(shadow, start, mid + 1, start, mid + 1) === 0) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
  return end;
};
