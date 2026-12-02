# Pharaoh working-Well quiet benchmark batch

One quiet batch completed **30/30 strict replays**: three released capsules, five repeats per game per V8 and SpiderMonkey. Evidence: `scratch/runs/20261202-bench-pharaoh-working-well/` (T-797f7d86). No local game, emulator, browser, replay, profile or timing ran. No optimization variants were measured.

Whole native engine **USER CPU** includes all threads, startup, compilation, restore, tier-up and verification. System CPU is reported separately. Every sample has verified independent native ELF process identity, zero descendants, successful exit and full strict replay verification. All rates below use the median of five user CPU samples. Speed = guestMs/userCPUms; ceiling = presentations/guestSecond × speed. These are **replay CPU presentation ceilings, not browser FPS**; logical game frames are unknown. `pureMs` is diagnostic only.

| Capsule | Engine | Guest ms / presents | User CPU median ms | System median ms | User ms/guest s | User ms/present | Speed | Replay CPU ceiling presents/s |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Heroes III start-boundary | V8 | 10000 / 8 | 2449.069 | 527.176 | 244.907 | 306.134 | 4.083× | 3.267 |
| Heroes III start-boundary | SpiderMonkey | 10000 / 8 | 2140.677 | 538.895 | 214.068 | 267.585 | 4.671× | 3.737 |
| Worms 2 current-producer | V8 | 10733 / 644 | 3318.708 | 239.965 | 309.206 | 5.153 | 3.234× | 194.051 |
| Worms 2 current-producer | SpiderMonkey | 10733 / 644 | 3333.026 | 228.756 | 310.540 | 5.176 | 3.220× | 193.218 |
| Pharaoh working Well | V8 | 10000 / 22 | 1575.230 | 333.367 | 157.523 | 71.601 | 6.348× | 13.966 |
| Pharaoh working Well | SpiderMonkey | 10000 / 22 | 1189.688 | 223.333 | 118.969 | 54.077 | 8.406× | 18.492 |

Five raw samples in repetition order, milliseconds; spread is min–max (range):

| Capsule / engine | User CPU samples | User spread | System CPU samples | System spread | pureMs median, diagnostic |
|---|---|---|---|---|---:|
| Heroes III start-boundary / v8 | 2492.757, 2548.550, 2449.069, 1988.850, 2384.849 | 1988.850–2548.550 (559.700) | 678.856, 568.231, 525.161, 522.065, 527.176 | 522.065–678.856 (156.791) | 1242.747 |
| Heroes III start-boundary / sm | 2187.548, 2355.515, 1879.900, 1929.125, 2140.677 | 1879.900–2355.515 (475.615) | 670.516, 535.188, 538.895, 619.705, 533.783 | 533.783–670.516 (136.733) | 1303.118 |
| Worms 2 current-producer / v8 | 3020.882, 3237.931, 3318.708, 3435.054, 3352.847 | 3020.882–3435.054 (414.172) | 384.653, 239.965, 239.625, 274.571, 224.476 | 224.476–384.653 (160.177) | 2305.065 |
| Worms 2 current-producer / sm | 3327.609, 3368.282, 3333.026, 3447.313, 2645.323 | 2645.323–3447.313 (801.990) | 329.184, 226.203, 227.966, 260.621, 228.756 | 226.203–329.184 (102.981) | 2794.191 |
| Pharaoh working Well / v8 | 1575.230, 1511.953, 1509.810, 1593.580, 1586.165 | 1509.810–1593.580 (83.770) | 388.700, 265.635, 333.367, 330.820, 380.379 | 265.635–388.700 (123.065) | 602.529 |
| Pharaoh working Well / sm | 1201.946, 1163.799, 1170.726, 1189.688, 1218.017 | 1163.799–1218.017 (54.218) | 220.449, 262.584, 211.832, 225.274, 223.333 | 211.832–262.584 (50.752) | 701.019 |

