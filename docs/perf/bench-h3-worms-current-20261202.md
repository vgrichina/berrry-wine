# Heroes III and current-producer Worms 2 quiet batch

One batch completed: **30/30 strict replays**, three distinct qualified games,
five repetitions per engine. No build variants were compared. Evidence is in
`scratch/runs/20261202-bench-h3-worms-current/` (task `T-797f7d86`).

Whole native engine-process CPU is `wait4` user plus system, all threads,
including startup, compilation, restore, tier-up and verification. Each sample
has independent process custody, zero descendants, and successful termination.
The table uses the median of five **per-process sums**, in milliseconds.
Speed = guest ms / CPU ms; presentation ceiling = presentations × 1000 / CPU ms.
These are fixed-work CPU ceilings, not achieved browser FPS or logical game FPS.

| Game | Engine | Guest ms | Presentations | CPU median ms | Speed | Presentation FPS ceiling |
|---|---|---:|---:|---:|---:|---:|
| Heroes III demo | V8 | 10000 | 8 | 2449.227 | 4.083× | 3.266 |
| Heroes III demo | SpiderMonkey | 10000 | 8 | 2169.224 | 4.610× | 3.688 |
| Worms 2 demo | V8 | 10733 | 644 | 2991.445 | 3.588× | 215.281 |
| Worms 2 demo | SpiderMonkey | 10733 | 644 | 2684.296 | 3.998× | 239.914 |
| Pharaoh demo, unchanged calibration | V8 | 10000 | 21 | 1682.389 | 5.944× | 12.482 |
| Pharaoh demo, unchanged calibration | SpiderMonkey | 10000 | 21 | 1223.602 | 8.173× | 17.162 |

Replay `pureMs` medians are diagnostic only: Heroes III V8/SM
918.912/965.149 ms; Worms 2 1762.950/1978.713 ms; Pharaoh
550.549/533.442 ms. They exclude startup and host-import time and do not
replace the whole-process CPU column.

The original producer supplies the denominators. Heroes III batches
5055→5155 advance guest clock 511200→521200 and main presentation getter
295→303; other live cooperative counters stay zero. Worms batches
3065→3865 advance 43518→54251 and getter 2568→3212. Pharaoh batches
8873→8923 advance exactly 10000 guest ms and main getter 2507→2528;
T1/T2/T3 remain zero. Their 101/801/51 MARKs are batch boundaries, not frames;
their actual `run` counts are 299/800/352. Logical game frames remain unknown.

Heroes III's author inspected chest gold 20500→21500 and ground walking;
Worms' author inspected bazooka aiming, firing, a persistent crater,
Nadger's **self-damage** 100→63 and the next player's turn, with no opponent
hit claimed. Pharaoh retains its qualified housing/road/population route.
This task launches no game and makes no wider compatibility or audio claim.

The Worms author released the fresh capsule at 16:52:20 UTC, commit
`ee99fecf4`; it was read only afterward. The old getter-conflict Worms capsule
remains excluded and was never adapted or executed. Only these recipes ran:

| Game | Recipe directory under `scratch/perf-suite/` | Recipe SHA-256 |
|---|---|---|
| Heroes III | `heroes3_demo/start-boundary-20261202/heroes3_demo/` | `bba19fd0d3cd2f9c66fcc4eddc114ddd68624b41cd92c29f9677980ea123c0e0` |
| Worms 2 | `worms2_demo/current-producer-20261202/worms2_demo/` | `1150e88337315b1bc2bed7a45d10c866dd516144f0d26edd6e56d9131353cf4f` |
| Pharaoh | `pharaoh_demo/` | `61e5971775f7e82e54edc718313597499471ad3df8f15211c67c8db1d05f05e2` |

Heroes III and Worms use their exact fresh producer snapshot twin
`5c5e300cfb045f5842e17748eeec199d31fdfa02c0a386402a4a7c2d9cacb89d`;
Pharaoh retains
`390fa221b88ef47d25adeded291eff01ab3758ddf1f28270f45db5187e157625`.
Every repetition passes strict FULL all-512-MiB END hashing, exact crossings,
counts and complete END, with no settings, loose mismatches or flush. The
maintained all-global observer reads all 4323 mutable globals in each actual
instance at BOTH raw producer boundaries: ten/one/four instances respectively.
The authors' original snapshot/restore and raw-boundary proofs remain pinned.
There was no source transplant or historical-module substitution.

Preflight exposed a maintained-tool schema mismatch: its raw all-globals
checker read instance counts only from `replayWindow`, whereas current
original-window producers carry `expectedCounts`. Commit `b48290ec5` uses
the strict producer projection for that schema, preserving complete END,
crossing, hash, and boundary checks. No capsule was edited. An authored
regression fails before the change and passes afterward, with negatives
for inconsistent counts and missing producer audit. All four global-proof
tests, producer-schema and benchmark lifecycle tests, and the full locked
build passed before allocation. The retained `verify.cjs` independently
recalculates every median from the 30 CPU receipts, checks replay/work/global
proofs, and rehashes all 686 source files and 12 uploaded inputs: all unchanged.

Box `bx_adyd48gs`, `wine-bench-h3-worms-current-202612021653`, used an AMD EPYC
with four logical cores, x64 Linux. Native engines were V8 **16.1.18** and
SpiderMonkey **JavaScript-C162.0**, default mixed tiering. Full engine executable
hashes, `lscpu`, CPU samples and individual custody/termination receipts are in
`batch/remote/environment.json`, `verification.json` and `batch/records/`.

Created **2026-12-02T16:53:42.870Z**, expiry **19:43:42.870Z**;
independent watchdog hard deadline **19:53:24.685Z**, all on December 2 UTC.
All 121 unique result files were fetched before stop. The box stopped at
**16:56:52.909Z**, verified **archived** at **16:56:53.059Z** and again by a
separate final metadata GET. Stop receipt: **`stop_294e0efc37a4e366`**.
Deletion time is null; verified archival completes cleanup. No deletion was
requested. The maintained global two-box reservation lock, independent finite
watchdog and server TTL bounded the single allocation. Only pinned replay
inputs/modules and maintained replay JS were uploaded: no media or repository.

Reproduce the plan without allocating or executing a guest:

```sh
node tools/bench-box.js plan scratch/runs/20261202-bench-h3-worms-current/manifest.json
```

The corresponding maintained `run MANIFEST NEW_OUTPUT` command produced
`batch/`; it must not be rerun as part of this completed single-batch task.
Ignored capsules retain exact source/module recovery evidence; Git retains
the tool change and this note. Local evidence remains below 100 MB, with
no payload copies, game launches, ops-box timings, workers or public deployment.
