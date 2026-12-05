# LF2 ordinary next match and retained movement, 2026-12-05

**Summary1540 restores normally, ordinary Enter starts the next match, and
P3 visibly moves right and left. Checkpoint1600 saves and restores normally.**
Evidence: `scratch/runs/20261205T001430-lf2-next-match-action/`.
This is Windows98 emulator compatibility engineering using ordinary menu and
keyboard controls. No cheats, private guest patches or guest memory writes.

## Observed route

The exact retained base module is SHA256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
The ordinary production runner loads the predecessor Summary1540, including
all19 host parts, without compatibility overrides. Personally reviewed
`restored-summary.png` shows the previous match's Summary and its Attack/Jump
prompt. P3 Attack is Enter13.

| Batches | Ordinary input | Reviewed consequence |
| --- | --- | --- |
|1540..1542, release to1550|Enter down2, up8|Character Selection overlay, Fight highlighted; Deep and both Johns retained|
|1550..1552, release to1572|Enter down2, up20|Fresh arena, all three players active and P3 full red HUD bar|
|1572..1587, release to1589|Right down15, up2|P3 screen position moves from about(258,389) to(472,389), arena scrolls|
|1589..1597, release to1599|Left down8, up2|P3 moves back to about(340,389) and faces left|
|1600|neutral, snapshot save|19-part durable checkpoint saved without refusal|

Coordinates are approximate screen positions from personally reviewed captures,
not identified guest position fields. CPU Deep also fights P2; this task makes
no claim of a P3 attack, health subtraction, kill or completed second match.
Bidirectional ordinary movement is the demonstrated player consequence.

## Save and normal restore

New `progress.wasnap` is5243251 bytes, SHA256
`58f243bde0e2a6626cf3492136ba6baf213724ebd5a4e02a09493010e0f7939a`.
The production container reader verifies every chunk and trailer digest. META
records batch1600, schema `e3e00e329920801b`,19 parts and one main instance.
A separate fresh ordinary scope restores it through all19 parts. Its
`restored-progress.png` equals `saved-boundary.png` byte for byte, SHA256
`94b2e678197563c7cb4cd5807a310804c2eb9eb564a5f4e45e4c4cc4353f236c`.
Five neutral batches continue to1605, with visible CPU combat animation.
This is normal restore verification, not strict deterministic continuation
comparison, all-memory/global verification or a new WARP qualification.

Use `restore-command.json` for the exact command. It references the retained
predecessor base module without copying game binaries or modules. Fingerprint:
`--app=little_fighter_2 --batch-size=100000 --clock=batch --screen=800x600
--tick-ms-per-batch=200`. Add ordinary bounded stdin control steps only after
acquiring the exclusive ordinary budget and one weighted global slot.
The maintained reduced three-fighter profile remains in use; the full stock
roster is not qualified.

All521 predecessor media/key-pin entries and12 frozen evidence identities
match after the run. `inventory.json`, `snapshots.json`, relevant Git binary
diffs and untracked source patches retain recovery identities. Current source
inventory differs from predecessor only in peer-owned `lib/snapshot/format.js`
(streaming writer work); this task never edits it. Source hashes are a
postflight inventory, not a prelaunch pin of each loaded JS byte. Both ordinary
restores were actually executed against the current shared host.

## Resources, limitations and closure

The exclusive ordinary budget lock was acquired after a finite queue, before
any run allocation. Admission was6794272768 bytes free, above6500000000.
The unallocated1.4GB corpus forecast is serialized, not added to this budget.
The512MiB decoded snapshot uses one weighted global emulator slot. Each native
scope has a280-second runtime deadline and290-second cleanup deadline, with a
100ms disk guard at6250000000 bytes (headroom above the6GB floor). New aggregate
allocation was monitored at100ms and stopped above180MB, ahead of the200MB cap.
Observed maximum before final documentation was7585792 bytes; minimum free
was6777458688 bytes. Sampling cannot prove filesystem values between samples.

Both native scopes exit0, `leaked:false`, both output pipes EOF and no pending
ACKs. The restore send helper reported a close-before-read assertion for Quit:
the successful Quit ACK is already in its journal, and native/runner cleanup
is normal. This is a local client race, not a failed/unknown guest runtime;
the endpoint was never contacted again. Guest slots and budget lock are released
before publication. No worker, browser, deployment or Boat box was created;
box ID/state/expiry/stop receipt are all null.

No WARP capture was authorized or produced. All prior closed failed WARP
scopes remain closed. The new nested perf entry at
`scratch/perf-suite/lf2/next-match-action-20261205T001430/suite/lf2/recipe.json`
is honestly preparation only: maintained loader accepts it as preparation and
refuses measurement. No CPU figures or reuse of historical1214..1264 as new
proof. No production fix or build claim. Publication, ownership release and
process cleanup precede `result.json`, written last.
