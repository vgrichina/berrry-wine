# Quake II: fourth guard killed; onward living recovery not qualified

Evidence: `scratch/runs/quake2-progress-20261205T0404/`.
Original guest controls were used solely for Windows 98 emulator compatibility
testing. No patch, cheat, binding change, WARP or CPU capture was used.

**One new combat advance occurred: kills3/21 became kills4/21.** I personally
viewed the nearby guard, firing, the resulting corpse and original F1 at
S16292 (`09-new-count.png`): **kills4/21, goals0/1, secrets0/3, HP14**.
The previous three kills and armor pickup are not new progress. No further
attack or navigation followed this kill. The room remains dangerous.

**This is not a qualified living successor.** Authentic F6 visibly reports
**Quick Saving... Saving game... Done.** at S16272, HP14
(`08-f6-save.png`). Four new save files were exported without modification
at S16272; guest paths, sizes and hashes are in `authentic-save-manifest.json`.
The first ordinary F9 reload, followed by 155 batches, ends at HP0 with an
enemy standing over the player (`09a-f9-reload.png`, S16462). A second ordinary
F9 after that gameplay death was observed in short increments: a loading
frame persists through S16592, then S16602 shows the dead player again.
No living reloaded frame was observed. The save may expose the player to
immediate damage; the precise cause is unknown. A successful living
save/reload is **not** claimed. These were guest gameplay deaths, not native
runtime crashes or failed WASNAP restores. No further reload was attempted.

**Keep S15890 `quake2-progress-20261205T0352/armor-shards.wasnap` as the current
qualified continuation.** It and every earlier qualified/open-comparison
input remain intact. None was archived, replaced or pruned.

Initial S15890 restored with the exact predecessor recipe, pinned Node and
retained module. Its S15891 capture is byte-identical to predecessor
`12-restored.png`. From there the complete combat route is: **Right50**,
release, settle5; **Left20**, release, settle5; **W35**, release, settle5;
**Right3**, release; **Enter75**, release, settle5. Original F1 then still
shows kills3/21, HP47. Close F1 with a 10-batch press, release; **Left25**,
release, settle5 reveals the nearby guard at HP37. Hold **Left+Enter3**,
release Left, continue Enter70, release Enter, settle5. This produces the
corpse and HP14 at S16252. Enter is the original attack control. All commands
and consumed releases are retained in `commands.jsonl`.

A new **diagnostic death-state** normal snapshot, `fourth-guard-death.wasnap`,
was saved at **S16603**, 6485 pages, one instance, 19 parts, **10,069,345 bytes**,
SHA-256 `2b55deb28afa7b0e6918cfea3942f22cb87f1288e4dc3316590b1f26f0d2664a`.
All issued keys were released and consumed; snapshot-status reports done
without refusal. A separate ordinary process actually restores it once and
steps to S16604 and S16609. Both full PNG pairs match byte for byte:

- `10-saved.png` / `12-restored.png`: `216c606be5ccf3ff8758c6f3e596520675a1cb9c7b320ee0d1eeb8bb9049f0a7`.
- `11-plus5.png` / `13-restored-plus5.png`: `fa9dc401bbe1a196d9af589a4347a8b0b91ea34370ce1f1e57a2f8d82bdd4024`.

I personally viewed both restored frames: HP0 and a live enemy. Restored F1
does not display an overlay by S16629; original F1 is the kill-count evidence.
This verifies death-state restoration and short visible continuation only,
not living progress recovery or strict whole-memory equality.

Recovery, under one global emulator flock slot and finite native supervision:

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

For diagnostic death-state recovery only, substitute this run's
`fourth-guard-death.wasnap`. Node is v20.20.2, `/usr/bin/node`, SHA-256
`6295488653f0d93b0a157841746fef7e72cc4328cfb60c4bbe0ca2668a836ffd`.
Module SHA-256 remains
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
All **96 retained input pins** match before and after. Of **229 runtime
source hashes**, 228 match after closure; another worker changed
`lib/thread-manager.js` during the task. Pre/post manifests and binary diffs
record this drift. Exact loaded bytes for that file in each process are
unknown. Module compilation commit and guest-launch HEAD are unknown;
preparation HEAD and untracked JavaScript patches are retained. This does
not qualify a fresh-main build.

Finite blocking `flock -w 900` acquired slot3 before both guests. Both guests
exit0 with output EOF; native supervision exits0, `leaked:false`. All five
tracked PIDs are absent; slot, waiter and board watcher are released. No
workers or remote boxes were created: box ID/state/expiry/stop receipt are
all null. No failed/unknown native runtime or WASNAP restore was retried.

Evidence is below 20 MB of the hard 100 MB cap. Before-write guards preserve
a 4.5 MB finalization reserve and 6 GB free disk floor; negative cap test
passed without creating its target. The **856,000,000-byte whole-batch
reservation** was checked before launch. Native supervision sampled minimum
free disk **6,758,948,864 bytes**. Only selected named screenshots, unique
checkpoint/save bytes, logs and recovery patches remain. Closed duplicate
loading/death captures were removed only after verifying byte equality to
retained replacements; `closed-duplicate-captures.json` records hashes and
exact recovery paths. No unique input was removed. Only this documentation
note changed; no build was needed. Result outcome is failed for living
onward recovery, with the new original kill recorded separately.
