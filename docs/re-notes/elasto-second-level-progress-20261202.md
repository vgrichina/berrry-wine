# Elasto Mania: earned Warm Up to Flat Track, 2026-12-02

**One fresh original run completed Warm Up, selected Play next normally, and
rode left across Flat Track before failing to finish.** No apple collection,
flower contact or second-level completion was established. Evidence:
`scratch/runs/20261202-elasto-second-level-progress/`. This is gameplay
compatibility evidence, not release qualification or a performance result.

This task exercised ordinary guest controls inside the Windows 98 WebAssembly
emulator; it captured no real user input. Before starting I read `CLAUDE.md`,
Dashboard requests, game/CLI/workflow/build guidance, the earned-flower note,
the complete preceding earned route, and the original installed
`Elma/Readme.txt`. I personally viewed that note's three selected tree,
flower-approach and completion PNGs. The manual specifies Up acceleration,
Down wheel lock, Left/Right rotation and Space reversal; food and exit contact
requires a wheel or helmet, and all food must be collected before the flower
can finish a level. No guest state, binding, media or emulator code was edited.

## Fresh completion and actual menu selection

The registered original `elasto_mania` booted from its unchanged original
media with the explicit canonical module, 200000-block batches, tick 16,
copy-superops, entropy seed 42, cooperative scheduling, 640×480 and frozen
stdin control. No endpoint, save or snapshot from an earlier run was used.
`command.json` and the compressed commands/ACKs retain the literal invocation
and all 246 matched requests.

The complete earned route from
[the flower-after-headroom note](elasto-flower-after-headroom-20261202.md)
was reproduced through tree batch 1793, including the apple-position approach
at 1349 and early brake at 1550..1558. The preceding flower note supplied
Up 1793..1863, Down 1863..1871, coast to 1883, Up 1883..1895 and coast to
2030. Intermediate Warm Up captures were omitted. The fresh 2030 capture
showed only the green menu background. After another 80 batches,
`01-warmup-result.png` at **2110** visibly showed `Level 1: Warm Up`,
`Play next` and `You Made the Top Ten`. This establishes earned completion;
the actual flower contact batch remains **unknown**.

Down 2110..2111 and coast to 2123 visibly moved the menu pointer to
`Play next`. I personally inspected that selection before Enter
2123..2124. After settling to 2304, `02-second-level.png` showed a new
riding scene: bike on the right, a low ridge ahead to the left, and a tree
farther left. The later result screen identifies this as **Level 2: Flat
Track**. Menu transition alone is not the useful gameplay evidence below.

## Flat Track riding and honest furthest consequence

Ordinary balanced inputs moved the bike and scrolling terrain left through
the new level. The exact route was:

| Batch interval | Ordinary control / observed consequence |
| --- | --- |
| 2304..2349; coast 2359 | Up; bike approached the first ridge, tree moved right on screen. |
| 2359..2379; coast 2389 | Up; bike airborne at the ridge. |
| 2389..2391; coast 2419 | Left; steep pitch change beside the tree. |
| 2419..2422; coast 2432 | Right; bike returned toward an upright descending attitude. |
| 2432..2457; coast 2467 | Up; bike reached the tree-lined trough. |
| 2467..2507; coast 2517 | Up; bike partly occluded by the tree, terrain continued scrolling. |
| 2517..2577; coast 2587 | Up; bike passed beyond the starting tree into further rolling ground. |
| 2587..2588; coast 2600 | Left; airborne pitch correction. |
| 2600..2601; coast 2616 | Right; brief counter-correction. |
| 2616..2651; coast 2661 | Up; a further airborne scene beyond the tree. |
| 2661..2662; Down 2662..2670; coast 2678 | Left then wheel lock; captured riding scene appeared unchanged. |
| coast 2758 | Result: `Level 2: Flat Track`, `You Failed to Finish!`. |

I personally inspected the adaptive small captures at each listed checkpoint.
These establish actual second-level driving beyond the initial ridge and
starting tree. **No reviewed scene showed a visible apple or flower to target,
and no collection was proved.** The requested apple/flower-directed
consequence was therefore not achieved. The precise failure/contact instant
and cause are unknown; this ride supplies no evidence of an emulator physics
defect. There was no restart or second ride.

Three selected 320×240 PNGs remain: Warm Up completion, initial Flat Track
scene and final Flat Track failure (`03-progress.png` contains that result).
The intermediate riding images and selected-menu image reused those filenames
and were replaced; their capture ACKs and transient original hashes remain,
but their pixels are not retained. Thus the retained PNGs alone do not
independently show the intermediate riding route. Each full-size capture was
transient and immediately reduced 2:1 by nearest-neighbor sampling. Final
palette compression was verified RGBA-identical. No frame series or video
was retained.

## Admission, build, closure and preservation

One supervised `flock -w 2400 /tmp/wine-build.lock` request retained its place
and acquired the lock without retry. Its one actual admission found
**1,543,663,616 bytes free**, requiring **1,508,087,376**: the actual
1,500,000,000 floor, conservative build/transient workspace 7,837,376 and
250,000 retained-evidence reserve. Workspace included rounded metadata/facts,
3 MB slack and 1,294,336 transient capture bytes. Maintained current provenance
allowed already allocated unchanged module/combined-WAT outputs to be excluded
from new writes; replacement sizes were also measured for a stale-provenance
case. The lock covered the full build and the entire game scope.

Full build passed. Maintained provenance verified all 152 compiler inputs
before gameplay and after closure. Canonical module `build/wine-assembly.wasm`:
2,624,624 bytes, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`;
facts SHA-256
`7d4c8d5db1a31e9f1e80a4c0c7b3f084cce3b4ab5ac6bd245d0f18fb5cbd6b23`.
Neither was copied. Exact tested Git identity, relevant binary diff, the
untracked runtime addition patch and 224 unchanged runtime-file pins describe
the shared checkout. Unrelated new tools/cache additions were removed from
the retained patch; foreign work in the checkout was preserved.

The game used one free emulator slot and `native-supervise.cjs`, with CLI
420/native 450/cleanup 460-second bounds. The 100 ms sampled actual disk guard
had minimum **1,540,767,744 bytes**, no trigger and no failure. Samples do not
prove continuous free space between samples. These are lifetime/resource
bounds, not performance measurements.

At 2758 explicit `quit` received `{"quitting":true}`, stdin ended, and the
CLI closed exit 0 with both stdout/stderr EOFs. All 246 commands have matched
ACKs and all key edges balance. Controller, game, build and queue closed exit
0; native receipts report no leaks and tracked processes were nonrunning.
The build/emulator locks were released. No failed or retired endpoint was
contacted.

Control-session, native-supervisor and disk-guard focused tests passed. Final
checks proved all 513 original media paths (including `state.dat`), all 109
canonical perf pins and runtime/module provenance unchanged. Only this owned
note is committed and immediately strictly pulled/pushed. Ignored selected
evidence is compacted below 250,000 bytes, with `result.json` written last.

No snapshot/WARP, module/facts/media copy, download, timing experiment, Boat
box, worker, guest edit, speculative emulator patch, Wine reference,
rejected-action retry or deployment occurred. Box ID/state/expiry/create/
delete/stop receipt are all null. Ownership is released and this single-task
worker stops after publication.
