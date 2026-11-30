// log-format.js -- the wasm-replay log: tags and header layout, shared by the
// node recorder, the JS replayer (node/d8/sm/jsc) and replay-host.c.
//
//   tl;dr  a little-endian u32 stream
//   header  MAGIC VERSION pagesInit pagesMax nFuncImports nExports wasmLen wasmFnv
//   events  MEM   nRuns {off len bytes..pad4}*   host-visible bytes to set NOW
//           XCALL exportIdx inst args..          host calls an export of instance inst
//           XRET  results..                      ...which returned this
//           XTHROW                               ...which threw (trap / JS error)
//           ICALL importIdx inst args..          instance inst calls an import
//           INST  inst                           instantiate the next instance (a thread)
//           IRET  results..                      ...which returned this
//           ITHROW                               ...which threw
//           MARK  kind value                     kind 1 = run.js batch start
//           SNAP  nInst nGlobals ({idx type value..}*nGlobals)*nInst
//                 nPages {pageIdx 1024 words}*
//                 start state for a mid-run window: instantiate nInst
//                 instances, zero memory, write the nonzero 4 KB pages, set
//                 each instance's exported mutable globals (__wrg<idx>,
//                 see gexport.js)
//           HASH  h1 h2                          memory hash at this point
//           GHASH nSpans {lo hi}* nGlobals {idx type}* nGetters {exportIdx}* h1 h2
//                 (v2) the guest-state hash at the same point: memory
//                 outside the emulator-private regions (spans = the byte
//                 ranges that ARE hashed), then per instance the getters'
//                 i32 results and the named globals' values, as words.
//                 `replay --hash=guest` checks this one instead of HASH,
//                 which is what lets a replay run under a different setting
//                 (--set=) or build (--cross-build) and still be checked.
//           END
// Values: i32/f32 one word (f32 as bits), i64/f64 two words lo,hi, v128 four.
// Keep this file and replay-host.c's #defines in step (WARP_VERSION).
var WarpLog = {
  MAGIC: 0x50524157, // 'WARP'
  VERSION: 2,
  // v1 logs (no GHASH) still replay; --hash=guest then refuses them
  MIN_VERSION: 1,
  HEADER_WORDS: 8,
  T_MEM: 1, T_XCALL: 2, T_XRET: 3, T_XTHROW: 4,
  T_ICALL: 5, T_IRET: 6, T_ITHROW: 7, T_MARK: 8, T_HASH: 9, T_END: 10, T_SNAP: 11, T_INST: 12, T_GHASH: 13,
  PAGE: 4096,
  MARK_BATCH: 1,
  // FNV-1a over 32-bit words plus a position-weighted sum; both mod 2^32.
  // Plain JS so it runs in every shell; replay-host.c computes the same.
  hashWords: function (u32, from, to) {
    var h1 = 0x811c9dc5 | 0, h2 = 0;
    for (var i = from; i < to; i++) {
      var w = u32[i];
      h1 = Math.imul(h1 ^ w, 0x01000193);
      h2 = (h2 + Math.imul(w, (i << 1) | 1)) | 0;
    }
    return [h1 >>> 0, h2 >>> 0];
  },
  // The GHASH hash: the same FNV-1a / weighted sum as hashWords, run over
  // the memory words of each span in order (weights by true word index), then
  // over `extra` (weights continue past the last memory word).
  hashSpans: function (u32, spans, extra) {
    var h1 = 0x811c9dc5 | 0, h2 = 0, s, i;
    for (s = 0; s < spans.length; s += 2) {
      for (i = spans[s] >>> 2; i < (spans[s + 1] >>> 2); i++) {
        var w = u32[i];
        h1 = Math.imul(h1 ^ w, 0x01000193);
        h2 = (h2 + Math.imul(w, (i << 1) | 1)) | 0;
      }
    }
    var base = u32.length;
    for (i = 0; i < extra.length; i++) {
      var x = extra[i] | 0;
      h1 = Math.imul(h1 ^ x, 0x01000193);
      h2 = (h2 + Math.imul(x, ((base + i) << 1) | 1)) | 0;
    }
    return [h1 >>> 0, h2 >>> 0];
  },
  // Byte spans [lo, hi) of a memory of `bytes` that are NOT in any of
  // `exclude` ([lo, hi) pairs), merged, 4-byte aligned (excluded ranges are
  // widened outward), as a flat [lo, hi, lo, hi, ...] list.
  spansOutside: function (bytes, exclude) {
    var ex = exclude.map(function (r) { return [r[0] & ~3, (r[1] + 3) & ~3]; })
      .sort(function (a, b) { return a[0] - b[0]; });
    var out = [], at = 0;
    for (var k = 0; k < ex.length; k++) {
      var lo = Math.max(0, Math.min(bytes, ex[k][0])), hi = Math.max(0, Math.min(bytes, ex[k][1]));
      if (lo > at) out.push(at, lo);
      if (hi > at) at = hi;
    }
    if (at < bytes) out.push(at, bytes);
    return out;
  },
  // A value of type t as the i32 words GHASH hashes (i64/f64: lo, hi).
  valueWords: function (t, v) {
    var b = new ArrayBuffer(8), d = new DataView(b);
    switch (t) {
      case 0x7f: return [v | 0];
      case 0x7d: d.setFloat32(0, v, true); return [d.getInt32(0, true)];
      case 0x7c: d.setFloat64(0, v, true); return [d.getInt32(0, true), d.getInt32(4, true)];
      case 0x7e: d.setBigInt64(0, BigInt(v), true); return [d.getInt32(0, true), d.getInt32(4, true)];
    }
    throw new Error('WarpLog.valueWords: type 0x' + t.toString(16));
  },
  fnvBytes: function (b) {
    var h = 0x811c9dc5 | 0;
    for (var i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 0x01000193);
    return h >>> 0;
  },
};
if (typeof module !== 'undefined') module.exports = WarpLog;
