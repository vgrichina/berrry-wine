# Solitaire: S606 to one legal 4♣ placement

Run `scratch/runs/solitaire-progress-20261205T0231/` continues qualified [S606, score 35](solitaire-progress-20261205T0139.md). Original guest controls serve Windows 98 emulator compatibility; no patches or cheats. The prior 8♣→9♥ is not counted again.

I personally viewed the initial normal restore (`01-before.png`), which matches the predecessor checkpoint PNG byte for byte. An operator mistake dragged a non-top waste region from (150,110) onto black 8♣; the game rejected it and score stayed 35. No progress is counted from that attempt. Waste repaint differences are retained in `02-after.png`.

Original stock clicks at (70,110), each followed by 20 batches, showed 3♥, recycled the exhausted stock, then exposed 4♣. I personally viewed `04-stock.png` before the legal move. DOWN (180,110), five batches, MOVE (480,260), five batches, UP (480,260), twenty batches placed **4♣ from waste onto 5♥** at S726. I personally viewed `05-four-on-five.png`: the card is beneath 5♥ and score rises **35→40**. Exactly one successful new legal move is claimed. Foundations remain empty; no win is claimed.

New `progress.wasnap` saved normally without refusal at **S727**: 1608 pages, one instance, 19 parts, **698496 bytes**, SHA-256 `76785cc0bb82636c5df0c427d733a00ea60e1308d2990b739ad7e869936572df`. Original continuation reached S732. A fresh ordinary runtime loaded S727 and continued five batches to S732. Checkpoint/restored PNGs and both continued PNGs match byte for byte. I personally viewed both restored captures: 4♣ remains beneath 5♥, score 40. Full-memory/import-crossing equivalence was not tested.

The predecessor personally reviewed Game menu has no Save entry. No authentic game save is claimed. This checkpoint is emulator state.

## Exact normal restore recipe

Use the retained module directly, with no copies:

```sh
node test/run.js --app=sol --no-build --no-close --quiet-api --quiet-blocks \
  --screen=800x600 --batch-size=20000 --tick-ms-per-batch=5 --entropy-seed=2505 \
  --control-stdin --frozen --snapshot-control --max-seconds=300 --max-batches=2000 \
  --wasm=scratch/runs/20261205T0025-solitaire-visible-progress/tested.wasm \
  --snapshot-load=scratch/runs/solitaire-progress-20261205T0231/progress.wasnap
```

Module SHA-256: `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`. Initial input is `scratch/runs/solitaire-progress-20261205T0139/progress.wasnap`, SHA-256 `edfd21ec10c4ac59161b55758f10dd00276bc2245b5c1dd58e1b9c7fcc39a165`. Actual full argument vectors, evidence guard preload and inputs are in `driver.log` and `commands.jsonl`. The normal restore succeeded on its sole attempt; no failed restore was retried.

Both guests exited 0 with output streams closed. Finite native supervisor exited 0, leaked:false; every tracked PID is absent. Weighted slot 3 and the board watcher are released. Minimum sampled /home free: **9244786688 bytes**. Wholefleet 2455 MB reserve above actual 6 GB was checked before launch. The 4.5 MB before-write guard applies through finalization within the 5 MB task cap. All 245 retained pins match postflight. No module/media/checkpoint copies, WARP/CPU capture, production change, archival or workers. All qualified/open inputs remain untouched. Rejected prior temporary cleanup is untouched. No boxes: ID/state/expiry/stop receipt all null.

Git identity, relevant binary diff and untracked runtime patches are retained; derivation of the exact module from current dirty source is unclaimed. Global evidence checker was called through its API with compact counts; own comparisons, pins and references pass. Documentation-only publication requires no build. `result.json` is written last after publication/resource release.
