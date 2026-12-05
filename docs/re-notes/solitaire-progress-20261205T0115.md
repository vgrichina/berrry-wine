# Solitaire: new waste-to-tableau move from S232

Run `scratch/runs/solitaire-progress-20261205T0115/` continues the
[qualified S232 board](solitaire-foundation-20261205T0058.md). This is
Windows 98 emulator compatibility engineering using original guest pointer
controls only. The previous S181/S232 moves are prerequisites, not new progress.
No guest patch, cheat, memory inspection, assertion dismissal, redeal, WARP,
CPU capture, production edit or worker was used.

## Personally reviewed new progress

Normal restore loaded S232, 1441 pages, one instance and all 19 host parts.
`01-restored-S232.png` exactly matches the predecessor's `04-saved.png`:
deal 19264, score 15. No useful tableau placement or ace was visible.
An ordinary stock click at (70,110), followed by 20 batches, exposed
J♥, 2♦ and **10♦**, with 10♦ accessible at the top of the waste.
`02-stock.png` was personally reviewed before choosing the move.

DOWN at (175,110), five batches, MOVE to (235,250), five batches,
UP at (235,250), twenty batches placed **10♦ onto J♠** in column three.
This is a legal descending, alternating-color placement from waste to tableau.
`03-ten-on-jack.png` at S282 was personally reviewed: the new card sits
beneath J♠ and the score rose **15→20**. Foundations remain empty; no
foundation or game-completion claim is made. Exactly one new card placement
was performed after the stock draw.

## Small normal save and restore

`progress.wasnap` saved without refusal at **S283**, 1444 pages, one instance,
19 parts. Its SHA-256 is
`455946806c056484926679739aa5c4f223cef6fcc6204b518058fdcc2d301398`.
The original continued five batches to S288, then quit through the CLI.
A fresh normal runtime restored S283 and continued the same five batches.
`04-saved.png` equals `06-restored.png` byte for byte;
`05-original-continued.png` equals `07-restored-continued.png` byte for byte.
The continued restored image was personally reviewed and retains score 20.
`restore-comparison.json` records these comparisons and the initial S232
comparison. This establishes normal visual restore and short continuation;
full-memory/crossing equivalence was not tested.

The exact command vectors are in `driver.log`. Reuse the module at
`scratch/runs/20261205T0025-solitaire-visible-progress/tested.wasm`
(SHA-256 `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`)
and the checkpoints at their retained paths; no module or media was copied.
`input-recovery.json` identifies the retained inputs. All 239 predecessor
runtime/media pins matched before and after the runs. `preflight.json`
records Git identity; `runtime-dirty.patch` and separate untracked-source
patches record relevant source recovery without a source-tree snapshot.
The prebuilt module's derivation from today's dirty source is not asserted.
All qualified/current/open-comparison inputs remain untouched; no archival
or replacement was needed.

## Resource closure

Coordinator0117 reserved this compact 5 MB task within the whole proposed
2355 MB fleet batch above the actual 6 GB `/home` floor before launch.
Task-local writes are guarded before writing against a conservative 4.5 MB
threshold, leaving room for final metadata below the 5 MB task cap.
No cap or disk guard fired. New local evidence remains below 2 MB.

The initial finite admission scope acquired slot 3 but its stdin pipe had
closed before any guest launch. It was terminated with SIGTERM (143),
reported `leaked:false`, and released the slot. There was no guest, input or
endpoint in that scope. A separate fresh ordinary scope held stdin open,
acquired slot 3, and ran the two actual guest processes, each closing 0
with both output streams closed. The driver and native supervisor closed 0;
the supervisor reported `leaked:false`. All tracked process identities are
absent, the board watcher is stopped and slot 3 is released. The successful
scope's minimum sampled free space was **10,618,634,240 bytes**.
There were no HTTP endpoints or remote boxes; box ID/state/expiry/stop
receipt are all null. Evidence publication writes `result.json` last.
