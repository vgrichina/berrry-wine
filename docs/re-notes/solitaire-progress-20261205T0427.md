# Solitaire: one stock advance beyond Q♠

Run `scratch/runs/solitaire-progress-20261205T0427/` continues qualified
[S986](solitaire-progress-20261205T0416.md) with the exact0416 host inputs,
pinned /usr/bin/node v20.20.2 and retained module. Original guest pointer
input is solely Windows 98 emulator compatibility work.

One stock click (70,100) at S986 and twenty batches advances waste **Q♠ to
K♠**, with **7♣ and Q♣** behind it, at S1006. I personally viewed the full
800×600 action PNG. Score remains **75**, foundation A♠ and the tableau
remain intact. No other move, flip, stock advance or game input followed.

Normal progress.wasnap saved **S1007**, without refusal, 1613 pages,
one instance, 19 parts, **707287 bytes**, SHA-256
`b40ea046f65043bb099b33635d785da9b644674d1b724b72fe2b82a66d01298b`.
The original continued five batches to S1012. A sole fresh ordinary restore
loaded S1007 and continued five batches to S1012. Both saved/restored and
continuation full PNG comparisons are byte-exact. The initial PNG matches
predecessor S986. Full memory/import-crossing equivalence was not tested.

I personally viewed the complete 600×450 restored derivative
07-restored-review.png, confirming K♠ waste and score75. The first full
restored preview displayed incompletely. Two offline preview helpers lacked
optional canvas packages; pngjs produced the retained small derivative.
These helper failures did not affect either guest and caused no guest rerun.

## Recovery

Use /usr/bin/node **v20.20.2** with these unchanged execution arguments:

```sh
/usr/bin/node test/run.js --app=sol --no-build --no-close --quiet-api --quiet-blocks \
  --screen=800x600 --batch-size=20000 --tick-ms-per-batch=5 --entropy-seed=2505 \
  --control-stdin --frozen --snapshot-control --max-seconds=300 --max-batches=2000 \
  --wasm=scratch/runs/20261205T0025-solitaire-visible-progress/tested.wasm \
  --snapshot-load=scratch/runs/solitaire-progress-20261205T0427/progress.wasnap
```

Module SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
Input S986 SHA-256
`0c743580d96653d0d46abaa4ac032c79c1c7330147affc17ee636509f98df161`.
All 257 source/media/retained-input/Node pins matched before each guest and
postflight. The exact prelaunch Git identity, relevant binary diff and
untracked runtime patches provide host recovery. Retained module derivation
from dirty source is unclaimed. No fingerprint override or guest patch.

**NoSaveMenu** remains the predecessor finding; no menu opened here.
This checkpoint is emulator state; no authentic game save or win claimed.

## Admission and closure

The first supervisor closed exit75/no leaks after the whole-fleet disk guard
refused admission, before any guest. Its immutable receipt is retained in
preguest-admission/. Separate fresh admission passed the unchanged guard,
then acquired weighted global slot2 with finite blocking900s. Solitaire uses
one slot, below512MiB. Both guests exited0 with both streams closed; native
supervisor exited0/no leaks. All eight tracked/receiver identities are absent;
slot and board watcher released. No stale endpoint or failed runtime retry.

The reservation in goal12-refill-20261205T0427-reservation.json supplies
**580000000 bytes** whole-fleet headroom above the unchanged actual **6GB**
floor. Task cap5MB includes final reserve0.5MB; guard4.5MB checks before
artifact writes, with oversized-write negative check passed. Minimum sampled
free space and final size are recorded in result.json. No supervisor disk
monitor was used; driver samples the floor during each guest.

Current qualified/open pinned inputs and all rejected cleanup remain untouched.
No archive, source tree snapshot, media/module copy, production code change,
WARP/CPU capture, worker, box or deployment. Box ID/state/expiry/stop receipt
are null. Built-in sol has no corpus candidate ID; candidateId remains null.
Own references/comparisons/pins pass; unrelated global evidence errors remain
explicit in the compact checker report. Documentation-only publication needs
no build. result.json is written last after publication and resource release.
