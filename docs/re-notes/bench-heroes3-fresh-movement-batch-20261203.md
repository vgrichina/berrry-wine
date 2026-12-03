# Fresh Heroes III movement: quiet replay batch, 2026-12-03

All **30 strict FULL replays passed**: three original-game gameplay capsules,
five repetitions on each of V8 and SpiderMonkey. Maintained
`tools/bench-box.js plan/run` used `cpuMetric:user` without changed gates or
substituted inputs. Evidence: `scratch/runs/20261203-bench-heroes3-fresh-movement-batch/`;
raw receipts, all repetitions and maintained results are under `batch/`.

| Game | Engine | Guest ms | Presentations | Median pureMs | Speed | Presentation ceiling /s | USER ms | SYS ms |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Heroes III fresh movement | V8 | 10000 | 8 | 1555.212 | 6.430 | 5.144 | 3155.866 | 601.539 |
| Heroes III fresh movement | SpiderMonkey | 10000 | 8 | 1743.564 | 5.735 | 4.588 | 2690.733 | 547.015 |
| Pharaoh working well | V8 | 10000 | 22 | 740.108 | 13.512 | 29.725 | 1986.760 | 447.713 |
| Pharaoh working well | SpiderMonkey | 10000 | 22 | 842.399 | 11.871 | 26.116 | 1387.401 | 272.672 |
| Worms 2 | V8 | 10733 | 644 | 2832.353 | 3.789 | 227.373 | 4321.038 | 403.187 |
| Worms 2 | SpiderMonkey | 10733 | 644 | 3216.254 | 3.337 | 200.233 | 3972.970 | 318.220 |

Speed = guest ms / median pureMs; ceiling = presentations × 1000 / median
pureMs. `pureMs` is replay run-export elapsed time minus host imports; it
excludes startup/compile/restore and is **not CPU time**. These ceilings are
not measured browser FPS. Marks and runCalls are not frames. USER is the
median whole-process wait4 USER receipt, with SYS from that **same** repetition
(zero-based repetitions H3 V8/SM: 4/4; Pharaoh: 0/3; Worms: 4/1). CPU includes
all engine threads, startup, compilation, restore, tier-up and verification.
The pureMs median is selected separately. Raw unrounded values and all five
observations per row remain in `batch/result.json` and `verification.json`.

## Host, correctness and cleanup

Quiet box **bx_me5hqf92**, name
`wine-bench-heroes3-fresh-movement-202612030259`: AMD EPYC, four visible CPUs,
four cores, one thread/core, x86-64 KVM. V8 **16.1.28**, native ELF SHA-256
`27e63e5cffba0569f5c5c2141feb639720605b5a40f83ef22b4ff50e136b48dd`;
SpiderMonkey **JavaScript-C162.0**, native ELF SHA-256
`336846f8870c7c7dba0cd2f2ec203f4b187f1f7b4b94a99efd074c37c2d7f4ba`.
Default mixed tiering; V8 used `--experimental-wasm-return-call` and its
recorded snapshot blob. `batch/remote/environment.json` retains lscpu, flags,
versions and native-counter identities.

Created **2026-12-03T03:00:04.780Z**; server expiry
**2026-12-03T05:50:04.780Z**; independent hard deadline
**2026-12-03T05:59:50.040Z**. The maintained tool checked account-wide capacity
under its shared lock before allocation, requested a 10,200-second server
TTL, and started its independent finite watchdog before allocation. Only
this assigned box was operated on. Engine setup and exact-pin uploads
finished before timing; replay children ran sequentially. Uploaded files
were exact modules, snapshots, WARP capsules and the three standalone replay
runtime files; no game files or repository were copied.

Every repetition passed maintained FULL memory hash, exact crossing counts,
mark/runCall identity, empty settings/loose mismatches, native ELF identity,
wait4 successful exit and independent procfs no-descendant/no-leak checks.
These are sampled process observations, not a kernel-wide custody journal.
Timed replay used the maintained default correctness contract; it did not
enable the optional additional all-global observer. Producer proofs remain
separate evidence. `verify.cjs` re-admitted the exact plan, rehashed every
uploaded input and independently rechecked all 30 receipts, medians and
arithmetic: **PASS**. The maintained synthetic-only bench-box tests also
passed. No tracked code changed; no build was needed for this documentation
change. There were no local game/replay timings, new recordings or workers.

