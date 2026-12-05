# Quake II: reached the second guard's ledge, S12573 restored

Evidence: `scratch/runs/quake2-progress-20261205T0231/`.
Original guest controls were used solely for Windows 98 emulator compatibility
testing. No patch, cheat, binding change, WARP or CPU capture was used.

**One new useful navigation action completed: climb onto the defeated second
guard's raised ledge using the small crate beneath it.** Qualified S10802
restored with its exact retained module and normal recipe. The earlier guard
kill is not new progress. Personally viewed original and restored F1 screens
retain **kills 2/21, HP81, goals 0/1, secrets 0/3**. The ladder hole was avoided;
low-passage traversal, base elevator and level transition remain unverified.

Initial exploration went around the crate aisle toward the ladder opening;
that approach was reversed before entering the hole. Several short jumps
beside the larger crate did not establish a landing. The read-only
`config-observed.cfg` export confirms the existing W/A/S/D movement and
Space/MOVE UP bindings; no bindings were changed. `15-ledge-wide.png` and
`21-barrel-target.png` show the small crate below the ledge and larger crate
beside it. The latter filename uses the exploratory name “barrel”; it is not
an object-type identification.

The successful final approach starts at S12107 with Space held for 10 batches,
then W25, release W, another 30 batches, release Space and settle60. This
reaches the intermediate raised position at S12232 (`25-held-landing.png`).
A fresh Space+W25, release both, settle70 reaches **S12327**
(`26-ledge-arrival.png`): the broad platform, broken exterior opening and
sloping support are visibly ahead at standing height. I personally viewed
the before, intermediate, settled arrival and restored frames. All ordinary
controls, including unsuccessful approaches, are retained in `commands.jsonl`.

F6 at S12467/12487 visibly reports **Quick Saving... Saving game... Done.**
Four authentic quick-save files were exported without modification at S12567;
their guest mappings, lengths and SHA-256 values are in
`authentic-save-manifest.json`. F9 reload was not tested.

New **`guard-ledge.wasnap`, S12573**, is **9,304,251 bytes**, 6355 pages,
one instance and 19 parts, SHA-256
`74615d0079b55aec89a9ae6bb4e9730394ac9e5dd620c2ffb972b0153dbd1872`.
All issued keys were released and stepped before saving; snapshot-status
reported done with no refusal. The saved position is on the raised ledge,
looking toward the broken exterior opening. No movement beyond that platform
was attempted after the new navigation action was established.

A separate ordinary process restored S12573 and actually stepped to
**S12574, S12579 and S12659**. Original S12574/S12579 captures
`29-saved.png` / `30-plus5.png` match restored
`31-restored.png` / `32-restored-plus5.png` byte for byte, respectively:

- `452817e937f2a3ea928f12a7411d62ed776a714c41faf948c3868bd1de1de387`
- `e2692a815265b07bb6ab287718c3addcabc216d872906d85633266ae36231fac`

I personally viewed both restored frames and restored F1
(`33-restored-count.png`). This verifies normal restoration and short
continuation, not strict whole-memory equality.

Recovery, under one weighted emulator flock slot and finite
`tools/native-supervise.cjs` supervision:

```sh
node test/run.js --app=quake2_demo \
  '--args=+set vid_ref soft +map demo1' \
  --wasm=scratch/runs/quake2-current-objective-20261205T0041/tested.wasm \
  --no-build --no-close --quiet-api --quiet-blocks --screen=800x600 \
  --batch-size=100000 --tick-ms-per-batch=20 --stuck-after=0 \
  --control-stdin --frozen --snapshot-control --max-seconds=120 \
  --max-batches=20000 \
  --snapshot-load=scratch/runs/quake2-progress-20261205T0231/guard-ledge.wasnap
```

The retained module remains SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
All **75 retained input pins** and **229 recorded runtime source hashes**
match before and after the run. Qualified and open-comparison pins are
retained; no input was archived or replaced. Module compilation commit and
guest-launch Git HEAD are unknown; preparation HEAD, tracked runtime binary
diff and relevant untracked JavaScript patches are retained. Shared JavaScript
was not frozen; this is not a fresh-main build qualification.

Finite admission acquired weighted slot3. Both actual guests exited 0 with
output EOF; native supervision exited 0, leaked:false. All nine tracked PIDs
are absent, the slot is released, and the publication watcher is closed.
No failed restore was retried. No remote box was created: ID/state/expiry/stop
receipt are all null.

Evidence uses under 20 MB of the hard 100 MB reservation, guarded before
synchronous writes and checked with a compact evidence report. The coordinator
reserved 2455 MB across the fleet before launch; native supervision sampled
minimum free disk **8,734,150,656 bytes**, above 6 GB. Only selected named
screenshots, unique new checkpoint/save bytes, logs and recovery patches are
retained. Only this documentation note changed; no build was required.
