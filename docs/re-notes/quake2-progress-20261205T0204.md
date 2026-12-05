# Quake II: second guard defeated, S10802 normally restored

Evidence: `scratch/runs/quake2-progress-20261205T0204/`.
Original guest controls were used solely for Windows 98 emulator compatibility
testing. No patch, cheat, binding change, WARP or CPU capture was used.

**One new useful combat action completed: defeat the elevated guard beyond the
upper-floor crate aisle.** Qualified S9689 restored using its exact retained
module and normal recipe. The player turned in place, moved away from the
ladder opening, and followed the narrow aisle beside the stacked crates.
There was no fall back through the opening. Turning left at the aisle end
exposed an elevated live guard; incoming fire reduced HP101 to **81**.
Ordinary Right/Left, Page Down (the original LOOK UP binding) and Enter/blaster
fire defeated this guard. Personally viewed original and restored F1 screens
show **kills 2/21, goals 0/1, secrets 0/3**. The earlier guard kill, pickup and
ladder ascent are not counted as new progress. Low-passage traversal, the base
elevator and level transition remain unverified.

`11-past-crate.png` shows the narrow aisle; `13-next-route.png` shows the live
guard and HP81. `17-guard-outcome.png` shows blaster hits. `20-count-settled.png`
is the original F1 proof of the second kill. Early F1/capture commands were
ahead of guest processing; the later settled screen establishes the count.
I personally viewed these outcomes and the restored gameplay/count screens.
The full ordinary control sequence is in `commands.jsonl`.

F6 at S10706/10716 visibly reports **Quick Saving... Saving game... Done.**
Four authentic quick-save files were exported without modification at S10796;
their guest mappings, lengths and SHA-256 values are in
`authentic-save-manifest.json`. F9 reload was not tested.

New **`second-guard.wasnap`, S10802**, is **9,297,118 bytes**, 6340 pages,
one instance and 19 parts, SHA-256
`0cfe9ef1c8944804c67774930f34b546d58bd0e5bc4f56b04cd61e839ade3a74`.
All issued keys were released and stepped before saving; snapshot-status
reported done with no refusal. The player is safely beside the crates,
looking upward toward the defeated guard's ledge, away from the ladder hole.

A separate ordinary process restored S10802 and actually stepped to
**S10803, S10808 and S10858**. Original S10803/S10808 captures
`22-saved.png` / `23-plus5.png` match restored
`24-restored.png` / `25-restored-plus5.png` byte for byte, SHA-256
`c0b4ed94fdbd62692da0dd437151b5071fd4f997176a2e89547cba262f84f5d6`.
I personally viewed both restored frames and the restored F1 screen,
`26-restored-count.png`. This verifies normal restoration and short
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
  --snapshot-load=scratch/runs/quake2-progress-20261205T0204/second-guard.wasnap
```

The retained module remains SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
All **74 input pins** match before and after the run. All **229 recorded
runtime source files** also match their initial hashes. Qualified and open
comparison pins are retained; nothing was archived or replaced. Module
compilation commit remains unknown. Preparation Git HEAD, tracked runtime binary
diff and relevant untracked JavaScript patches are retained. The guest-launch
Git revision was not recorded separately after admission. Shared JavaScript
was not frozen; this is not a fresh-main build qualification.

The first admission wrapper had a closed non-TTY stdin, discovered before
any slot, guest or restore attempt. It was terminated with SIGTERM; native
exit143/leaked:false is retained in `supervisor/receipt.json`. A fresh finite
TTY scope acquired slot 1, ran the continuation and the sole new-checkpoint
restore, then released the slot. Both guests exited 0 with output EOF; the
successful native scope exited 0/leaked:false. All tracked PIDs are absent.
No failed restore was retried. No remote box was created: ID/state/expiry/stop
receipt are all null.

Final evidence uses under 20 MB of the reserved 100 MB, within the coordinator's
2455 MB fleet reservation. Native supervision sampled a minimum free disk of
**9,421,991,936 bytes**, above 6 GB. Only selected screenshots, unique new
checkpoint/save bytes, logs and recovery patches are retained. Only this
documentation note changed; no build was required.
