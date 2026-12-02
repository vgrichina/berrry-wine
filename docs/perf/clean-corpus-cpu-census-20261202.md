# Clean corpus CPU census attempt — 2026-12-02

**Outcome: precise collection blocker; the seven-game census is incomplete.** Task T-cdda2617. Evidence: `scratch/runs/20261202-clean-corpus-cpu-census/`. Only the seven newly clean RELEASED capsules were used. This is native CPU attribution for the Windows 98 WebAssembly emulator; no optimization was implemented. The [corpus report](corpus-hotpaths.md) replaces the withdrawn rankings with verified partial coverage and no candidate priorities.

## Actual failure and limits of diagnosis

At 2026-12-02T13:55:39.046Z, the first Disciples II V8 sampled trial completed strict FULL replay and native engine exit 0. The collector verified the engine absent after close. Its exact full memory hash was `[2473009428, 2653436001]` recorded = replayed; counts were 265,422 exports, 56,441,186 imports, 3,044 memory events / 161,078 bytes, and five instances. `perf inject --jit -i perf.data -o perf.jitted.data` then failed. The retained `inject.json` is exactly `{"status":null,"stdout":"","stderr":""}`. The trial catch recorded `inject failed`; no accepted profile index or decoded sample text was created.

The postprocessor was invoked with a 30,000 ms `spawnSync` timeout, but its wrapper saved only status/stdout/stderr and omitted signal/error. **The termination cause is unknown**: timeout, signal, spawn failure and other causes cannot be distinguished from these receipts. No timeout, OOM, engine crash or emulator defect is asserted. The remote command API wrapper also discarded the failed command’s detailed response. Neither the command nor the engine scope was retried, rephrased or contacted after closure. No fallback attribution was used to accept the failed profile. This was not an automatic-review rejection.

Existing receipt, raw perf, partial injected data, exact V8 jitdump, maps, script, output and error files were downloaded through file capabilities, streamed with bounded sizes, hashed, and verified locally **before STOP** (`failed-trial-retrieval.json`). The missing profile index was explicitly verified HTTP 404. These unique failed-scope bytes remain under `failed-trial/`; they are not suite inputs or accepted CPU attribution. The maintainer would need a later separately authorized collection scope with complete postprocessor termination receipts to resolve this blocker.

## Accepted work and coverage

The requested batch was seven games × two engines × three modes × five repetitions = **210 complete trials / 70 CPU profiles**. There are **38 completed trial archives**: all six modes for the first six games, then Disciples V8 plain and symbol-only controls. A 39th strict replay passed before failed postprocessing. Only **12 CPU profiles** are accepted, one per engine in the first six games. Disciples SM and repetitions 2–5 were not run. No game satisfies the planned five-repetition criterion. No top candidates, corpus CPU weighting, medians over five samples, speedup or completed census is claimed.

| App | Original module prefix | Marks | Run calls | Guest ms | Presentations | Instances | Recipe SHA-256 |
|---|---|---|---|---|---|---|---|
| `captain_claw_demo` | `3ff7836c` | 1700–1800 | 500 | 10000 | 100 | 2 | `5fbe7bf09375f1ee1e978046800beaedf0a8ecdd7f208e371a9dffd1108d81c1` |
| `tomb_raider_2_demo` | `3ff7836c` | 5600–5650 | 50 | 10000 | 1 | 1 | `9fd66851710d60a0375cdb9f4c9216006f84d51495273464517f25221bf700d3` |
| `cave_story` | `390fa221` | 2700–3200 | 624 | 10000 | 500 | 2 | `0bad3c269c2d6497eb2417243b9792a4ee70aed605644bd2e3d2a21f4e482a0d` |
| `elasto_mania` | `390fa221` | 1040–1350 | 310 | 9085 | 336 | 1 | `664ad14c6faf2fb1ca5eff5c6adb69af9d584230e8145ed82e233bf69bc0872d` |
| `caesar3_demo` | `390fa221` | 7400–7450 | 242 | 10000 | 41 | 2 | `8947b104b20c1a814f63507293724ffb7906cf9b3e6a2e09c01081abd5112f10` |
| `deusex_demo` | `390fa221` | 2340–2390 | 313 | 9825 | 21 | 4 | `0d839e519d2d2504102fdbf7ab0da879f56750281fedf197dd3f76e43442e3b3` |
| `disciples2_demo` | `390fa221` | 2829–3429 | 4172 | 10000 | 300 | 5 | `9a48246557f3c5fbb5901de7a89545854b7f8b2c07bc1ade5717150b13913c22` |

