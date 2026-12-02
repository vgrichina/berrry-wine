# Elasto Mania: controlled Flat Track ridge approach, 2026-12-02

**One fresh original run earned Warm Up and entered Flat Track, approached
the first ridge, then rolled back. First-obstacle traversal and collection
remain unproved.** The bike was still in a riding scene when explicitly quit
at batch 2620; no new failed-to-finish result was observed. Evidence:
`scratch/runs/20261202-elasto-flat-track-first-obstacle/`.

This task exercised ordinary guest controls inside the Windows 98 WebAssembly
emulator, not real user input capture. I read `CLAUDE.md`, TODOS Dashboard
requests, relevant game, CLI, build and agent-workflow guidance, the
[second-level note](elasto-second-level-progress-20261202.md), the
[earned return route](elasto-flower-after-headroom-20261202.md), and the
original installed `Elma/Readme.txt`. I personally viewed the preceding
note's three selected captures: Warm Up completion, initial Flat Track, and
the later failure. That earlier failure's precise cause remains unknown.

The original controls are Up acceleration, Down blocking both wheels,
Left anticlockwise rotation, Right clockwise rotation and Space reversal.
Food and exit contact requires a wheel or helmet; all food must be collected
before the flower can finish the level. No guest state, binding, media or
emulator code was changed. No physics defect is established by this ride.

## Fresh route and terrain decisions

The registered original `elasto_mania` booted with the current canonical
module, 200000-block batches, tick 16, copy-superops, entropy seed 42,
cooperative scheduling, 640×480 and frozen stdin control. There was one
original run, with no restart or snapshot. `command.json` and compressed
commands/ACKs preserve the literal invocation and all 284 matched requests.

The previously earned Warm Up route was reproduced through 2110, including
the apple approach, early braking, tree return and final flower approach
documented in the linked notes. The fresh 2110 capture visibly showed
`Level 1: Warm Up` and `You Made the Top Ten`. Down 2110..2111 and coast to
2123 visibly selected `Play next`; only after inspecting that selection did
Enter 2123..2124 and settling to 2304 open Flat Track. These transient menu
pixels were reviewed and removed when choosing the three retained images.
The exact Warm Up flower-contact batch remains unknown.

At 2304 the bike was upright on the right, with a low ridge ahead to the
left and a tree beyond it. I inspected the terrain before each subsequent
short interval. This was a different approach from the preceding continued
throttle/rotation sequence that ended in failure.

| Batch interval | Ordinary control and reviewed consequence |
| --- | --- |
| 2304..2324; coast 2329 | Up; bike moved toward the ridge. |
| 2329..2349; coast 2354 | Up; front wheel rose on the approach. |
| 2354..2358; coast 2364 | Down wheel lock; approach continued with front raised. |
| 2364..2365; coast 2374 and 2384 | Left, then coast; wheels became nearly level, then front dipped. |
| 2384..2385; coast 2394 and 2409 | Right, then coast; bike remained upright near the rising slope. |
| 2409..2417; coast 2422 | Up; front wheel reached near the crest, rear remained to its right. Retained crest image. |
| 2422..2423; coast 2432 and 2442 | Left, then coast; no complete crest crossing observed. |
| 2442..2452; coast 2457; Up 2457..2472; coast 2477 | Short throttle pulses; ridge began moving left on screen, consistent with rollback. |
| Up 2477..2497, Left 2477..2478; coast 2502 | Nose lowered; bike had not cleared the ridge. |
| Up 2502..2527, Right 2502..2503; coast 2530 | Upright attitude restored, but terrain continued moving left: rollback. |
| Up 2530..2555; coast 2558 | Further rollback rather than forward traversal. |
| Up 2558..2578, Left 2558..2559; coast 2581 | Front dipped while retreat continued. |
| Down 2581..2589; coast 2594 | Short wheel lock; bike remained right of the ridge. |
| Right 2594..2595; coast 2604; Left 2604..2605; coast 2610 and 2620 | Bike pitched with front raised on the flat area; final retained riding scene. Explicit quit at 2620. |

The retained 2422 crest image does **not** show both wheels beyond the ridge.
The final scene shows rollback to its right. No apple or flower was visible
in the inspected Flat Track scenes, no collection was proved, and there was
no second-level finish. The cause of the rollback and pitch response was not
isolated. Neither this nor the historical failure warrants a speculative
emulator patch.

Three selected 320×240 PNGs remain: `01-flat-track.png` at 2304,
`02-crest.png` at 2422 and `03-progress.png` at 2620. I personally viewed
all three and the intermediate adaptive observations. Intermediate progress
captures reused one filename, so their pixels are not retained; ACKs and
transient original hashes remain. Full-size captures were transient and
immediately reduced 2:1 by nearest-neighbor sampling. Final palette
compression was checked RGBA-identical. No frame series or video remains.

## Admission, provenance and closure

The sole supervised `flock -w 2400 /tmp/wine-build.lock` request retained its
queue place without retry. Its one measured admission at 21:23:01 UTC found
**1,547,710,464 bytes free**, above **1,508,087,376** required: the actual
1,500,000,000-byte floor, conservative 7,837,376-byte build/transient workspace
and 250,000-byte retained-evidence reserve. Workspace included rounded facts
and metadata, 3 MB slack and 1,294,336 transient capture bytes. Maintained
current provenance justified excluding already allocated unchanged module
and combined-WAT outputs from new writes.

The full build passed under the same lock, held through the entire game.
Maintained provenance verified all 152 compiler inputs before gameplay and
after closure. Canonical `build/wine-assembly.wasm` was 2,624,624 bytes,
SHA-256 `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`;
facts SHA-256
`7d4c8d5db1a31e9f1e80a4c0c7b3f084cce3b4ab5ac6bd245d0f18fb5cbd6b23`.
Neither was copied. Exact tested Git identity, relevant binary diff, the
untracked runtime-file patch and 224 unchanged runtime-file pins describe
the shared checkout; foreign work was preserved.

The game took one free emulator slot and used `tools/native-supervise.cjs`,
with CLI 420/native 450/cleanup 460-second bounds. The 100 ms sampled actual
disk guard recorded a minimum of **1,522,311,168 bytes**, without trigger or
failure. Samples do not prove continuous free space between samples. These
are resource/lifetime bounds, not performance measurements.

All 284 requests have matching ACKs and balanced key edges. Explicit quit
received `{"quitting":true}`, stdin ended, and the CLI closed exit 0 with
stdout and stderr EOF. Controller, build, game and queue exited 0; native
receipts report no leaks, and tracked processes were nonrunning. Build and
emulator locks were released. No failed or retired endpoint was contacted.

Control-session, native-supervisor and disk-guard focused checks passed.
Postflight verified all 513 original media paths, including `state.dat`, all
109 canonical perf pins and runtime/module provenance unchanged. Evidence
stays ignored and below 250,000 bytes, with `result.json` written last. Only
this owned note is committed and immediately strictly pulled/pushed.

No download, snapshot/WARP, module/facts/media copy, timing experiment, Boat,
worker, guest edit, emulator patch, Wine reference, rejected-action retry or
deployment occurred. Box ID/state/expiry/create/delete/stop receipt are all
null. Ownership is released and this single-task worker stops after publication.
