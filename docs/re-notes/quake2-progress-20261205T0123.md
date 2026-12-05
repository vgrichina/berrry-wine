# Quake II: lower ladder chamber reached, S4962 restored

Evidence: `scratch/runs/quake2-progress-20261205T0123/`.
Original Windows 98 emulator input/rendering compatibility work, using only
ordinary guest controls. No guest patch, cheat, binding change, WARP or CPU
capture was used. The crate-aisle guard kill was already completed and is
not new progress in this run.

Qualified **S4325** `first-guard.wasnap` from
`quake2-next-action-20261205T0106/` loaded normally with the exact retained
`quake2-current-objective-20261205T0041/tested.wasm`, SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
The initial PNG is byte-identical to the predecessor's saved PNG.

One new navigation objective was achieved: descend from the crate room into
the **lower ladder chamber**. Ordinary forward/turn controls explored the
aisle end and crossed around the stack. The forward/Space approach entered
the floor opening rather than climbing the crates. `08-lower-route.png` and
`09-lower-passage.png` personally show the lower room and its support frame.
A further 35-batch forward movement reaches the room with the explicit
**“Press 'MOVE UP' to climb ladder.”** prompt (`10-lower-room.png`, S4889).
This establishes arrival at the ladder area, not ladder ascent. F1 at S4911
personally shows **1/21 kills, 78 HP, goals 0/1, secrets 0/3**. No new kill,
base-elevator completion or level transition is claimed.

After hiding F1, ordinary F6 at S4918/4920 produced `Quick Saving... Saving
game... Done.` Four actual quick-save files were read-only exported at
S4960; sizes, guest mappings and hashes are in `authentic-save-manifest.json`.
These are retained authentic save bytes; F9 reload was not tested.

New **`lower-ladder.wasnap`, S4962**, has 6313 pages, one instance and 19
parts, 9,189,837 bytes, SHA-256
`a1a5258f9112adfbc4b8b72bfb137ea8bf86b30f19d461889d3a2f5e50748d5d`.
All issued keys were released and stepped before saving. A second ordinary
process with the same module and arguments restored it successfully.
`13-saved.png` / `15-restored.png` and the respective +5-batch captures
`14-plus5.png` / `16-restored-plus5.png` are byte-identical. The restored
ladder prompt and HUD were personally reviewed. This is normal snapshot
restore and short continuation, not strict whole-memory equivalence.

Recovery: obtain one weighted emulator flock slot and finite
`tools/native-supervise.cjs` supervision, then run:

```sh
node test/run.js --app=quake2_demo \
  '--args=+set vid_ref soft +map demo1' \
  --wasm=scratch/runs/quake2-current-objective-20261205T0041/tested.wasm \
  --no-build --no-close --quiet-api --quiet-blocks --screen=800x600 \
  --batch-size=100000 --tick-ms-per-batch=20 --stuck-after=0 \
  --control-stdin --frozen --snapshot-control --max-seconds=120 \
  --max-batches=5500 \
  --snapshot-load=scratch/runs/quake2-progress-20261205T0123/lower-ladder.wasnap
```

Continue by locating/climbing the ladder with ordinary controls; the prompt
does not prove the player currently faces it. The small dark wall opening
and lower chamber remain visible. Do not recount the guard kill or repeat
the already completed descent as new progress.

Both guests closed 0 with output EOF. The native supervisor closed 0 with
`leaked:false`; all three tracked PIDs are absent. Slot 1 was promptly
released. No remote box was created: box ID/state/expiry/stop receipt are
all null. Sampled minimum free disk was 10,698,350,592 bytes, above 6 GB;
evidence is below 15 MB of the coordinator's 100 MB reservation within the
2455 MB batch. All 67 predecessor media pins matched after execution; this
run did not take a separate pre-execution media census. Both retained input
hashes still match. No prior/current/open-comparison pins were altered,
archived or deleted. Git HEAD and relevant dirty binary diff are retained;
shared JavaScript sources were not frozen or proven identical to the
predecessor. Only documentation changed; no build was required.
