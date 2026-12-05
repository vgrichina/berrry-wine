# Quake II: ladder ascent and verified upper-floor checkpoint

Evidence: `scratch/runs/quake2-progress-20261205T0150/`.
Original guest controls were used solely for Windows 98 emulator compatibility
testing. No patch, cheat, binding change, WARP or CPU capture was used.

**One new useful navigation action completed: ascend the lower chamber ladder
and step onto the metal-walled upper floor.** The pickup-corner checkpoint was
first backed away from with S25, released and settled five batches before any
turn. HP remains **101**. Personally viewed original and restored F1 screens
show **kills 1/21, goals 0/1, secrets 0/3**. The earlier guard kill, descent
and Adrenaline pickup are not new progress here. Low-passage traversal and the
base-elevator objective remain unverified.

Early approaches reached obstructed views beneath the broken floor, without
establishing ascent. The opposite-side approach eventually worked. In
`36-centre-other.png`, S9394, the ladder is directly ahead and Space/MOVE UP
is already held. W for **three batches**, W release, and **100 further batches
with Space held** reach the upper metal-walled room at S9497
(`37-ascent-test.png`). A further W10 while retaining Space, release both,
and ten settling batches step off onto the upper floor. Right28/release/5
gives `38-upper-floor.png`, S9550; a further Right60/release/5 gives the wider
`39-arrival.png`, S9615, showing the upper floor, its lights, and the hole's
edge. I personally viewed these outcomes. This establishes ascent and an
upper-floor arrival, not a new room beyond the original ladder's upper end.
The full ordinary control sequence is in `commands.jsonl`.

Read-only inspection of the original PAK's BSP ladder brush produced
`map-ladders.json` during the alignment investigation. No game bytes, guest
memory, controls or state were modified by that inspection. No emulator defect
was isolated by the unsuccessful approaches.

F6 at S9640/9643 visibly reports **Quick Saving... Saving game... Done.**
Four authentic quick-save files were exported without modification at S9683;
their guest mappings, lengths and SHA-256 values are in
`authentic-save-manifest.json`. F9 reload was not tested.

New **`upper-floor.wasnap`, S9689**, is **9,219,691 bytes**, 6329 pages,
one instance and 19 parts, SHA-256
`5d471c7614cc2178c358ba1d2e94e3ff5f40f2047064f0abe3bad3e6d0bef1ad`.
All issued keys were released and stepped before saving; snapshot-status
reported done with no refusal. The saved position is on the upper floor near
the ladder opening. Look for the onward route without stepping into that hole.

A separate ordinary process restored this checkpoint at S9689 and actually
stepped to **S9690, S9695 and S9710**. Original S9690/S9695 captures
`42-saved.png` / `43-plus5.png` match restored
`44-restored.png` / `45-restored-plus5.png` byte for byte. I personally viewed
both restored frames and the restored F1 screen, `46-restored-count.png`.
This verifies normal restoration and short continuation, not strict
whole-memory equality.

Recovery, under one weighted emulator flock slot and finite
`tools/native-supervise.cjs` supervision:

```sh
node test/run.js --app=quake2_demo \
  '--args=+set vid_ref soft +map demo1' \
  --wasm=scratch/runs/quake2-current-objective-20261205T0041/tested.wasm \
  --no-build --no-close --quiet-api --quiet-blocks --screen=800x600 \
  --batch-size=100000 --tick-ms-per-batch=20 --stuck-after=0 \
  --control-stdin --frozen --snapshot-control --max-seconds=120 \
  --max-batches=10000 \
  --snapshot-load=scratch/runs/quake2-progress-20261205T0150/upper-floor.wasnap
```

The exact retained module remains SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
All **69 input pins** (67 predecessor media/support files, S7205 and the
module) match before and after the run. The S7205 initial image also matches
its predecessor's saved image. All qualified/open-comparison pins are retained;
nothing was archived or replaced. Module compilation commit remains unknown.
Launch Git HEAD and the tracked runtime binary diff are retained; supporting
untracked JavaScript patches were collected at finalization. Shared JavaScript
was not frozen, so this is not a fresh-main build qualification.

There was one finite admission wait, followed by one actual continuation and
one normal restore. Both guests exited 0 with output EOF. Native supervision
exited 0, leaked:false, and all four tracked PIDs are absent. Weighted slot 3
and the board watcher were released promptly. No failed restore was retried.
No remote box was created: ID/state/expiry/stop receipt are all null.

Final evidence uses under 15 MB of the reserved 100 MB, within the coordinator's
2455 MB fleet reservation. Native supervision sampled a minimum free disk of
**10,101,178,368 bytes**, above 6 GB. Only selected screenshots, unique new
checkpoint/save bytes, logs and recovery patches are retained. Only
documentation changed; no build was required.