The strict maintained planner and suite loaders checked original SNAP and END proofs, full memory, complete SNAP–END–EOF, segment/module hashes, exact API crossing counts, fixed work, actual guest clock and actual presentation deltas. Every engine sample reads all 4,323 mutable globals in every actual instance at BOTH original boundaries: Heroes III ten, Worms one, Pharaoh four. The 101/801/51 batch marks are not frames; actual run-call counts are 299/800/352. `verify.cjs` independently accepts all raw CPU/custody/replay receipts and recalculates user and system medians. 646 retained capsule files and 12 upload inputs were rehashed unchanged; all 121 unique remote results were fetched before stop. Original artifacts were preserved.

Pharaoh is the author-released `dabd194a3` working-Well capsule: real Well construction, exact five-deben debit, persistent Well panel, and the same occupied house developing from Small hut (5) to Large hut (7), personally reviewed by author/coordinator. Its original window is batches 8811–8861, guest 53800–63800 ms and main presentation getter 3321–3343; three other instances contribute zero. This task measures that exact retained capsule, **not current-main release qualification**. Recovery pins base module `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f` and snapshot twin below. The old build verifier passed; foreign `tools/watx-facts.js` changed during capture scope, with both hashes and exact supplemental diff disclosed in `recovery.json`. Per-process require timestamps are unknown, and the newer strict build preflight is not claimed to pass on those legacy facts. No module was substituted.

Heroes III start-boundary and Worms2 current-producer are unchanged calibration capsules from the [completed prior batch](bench-h3-worms-current-20261202.md). Old getter-conflict Worms and old Pharaoh calibration were excluded. No performance regression comparison is made across unequal workloads/builds or engine versions.

| Capsule | Recipe directory under `scratch/perf-suite/` | Recipe SHA-256 |
|---|---|---|
| Heroes III start-boundary | `heroes3_demo/start-boundary-20261202/heroes3_demo` | `bba19fd0d3cd2f9c66fcc4eddc114ddd68624b41cd92c29f9677980ea123c0e0` |
| Worms 2 current-producer | `worms2_demo/current-producer-20261202/worms2_demo` | `1150e88337315b1bc2bed7a45d10c866dd516144f0d26edd6e56d9131353cf4f` |
| Pharaoh working Well | `pharaoh_demo/working-well-current/pharaoh_demo` | `0652f86cc02702cd6e9f0b052b0f8a9ea46f7b694d309edb4da903a6ae06b347` |

Exact snapshot modules: Heroes III and Worms2 `5c5e300cfb045f5842e17748eeec199d31fdfa02c0a386402a4a7c2d9cacb89d`; Pharaoh `81160253c01e0b30e7de87aa4c97f7e955f385ec3e4b027e24ad14068fae3217`.

Box **`bx_mk85xtu7`**, `wine-bench-pharaoh-working-well-202612022225`, used AMD EPYC, 4 logical cores, x64 Linux. V8 **V8 version 16.1.27**; SpiderMonkey **JavaScript-C162.0**, default mixed tiering. Full executable hashes/flags, lscpu, counter identity and native custody receipts are retained in `batch/remote/` and `batch/records/`.

Created **2026-12-02T22:25:57.194Z**; expiry **2026-12-03T01:15:57.194Z**; independent watchdog deadline **2026-12-03T01:25:46.081Z**. Stopped **2026-12-02T22:29:02.662Z**, verified **2026-12-02T22:29:03.075Z**, final state **archived**. Stop receipt **`stop_2ad1ae9dbacd6849`**. Deletion time is null; verified archival completes cleanup. One allocation only; maintained global two-box reservation lock, server TTL and detached finite watchdog bounded the lifecycle. Only exact wasm/snapshot/warp files and standalone replay runtime were uploaded; no game media or repository. A local guard retained the 6 GB free-disk floor and evidence cap.

Reproduce preflight without allocation or guest execution:

```sh
node tools/bench-box.js plan scratch/runs/20261202-bench-pharaoh-working-well/manifest.json
```

The completed single batch must not be rerun under this assignment. Git retains this report; ignored evidence retains raw receipts, source hashes and recovery references.
