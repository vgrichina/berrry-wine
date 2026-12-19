# Pocket Tanks first-shot fixed work 9088

**UNREADY for performance measurement.** The ordinary two-human first shot,
terrain change, next-player control and normal game quit are demonstrated.
Maintained same-plan snapshot verification passes. The sole complete WARP
attempt reached its finite deadline before Fire; exact replay is unavailable.
No CPU measurement or benchmark box is part of this entry.

The [gameplay note](../../../../re-notes/pocket-tanks-first-shot-9088-20261219.md)
describes the original package, source and selected images. `input.json`
contains the complete input string, including the menu history and Fire at
1850/1852. Keep that **identical string** in the source snapshot, verifier and
recording: removing prior inputs or adding a separate future plan changes the
saved `HOST/run-loop` state even when the visible arena looks identical.

Declared work is **1824..2250**, 426 batches with `--branch-clock`, ordinary
200,000 block budget, service clock, real calendar, audio enabled and 800×600
presentation. It includes Player 1 Firecracker at 60°/power20, projectile,
explosions and settled Player 2 Crazy Ivan at 120°/power20 in 1st Volley.
There is no CPU-rate adjustment, injected guest state, seed, trial reset,
settings edit or shortened recording window.

Retained evidence root:
`scratch/runs/pocket-tanks-first-shot-9088-20261219/`.
The source is main `94b63f5921ac490f7d399b9f5b1cab72825930c1` with canonical
module `c76d9c9b05b41f13baa221800ddae04e9b6d66fe0803655d8ec469ba4212ed03`.
The complete Node 24 locked build and all 163 source-input pins passed.
`source-view.cjs` supplies that Git view in memory; foreign shared-tree WIP
is excluded and preserved. `fixed-map.js` belongs to that module.

The earned `arena.wasnap` is batch 1824, 6,679,563 bytes, SHA-256
`b3e5af500c754e8a77d30c0ee69aca79a8d1f70c2104ff9b2610402ad0798d30`.
The original 141-file package is in `recovered/app/`, recovered data-only from
the existing pinned installer. `admit-media.cjs` and `media-before.json`
verify it; preserve the older 5464 partial root and all recovery maps.
No media or binary is committed here.

The following repeats **verification**, using a fresh output directory and
scope. It does not recontact a retired control port or repeat the WARP attempt.
Before launch, check memory/disk headroom and the existing weighted run cap.
The retained launcher takes slot 2 without waiting, has a finite 600-second
native supervisor and a 1.6 GB disk guard. The capture launcher used 1.55 GB,
with a separate compressed-output cap, preserving the 1.5 GB floor.

```sh
NODE24=/home/user/.nvm/versions/node/v24.18.1/bin/node
RUN=/home/user/wine-assembly/scratch/runs/pocket-tanks-first-shot-9088-20261219
PLAN=$(cat "$RUN/input.txt")
"$NODE24" "$RUN/launch.cjs" verify-recipe "$NODE24" tools/snapshot-verify.js \
  --out="$RUN/verify-recipe-new" --from-snapshot="$RUN/arena.wasnap" \
  --reuse-from-snapshot --at=1824 --k=426 --timeout=170 --gzip-reports -- \
  --exe="$RUN/recovered/app/pockettanks.exe" '--vfs-include=**/*' \
  --wasm="$RUN/fixed.wasm" --branch-clock --real-calendar \
  --batch-size=200000 --screen=800x600 --max-seconds=570 \
  --live-present --gdi-display-audit --input="$PLAN"
```

Recorded verifier PASS covers 25 chunks, complete memory, all 5,154 mutable
globals in one instance, all 21 host parts, round trip and 300,443 crossings.
A/C PNGs and the independently viewed discovery end image match byte for byte.
The retained `common.json`/`verify-command.json` are the exact executed argv;
the command above retains the same input and host options.

`suite/pocket_tanks/recipe.json` uses the maintained `game-preparation` schema.
It is an honest inventory entry, not a measurement recipe. Validate it with:

```sh
node tools/perf-suite.js validate \
  --suite=docs/perf/recipes/pocket_tanks/first-shot-9088/suite
```

It must remain one preparation and zero measurement recipes while WARP/replay
and measured CPU receipts are unavailable. No shared-box timings, physical FPS,
performance gain or quiet-host readiness is inferred from functional verification.

The sole recording scope ran 05:25:12..05:35:15 UTC on 2026-12-19. Its
600-second runtime deadline sent SIGTERM, then cleaned the remaining child with
SIGKILL; native status was 143, no tracked leaks, and no disk guard fired
(minimum free 1,598,300,160 bytes). Complete effects with all-crossing memory
synchronization published only START 1824 before termination. Emitted gzip
members pass CRC, but WARP lacks a finalized transport manifest, completed END
boundary and qualified 1824..2250 denominator.
No exact replay was attempted on that incomplete recording. This is a recording
feasibility blocker, not evidence of an emulator gameplay defect. No second
capture, shorter window, observer expansion, CPU lever or quiet box was used.
`capture-status.json` and the native receipt retain the exact closure.
