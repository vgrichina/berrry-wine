# Elasto Mania: first Flat Track crest crossed, 2026-12-02

**One fresh original run earned Warm Up, entered Flat Track and visibly
crossed its first crest with short throttle intervals and brief braking.**
I personally viewed both wheels fully beyond the crest at batch 2413 and
further forward at 2423, then explicitly quit. The bike was upright and
airborne; safe landing, collection and second-level completion are unproved.
Evidence: `scratch/runs/20261202-elasto-flat-track-controlled-crest/`.

These are ordinary guest controls inside the Windows 98 WebAssembly emulator,
not real input capture. I read `CLAUDE.md`, TODOS Dashboard requests, relevant
game/build/CLI/workflow guidance, the original installed `Elma/Readme.txt`,
and the [prior crest approach](elasto-flat-track-first-obstacle-20261202.md).
I personally viewed that note's three selected images: start, near crest 2422
and rollback 2620. Its rollback cause remains unknown; no emulator defect was
established. No guest state, binding, media or emulator code was edited.

The original manual specifies Up acceleration, Down blocking both wheels,
Left anticlockwise rotation, Right clockwise rotation and Space reversal.
Food and exit contact requires a wheel or helmet, and all food must be
collected before the flower completes a level.

## Fresh route and personally viewed crossing

The registered original `elasto_mania` booted with the canonical maintained
module, 200000-block batches, tick 16, copy-superops, entropy seed 42,
cooperative scheduling, 640×480 and frozen stdin control. There was exactly
one original run, no restart and no snapshot. `command.json` and compressed
commands/ACKs retain the literal invocation and all 222 matched requests.

The earned Warm Up route from the linked prior note was reproduced through
2110. I personally viewed `Level 1: Warm Up` and `You Made the Top Ten`.
Down 2110..2111 and coast to 2123 visibly selected `Play next`; only after
inspecting that selection did Enter 2123..2124 and settling to 2304 open the
same initial Flat Track scene. The exact Warm Up flower-contact batch is
unknown. Reviewed menu pixels were removed when selecting the three retained
riding images; their capture hashes remain.

At 2304 the bike faced left, with a low crest ahead and a tree beyond it.
I inspected each subsequent short interval before choosing the next input.

| Batch interval | Ordinary control and reviewed consequence |
| --- | --- |
| 2304..2324; coast 2326 | Up; bike began approaching the crest. |
| 2326..2346; coast 2348 | Up; front wheel rose modestly on the approach. |
| 2348..2363; coast 2365 | Up; bike remained upright, closer to the rising side. |
| 2365..2367; coast 2369 | Down; brief two-batch wheel lock. |
| 2369..2384; coast 2386 | Up; front wheel reached near the crest, rear remained to its right. |
| 2386..2401; coast 2403 | Up; front wheel passed the crest, rear was near its top. |
| coast 2403..2413 | Both wheels became fully left of the crest; retained crossing image. |
| 2413..2415; coast 2423 | Down, then coast; bike continued left, upright and airborne; crest passed beyond the right edge. Retained final image, then explicit quit. |

No Flat Track rotation or reversal was needed. At 2413 the crest is near the
right side of the image, behind the complete rear wheel as well as the front
wheel. The 2423 scene shows further forward travel relative to the terrain.
This establishes crossing, unlike the preceding near-crest image and rollback.
It does not establish a safe landing or explain that earlier rollback.
No apple/flower contact, collection, second-level finish or new failure screen
was observed. No physics patch is warranted by this evidence.

Three selected 320×240 PNGs remain: `01-flat-track.png` at 2304,
`02-crest.png` at 2413 and `03-progress.png` at 2423. I personally viewed them
and the intermediate observations. Intermediate images reused filenames and
their pixels are not retained; ACKs and transient original hashes remain.
Full-size captures were transient and immediately reduced 2:1 by nearest
neighbor sampling. Final palette compression was verified RGBA-identical.
No frame series or video remains.

## Build, closure and preservation

The same sole supervised `flock -w 2400 /tmp/wine-build.lock` request retained
its queue place and acquired the lock. Admission found 9,030,729,728 bytes
free against 1,508,087,376 required: the 1,500,000,000-byte floor, measured
7,837,376-byte build/transient workspace and 250,000-byte evidence reserve.
Current provenance justified excluding already allocated unchanged module
and combined-WAT outputs from new writes.

The full build passed under that lock, held through the entire game.
Maintained provenance verified all 152 compiler inputs before gameplay and
after closure. Canonical `build/wine-assembly.wasm` was 2,624,624 bytes,
SHA-256 `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`;
facts SHA-256
`7d4c8d5db1a31e9f1e80a4c0c7b3f084cce3b4ab5ac6bd245d0f18fb5cbd6b23`.
Neither was copied. Exact tested Git identity, relevant binary diff, the
untracked runtime-file patch and 224 unchanged runtime pins describe the
shared checkout; foreign work was preserved.

The game took one free weighted emulator slot and used
`tools/native-supervise.cjs`, with CLI 420/native 450/cleanup 460-second bounds.
The 100 ms sampled disk guard recorded a minimum 8,841,125,888 bytes, without
trigger or failure. This also exceeds the later board-relayed 6GB floor;
the actual configured guard was 1.5GB. Samples do not prove continuous free
space between samples. These are resource/lifetime bounds, not performance
measurements.

All 222 requests have matching ACKs and balanced key edges. Explicit quit at
2423 received `{"quitting":true}`, stdin ended, and the actual CLI child
closed exit 0 with both stdout/stderr EOFs. Controller, scope, build, game and
queue receipts record exit 0; native receipts report no leaks and tracked
processes were nonrunning. The outer terminal tool later reported exit 143;
its sender/cause is unknown, and it does not replace the completed child and
supervisor receipts. No retired endpoint was contacted. Locks were released.

Control-session, native-supervisor and disk-guard focused checks passed.
Postflight verified all 513 original media paths, including `state.dat`,
all 109 canonical perf pins and runtime/module provenance unchanged.
Small ignored evidence is checked for schema, containment and artifact hashes,
with `result.json` written last. Only this owned tested note is committed and
immediately strictly pulled/pushed.

No download, snapshot/WARP, module/facts/media copy, timing experiment, Boat,
worker, guest edit, emulator patch, Wine reference, rejected-action retry or
deployment occurred. Box ID/state/expiry/create/delete/stop receipt are all
null. Ownership is released and this single-task worker stops after publication.
