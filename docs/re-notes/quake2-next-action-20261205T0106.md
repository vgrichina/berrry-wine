# Quake II: first guard killed, new checkpoint restored

Evidence: `scratch/runs/quake2-next-action-20261205T0106/`.
This is original Windows 98 emulator gameplay/input/rendering compatibility
work. No guest patch, cheat, new binding, WARP or CPU capture was used.

The qualified S3862 `entry-room.wasnap` from
`quake2-current-objective-20261205T0041/` normally restored with its exact
retained `tested.wasm`, SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
The initial restored PNG is byte-identical to that run's `52-saved.png`.
All 67 media pins matched before and after this run. The historical 10/18
checkpoint remains missing and supplied no progress here.

One original continuation turned right 80 batches, then right 40, revealing
a live guard in the narrow aisle beside the crates (`03-right.png`, S3992).
A left-six-batch aim adjustment followed by ordinary Enter attack for 90
batches visibly hit him; health fell from 98 to 81. A further left-four-batch
adjustment and 150-batch attack burst collapsed the guard (`05-guard-burst.png`,
S4252). Each held key was released and stepped to consumption. Ordinary F1
then showed **1/21 kills, 78 HP, goals 0/1, secrets 0/3** at S4274
(`06-kill-count.png`), personally reviewed. The current level's displayed
denominator is 21; the historical 18 is not substituted. No new door opening,
base-elevator completion or level transition is claimed.

After hiding help, ordinary F6 at S4281/4283 produced the game's
`Quick Saving... Saving game... Done.` message. Four real quick-save files
were read-only exported at S4323; `authentic-save-manifest.json` records their
guest mappings, sizes and hashes. These are retained authentic save bytes,
but an F9 reload of them was not tested.

The new qualified checkpoint is **`first-guard.wasnap`, S4325**, 6301 pages,
one instance and 19 parts. All issued keys were released before saving.
A second normal process loaded it with the same app, exact module and args.
`08-saved.png` / `10-restored.png` and the respective +5-batch captures
`09-normal-plus5.png` / `11-restored-plus5.png` are byte-identical.
`restore-comparison.json` records the snapshot and PNG hashes. Ordinary F1
after restore again visibly shows **1/21, 78 HP, goals 0/1** at S4352
(`12-restored-count.png`). This is normal restore and visible continuation,
not strict whole-memory equivalence. Both guests exited 0 with output EOF;
the native supervisor exited 0, `leaked:false`, and all tracked PIDs are absent.

Recovery: acquire one weighted emulator flock slot and use finite
`tools/native-supervise.cjs` supervision, then run:

```sh
node test/run.js --app=quake2_demo \
  '--args=+set vid_ref soft +map demo1' \
  --wasm=scratch/runs/quake2-current-objective-20261205T0041/tested.wasm \
  --no-build --no-close --quiet-api --quiet-blocks --screen=800x600 \
  --batch-size=100000 --tick-ms-per-batch=20 --stuck-after=0 \
  --control-stdin --frozen --snapshot-control --max-seconds=120 \
  --max-batches=5000 \
  --snapshot-load=scratch/runs/quake2-next-action-20261205T0106/first-guard.wasnap
```

The saved view faces down the crate aisle over the dead guard. Continue
navigation from there; the guard kill is already completed. The retained
module remains in the predecessor directory and must stay pinned with both
qualified checkpoints. No prior/current/open-comparison input was replaced,
archived or deleted. Git HEAD, relevant binary diff, untracked-library patches,
input/media pins, commands and native receipt accompany the run; concurrent
shared JavaScript edits were not frozen or proven identical to the predecessor.

Coordinator 0106 supplementary reservation authorized 100 MB. The finite
600-second admission obtained slot 3 without interrupting peers; it was held
through both short processes and released. Evidence is below 15 MB, with
sampled native minimum free space 8,233,607,168 bytes above the 6 GB floor.
No obsolete budget lock, worker or remote box was created. Box ID/state/expiry/
stop receipt are all null. Only documentation changed; no build was required.
