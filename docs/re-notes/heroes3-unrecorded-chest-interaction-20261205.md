# Heroes III newly observed chest reward (2026-12-05)

Windows 98 emulator compatibility engineering through ordinary guest mouse
input. No guest patch, cheat, Wine reference, CPU measurement, worker or box.
Evidence: `scratch/runs/heroes3-unrecorded-chest-interaction-20261205T214610/`.

The first original scope normally restores retained S5203 without recording.
The personally inspected initial image shows Day6, gold23000, the boat near
the coast and the Sea Chest at(240,315). Two balanced mouse gestures target
that chest. Separate move/down/up edges are consumed at5203/5208/5212 and
5217/5222/5226. Every step request releases at most FIVE TOTAL batches; each
matching ACK is followed by a read of the persistent host nonce and batch.
The exact controller and nonce/input/quit syntax first pass on a harmless
actual CLI fixture, including a maintained quiet checkpoint, END, closed
writer and ordinary quit/native0/bothEOF.

Useful images are taken during the original interaction:5217,5241 and5271
show targeting, a path and boat movement. At5311 the personally inspected
dialog says **Sea Chest**, offers **1500 gold**, and displays one checkmark.
An ordinary balanced gesture at(400,446), consumed5311/5316/5320, accepts it.
The settled5345 image shows **24500 gold**, Day6 and the chest gone. This is
new evidence from this scope, separate from historical SeaChest1500/gold24500.
All resource counters other than gold retain their displayed values.

`tools/heroes3-checkpoint-capture.cjs` requests a quiet checkpoint and returns
the actual saved batch **5346**, verified against the WASNAP container.
The first scope sends ordinary quit and closes with runtime/native/overall0,
both EOFs and no native leaks. Its82 commands have82 matching ACKs.
The source266 pins, Node20 runtime, module0408, save044349, prepared24 media,
negative metadata and original clock/configuration are preserved:200000
blocks/batch, one thread slice,100ms/batch. No metadata or runtime bypass.

## Reusable checkpoint and excluded recording

The second and last original scope normally restores S5346. Its initial PNG
is byte-identical to `unrecorded/checkpoint.png`. Offline Node24 alignment
checks the full512MiB memory and all4410 saved mutable globals in every
instance against the original WARP SNAP, plus the zero added run-depth
global (4411 recorder globals). The ordinary guest route has created two more
instances: this checkpoint has **14 actual instances**, all14 checked.
Neither the snapshot nor its metadata is edited. Node24 reads offline
checkpoint evidence only; the original game runtime remains Node20.

Only after the reward is observed, a finite **5346..5426** recording is
attempted:80batches, intended8guest seconds. A normal mousemove to(599,300)
is consumed at5346. The first n=5 step, request
`ac840988094d526841460efd51e00489-5`, exceeds the180s ACK deadline.
Its completion is **UNKNOWN**; last acknowledged batch is5346. There are
five commands and four matching ACKs. No request is resent, no dead endpoint
is contacted and no third original scope is run. Native cleanup kills the
failed runtime with SIGKILL; both EOFs arrive and native/overall exit1 with
no leaks. The failed scope is retained honestly beside the successful reward.

The62,914,560-byte partial WARP has one14-instance globals endpoint, no END,
no post-input PNG and no before-quit writer closure receipt. It is excluded
from FULL replay and canonical qualification. Neither original V8/SM FULL
validation nor the maintained canonical loader is called on this incomplete
recording. No new canonical recipe is published. The exact reproducer is
`capture/command.json`, `capture/driver.cjs`, `controller.cjs`, the immutable
S5346 checkpoint and the command/ACK journals. This bounded recording failure
does not undo the separately observed unrecorded reward or the aligned normal
restore. The slowdown's underlying cause remains UNKNOWN; no concrete
emulator defect or speculative production fix is claimed.

Each original scope has600s runtime/180s admission/780s overall bounds, global
weighted emulator locks and the maintained native supervisor. Actual /home
free space remains above1.5GB. All old canonical, rejected and UNKNOWN evidence
and foreign recorder WIP remain unchanged. CPU is null. Box ID/state/expiry,
create/delete times and stop receipt are null. Final closure, publication and
evidence receipts are retained; `result.json` is written last after owned
processes and the board watcher close and the lock holders exit.
