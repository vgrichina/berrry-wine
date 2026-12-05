# LF2 combat and TA Commander movement: verified quiet CPU baselines

The fresh twenty-trial cohort completed: two games, V8 and SpiderMonkey, five
repetitions per cell. An independent retained-receipt audit verifies all twenty
strict replays and all **81 required result files** against their remote
SHA-256 and byte lengths before the actual STOP. Canonical medians below use
whole-process wait4 **USER+SYS**, including all engine threads, startup,
compilation, restore, tier-up and verification. Each median selects the actual
middle receipt by integer combined CPU; its USER and SYS come from that same
receipt. No optimization, speedup or historical regression claim is made.

Evidence and the cohort's records:
`scratch/runs/lf2-ta-digest-transport-fix-20261205T215647/`.
The independently recomputed report is `audit.json`; raw receipts and five
record sets are under `quiet/`. Root `result.json` is written last.

| Game | Engine | Median USER ms | Same-receipt SYS ms | Median USER+SYS ms | CPU ms / guest second | CPU ms / presentation |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| LF2 | V8 | 2941.070 | 305.493 | **3246.563** | 324.6563 | 20.040512 |
| LF2 | SpiderMonkey | 1811.969 | 267.995 | **2079.964** | 207.9964 | 12.839284 |
| TA | V8 | 2779.547 | 300.635 | **3080.182** | 308.0182 | 7.281754 |
| TA | SpiderMonkey | 2667.993 | 176.931 | **2844.924** | 284.4924 | 6.725589 |

Presentations are audited API publications, not logical frames or physical/
browser FPS. The zero-based median repetitions are LF2 V8 4, LF2 SM 3,
TA V8 3 and TA SM 4. Every sample and its integer CPU counters are retained.

## Unchanged work and admission

This cohort uses the unchanged [LF2 combat recording](../re-notes/lf2-preflighted-combat-recording-20261205.md)
and [TA canonical window](ta-canonical-quiet-cpu-baseline-20261205.md).
There were no new game runs or game-media accesses. Original recipes,
qualified evidence, historical baselines and foreign recorder work remain
unchanged. Retained module identities do not claim a current-main build.

LF2 S1202–S1252 contains 50 run calls, 10,000 actual guest milliseconds,
162 audited presentations and one instance. This is the reduced-roster combat
profile, with previously observed P3 damage to human-controlled P2; it carries
no CPU damage, defeat or match-completion claim. Historical S1202's diagnostic
restore enables `api_log_on` from 0 to 1 under its trace option; that remains
disclosed. Both actual recorded endpoints pass unchanged strict replay, and
the separately restored S1254 checkpoint was exact in the producer evidence.
LF2 recipe SHA-256:
`541509ecfcebd4b751c5f16d28f8bbb62b1ad2d54daeb95bfd55ba309b4c3c94`;
module: `2fa03638a32a877666560cfa724ade244d9e9de4fffa9a438c3798d51036d277`.

TA uses aligned S26980–S27605 Commander movement/arrival: 3,126 run calls,
10,000 actual guest milliseconds, 423 audited presentations and four instances.
The older S5000 recipe and misaligned snapshots are excluded.
TA recipe SHA-256:
`753c4e22cd0c27f2e2e60d99be683e8306c72bd05de635d3af4dcc6f28682815`;
module: `bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`.

Immutable recipe/capture/producer identities, snapshot/module derivation,
WASNAP schema, artifact-bound canonical compiler facts and layout stamps pass.
All four local native preflights and every remote trial require strict FULL
replay of all 512 MiB and all 4,411 mutable globals in every instance at BOTH
endpoints, exact crossings/MARKs/run calls and final hash, empty settings/loose
mismatches, no flush and successful native termination/custody receipts.
Local preflights use finite supervision and shared weighted flocks; local
timing is disabled. `trial-plan.json` queues all twenty before allocation.

## Digest transport repair

