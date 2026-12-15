# Branch-clock gameplay inputs 6288

**Two inputs ready; the requested three-game prerequisite remains OPEN.**
Elasto Mania and Captain Claw have fresh branch-clock gameplay snapshots,
FULL WARP recordings, strict restore proofs, functional policy comparisons
and maintained-schema recipes. Diablo reached ordinary Tristram gameplay and
passed full restore verification, but its recording was cancelled by an
unknown incoming signal before END. It is not a third input. Both owner TODOs
remain open; no performance measurement, gate change or box was made here.

Evidence: `scratch/runs/branch-clock-perf-inputs-20261214T6288/` (6288 below).
Final `result.json` references the contained SHA-256/length manifest, read-only
entry manifests, closure audit and publication receipt. Frozen, rejected and
prior inputs remain unchanged. Operations on guest input/memory implement
Windows98 emulator compatibility, never real-user capture or security research.

## Ready entries

| Game | Ignored recipe path | Actual work | FULL recording |
| --- | --- | --- | --- |
| Elasto Mania | `scratch/perf-suite/elasto_mania/branch-clock-6288-20261214/elasto_mania/recipe.json` | 1051..1291; 7,619 guest ms; 219 presentations; 240 run calls | Four authenticated gzip/raw-chain segments; main instance |
| Captain Claw | `scratch/perf-suite/captain_claw_demo/branch-clock-6288-20261214/captain_claw_demo/recipe.json` | 1500..1540; 8,609 guest ms; 58 presentations; 320 run calls | Two authenticated gzip/raw-chain segments; main and cooperative T1 |

Tracked tiny mirrors:
`docs/perf/recipes/{elasto_mania,captain_claw_demo}/branch-clock-6288/`.
Recipe SHA-256 respectively:

* `48a6361cd60f32f30ac14aeea639c05a593e33ca2154819dd26135f482bce32a`
* `d478c69c3592e18c465380af60c03d4a34c0f485f03dbbf8f5b2a8d7eca0e2db`

Elasto S.wasnap is2,617,085B,
`48f109c8d2c0e7305e6b4b3296ccf9119684b12214f1141dc6ef81b268fefefa`;
actual META1051 includes `--branch-clock --clock=batch --tick-ms-per-batch=16`.
Claw S.wasnap is6,632,031B,
`ccccacd619e0085c10582d669f47213c4ab17f04a0f2656d64ca2eb062c133f6`;
actual META1500 includes `--branch-clock --clock=service
--cpu-blocks-per-second=5000`. Flags were present at bootstrap/save;
no fingerprint patch, META edit or batch-clock snapshot substitution occurred.

WARP segment zero respectively:

* Elasto:2,937,301B,
  `f1676cf8e4b81d64e7ce6fcf419f590275393c2f63bf5352dedb4658574fae40`.
* Claw:5,934,578B,
  `1fa9692ac83972432754eb5fc77924011ce795c0d7dd0a64f8098f7fc02be7db`.

Every compressed/raw segment is authenticated. Replay consumes all crossings,
both complete512MiB memory endpoints and all5,129 mutable globals of every
instance. Maintained full-window snapshot A/C/R passes all memory, crossing
count/digest, all21 host parts, end pixels and round trip. Claw's maintained
verifier checks the complete reference bijection; no UUID stripping or state
masks were added. Elasto endpoint `befbdad7:a1980d62`,1,609,234 crossings,
digest `64517a79:d9ffe2c8`; Claw endpoint `31e9749b:6c4a89e2`,64,988 crossings,
digest `09e92221:948c35ea`.

Selected frames were personally inspected: Elasto rides/jumps/falls on New
Wave; Claw moves, jumps, swings and fires in La Roca. Input releases are
explicit and bootstrap all-UP state is retained.

## Source and functional proof

Initial strict normal pull failed on foreign `lib/host-imports.js` WIP.
Entry local HEAD `4edf7170ea0e378ac648718db4b89cb19c2a9951` is distinct from
pinned origin/main `09cf3d1f5e4c91e88f5df41e8f1cba50e1b2ee4b`.
Resolver SHA-256
`8452643919bd79dbb0c326af847655764e2f58d02f8a3a063208078f9ac40716`
reads canonical Git objects from this checkout, with6288's own config/audit.
No copied source tree or foreign WIP adoption was used.

Fresh canonical compilation produces base2,862,613B,
`478c6debe003af9e75c3350c8be523918d9f179fe8a2a1c8e249fc627c62263c`,
and snapshot twin2,928,763B,
`5321ca17c1ec9b6616f8af7ab1a835db6837503d59211ad6816bf11455e81bc8`.
One immutable module pair is retained, hardlinked by the ready entries.
Node24/compiler/hostJS/loadedWASM identities are explicit before execution.
Exports `set_uop_arena_mb`, `xlat_reset`, `xlat_policy_get` pass preflight.
This is canonical compiler acceptance, not standard full-build acceptance.
Only documentation and tiny recipe mirrors are committed by6288.

