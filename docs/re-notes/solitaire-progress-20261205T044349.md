# Solitaire: one stock advance beyond J♦

Run `scratch/runs/solitaire-progress-20261205T044349/` continues qualified
[S1028](solitaire-progress-20261205T0433.md). Original guest input and read-only
inspection serve Windows 98 emulator compatibility.

One accepted stock click `(70,100)` at S1048 advances waste **J♦ → A♦**, with
**7♥ and 5♦** behind it, at S1068. Score remains **75**; foundation A♠ and
tableau remain intact. I personally viewed the action PNG. The inherited J♦
draw is not counted. A preceding malformed `{action:"click"}` control request
was rejected by the CLI without queuing input; twenty idle batches followed.
Only the subsequent ordinary `{cmd:"click:70:100"}` queued guest input.

Normal checkpoint **S1069** saved without refusal: 1613 pages, one instance,
19 parts, **704086 bytes**, SHA-256
`a1066ea3945dff2f80ad02902ecea48107cbeccbb58df9ef8c9be99587b0b933`.
The original continued five batches to **S1074**. A sole fresh ordinary restore
loaded S1069 and continued five batches to S1074. Immediate checkpoint/restore
and continuation PNG pairs are byte-exact. Initial S1028 also matches the
predecessor checkpoint PNG. I viewed the full restored 600×450 derivative;
the first 800×600 restored preview displayed incompletely. No guest rerun
was needed to resize the retained PNG. Full memory equivalence is untested.

## Exact recovery before both guests

Use **/usr/bin/node v20.20.2**, preserving argv0 and these arguments:

```sh
/usr/bin/node --require /home/user/wine-assembly/scratch/runs/solitaire-progress-20261205T044349/cap.cjs \
  test/run.js --app=sol --no-build --no-close --quiet-api --quiet-blocks \
  --screen=800x600 --batch-size=20000 --tick-ms-per-batch=5 --entropy-seed=2505 \
  --control-stdin --frozen --snapshot-control --max-seconds=300 --max-batches=2200 \
  --wasm=scratch/runs/20261205T0025-solitaire-visible-progress/tested.wasm \
  --snapshot-load=scratch/runs/solitaire-progress-20261205T044349/progress.wasnap
```

For the action guest, substitute the predecessor S1028 snapshot path.
Module SHA-256 is
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`;
input S1028 SHA-256 is
`6de627f57f8aa7e792d838f5f6d852200d00d1a03d960ea3950d2511b3d4c10f`.
All **261 pins** match. All **236 host files** were reconstructed in memory
from commit `b409d0b2319c6c9cffcafd82356c0ec89dddc314` plus retained tracked
diffs and untracked patches, and SHA-256 verified **before both guests**.
`preflight.json`, `verify.cjs`, `runtime-dirty.patch` and recovery receipts
preserve the recipe. Node executable hash, path and version were checked.
Derivation of the retained module from dirty source is unclaimed.

NoSaveMenu is inherited; no menu was opened. This is emulator state,
without an authentic game save, new foundation placement or win claim.

## Closure and limits

Finite native supervision and blocking **900-second** weighted global
admission used **slot2**, one slot for this below512MiB app. Both guests and
their supervisor exited0 with closed output streams and no leaks; tracked
processes and supervisor receivers are absent. Locks and watchers released.
An earlier pre-guest session had closed stdin, launched no runtime and was
explicitly terminated143; its separate receipt is retained. No failed-runtime
retry or stale endpoint contact occurred.

Task cap **5MB** includes **0.5MB final reserve**; a **4.5MB before-write
guard**, negative oversized-write check and disk samples enforce the limits.
The unchanged whole **280000000-byte** reservation is
`scratch/usage-watch/goal12-refill-20261205T044349-reservation.json`, with actual
free disk floor **6000000000 bytes**. Final bytes and minimum free space are
in result.json. The driver sampled disk; no supervisor disk monitor is claimed.

Qualified/open pins and rejected cleanup remain untouched. No archival,
source fix, build, WARP/CPU capture, patch, cheat, forced call, media/module
copy, large staging, worker, box or deployment. Box ID/state/expiry/stop
receipt are all null. Built-in sol has no corpus candidate ID. Documentation
only publication needs no build. Own references/comparisons pass; global
checker notices concern other runs. result.json is written last after
publication and resource release.
