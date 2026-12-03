# BG2 retained FULL replay divergence: static diagnosis, 2026-12-03

**Cause UNKNOWN; no demonstrated BG2 source defect or safe targeted fix.**
The smallest missing discriminator is the set of memory pages that differ
between original recording and strict replay at HASH. The retained capsule
has whole-memory hashes, but no original END page hashes or final-memory
bytes. Its stream cannot supply the omitted original Wasm stores.

Evidence: `scratch/runs/20261203-bg2-replay-memory-divergence-static-diagnosis/`.
Predecessor: [gameplay capsule](bg2-current-party-gameplay-capsule-20261203.md),
including its `result.json`, `RECOVERY.md`, `capsule-recipe.json`, actual
controllers and `proof-end.log`. This is original-game emulator compatibility
work. This task performed static parsing and small authored JS format controls;
no emulator, browser, Wasm, replay, recording, timing or Boat execution.

## Demonstrated stream facts

`inspect.cjs` uses a 64 KiB read cache and skips snapshot/payload bytes. It
read 13,741,016 bytes from the 139,351,500-byte WARP, with a 32 MiB read cap.
The snapshot module was parsed as data; Wasm execution entrypoints were guarded.
The WARP's complete SHA256 remains the predecessor's recorded identity
`c95b574d5183ef1acc00cae8bd060efe70ee5dfedf1efa7655f17000157bfd9a`;
this bounded pass did not rehash all its bytes.

- One 512 MiB memory, six SNAP instances, 30,736 snapshot pages, 1001 MARKs,
  408,255 export calls and 150,159 import calls. Counts match the retained
  recorder report. There are no SIMD-signature exports bypassing its wrapper;
  the module imports 310 functions and one memory.
- **Zero `guest_alloc`, `guest_map_alloc` or `guest_to_wasm` crossings.**
  `mappedAllocations` is zero. Actual export coverage stayed at four 64 KiB
  chunks: `[0,131072)`, `[128843776,128909312)` and
  `[133955584,134021120)`. These are inspected capture offsets, not portable
  region constants. Enabling allocation tracking did not widen this window.
- All 126 MEM events (366 runs, 187,878 bytes) occur inside imports:
  `fs_read_file_result` 104, `release_semaphore` 10, `wait_single` 10 and
  `fs_seek_result` 2. There are **no top-level MEM events**, including after
  the final MARK. Last MEM is event 1117106 in batch 15771's file read.
- HASH is event **1117966**, starting at stream word **34837840**. Reading
  its two digest words leaves the cursor at **34837843**, exactly the error
  message's word. That word contains the following **GHASH tag**, not a
  memory location. GHASH is event 1117967; END is 1117968 at word34837874,
  followed by exact EOF. No causal guest/linear-memory range follows from
  these stream offsets.
- Recorded HASH is `90eabc53:480b64be`; the retained maintained FULL failure
  is `604e0383:8b9e0894`. The raw original boundary ledger has the same
  recorded hash at 15772 and 4323 mutable globals per instance. The earlier
  proof reports all mutable globals matching; this task did not rerun it.

## What the maintained sources cover

All ten inspected source files match their capture-time admitted SHA256s
(`static-inspection.json:sourcePins`), including recorder, replayer, scan
worker, CLI wiring, filesystem, host imports/audio and export source.

`tools/wasm-replay/record.js:99` rounds bounded exports outward to 64 KiB;
`:158` expands coverage only after observed allocator and mapping endpoints.
It does not seed allocations inherited from SNAP, guest-internal allocations,
or writes through retained host views. None of those is proven causal here.
At `:458`, exports emit pending differences before entry and absorb stores
after return. A bounded export does not establish equality outside its range.

CLI wiring at `test/run.js:5533` selected `syncExports=ranges`,
`syncImports=impure`, no import scan ranges and enabled probes. Thus impure
imports scan the full memory. At recorder `:408`, imports absorb before entry
and emit afterward. File reads additionally establish a full nested-export
probe context (`:438`, `:469`); the stream confirms 208 `guest_write32`,
208 `get_image_base` and 104 `invalidate_code_range` calls nested in file
reads. This is coverage evidence, not proof their final memory reproduced.
Host-to-host delegation bypasses duplicate recording through `inHost`; export
entry clears it so actual nested Wasm imports can be recorded. No particular
missing crossing is demonstrated by this inspection.

The pure list is sampled, not exhaustively checked: 243 probes across 24
observed pure imports, 147,351 unprobed calls, no promoted writer. Therefore
an empty `promotedWriters` cannot prove every pure invocation was read-only.
One specific source concern was checked against actual arguments:
`gdi_surface_create` has a 32bpp window initialization write at
`lib/host-imports.js:3375`, despite its pure-list membership. All 1029 calls
here instead use id2097156/16bpp (515/514 alternate DIB pointers), ruling out
that branch for this window. All 343 `gpu_gl_call` opcodes are `0x20008`,
whose cooperative host path returns zero (`:2457`). These observations do
not license an unrelated purity fix or rule out all other host writes.

At recorder `:556`, final MARK precedes the boundary observer's export calls;
`:576` then performs a full `scan(true)`, computes HASH, emits GHASH and END.
The seven observer getter bodies in `src/13-exports.wat:2610`, `:2669` and
`:2690` read globals. The actual tail agrees with this ordering. An empty
final MEM delta means the recorder found memory equal to its shadow; it does
**not** mean replay memory equaled either. Earlier absorbs can hide that
distinction. This does not repeat or reinterpret the first checker mistake.

The replayer applies MEM's explicit byte `off/len` (`replay-core.js:158`),
executes named exports and checks results, and checks each import's identity,
instance and arguments (`:285`). It substitutes recorded import returns and
pumps nested events; the original JS host body does not execute. FULL hashes
every memory word at `:215`, before GHASH or END. Thus the retained rejection
is an actual FULL memory comparison failure, despite structurally complete
END/EOF. No hash collision or performance explanation is asserted.

## Exact next observation (proposed, unexecuted)

A future separately authorized bounded capture should use the capsule's same
earned snapshot, ordinary five-waypoint input sequence, clock, window and
scan policy, adding the maintained `--replay-page-hashes` observation only.
First require the ordinary current build and unmodified snapshot compatibility
checks; refuse any mismatch. The recorder's `record.js:609` writes original
4 KiB page hashes to `.pages` and nonzero final pages to `.final` at END.
Reserve space for those artifacts and retain their unique evidence.

Then strict FULL replay with those matching page hashes and the existing
`onBadPages` observer (`replay-core.js:220`) can retain differing page indexes
and bounded bytes from both sides. Preserve rejection, no timing or queue.
If the failure does not recur, report non-reproduction; those new pages cannot
be assigned retroactively to the old WARP. If it recurs, map the measured
pages through that exact build's region facts and inspect their last writer
and scan/absorb boundary. Pages outside export coverage versus a write inside
a supposedly pure invocation become testable alternatives. Page-level hash
comparison is localization, not a byte-equality acceptance replacement.

Only after that observation should a specific export coverage expansion,
full nested-import scan, purity correction or other recorder fix be selected.
No speculative source change or passing perf recipe is published here.

Validation: exact format/count/tail assertions passed; 13 small authored
MEM padding/offset/HASH-cursor and shadow-distinction controls passed. They
are format/model checks, not a reproduction of the BG2 cause. Two local
harness errors (CommonJS `exports` binding and an authored cursor expectation)
were corrected and disclosed in evidence. No production code/test change or
build execution was needed. Disk stayed above 6 GiB at observations. Box
ID/state/expiry/create/delete/stop receipt are all null.
