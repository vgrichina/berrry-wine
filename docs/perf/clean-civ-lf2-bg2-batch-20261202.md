# LF2, Civilization II MGE and Baldur’s Gate II quiet batch — 2026-12-02

T-797f7d86: **30/30 strict FULL samples passed**, five fresh native processes per game on each engine. One bounded batch used only the three newly released clean capsules. Evidence: `scratch/runs/20261202-bench-clean-civ-lf2-bg2/`. Box `bx_5fqtmyab` is independently verified **ARCHIVED**; all 121 unique environment/output/custody/termination files were retrieved before STOP. No tooling or emulator change was needed.

The plan froze at 14:14:12 UTC: LF2, Civ2MGE and BG2. H3 had no released, gate-passing recipe and was excluded. Its separate author's subsequent publication still refused its producer receipt; none of that author's files or historical benchmark inputs were executed or changed.

Each CPU value below is an independent median of five whole-engine `wait4` observations, covering all engine threads and startup, compilation, WARP SNAP restoration, tier-up and final verification. User+system is the median of each sample's sum, not a sum of separate medians. Speed = recorded guest milliseconds / median user+system CPU milliseconds. Presentation ceiling = recorded presentations × 1000 / that CPU value. These describe the bounded replay workload, including its startup costs; they are not browser FPS or logical game frames.

| Game | Engine | User CPU ms | User+system CPU ms | CPU ms / guest second | CPU ms / presentation | Guest / CPU speed | Presentation ceiling / CPU second |
|---|---|---:|---:|---:|---:|---:|---:|
| LF2 | V8 | 1390.490 | 1594.711 | 159.471 | 10.157 | 6.271× | 98.450 |
| LF2 | SpiderMonkey | 894.759 | 1069.916 | 106.992 | 6.815 | 9.347× | 146.740 |
| Civ2MGE | V8 | 3425.133 | 4390.642 | 447.112 | 121.962 | 2.237× | 8.199 |
| Civ2MGE | SpiderMonkey | 3146.234 | 3615.894 | 368.217 | 100.441 | 2.716× | 9.956 |
| BG2 | V8 | 2028.644 | 2374.715 | 237.472 | 79.157 | 4.211× | 12.633 |
| BG2 | SpiderMonkey | 2171.514 | 2467.080 | 246.708 | 82.236 | 4.053× | 12.160 |

`pureMs` is a separate diagnostic: time inside replayed run exports less import time. It excludes startup, compilation and restoration, and is not whole-engine CPU. Its medians were LF2 **644.525 / 603.916 ms**, Civ2MGE **1005.172 / 1159.932 ms**, BG2 **1161.632 / 1542.756 ms**, in V8 / SpiderMonkey order. All raw samples and ranges are retained in `verification.json`; for example LF2 V8 whole-engine CPU spans 1521.026–2101.725 ms. No optimization, regression comparison or statistical significance is claimed.

The actual original guest denominators were checked against recipes, original loop-top observations and producer clock/presentation proofs. They were not inferred from batch marks or run counts.

| Capsule | Marks | Run calls | Original guest ms | Original presentations | Instances | FULL memory hash, recorded = replayed |
|---|---|---:|---:|---:|---:|---|
| LF2 | 1131–1181 | 50 | 10000 | 157 | 1 | `[3349526883, 1522355262]` |
| Civ2MGE | 4160–4210 | 250 | 9820 | 36 changed GDI displays / 46 publications | 2 | `[495336086, 3055097235]` |
| BG2 | 17701–17751 | 650 | 10000 | 30 | 6 | `[2889062728, 3863888013]` |

LF2's original clock advances 226000→236000; Civ2MGE's 83180→93000; BG2's 201235→211235 ms. The LF2/BG2 ledgers cover every recorded instance; BG2's main instance contributes 30 and its five others zero. Civ2MGE's original display ledger has 36 changed GDI publications, 46 total publications, zero mixed DirectX events and zero DirectX counters in both instances. Its denominator is changed display publications, without replay rerasterization or a logical-frame claim.

Strict native repeats compare every recorded import/export crossing, memory event, full linear-memory hash, exact counts, marks and run calls, with no loose mismatches, settings or flush. The original structural audits prove a complete END with no open stack or trailing words. Counts `(exports, imports, memory events, memory bytes, instances)` are LF2 `(2714, 38860, 199, 720489, 1)`, Civ2MGE `(13338823, 1907270, 228, 7913, 2)`, BG2 `(24688, 13859, 195, 5597, 6)`.

The independently recorded producer proof compares all **4,323 mutable globals in every instance at both original boundaries**: SNAP start values against the original start observation and strict producer replay end values against the independent original end observation. Original boundary JSONL, strict correctness, complete-END audits and clock/presentation proofs are retained under `producer-proof/`, with original pinned hashes. These native benchmark repeats preserve that proof; the maintained native runner does not add a per-repeat globals comparator. No stronger claim is made.

