'use strict';
// Memory SHA only. This cache grants no qualification authority. A hit requires
// an exact comparison of EVERY byte, including zero bytes, against a private
// copy from the previous complete SHA. No dirty hints or probabilistic hashes.
var PerfMemoryShaExactCache = (function () {
  function create(memory, reader, options) {
    function check(v, m) { if (!v) throw Error('exact-memory-sha-cache: ' + m); }
    check(memory instanceof WebAssembly.Memory, 'actual memory required');
    check(reader && typeof reader.fullHex === 'function', 'complete SHA reader required');
    const shared = typeof SharedArrayBuffer !== 'undefined' && memory.buffer instanceof SharedArrayBuffer;
    check(!shared || options?.quiescent === true, 'shared memory requires quiescent writers');
    let copy = null, digest = null, calls = 0, hashes = 0, comparedBytes = 0;
    function fullHex() {
      // Reacquire views after grow; a changed size always requires a new SHA.
      const live = new Uint8Array(memory.buffer), size = live.byteLength;
      let changed = !copy || copy.byteLength !== size;
      if (!changed) {
        const words = new Uint32Array(live.buffer, 0, Math.floor(size / 4));
        const saved = new Uint32Array(copy.buffer, 0, words.length);
        let diff = 0;
        // Never stop at the first difference. All bytes are observed even on
        // a miss. The subsequent SHA and copy run on this same synchronous
        // stack, with the replay's sole writer parked throughout.
        for (let i = 0; i < words.length; i++) diff |= words[i] ^ saved[i];
        for (let i = words.length * 4; i < size; i++) diff |= live[i] ^ copy[i];
        comparedBytes += size;
        changed = diff !== 0;
      }
      if (changed) {
        const next = reader.fullHex();
        check(typeof next === 'string' && /^[a-f0-9]{64}$/.test(next), 'SHA-256 digest required');
        // Publish the cache only after the underlying full hash succeeds.
        const saved = copy && copy.byteLength === size ? copy : new Uint8Array(size);
        saved.set(live);
        copy = saved; digest = next; hashes++;
      }
      calls++;
      return digest;
    }
    return Object.freeze({fullHex,
      statistics: () => Object.freeze({calls, fullHashes: hashes, comparedBytes}),
      provenance: Object.freeze({implementation:'exact-full-byte-comparison-cache-v1',
        coverage:'complete SHA or exact full-byte comparison on every invocation; private copy; quiescent writers'})});
  }
  return Object.freeze({create});
})();
if (typeof module !== 'undefined' && module.exports) module.exports = PerfMemoryShaExactCache;
