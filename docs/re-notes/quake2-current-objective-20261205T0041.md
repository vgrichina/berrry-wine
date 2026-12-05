# Quake II: normal doorway progress and verified checkpoint

Evidence: `scratch/runs/quake2-current-objective-20261205T0041/`.
This is original Windows 98 game compatibility, input and rendering work.

The canonical index points to `quake2-demo.md`. Its historical 10/18-kill,
30-HP `checkpoint-onward/` is still absent. A fresh filename inventory found
no Quake II WASNAP. Neither that save nor the November benchmark's cheat
route supplied this run. The predecessor's obsolete exclusive-budget lock was
not used. Coordinator reservation `goal12-refill-20261205T0043-reservation.json`
assigned this fresh replacement worker 100 MB within the 2700 MB fleet budget,
above the actual 6 GB floor. No workers were spawned.

One normal `quake2_demo` boot used `+set vid_ref soft +map demo1`,
100000-block batches, 20 ms batch clock, 800x600 host canvas, cooperative
threads, and frozen stdin controls. Slot 3 was acquired before guest launch;
its finite admission allowed at most 60 seconds. `native-supervise.cjs`
supervised the driver and both guest processes with finite deadlines and a
6,000,000,000-byte disk guard. The retained `tested.wasm` SHA-256 is
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
`git-head.txt`, `runtime-dirty.patch` and untracked-library patches record
available source recovery information; concurrent peer edits were not frozen.
Media were hashed after the run, not independently proven unchanged throughout.

The opening at batch 1002 visibly shows the player at 100 HP. Ordinary W/S,
A/D, arrow turns, Space and C controls explored and aligned with the damaged
door. Several early approaches simply met a wall or crate and returned to
the starting area; they are not passage progress. Initial commentary that
claimed an early crossing was corrected. Two malformed step requests used
`count`/`steps`, which the existing protocol ignored, running one batch each;
all later requests used its documented `n` field. Exact controls and consumed
key edges remain in `commands.jsonl` and `ordinary.stdout.log`.

At batch 3595 ordinary Enter attack began a 100-batch burst against the
light/symbol door panel. At 3705 the formerly obstructing panel is visibly
retracted, with blaster impact sparks (`48-door-shot.png`). The following
W 60 / release / settle 5 sequence entered the small crate chamber beyond
that door. `50-beyond-door.png` and `51-entry-room.png` show its interior and
the opening back toward the drop pod. Health is **98 HP**. A prior 60-batch
attack burst and the full alignment sequence are recorded; no claim is made
that the final burst was the minimum needed. No enemy kill, first courtyard
guard encounter, base-elevator objective or level transition was established.
The ordinary navigation action completed here is opening and crossing the
starting damaged door.

The useful current checkpoint is **`entry-room.wasnap`, batch 3862**:
6297 pages, one instance, 19 parts, with all issued keys released and consumed.
A second process normally loaded it with the same app, module and arguments.
`52-saved.png` and `54-restored.png` are byte-identical; the original and
restored five-batch continuations (`53-normal-plus5.png` /
`55-restored-plus5.png`) are also byte-identical. `restore-comparison.json`
records their hashes and the snapshot hash. This is a normal restore and
visible continuation check, not a strict whole-memory VERIFY comparison.
Both guest processes exited 0; the supervisor exited 0 with `leaked:false`.

Recovery uses the retained module and the normal load path:

```sh
node test/run.js --app=quake2_demo \
  '--args=+set vid_ref soft +map demo1' \
  --wasm=scratch/runs/quake2-current-objective-20261205T0041/tested.wasm \
  --no-build --no-close --quiet-api --quiet-blocks --screen=800x600 \
  --batch-size=100000 --tick-ms-per-batch=20 --stuck-after=0 \
  --control-stdin --frozen --snapshot-control --max-seconds=60 \
  --max-batches=3900 \
  --snapshot-load=scratch/runs/quake2-current-objective-20261205T0041/entry-room.wasnap
```

Acquire a weighted emulator slot and wrap this command in the finite native
supervisor before using it. The next useful action is to navigate onward from
the crate chamber; the snapshot currently faces the opening back toward the
pod. Do not treat it as the historical upper-passage save.

The intermediate, unverified S3771 was replaced by the verified S3862.
Only this task's closed intermediate input was archived: `progress.wasnap.gz`;
`replaced-checkpoint-archive.json` gives verified gzip/recovery hashes and path.
Selected milestone screenshots are retained; intermediate alignment images
were pruned with a hash inventory. No peer/current/pinned input was deleted.
Total evidence remains below 100 MB. The native guard sampled a minimum
8,676,044,800 bytes free; this is not a continuous free-space proof.

No guest patch, cheat, new binding, WARP, performance capture, CPU claim or
production code change was made. No build was needed for these notes.
Slot 3, the driver, both guests and the board watcher were released/closed.
No remote box was created: box ID/state/expiry/stop receipt are all null.
