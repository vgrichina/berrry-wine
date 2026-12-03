# Dungeon Keeper connected Treasure Room progress — 2026-12-03

**One further ordinary placement visibly extended the first Treasure Room and
debited another 50 gold, 4950→4900.** The first objective remained visible.
The next upper neighbor had a red placement outline; the heart-side neighbor
was explicitly labeled **Dungeon Heart**. Remaining outward floor choices were
obscured by the left UI and bottom objective panel. No eligible further adjacent
floor or clearly identified panel-dismissal control was established. Stop at
batch462: no connected3×3 area or objective transition is claimed.

**Closure failed:** the outer launch session terminated with exit143 before
the queued stop command was processed. Quit ACK, stdin finish, both EOFs,
child close and native exit/no-leak receipts are unavailable. This is not a
clean runtime pass. Recorded PIDs are absent, a process scan found no surviving
route, and the held slot was subsequently free. No restart, alternate route,
or contact with the terminated endpoint occurred.

This is guest input/rendering compatibility engineering in the Windows98
WebAssembly emulator, not real-user input capture. Only ordinary balanced
mouse buttons, small relative movement and passive software-cursor reads were
used. No guest writes, forced calls, patched saves or synthetic progress.
No concrete emulator defect was discovered and no emulator fix was made.

Evidence: `scratch/runs/20261203-dungeon-keeper-connected-treasure-room-progress/`.
Predecessor: [first room construction](dungeon-keeper-first-treasure-room-construction-20261203.md).

## Personally reviewed route and continuation

The original164-request boot route is unchanged. The entire379-request prefix
through407 matches the maintained predecessor, after capture-path normalization.
Original screenshots, controls and assertion thresholds were not modified.

| Batch | Reviewed capture | Visible observation |
|---|---|---|
|391|`first-room-tile.png`|First construction: gold4950, display×1.|
|407|`final-room.png`|Same first room consequence and first objective persist.|
|418|`adjacent-floor.png`|Left/up neighboring floor: **Claimed area**, green placement outline; gold4950.|
|432|`connected-second-tile.png`|One balanced placement extends the room along the touching floor boundary; gold4900, display still×1.|
|446|`upper-adjacent-floor.png`|Next upper neighbor shows red placement outline; no further click.|
|462|`heart-side-blocker.png`|Other visible inward neighbor is **Dungeon Heart**, with ineligible outline; gold4900, same first objective. Stop.|

The first room's display×0→×1 is retained; the next connected placement leaves
it at×1. It is not interpreted as a tile count. Two debits and two placement
locations are established, not nine tiles. No second objective was followed.
The remaining floor-access limitation is a bounded visual/input blocker,
not evidence of an emulator defect or of impossible tutorial completion.
The visible panel arrows were not established as dismissal controls, so none
was used to force the panel away.

Continuation consumed **55 additional batches, 67 actual acknowledged control
requests and one successful placement click**, within1000/120/8 bounds. The
fifth authored command file requests stop only; it was not consumed. All446
completed requests match their raw successful ACKs; mouse down/up is balanced.

## Baseline and closure limits

The maintained batch288 assertion remains **FAIL, bottomOrange262**. The
diagnostic capture/statistics and unchanged test source preserve that failure.
Later construction does not make it pass. Normal controller/native exit1
propagation was planned but was preempted by outer exit143; neither exit1 nor
CLI exit0 is claimed for this run. The ordinary route caught its assertion and
entered the maintained continuation in the same live process.

The outer exec session ended while the controller waited between reviewed
commands. Its termination cause is unproven. Native supervision's final receipt
was also lost, so no complete descendant ledger or minimum native disk sample
survives. Postflight independently checks the recorded slot-holder and actual
CLI PIDs absent, no route matching the task path/app, and slot1 free. This
supports resource release, not the missing ACK/EOF/native guarantees. The
single run is closed; no recovery route was attempted.

## Build, inputs and evidence

The ordinary full `flock /tmp/wine-build.lock bash tools/build.sh`, maintained
`test/test-control-session.js` and actual `test/test-cli-di-mouse-control.js`
passed before gameplay. Both focused tests held a global emulator slot and
have native exit0/no-leak receipts. Build lock and focused slot were released
before the game. The registered app has `bigMemory:false` and takes one slot.

Qualified absolute Node24.18.1 compiled the current canonical2624624-byte
module SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
The run retains tested Git, strict compiler provenance, binary source diffs,
actual255-file CLI read audit, original168 media pins and27 mounted standard
inputs including System.fon. Original media and standards match postflight.
One unrelated admitted review JSON changed during the run:
`tools/callback-ownership-reviews/~merge-box-sync-20261202.json`; this is
disclosed in postflight, not silently reported as zero source drift. Actual
CLI reads passed their original identities. No module or media was copied.

Declared finite guards: queue600s, actions1100s, ACK45s, independent
termination1150s, CLI1200s/2000 batches, native1240s plus30s cleanup,
step≤2000 and3MB CLI output cap. The unexpected outer termination arrived
earlier. Sampled disk observations stayed above6GB; the continuous native
minimum is unavailable. New evidence is below30MB; selected captures only.
Recovery uses Git plus retained source patches and hashes of existing inputs.

Only this note is published. There was no broad tracing, repeated glyph/static
investigation, snapshot, WARP, performance timing, browser, Boat box, download,
source hunt, worker, deployment or automatic-review rejection/retry. Box
ID/state/expiry/create/delete/stop receipt are all null. Evidence metadata is
written last; ownership and resources are released, then STOP.
