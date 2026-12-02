# Captain Claw: genuine all-instance count census (2026-12-02)

T-cdda2617 evidence: `scratch/runs/20261202-claw-census-uops/`.
The original installed demo ran inside Wine Assembly for Windows 98 emulator
compatibility and performance engineering. This is a complete **count**
collection in each source's defined domain, with actual internal uop visits.
It is not a CPU profile or an optimization ranking.

## Independent execution identity

The entire canonical Claw capsule was left byte-for-byte unchanged. The recursive
`canonical-before.json` manifest and `canonical-preservation.json` check every
file by size and SHA-256, including its historical capsules and receipts.
The canonical recipe remains
`caccd81bf25ed82ee7ab7c0c797696c0dc33bdad7f712588cf323bcf40ed4cb9`.
Its old module and snapshot were never mixed with the new counter module.

A fresh ordinary original boot used the route reviewed in
[claw-gameplay-window-20261202.md](claw-gameplay-window-20261202.md):
Single Player click at 500, settle to 1700, Right, Space jump at 1720–1725,
Left at 1740, Alt at 1750–1751, Right at 1780–1795, ordinary stop at 1800.
Settings remain cooperative threads, 640×480, 10,000-block batch budget,
explicit supported 100 ms batch clock, entropy 42, calendar 946684800000,
and repaint interval 1000000. The input file is byte-identical to canonical.
Uop execution and optimizer settings were preserved; no guest patch was used.

| Identity | SHA-256 |
| --- | --- |
| Current counter-capable base module | `4f19a71d3996c8c91c465bec07b66437de933d57bbfa5fb634e70e113608eb66` |
| Its generated snapshot twin | `24a9ca86c4c0d50c70768663bfda5cb640320436978788c73e26879102b8970b` |
| Matching region mirror | `3cb9fd246210376740060356236c14bdbf86de232061d7418222ad3278ac171e` |
| Exact route input | `2dc0b9b8ec2ff254398cbe411b0a5a1f692dd79d34cf531385c8e0132b39f499` |

`identity.json`, `media.json`, `source-start.json`, `source.patch` and
`new-runtime.patch` retain Git, module, host, mirror and all three original
installer-output identities. Counter implementation is published at `08b38967e`.
The module is an exact retained artifact; it is not asserted to be pristine HEAD.
Recovery uses Git plus the retained binary patches, rather than a source-tree
snapshot. The snapshot twin uses maintained `lib/snapshot/wasm-state.js`.

Foreign GDI work changed `test/run.js` and `lib/present-frame-audit.js` at
09:44:50, after verification closed at 09:44:25 and after the census process
loaded both files and armed at 09:44:25. The executed versions are bound by
`source-start.json`; the later tree is separately recorded in `source-end.json`
and `concurrent-source-change.json`. No foreign file was adopted or reverted.

## Exact verification and finite fixed work

Fresh S1700 A/C/R through 1800 passes full memory `90387856:39a04617`,
87,624 import crossings and digest, every one of 19 host parts, identical
ending PNG, and byte-exact round trip of every non-META snapshot chunk.
`verify/verdict.json` and the A/C/R logs retain the full gate evidence.

The subsequent instrumented collection uses this fresh snapshot and its own
matching module. Both cooperative instances are armed/reset at the same
loop top A=1700, before any guest servicing, and disabled at B=1800 before
reading counters. No snapshot is restored inside the observation window.
Original recording boundaries are **169,951→179,951 actual guest ms** and
main presentation events **615→715**, with T1 **0→0**: exactly **10,000 ms
and 100 presentations**. `independent-boundaries.json` independently
reconstructs the clock from S and exact C end state, decodes S's presentation
global, and matches strict replay's ending native instance counters.

The complete separate instrumented WARP passes strict full-memory hash
**673063585:2824787870**, import/export arguments and results, with no loose
settings or mismatches. It contains two instances, 500 guest `run` calls,
15,639 export calls, 167,070 import calls and zero memory records/bytes.
Its 101 batch marks are not frames. Correctness replay uses a constant timer;
no CPU performance measurement is made. Instrumentation changes observable
counter/log work, so neither its memory hash nor imports are claimed identical
to the uninstrumented verification or historical canonical WARP.

Personally inspected `verify/A.png` and `census-end.png`: Claw remains alive
beside the crates in the La Roca Officer corridor, health 90 and ammunition 08.
Their bytes equal `verify/C.png`. The established route supplies movement,
jump, turn and firing evidence; enemy defeat is not claimed.

## Retained source contracts and count views

`histogram.json` retains every nonzero handler and block, all API name deltas,
per-instance uop totals and every nonzero internal operation bucket.
`collection.complete=true`, instances `[0,1]`, errors empty; no dropped blocks,
invalid operations, unknown baselines or missed boundaries. All totals and
bucket-by-bucket per-instance sums pass the maintained census validator.

