# BG2 / Heroes III / Worms 2 quiet throughput, 2026-12-03

**All 30 strict FULL replays passed**, five repetitions per game on each engine, with all-global endpoint checks enabled. Maintained bench-box plan/run used installed absolute Node `/home/user/.nvm/versions/node/v24.18.1/bin/node`, verified as v24.18.1 with native zstdDecompressSync before the first plan. That first plan passed. The previous default-Node20 prerequisite failure remains documented in [its note](bench-bg2-qualified-party-gameplay-20261203.md); this is a separately authorized batch.

Evidence: `scratch/runs/20261203-bench-bg2-node24-gameplay-batch/`; maintained raw receipts, environment, records and result under `batch/`.

| Game | Engine | USER ms | Same-repetition SYS ms | Median pureMs | Guest/pure speed | Presentation ceiling /s |
|---|---|---:|---:|---:|---:|---:|
| BG2 party movement | V8 | 9160.763 | 442.274 | 8217.155 | 1.396 | 41.742 |
| BG2 party movement | SpiderMonkey | 11682.710 | 364.167 | 11036.704 | 1.040 | 31.078 |
| Heroes III early movement | V8 | 1434.345 | 218.032 | 655.080 | 15.265 | 12.212 |
| Heroes III early movement | SpiderMonkey | 1131.707 | 171.837 | 685.558 | 14.587 | 11.669 |
| Worms 2 | V8 | 1765.082 | 145.255 | 1113.932 | 9.635 | 578.132 |
| Worms 2 | SpiderMonkey | 1536.367 | 125.870 | 1245.206 | 8.619 | 517.184 |

USER is primary whole-engine-process wait4 CPU, including all threads, startup, compilation, restore, tier-up and verification. Each row selects the third of five USER observations; SYS is from that same repetition, not a separately selected median. Zero-based selected repetitions: BG2 party movement V8 0; BG2 party movement SpiderMonkey 0; Heroes III early movement V8 4; Heroes III early movement SpiderMonkey 1; Worms 2 V8 2; Worms 2 SpiderMonkey 4. Raw integer microseconds / 1000 gives CPU milliseconds. pureMs is separately median-selected replay run-export elapsed time minus host imports; it excludes startup/compile/restore and is not USER CPU. Speed = guest ms / median pureMs, and ceiling = actual presentations × 1000 / median pureMs. These are replay diagnostics, not achieved browser FPS. MARKs and runCalls are not frames.

Fixed work: BG2 11473 guest ms / 343 actual presentation events; H3 10000 / 8; Worms 2 10733 / 644. All repetitions use the exact corresponding recorded work and module.

## Host and strict results

Quiet box **bx_45v22cau**, name `wine-bench-bg2-node24-202612030358`: AMD EPYC, 4 visible CPUs, four cores, one thread per core, x64. Native engines: **V8 version 16.1.28**, ELF SHA-256 `27e63e5cffba0569f5c5c2141feb639720605b5a40f83ef22b4ff50e136b48dd`; **JavaScript-C162.0**, ELF SHA-256 `336846f8870c7c7dba0cd2f2ec203f4b187f1f7b4b94a99efd074c37c2d7f4ba`. Default mixed tiering; V8's exact flags/snapshot blob and engine executable identities are retained in `batch/remote/environment.json`.

Created **2026-12-03T03:58:11.729Z**; server expiry **2026-12-03T06:48:11.729Z**; independent hard deadline **2026-12-03T06:58:00.505Z**. The maintained shared capacity lock checked account-wide listed boxes and unresolved reservations before allocating one assigned prefix box, at most two running bench boxes. The independent detached watchdog started before allocation; server TTL was 10,200 seconds, hard cap three hours. No other box was operated on.

All 30 receipts passed exact FULL recorded/replayed hashes, crossing counts, MARK/runCall boundaries, empty settings/loose mismatches, no flush, all 4,323 mutable globals on every instance at both endpoints (BG2 six, H3 ten, Worms one), native ELF identity, successful wait4 termination and independent sampled procfs no-descendant/no-leak checks. `verification.json` lists every strict receipt. Its same-worker independent median sorting and dimensional arithmetic checks passed, alongside maintained re-admission and rehashing of every upload identity. Procfs sampling does not establish a kernel-wide custody journal.

