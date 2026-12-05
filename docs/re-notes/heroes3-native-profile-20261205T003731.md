# Heroes III native interpreter-function profile, 2026-12-05

**The exact retained movement capsule now has a useful native profile and
matching V8/SpiderMonkey machine code.** Wasm function **1618** accounts for
47.90% of V8 and 39.51% of SpiderMonkey sampled user-CPU leaf periods. Its
source name is unknown in this stripped module. This establishes a costly
numeric interpreter-function target, not a guest map-controller share or the
cost of an individual operation. No emulator optimization was made.

This continues [the performance prerequisite](heroes3-performance-next-20261204.md)
beyond [the closed guest-controller audit](heroes3-exact-profile-20261204.md).
Evidence: `scratch/runs/heroes3-native-profile-20261205T003731/`.
Tracing and disassembly here are solely Windows 98 emulator compatibility and
performance engineering. No original-game media, guest patch, cheat, new game
route or current emulator build was used for profiling.

## Fixed inputs and controls

The original post-gate-repair movement capsule remains pinned at
`scratch/runs/20261203-heroes3-post-gate-repair-movement/heroes3_demo/`:

| Input | SHA-256 |
|---|---|
| Recipe | `5fd61dd0d2e552d988bfed126cccb617475bcb7d5a5a1d2f16f9a73abd347732` |
| Actual snapshot-twin module | `81160253c01e0b30e7de87aa4c97f7e955f385ec3e4b027e24ad14068fae3217` |
| Snapshot | `93fd1a9738e0055466238437a535504736da47fc3fa9dd6680c999fe141638e1` |
| WARP, no segments | `ef880dbe98b24e1ff31bc248507d3fb54ca81f71d3357024a5039f192c5df56e` |

Work is unchanged: batches **5682–5782**, **300 run calls**, **101 MARKs**,
**10,000 guest milliseconds**, **eight presentation events**. The producer's
historical compiler-input/runtime-read limitations remain; this is not a
current-build qualification. Node 24.18.1 validated the retained zstd snapshot
and producer projection locally without executing a guest.

The final quiet-box batch used `tools/wasm-replay-profile.cjs`: one **plain**
control and three **sampled** processes per engine. All **8/8 strict FULL**
replays passed their exact crossing counts, calls, MARKs, final hash and exits.
Both endpoints independently compared all 512 MiB of memory and the raw typed
words of **4,323 mutable globals in each of ten actual instances**. Original
endpoint hashes were `[2806756077,209417606]` and `[1709143597,956754688]`.
Controls and sampled runs reached identical endpoint expectations.

Sampling was `cpu-clock:u`, 997 Hz, inherited engine threads, frame-pointer
callchains, enabled after the first observer and disabled at the last MARK
before the final observer. Full native callchains remain in `perf.data`;
summaries use leaf IPs weighted by period. Enable/continue and disable handshake
tails are included; observer scans, kernel CPU and startup compilation are
excluded from the sampled window. Whole-process wait4 USER/SYS receipts remain
separate in `profile-verification.json`; they include compilation, restore and
verification and are never multiplied by these shares. This is not a repeated
CPU-time benchmark, overhead comparison, speedup or physical-FPS measurement.

## Profile and unknowns

| Engine | Samples across three runs | Function 1618 period share | Per-run range | All bound Wasm bodies | Unlabeled samples |
|---|---:|---:|---:|---:|---:|
| V8 | 2,599 | 47.90% | 47.26–48.77% | 80.18% | 19 / 0.73% |
| SpiderMonkey | 2,827 | 39.51% | 38.49–40.22% | 80.54% | 13 / 0.46% |

Every reported Wasm-body sample was independently rebound by its actual native
IP to one of **17,784 stable function ranges**, present in executable mappings
at **both endpoints** of that same process. No proportional allocation, current
source-name table or historical hot-function ranking was used. Of the bound
Wasm samples, **2,081 V8 / 2,277 SM** have exact function indices but unknown
names. Unknown names are different from unknown native sample ownership.

