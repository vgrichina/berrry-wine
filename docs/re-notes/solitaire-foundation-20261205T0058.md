# Solitaire continuation from S181 — 2026-12-05

Run `scratch/runs/solitaire-foundation-20261205T0058/` adds one useful
continuation to the [qualified S181 board](solitaire-visible-progress-20261205T0025.md).
This is Windows 98 emulator gameplay/input compatibility engineering. Original
guest pointer controls alone selected a legal move from reviewed visible cards;
no memory inspection, guest patch, cheat, assertion dismissal, redeal, WARP or
CPU capture occurred. The earlier moves are prerequisites, not new evidence.

## Reviewed additional progress

The initial normal restore loaded batch 181, 1433 pages, one instance and all
19 host parts. `01-restored-S181.png` is byte-identical to the predecessor's
`06-saved.png`. Deal 19264 and score 10 were preserved.

At S181, DOWN at (480,230), five batches, MOVE to (70,220), five batches,
UP at (70,220), twenty batches legally placed **6♦ onto 7♣**.
`02-six-on-seven.png` at S211 shows the newly uncovered face-down card in
column six. A separate click at (480,230) and twenty batches exposed **6♠**;
`03-new-card.png` at S231 shows score **15**, increased from 10. Both captures
were personally reviewed. Foundations remain empty; no ace is visible for a
foundation placement. This satisfies additional legal tableau progress, not
foundation progress or game completion.

## New normal checkpoint and continuation

`progress.wasnap` saved at **S232**, 1441 stored pages, one instance, 19 parts,
without refusal. SHA-256:
`c1e832fb2c35ad06b04458f82154fb1cbebf36a56771046fa35a682ae7b112a2`.
The original continued five batches to S237 before CLI quit. A fresh normal
restore loaded S232 and all 19 parts, then continued the same five batches.
`04-saved.png` equals `06-restored.png` byte for byte;
`05-original-continued.png` equals `07-restored-continued.png` byte for byte.
The latter was personally reviewed and still shows the improved score-15 board.
`restore-comparison.json` records all three exact comparisons. This verifies
normal visual restore and continuation, not a full-memory equivalence test.

Reproduce using the exact base arguments in `driver.log`, the predecessor's
retained `tested.wasm`, and `--snapshot-load=.../progress.wasnap` from this run.
The module remains SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
No production code changed or rebuild was needed. `preflight.json` records
the exact Git revision and all predecessor host/library/media hashes; both
preflight and postflight report zero drift. `runtime-dirty.patch` plus separate
untracked-source patches preserve relevant Git recovery without source copies.
The exact prebuilt module is retained by the predecessor, with no assertion
that it derives from the current dirty source tree. Both qualified inputs are
preserved; nothing was replaced, archived or deleted.

## Resource closure

Coordinator0059 reserved 100 MB within the 2700 MB fleet reservation above the
6 GB actual `/home` floor. A finite 600-second slot admission under
`native-supervise.cjs` acquired slot 3; no obsolete ordinary-budget lock was
used. Both CLI runtimes closed 0 with stdout/stderr EOF, the driver closed 0
and released slot 3, and the supervisor reported `leaked:false`. Its sampled
minimum free disk was **8,603,803,648 bytes**, with no guard trigger. New local
evidence is below 2 MB, well below 100 MB. There were no HTTP endpoints,
workers or remote boxes; box ID/state/expiry/stop receipt are all null.
