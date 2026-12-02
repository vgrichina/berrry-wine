# Portable snapshot codec2 review — 2026-12-02

Reviewed commit `3e03159d459bc4ae91fff7c96bb5e84386142aad`, its exact
three-file diff, current `lib/snapshot/format.js`, session save/load integration,
and the perf-gate META reader. Evidence:
`scratch/runs/20261202-snapshot-deflate-codec-code-review/`.

**One P3 finding: codec2 accepts unread bytes inside its declared payload.**
At [`lib/snapshot/format.js:99`](../../lib/snapshot/format.js#L99),
`inflateSync(stored)` returns after the first zlib stream. The cursor already
advanced by the entire declared stored length at line 95. Lines 101–102 check
decoded length and decoded SHA, so neither catches an unused encoded suffix.
A damaged stored payload containing a complete stream followed by extra bytes
is accepted with default verification. No incorrect restored bytes were observed;
this is a corruption-detection gap, not an authentication requirement.

Exact reproduction: from the repo root, run
`node scratch/runs/20261202-snapshot-deflate-codec-code-review/review.cjs`.
It authors a 256-byte DATA chunk (`00` through `ff`), yielding 267 compressed
bytes on Node v20.20.2. It inserts `7f` after the zlib stream and changes only
storedLen from 267 to 268; the original raw length, chunk SHA and WEND SHA stay
unchanged. `readSnapshot()` succeeds and reports `stored: 268`, although
`inflateSync(payload, {info: true}).engine.bytesWritten` is 267. A second
14-byte zlib stream is likewise ignored (stored 281, consumed 267). Retained
fixtures: `baseline.wasnap`, `one-byte.wasnap`, `second-stream.wasnap`;
measurements are in `synthetic-results.json`. A raw-codec control with the same
extra declared byte fails its length check. Consider requiring codec2's consumed
input length to equal storedLen and adding these two focused regressions.

Other reviewed behavior and bounded coverage:

- Raw/stored lengths occupy separate low/high fields; parsing advances by
  storedLen, then checks decoded rawLen before SHA. No length swap found.
- Tag 0 remains raw, tag 1 remains zstd, tag 2 uses zlib-wrapped DEFLATE.
  Raw DEFLATE, gzip and unknown tags reject. The exact parent format module,
  loaded in memory from Git, reads current raw output and vice versa, and
  rejects codec2 explicitly. The Node 20 zstd-support diagnostic still fires.
- Every truncated prefix of the tiny container rejects with verification;
  every truncated prefix of its compressed stream rejects with verification
  both enabled and disabled. Decoded-length mismatches and selected payload,
  checksum, chunk-hash and trailer-hash changes reject.
- Empty, one-byte, zero-filled, patterned and UTF-8-id chunks round-trip.
  The existing format test also checks all 262,144 restored memory bytes,
  including skipped zero pages, after overwriting the destination, plus HOST
  blob restoration. It and the codec/registry and refusal-allowlist tests pass.
- Session saves still leave META/DIGS raw and request compression for state
  chunks. Load uses decoded chunk data. The separate perf-gate reader consumes
  raw META and skips other chunks by storedLen. No integration defect found.
- Bytes after WEND and an incomplete WEND hash with `verify: false` are
  accepted by both the parent and current readers. These predate codec2 and
  are excluded from this finding.

Twenty-one authored synthetic checks and three existing focused pure-JS tests
passed. Native zstd round-tripping was unavailable on this Node 20 host; no
claim is made for native zstd execution, multi-GiB lengths or real-game restore.
No implementation, tracked tests or TODOS changed. No builds, emulator/browser
runs, native engines, media, downloads, benchmarks or workers were used.
No box was created: box ID/state/expiry/stop receipt are all null.