TR2 is one-present scene diagnostic only. Elasto includes acceleration, airborne fall and failure menu. Other released windows cover Claw walking/jumping/firing; Cave Story movement/jumping; Caesar III city simulation/housing; Deus Ex training retreat; Disciples II leader displacement (Move 20/20 to 16/20). These are bounded original windows, not every scene. Presentation events, marks and run calls are separate denominators; actual browser FPS and logical game frames are unknown. Exact snapshot/WARP/segment hashes, complete full hash words and crossing counts are in `plan.json`.

`input-audit.json` rechecked released producer evidence, current original media hashes, actual module/source-read journals, compiler facts and all **4,323 mutable globals for every recorded instance at both boundaries**. The preserved instance counts are 2/1/2/1/2/4/5 in table order. Producer prepin limitations remain disclosed: Claw/TR2 omitted some dependencies from their original prepin manifest and later matched their actual read bytes to Git/npm integrity evidence. No historical/rejected capsule or module was executed or requalified. Producer globals remain the original independent boundary proof; this profiler adds no separate globals comparator.

## Exact source and module attribution

A fresh compile at Git `fd70ceb20e33a2b8773d162941e884c09c7566d4` plus `relevant-binary.diff` (SHA-256 `865e7ff616240eb5029e0c1742359654d2aa79c762e2ea33872b8bf9647387c1`) pinned all 152 source inputs before, observed actual compiler reads and matched afterward. DirectX was `cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`; compiler fingerprint `559b8fe961a0f3060e460b51099f9cc8f3eeb4d5ebae1f1dd01c5448dc3e313a`. Fresh named module `9ff1e81a2f7c973649231fb434ee916dcdb46fc025e743e12e57b5c8b4838b8d` was used only for static body/index attribution. Every original function body was byte-checked at the same native function index in each original replay module; no old index map was substituted.

| Original executed module SHA-256 | Games | Bound map SHA-256 | Original function bodies |
|---|---|---|---|
| `3ff7836cf01143549aa6620d36899355de7ead20a030101a5326eebd5864b36e` | captain_claw_demo, tomb_raider_2_demo | `66f3eb18cda6cd8f0b6bd3a2dfc771d66e0200b4e12bda3a7b1a8c1dcffce8a0` | 17782 |
| `390fa221b88ef47d25adeded291eff01ab3758ddf1f28270f45db5187e157625` | cave_story, elasto_mania, caesar3_demo, deusex_demo, disciples2_demo | `8b047660849e289874f4816e4fb1917a667a2922b95af6eb8f724c904fafc0cd` | 17782 |

Compiler facts SHA-256: `8dc9c7133b29ee296e4385658ee22910ebd2a984980a6885dc11a2bda3a4f7e1`. Separate binary identities are preserved, including the snapshot wrapper. Source declarations are recorded against those exact pinned source hashes in `source-locations.json`; generated/ambiguous declarations remain explicit unknowns. After the compile closed, another worker changed `src/12-wsprintf.wat`; `source-after-collection.json` records that later shared-tree delta. It does not change the frozen modules or their compiler mapping. Foreign WIP was preserved.

