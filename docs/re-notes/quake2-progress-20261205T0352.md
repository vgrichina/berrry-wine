# Quake II: armor shards collected after the third guard

Evidence: `scratch/runs/quake2-progress-20261205T0352/`.
Original guest controls were used solely for Windows 98 emulator compatibility
testing. No patch, cheat, binding change, WARP or CPU capture was used.

**One new useful gameplay advance completed: collect the nearby armor shards,
raising armor from absent/0 to 4.** I personally viewed the pickups beside the
fallen guard, the approach, and the **Armor Shard** message with **armor4,
HP65** at S15564 (`05-pickup-outcome.png`). Original F1 at S15624 and restored
F1 at S15956 both show **kills3/21, goals0/1, secrets0/3**. Prior kills and
prior save/reload checks are not new gameplay. No room-clear, onward passage,
elevator, objective completion or level transition is claimed.

Qualified **S15446**, predecessor `third-guard.wasnap`, restored with the
exact retained module, runtime and arguments. Initial S15447 PNG is
byte-identical to predecessor `12-restored.png`. After that +1 batch, the
complete movement is **Left25**, release, settle5; **Right12**, release,
settle5; **W25**, release, settle5; **W20**, release, settle5; **A10**, release,
settle5. This approaches the wall-side shards. No attack or further movement
was issued. All commands and consumed releases are in `commands.jsonl`.

New authentic **F6** save at S15734 visibly reports **Quick Saving... Saving
game... Done.** Four new quick-save files are exported without modification;
their guest paths, lengths and SHA-256 hashes are in
`authentic-save-manifest.json`. **Actual F9 reload passes** at S15889,
personally viewed with HP65 and armor4 preserved. These checks cover the new
pickup state; the predecessor's checks are not recounted.

New normal checkpoint **`armor-shards.wasnap`, S15890**, has 6453 pages,
one instance and 19 parts, **9,666,900 bytes**, SHA-256
`8be6c88b3679fa90e313907a52f10d0bfa2455cbb0c207397398a81970b6b2f4`.
All issued keys were released and consumed; snapshot-status reports done,
without refusal. A separate ordinary process actually restores it and steps
to **S15891 and S15896**. Both pairs (`10-saved.png` / `12-restored.png`,
`11-plus5.png` / `13-restored-plus5.png`) are byte-identical, SHA-256
`88842619bcf7d28715044a5e7d8653a4b0ee5af9d69150f449281b007825cf5b`.
I personally viewed both restored frames and the restored F1 count.
This verifies normal restoration and short visible continuation, not strict
whole-memory equality. The player faces the nearby wall at the checkpoint.

Recovery uses Node **v20.20.2**, `/usr/bin/node`, SHA-256
`6295488653f0d93b0a157841746fef7e72cc4328cfb60c4bbe0ca2668a836ffd`,
under one weighted emulator flock slot and finite native supervision:

```sh
/usr/bin/node test/run.js --app=quake2_demo \
  '--args=+set vid_ref soft +map demo1' \
  --wasm=scratch/runs/quake2-current-objective-20261205T0041/tested.wasm \
  --no-build --no-close --quiet-api --quiet-blocks --screen=800x600 \
  --batch-size=100000 --tick-ms-per-batch=20 --stuck-after=0 \
  --control-stdin --frozen --snapshot-control --max-seconds=900 \
  --max-batches=22000 \
  --snapshot-load=scratch/runs/quake2-progress-20261205T0352/armor-shards.wasnap
```

Module SHA-256 remains
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
All **91 input pins** and **229 runtime source hashes** match before and
after. All qualified/open-comparison capsules, modules and inputs remain
retained, including S15446 and its authentic saves. Nothing was archived,
replaced or pruned. Git preparation HEAD, relevant tracked binary diff and
untracked JavaScript patches are retained. Module compilation commit and
guest-launch HEAD are unknown; shared JavaScript was not frozen. This does
not qualify a fresh-main build.

Finite blocking `flock -w 900` acquired global slot3 before both guests.
Both guests exit0 with output EOF; native supervision exits0 with
`leaked:false`. All five tracked PIDs are absent; slot, waiter and board
watcher are released. An earlier **pre-guest** launcher had closed stdin
while waiting for admission; I terminated that scope, native143/no leaks,
with all three tracked PIDs absent. It launched no guest, attempted no restore
and sent no input. Its receipt is retained separately. No failed/unknown
runtime or restore retry occurred. No workers or remote boxes were created:
box ID/state/expiry/stop receipt are all null.

Evidence is below 20 MB of the hard 100 MB cap. Writes were guarded before
writing, with 4.5 MB finalization reserve and a 6 GB free disk floor; a
negative cap test passed without creating its target. The current whole-batch
reservation was **1055 MB**, verified before admission. Main native
supervision sampled minimum free disk **7,084,335,104 bytes**. Only selected
named screenshots, unique new checkpoint/save bytes, logs and recovery patches
are retained. Only this documentation note changed; no build was needed.
