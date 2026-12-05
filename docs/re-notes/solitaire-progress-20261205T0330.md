# Solitaire: S892 to one manual column-six reveal

Run `scratch/runs/solitaire-progress-20261205T0330/` continues qualified [S892](solitaire-progress-20261205T0321.md) using the exact retained module/runtime and normal recovery recipe. Original guest controls serve Windows 98 emulator compatibility; no patches or cheats. The prior stack, previous manual flip and Ace-of-spades foundation placement are done and not counted again.

I personally viewed `02-flipped.png`: one original guest click at **(475,225)**, followed by twenty batches, reveals **10♥** in column six at S912. Score rises **65→70**. Exactly one new legal manual reveal. A♠ remains on the first foundation. No additional move, stock draw or menu input; no win claimed.

Normal `progress.wasnap` saved without refusal at **S913**, 1613 pages, one instance, 19 parts, **705176 bytes**, SHA-256 `b4bdf3fd979d9a084d16ab1706ebe395754f6caae6dd6045b684a928ddc55622`. Original continuation reached S918. A fresh ordinary runtime loaded S913 on its sole attempt and continued five batches to S918. Saved/restored PNGs and both continuation PNGs are byte-exact. The initial S892 PNG also matches the predecessor checkpoint PNG. Full-memory/import-crossing equivalence was not tested.

I personally viewed the complete restored scene through `07-restored-review.jpg`, a 640×480 derivative of the retained PNG, confirming 10♥, foundation A♠ and score70. The full-size restored PNG preview displayed incompletely; the action PNG displayed completely.

**NoSaveMenu** remains established by the predecessor's reviewed Game menu. No menu opened here; no authentic game save claimed. The checkpoint is emulator state.

## Exact normal restore recipe

Use the retained module directly, with no copies:

```sh
node test/run.js --app=sol --no-build --no-close --quiet-api --quiet-blocks \
  --screen=800x600 --batch-size=20000 --tick-ms-per-batch=5 --entropy-seed=2505 \
  --control-stdin --frozen --snapshot-control --max-seconds=300 --max-batches=2000 \
  --wasm=scratch/runs/20261205T0025-solitaire-visible-progress/tested.wasm \
  --snapshot-load=scratch/runs/solitaire-progress-20261205T0330/progress.wasnap
```

Module SHA-256 `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`; predecessor S892 SHA-256 `2db6f5929a9a6c3513925b5c890b96a6ce78da6da653e840a2458f2b97e763a3`. Node v20.20.2. Full argv, guard and original controls retained in `driver.log`, `driver.cjs`, `cap.cjs`, and `commands.jsonl`.

Finite blocking admission900s acquired global weighted slot2; Solitaire is below512MiB. Wholebatch1055MB reservation checked above actual6GB before admission and actual floor checked after admission. Both guests exited0 with both output streams closed. Finite native supervisor exited0, leaked:false; all tracked PIDs absent. Slot2 and board watcher released. Disk sampled by the task driver; no supervisor disk monitor was configured. Minimum sampled /home free is recorded in result.json.

All251 retained input/source pins match postflight; qualified/open inputs untouched. The task has a 5MB cap including 0.5MB finalization, with a 4.5MB before-write guard; oversized-write negative check passed. Compact checker comparisons, pins and own references pass. Built-in sol has no corpus candidate ID; it remains null. Exact Git identity, relevant binary diff and untracked runtime patches retained; deriving the retained module from dirty current source is unclaimed.

No production changes, build, WARP/CPU capture, module/media copies, archival, workers or boxes. Box ID/state/expiry/stop receipt all null. Prior rejected cleanup untouched; no automatic-review rejection or failed restore here. Documentation-only publication requires no build. `result.json` is written last after publication and resource release.