Every game executes its exact released snapshot module SHA-256 `390fa221b88ef47d25adeded291eff01ab3758ddf1f28270f45db5187e157625`; none was rebuilt or substituted. Their fresh named base was `9ff1e81a2f7c973649231fb434ee916dcdb46fc025e743e12e57b5c8b4838b8d`. All 152 actual compiler source reads match each producer's admitted source manifest. LF2/Civ2MGE's actual compile HEAD is `d43ff691389844eaf748ce9d3b73959f7ff17aa7`; BG2's is `59c2679df6203e43590efa0091270179ec558ed5`. These compile identities are separate from recipe commit `fd70ceb20e33a2b8773d162941e884c09c7566d4`. The producer compiler fingerprint is `559b8fe961a0f3060e460b51099f9cc8f3eeb4d5ebae1f1dd01c5448dc3e313a`; DirectX source is `cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`. Git plus each pinned source patch and compiler-read journal is the source recovery recipe; the current shared build does not define these modules.

| Capsule | Recipe SHA-256 |
|---|---|
| LF2 | `8542db7fee82243c89095d71586a2617e70dcc141b3f9af138ce1a5959faef03` |
| Civ2MGE | `6e5b0305b49916a263acecd65a54922be1e7bcd4de702171b2438c77a4e088e1` |
| BG2 | `994ba3eb895d4ea632a34bec3c13dac79f51ce67b51e492bf714fd183ad80630` |

`frozen-plan.json` retains every exact module, WASNAP, WARP and segment identity. The 13 uploaded files total **875,544,611 bytes**: pinned modules, snapshots, WARP segments and three standalone replay dependencies. No game media, source tree, repository, credential or historical capsule was uploaded. Native replay restores the SNAP embedded in WARP; the corresponding original WASNAP is separately pinned. Native CPU uses the maintained counter compiled before measurement, with source and executable hashes in the environment receipt.

The dedicated remote host was **AMD EPYC, four cores, x86-64**, Linux `6.8.0-117-generic`, hostname `box-node-9d4ac7ecd20cdef2`. Default mixed tiering was used; compilation/tier-up stays in the CPU denominator. Engine identities and flags:

| Engine | Version | ELF SHA-256 | Additional configuration |
|---|---|---|---|
| V8 | V8 version 16.1.15 | `97d368540bea587a427ad0d408d614549a35ff9896a3c665248e0432fbd050ee` | `--snapshot_blob=/home/user/.jsvu/engines/v8/snapshot_blob.bin --experimental-wasm-return-call` |
| SpiderMonkey | JavaScript-C162.0 | `c0da70d59f492cf481f44d423a7a13217375b91ade7901744f208903b3ea9198` | `LD_LIBRARY_PATH=/home/user/.jsvu/engines/spidermonkey` |

V8 warns that `--experimental-wasm-return-call` is unknown, and prints its unsupported-configuration warning. The maintained invocation was retained unchanged; all native exit codes are zero and strict replay passes. No tier-specific result is asserted. Receipts independently bind the native ELF/PID/start token, all-thread wait4 CPU, observed absence of descendants and absence of process-group leaks. The polling custody model is not a continuous kernel journal.

Maintained runner `tools/bench-box.js` SHA-256 is `e7bf57ed18d040a2f4d4a9f4daeb1a8f2a1ea7dfc30ae67cc88c7dc6abb626dd`. Coordination with the loader-fix author allowed their edit throughout. The actual cached `tools/perf-suite.js` read at 14:15:40.659 UTC has SHA-256 `9abd0d5f3bacd2e83c1433f4c8b8ca5d0645ecb6dbaa61368df05c243eb6e686`, exactly published `b7063cdadea25bf23f996e48e95743149dd5508c`; it remained byte-identical through verification. `actual-runtime-reads.jsonl` preserves the earlier pre-allocation preparation read too. Two identical loader reads straddled its commit, so the helper's content-only patch filename collided; `runtime-read-patch-recovery.json` reconstructs and SHA-verifies both original patches under distinct HEAD names without changing the original read journal.

The only preparation failure was a local copy destination collision between read-only producer proofs with matching basenames. It happened before box allocation; its error is retained, and copying was corrected to preserve source-relative paths. There was no failed or UNKNOWN remote scope, automatic-review rejection, retry, second batch or local performance measurement.

The maintained runner checked global two-box capacity under `/tmp/wine-bench-box.lock`, reserved the owned name, started an independent finite watchdog before allocation, and requested server TTL 10,200 seconds. Its three-hour hard deadline was **17:15:47.853 UTC**. The box was created **14:16:01.082 UTC**, with server expiry **17:06:01.082 UTC**, and STOP completed **14:18:53.186 UTC**. Receipt **`stop_2b4acdc3cb5a2332`** verifies ARCHIVED, independently checked again in `independent-stop.json`. Deletion time/receipt are null; no DELETE was attempted. All unique outputs were fetched and hash-checked before STOP; rows were checkpointed after every successful sample independently of cleanup. No foreign box was modified.

Verification: maintained bench-box lifecycle/identity/replay/lock/watchdog tests passed; `verify.cjs` reaccepted all 30 native receipts, checked the six medians, original compiler/global/clock/END evidence, receipt timestamps before STOP and independent ARCHIVED state. This is a docs-only publication; no maintained code changed. Evidence contains exact Git identities and relevant binary diffs, and the final seal records hashes and free disk above 1.5 GB. The concise Telegram table is `scratch/runs/20261202-bench-clean-civ-lf2-bg2/telegram-table.txt`, for one coordinator delivery.
