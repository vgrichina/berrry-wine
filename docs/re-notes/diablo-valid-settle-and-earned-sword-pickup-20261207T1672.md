# Diablo sword pickup: corrected controller, reserve gate stopped pickup

The sword was not collected. The owned run controller now omits zero-credit
steps, and its native preflight executes the shared outbound click/hold
composition through consumed final releases and QUIT. The sole restored game
passed strict restoration and freshly identified the genuine Short Sword122 at
(74,61), including a reviewed rendered label. The separate pickup reserve ACK
was false, so no pickup, inventory opening, equipment change or save was sent.
Normal QUIT completed at5938 with all physical/async keys and buttons up and
the input queue empty. This is Windows98 emulator compatibility engineering.

Evidence: `scratch/runs/diablo-valid-settle-and-earned-sword-pickup-20261207T1672/`.
Per-app entry:
`scratch/perf-suite/diablo_demo/valid-settle-and-earned-sword-pickup-20261207T1672.json`.
CPU and FPS are null. No maintained code changed; no new locked build is claimed.
Publication contains this unique note only. The corrected controller is an
ignored run input retained in the owned additions patch.

The1664 note at56c96d99a2 and1556 manifest were read. 1664 remains closed: its
20-batch inventory click queued mouseup then called invalid `step(0)`, closing
before pickup or ordinary QUIT. No historical endpoint or old1124 finalization
was contacted. The fresh controller shares `sequence.cjs` with its native
preflight: click20 queues release without a zero-credit settle; a following
positive5 consumes it. Native checks also execute click40, key holds20 and5,
exact5/20 step boundaries, final keyup consumption, bounded175 total credits,
allUP/queue0 and QUIT. No transport ACK is fabricated; this is native sequence
execution, not a guest click qualification. The actual game did not exercise a
click because the reserve gate failed before one could be sent.

Before the game, native focused checks passed for initialized finite timing,
observer idempotence, equal19-digest/corrupt-run-loop negative control, complete
canonical JSON/blob/final-zero-byte rejection, sealed descriptors, empty-env
Worker, scoped source loader, fake-clock control and all four original media.
Every planned query shape was evaluated with the same direct-eval parameter
scope as the CLI in a context without `require` or `Buffer`. All6155 pinned Git
blobs and actual source reads checked. No source/media substitution, remint,
source-tree copy or Wine reference run occurred.

The exact1556 BEST5878 was authenticated against its manifest:23357681 bytes,
SHA256 `8ccc1a971ffd1aeaa906e3482359d4c09ab02c1732f936d6dde6d6e775c9c89d`.
Its original path is
`diablo-cathedral-isolated-enemy-encounter-20261207T1556/original/best-earned.wasnap`.
Historical source90ccf23e7a7e4c044e3998875aa2db26d41219f9, canonical module
e88d7fc5fb8bbf15d8487b601c04b2d39b3e6fbdabf6b62c7ec3d76461cc5151 and
twin6a4d274fffb71116b6ceb68cf081aea1937b788b5c034ea7a5ae3a1a766d8174 were
retained unchanged. Node24.22.1 and exact fingerprint arguments/media4 remained:
cooperative512MiB, async multimedia timer, batch200000, batch clock50ms,
repaint20,640x480 software DirectDraw. This is the earning runtime, not HEAD.

After ALL serializers and BEFORE STEP, strict comparison passed every512MiB
memory byte including120932 zero pages, all4415 globals in each of3 instances,
and all19 complete canonical host JSON objects and every blob. Instance
identities and run-depth checks agreed. Exact40 reached5918. Initial player
(73,61), HP3840, inventory Potion of Healing1 and floor5 matched. Carver45 was
already0HP; no new kill is credited. Living enemy9 occupied the former death
tile(73,62); the sword tile(74,61) had no creature occupancy.

An ordinary mousemove(352,176), followed by20 batches, was consumed and entered
DispatchMessage. At5938 actual cursor(74,61) selected floorID122, object-1 and
monster-1. The reviewed sole PNG shows SHORT SWORD (2-6). The live floor roster
independently distinguishes this new drop from old sword124 at(28,31), despite
their shared seed13855292. The original potion, all five floor records and
inventory grid remained byte-for-byte unchanged. Player HP3840/idle0 persisted.
Unqualified equipment candidate scans remain unqualified; one candidate byte
changed10to9 during neutral advances. An overbroad initial offline audit
comparison caught that change; its failed assertion source is retained, and the
corrected audit compares actual inventory/grid/floor records without claiming
those candidates are equipment. No live query was retried.

The precise blocker is **DIABLO1672-PICKUP-RESERVE-26MB-SHORT**. Separate native
pickup reserve ACK at20:18:20 UTC reported available1518587904 versus
required1545000000, a26412096-byte shortfall. No false-reserve action was
submitted, no save was requested, and no foreign cleanup was attempted. The
game closed normally and honestly unsaved. Genuine inventory consequence,
qualified equipment review and earned save remain open.

Finite900-second latest-Heroes-priority admission took slot1 without preemption.
The sole game used60/500 advances,0/8 choices and1/4 PNGs. Every command was
acknowledged, including ordinary QUIT. Original, driver and outer exited0;
native supervisors, keeper, root, board watcher and finite watchdog joined.
Known owned PIDs were nonrunning; gzip streams reached EOF with CRC/fsync
checks, and slot1 released in finally. Minimum native free space remained above
1.5GB. All source/module/snapshot/media identities rechecked after closure.
No additional game, heavy capture, WARP, timed benchmark, worker, public deploy
or box was used. Box ID/state/expiry/create/delete/stop receipt are all null.
Foreign WIP and automatic-review rejected actions AND parts were preserved.
Result metadata is written last. Stop this single-task worker.
