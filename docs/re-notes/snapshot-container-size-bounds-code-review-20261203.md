# Snapshot container size/count/offset review — 2026-12-03

One static emulator snapshot reliability review of `lib/snapshot/format.js` and
`test/test-snapshot-format.js`. No implementation or tracked test changes.
Run: `scratch/runs/20261203-snapshot-container-size-bounds-code-review/`.
Recovery: the recorded Git input commit plus `relevant-before.diff` (empty for
the pinned inputs), this note's commit/patch, and the retained authored controls.

The controls run with Node v20.20.2 and use no WebAssembly, game files, snapshot
restore, browser, replay, build, network, benchmark box, or workers. Each fixture
is capped at 16 MiB; actual fixtures are under 256 bytes and the largest authored
decoded payload is 8 KiB. This fixture cap is **not** an existing snapshot limit.
Fifteen authored controls pass. The maintained format test was read, not executed:
it creates WebAssembly memory and calls memory restore, outside this task's scope.

## Confirmed defects and exact offline counterexamples

1. **HOST blobs can overlap bytes outside their chunk** (`format.js:29–39`,
   especially line 37). The blob view is bounded by `buf.buffer.byteLength`, not
   the supplied Buffer's length. A 14-byte payload consisting of JSON length 2,
   `{}`, blob count 1, and blob length 3 contains no blob bytes. Encapsulated as
   a raw HOST chunk in a valid, hash-verified container, `readSnapshot` returns
   that 14-byte view, then `decodeHost` returns a three-byte blob `WEN` taken
   from the following `WEND` trailer. The control `verified raw HOST reads
   trailer bytes outside chunk` executes that exact sequence. A separate bounded
   backing-view control returns `XYZ` from outside the supplied subarray.
   This is a framing violation despite valid outer hashes. Session `splitHost`
   also passes a subarray into this decoder; no guest execution was attempted.
   Require every blob length to fit `buf.length - p` before creating/copying its
   view, and validate the JSON/count fields against the same view boundary.

2. **Decompression happens before enforcing the advertised output length**
   (`format.js:99–110`). An authored zlib stream expands to 8192 bytes while
   `rawLen` says 1. An observing wrapper calls the original `inflateSync`, records
   its returned output, and confirms that both verification modes produce all
   8192 bytes with options `{info:true}` before the length-mismatch exception.
   There is no `maxOutputLength`, safe-integer raw-length validation, per-chunk
   policy ceiling, or aggregate decoded-byte ceiling in this reader. The exact
   observed defect is allocation beyond the declared raw size before refusal;
   no large allocation or out-of-memory behavior was tested or claimed.
   Codec 1 also lacks an explicit output bound by inspection, but native zstd is
   unavailable on this host and was not tested. A future fix should validate
   supported sizes first and enforce a decoder output bound, preserving valid
   empty chunks; choose application limits from supported snapshots rather than
   adopting this review's fixture cap.

3. **Trailer termination is not exact** (`format.js:80–84`). Appending the
   14-byte string `damaged-suffix` after an otherwise valid DATA container is
   accepted with hashes enabled and disabled. A 12-byte `WSNP`, version 1,
   `WEND` input lacking all 32 digest bytes is accepted with `verify:false`;
   ordinary verification rejects it. A zero-blob HOST frame also silently ignores
   an authored six-byte suffix. Require complete trailer framing and EOF
   independently of hash verification; require complete HOST consumption.
   This concerns bytes after the container/inner HOST terminator. It is distinct
   from f80afd6's codec-2 unread compressed-input fix, whose refusal is preserved
   by a tiny control in this run.

4. **Duplicate singleton chunks are accepted without a cardinality decision**
   (`format.js:113`; session `readLoad` and `restoreFrom`). A verified authored
   file containing two META chunks with batches 1 and 2 returns both; the same
   `.find(c => c.tag === 'META')` expression used by session selects batch 1.
   The reader does not reject the conflicting duplicate. This establishes the
   duplicate-container acceptance, not successful session restore. Static caller
   inspection finds first-match selection for META/MEMM/GLOB/DIGS, while registry
   HOST restoration constructs a Map by ID (last duplicate wins). Reject duplicate
   singleton tags and duplicate identities at an appropriate schema-validation
   boundary before restoration. The format API also intentionally supports
   generic DATA chunks, as its maintained test shows; do not make every generic
   `readSnapshot` call require all session chunks without defining that contract.