| View | Unit / denominator | Complete retained rows |
| --- | --- | ---: |
| Handler | 2,093,906 threaded handler dispatches | 127 |
| Block | 594,834 threaded block entries | 3,258 distinct blocks |
| API | 29,785 named API calls | 32 names |
| Uop | 22,568,291 attempted encoded dispatch visits | 57 operation IDs |
| Loop class | 594,834 threaded block entries | 11 classes |
| Individual loop | Same block denominator; 67,112 entries in classified cycles | 62 cycles, plus 527,722 known non-loop entries |

| Instance | Uop visits | Uop charged blocks | Completed uop entries | API calls |
| --- | ---: | ---: | ---: | ---: |
| Main / T0 | 21,660,977 | 2,433,107 | 72,749 | 29,132 |
| T1 | 907,314 | 124,958 | 3,157 | 653 |
| Sum | 22,568,291 | 2,558,065 | 75,906 | 29,785 |

A uop visit means arrival at the dispatch-loop head before an operation arm;
retries count again, service handoffs do not. Bulk-helper internal iterations
are not separate visits. Independent i64 charge and entry counters reconcile
with both instances' existing `uop_stats` deltas. Visits, charged blocks,
completed entries, handler dispatches and API calls are different units.
These overlapping views must not be added or used as a common denominator.
See [census-uop-attribution-20261202.md](census-uop-attribution-20261202.md).
Operation IDs are bound to this module's `07d-uop-engine.wat`; the retained
151-ID map names only explicit symbolic constants, leaving other names null.

`handler-table.wat` binds numeric handlers to the exact runtime table.
API source is the histogram's embedded **window** object, not the invocation's
truncated console API section. API names sum to the independent runtime deltas.

`loop-classes.json` uses maintained `loop-class-share.js` / `find-diamonds.js`,
max span 160, detail and keep-nomemory, original SHA-checked EXE and MSS32 DLL,
and the histogram's actual load/original bases. No module entries are unknown.
The innermost retained static cycle owns each threaded block entry once.
Classes are none 527,722; declined:call 54,753; SELF 2,380; DIAMOND2~ 3,307;
SELFEXIT~ 3,798; COMPLEX 947; DIAMOND3~ 1,396; SELFEXIT 270; SELF~ 146;
COMPLEX~ 105; DIAMOND4 10. `~` retains the classifier's failed memory-shape
heuristic. These are entry counts in static cycle ranges, not dynamic loop
trip counts. This classification does not locate internal uop visits in
individual guest loops and does not cover CPU spent in host/native helpers.

## Reproduction and remaining CPU requirements

One command regenerates the count views and verifies their complete source
contracts without loading CPU receipts:

```sh
node scratch/runs/20261202-claw-census-uops/analyze.cjs
```

This invokes maintained `tools/loop-class-share.js` and
`tools/perf-census.cjs.loadProfiles/decodeSources`. `manifest.json` binds each
source by SHA-256 and explicitly identifies a genuine count-only input;
`count-views.json` contains all six views. CPU receipt and actual CPU
attribution are null, CPU-weighted milliseconds are null, optimization
rankings empty. It is not a fabricated `retained-count-profile` receipt binding.
The full CPU-weighted `perf-census.cjs` CLI requires actual matching receipts;
none were attached. Existing quiet receipts describe canonical work under an
older module and cannot be rebound to this new collection.

Exact invocation vectors are retained in `verify-command.json`,
`census-command.json`, `correctness-command.json`, `loops-command.json` and
`launch-command.json`. `pipeline.cjs` documents collection using maintained
snapshot verification, runner counter-window flags, WARP recording and replay.
Use a new task-owned run directory for a new collection; do not overwrite this
corpus or canonical. Gameplay uses one weighted common slot, an independent
finite native supervisor, finite runner guards, and no extra worker.

To attribute CPU, collect sufficient genuine stacks/samples over these exact
boundaries on the intended engine/tier, covering both cooperative instances,
uop dispatch and services, threaded handlers, host imports, rendering/audio,
GC/JIT and residual work. Bind samples, function/index maps and native code to
the exact module/engine/source identities; report unassigned samples and profiler
overhead. A Node/V8 isolate profile cannot establish SpiderMonkey or whole-process
CPU shares. Uop operation counts do not supply per-program/PC CPU samples.
Whole-process CPU normalization additionally requires independently verified
matching fixed-work quiet receipts under the owner's separate benchmark policy.
Do not multiply counts or their shares by historical CPU receipts and call the
result actual CPU attribution. No optimization order follows from these counts.

Validation: 65 focused counter/census tests pass against the pinned module under
finite native supervision and common slot admission; genuine retained-source
validation, exact A/C/R, strict full-memory replay and independent boundaries
pass. All five supervised scopes exit 0 with no leaked descendants. Scratch
analysis mistakes (partial symbolic-name assumption, later-tree drift assertion,
and decoding hash-only report blobs) remain logged and were corrected; they
were not instrumentation defects or failed game scopes. An earlier unwrapped
test invocation also passed and remains separately logged. No emulator source
change, full-build claim, benchmark, local timing result or public deployment.
Box ID/state/expiry/create/delete/stop receipt are all null.
