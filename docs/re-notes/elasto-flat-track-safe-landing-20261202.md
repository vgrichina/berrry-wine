# Elasto Mania: Flat Track landing remains unproved, 2026-12-02

**The single continuation reproduced the first crest crossing, but did not
prove safe landing followed by controlled movement.** The bike became
occluded by a tree during the descent. Later clear observations showed a
pitching/rotating bike, without both wheels visibly supported. I explicitly
quit in the riding scene at batch **2555**. No new failure menu was observed.
Evidence: `scratch/runs/20261202-elasto-flat-track-safe-landing/`.

This exercises ordinary guest controls inside the Windows 98 WebAssembly
emulator as compatibility engineering, not real input capture. I read
`CLAUDE.md`, the Elasto index and latest continuation notes, the original
installed manual, build/workflow guidance, `docs/cli-run.md` and
`docs/snapshot.md`. I personally viewed the three retained images from the
[controlled crest crossing](elasto-flat-track-controlled-crest-20261202.md).
That run crossed at 2413 and remained airborne at 2423; it never proved a
landing. No guest state, binding, media or emulator source was edited here.

## Earned route and observed continuation

Historical retained snapshots were inspected through their META chunks.
Their saved module hashes (`9ff1e81a…` and `c343bec4…`) differ from the current
canonical module (`f34cf840…`); none was loaded. There was one original boot,
no restart, using the documented earned Warm Up route rather than state edits.
The literal invocation and all requests are in `command.json` and compressed
commands/ACKs. Settings: registered `elasto_mania`, explicit maintained module,
200000-block batches, tick 16, copy-superops, seed 42, cooperative scheduling,
640×480 and frozen stdin control, with snapshot control armed.

The 174-command earned route reached 2110. I personally viewed `Level 1:
Warm Up` and `You Made the Top Ten`. Down 2110..2111 and coast to 2123 selected
`Play next`, which I viewed before pressing Enter 2123..2124. Settling to
2304 opened the same Flat Track scene. The exact Warm Up flower-contact
batch remains unknown. Reviewed menu pixels were subsequently removed;
their hashes remain in `menu-review.json`.

The prior short-throttle route reproduced the crossing: Up 2304..2324,
2326..2346, 2348..2363, 2369..2384 and 2386..2401, two-batch coasts after
each, Down 2365..2367, then coast 2403..2413. The retained 2413 image shows
both wheels beyond the first crest. Down 2413..2415 and coast to 2423
reproduced the upright airborne position. I viewed each short observation
before selecting the next packet.

| Interval | Ordinary input and personally viewed consequence |
| --- | --- |
| 2423..2483, captures every 10 batches | Coast with keys released. Bike continued toward/behind the tree; possible contact was obscured. Both-wheel support could not be verified. |
| 2483..2493; coast to 2495 | Up. Front wheel emerged from the tree; rear support remained unclear. |
| 2495..2505; coast to 2507 | Up. Bike advanced and front rose; no safe landing proof. |
| 2507..2517; coast to 2519 | Up. Bike emerged farther with its front raised. |
| 2519..2521; coast to 2529 | Down wheel lock, then coast. Clear bike remained pitched, without both wheels supported. |
| 2529..2530; coast to 2539 and 2549 | Left, then coast. Bike pitched forward markedly. |
| 2549..2550; coast to 2555 | Right, then coast. Final clear riding scene remained rotated; no safe landing or postlanding movement established. Explicit quit. |

The manual defines Up as rear-wheel acceleration, Down as blocking both
wheels, Left/Right as rotation and Space as reversal. No Flat Track reversal
was used. The late rotation sequence did not establish stabilization. This
is an unsuccessful attempt at the requested proof, not evidence of an
emulator physics defect. Collection and second-level completion remain
unknown; even a proved landing would not prove completion.

Three selected 320×240 PNGs remain: `03-flat-track.png` at 2304,
`04-crossed.png` at 2413 and `05-final.png` at 2555. I personally viewed them
and the intermediate observations. Intermediate captures reused `active.png`;
their pixels are not retained, while ACKs and original transient capture
hashes remain. Full-resolution captures were immediately reduced 2:1 by
nearest-neighbor sampling. Final palette compression was verified
RGBA-identical. No frame series, video or media copy remains.

The controller's finite lifetime was approaching without a proved landing,
so no landing snapshot was requested or saved. Snapshot compression and exact
restore at a landing are **unknown**, not passed. The prepared optional
round-trip helper was never executed; there was no restored continuation,
WARP or second original run. An early live update said quit at 2545; the
actual commands/ACKs prove **2555**, used throughout the final evidence.

## Build admission, provenance and closure

The sole finite `flock -w 2400 /tmp/wine-build.lock` request began at
22:05:19 UTC and acquired at 22:15:39. Admission found **8,746,471,424 bytes**
free against **7,207,837,376 required**: the 6,000,000,000-byte floor,
7,837,376 bytes of measured build/capture workspace and a 1,200,000,000-byte
snapshot/evidence reserve. Current provenance justified excluding already
allocated unchanged modules/combined WAT from new writes.

The full `bash tools/build.sh` passed under that lock, held through the run.
The build printed a wall-time warning but passed its maintained budget gates;
no timing or performance claim is made. Strict current provenance verified all
152 compiler inputs and the build-helper fingerprint before gameplay and
after closure. Module: `build/wine-assembly.wasm`, 2,624,624 bytes, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
Facts SHA-256:
`2c2708c214fec9eafe9dcc72bb39d31ab010aa690060f2dbc6b8553aa10fed25`.
Neither module nor facts was copied. Exact tested Git identity, relevant
compressed binary diff, untracked runtime-file patch, compiler-input hashes
and 224 runtime pins describe the shared checkout; foreign work was preserved.

The game took one free weighted emulator slot, using
`tools/native-supervise.cjs` with CLI 180/native 210/cleanup 220-second bounds.
A finite controller explicitly quit before the CLI deadline. The 100 ms disk
guard sampled a minimum **8,702,496,768 bytes**, without trigger or failure.
Samples do not prove continuous free space between samples. These are resource
and lifetime limits, not performance measurements.

All **267 requests** have matching ACKs and balanced key edges. Explicit quit
received `{"quitting":true}`, stdin ended, and the actual child closed exit 0
with stdout/stderr EOF and no signal. Build, game, scope and queue receipts
closed exit 0; native receipts report no leaks and tracked processes were
nonrunning. No closed endpoint was contacted. The board watcher was stopped;
this scope released its build and emulator locks.

Control-session, native-supervisor and disk-guard focused checks passed.
Postflight verified all 513 original media paths, including `state.dat`, all
109 canonical perf pins and all 224 runtime pins unchanged. Small ignored
evidence is checked for schema, containment and SHA readbacks; `result.json`
is written last. Only this owned note is committed and immediately strictly
pulled/pushed. No source fix or additional run was justified by this evidence.

No download, module/media/source-tree copy, guest edit, emulator patch,
performance measurement, Boat, worker, Wine reference, rejected-action retry
or deployment occurred. Box ID/state/expiry/create/delete/stop receipt are all
null. Ownership is released and this single-task worker stops after publication.
