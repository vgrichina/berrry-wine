# Quiet gameplay benchmark batch 2 — 2026-12-02

> **Provenance correction, 2026-12-02:** Captain Claw, Heroes III and Caesar III timing rows are withdrawn. Deus Ex rows are withheld pending actual compiler-input provenance. Actual compiler-input evidence links the withdrawn modules to the retired, rejected GetCaps source patch. These historical results must not support release gates, current performance claims or optimization priorities. Original tables and run artifacts remain preserved below. Proof: `scratch/runs/20261202-published-perf-provenance-correction/` and `scratch/runs/20261202-historical-c343-provenance/`. Fresh clean recordings require new measurements.


Completed 40/40 accepted native replays on one quiet box. Each selected game was scheduled for five repetitions under actual native V8 and SpiderMonkey. Evidence: `scratch/runs/20261202-bench-gameplay-batch2/`; individual accepted records, raw stdout/stderr and independent custody/termination receipts remain there even if another sample or cleanup fails. No gameplay runs or workers were launched for this task.

| Game | Engine | Actual guest ms | Presentations | Median pure ms | Speed (×) | Replay FPS ceiling | Native CPU ms / guest s | Native CPU ms / presented frame | Accepted |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| captain_claw_demo | V8 | 10000 | 100 | 125.554 | 79.647 | 796.470 | 89.430 | 8.943 | 5/5 |
| captain_claw_demo | SpiderMonkey | 10000 | 100 | 122.766 | 81.456 | 814.559 | 52.504 | 5.250 | 5/5 |
| deusex_demo | V8 | 9825 | 20 | 3354.505 | 2.929 | 5.962 | 455.956 | 223.989 | 5/5 |
| deusex_demo | SpiderMonkey | 9825 | 20 | 4478.870 | 2.194 | 4.465 | 528.619 | 259.684 | 5/5 |
| heroes3_demo | V8 | 10000 | 9 | 689.296 | 14.508 | 13.057 | 161.373 | 179.303 | 5/5 |
| heroes3_demo | SpiderMonkey | 10000 | 9 | 714.409 | 13.998 | 12.598 | 132.436 | 147.151 | 5/5 |
| caesar3_demo | V8 | 10000 | 41 | 209.250 | 47.790 | 195.938 | 87.465 | 21.333 | 5/5 |
| caesar3_demo | SpiderMonkey | 10000 | 41 | 224.792 | 44.485 | 182.390 | 56.441 | 13.766 | 5/5 |

Pure replay ms is the WARP run-export interval minus host import time. Speed = actual guest ms / median pure ms; ceiling = actual presentations × 1000 / median pure ms. These are replay diagnostics, not measured browser FPS. Native CPU is separately measured by `wait4(child).ru_utime+ru_stime`, all engine threads, including startup, compilation, restore, tier-up and verification. The two CPU columns use the median native whole-process CPU, not pure ms. No shared ops-box performance timing enters this table. No marks or run-call counts substitute for presentations.

Box `wine-bench-gameplay-batch2-202612020938` (`bx_pb7hayes`), AMD EPYC, 4 logical cores, x64. Created 2026-12-02T09:39:03.461Z; server expiry 2026-12-02T12:29:03.461Z; hard cap 2026-12-02T12:38:53.272Z. Results were fetched before STOP; state independently verified **archived** at 2026-12-02T09:41:47.688Z, server stoppedAt 2026-12-02T09:41:47.345Z, operation `stop_5c02c9c004878e2c`. No DELETE was attempted. `batch/stop-receipt.json` is the exact receipt. A detached finite watchdog was armed before allocation, with server TTL 10,200 seconds; the runner starts cleanup 20 minutes before its three-hour cap. Global reservations and paginated server listing enforce at most two running bench boxes. Only this named box was operated on.

Engine identities (default mixed tiering, each repetition a fresh process):

- V8: V8 version 16.1.9; ELF `/home/user/.jsvu/engines/v8/v8`, SHA-256 `0f06ec7cea437609c447c91cfb1d786f0894752c0bbd58143a6811fb225b628f`; flags `--snapshot_blob=/home/user/.jsvu/engines/v8/snapshot_blob.bin --experimental-wasm-return-call`.
- SpiderMonkey: JavaScript-C162.0; ELF `/home/user/.jsvu/engines/spidermonkey/spidermonkey`, SHA-256 `c0da70d59f492cf481f44d423a7a13217375b91ade7901744f208903b3ea9198`; library environment retained in `batch/remote/environment.json`.
- Native counter source SHA-256 `6cbbcbc2b271d346ad0529694424aa6707e28d2c86199c96bc2135296959e3c5`; compiled counter SHA-256 `7961fd6cfae16a6d43dfb54f9ea4da9b82b28ae87f3942ee7ad312fceb648c17`.

