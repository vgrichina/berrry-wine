# Tomb Raider III clean original gameplay, 2026-12-02

T-797f7d86 / relevant TierB3D cluster. This is compatibility and performance
engineering for the original Windows 98 demo in Wine Assembly. No game code,
assets, registry, emulator implementation or compatibility fixes were changed.
Evidence: `scratch/runs/20261202-tomb-raider-3-clean-gameplay/`.

## Fresh source and module admission

The worker read current AGENTS/CLAUDE, the original TR3 and fixture recovery
notes, CLI/snapshot/performance and evidence instructions. Before editing,
ownership was appended to the board. The complete `bash tools/build.sh` ran
under `/tmp/wine-build.lock`; module and compiler facts were retained inside
the same lock. All 152 actual compiler inputs matched the source hashes.
The DirectX input was the committed
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`,
excluding the retired GetCaps patch. No historical contaminated capsule was used.

Recorded source HEAD: `74238d9b1a11372d7be730a58eccb1aa8193b7db`, plus the
retained binary source/runtime diffs and new-library patch. Foreign WIP was
preserved. The generated snapshot twin independently regenerates byte for byte.
`module-admission.json` predates the first guest launch.

| Module | SHA-256 |
|---|---|
| Base | `cc0f27bdfabb54c4ef6a5f0a7612720045ca74d75e4e73436e5c306eb90fde04` |
| Snapshot twin | `3ff7836cf01143549aa6620d36899355de7ead20a030101a5326eebd5864b36e` |
| Unshared twin | `0e556bb2849faf61aa4c012d1b20b2bd6ee3a321cc893c14cf313b5e6a3e5abf` |

All ten registered original files, 12,351,820 bytes, passed the retained
fixture SHA list. No fetch, extraction or fixture write was necessary. The
registered nonpublic app uses default software D3D, 640×480, 16-bit and Z buffer,
cooperative execution, default batch/tick, pinned calendar and UTC.
Full locked build, source-only CLI input and snapshot refusal checks passed.

## Personally viewed controlled Jungle route

`route.cjs route` contains the exact command and balanced input schedule:
dialog OK at 8 and 40, Enter 18000..18100 and 19000..19100, Space
45000..45100, Up 62000..67000. No guest patch, asset substitution or cheat.
The Space press was too early to dismiss Controls: the selected B61999 image
still shows it. Up subsequently dismisses it and causes movement.

The worker personally viewed the actual 640×480 captures:

- B61999: Lara stands at the Jungle path, Controls visible.
- B65000: Lara runs down the path; her pose, position and camera change.
- B67999: Lara is farther down the slope, with the camera looking along it.

These observations follow the explicit New Game passport route. An idle
attract demo was not used as gameplay proof. The lingering INDIA loading
picture remains overlaid, a previously documented rendering limitation.
No audio, browser, combat completion or broad playability claim is made.
The finite route scope exited 0 with no leaked descendants and saved the
fresh initial checkpoint at B68000, without sliding.

## Restore check and fixed-work capture

`route.cjs acr` resumes B68000, presses Up at B68001 and saves a fresh S68100.
The task-local `acr-from-snapshot.cjs` is the production verification tool
with only its repository paths adjusted and its initial `--snapshot-load`
removed for C/R; C/R therefore restore the newly saved S. It compares through
B68150. This avoids replaying the long title route. The tool and changes are
retained as evidence, without changes to the shared tool.

A/C/R passed: full memory `e38f8f59:49edf2b0`, 807 import crossings,
digest `bd19e792:1c4126f1`, all 19 host parts, one instance, equal end PNGs,
and all non-META snapshot roundtrip chunks. The restored image was viewed.

The original recording admission wait expired with exit 200 before starting
any emulator or supervisor. A separate bounded wait admitted `record2` under
two common emulator slots. It restored S68100 and recorded through B68150;
the actual `WebAssembly.compile` bytes were independently logged as the
admitted snapshot twin `3ff7836c…`. This scope exited 0 with no leaks.

The complete 47,352,608-byte, single-segment WARP has one SNAP and a terminal
END with no trailing words or open calls. Grammar audit and strict FULL
replay agree on all memory and crossing counts:

| Field | Value |
|---|---|
| Batch interval / MARKs / run calls | 68100..68150 / 51 / 50 |
| Full memory hash | `[3817836377, 1240330928]` |
| Export / import calls | 4530 / 807 |
| MEM records / changed bytes | 55 / 106 |
| Instances | 1 |
| Actual guest milliseconds | 13,617,046 → 13,627,046; delta 10,000 |
| All-instance presentations | main 658 → 658; delta **0** |

FULL replay used no settings, flush, cross-build mapping or loose exceptions;
recorded and replayed hashes/counts agree. It ran for correctness with a
constant observer clock, retaining no CPU or elapsed-time metrics. The first
task-local replay helper omitted its parser dependencies and exited 1 before
replay, with no leaks; that scope stayed closed. The corrected helper ran in
a fresh scope and exited 0 with no leaks. This was a task-harness correction,
not an emulator compatibility change.

## First qualification blocker and precise preparation entry

The selected ten-guest-second continuation finishes **zero presentations**.
Its end image is identical to the earlier view; visual review of that image
alone would have hidden the missing denominator. This window is therefore
**preparation only**, despite genuine controlled movement over the longer
route and exact restore/replay. It is not a representative accepted gameplay
capsule and must not enter the quiet timing queue. No different capture batch,
clock or work budget was sampled after this blocker; no rendering cause is
asserted from the counter alone. The lingering fade remains secondary.

The minimal existing-checkpoint reproducer is the exact command in
`record2-args.json` (or `node .../route.cjs record2` in a new owned scope),
restoring retained `acr/S.wasnap` with the retained `tested.wasm` and original
registry/media. Preserve the same execution fingerprint, including
`--present-frames`; use a new WARP/output/supervisor directory rather than
overwriting closed evidence. Read the two `[replay-boundary]` lines in
`record2/stdout.log`: each has only `rows.main`, and both frameEnds are 658.
`boundaries.json` retains the full all-instance ledger. `audit-warp.cjs`
parses the complete WARP, and `strict-replay.cjs` checks its full-memory replay.
The immutable `capture-recipe.json` pins the inputs and commands; the suite
entry at `scratch/perf-suite/tomb_raider_3_demo/recipe.json` deliberately uses
the preparation schema and refuses measurement loading.

## Publication and limits

Only this note is committed and immediately published using strict SSH
pull/push. The run preserves that own-path patch and publication receipts;
`result.json` is written last. Selected screenshots, S/S2, unique WARP/modules,
compiled facts, source/runtime diffs and actual loaded-source hashes remain
in the ignored run folder; original media are referenced by SHA without copies.
The ten original files passed postflight again. No source tree archive or
frame series was retained. Runtime scopes are closed, with no descendants or
live endpoints; the board watcher is stopped before release.

No compatibility fix, game/asset patch, quiet queue, CPU benchmark, FPS,
worker, Wine, Python, /dev/shm or deployment. No rejected action was retried.
Box ID, state, expiry, create/delete times and stop receipt are all null.
Free /home remained above 1.5 GB. Ownership is released after publication;
this single task then stops.