Actual named-module V8 samples use labels such as `JS:uop_fast-1618-turbofan`. The prior decoder recognized only `wasm-function[INDEX]`, leaving named leaves outside Wasm attribution. Published fix `280085c017100c5572d19eebe77c34d34ac61b02` (decoder SHA-256 `d05955cfeb5d341db18534cbd28559f1ff6e938903bbcf8ab2786fddc9b3a6ca`) binds **both exact name and index** to the supplied module map. Missing/mismatched names, imports or unsupported formats receive no Wasm attribution; a tier suffix alone is not compilation CPU. All 25 focused tests and the full flock build passed. The uploaded collector `84b6ffddab761f2281152cf3a54270d68ed8d49a4c6b2c0c06fdb379caf753d2` stayed unchanged; `collector-at-upload.cjs` preserves its exact bytes. Offline attribution uses the new decoder and original raw text, never the older remote summary. Original local payload-path pins are checked against the preserved collector after this authored analyzer change.

Actual source-bound examples from the one accepted V8 capture per game, **not an optimization ranking**:

| App | Observed leaf [native index] | Pinned source declaration | Whole-denominator CPU share | Leaf / all samples |
|---|---|---|---|---|
| `caesar3_demo` | `$uop_fast` [1618] | `src/07d-uop-engine.wat:2842` | 40.30% | 160 / 397 |
| `captain_claw_demo` | `$uop_fast` [1618] | `src/07d-uop-engine.wat:2842` | 24.14% | 70 / 290 |
| `cave_story` | `$handle_IDirectDrawSurface_Blt` [6574] | `src/09a8-handlers-directx.wat:5955` | 35.81% | 839 / 2343 |
| `deusex_demo` | `$th_mmx_rr` [1244] | `src/06c-mmx.wat:1652` | 10.56% | 858 / 8128 |
| `elasto_mania` | `$uop_fast` [1618] | `src/07d-uop-engine.wat:2842` | 21.58% | 418 / 1937 |
| `tomb_raider_2_demo` | `$d3d_software_step` [9853] | `src/09ah-d3d-software.wat:1187` | 20.82% | 56 / 269 |

## Native method, denominators and controls

Maintained `tools/bench-box.js` supplied shared global capacity locking, exact owned-box identity checks, file transfers, finite command/native scopes, wait4 environment setup, independent watchdog and verified STOP/ARCHIVED cleanup. Only 31 pinned Wasm/WASNAP/WARP/segment/standalone replay files (2,517,227,563 bytes) were uploaded; no media, repository, source patch or credential was transferred. The maintained wait4 counter was compiled through command stdin. No timings were taken on the busy ops host.

All three modes use matched tiers: V8 TurboFan (`--no-liftoff --no-wasm-lazy-compilation`) and SpiderMonkey Ion (`--wasm-compiler=ion`). Symbol modes add V8 `--perf-prof` or SM `IONPERF=func`. Planned alternating repetitions reversed mode order, but only the first order reached collection. Engine ELF identities, flags and versions are retained in `environment.json` and receipts. CPU model AMD EPYC; 4 cores.

| Engine | Version | ELF SHA-256 |
|---|---|---|
| v8 | V8 version 16.1.15 | `97d368540bea587a427ad0d408d614549a35ff9896a3c665248e0432fbd050ee` |
| sm | JavaScript-C162.0 | `c0da70d59f492cf481f44d423a7a13217375b91ade7901744f208903b3ea9198` |

Sampling uses `cpu-clock:u` at 997 Hz, inherited engine threads, frame-pointer callchains and monotonic timestamps. The first/last MARK callback pauses the engine while perf FIFO commands are acknowledged. Analysis includes only samples after enable acknowledgement and before the disable request. Restore, pre-window compilation and final memory hash are excluded; handshake tails and in-window background compilation can remain. Only exclusive leaf periods are counted. The period sum is a statistical weight, not independently measured window CPU time. All UNKNOWN, native/JS residual, JIT, GC and replay-host work remain in each denominator.

