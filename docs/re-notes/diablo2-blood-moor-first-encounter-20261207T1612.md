# Diablo II: first Blood Moor encounter, 2026-12-07 1612

**One ordinary encounter kills a visible Quill Rat and earns 21 XP.** The
Barbarian retains 55/55 life. The same native enemy is type1/class63/id13,
unit36574716, in room35002660. Its client life field falls from32768 to0,
and mode changes from2 to12. The fourth personally reviewed frame shows the
fallen spined creature beside the standing hero. The player gains native
stat13=21, matching the original monster table's21 XP. Client life32768 is
reported raw; it is not a claim that the rat had128 server hit points.
No drop, pickup, Den entrance or quest completion is claimed.

This is Windows98 emulator compatibility engineering through ordinary guest
inspection, movement and attack input. No guest writes, forced calls or media
changes occur. Evidence is
`scratch/runs/diablo2-blood-moor-first-encounter-20261207T1612/`;
the separate per-app entry is
`scratch/perf-suite/diablo2_demo/blood-moor-first-encounter-20261207T1612.json`.
The [1596 handoff](diablo2-cross-western-boundary-to-wilderness-20261207T1596.md)
is inherited progress: this task does not count the camp crossing or accepted
Den quest again.

## Exact restore and actual interaction

The sole restored game uses1596 `original/first.wasnap`, FIRST6279,
21,893,356 bytes, SHA-256
`8be0c76d7930a09162c7a947aafb6f50729827c5cbd05c31a892499d0f8d3d82`.
The exact manifest and fingerprint are retained in `exact-path-manifest.json`
and `input-container.json`. Published runtime is
`c0bedd47b47124532680de0fa1498f315e87689b`; compilation base is
`d796d3f55ed92693fa067d32f11d5785cfc0f0ac`. Historical canonical module SHA-256
is `46144a11e52cb8ff66f4e37b8ef321ab62c723a285ef89cc06507b257cf25c22`;
actual compiled snapshot twin is
`c8965cc377438c2afa120c8964e88dc731bca3ab0d9452076e6d40292c9740f8`.
Node24.22.1, all6154 source pins,153 compiler inputs and25 media pins pass.
There is no remint or current-main equivalence claim. Fingerprint arguments
remain app=diablo2_demo, batch-size50000, clock=batch, tick200, entropy42,
repaint10000. Media paths remain referenced, without copies.

After all host serializers and before STEP, the actual restore observer proves
all536,870,912 memory bytes including zero pages, all4415 globals in each of
three identified instances, zero run depth, and all19 complete canonical JSON
parts and every blob. Exactly40 reaches6319 at actual5184.3070,4672.9277,
wilderness room5160,4640. The personally reviewed first frame shows the Blood
Moor label and entry banner, agreeing with the inherited native level2 room.
Before game creation, initialized finite monotonic timing, repeated-require
observer idempotence, equal19-digest/corrupted-JSON negative control, explicit
empty-env/argv Worker and FD checks pass. Focused loader, watchdog, observer,
name, route and codec checks pass. The supervised native input fixture passes
and quits normally before the original.

Ordinary Tab closes the map. A120-batch ground hold at0,160, then100 at0,180,
reveals a spined quadruped on the road. Native room+44 gives the first unit;
room+36/+40 gives the bounded neighbor array. Unit+52 gives actual16.16 path
coordinates and current room. Unit+104 points to this build's stat backing:
count at+64, then id/value pairs from+68. The correct native unit mode is+12;
the initial exploratory header's provisional `mode` at+16 is not used as
mode evidence. Raw headers are retained.

Original `patch_d2.mpq` member `data\global\excel\monstats.txt`, SHA-256
`cec2e68ef1fdcf27d397bc1234644452d2ea27d1ad32134bf3349f291e5d1546`,
row63 names QuillRat, IsAtt1, IsNPC0, IsCritter0, Killable1, Exp21. The selected
row fields and raw-life caution are retained in `native-class63-grounding.json`.
This grounds the enemy without guessing from a coordinate or sprite alone.

| Batch | Actual player position | Enemy consequence | Player consequence |
| --- | --- | --- | --- |
|6319|5184.3070,4672.9277|Offscreen native unit; no attack target assumed|55/55 life|
|6455|5159.5045,4682.8449|Approach only|55/55 life|
|6559|5133.3921,4696.4192|Visible rat at5132.0029,4703.9971|55/55 life|
|6569|5131.3830,4697.5582|Hover; rat5131.6052,4704.3948, mode2|55/55 life|
|6693|5131.5,4703.5|Same rat life0, mode12 at5130.5,4705.5|XP21,55/55 life|
|6734|5131.5,4703.5|Life0/mode12 persists after actual save+40|XP21,55/55 life|

The attack is a70-batch ordinary left hold at212,260, chosen from the reviewed
sprite and current native relative positions. Release is followed by ordinary
steps, then50 settle batches before checking the consequence. Five choices,
455 of650 advances, and four of four PNGs are used. No further original is
admitted and no endpoint is contacted after normal QUIT.

## Earned checkpoint and closure

All physical keys/buttons are up and queue0 before saving. A separate reserve
receipt and immediate driver checks pass the35MB reserve above1.5GB before
the sole save request. FIRST is quiet at6694,21,959,512 bytes, SHA-256
`e64b8e829c6d1c9c680d9b542f03119244fcef2915eea2072015337e67e346df`,
at this run's `original/first.wasnap`. The original continues exactly40 to6734;
life, XP and the same enemy consequence persist, then normal QUIT exits0.
Offline container checksums,3x4415 globals and all19 decoded HOST parts pass.
Fresh independent restoration of the new save remains OPEN under the one-game
constraint. No BEST is produced.

All13 non-hit-test input dequeues match dispatch tuples in order. New inputs
comprise one balanced key pair and three balanced mouse pairs. The snapshot
also restores an inherited mouse-up, consumed and dispatched at6279 before
new input. The first audit incorrectly compared total down/up counts, failing
3 versus4; that failure is preserved in `audit-initial-inherited-release-count.json`.
The corrected audit accounts explicitly for the inherited release and passes.
This is an evidence-audit correction, not a game/runtime failure or retry.
The first move's release dispatches at6464, after its2 requested settle batches;
it precedes the next mouse-down at6466. Final release dispatches at6641,
before the50-batch settle and finalallUPqueue0 inspection.

Finite900-second latest-Heroes admission takes slot3 without preemption and
releases it after closure. Root, keeper, independent finite watchdog, board
watcher and children join. The initial final audit verifies48 recorded PIDs
nonrunning or zombie and34 complete CRC-valid fsynced gzip streams; these are
sampled custody observations, not a complete kernel fork journal. Minimum
supervisor-sampled free space is recorded in `final-audit.json`, above1.5GB.
No foreign cleanup occurs.

Only this unique note is committed. Focused native checks pass; no maintained
code changes or new locked-build pass are claimed. Git, the entry exclusion
diff and owned-input patches preserve recovery. CPU/FPS are null. Current-main
A/C/R, input-bearing strict FULL WARP/END, presentation denominators, quiet
repeated V8/SpiderMonkey CPU receipts, browser/default Worker input/audio,
renderer parity, broad correctness and packaging remain OPEN. No heavy capture,
WARP, timed benchmark, Wine reference, deployment, temporary box or spawned
worker occurs. Box ID/state/expiry/create/delete/stop receipt are all null.
Foreign WIP and automatic-review rejected actions and parts remain untouched.
Artifacts and publication receipts precede final `result.json`.
