# Canonical recordings and the current import ABI

Investigation: `canonical-perf-current-import-binding-repair-20261206T060853`
(T-797f7d86). This is an offline compatibility result, with no CPU measurement,
game execution, optimization variant or benchmark box.

## Exact cause

The six frozen captures in `tools/canonical-cpu-gate.json` have exactly one
different import descriptor from current base module
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
Its snapshot twin, derived in memory without saving another module, is
`aeb03b5df80acbab0260348b407a91ee3abb157fe1d3d07067bf3cbce6466dfb`.

| Field | All six recordings | Current module |
|---|---|---|
| Import ordinal, zero based | 104 | 104 |
| Function index | 104 | 104 |
| Module / name | `host` / `heap_oom_trace` | Same |
| Kind | 0, function | Same |
| Type index | 1 | 3 |
| Signature | `(i32, i32) -> ()` | `(i32, i32, i32, i32) -> ()` |
| Total imports | 314 (313 functions, one memory) | Same |

The raw descriptor changes from
`04686f73740e686561705f6f6f6d5f74726163650001` to
`04686f73740e686561705f6f6f6d5f74726163650003`.
No import was renamed, inserted, removed or reordered. Type section 1 is
identical: the new signature reuses an existing type. This is a real signature
change, not an unstable compiler type-number assignment.

Commit `d37a6b75d999421c277d20cdad54f8479a8c2251` (2026-12-05
22:17:39 UTC) introduces the change in `src/01-header.wat`. It passes
`guest` and `branch` to the opt-in VM rejection diagnostic in
`src/10-helpers.wat` and `lib/host-imports.js`, and updates the generated host
signature manifest. The same change adds the mutable
`virtual_rejection_trace_budget` global, the setter export and rejection
helper. The additional parameters are consumed by the diagnostic; they are
not a mistaken generated signature. Default-off tracing does not remove its
declarations from the compiled module.

This compares the actual retained D9 module bytes. A separate provenance
freshness check reported `compiler input changed: src/09a-handlers.wat` in
the concurrently edited shared tree. D9 is not asserted to be a fresh build
of those later edits; a future recording must first establish fresh matching
build provenance. This worker changed no maintained code and did not rebuild
another worker's in-progress source.

All six comparisons also differ in non-code sections 3 (function type
declarations), 6 (globals) and 7 (exports). Their snapshot modules have 4,411
mutable globals per instance; the current snapshot twin has 4,412. Other
non-code sections, including type, table, elements, data and region-layout
custom section, match. Restoring just the two-argument import would therefore
not establish replay compatibility. No build or recorder defect was found;
the strict qualifier correctly refuses these modules. Removing diagnostics
or rewriting historical state to get past this check is not a repair.

## Narrow reuse and feasibility checks

The six canonical recipe and module SHA-256 bindings were checked against
the frozen manifest. The maintained qualifier was invoked against each exact
module and the current twin; all six still refuse section 2. Existing Heroes
III recipe locations were inspected narrowly: the canonical completed window
is incompatible, the main retained recipe is older, and
`heroes3-priority-adventure-reward-20261205/blocker.json` explicitly describes
an incomplete original recording. No current-compatible completed recording
was established in these locations; this was not a corpus-wide census.

The recent Heroes III S8055 army-transfer checkpoint was independently read
with the SHA-verified Node 24.18.1 binary and native zstd. All 23 chunks and
the trailer verify. It contains full 512 MiB memory, 45 instances with 4,410
globals each, and 19 host parts. Its module SHA is
`a3fcf80caa8229a279b3db2090a9f7782c87840c82d77c6928a5509b69b3ccba`,
not D9. The session's module-SHA check rejects that substitution before
restore. An exact historical restore would produce another historical-ABI
recording, not a current-build recording.

That checkpoint also demonstrates a concrete disk constraint. Its 25,167
nonzero 4 KiB pages require at least `25167 * 4100 = 103184700` raw WARP
bytes. Its globals require at least `45 * 4410 * 12 = 2381400` more bytes:
**105,566,100 bytes before any window events or framing**. This follows the
recorder's existing sparse-page and typed-global format, without writing a
raw recording. The sampled free space was about 1.566 GB, leaving about
66 MB above the owner's 1.5 GB floor. Even this historical initial state does
not fit. This lower bound is not a prediction of a future current checkpoint's
size, and segmentation does not compress these bytes.

## Sound repair recipe

1. Keep the existing six captures and manifest unchanged. Recover their exact
   recorded modules for historical retiming only; never claim that retiming
   measures the current build.
2. Select **one** already-playable game with a genuine checkpoint whose saved
   module SHA equals the chosen fresh build and whose execution fingerprint,
   complete memory, all instance globals and host schema match. Heroes III
   remains the preferred game, but S8055 is not such a checkpoint for D9.
   If none is available, obtaining a fresh checkpoint on that build is a
   prerequisite; this task did not authorize substituting a new boot route
   for the requested exact restore. Preserve actual build facts, source
   commit and relevant binary diff. Retain the exact derived snapshot twin.
3. Before any fixture or original restore, compute the chosen checkpoint's
   initial raw WARP bound from its verified MEMM and GLOB chunks. Admit only
   with the 1.5 GB floor **plus** that bound, a bounded window/event allowance,
   checkpoint/output allowance and concurrent-write margin. For the inspected
   historical state, 1,605,566,100 free bytes is only the initial-state lower
   bound, not a sufficient admission threshold. Do not allocate a large raw
   WARP in the presently available headroom.
4. Pin the explicit Node 24 binary and zstd support, fresh runtime/media and
   compiler dependencies. Await a harmless fixture to completion. Use the
   weighted emulator slots and a 300-second admission limit; Heroes III has
   priority. Restore the original once, with its exact flags and matching
   module, and record a bounded useful window from the restored batch via
   `--replay-record=PATH --replay-window=B:E --replay-sync=heavy`.
   Advance at most five total steps per request with a 55-second ACK limit;
   UNKNOWN closes that scope without retry. Keep full hashing, complete
   512 MiB memory and every mutable global at both endpoints.
5. Require a completed WARP ending in END, all segment hashes and original
   capture boundaries, actual positive guest-time and presentation counters,
   and strict native V8 **and** SpiderMonkey replay with matching crossings,
   all-global endpoints and FULL memory endpoints. Create a new recipe with
   its own identity and evidence; never update frozen hashes to admit it.
   A single new recipe is a new one-game baseline, not a replacement for the
   immutable six-game gate. A future complete suite needs a separately
   versioned manifest and baseline.
6. Only after a complete useful CPU batch exists should quiet-box timing be
   considered. No historical speedup follows from a new recording.

The evidence directory contains the descriptor parser and executable
assertions, all six section digest comparisons, strict refusal checks, the
introducing Git patch, current input pins and relevant source diff. No
capture bytes, hashes, import/global indices or endpoint checks were changed.