Elasto uses canonical source with `sourcePatch:null`. Claw required CLOSED6276
shared-heap/verifier fixes, after an actual canonical `ESHAREDHEAP_TARGET`
failure. Source is explicitly origin09cf plus three JS Git-blob overrides from
`dc897c4a45c5d9c74a15a53e956849dbf22f5f57` (including a prior committed
descriptor dependency). Patch SHA-256:
`b271ac3689d5bc0cec4eed78e9cff8540f19ab8ae87d726f968b9d23b79f5a05`.
Recovery uses6288 `source-claw-fix.json`, `claw-fixed-source-audit.jsonl` and
contained `source.patch`. Canonical WAT/module bytes stay identical. No foreign
source hunks were edited or republished.

Each functional arm uses the SAME S.wasnap and `--snapshot-retranslate`.
Default/null/gate12+age524288 have identical API/batch work, guest crossings/
digest, all21 host-part digests, clocks, presentation/renderer state and exact
endPNG. Actual policy acceptance is checked on ALL instances, including Claw
T1; gate control uses maintained scheduled `uop-gate` after restore.
Raw allocator/translation diagnostics and serialized reference differences
remain unmasked; equality is not claimed for allocator state. CPU, instructions,
FPS and performance conclusions are null.

Claw's saved service rate is5000. Ordinary45-batch input at that rate spans
about408 guest seconds. Recording explicitly schedules `1500:cpu-rate:200000`,
preserving current guest time, identically in all arms. `input.json` and source
receipts carry both rates. Elasto's7.619s/219-presentations passes the maintained
active-100-presentations schema adapter.

## Preserved limits and first failures

Elasto v1 completes one extra unrecorded batch1291 after WARP END1291.
Its capture/end.png is not claimed as the exact endpoint; strict independent
`verify/C.png` and full replay memory identify END1291.

Claw heavy recorder finish drains a deferred host byte after the final MARK.
The first early-MARK memory assertion failed and remains retained. Corrected
proof compares the ENTIRE native/replay memory at complete END, plus every
global at MARK and END. Static grammar audit proves no guest run/import after
the final MARK: recorded presentation getters, `svc_flush` and deferred host
write only. No replay bytes or state fields changed. Sealed diagnostic
`closedSegmentsRead:100001` is an old checker metadata error; actual count2.
Root `claw-final-drain-audit-erratum.json` corrects it without changing sealed
files.

Other retained first failures: resource admission before guest spawn; invalid
own scope name; optional Node `--predictable` rejected by Worker execArgv before
guest startup; Claw initial startup HTTP race; first Claw gate arm leaving T1
at32768. New qualified scopes use supported arguments/readiness/all-instance
policy control. Failed outputs remain separate.

## Third input and closure

LF2 was coordinated with6284 before any original. Retained2336/2276 route text
requires missing `boot-route.json` and `request1.json`; accepted seed922 is
absent too.2140 retains title/loading setup followed by missing adaptive
requests.1272's unknown SIGKILL is excluded. No LF2 original was launched.

After6276's actual release, the authorized single fresh Diablo goal bootstrapped
under branch clock/batch50ms into Tristram. Strict full A/C/R3100..3260 passed
all512MiB/three instances/21parts/endpixels/roundtrip,14,810 crossings;
selected town/walking frames show responsive ordinary gameplay. FULL producer
native root3623337/start111974422 received SIGTERM at00:16:18 before original
930s deadline. Sender/cause UNKNOWN. No resource abort: sampled minimum RAM
3,305,762,816B/disk1,731,391,488B. Controller cancellation then TERM/KILL closed
guest3623357 at00:16:20 with both EOF/fsynced gzip. Its two-segment prefix has
no END and is NOT READY. Six individual Worker exits were not observed; this
failure cannot inherit normal-close qualification. No stale endpoint contact
or unknown-signal continuation retry. Civ2 failed3530 and Claw parked1784 remain
excluded.

Final closure audit separates successful native/Worker joins from killed or
failed-startup telemetry. Runtime PID/start identities are absent or reused;
native scopes have actual close/bothEOF/synced logs. Synchronous Git helper
children have return/absence evidence rather than exhaustive start records.
Disk/RAM floors are sampled, not an unsupportable continuous guarantee.
After-checks match513 Elasto,3 Claw and4 Diablo original media pins. No fetch.

Third actual input remains a prerequisite: future work needs an explicitly
authorized fresh route/scope or recovered ordinary LF2 route assets, never this
incomplete prefix. Both ready entries were separately announced/frozen for
consumer6300. Publication receipt records the sole postcommit strict pull/push
attempt; foreign WIP must not be repaired/stashed/bypassed. All box ID/state/
expiry/create/delete/stop receipt/watchdog fields are null.
