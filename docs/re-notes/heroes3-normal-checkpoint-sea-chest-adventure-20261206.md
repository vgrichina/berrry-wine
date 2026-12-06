# Heroes III: strict S1453 restore and bounded chest-route blocker

This is Windows 98 emulator rendering/input compatibility work. The original
game receives ordinary keyboard and mouse controls; no guest binary or memory
patch, forced state, namespace omission or fingerprint bypass was used.

Evidence: `scratch/runs/heroes3-normal-checkpoint-sea-chest-adventure-20261206T000332/`.
Predecessor: published `77777562c`, early normal adventure checkpoint S1453.

## Restore and transport

The single original strictly restores
`scratch/runs/heroes3-early-normal-adventure-checkpoint-20261205T234702/game/first-adventure.wasnap`
(SHA-256 `e91517b21a1d4aa3ac0fc1c3657465436a1000856aa597e1734b4256c8f38745`).
Its complete `resume-recipe.json` is retained in this run with the exact original
arguments: Node 24.18.1, 512 MiB fixed memory, module0408, authentic GM1,
800×600, batch200000, tick100, frozen stdin, no build, snapshot-control and
the original strict snapshot-load. Admission is180s; native runtime is600s
with the CLI570s guard, global weighted slot1 and /home floor1.5GB.

The production format reader verifies all23 chunks and trailer offline.
A read-only wrapper around the public snapshot session API compares state
immediately after its original restore returns, before any control command:
all536870912 memory bytes and all4410 saved globals in each of8 instances
match exactly. Restored memory SHA-256 is
`dbb42cbf6216080c739e4d4806c4ec51a0a485cbd54a25338a7a5f1f4405cd93`.
Production restore checks all19 host parts. No return value, memory, globals,
fingerprint or namespace is changed by the observer. The restored PNG also
matches the predecessor's **after-save1453** PNG exactly; its first-map1452
image differs at494 pixels, so those different batches must not be required
to match. All77 installed VFS files, including stdole2.tlb, remain visible.

Before transport, refreshed pins cover229 actual transitive JS/JSON paths,
including MIDIhelper, dynamic build/watx-facts.json, tools/watx.js and all four
VM-loaded WATX compiler stages. Unrelated mutable tests are excluded. All141
unique actual loaded paths are pinned; final source and input hashes match.
The harmless fixture proves numeric39 down/up and balanced mouse down/up are
consumed and dispatched, then quits normally. Immutable nonce and digested
request/reply identities bind every command; each request allows at most five
TOTAL guest steps. Fixture9 and original279 requests all match; their wire
ledgers contain24 and566 matching acknowledgements respectively.

## Personally observed bounded route

1. At restored1453, Orrin is aboard ship beside the obelisk, day5,
   gold23000. The nearby chest is visible at approximately(240,315).
2. Send numeric69(E) down at1453, step3, release at1456 and step25.
   Capture1481 still shows day5. Step150 and capture1631, then step1050
   and capture2681: still day5/gold23000, no warning or reward dialog.
   There is no second end-turn attempt.
3. Move pointer to(240,315), step15, left-down, step4, left-up, step25.
   At2725 the status bar says **Sea Chest**, with a route arrow and sail
   cursor marked2. Repeat that ordinary click sequence once. At2769 the
   ship remains in place and the same route is visible; day5/gold23000.
4. The supported control snapshot at2769 reports physical inputs up,
   focus/main window0x10001, no modal window/native dialog. Quit normally.

The first blocker is the single early E attempt producing no visible turn
transition after1228 settled batches, followed by two chest orders plotting
a route without sailing. The reason for the end-turn nonresponse is **not
established**. There is no claim of an emulator defect, reward, sailing
progress or gold increase. The earlier fresh route clicked the map before
its successful E at2460; this attempt sent E immediately after restore.
That ordering difference is a future investigation lead, not a proven cause.
This bounded task stops with one end-turn attempt, two movement orders and
zero reward/dialog interactions; it does not issue another E or restore.

## Closure and preservation

Both fixture and original ordinary quit return guest/native0, both output
pipes reach EOF, and native supervision reports no termination or leaks.
All seven runtime/watcher identities are absent; slot1 releases after native
closure. Minimum sampled /home free space is2118172672 bytes. The later
documentation watcher is also stopped and checked separately before final
publication. The protected predecessor artifacts, module0408, authentic GM1,
all game media and normal S1453 rehash unchanged. Historical incompatible
S5346 is never restored or altered.

No maintained code change, build, WARP recording/replay, CPU measurement,
new checkpoint, copied game media/module, worker or Boat box is involved.
Box id/state/expiry/create/delete/stop receipt are all null. Evidence includes
the Git revision, relevant source diffs, new-source patches, actual arguments,
nonce ledgers, selected personally inspected scenes, exact restore comparison
and closure receipts. `final.txt` precedes `result.json`, written last.