The maintained synthetic-only bench-box, four all-global tests and retained-evidence tests passed; their logs are retained. No tracked code changed, so no build was required. No local timing, replay/capture, game/browser route, download, source hunt, core/tool edit or worker occurred. Engine installation ran only on the assigned quiet box and finished before timings.

## Exact retained inputs and limits

| Game | Recipe SHA-256 | Replay module SHA-256 | Snapshot SHA-256 | WARP SHA-256 |
|---|---|---|---|---|
| BG2 party movement | `3aa24c65f0cb002094add4672ca6b2f7763f579ecfbeac705dce46beba7678d8` | `81160253c01e0b30e7de87aa4c97f7e955f385ec3e4b027e24ad14068fae3217` | `98642b565cecacef8907419f243ad55cf52e762bf560785d271030df147c8907` | `244ca5fe7a8615df2a6463e53388ca38a203b215f51e6ddff14f41011a0bb9d6` |
| Heroes III early movement | `5fd61dd0d2e552d988bfed126cccb617475bcb7d5a5a1d2f16f9a73abd347732` | `81160253c01e0b30e7de87aa4c97f7e955f385ec3e4b027e24ad14068fae3217` | `93fd1a9738e0055466238437a535504736da47fc3fa9dd6680c999fe141638e1` | `ef880dbe98b24e1ff31bc248507d3fb54ca81f71d3357024a5039f192c5df56e` |
| Worms 2 | `1150e88337315b1bc2bed7a45d10c866dd516144f0d26edd6e56d9131353cf4f` | `5c5e300cfb045f5842e17748eeec199d31fdfa02c0a386402a4a7c2d9cacb89d` | `4bb7c05440a1792f1811fac4337def5da91ba65e538e3cc92ea41642778e9015` | `53a289b903db2a295ac5aabd34a715555f2e93c703ab4abe9658dff4cc195ca5` |

Directories are exactly those in `manifest.json`: corrected [BG2 DirectInput export-coverage](../re-notes/bg2-directinput-export-coverage-capture-20261203.md), plus H3 and Worms recipes from the [prior movement batch](../re-notes/bench-heroes3-fresh-movement-batch-20261203.md). BG2 uses WARP 244ca5fe, strict producer FULL 90eabc53:480b64be, 343 presentations / 11,473 guest ms. The older failed BG2 WARP was not used. No continuation segments were present.

[H3 producer provenance](../re-notes/heroes3-post-gate-repair-movement-20261203.md) explicitly remains limited by an incomplete actual runtime-read journal and concurrent lib/snapshot/session.js drift. This batch does not establish unchanged runtime source, full dependency closure, or edit/read/revert detection. H3 covers early movement, not the full completed walk. This is absolute throughput of individual recorded gameplay windows on their exact retained modules, not a common-current-build, unchanged-source or optimization A/B claim. No new browser, combat or audio qualification is inferred.

Only exact replay modules, WARP/snapshot files and the three standalone runtime files were uploaded (12 files, 378044221 bytes). They were reused locally in place; no repository, game media or local payload duplicates. Git revision and relevant binary diff are retained; recovery follows `RECOVERY.md` and the original producer recipes.

## Cleanup and publication

Unique results were retrieved and verified before STOP. `batch/stop-receipt.json`: **archived**, stopped **2026-12-03T04:02:49.668Z**, verified **2026-12-03T04:02:49.747Z**, operation **stop_9803cc93cc2ed356**. Result is complete, benchmarkVerified true, missingResults empty. Deletion time/receipt are null; no DELETE was attempted or retried.

Local forecast was 94,371,840 bytes below the 100 MB cap; sampled free disk minimum **6519148544 bytes**, above 6 GB. Workspace at verification was 631187 bytes; final inventory is sealed separately. All owned local runner/watchdog/monitor processes are verified stopped in final closure. No automatic-review rejection occurred. Only this ready note is committed with immediate strict-SSH pull/push; a concise new results table is sent once through authorized Telegram text-file delivery. Final publication, delivery, artifact readbacks and process closure precede the root result.json written last. Ownership is released and this single-task worker stops.

The repository-wide evidence check reports 120 foreign containment errors, 65 missing references and 331 invalid records; no global pass is claimed. This run's final schema, containment, named-artifact existence and SHA-256 readbacks are checked separately before sealing.
