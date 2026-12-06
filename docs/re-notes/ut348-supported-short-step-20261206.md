# UT348 exact S1432: one forward batch, no displacement

Run `scratch/runs/ut348-supported-short-step-20261206T025830/` completed one
unchanged exact S1432 restore and one balanced forward input held for exactly
one batch. **Safe movement was not demonstrated:** all seven bounded pawn
observations remained at `(747.0867919921875, -481.45196533203125,
1963.800048828125)` with velocity `(0,0,0)` and Physics1 (Walking). No second
movement input or original attempt occurred. This is Windows98 emulator
compatibility/input engineering; native layout reads establish emulated guest
gameplay state only.

The complete `checkpointPlan.restoreArgs` from
`ut348-playable-checkpoint-bot-encounter-20261206T004518/route.json` was preserved,
including its historical `--save-vfs` path. Before launch, all ten local
fingerprint settings matched the saved META. The two historical output files
were claimed, SHA-pinned and preserved; this attempt's outputs were retained
separately and the originals restored afterward. Strict restore checked every
page of512MiB, including saved-zero pages, all4411 saved globals in each of four
instances, and production equality of all19 host parts. No equality bypass
occurred. Snapshot SHA remains
`90339e10fd435f2a4f73f16a7deee267d281a2599982c69273d1841a8d87f4ad`;
module SHA remains
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.

The [proven local viewport root](ut348-rooted-local-viewport-20261206.md)
resolved the same pawn, with reciprocal client/engine and viewport/player links
and exact rooted pawn class. Only previously proved member offsets were read;
no root census, speculative offsets, guest methods or guest memory writes were
used. CollisionHeight stayed39, Base stayed`0x1d952d00`, and ViewRotation stayed
`(0,-25904,0)`. Native health and Floor offsets remain unresolved; health was
read from the production HUD, consistently100. Continuous foreground floor was
visible ahead across the selected initial, neutral and final captures. These
observations support stationary stability during this short interval; Walking
alone does not establish movement support.

Neutral batches1432→1433→1435 left the pawn unchanged. One immutable request
then submitted numeric `keydown:38`, advanced one batch to1436 and submitted
`keyup:38`. Further neutral observations at1437,1440 and1445 remained unchanged.
The original log shows down dequeued at1435 and up dequeued at1436, both routed
to hwnd0/main_hwnd; it does not show guest DispatchMessage delivery for those
edges. No input-delivery defect or cause of absent movement is established.
There were13 total original advances, one movement decision, no fall or observed
health loss, and no new checkpoint because no movement was verified. The
single held-forward-batch allowance was exhausted and the run stopped.

The harmless fixture passed every planned read expression against an isolated
host ArrayBuffer containing the proven root shape; this validates expression
syntax and exact read coverage, not UT state. It also executed numeric key38
edges, balanced mouse edges, opposite relative looks, snapshot inspection,
normal queued snapshot save completion at batch7, and ordinary quit. The
separate synthetic512MiB/4x4411-global restore fixture passed its negative shape
checks. Fixture look submission is not evidence of UT look behavior.

All397 source pins remained unchanged through cleanup. Both actual load logs
matched the same manifest (158 fixture and180 original records, MIDI included),
and all153 matching compiler inputs were verified with the retained module and
facts. Absolute Node24.18.1 and executable SHA
`f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`
plus zstd round trips were asserted on the runtime paths. Git identity, relevant
binary source diffs and owned new-file patches retain recovery without copying
modules, media or source trees.

Both guests completed ordinary quit with exit0/both EOFs and no native leaks.
All requests have matching immutable replies and raw ACKs; max5 TOTAL advances
was checked before transport. The final original client returned1 with
`scope closed/UNKNOWN`: its polling guard saw normal close before checking the
terminal reply. Raw quit ACK and matching immutable reply18 are retained.
That scope remained closed; no resend, stale contact or second original
occurred. No runtime signal intent or incoming supervisor signal was recorded;
the earlier historical SIGTERM sender remains UNKNOWN. The only task cleanup
signal was a journaled SIGTERM to the owned board watcher.

All six runtime launcher/controller/guest PIDs and the watcher are absent;
weighted slots released. Minimum sampled free home disk was3,289,276,416 bytes.
Documentation is the only tracked change. No maintained fix, full build, WARP,
worker, full dump, module/media copy, benchmark box or deployment occurred.
Box ID/state/expiry/stop receipt are null. `audit.json` contains the exact state,
transport, restore, dependency and cleanup checks; `result.json` is written last.
