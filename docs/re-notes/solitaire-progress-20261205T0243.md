# Solitaire: S727 to one legal 2♦ placement

Run `scratch/runs/solitaire-progress-20261205T0243/` continues qualified [S727, score 40](solitaire-progress-20261205T0231.md). Original guest controls serve Windows 98 emulator compatibility; no patches or cheats. Prior moves, including 4♣→5♥, are not counted again.

I personally viewed `01-before.png`: the initial normal restore matches the predecessor checkpoint PNG byte for byte. The waste top is 2♦ and column two exposes 3♣. DOWN (165,110), five batches, MOVE (150,250), five batches, UP (150,250), twenty batches places **2♦ onto 3♣**, reaching S757. I personally viewed `02-two-on-three.png`: 2♦ is beneath 3♣ and score rises **40→45**. Exactly one new legal move; no additional stock clicks, manual flips or foundation placements. Foundations remain empty; no win claimed.

New `progress.wasnap` saved normally without refusal at **S758**: 1608 pages, one instance, 19 parts, **700371 bytes**, SHA-256 `5be7fb529d488a463ce6e23a5cd30c3aa30f9782eac143ad78093f0c2a1064b8`. Original continuation reached S763. A fresh ordinary runtime loaded S758 on its sole attempt and continued five batches to S763. Checkpoint/restored PNG files and both continued PNG files match byte for byte, SHA-256 `148158c2794c44253abba226064520771cad70ea5d9bf0a307f3d722b44aa93f`. The image viewer displayed an incomplete initial-restored preview despite the identical file hash; the continued restore was personally viewed in full, retaining 2♦ beneath 3♣ and score45. Full-memory/import-crossing equivalence was not tested.

The predecessor reviewed Game menu has no Save entry. NoSaveMenu; no authentic game save claimed. This checkpoint is emulator state.

## Exact normal restore recipe

Use the retained module directly, with no copies:

```sh
node test/run.js --app=sol --no-build --no-close --quiet-api --quiet-blocks \
  --screen=800x600 --batch-size=20000 --tick-ms-per-batch=5 --entropy-seed=2505 \
  --control-stdin --frozen --snapshot-control --max-seconds=300 --max-batches=2000 \
  --wasm=scratch/runs/20261205T0025-solitaire-visible-progress/tested.wasm \
  --snapshot-load=scratch/runs/solitaire-progress-20261205T0243/progress.wasnap
```

Module SHA-256: `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`. Initial S727 input SHA-256: `76785cc0bb82636c5df0c427d733a00ea60e1308d2990b739ad7e869936572df`. Full argv, guard preload and inputs are in `driver.log` and `commands.jsonl`. No failed restore or automatic-review rejection occurred.

Both guests exited0 with output streams closed. Finite native supervisor exited0, leaked:false; every tracked PID is absent. Weighted slot2 and board watcher released. Minimum sampled /home free: **8790978560 bytes**. Wholefleet2455MB above actual6GB was checked before launch (8931258368 bytes free). The 4.5MB before-write guard applies through finalization within the 5MB task cap. All246 retained pins match postflight. No module/media/checkpoint copies, WARP/CPU capture, production change, archival or workers. All qualified/open inputs untouched. Rejected prior temporary cleanup untouched. No boxes: ID/state/expiry/stop receipt all null.

Git identity, relevant binary diff and untracked runtime patches retained; derivation of the exact module from current dirty source unclaimed. Global evidence checker used its API with compact counts; own comparisons, pins and references pass. Documentation-only publication requires no build. `result.json` is written last after publication/resource release.