Published transport fix **1bfb11e29** adds a complete-response frame to the
maintained verified client's remote inventory: nonce, byte length, SHA-256 and
end marker. The producer completes synchronous writes before exit. Collection
observes the same known successful command identity for at most ten incomplete
output snapshots within its original deadline. It never reruns a producer or
concatenates overlapping tails. Truncation flags, bad identity, failed status,
corrupt frames and excess bytes fail closed. JSON is parsed only after frame
verification; per-result SHA-256/size download checks remain mandatory.
Bounded hash/size/status observations and the inner failure stack are retained.

`diagnosis.json` reproduces the exact old `VerifiedBoat.exec` inventory parse
and `Unexpected end of JSON input` using an authored empty successful command
response. The demonstrated defect is accepting unframed stdout for that parse.
The historical upstream cause is **unknown**: the prior attempt retained no raw
failing output or inner stack, so a service race, network truncation, console
flush or output-cap explanation cannot be established. The new cohort needed
no delayed exited-output observations; its success does not resolve that
historical uncertainty.

The regression executes the actual framed producer through an injected API,
including an 81-entry inventory, empty and partial overlapping output, and
terminal empty/partial/corrupt/extra/truncated/unknown/failed controls. Invalid
inventories cannot replace existing seals. Offline transport/lifecycle tests,
20 globals/canonical tests, the retention test and the locked full build passed
before immediate strict pull/push. Two launcher/admission refusals (an existing
watch-log filename and a Node 20 host without zstd) occurred before any replay
or box allocation; both are retained. The admitted runner uses Node 24.18.1.

The final digest inventory contains the 81 required native/environment files
plus twenty deterministic generated runner files. All required files were
retrieved and verified before STOP; all twenty runner hashes/sizes also match
locally regenerated bytes from the pinned uploaded libraries and maintained
shell generator. Four distinct runner bodies and their recovery script are
retained. No required receipt or digest was waived.

## Quiet box and closure

Exactly one fresh box: **bx_5ksfg559**, named
**wine-bench-lf2-ta-digest-transport-202612052203**. Account-wide admission found
zero running benchmark boxes, under the global two-box cap. Only pinned replay
modules, WASNAP/WARP data and standalone replay runners were uploaded; no repo
or game media. Host: **AMD EPYC, four cores, x64**; V8 **16.1.72** and
SpiderMonkey **C162.0**. Full lscpu, engine ELF/version/flags, module, recipe,
producer and runner identities are retained in the plan/environment/admission.

Created **2026-12-05T22:03:52.532Z**; server expiry
**2026-12-06T00:53:52.532Z**; independent finite watchdog hard deadline
**2026-12-06T01:03:50.192Z**, three hours after admission began. Latest required
verified retrieval: **2026-12-05T22:05:33.913Z**. Actual STOP:
**2026-12-05T22:05:42.786Z**, operation **stop_53fec4de5cc652d1**;
maintained archived verification **22:05:43.276Z**. A separate client/API GET
independently confirms archival. Delete time and receipt are null; archival is
normal cleanup. The runner, watchdog and owned native preflight scopes exited;
ownership and board watcher close before root `result.json`.

Recovery uses exact Git identities, the retained transport patch, relevant
binary diff and task-local script patches, with original pinned input paths.
There is no source-tree archive. `/home` remained above the 1.5 GB floor.

## Preserved incomplete prior attempt

`scratch/runs/lf2-ta-canonical-quiet-cpu-baselines-20261205T213729/` remains
unchanged and excluded from this cohort. Its sixteen sealed trials, seventeenth
unsealed diagnostic trial and three unstarted trials remain incomplete, with
canonical medians null. Its earlier selector fix **98b883d48** validates the
original pinned globals producer sidecar before admitting a renamed replay;
legacy foreign-log and ambiguous-inventory refusals remain intact.

The prior box **bx_gwwzg5au** was stopped at **21:44:23.786Z**, operation
**stop_1839bc5944a0b7fa**, and independently confirmed archived. It was never
contacted, resumed, unarchived or reused by this task. Its unsealed samples
remain diagnostics and contribute nothing to the new medians.
