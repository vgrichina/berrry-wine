# LF2 hot DirectDraw copy: bounded branch observation — T-797f7d86 / T-cdda2617

No optimization was implemented or published. A five-batch read-only observation
identified a narrow horizontal-coordinate hypothesis, but the immutable replay
cannot admit a general code change under the maintained cross-build contract.
Production source and tests remain untouched. No speedup is claimed.

Evidence: `scratch/runs/lf2-directdraw-hot-copy-optimization-20261206T2154/`.
Guest-state inspection serves Windows 98 emulator rendering compatibility;
no Wine, game recording, native profile batch, worker or benchmark box was used.

## Observed conditions

The exact retained stock Rudolf-versus-Deep replay is
`scratch/runs/lf2-stock-ai-combat-replay-20261206T021019/combat.warp`,
268753280 bytes, SHA-256
`c25ddf04b3ec596a68c50464e695ae12eca4e41e692fcbfae5dcd370c94dfc1b`.
Its `.s1`, global endpoint sidecar and original recovery recipe remain unchanged.
The original base is transformed in memory with `prepareModuleBytes`, reproducing
snapshot twin `aeb03b5df80acbab0260348b407a91ee3abb157fe1d3d07067bf3cbce6466dfb`.

A JavaScript wrapper observes the existing `dx_trace` import before forwarding
it to the original strict replay callback. It reads memory and exported global
values, invokes no guest exports, and changes no module or guest state. Observation
is enabled only at batch marks 4756 through 4760, then disabled while the original
replay finishes. It aggregates all 1158 source-bearing Blt trace events:

| Calls | bpp src/dst | Source key | Destination key | Clipper attached | Aliased DIB | Stretch X/Y | Mirror | Selects range sampler by caller predicate |
|---:|---|---|---|---|---|---|---|---|
| 870 | 32/32 | none | no | no | no | no/no | none | no |
| 234 | 32/32 | single 0 | no | no | no | no/no | none | no |
| 36 | 32/32 | single 0 | no | no | no | no/no | horizontal | yes |
| 18 | 32/32 | none | no | yes | no | no/yes | none | yes |

These are public-call observations and source-predicate classification, not
instrumented helper-entry counts, pixel-iteration counts, branch frequencies
for the full window, or CPU attribution. The 234-call group includes a zero-area
request. No color-key range, destination key or DIB alias was seen in this small
observation; this does not exclude them elsewhere.

All 18 vertically stretched primary requests use destination
`[23,43,817,591)` and source `[0,0,794,550)`: destination width794 equals source
width794, while destination height548 differs from source height550. Destination
storage is800x600, pitch3200; source storage is794x550, pitch3176. Thus the original
right edge exceeds the destination width. A clipper is attached. The observation
does not enumerate its refreshed effective region. The existing sampler retains
its original rectangle anchor through clipping. Horizontal sprite mirrors also
have equal source/destination dimensions; two concrete rectangles are retained
in `corrected-branch-observation.json`.

The observer's DxObject offsets match the original compiler's complete32-byte
layout. Recovering the DirectX source using only the supplied Git/patch recipe
matches its original compiler-input hash and today's entire source byte-for-byte:
`24afa2059345c6d4123caeb309b67492550ae173be7685a8a1a3f987fa5cc1d9`.
The helper and both Blt/BltFast callers were inspected, including key selection,
source snapshots for stretched/mirrored aliasing, sampling and clipper handling.

## Single hypothesis and concrete admission blocker

For `sw == dw`, the source-column expression could use `sx + (x - dx)` instead
of `sx + floor(unsigned(x - dx) * sw / dw)`. The existing division would remain
for unequal widths. This would preserve vertical sampling and the subsequent
mirror, bounds, clipper, key and pixel operations. It is a hypothesis, with no
pixel-test, native-code or performance acceptance attached to it.

An **offline, in-memory structural probe only** replaces that exact expression
in proven historical function6592. The original body hash is
`13598154e3b40f5d015215ea178967d4c04a095dda0d02929feb8d9919388183`.
Both modules validate; all non-code sections, original indices and local
declarations remain identical; only this body changes. No candidate file is
written or executed. `tools/perf-crossbuild-qualify.cjs::compatible` refuses:

> crossbuild: general body edits require complete function/global identity names

The exact historical module has zero compiler-emitted function names. A separate
in-memory entry-NOP control in the same function admits as `entry-nop-control`,
confirming that this is the general-edit identity requirement, rather than a
malformed module or section mismatch. `admission-check.json` and
`check-admission.cjs` preserve the expression bytes, identity checks and result.
This is a maintained structural-admission refusal, not an automatic safety-review
rejection.

[The cross-build contract](crossbuild-qualification-20261202.md) explicitly does
not trust foreign compiler facts as a replacement for complete unchanged
function/global identity maps. The prior source-identity proof establishes names
for investigation, but does not change this contract. Adding names would alter
the immutable capsule, and a new named recording is excluded by this assignment.
No gate was weakened, capsule relabeled, or unsupported timing pair substituted.
There is consequently no bounded admissible implementation under this task's
retained-input constraint. No second optimization was attempted.

## Verification, errors and limits

The successful observation uses V8 15.7.57 with timing disabled. The original
strict replay passes3919 export and74912 import crossings, every consecutive
batch mark, all536870912 memory bytes and all4412 mutable globals at both4756
and4806. The final full-memory hash remains `[1146292929,297018808]`.
This verifies the unchanged original and the observer, not candidate pixels.

The first hook mistakenly used the WAT symbol `host_dx_trace` rather than the
actual import `dx_trace`; it collected zero observations. Its original strict
replay passed, but the task-local positive-count assertion failed. That process
scope closed before the corrected fresh observation. Both receipts/logs are
retained; no stale endpoint was contacted. Offline error-string and verification
helper mistakes were corrected before publication and are recorded separately.

No production/test edit means no candidate pixel matrix, locked build, native
control/candidate disassembly or CPU A/B was performed. The structural probe was
not advanced to an executable optimization variant. The proposed path's clipping,
key, overlap, mirror/stretch and bpp pixel equivalence remains unproved. Existing
focused tests were read, not claimed as executed. No performance gate passes.

The inherited676/2002 V8 physical-owner leaf samples (33.766%) remain the evidence
for investigating `dx_blt_range_copy`; they are not source-exclusive CPU or
branch-frequency evidence. Historical SpiderMonkey profiling remains UNKNOWN;
Solitaire's89 historical samples remain sparse. No new native attribution is
inferred. CPU, FPS, speedup and regression ratios are null; this task's perf-suite
entry is excluded from timing aggregation. The original178 presentation events
and10000 guest milliseconds remain inherited denominators, not new measurements.

Both supervised engine processes exited0 without leaks and their PIDs are absent.
Each replay used one weighted slot, released on closure. No children remain.
Artifacts stay below128MiB and sampled free `/home` stayed above1.5GB. Box ID,
state, expiry, creation/stop times and stop receipt are null. Only this report is
committed; scripts and receipts remain ignored evidence. `result.json` is written
last, after publication and ownership release.
