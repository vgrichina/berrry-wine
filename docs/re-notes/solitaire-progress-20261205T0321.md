# Solitaire: S861 to Ace of spades foundation

Run `scratch/runs/solitaire-progress-20261205T0321/` continues qualified [S861](solitaire-progress-20261205T0308.md) using the exact retained module and normal recovery recipe. Original guest controls serve Windows 98 emulator compatibility; no patches or cheats. The prior stack move and manual column-six flip are complete and not counted again.

I personally viewed `02-foundation.png`: **A♠ moves from column six to the first foundation**, score **55→65**, at S891. Exact ordinary input: DOWN (475,225), five batches, MOVE (315,110), five batches, UP (315,110), twenty batches. Exactly one new legal move. Column six exposes a face-down card, deliberately left unflipped. No stock, menu or extra move; no win claimed.

Normal `progress.wasnap` saved without refusal at **S892**, 1613 pages, one instance, 19 parts, **706688 bytes**, SHA-256 `2db6f5929a9a6c3513925b5c890b96a6ce78da6da653e840a2458f2b97e763a3`. Original continuation reached S897. A fresh ordinary runtime loaded S892 on its sole attempt and continued five batches to S897. Saved/restored PNGs and both continuation PNGs are byte-exact. The initial S861 PNG also matches the predecessor checkpoint PNG. Full-memory/import-crossing equivalence was not tested.

I personally viewed the complete restored scene through `07-restored-review.jpg`, a 640×480 derivative of the retained PNG, confirming foundation A♠, face-down column six and score65. The full-size restored PNG preview displayed incompletely. The action PNG displayed completely.

**NoSaveMenu** remains established by the predecessor's reviewed Game menu. No menu opened here; no authentic game save claimed. The checkpoint is emulator state.

## Exact normal restore recipe

Use the retained module directly, with no copies:

```sh
node test/run.js --app=sol --no-build --no-close --quiet-api --quiet-blocks \
  --screen=800x600 --batch-size=20000 --tick-ms-per-batch=5 --entropy-seed=2505 \
  --control-stdin --frozen --snapshot-control --max-seconds=300 --max-batches=2000 \
  --wasm=scratch/runs/20261205T0025-solitaire-visible-progress/tested.wasm \
  --snapshot-load=scratch/runs/solitaire-progress-20261205T0321/progress.wasnap
```

Module SHA-256 `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`; initial S861 SHA-256 `1fc859a93d40050d88986d5ed5ce23742c982db31a5855014e0b3fe8c3b84c62`. Full argv, guard and original controls retained in `driver.log`, `driver.cjs`, `cap.cjs`, and `commands.jsonl`.

Finite blocking admission900s acquired global weighted slot2; Solitaire is below512MiB. Wholebatch1055MB reservation checked above actual6GB before admission and actual floor checked after admission. Both guests exited0 with both output streams closed. Finite native supervisor exited0, leaked:false; all tracked PIDs absent. Slot2 and board watcher released. Disk sampled by the task driver; no supervisor disk monitor was configured. Minimum sampled /home free is recorded in result.json.

All250 retained input/source pins match postflight; qualified/open inputs untouched. The task has a 5MB cap including 0.5MB finalization, with a 4.5MB before-write guard; oversized-write negative check passed. Compact checker comparisons, pins and own references pass. Built-in sol has no corpus candidate ID; it remains null. Exact Git identity, relevant binary diff and untracked runtime patches retained; deriving the retained module from dirty current source is unclaimed.

No production changes, build, WARP/CPU capture, module/media copies, archival, workers or boxes. Box ID/state/expiry/stop receipt all null. Prior rejected cleanup untouched; no automatic-review rejection or failed restore here. Documentation-only publication requires no build. `result.json` is written last after publication and resource release.
