# Quake II: third guard killed in the orange-panel room

Evidence: `scratch/runs/quake2-progress-20261205T0350/`.
Original guest controls were used solely for Windows 98 emulator compatibility
testing. No patch, cheat, binding change, WARP or CPU capture was used.

**One new useful combat advance completed: kill the nearby guard in the
orange-panel room.** Personally viewed original F1 at S15180 and restored F1
at S15512 show **kills 3/21, goals 0/1, secrets 0/3**, up from predecessor
kills 2/21. HP falls from 80 to **65** during combat and remains 65 through
save/reload and short restoration. The room is not proven clear. No further
navigation, base elevator, objective completion or level transition is claimed.
Prior passage crossing and prior kills are not new progress.

Qualified S14884 restored with the exact retained module and predecessor
arguments. S14885 initial PNG is byte-identical to predecessor
`12-restored.png`. After that +1 batch: **Left25**, release, settle5 reveals
the nearby guard. Hold **Left+Enter8**, release Left, continue firing65;
**Right18**, release, continue firing35; **Left4**, release, continue firing70;
release Enter, settle5. Enter is the original attack control. The guard's hit
reaction and subsequent corpse were personally viewed; F1 then confirms the
new kill. All controls, releases and captures are in `commands.jsonl`.

New authentic **F6** save passed, visibly reporting **Quick Saving... Saving
game... Done.** at S15290 (`07-f6-save.png`). Four quick-save files were
exported without modification; guest paths, lengths and hashes are retained
in `authentic-save-manifest.json`. **Actual F9 reload passed** at S15445
(`08-f9-reload.png`), personally viewed at HP65 with the corpse present.
These are new save/reload checks of the new combat state; predecessor checks
are already complete and are not counted as new gameplay.

New normal checkpoint **`third-guard.wasnap`, S15446**, has 6426 pages,
one instance and 19 parts, **9,798,561 bytes**, SHA-256
`154fd76d0772fb9d49b3ecfe4f646906c1652e01cef47965bbbef0a3e57c4290`.
All issued keys were released and consumed; snapshot-status reports done
with no refusal. A separate ordinary process actually restores S15446 and
steps to **S15447 and S15452**. Both PNG pairs are byte-identical:

- `10-saved.png` / `12-restored.png`:
  `407ebae5f09ddfe2f94349c97ea48c645036ba65bad0e51e01c91d8cfdc04e27`.
- `11-plus5.png` / `13-restored-plus5.png`:
  `c8824ac54de5fb8549de5d2b874a4c759d1b8889c8a8009ad59020d3afde9693`.

I personally viewed both restored frames and the restored F1 count.
This verifies normal restoration and short visible continuation; strict
whole-memory equality was not tested.

Recovery uses Node **v20.20.2**, `/usr/bin/node`, under one weighted emulator
flock slot and finite `tools/native-supervise.cjs` supervision:

```sh
/usr/bin/node test/run.js --app=quake2_demo \
  '--args=+set vid_ref soft +map demo1' \
  --wasm=scratch/runs/quake2-current-objective-20261205T0041/tested.wasm \
  --no-build --no-close --quiet-api --quiet-blocks --screen=800x600 \
  --batch-size=100000 --tick-ms-per-batch=20 --stuck-after=0 \
  --control-stdin --frozen --snapshot-control --max-seconds=900 \
  --max-batches=22000 \
  --snapshot-load=scratch/runs/quake2-progress-20261205T0350/third-guard.wasnap
```

Module SHA-256 remains
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
All **86 retained input pins** and **229 runtime source hashes** match before
and after. All qualified/open-comparison capsules, modules and inputs remain
retained, including S14884 and its authentic saves. Nothing was archived,
replaced or pruned. Git preparation HEAD, relevant tracked binary diff and
untracked JavaScript patches are retained. Module compilation commit and
guest-launch HEAD are unknown; shared JavaScript was not frozen, so this is
not a fresh-main build qualification.

Finite blocking `flock -w 900` acquired global slot3 before both guests.
Both guests exited 0 with output EOF; native supervision exited 0 with
`leaked:false`. All five tracked PIDs are absent; slot and board watcher
released. No failed/unknown runtime or restore retry occurred. No workers
or remote boxes were created: box ID/state/expiry/stop receipt are all null.

Evidence is below 20 MB of the hard 100 MB cap. Synchronous writes were
guarded before writing, with 4.5 MB finalization reserve and a 6 GB free disk
floor; a negative cap test passed without creating its target. The current
whole-batch reservation was **1055 MB**, verified before admission. Native
supervision sampled minimum free disk **7,278,096,384 bytes**. Only selected
named screenshots, unique new checkpoint/save bytes, logs and recovery patches
are retained. Only this documentation note changed; no build was needed.