Unique receipts were retrieved before STOP. `batch/stop-receipt.json`:
state **archived**, stopped **2026-12-03T03:03:14.601Z**, verified
**2026-12-03T03:03:14.953Z**, operation **stop_62a5bd6ac4a7a6d3**.
Result status is **complete**, benchmarkVerified true, missingResults empty;
deletion time/receipt are null. No deletion was attempted or requested.
Sampled local free disk minimum was **7,177,613,312 bytes**, above 6 GB.

## Exact capsule identities and provenance limits

The three recipe directories, in order, are:

- `scratch/runs/20261203-heroes3-post-gate-repair-movement/heroes3_demo/`
- `scratch/perf-suite/pharaoh_demo/working-well-current/pharaoh_demo/`
- `scratch/perf-suite/worms2_demo/current-producer-20261202/worms2_demo/`

Full SHA-256 identities (each WARP has no continuation segments):

| Game | Recipe | Exact recorded snapshot-twin module | Snapshot | WARP |
|---|---|---|---|---|
| H3 | `5fd61dd0d2e552d988bfed126cccb617475bcb7d5a5a1d2f16f9a73abd347732` | `81160253c01e0b30e7de87aa4c97f7e955f385ec3e4b027e24ad14068fae3217` | `93fd1a9738e0055466238437a535504736da47fc3fa9dd6680c999fe141638e1` | `ef880dbe98b24e1ff31bc248507d3fb54ca81f71d3357024a5039f192c5df56e` |
| Pharaoh | `0652f86cc02702cd6e9f0b052b0f8a9ea46f7b694d309edb4da903a6ae06b347` | `81160253c01e0b30e7de87aa4c97f7e955f385ec3e4b027e24ad14068fae3217` | `fe0e9fa2f9b198e3159f60010b3554ee198a60a27e4d53c86095a37dcc156403` | `6b966b2d24a512cd8e591798c43bcc9f1ad33f3c1ae7ab58e3e58c048e3fd41e` |
| Worms 2 | `1150e88337315b1bc2bed7a45d10c866dd516144f0d26edd6e56d9131353cf4f` | `5c5e300cfb045f5842e17748eeec199d31fdfa02c0a386402a4a7c2d9cacb89d` | `4bb7c05440a1792f1811fac4337def5da91ba65e538e3cc92ea41642778e9015` | `53a289b903db2a295ac5aabd34a715555f2e93c703ab4abe9658dff4cc195ca5` |

Recovery uses these existing capsule paths and their producer recipes; no
large local duplicates were made. `preflight-node24-plan.json` and
`batch/plan.json` retain complete upload identities and expected replay
hashes/counts. Admission Git and relevant binary diff are retained separately;
Git plus that diff is the source archive, not a source-tree snapshot.

The first plan command used default Node 20.20.2 and refused zstd snapshots:
`snapshot: zstd-compressed snapshot requires a Node host with zstd support`.
Its stderr is preserved. Using already installed **Node 24.18.1**, the
producer's host version, passed the unchanged maintained checks before any
allocation. This changed the host prerequisite, not the capsule or gates.

[The H3 producer note](heroes3-post-gate-repair-movement-20261203.md) discloses
concurrent `lib/snapshot/session.js` drift and an **incomplete actual runtime-read
journal**. This batch does not establish unchanged runtime source, full
dependency closure, or edit/read/revert detection. No new admission rule was
invented from those limits. Pharaoh's maintained legacy projection relies
on its reviewed recorded duration/presentation assertions, rather than a new
raw all-instance denominator audit. These are individual fixed gameplay
windows on their respective recorded modules, not a common-current-build
comparison, optimization A/B, steady-state FPS measurement, or performance
improvement claim. H3 covers early movement, not the full completed walk.
