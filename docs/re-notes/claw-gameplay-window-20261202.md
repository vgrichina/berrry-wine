# Captain Claw active gameplay window (2026-12-02)

Investigation: `scratch/runs/20261202-claw-gameplay-window/`.
Original demo execution, binary/input inspection and recording are emulator
compatibility and performance engineering inside Wine Assembly.

The historical S1500 / W1500..1501 capsule restores exactly but is unsuitable
for a representative active-gameplay FPS claim. Its two original presentation
events and eight replay `run` calls are independent of its two WARP marks.
The original virtual-clock boundary difference is 9,119 ms. An exact snapshot
and final replay hash prove repeatability, not that enough gameplay occurred.

Before any canonical update, all 32 existing canonical files (53,256,405 bytes)
were copied byte-for-byte to this run's `historical-capsule/`. The retained
`historical-manifest.json` binds each name, size and SHA-256, including earlier
preparation history and engine records. The original source/module identity is
preserved. The matching generated region map is recoverable from Git
`270c0c735:lib/region-map.generated.js`, selected through `WINE_REGION_MAP`;
no shared generated file was overwritten.

The snapshot's service-clock ledger independently decodes to 58,721,837 retired
blocks and 14 idle milliseconds. At the configured 5,000 blocks per second,
`floor(58721837 * 1000 / 5000) + 14 = 11744381` ms, exactly its start boundary.
This clock is an abstract block-service model, not an x86 speed calibration.
The fresh finite original continuation ends at 58,767,434 blocks and the same
14 idle milliseconds: `floor(58767434 * 1000 / 5000) + 14 = 11753500`.
The entire 9,119 ms advance is the abstract charge for 45,597 retired blocks;
there is **no idle-time jump**. Independently decoding the original WARP gives
main `svc_flush` 56,686,977→56,726,977 (+40,000) and T1
2,034,860→2,040,457 (+5,597), exactly the same total. Its complete event
stream is 1,424 export calls, 912 import calls, 16 memory records / 20 bytes,
two instances, eight `run` calls and two batch marks. This is executed work,
not an idle-only replay; a very small amount of presented gameplay receives a
large guest-clock advance. The snapshot is repeatable, but this window cannot
support a representative active-gameplay FPS claim.

The first diagnostic scope stopped before execution because `--present-frames`
was included in the execution fingerprint. It exited 1 with no leaks and is
retained separately. A fresh diagnostic omitted that flag, exited 0 with no
leaks, saved the end snapshot, and reproduced the original guest-clock boundary.
No refusal was bypassed or source changed. Supported explicit batch-clock
gameplay evidence follows below.

The all-instance census note at `f7c369925` was read. Internal uop attribution
remains unknown; this investigation neither extends that census nor treats its
block/API counts as CPU shares. No ops-box timing or benchmark box is used.

## Supported explicit-clock gameplay

The finite original demo run uses the supported `--tick-ms-per-batch=100`,
`--batch-size=10000`, pinned entropy/calendar, cooperative threads and the
same original module. No guest or emulator code is patched. The route clicks
Single Player at 500, settles to S1700, holds Right, jumps at 1720..1725,
turns Left at 1740, fires Alt at 1750..1751, then returns Right at 1780..1795.
Ordinary stop at 1800 bounds the final recording.

Personally inspected `active-start.png`, `active-jump.png`,
`active-return.png`, `active-end.png` show continuous rightward camera/Claw
movement, an airborne jump over the crates toward the purple Officer, a left
turn and visible weapon animation. Health falls **100→90** and ammunition
**10→08**. Claw remains alive in the corridor at the end. This establishes
input response and gameplay consequences; enemy defeat is not established.
The exploratory invocation reports 101 presentation events because its exit
includes the extra batch 1800; this is not the fixed-window denominator.

Fresh S1700 verification through batch 1800 passes exact memory
`66183909:60a7d5a2`, 87,373 import crossings and digest, every one of 19
host-part digests, identical ending PNG, and snapshot round trip for all
non-META chunks. The ending verification image was personally inspected.
The separate WARP recording starts at actual guest time **169,951 ms**,
with main presentation counter **615**, and ends at **179,951 ms / 715**.
T1 remains zero at both boundaries. This is **10,000 actual guest milliseconds
and 100 presentation events**, independently checked against saved clock state,
the snapshot's presentation-counter globals and the strict replay's final native
instance counters. The clock uses a fixed supported 100 ms batch step; 73
vblank waits charge zero additional guest milliseconds. Startup paused time
remains 51 ms at both boundaries. There is no large service-clock jump in this
window. The final recording image matches the inspected verification ending.

The complete 26,363,756-byte single-segment WARP passes strict full-memory hash
`1712863497:1621611938`, call arguments/results and imports. Independent parsing,
recorder metadata and replay agree on **15,406 exports, 86,973 imports, zero
memory records/bytes, two instances and 500 run calls**. Its **101 batch marks
are not frames**. Timing is disabled in this correctness replay.

Canonical `scratch/perf-suite/captain_claw_demo/recipe.json` now names S1700 /
W1700..1800, SHA-256
`caccd81bf25ed82ee7ab7c0c797696c0dc33bdad7f712588cf323bcf40ed4cb9`.
The old capsule, preparation history and engine records are also preserved
under canonical `history-service-window-20261202/`, verified against the
original 32-file manifest. Historical engine results do not describe the new
recipe. The original module is deliberately pinned, not claimed to be a build
of the current host commit; the old source identity/patch and generated-map
recovery are retained alongside current host source manifests and diffs. All
recorded source hashes are unchanged across capture.

Validation: 70 perf-suite checks pass; canonical `loadRecipe` validates all
recipe/evidence pins; exact fresh A/C/R and strict complete WARP pass. All seven
finite native scopes are closed without leaks (the first preguest fingerprint
refusal exited 1, all later scopes exited 0), and their tracked processes are
absent or reaped. No emulator source changes, CPU benchmark or FPS estimate
were made. No box was created: box ID/state/expiry/create/delete/stop receipt
are all null. Sole bench worker/coordinator notified on the board when the
corrected recipe became ready.