Other frequent bodies were indices 1790, 1041 and 13959 in V8, and 13963,
1041 and 1790 in SM, usually around 2–3% each. Their source names also remain
unknown. The non-Wasm remainder is **19.82% V8 / 19.46% SM**, including the
unlabeled samples above. Replay-name heuristics identify 6.46% / 9.27% of all
periods within that remainder; these are not an exhaustive replay-overhead
measurement. Native/JS residuals, JIT names and engine trampolines remain
explicit. The legacy GC-name heuristic also matches `StringConcatStub`; its
raw `gc` bucket must not be interpreted as measured GC CPU. No GC share is
claimed here.

Guest map reconstruction, map/render versus Miles/audio, guest ancestry and
internal uop-arm CPU shares remain **unknown**. Function 1618 can execute for
many guest paths. Its sampled cost does not assign CPU to `0x40e090`, identify
which guest work invokes it, or prove that a particular load/branch is costly.

## Matching native code and engine identity

Both engines ran optimized tiers on the same quiet AMD EPYC x86-64 KVM box,
four visible cores. V8 used `--no-liftoff --no-wasm-lazy-compilation` and its
snapshot blob; sampled runs add `--perf-prof`. SM used `--wasm-compiler=ion`,
`IONPERF=func`, the recorded library directory and per-trial spew directory.
`perf version 6.8.12` exported leaves using `--hide-call-graph`.

| Engine/input | Exact identity |
|---|---|
| V8 | `V8 version 16.1.70`, ELF `6325eed233a8a83b5df85fe3dd04a5915816cd3b4ab7ee626f67bac9f9bddc2f` |
| V8 snapshot blob | `c4dc062a90b5d7eebc1e4f5035b48913f0d2174f02f2e04bdd7e1b0b1105d7bc` |
| SpiderMonkey | `JavaScript-C163.0a1`, ELF `d76a528c95e06578317209efd0eb41d4ff692d8beb5988c0c2dabb17e0b3c448` |
| SM recovery archive | Mozilla nightly `2026-12-02-09-56-09-mozilla-central/jsshell-linux-x86_64.zip`, SHA `ce48af3b12cb24f8a7ef1567f2e2b0ee14f5f78c533cd0a7e18af06be2ad1909` |
| Collection tool | `13d1288c1bd47032c4b666b8ca98fe3493605b9191dcb299b2ba85325bf30e7a` |
| Corrected decoder | `9f0decf3ba073a5dac4ed9ee3802efa1b8b66fcdcfbdfc7047870ea1f732276a` |

Machine code was extracted from each sampled process's retained live jitdump
and disassembled with GNU objdump, not compiled in a separate extraction run.
Five frequent bodies per trial have code/assembly hashes and PID/index/range
bindings. Partial live-jitdump tails are explicitly excluded and their lengths
retained; no artificial compilation padding was needed.

Function 1618 occupies Wasm bytes **420689–434334** (exclusive end). In sample
zero its V8 body is **26,816 native bytes**, PID **7263**, code SHA
`33715b1e5fb624be745919653cb489304ae1f5be04c4e14c627c724b7829a8f0`;
SM is **20,819 bytes**, PID **8188**, SHA
`bd1538914e26929e042ef798772f75594384d898a334c778355e727c46659e63`.
Both show a large dispatch loop with opcode loads, range checks, table jumps
and stack-held state. V8 sample-zero offsets `+0x12fb/+0x12ff` are an opcode
load/compare pair with 25/29 samples. SM `+0x44` is a test with 26 samples and
`+0x83` a table jump with 11. Sampling skid and surrounding dependencies prevent
pricing those operations individually. `native-verification.json` preserves
the exact instructions and per-trial identities; selected full listings are
`v8-f1618-selected.asm` and `sm-f1618-selected.asm`.

This supports further investigation of this exact dispatch body. It does not
yet select an optimization or show a causal benefit from changing it.

## Concrete collector binding repair

