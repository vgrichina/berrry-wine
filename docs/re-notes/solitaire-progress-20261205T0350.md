# Solitaire: S913 to one column-seven stack move

Run `scratch/runs/solitaire-progress-20261205T0350/` continues qualified [S913](solitaire-progress-20261205T0330.md) with the exact retained module/runtime. Original guest controls serve Windows 98 emulator compatibility; no patches or cheats. The prior stack, flips and Ace-of-spades foundation placement are complete and not counted again.

I personally viewed the complete `02-action-review.jpg`: **3♦–2♠ moves from column seven onto 4♣ in column four**, exposing a face-down card in column seven. Score remains **70**. Exactly one new legal move; the newly exposed card is deliberately left unflipped. Foundation A♠ and column-six 10♥ remain visible. No extra move, stock draw, menu input or win claim.

Exact original controls: DOWN **(560,190)** at S913, five batches, MOVE **(315,275)** at S918, five batches, UP **(315,275)** at S923, twenty batches to S943. `commands.jsonl` and runtime logs retain the actual controls and replies. The full PNG preview displayed incompletely, so the complete 640×480 JPEG derivative was personally reviewed.

Normal `progress.wasnap` saved without refusal at **S944**, 1613 pages, one instance, 19 parts, **706761 bytes**, SHA-256 `dd6c0c73f508aca1f8ccfa8993efdcd272bd8cb3ca0ac14f4a2380952c0b8e96`. The original runtime continued five batches to S949. A fresh ordinary runtime loaded S944 on its sole attempt and continued five batches to S949. Saved/restored PNGs and both continuation PNGs are byte-exact. The initial S913 PNG also matches the predecessor checkpoint PNG. Full-memory/import-crossing equivalence was not tested.

I personally viewed the complete restored scene through `08-restored-review.jpg`, a 660×495 derivative of the retained continuation PNG, confirming the moved stack, face-down column seven, foundation A♠, column-six 10♥ and score70. Earlier restored previews displayed incompletely; retained PNG comparisons pass.

**NoSaveMenu** remains established by the predecessor's reviewed Game menu. No menu opened here; no authentic game save claimed. The checkpoint is emulator state.

## Exact normal restore recipe

Use the retained module directly, with no copies:

```sh
node test/run.js --app=sol --no-build --no-close --quiet-api --quiet-blocks \
  --screen=800x600 --batch-size=20000 --tick-ms-per-batch=5 --entropy-seed=2505 \
  --control-stdin --frozen --snapshot-control --max-seconds=300 --max-batches=2000 \
  --wasm=scratch/runs/20261205T0025-solitaire-visible-progress/tested.wasm \
  --snapshot-load=scratch/runs/solitaire-progress-20261205T0350/progress.wasnap
```

Module SHA-256 `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`; predecessor S913 SHA-256 `b4bdf3fd979d9a084d16ab1706ebe395754f6caae6dd6045b684a928ddc55622`. Node v20.20.2. Full argv, guard and original controls retained in `driver.log`, `driver.cjs`, `cap.cjs`, and `commands.jsonl`.

The first launcher had closed tool stdin while still waiting for admission. That pre-guest scope was terminated, native exit143/no leaks/all tracked PIDs absent: **no guest, restore or input**. Its receipt remains in `supervisor/`; no stale endpoint was contacted. A fresh attached-terminal ordinary investigation used `supervisor2/`. This was not a failed-checkpoint retry. Optional image-conversion attempts found absent canvas packages; ImageMagick stdout conversion produced the guarded small review derivatives without changing the guest.

Finite blocking admission900s acquired global weighted slot2; Solitaire is below512MiB. Wholebatch1055MB reservation checked above actual6GB before admission and actual floor checked after admission. Both guests exited0 with both output streams closed. Successful finite native supervisor exited0, leaked:false; all tracked PIDs absent. Slot2 and board watcher released. Disk sampled by the task driver; no supervisor disk monitor was configured. Minimum sampled /home free is recorded in result.json.

All252 retained input/source pins match postflight; qualified/open inputs untouched. The task has a 5MB cap including 0.5MB finalization, with a 4.5MB before-write guard; oversized-write negative check passed. Compact checker comparisons, pins and own references pass. Built-in sol has no corpus candidate ID; it remains null. Exact Git identity, relevant binary diff and untracked runtime patches retained; deriving the retained module from dirty current source is unclaimed.

No production changes, build, WARP/CPU capture, module/media copies, archival, workers or boxes. Box ID/state/expiry/stop receipt all null. Prior rejected cleanup untouched; no automatic-review rejection or failed restore here. Documentation-only publication requires no build. `result.json` is written last after publication and resource release.
