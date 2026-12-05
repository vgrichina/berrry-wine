# Solitaire: S809 to one legal stack move

Run `scratch/runs/solitaire-progress-20261205T0304/` continues qualified [S809, score50](solitaire-progress-20261205T0248.md). Original guest controls serve Windows 98 emulator compatibility; no patches or cheats. Earlier moves, including 7♦→8♣, are done and not counted again.

I personally viewed the before/after scenes through `01-before-review.jpg` and `02-after-review.jpg`, display derivatives of the retained PNGs. The initial normal S809 restore matches its predecessor PNG byte for byte. DOWN (465,189), five batches, MOVE (315,250), five batches, UP (315,250), twenty batches moves the **6♠–5♥–4♣ stack onto 7♦**, reaching S839. This is exactly one new legal tableau move. Score remains **50**. Column six now exposes a face-down card; it was deliberately left unflipped. No stock click, foundation placement, menu or extra move occurred. Foundations remain empty; no win claimed.

New `progress.wasnap` saved normally without refusal at **S840**: 1610 pages, one instance, 19 parts, **703269 bytes**, SHA-256 `af3b6d82559fe49929e103e39e0de27430f1bc4998c55e307700f95ed6fef834`. Original continuation reached S845. A fresh ordinary runtime loaded S840 on its sole attempt and continued five batches to S845. Checkpoint/restored PNG files and both continued PNG files match byte for byte, SHA-256 `d863c0fefc99c7bfa195cb8cc8fb6df8e518d37bd46d5f9a0c708b2aa2d72217`. The viewer displayed incomplete previews of the initial PNG and full-size restored JPEG. I personally viewed the complete restored scene through `08-restored-review-small.jpg`, a 640×480 display derivative of `06-restored-continued.png`, confirming the moved stack, face-down column six and score50. Full-memory/import-crossing equivalence was not tested.

The predecessor reviewed Game menu has no Save entry. **NoSaveMenu**; no authentic game save claimed. This checkpoint is emulator state.

## Exact normal restore recipe

Use the retained module directly, with no copies:

```sh
node test/run.js --app=sol --no-build --no-close --quiet-api --quiet-blocks \
  --screen=800x600 --batch-size=20000 --tick-ms-per-batch=5 --entropy-seed=2505 \
  --control-stdin --frozen --snapshot-control --max-seconds=300 --max-batches=2000 \
  --wasm=scratch/runs/20261205T0025-solitaire-visible-progress/tested.wasm \
  --snapshot-load=scratch/runs/solitaire-progress-20261205T0304/progress.wasnap
```

Module SHA-256: `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`. Initial S809 SHA-256: `bd4d32000802a84ae40eb7021e290df8ab2347bbaf32dd15b7b4f2eb6d5ab467`. Full argv, guard preload and inputs are in `driver.log` and `commands.jsonl`. No failed restore or automatic-review rejection occurred. A preflight Git diff export initially treated normal diff exit1 as an exception; corrected export retained the patches before any guest launch.

Finite blocking `flock -w 900` admitted one weighted slot2; Solitaire is below 512 MiB. Both guests exited0 with output streams closed. The finite native supervisor exited0, leaked:false; every tracked PID is absent. Slot2 and board watcher released. Minimum sampled /home free: **7198543872 bytes**. Coordinator recorded wholebatch2060MB above actual6GB before launch; this worker checked that reservation before admission (preflight free8251920384 bytes). The 4.5MB before-write guard applies through finalization within the 5MB task cap; oversized-write negative check passed without creating a temporary file.

All248 retained pins match postflight. No module/media/checkpoint copies, WARP/CPU capture, production change, archival or workers. All qualified/open inputs untouched. Rejected prior temporary cleanup untouched. No boxes: ID/state/expiry/stop receipt all null.

Git identity, relevant binary diff and untracked runtime patches retained; derivation of the exact module from current dirty source unclaimed. Global evidence checker used its API with compact counts; own comparisons, pins and references pass. Built-in sol has no corpus candidate ID; it remains null. Documentation-only publication requires no build. `result.json` is written last after publication/resource release.
