# Solitaire: one stock advance beyond K♠

Run `scratch/runs/solitaire-progress-20261205T0433/` continues qualified
[S1007](solitaire-progress-20261205T0427.md), using the exact pinned Node20
and host recipe. Original guest pointer controls and read-only inspection
are solely Windows 98 emulator compatibility work.

Exactly one stock click **(70,100)** at S1007 and twenty batches advances
waste **K♠ → J♦**, with **A♥ and 9♠** behind it, at **S1027**. I personally
viewed the full action PNG. Score remains **75**, foundation A♠ and tableau
remain intact. The preceding K♠ draw is inherited and not counted again.
No further game input followed.

Normal `progress.wasnap` saved **S1028**, without refusal, 1613 pages,
one instance, 19 parts, **705986 bytes**, SHA-256
`6de627f57f8aa7e792d838f5f6d852200d00d1a03d960ea3950d2511b3d4c10f`.
The original continued five batches to **S1033**. A sole fresh ordinary
restore loaded S1028 and continued five batches to S1033. Both the immediate
saved/restored PNGs and the continuation PNGs are byte-exact. The initial
S1007 PNG matches the predecessor checkpoint PNG. Full memory/import-crossing
equivalence was not tested.

I personally viewed the complete 600×450 restored derivative
`07-restored-review.png`, confirming J♦, A♥/9♠ behind it and score75.
The first full-size restored preview displayed incompletely; retained
800×600 PNG byte comparisons pass, and the derivative required no guest rerun.

## Exact recovery

Use **/usr/bin/node v20.20.2**, unchanged execution arguments:

```sh
/usr/bin/node test/run.js --app=sol --no-build --no-close --quiet-api --quiet-blocks \
  --screen=800x600 --batch-size=20000 --tick-ms-per-batch=5 --entropy-seed=2505 \
  --control-stdin --frozen --snapshot-control --max-seconds=300 --max-batches=2000 \
  --wasm=scratch/runs/20261205T0025-solitaire-visible-progress/tested.wasm \
  --snapshot-load=scratch/runs/solitaire-progress-20261205T0433/progress.wasnap
```

Module SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
Input S1007 SHA-256
`b40ea046f65043bb099b33635d785da9b644674d1b724b72fe2b82a66d01298b`.
All **259 pins** matched before both guests and postflight. **236 host files**
were reconstructed in memory from the recorded Git commit plus individual
tracked diffs/untracked patches and SHA-256 verified **before both guests**.
`verify.cjs`, preflight.json and recovery-verifications.jsonl preserve the
check. Pinned Node executable path, version and binary hash were verified
before each guest. Retained module derivation from dirty source is unclaimed.
No fingerprint override, guest patch, forced call or cheat.

**NoSaveMenu** remains the predecessor finding; no menu opened here. This
is emulator state, without an authentic game save or win claim.

## Resources and closure

Finite native supervision and blocking **900-second** weighted global
slot admission acquired **slot2**, one slot for Solitaire below512MiB.
Both guests exited0 with both streams closed; native supervisor exited0,
no leaks. All tracked and receiver identities were absent after closure;
slot and board watcher released. No failed-runtime retry or stale endpoint.
The shell32 missing-media warning did not affect this restored Solitaire route.

The **380000000-byte** whole reservation in
`scratch/usage-watch/goal12-refill-20261205T0433-reservation.json` supersedes
obsolete totals only; actual free-space floor remains **6000000000 bytes**.
Pre-admission reservation passed; guest sampling minimum **6383431680 bytes**.
Task cap **5MB** includes **0.5MB final reserve**, with a **4.5MB before-write
guard**, oversized-write negative check passed. Final whole-task size is
recorded in result.json. No supervisor disk monitor; driver sampled the floor.

Qualified/open pins and rejected cleanup remain untouched. No archival,
production code change, build, WARP/CPU capture, staging, media/module copy,
worker, box or deployment. Box ID/state/expiry/stop receipt are all null.
Built-in sol has no corpus candidate ID; candidateId remains null. Own
comparisons/references pass; compact global checker notices concern other
runs. Documentation-only publication requires no build. result.json is
written last after publication and resource release.
