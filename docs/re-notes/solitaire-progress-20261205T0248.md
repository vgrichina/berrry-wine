# Solitaire: S758 to one legal 7♦ placement

Run `scratch/runs/solitaire-progress-20261205T0248/` continues qualified [S758, score45](solitaire-progress-20261205T0243.md). Original guest controls serve Windows 98 emulator compatibility; no patches or cheats. Prior moves, including 2♦→3♣, are done and not counted again.

I personally viewed `01-before.png`: the normal S758 restore matches the predecessor checkpoint PNG byte for byte. One stock click (70,110), followed by twenty batches, exposes 7♦ at S778. I personally viewed `02-stock.png`. DOWN (180,110), five batches, MOVE (315,250), five batches, UP (315,250), twenty batches places **7♦ onto 8♣**, reaching S808. I personally viewed `02-seven-on-eight.png`: 7♦ lies beneath 8♣ and score rises **45→50**. Exactly one new legal move; no additional placement or manual flip. Foundations remain empty; no win claimed.

New `progress.wasnap` saved normally without refusal at **S809**: 1608 pages, one instance, 19 parts, **701240 bytes**, SHA-256 `bd4d32000802a84ae40eb7021e290df8ab2347bbaf32dd15b7b4f2eb6d5ab467`. Original continuation reached S814. A fresh ordinary runtime loaded S809 on its sole attempt and continued five batches to S814. Checkpoint/restored PNG files and both continued PNG files match byte for byte, SHA-256 `2b94742971d5b51b1b31e983ee192fe062c6168757ab90294656f544b4d6ec7d`. The image viewer displayed an incomplete restored PNG preview despite identical bytes. I personally viewed the full restored scene through `07-restored-review.jpg`, a display derivative of `06-restored-continued.png`, confirming 7♦ beneath 8♣ and score50. Two unavailable optional image-decoder imports preceded that successful conversion; neither started a runtime or changed evidence. Full-memory/import-crossing equivalence was not tested.

The predecessor reviewed Game menu has no Save entry. **NoSaveMenu**; no authentic game save claimed. This checkpoint is emulator state. No menu was opened in this task.

## Exact normal restore recipe

Use the retained module directly, with no copies:

```sh
node test/run.js --app=sol --no-build --no-close --quiet-api --quiet-blocks \
  --screen=800x600 --batch-size=20000 --tick-ms-per-batch=5 --entropy-seed=2505 \
  --control-stdin --frozen --snapshot-control --max-seconds=300 --max-batches=2000 \
  --wasm=scratch/runs/20261205T0025-solitaire-visible-progress/tested.wasm \
  --snapshot-load=scratch/runs/solitaire-progress-20261205T0248/progress.wasnap
```

Module SHA-256: `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`. Initial S758 input SHA-256: `5be7fb529d488a463ce6e23a5cd30c3aa30f9782eac143ad78093f0c2a1064b8`. Full argv, guard preload and inputs are in `driver.log` and `commands.jsonl`. No failed restore or automatic-review rejection occurred.

An initial polling admission was intentionally closed with driver/native exit0 before any guest launch. The replacement used finite blocking `flock -w 900` on slot2; it started the only original and new-checkpoint restore runtimes. Both guests exited0 with output streams closed. Both finite native supervisors exited0, leaked:false; every tracked PID is absent. Slot2 and board watchers released. Minimum sampled /home free: **8417243136 bytes**. Wholefleet2455MB above actual6GB was checked before launch; preflight free was 8836587520 bytes. The 4.5MB before-write guard applies through finalization within the 5MB task cap; oversized-write negative check passed without creating a temporary file.

All247 retained pins match postflight. No module/media/checkpoint copies, WARP/CPU capture, production change, archival or workers. All qualified/open inputs untouched. Rejected prior temporary cleanup untouched. No boxes: ID/state/expiry/stop receipt all null.

Git identity, relevant binary diff and untracked runtime patches retained; derivation of the exact module from current dirty source unclaimed. Global evidence checker used its API with compact counts; own comparisons, pins and references pass. Built-in sol has no corpus candidate ID; it remains null. Documentation-only publication requires no build. `result.json` is written last after publication/resource release.
