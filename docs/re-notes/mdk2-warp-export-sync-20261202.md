# MDK2 bounded export synchronization, 2026-12-02

Task `T-797f7d86`; evidence `scratch/runs/20261202-mdk2-warp-export-sync/`.
This is original Windows 98 game compatibility and performance engineering
on Wine Assembly. No guest program or guest memory patches are used.

Published recorder fix `5fdb7c1e1` adds
`--replay-sync-exports=ranges --replay-export-scan-ranges=LO-HI,...`.
The explicit half-open byte bounds are validated and rounded outward to
64 KB chunks. The recorder emits changed host bytes before every export,
including an export nested inside an import, and absorbs the export's own
stores after return or throw. Pure-import probes retain their existing full
scans. Import scan ranges remain independent. Export/import logging, strict
arguments/results/counts, complete END and full-memory hash checks are intact.

The actual source cause was the software backend's allocate/map/copy/compile
sequence: `Device.copy` in `lib/d3d9-software-backend.js` copies directly into
Wasm memory, then `program` calls the shader compiler while `gpu_stream_kick`
is still on the stack. Shader descriptor/canonical-byte copies also occur in
`lib/d3d-shader-ir.js`. An after-import writer scan is too late for that
nested export. No startup or HTTP-controller changes are involved.

The maintained synthetic regression allocates a shader-like buffer from a
host import, maps it, directly copies its bytes, and calls the consuming
export before returning. Writer-only recording fails at the consuming export;
bounded export synchronization passes strict full replay; omitting the shader
range still fails. Counts and final memory match full export scanning.
Invalid and empty bounds refuse before recording. Seven new checks, eight
existing writer checks and seventeen segment checks pass, as does the
required `flock /tmp/wine-build.lock bash tools/build.sh`. The first immediate
strict push encountered a concurrent remote-ref update already containing
this commit; the repeated strict pull/push finished with everything current.

## Historical equivalence and exact two-batch control

The predecessor's endpoints remain permanently closed. Its immutable S5556,
base module, snapshot twin, input, map and WARP are referenced in place rather
than copied. Every reproducer size/SHA pin and the original media pins were
checked. Recreating the snapshot twin from the retained base produces exactly
the retained twin bytes.

Of the predecessor recording's 242 non-WAT source dependencies, 240 remain
byte-identical. The only two differences are this recorder implementation
and the CLI option wiring; their pre-change Git blobs match the predecessor's
recorded hashes exactly. Current WAT is recorded for provenance but is not
compiled into the historical `--no-build --wasm=.../tested.wasm` run.
`historical-equivalence.json` retains the complete comparison and input pins.

The retained two-batch WARP contains 2,878 allocation/mapping pairs. Checking
both `guest_to_wasm` endpoints against each allocation's exact size yields a
conservative union of 49 chunks (3,211,264 bytes). These are explicit run-time
recorder bounds, not hardcoded emulator addresses. The unchanged original
input is balanced Down/DirectInput at 5557..5565.

A fresh independently supervised one-slot recording completes marks
5556..5558 and END. Strict FULL replay passes with all 49,501 exports,
143,629 imports, 16 `run` calls and two instances. Its full-memory hash is
`2667583985:3971517160`, exactly the predecessor's recorded hash. The former
event-49 shader-compile failure is gone. The new MEM events place the missing
bytes before consumption; they do not replace any crossings.

After replay acceptance, the wrapper stopped on an evidence comparison that
used unsorted `rg --files` order. Its native outer exit is 1, with no leaks;
the actual recording and replay children each exit 0 with both EOFs. Sorting
the path/hash maps proves all 397 source identities identical. This harness
failure is retained in `capture-terminal.json` and
`closed-control-harness-v1.patch`; it is not a game or replay failure. That
scope is closed. A separate bounded one-slot full-window scope consumes the
accepted control and uses sorted source identities.

## Full window

The fresh full-window recording completes marks 5556..5606 and END, then
exits 0 with both EOFs and no leaks. Its five segments total 1,145,040,288
bytes: 1,263,856 export calls, 3,453,127 import calls, 400 `run` calls,
75,165 MEM events / 845,982,620 MEM bytes, and two instances. Its recorded
full-memory hash `376500099:2420582744` exactly matches the retained verified
C endpoint. This is a **recorded-only** hash, not accepted full replay.

Strict replay exits 1 at event **474181**, word **44364387**, after batch
**5558**: `d3d_software_retained_bound(30967156)` returns **0x25450** instead
of recorded **0x2ba32**, following repeated
`d3d_software_prepare_step(30967156,1024,8)` calls. Replay has both EOFs and
no leaks; the outer guard exits 1 with no leaks. The scope is permanently
closed. No further guest/replay attempt, broader range trial, second code fix
or verification relaxation is made.

The first remaining reproducer is
`MDK2-WARP-RETAINED-BOUND-DIVERGENCE-20261202` in `remaining-blocker.json`.
It pins all five complete-END segments, the exact base/twin/S/input/map,
capture command, 49 export chunks, source identities/diffs and replay script.
Its replay command is recorded verbatim there. The consumer's source reads
context fields at offsets 140/196 and adds the VM reservation allowance;
the earliest missing or corrupted input is **not established**. The first
strict mismatch occurs beyond the accepted two-batch control. This is a
remaining recording/coverage blocker, not evidence of a guest crash or an
established emulator defect.

Original recording boundaries report 10,000 guest milliseconds and 224
presentation events (main 224, T1 zero). These are recording observations;
the rejected replay cannot independently qualify the final denominator.
The actual exit PNG was personally inspected: third-person Kurt remains in
the tutorial room, health 100. It is one CLI batch after the WARP END, and
does not override the strict failure. The original A/C/R proof is unchanged.

All 242 runtime host dependencies remain pinned through recording. Four
foreign current-WAT/generated API inputs changed during this historical
`--no-build` run; the before/after patches and `unused-wat-source-drift.json`
retain that fact. Those files were not compiled into the executed retained
module. The original module/twin/S/input/media bytes remain unchanged.

Outcome: one bounded recorder fix published; synthetic controls and exact
original two-batch FULL replay pass. The 50-batch WARP remains **unqualified**
at the exact first mismatch above. The canonical `scratch/perf-suite/mdk2_demo/`
files are byte-identical to their pre-task pins; no measurement recipe or
quiet V8/SpiderMonkey queue entry is created. Unique earned recordings are
retained in place; no large module/snapshot/WARP copies were made. No CPU
timing or benchmark box was created; box ID, state, expiry,
creation/deletion times and stop receipt are all null.