Every accepted replay matched the exact full hash, first/last marks, run calls and all crossing counts, with no flush, loose mismatches or settings overrides. `validated-receipts.json` retains each exact independent custody receipt: actual ELF path/hash, engine PID/start token, observation count, no observed descendants, no surviving process group, unchanged identities, successful termination and integer wait4 counters. The independent 1ms /proc observer is polling, not a kernel fork/exit journal. Native whole-process totals include compilation/restore and verification, while pure replay diagnostics omit that work.

The immutable selection was qualified before allocation. `qualification.json` pins recipe, input, source patch, capture evidence, snapshot, paired base/mirror modules, WARP and every segment, full hash/counts, exact clock/presentation boundaries and all original bytes. `batch/plan.json` pins actual uploaded bytes and runner identity. All four `snapshot.wasm` modules reproduced byte-for-byte from their paired `base.wasm` through `prepareModuleBytes`; mirror bytes, not a current rebuilt module, were replayed.

| Game | Recipe SHA-256 | Base wasm SHA-256 | Replayed mirror SHA-256 |
|---|---|---|---|
| captain_claw_demo | `caccd81bf25ed82ee7ab7c0c797696c0dc33bdad7f712588cf323bcf40ed4cb9` | `c343bec435d201d9c9864b593bfa3aba1a316bf5ccddc3b8080f96efdae68644` | `08c54b7678067b060f07db85992516226b0d1a16b17dc7d049a6267de1210cb8` |
| deusex_demo | `ba189474fd653057066c1ab1e94a89a5e1a620ca8727c8ee642708e23fadf69b` | `d2632d50d1168c2f6244b7a18b1eacdd4ebc13b12a840552c9d23c16343fc1f9` | `24eb6a40fbb1d6e2135db6b4375ad48a36b13438e314664311e554f11bfffa76` |
| heroes3_demo | `aefc58c3b028a965d37cf6e53f6346b362ff699c06152f990bffce4256951ba2` | `c343bec435d201d9c9864b593bfa3aba1a316bf5ccddc3b8080f96efdae68644` | `08c54b7678067b060f07db85992516226b0d1a16b17dc7d049a6267de1210cb8` |
| caesar3_demo | `0908c18b955383b3b43ad26a5162170982511fd0c43cf36db3d7663bbd4bca19` | `c343bec435d201d9c9864b593bfa3aba1a316bf5ccddc3b8080f96efdae68644` | `08c54b7678067b060f07db85992516226b0d1a16b17dc7d049a6267de1210cb8` |

Snapshot/WARP/segment hashes and full counts are retained in the qualification and plan; each accepted record binds the same recipe identity. No original capsule was edited; final inventory confirms all 244 original files unchanged, including old Claw history.

The subsequent independent GET in `independent-stop.json` confirmed archived again at 2026-12-02T09:42:11.599Z. That GET reports server creation at 09:39:03.031Z; the allocation response used by the runner reports 09:39:03.461Z. Both original observations are retained. The creation-time difference is 430ms; box ID/name and stoppedAt match exactly.

Window caveats: corrected Claw S1700..1800 records sustained movement, scrolling, jumping and firing, health 100→90/ammo 10→08; exactly 10,000 guest ms and 100 actual presentations. Its 101 marks are not frames. The old service-only two-presentation Claw capsule was rejected. Deus Ex records movement/retreat in UNATCO training with HUD/transmission progression; 9,825ms/20 presentations. Heroes III records an adventure map with ordinary edge pan and 9 dirty-screen presentations; no combat or hero-movement claim. Caesar III records live construction/immigration scenery and 41 presentations; no assignment-completion claim. Different per-game builds and short scene windows prevent treating this as a same-module cross-game ranking or browser/support qualification.

Elasto Mania remained a preparation at selection, without complete strict qualification. Its author announced qualification at 09:42:09Z, after this box was allocated. Cave Story also qualified after allocation (09:41:16Z); both were left for a future batch. Civilization II MGE had zero audited presentation events despite a complete replay; the GDI denominator gap excludes it. Incomplete/one-frame/old Claw capsules were not used. No new optimization variant was introduced.

Published durable/native-custody runner baseline: `a09e76698`. The sole tool repair was lowering its five-game minimum to four for this requested batch, committed as `43519b7ff`; no execution or measurement logic changed. `test/test-bench-box.cjs` (native custody/lifecycle/partial-record/watchdog controls), all 70 `test/test-perf-suite.cjs` checks, and `flock /tmp/wine-build.lock bash tools/build.sh` passed before the explicit-path code commit and strict pull/push. No game binaries or repository copy went to the box; uploads were pinned wasm, WASNAP, WARP/segments and three standalone WARP JS dependencies. Engine installation and counter compilation completed before measurements. Evidence `result.json` is written last after verification and publication.
