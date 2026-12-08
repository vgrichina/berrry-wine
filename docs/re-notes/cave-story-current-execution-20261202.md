# Cave Story current execution, 2026-12-02

Task `T-c2cdfca7-6fdf-4927-aa08-823742849143`. Evidence lives in
`scratch/runs/20261202-cavestory-current-exec/`. This is Windows 98 emulator
compatibility work: ordinary JP guest input exercises the original game,
not the host user's keyboard. No public deployment is involved.

The registered app is `cave_story`, candidate `cave-story`. All 435 manifest
entries are present and hashed in `registered-media.json`. The executable
matches SHA-256 `e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`.
No media was fetched or copied into evidence.

The full locked build failed at `callback-census` before compilation. Its
exact changed, unknown and stale producer diagnostics are in `build.log`.
The worker did not refresh census hashes or modify foreign code. A diagnostic
module compiled by the Caesar III worker from the shared current sources is
retained as `current.wasm`, SHA-256
`c343bec435d201d9c9864b593bfa3aba1a316bf5ccddc3b8080f96efdae68644`, with the
producer compile log. The coordinator subsequently repaired the census and
perf-live's full locked build passed; `shared-build-after-repair.log` retains
that result. Its canonical module is byte-identical to the retained diagnostic
module (the SHA-256 above). The earlier failure remains recorded. The build
repair does not supply gameplay or performance evidence or justify promotion.

## Fresh gameplay and input

The supervised current-source original reached a playable starting cave room.
Personal review of `gameplay-a.png` (batch 842) and `gameplay-b.png` (885)
shows the character moving from the central platform to the lower right.
Ordinary Right down/up was delivered at batches 844/887 and Z down/up at
851/862. The maintained test's movement assertion passed before the added
snapshot request. These are gameplay/input evidence, not a performance result.

The added save then failed at `lib/snapshot/format.js:50` with
`TypeError: zlib.zstdCompressSync is not a function` on Node 20.20.2.
The process scope closed with exit 1, no signal and no leaked processes;
`guest.log`, `route.log` and `supervisor/receipt.json` retain the exact cause.
No failed endpoint was contacted again. Two earlier run-local wrapper path
mistakes stopped before guest startup; their scripts/logs/receipts are retained
with `preflight-skip-` and `preflight-pathfail-` prefixes. They are harness
preflight failures, not game regressions.

## Verified snapshot and WARP

The dedicated snapshot worker restored the missing host integration and
fixed Node 20's optional-zstd compatibility in `daeb4075c`. Initial missing
flag checks and the failed original save remain evidence of resolved shared
prerequisites. No emulator or game-route correction was needed by this worker.

A fresh deterministic route reuses the observed Z-event batches. At batch
841 it changes the execution budget to 100 blocks, then requests a bounded
`842+10` save. The actual save is batch 842: 4,376 pages, two cooperative
instances and 19 host parts. Its personally reviewed image shows the playable
starting cave. `fresh-save/command.json`, `input.txt`, source patch and native
supervisor receipt retain the exact reproduction.

`verify-record/verify/verdict.json` proves uninterrupted versus restored
continuation through batch 967: identical memory, all host-part digests,
6,284 crossings, exact end PNG and all non-META round-trip chunks. All three
verification children exited 0 without leaks.

The first recording, 842–967, passed full-memory replay but spans **23,766
guest milliseconds**. It is retained as calibration, not the requested
window. The final shorter recording is:

| Field | Actual evidence |
| --- | --- |
| App / window | `cave_story`, batches 842–895 |
| Guest duration | 11,372 ms, from original replay-boundary clocks |
| Presentation events | 1, summed `frameEnds` delta across both instances |
| Run calls / instances | 335 / 2 |
| Full-memory replay hash | `2032051906:54687773`, recorded = replayed |
| Snapshot SHA-256 | `f6e2fc72d38464bd6a7a9fbd5b31916a54140427b127c276fc9c319f1a272236` |
| Snapshot twin SHA-256 | `08c54b7678067b060f07db85992516226b0d1a16b17dc7d049a6267de1210cb8` |
| WARP SHA-256 | `804e7464cbd9ea5e6f4043f29a01dbf479b3bc4c9ea8581dfb715ac4884844c9` |

The end image was personally reviewed as the same playable cave. The short
window includes ordinary Right/Z input; independent original before/after
images establish responding gameplay input. One presentation event is a
small denominator and does not establish physical FPS or steady-state speed.

The canonical capture is `scratch/perf-suite/cave_story/recipe.json`, with
hashed snapshot, exact twin, WARP, input, patch, capture evidence and logs.
The old preparation recipe is preserved byte-for-byte as
`preparation-recipe-20261202.json`. `loadRecipe` and suite validation pass;
validation correctly reports `targetMet:false` without engine receipts.
Source basis is `74d6b235f` plus the retained patch; the relevant source patch
is byte-identical at the documentation-only descendant `5d1343ebb`.

## Quiet benchmark handoff and limitations

The latest owner instruction reserves final CPU measurement for the single
quiet benchmark worker. The complete capture and hashes were posted to that
worker on the messageboard. Both native engine binaries exist locally, but
this worker performed no native d8/SpiderMonkey benchmark. Incidental timing
fields in correctness-tool logs are not performance evidence. Final CPU
ms/guest-second and CPU/presented-frame remain null pending the quiet batch.
No benchmark box was created here: ID/state/expiry/create/delete/stop receipt
are all null.

