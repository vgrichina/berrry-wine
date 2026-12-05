# Solitaire: S840 to one manual column-six flip

Run `scratch/runs/solitaire-progress-20261205T0308/` continues qualified [S840](solitaire-progress-20261205T0304.md) using the exact retained module and recipe. Original guest controls serve Windows 98 emulator compatibility; no patches or cheats. The prior 6♠–5♥–4♣ stack onto 7♦ is done and not counted again.

I personally viewed `01-before.png` and `02-flipped.png`. One original guest click at **(475,225)**, followed by twenty batches, manually flips the exposed face-down card in column six to **A♠** at S860. Score rises **50→55**. Exactly one new flip; no further move, stock draw, foundation placement or menu input. Foundations remain empty; no win claimed.

Normal `progress.wasnap` saved without refusal at **S861**, 1610 pages, one instance, 19 parts, **701905 bytes**, SHA-256 `1fc859a93d40050d88986d5ed5ce23742c982db31a5855014e0b3fe8c3b84c62`. Original continuation reached S866. A fresh ordinary runtime loaded S861 on its sole attempt and continued five batches to S866. Saved/restored PNGs and both continuation PNGs are byte-exact. The initial S840 PNG also matches the predecessor checkpoint PNG. Full-memory/import-crossing equivalence was not tested.

I personally viewed the complete restored scene through `07-restored-review.jpg`, a 640×480 derivative of the retained PNG, confirming A♠ and score55. The full-size restored PNG preview displayed incompletely. Two unavailable optional image libraries produced no artifact; ImageMagick emitted the small display derivative through a buffer under the write guard.

**NoSaveMenu** is retained from the predecessor's reviewed Game menu. No menu opened here; no authentic game save claimed. The checkpoint is emulator state.

## Exact normal restore recipe

```sh
node test/run.js --app=sol --no-build --no-close --quiet-api --quiet-blocks \
  --screen=800x600 --batch-size=20000 --tick-ms-per-batch=5 --entropy-seed=2505 \
  --control-stdin --frozen --snapshot-control --max-seconds=300 --max-batches=2000 \
  --wasm=scratch/runs/20261205T0025-solitaire-visible-progress/tested.wasm \
  --snapshot-load=scratch/runs/solitaire-progress-20261205T0308/progress.wasnap
```

Module SHA-256 `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`; predecessor S840 SHA-256 `af3b6d82559fe49929e103e39e0de27430f1bc4998c55e307700f95ed6fef834`. Full argv, guard and controls retained in `driver.log`, `driver.cjs`, `cap.cjs`, and `commands.jsonl`.

Initial admission acquired slot2 but the non-PTY execution had closed stdin. It launched no guest, restore or input. I intentionally terminated that driver: native143, leaked:false, all tracked PIDs absent. A fresh PTY scope then completed both actual guests with exit0/EOF, native0/leaked:false. No failed restore or automatic-review rejection occurred. Slot2 and board watchers released; all tracked PIDs absent. Finite blocking admission900s and finite native deadlines applied. Minimum successful-scope sampled /home free **7865659392 bytes**; prelaunch wholefleet1910MB reservation checked above actual6GB floor.

All249 input/source pins match postflight; qualified/open inputs untouched. The task has a 5MB cap and 4.5MB before-write guard through finalization; oversized-write negative check passed. Compact checker comparisons, pins and own references pass. Built-in sol has no corpus candidate ID; it remains null. Exact Git identity, relevant binary diff and untracked runtime patches retained; deriving the retained module from dirty current source is unclaimed.

No production changes, build, WARP/CPU capture, module/media copies, archival, workers or boxes. Box ID/state/expiry/stop receipt all null. Documentation-only publication requires no build. `result.json` is written last after publication and resource release.
