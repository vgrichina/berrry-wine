# Warcraft III current startup: harness failure, 7 December 2026

T-121de89c; evidence:
`scratch/runs/warcraft3-first-mission-current-blocker-20261207T0200/`.
**Goal unmet.** One original launch completed 100 frozen batches, with no
ordinary guest input, choices, PNGs, mission, movement or earned snapshot.
The next diagnostic expression called a nonexistent export,
`exports.get_reg(0)`, and received an explicit failed command reply. The worker
closed that scope immediately. This is a task-local harness failure, not a
demonstrated emulator contract defect or a game crash. No second original
launch, speculative repair or resumed endpoint contact occurred.

Original binary inspection and ordinary guest input in this assignment serve
only Windows 98 emulator compatibility and performance engineering.

## Current evidence and limits

The inherited `tools/warcraft3-current-controller.cjs` and its test were
released by the earlier preparation worker, but still contain shared WIP and
historical browser/module pins. They were read and preserved. Their 13 pure
tests pass. This task instead authored an isolated current-CLI driver. Shared
recorder and qualifier sources were read only; no maintained code changed.

The literal locked full build passes on Node 24.18.1. The retained canonical
module is `ae53031bfa42c3c98c7ad392ad1204c80c9a5ca4054dbe08586816f90fcc6f0c`.
Postflight `verifyBuildProvenance` accepts its retained compiler facts, with
153 inputs. This verification was performed after execution, not claimed as
a prelaunch admission. The run records its exact Git and dirty source patch.
All twelve registered payloads exist, total 110,032,890 bytes, and remain
unchanged. `war3.mpq` matches the earlier recorded original SHA-256
`9e19d7ffb65054e4bdd3add7e26d70e16f063cdc20fa5b57639f3b9b7a196f9c`.
No acquisition or media modification was necessary.

The first task-local synthetic generator used unsupported assembler label
`jz8` instead of `je8`. It failed before launching any emulator. That scope's
exit 1 and error remain intact. A new `fixture-02/` corrects the generator and
passes a current-CLI window/control check: uniquely identified replies,
ordinary mouse/key down and up, six advances, physical-up verification,
normal quit, exit 0, both output EOFs, and completed/fsynced gzip. This fixture
did not include the later diagnostic expression that failed in the original.

After this prerequisite passed, the sole original launched registered
`warcraft3_demo`, `-opengl -window`, cooperative threads, software GL/GPS,
service-clock defaults, entropy 12189, frozen stdin control, snapshot control
and 1,000,000-block batches. The exact vector is `original/command.json`.
Two step requests ran 25 and 75 batches. Both returned a nonzero main PC
13202417 and a visible top-level window titled Warcraft III Demo. No screenshot
was requested, so the scene was not visually classified. Repeated sampled PC
values do not establish a hang, an unsupported API or an audio defect.

At command 6 the diagnostic getter failed. Command 7 was cleanup quit, with
no subsequent guest observation or input. The original CLI exited 0 with both
pipe EOFs. The driver and native scope exit 1 honestly preserve the task's
failure. The terminal production log reports two GL presents and zero draws;
this neither establishes a visible menu nor supplies FPS. Earlier task sample
fields mislabeled counter index 0 as frames and index 1 as draws; those are
draws and triangles. Raw historical samples remain unchanged.

`offline-correction.cjs` now checks the exact module's export names and tests
the corrected query against controlled JS return values: `get_eax()` and
`get_esp()` exist, `get_reg()` does not; presents use `gl_gps_stat(4)`.
It also checks refusal when any required getter is absent. This original-free
check compiles the module for export inspection, never instantiates it, and
does not validate guest behavior. Its correction is a future recovery input,
not a rerun or a maintained emulator repair.

The December 4 incomplete Single Player transition and December 5 slot timeout
remain historical, distinct outcomes. This task does not reproduce or resolve
that transition. First unsupported emulator contract remains unidentified.

## Cleanup and recovery

Both task admissions used actual slot 3, strictly sequentially. The app is
registered for 512 MiB and has no `bigMemory`, so one weighted slot applies.
Each queue was finite at 900 seconds; native runtime was bounded at 1800
seconds with finite cleanup. No foreign holder was changed. All tracked
task PIDs are absent; owned slots are released. No game input needed release.
The fixture's inputs were balanced before quit. Both executed CLI logs pass
offline gzip decoding and record finished writers, EOF and fsync. The native
disk guard's minimum was 4,517,523,456 free bytes, above 1.5 GB.

`identity.json`, `source-pins.json`, `source-diff.patch.gz`, supplementary
loaded-test and untracked patches, `actual-reads.jsonl`, `media.json`, retained
module/facts and `postflight.json` provide recovery without source/media
archives. The synchronous-read audit finds zero launch-pin/actual-read drift
and zero actual-read/postflight drift. It does not cover every asynchronous
or native read. Additional loaded test helpers, fonts, package sources and
TLB were observed at read time rather than prepinned; this is disclosed in
postflight. Recover original bytes at the manifest paths and verify hashes;
do not replace missing media with emulator stubs.

For offline inspection, run the retained `offline-correction.cjs`, or decode
`original/output.log.gz` with `gzip -cd`. Reconstruct the recorded source
commit in an appropriately authorized recovery checkout using the binary
patches and new-file patch; no tree copy is needed. A future original attempt
requires a fresh assignment and scope. Before it, put every intended probe
through the synthetic fixture and verify export availability. Inspect current
rendered output before choosing input; do not borrow old menu timings or
interpret these PC samples as a blocker diagnosis.

The per-app entry is preparation/failed-harness only, with CPU and FPS null.
No snapshot, WARP, profile, benchmark, quiet box, performance measurement,
worker, Wine reference run, guest patch or deployment was made. Representative
capture remains deferred until a reviewed first mission and ordinary movement
are reached. Boat box ID/state/expiry/stop receipt are all null. Evidence
`result.json` is written last after publication and recovery checks.
