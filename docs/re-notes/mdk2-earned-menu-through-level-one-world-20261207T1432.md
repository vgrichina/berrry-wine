# MDK2 earned menu through level-one preload, 2026-12-07

Evidence: `scratch/runs/mdk2-earned-menu-through-level-one-world-20261207T1432/`.
This is Windows 98 emulator compatibility engineering using the original MDK2
guest, passive memory inspection and ordinary balanced keyboard input. No game
code, Lua, media, configuration or guest memory was changed. No worker spawned.

The single restored original starts from [1376's earned New Game
menu](mdk2-level-loading-to-responsive-gameplay-20261207T1376.md), actual S1001,
SHA-256 `fd087afaf1acc54fc3f39800ee3d4b9c67efa6e23210456a8d8069990276678a`.
Its exact module is `54a1a1a1ea673a95535964540893cb01ad7f49ab2e24dfacc759c9b300b16a6b`,
snapshot twin `9d8b3a949dffa100266ee72e72454d1b5e7e399f0608e1f7ea51596d7a60ce91`,
and source Git `5345c611b6657b5bbe4255500d19dd3aa49ba799`. The scoped Git loader,
descriptor sealing and inherited empty-environment Worker check exclude foreign
WIP without a source-tree copy or mutable fallback. Full source and actual-read
hash audits pass. These are historical earning sources, not a current-HEAD claim.

The explicitly approved actual executable is Node **v24.22.1**, at
`/opt/actions-runner/externals/node24/bin/node`, SHA-256
`e32e2d16081cf644f88392934288086e7662529d0d43277c34f7aad2207cfafb`.
It matches the executable that earned the save. No v24.18.1 claim is made.
The original installer, 26 authentic payload files and separate 88-byte GL
configuration remain pinned in place, with stock guest cwd `c:\mdk2demo`.

Before any restored STEP, after all host serializers, strict comparison passes
for all 536870912 memory bytes, including 121620 zero and 9452 nonzero pages;
all 4415 globals in both native instances; and all 19 complete canonical host
JSON parts and blobs. The continuation reaches exactly S1041, forty after
S1001. Native preflight checks cover the loader, descriptor/Worker seal,
snapshot-negative cases, menu and relative input, clock/control, passive DI
fallback and manager observers, native custody/lifetime/sender auditing and the
bounded controller. No production code change or new full-tree build is claimed.

New Game and Medium are personally reviewed. Balanced WM VK13 presses select
them. Observed native DirectInput fallback returns distinguish pressed from
released; raw `-1` alone is never called pressed, and observers add no polls.
Two later balanced Escape presses traverse the reviewed comic and lounge
cinematic. Their ordinary WM delivery and scene changes are distinct from the
Enter-specific DI observations; no Escape DI-poll witness is claimed.

| Batch | Phase | Remaining requests | Completed bytes |
| --- | --- | ---: | ---: |
| 1706 | first l1 preload | 184 | 2484802 |
| 2206 | first l1 preload | 167 | 4985990 |
| 2706 | first l1 preload | 82 | 7197675 |
| 3200 | first l1 preload | 41 | 9262607 |
| 3600 | first l1 preload | 9 | 10970264 |
| 3700 | first l1 preload | 2 | 11307278 |
| 3741 | opening comic, loadFlag zero | 0 | 11352133 |
| 3931 | next l1 preload after lounge cancel | 24 | 39136 |
| 4081 | next l1 preload, enumeration continues | 46 | 1054560 |
| 4481 | next l1 preload | 24 | 2964760 |
| 4881 | launch/fall cinematic, loadFlag zero | 0 | 4304702 |

Both preload phases complete. The second phase creates a new Level object and
resets its byte counter; those counters are not added or treated as a regression.
The opening comic loses its LOADING cover, the lounge renders Kurt, Max and
Hawkins with dialogue, and the next cinematic renders Kurt in a mechanical bay.
At S5122 the original Save table still holds a live movie-cancel object and the
Level table contains its normal intro/tutorial callbacks. Their existence does
not prove callback execution or player control.

Useful quiet saves are retained at actual S2707, S3701 and S4882, each followed
by exactly forty original advances to S2747, S3741 and S4922. Container integrity,
two arrays of 4415 globals and all 19 host parts pass offline checks. The S4882
post-preload cinematic save is SHA-256
`3e19e7c164c4ebd64e5ad95679296ffb89f7375bb059e87537a11b15cdfe75cd`.
These are loading/cinematic checkpoints, not gameplay FIRST/BEST. Their fresh
native restoration remains untested in this single-original task.

Offline audit mistakes are retained: default Node 20 cannot decode the zstd
save; one checker initially expected no Git-base field; another expected two
GLOB chunks instead of the actual one JSON chunk containing two instance arrays.
Corrected read-only checks pass on the approved Node. These were not game-runtime
failures, automatic-review rejections or reasons to reopen a closed endpoint.

The exact next boundary is
**MDK2-L1-INTRO-CINEMATIC-ACTIVE-AT-5501-20261207T1432**. At the final cut the
resource queue and active request are zero, completion is one, loadFlag is zero,
and the pending scheme is null. Save still holds its original movie-cancel
object. The final personally reviewed frame shows the bay open onto Earth and
Kurt in a changed launch/fall pose. This is advancing cinematic animation, not
a demonstrated hang, unsupported API or causal emulator defect. Cinematic
completion and responsive player control remain unproved. No generic fix is
justified, and there is no movement/jump/fire consequence or gameplay FIRST/BEST.

The latest useful quiet **diagnostic** checkpoint is actual S5461,
`original/latest-cinematic.wasnap`, SHA-256
`8763a562452e4e270144c64533fd32e81c2cac1ce7d8ca68b9a9cbfe96b302af`,
36265923 bytes. It advances exactly forty to S5501. Container integrity,
both 4415-global arrays and all 19 host parts pass; fresh native restoration of
this new checkpoint remains open. A separately authorized continuation should
use its exact earning source/module/media/arguments and repeat the complete
before-STEP restore comparison in a fresh custody scope. Do not reuse this
task's closed driver, mailbox or endpoints. No second original ran here.

One weighted 512-MiB slot was admitted through the finite 900-second latest
Heroes priority gate without preemption. The original advances exactly 4500
batches from S1001 to S5501, uses four input choices and eight reviewed PNGs,
and exits through normal Quit(0), within twenty minutes of admission. All eight
balanced keyboard edges have native dequeue and dispatch records. The final
input queue is zero, every key is released, and the passive Enter observer
retains 158 pressed and 587 released observations without extrapolation.

The worker's custody audit finds all 137 known PIDs nonrunning. Original,
outer, keeper, root, board watcher and independent finite watchdog are joined;
50 gzip streams pass CRC and fsync. Slot 1 is released, no further admission
is allowed, and minimum sampled home free space is 2003750912 bytes. Authentic
media/configuration and installer contract checks pass again after shutdown.
No failed/UNKNOWN runtime or stale-endpoint contact occurred.

Only this note is published. The unique per-app entry preserves unknown CPU/FPS
and refuses performance promotion. Gameplay restoration, FULL input-bearing
WARP, quiet-box repeated V8/SpiderMonkey CPU, browser input/audio and render
parity remain open. No heavy capture, benchmark, temporary box, Wine reference
or deployment ran; box ID/state/expiry/create/delete/stop receipt are all null.
Foreign WIP and rejected actions AND parts, including Disciples1380 closeout,
are preserved. Exact source metadata, relevant binary diff, owned-file patches,
recovery instructions, selected evidence and artifact seals precede result.json.