`decodeSamples` formerly searched any symbol for `wasm-function[N]` before
requiring a native range. Official stripped SM bodies and **WasmTrampoline**
fast-entry/exit labels contain that text. The latter could be charged directly
to a Wasm function, including an imported function.

The real exports exposed **seven** such trampoline samples, **2/2/3** per SM
run. The fix routes both official SM label forms through the existing unique,
optimized, exact module/range/symbol binding. Those seven samples now remain
native/JS residuals; all actual Wasm-body leaves match the independent IP
census. Function 1618's shares and all sample totals are unchanged. Zero V8
samples needed this correction. A preliminary board shorthand incorrectly
called the first failed rebinding assertion V8; the subsequent board correction
and `binding-native-unbound.json` identify the actual seven SM trampolines.

The new tracked stripped-SM regression covers bound positives, missing,
duplicate, wrong-module/tier/site/range/symbol negatives, defined/import
trampolines and explicit null guest/uop shares. The original implementation
fails its negative control. The new suite, seven adjacent profiler suites and
`flock /tmp/wine-build.lock bash tools/build.sh` pass. The corrected decoder
was applied to the exact retained exports; no engine or guest bytes changed.
The corpus worker's separately published relative-output fix is preserved.

## Resources, preparation failures and retention

H3 received the first box before the corpus worker. Every allocation used the
shared capacity lock/registry and global two-box check; later H3 replacements
coexisted with the corpus box. Independent finite watchdogs started before
allocation, with 10,200-second server TTLs and hard deadlines under three hours.
Only portable replay inputs, standalone replay tools and task orchestration
were uploaded. No game binaries or repository were transferred.

Three earlier task-orchestration scopes are retained honestly:

| Box | Outcome before archival |
|---|---|
| `bx_46wmsn76` | My proof omitted endpoint crossing counts; plain observer refused before movement. |
| `bx_wneun2gu` | My projected expected receipt omitted 101 MARKs; plain FULL endpoints passed, final collector receipt refused. |
| `bx_x667jjnv` | Plain strict control passed; my compact exporter included raw globals and exceeded the 4 MiB download bound. |

All unique files from each scope were retrieved, hashed and independently
verified in its closed WCE archive before STOP. No CPU result from these
scopes is promoted into the final batch. Recovery of the oversized compact
file was verified from the archive before its redundant individual transfer
was removed from cleanup's fetch list. Each earlier box is **archived**; exact
creation/expiry/stop operations remain in its `lease.json` and stop receipt.

Final box **`bx_gcw3z9ak`**, `wine-bench-heroes3-native-profile-202612050045`:
created **2026-12-05T00:45:11.766Z**, expiry **03:35:11.766Z**, hard deadline
**03:45:07.030Z**. It stopped **00:48:43.011Z**, verified **archived** at
**00:48:43.232Z**, operation **`stop_62611a0f5efbe260`**. A separate metadata
GET confirms archival. Delete time/receipt are null; no deletion was requested.

Large raw staging stayed remote: **270 files / 821,654,743 logical bytes**.
Before archival every file was recovered and verified through the bounded,
deduplicated **59,362,224-byte** `sampled/native-evidence.wce`, SHA
`ce2fa5a8cfb5e537424b854baeed295e78e3e98482d5cc11c7655f03e292ffe6`.
No bulk raw extraction was staged locally. `native-inventory.json`,
`native-transfer.json`, `archive-reader.cjs` and the maintained retention
verifier supply member identities and recovery; derived injected DSOs have
explicit `perf inject` recovery recipes. Compact corrected reports and the
two selected listings are retained outside the archive.

Only this task's three replaced, closed proof inputs were moved to verified
gzip, with original/compressed hashes and recovery paths in
`closed-proof-archives.json`. Current capsule inputs, current proof, open
comparisons and peer evidence are untouched. Local evidence remains below the
200,000,000-byte reservation and sampled actual `/home` free space above the
6,000,000,000-byte floor. No local gameplay, browser or emulator route ran.
Git plus relevant diffs/new-file patches preserve source changes. Ownership
and resource release precede the task's final `result.json`.
