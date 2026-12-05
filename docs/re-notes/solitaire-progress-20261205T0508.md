# Solitaire: A♦ from waste to foundation

Run `scratch/runs/solitaire-progress-20261205T0508/` continues qualified
[S1069](solitaire-progress-20261205T044349.md), resolved through the latest
[released recovery note](solitaire-progress-20261205T0449.md). Original guest
input and read-only inspection serve Windows 98 emulator compatibility.

One ordinary `dblclick:180:100` at S1069 moved **A♦ from waste to the second
foundation**. At S1089, score increased **75 → 85**, exposing **5♦** in the
waste with 7♥ behind it. I personally viewed the action PNG and the restored
continuation PNG. This is a new legal foundation move; the inherited A♦ stock
draw is not counted. No win or authentic game-save claim. NoSaveMenu remains
inherited; no menu was opened.

Normal checkpoint **S1090** saved without refusal: **707794 bytes**, 1616 pages,
one instance, 19 parts, SHA-256
`a4917cb2a192c0f0d7493107b76869ed717940d15e555a88c7a6040c852adfb4`.
The original continued five batches to S1095 and exited0. A single fresh
ordinary restore loaded S1090, continued five batches to **S1095**, and exited0.
Both checkpoint/restore and continuation PNG pairs are byte-exact. The initial
S1069 PNG also matches the predecessor checkpoint PNG. Full memory equivalence
was not tested. The new checkpoint hash was recorded after the restore;
prelaunch recovery verification covers the retained input and host pins.

## Exact recovery

Preserve argv0 **/usr/bin/node**, version **v20.20.2**, executable SHA-256
`6295488653f0d93b0a157841746fef7e72cc4328cfb60c4bbe0ca2668a836ffd`.
Use the literal argv in `recovery-command.json`; the action command is:

```sh
/usr/bin/node --require /home/user/wine-assembly/scratch/runs/solitaire-progress-20261205T0508/cap.cjs \
  test/run.js --app=sol --no-build --no-close --quiet-api --quiet-blocks \
  --screen=800x600 --batch-size=20000 --tick-ms-per-batch=5 --entropy-seed=2505 \
  --control-stdin --frozen --snapshot-control --max-seconds=300 --max-batches=2200 \
  --wasm=scratch/runs/20261205T0025-solitaire-visible-progress/tested.wasm \
  --snapshot-load=scratch/runs/solitaire-progress-20261205T044349/progress.wasnap
```

For the short restore substitute this run's `progress.wasnap` path. Input
S1069 SHA-256 is
`a1066ea3945dff2f80ad02902ecea48107cbeccbb58df9ef8c9be99587b0b933`.
The exact retained module SHA-256 is
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
Its derivation from dirty source is unclaimed; the retained module is required.

All **267 pins** matched. All **238 host files** independently reconstruct in
memory from Git commit `74fc2013453970ab567c8f264e9f2b9e043f1b60` plus retained
tracked diffs and untracked patches, with SHA-256 verified before both guests
and again after closure. `preflight.json`, `verify.cjs`, individual patches,
`runtime-dirty.patch` and `recovery-verifications.jsonl` preserve the recipe.
This includes the complete native JS helper closure **native-supervise.cjs,
native-proc.cjs, lib/cli-child-observation.js**, verified before supervision and
guest input. Physical preflight cannot freeze shared files between hashing and
a later Node read; postflight matched too.

## Admission and closure

The first finite native scope acquired slot1 but a launch request refused
whole-reservation headroom before any guest existed. It closed0, releasing its
slot and watcher. A fresh scope used a finite180-second pre-guest headroom wait,
then blocking900-second admission on **weighted global slot1** (one slot for
this below512MiB app). It ran the original and restore guests and closed0.
Both native scopes had900-second deadlines and920-second cleanup deadlines,
disk monitors, no leaks, and all tracked processes and supervisor receivers
absent at closure. Output streams closed; locks and watchers released.
No failed-runtime retry or stale endpoint contact occurred.

The exact unchanged remaining reservation is
`scratch/usage-watch/goal12-refill-20261205T0508-reservation.json`, **189706971
bytes**, with actual free-space floor **6000000000 bytes**. This supersedes the
obsolete250MB gate. Reservation SHA-256 is pinned and checked again at closure.
Task cap **5MB** includes **0.5MB final reserve**. A **4.5MB before-write guard**,
negative oversized-write test, driver samples and native disk monitors preserve
the limits. The two native scopes sampled minima6021373952 and6028681216 bytes.

All qualified/open pins and rejected cleanup remain untouched. No archival,
module/media copy, source fix, WARP/CPU capture, cheat, memory patch, forced
call, large staging, worker, box or deployment. Box ID/state/expiry/stop receipt
are null. Documentation-only publication requires no build. Own evidence
references and comparisons are checked; result.json is written last after
publication and resource release.