| App | Engine | Accepted captures / planned | Samples | Leaf period ns | Wasm | Named JIT | Replay-host | Named GC | Native/JS residual | UNKNOWN |
|---|---|---|---|---|---|---|---|---|---|---|
| `caesar3_demo` | sm | 1 / 5 | 518 | 519558662 | 0.00% | 0.00% | 0.00% | 0.00% | 0.19% | 99.81% |
| `caesar3_demo` | v8 | 1 / 5 | 397 | 398194573 | 92.70% | 0.50% | 0.50% | 0.00% | 4.03% | 2.27% |
| `captain_claw_demo` | sm | 1 / 5 | 286 | 286860574 | 0.00% | 0.00% | 0.00% | 0.00% | 0.35% | 99.65% |
| `captain_claw_demo` | v8 | 1 / 5 | 290 | 290872610 | 72.07% | 8.28% | 2.76% | 1.03% | 13.45% | 2.41% |
| `cave_story` | sm | 1 / 5 | 2109 | 2115345981 | 0.00% | 0.00% | 0.00% | 0.00% | 0.09% | 99.91% |
| `cave_story` | v8 | 1 / 5 | 2343 | 2350050087 | 87.20% | 1.84% | 2.22% | 0.13% | 8.24% | 0.38% |
| `deusex_demo` | sm | 1 / 5 | 11150 | 11183550350 | 0.00% | 0.00% | 0.00% | 0.00% | 0.04% | 99.96% |
| `deusex_demo` | v8 | 1 / 5 | 8128 | 8152457152 | 90.77% | 0.36% | 2.52% | 0.06% | 4.69% | 1.60% |
| `elasto_mania` | sm | 1 / 5 | 2144 | 2150451296 | 0.00% | 0.00% | 0.00% | 0.00% | 0.05% | 99.95% |
| `elasto_mania` | v8 | 1 / 5 | 1937 | 1942828433 | 57.56% | 1.03% | 10.12% | 0.72% | 27.31% | 3.25% |
| `tomb_raider_2_demo` (diagnostic) | sm | 1 / 5 | 338 | 339017042 | 0.00% | 0.00% | 0.00% | 0.00% | 0.00% | 100.00% |
| `tomb_raider_2_demo` (diagnostic) | v8 | 1 / 5 | 269 | 269809421 | 61.71% | 15.61% | 3.72% | 0.74% | 17.47% | 0.74% |

The raw perf record audit matched raw/injected/decoded sample counts for all 12 accepted captures and found no recorded LOST/LOST_SAMPLES events. This does not prove absence of sampling bias. Every successful trial independently matches original FULL hash, crossing counts, instances, marks and calls without settings, flush or loose mismatch. Exact ELF/PID/start-token/thread/no-descendant observations are retained at both boundaries, and the collector checks engine absence after close. This is boundary custody, not a continuous kernel journal.

Matched **single observations**, whole engine-process user+system CPU milliseconds including compile, restore and verification; these are neither five-sample medians nor fixed-window profiler-overhead measurements:

| App | Engine | Plain ms | Symbols ms | Sampled ms |
|---|---|---|---|---|
| `captain_claw_demo` | v8 | 6786.112 | 6384.247 | 14279.738 |
| `captain_claw_demo` | sm | 3087.284 | 2684.093 | 2748.771 |
| `tomb_raider_2_demo` | v8 | 16412.583 | 15996.890 | 14026.692 |
| `tomb_raider_2_demo` | sm | 2906.069 | 2919.389 | 3328.133 |
| `cave_story` | v8 | 16588.399 | 17916.678 | 16793.620 |
| `cave_story` | sm | 4273.485 | 4607.324 | 4489.798 |
| `elasto_mania` | v8 | 17759.352 | 19078.711 | 19030.353 |
| `elasto_mania` | sm | 5961.902 | 5006.582 | 4720.562 |
| `caesar3_demo` | v8 | 14119.988 | 13597.606 | 15602.796 |
| `caesar3_demo` | sm | 2561.951 | 3067.640 | 2899.881 |
| `deusex_demo` | v8 | 21924.204 | 23093.411 | 23689.055 |
| `deusex_demo` | sm | 15262.833 | 14424.243 | 14324.703 |