## Bounds that do refuse, and limits of the arithmetic claim

The reader has no chunk-table offsets: it advances a single cursor through
headers, IDs, lengths, hashes, and stored payloads. Normal outer payload intervals
cannot overlap through a negative offset or 32-bit wrap. `idLen` is a u32;
`p += idLen` is Number addition, not a bitwise coercion. Setting it to
`0xffffffff` in a tiny file yields a built-in RangeError on a subsequent fixed
field read. Strings/subarrays clamp at Buffer boundaries, whereas u32 field
reads throw. These are inconsistent diagnostics, not demonstrated acceptance.

Raw/stored lengths are `lo + hi * 2**32` Numbers. Values above `2**53 - 1` can
lose precision; `(lo,hi)=(0xffffffff,0xffffffff)` rounds to `2**64` on this host.
They do not wrap to a small positive integer. The stored-range check
`p + storedLen > buf.length` rejects the authored huge-u32/u64 declarations
before decoding. Controls cover `(0xffffffff,0)`, `(0,0x200000)`, and both words
maximal. No executable small-fixture offset-wrap acceptance was found; do not
claim one merely because a field is nominally u64. Explicit safe-integer and
remaining-length validation would still make the intended contract clearer.

Raw chunks must match their declared raw size even with hashes disabled. Blob
counts and chunk counts have no explicit policy ceiling. A HOST count
`0xffffffff` with no entries immediately throws on the next u32 read; it does
not allocate a count-sized array up front. Actual zero-length blobs still each
require a four-byte length entry. Outer chunks similarly require framing bytes;
no standalone count-driven oversized allocation was demonstrated.

The whole file is loaded by `fs.readFileSync` before parsing; no file-size policy
is enforced here. Node's reported Buffer `MAX_LENGTH` is 4294967296 on this host,
an implementation limit, not a maintained WASNAP budget. No oversized file was
authored or read. There is no established application maximum in the reviewed
format/session paths, so this review does not assert an arbitrary valid maximum
for game snapshots or a demonstrated whole-file allocation failure.

An empty generic container is accepted. Missing session chunks subsequently fail
through caller dereferences or registry missing-part checks; format does not
preflight the mandatory session set. In `restoreFrom`, DIGS is dereferenced after
memory/host restoration, and HOST missing-part checks occur in registry restore.
This is a static preflight gap; partial restore was not executed or claimed.
Outer hashes authenticate bytes, not schema cardinality, inner blob bounds, or
an expected mandatory set.

## Maintained test coverage and proposed follow-up

`test/test-snapshot-format.js` covers small memory/host round trips, portable
codec 2, raw codec 0, conditional native codec 1, codec-2 consumed-length refusal,
corrupt compression/hash/trailer digest, wrong raw/stored lengths, truncation,
unknown codec, and wrong version. It does not cover the HOST boundary overlap,
output-bound enforcement before allocation, exact EOF, truncated trailer with
verification disabled, duplicate singleton/part identity, complete HOST
consumption, or mandatory session preflight. Those are useful future focused
tests; no tests were added to Git by this task.

Start a future implementation task with the HOST remaining-length check and its
14-byte counterexample, then define and enforce decompression and container
limits. Keep the existing codec-2 consumed-input regression check. Handle session
cardinality before any restore mutation. This review changes no behavior.

## Evidence and scope

`controls.cjs` is the exact executable offline reproduction; run it from any
working directory with `node scratch/runs/20261203-snapshot-container-size-bounds-code-review/controls.cjs`
in the recorded checkout. `controls.json` records all fifteen controls, including
the observed inflate options and output length. Every fixture is retained in the
run. The input manifest records before/read/after SHA-256 and sizes; the final
artifact manifest records relative paths, byte sizes, SHA-256 and containment.
The initial and final Git status and relevant binary diffs distinguish the
reviewed clean inputs from extensive pre-existing foreign WIP. This task edits
only this note, its ignored run, and append-only ownership/release board lines;
foreign edits remain with their owners. No independent concurrency stability or
real snapshot restore claim is made. Evidence is below 10 MB and free disk was
checked above 6 GB. No box was created: ID/state/expiry/create/delete/stop receipt
are all null. `result.json` is written last after publication and artifact checks.