The owner changed serialization while a legacy correctness scope acquired its
lock. Its childless cancellation check correctly refused; no signal was sent.
That scope completed verification and calibration, then naturally reached its
finite measurement-assembly deadline because the marker permitting local CPU
execution was deliberately withheld. The fresh short capture used the shared
three-slot helper, exited normally and leaked no processes. This expected
wrapper deadline is not a guest or snapshot failure.

Japanese dialogue correctness, original-package integrity and distribution
review remain unresolved release gates. No promotion or public deployment
occurred. This task changed only this investigation note; foreign WIP was
preserved.

## Fresh main verdict, 2026-12-07

[Current-main verdict](cave-story-tier-a-current-main-verdict-20261207T1232.md):
fresh Git-only boot reaches First Cave through its ordinary door and responds
to movement, health 3. Garbled room-title text and a published input source-test
failure are reproduced. Replay/browser/audio/package/performance gates remain
open; CPU/FPS null. The earlier failed scope and historical capsules retain
their original status.

## CP932 and Japanese font correction, 2026-12-07

[Locale and outline-font correction](cave-story-cp932-locale-and-japanese-font-rendering-20261207T1308.md)
records the generic decoder/charset/font chain, licensed retained subset and
bounded current-game validation. Its exact source and remaining release gates
are separate from historical capsules above.

## Authenticated maintained First Cave continuation, 2026-12-07

[First Cave onward attempt](cave-story-first-cave-onward-and-polar-star-20261207T1420.md): exact 1348 FIRST3099 restores with full 512 MiB, both instances' 4,415 globals and all 19 complete host parts before STEP, then exact +40. One service-clock Left hold reaches a floor spike and death; diagnostic3161+40 shows the native Japanese death message. Normal QUIT, no new healthy FIRST/BEST, room or Polar Star; unchanged 1348 healthy save recommended.

## Default service-clock safe-opening readiness, 2026-12-08 (2120)

[Current service-window investigation](../perf/cave-story-service-gameplay-performance-window-20261208T2120.md)
pins published eb3/canonical065bad and registered Japanese ACP932/font/media.
A fresh Z-only boot earns safe Start Point stage13 HP3 without route progress;
ordinary budget partitioning supplies a new seed at the default service5000.
Exact saved endpoints, completed DD, pre-STEP full512/all actual META globals/
all19 host parts, independent +40 and producer/preparation outcomes are in the
linked note and run evidence. CPU/FPS remain null pending authorized full
faithful original/independent-record capture, replay and quiet V8/SM medians.
Historical 2012 failures remain literal; 2072's old clock/module is not loaded.

## Prepared Start Point numeric performance, 2026-12-08 (2212)

Quiet box measurement now supplies numeric metrics for the existing 2120 safe
Start Point window: **4.7411565577 CPU-derived fps**, **0.1029124215 guestFps**,
and **210.919 USER CPU ms per completed compositor frame**. This is actual
repeat 3 of five, sorted by USER CPU (207.332–243.426 ms/frame); SYS comes from
the same sample. One authentic 800×600 DirectDraw publication, sequence
323→324, spans 9,717 guest ms and 48,581 retired blocks (paused time 399 ms).
No batches were counted as frames. Physical monitor FPS and logical game-frame
count remain unknown. No jumping, Polar Star or deeper gameplay occurred.

Five observer-free native prepared-loop process.cpuUsage deltas exclude boot,
initial compilation, restore, full observers, endpoint hashing and capture hooks;
all process threads, ordinary WASM/host JS/compositor and concurrent tier-up
inside the window are included. Five separate authentic captures match the
canonical renderer endpoints and exact 2120 event chain. All ten ordinary CLI
stop911 scopes finish runtime0/supervisor0/leakedfalse. Prior 2120 full-memory,
all-globals/19-parts/+40 and acknowledged Quit943 proof remains historical.

Published main was verified remotely as c53aabb7. Its current host/CLI active
paths are equivalent for these arguments, but its WAT runtime differs. The
measured module remains historical eb3/canonical065bad/actual twin1952; snapshot
compatibility with the current WAT runtime is unproven. These are not current
WAT runtime numbers. Independent WARP/replay/crossings, SpiderMonkey performance
and native guest ExitProcess gates remain caveats. No optimization is claimed.

Evidence: scratch/runs/cave-story-prepared-window-performance-numbers-20261208T2212/;
numeric suite: scratch/perf-suite/cave_story/prepared-window-performance-numbers-20261208T2212.json.
Hardware/engine/module/source hashes, every sample and closure receipt are
retained. All 45 small evidence files were retrieved, SHA-256/length verified
and fsynced before archiving owned bx_2pks8gam (three-hour independent TTL).
Historical inputs and foreign WIP remain unchanged.

## Actual published-main runtime numbers, 2026-12-08 (2240)

[Current-published runtime measurement](../perf/cave-story-current-published-runtime-performance-numbers-20261208T2240.md) closes the current-WAT gap: exact published3894/canonicalb727b55c/twin68f14984, fresh ordinary safe Start Point seed, **11.0560764196 CPU-derived fps**, **0.1029124215 guestFps**, **90.448 USER CPU ms per completed publication** (actual middle repeat3/5). One authentic800×600 DirectDraw publication323→324 spans9717 service5000 guest ms/48581 blocks. Five CPU plus five separate authentic captures match all23 canonical chunks/event chains; all corrected native scopes exit0 without leaks. Prior failed/excluded observers remain literal. Physical/logical FPS, WARP/SM/native guest exit and broader release gates remain open; no unlike-window speedup or deeper gameplay claim.