Disciples V8 plain/symbol-only controls and the failed-postprocessing strict replay retain their wait4 CPU receipts without an accepted sampled CPU share. No achieved browser FPS, fixed-window overhead or optimization speedup is inferred. Original host rendering/audio/filesystem import bodies, per-instance/guest-PC/internal-uop CPU and kernel CPU remain unknown. Counts never supply CPU weights.

## Failed bootstrap and verified cleanup

Before this collection, an authored payload-path error placed the collector at `bench/wasm-replay-profile.cjs` and dependencies at `bench/tools/wasm-replay/`. Its relative dependency was absent. The failed launcher produced no trial receipt. File capabilities verified the exact collector hash, dependency HTTP 404 at the required path and HTTP 200/hash match at the wrong path; every expected trial output was absent. Detailed command stderr was discarded by the maintained wrapper, so native execution in that bootstrap has no receipt and is not claimed. Its command endpoint was closed permanently. The environment was retrieved before verified archive. A static corrected-layout preflight passed before the separate fresh collection box; the failed box was never reused. Neither failure was an automatic-review rejection.

| Scope | Box ID | Created UTC | Server expiry UTC | Final state | Stopped UTC | STOP receipt |
|---|---|---|---|---|---|---|
| Bootstrap failure | bx_pvq24bkp | 2026-12-02T13:39:36.940Z | 2026-12-02T16:29:36.940Z | archived | 2026-12-02T13:42:15.777Z | stop_9eb71c87ecb36106 |
| Collection blocked | bx_ytwuyjen | 2026-12-02T13:43:29.467Z | 2026-12-02T16:33:29.467Z | archived | 2026-12-02T13:58:20.372Z | stop_f81302f94ff7866c |

Both independent watchdogs were started before CREATE with finite three-hour hard deadlines and confirmed server TTL 10,200 seconds. Global two-running-box capacity was checked through all API pages under the shared lock. Both boxes were task-owned `wine-bench-*`; no foreign box was changed. All unique successful archives/receipts and failed-trial evidence were retrieved and hash-verified before STOP. `independent-stop.json` separately verifies ARCHIVED; native launchers/watchdogs are absent. No DELETE or DELETE retry was attempted. Final postcheck free disk: 4178526208 bytes, above 1.5 GB.

## Regeneration and retained evidence

```sh
node scratch/runs/20261202-clean-corpus-cpu-census/regenerate.cjs
```

This read-only analysis uses the actual maintained `tools/corpus-hotpaths.cjs.load` on six explicitly partial one-repetition collections with their exact module maps, then discards candidate rankings. It rechecks sealed compiler facts, strict sampled receipts and raw samples in acknowledged monotonic windows. `analysis.json` retains every accepted leaf/repetition, categories, controls and UNKNOWN. Raw perf/jitdump/callchain bytes are retained once in compressed archive parts; every archive member is independently hashed. Raw text is materialized one game at a time for the maintained loader and removed afterward; virtual sample manifest entries preserve exact hashes/sizes. Regeneration needs the ignored run and published decoder revision. No module is executed or timed.

`artifact-manifest.json` establishes retained byte identity, not independent authenticity. Git plus the relevant binary diff, actual compiler-read journals, original media path/hash references and standalone replay inputs form the recovery recipe; no source-tree snapshot is retained. The prospective full-batch analysis scripts are retained as `planned-*-not-executed.cjs` and were never executed; they assert full completion and must not be used to claim it. The predecessor four-game census/rankings remain withdrawn. This task closes with the precise perf-inject collection blocker and no completed census or optimization priorities.
