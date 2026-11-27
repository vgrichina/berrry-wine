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
//           END
// Values: i32/f32 one word (f32 as bits), i64/f64 two words lo,hi, v128 four.
// Keep this file and replay-host.c's #defines in step (WARP_VERSION).
var WarpLog = {
  MAGIC: 0x50524157, // 'WARP'
  VERSION: 1,
  HEADER_WORDS: 8,
  T_MEM: 1, T_XCALL: 2, T_XRET: 3, T_XTHROW: 4,
  T_ICALL: 5, T_IRET: 6, T_ITHROW: 7, T_MARK: 8, T_HASH: 9, T_END: 10, T_SNAP: 11, T_INST: 12,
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
  fnvBytes: function (b) {
    var h = 0x811c9dc5 | 0;
    for (var i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 0x01000193);
    return h >>> 0;
  },
};
if (typeof module !== 'undefined') module.exports = WarpLog;
