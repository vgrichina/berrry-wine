# LF2 v1.9 combat counters and owning-Worker profiles (2026-12-23)

Two fresh stock six-fighter process originals produced three actual
contributing-Worker CPU profiles; the reserved corrected run completed normal
Quit and separate queue finish. The first match produced two profiles. Its complete declared combat windows averaged 30.23/30.24
presentations per second; the predecessor's sustained 27.63 complete-window
symptom did not recur. Brief low bins did recur and were profiled live, with
subsequent recovery retained. The raw marker remains a conditional match-clock
advance, **not qualified simulation steps/s**. Complete physics, busy qualification
and performance entry remain OPEN.

Evidence: `scratch/runs/P1-lf2-combat-slowdown-profile-20261223/`.
[Recovery recipe](../perf/recipes/little_fighter_2/combat-slowdown-profile-20261223/README.md).
Disassembly and read-only input/counter observations serve Windows 98 emulator
compatibility. Original EXE, assets, health, roster and guest memory were not
patched. Rosters were selected by ordinary stock UI/random CPU selection.

## Counter contract progress

The authenticated executable is SHA-256
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
`counter-contract.json` and `callee-complete-112.txt` extend the earlier 70
instructions to the complete direct local `41b910..41ba68` span: 112 instructions,
14 internal branch targets, five call sites to `419940`, `419af0` and `402340`,
and one `ret 4`. It performs 400-slot bookkeeping and active unordered-pair
iteration, with directional predicate/action calls and final `402340`. This is
complete local control flow, not complete transitive physics semantics or a
measured claim that the pair scan is expensive.

Retained predecessor traces contain the complete sequence
`4210a1 -> 4210b6 -> 41b910 -> 41ba5c -> 41ba63 -> 4210c4`: five witnesses
in the overflowing first-match prefix, one in the complete F2 trace, and four
in the complete Summary trace. The ordinary/F2 witnesses subsequently reach
`423987 -> 4239a1 -> 42405b`; Summary returns from the callee without the marker.
The load-2 branch jumps to the same continuation while skipping the callee.
Thus neither callee entry nor parent continuation alone defines a combat step.
The initial `44598c=1` and four literal references do not prove alias freedom
or reachability. Opaque callees, all actor-update paths and dynamic load-2
exclusion remain unresolved. No unchanged observer matrix or loading hunt was
repeated.

ROOT's retained clock conversion establishes
`displayedSeconds=floor((timer+15)/30)` for all 59,940 valid timer values.
The new natural Summary's timer 3254 maps to 01 : 48, matching the screenshot.
It establishes match-clock tick meaning, not universal simulation completion.

## First original: declared windows and profile attribution

`original/window-declaration.json` predates children. Default headful Workers,
512 MiB, slice 100000, presentCap 0, original audio/rendering/clocks and
frameControl 1 were retained. Six stock fighters were John, Deep, Dennis P3,
Henry, Rudolf and Louis. Ordinary movement and Enter attacks produced health
loss, deaths, one Dennis kill, natural Rudolf-winning Summary and Quit.
Deaths and transitions remain in every interval. Image 11 already has Henry
dead; image 12 has only Rudolf and Louis with nonzero health. Neither window
is claimed continuously six alive or a qualified busy workload.

| Declared window | Actual seconds | Raw conditional advances | Raw advances/s | Presentations/s |
|---|---:|---:|---:|---:|
| active-encounter-1 | 42.281 | 1278 | 30.236 | 30.226 |
| active-encounter-2 | 36.540 | 1105 | 30.236 | 30.241 |

`combat-analysis.json` retains all intervals, observation boundaries, audio
(nonzero in 80/84 and 60/73 passive samples), profile overlaps and tails.
Presentation durations use page boundaries; raw rates use asynchronously
sampled owning-getter boundaries. They are not an atomic aggregate cut.
`host.js:_readLogicalFrameCount` sums primary and all guest-thread globals.
Read-only timed `threadManager.readWasmExportAll` plus maintained main-link
samples found only endpoint 1/slot 0 contributing here; page counter stayed 0.
No guest-thread contributor was observed, which is not a universal ownership
claim for LF2.

The helper is published `cf052af94`, authenticated against current source.
Its actual tiny-sibling 1288-sample/706-expected-Worker proof and physical FULL
were reused by source equivalence. Raw descriptors, direct owning-page
attachment and runtime endpoint/slot/shared-memory proofs are retained. The
first page target was `0937F954E1014BB463160B33D7E3AA78`, Worker target
`FA71551225A3CCE1DE2755788B09D22F`, endpoint 1/slot 0. Unrelated targets were
excluded by exact page and runtime binding, not a broad Worker-origin predicate.

| Profile | Wall interval UTC | Samples | Idle share | Largest non-idle self samples |
|---|---|---:|---:|---|
| mandatory active encounter | 20:10:15.946–20:10:45.983 | 25,423 | 60.48% | `dx_blt_range_copy` 2611; `waitForResponse` 2119; `gdi_raster_bitblt_fast32` 2104 |
| observed low encounter | 20:11:18.616–20:11:48.658 | 25,839 | 66.28% | `dx_blt_range_copy` 2488; `gdi_raster_bitblt_fast32` 2079; `waitForResponse` 1028 |

The mandatory profile is entirely in window 1 and includes four trailing
presentation observations below 29/s (minimum 28.501). The second was triggered
live at trailing 28.596/s, after an adjacent raw-marker bin of 24.663/s; its
start follows that bin's end. It overlaps two remaining low trailing-cadence
observations, then recovered active/lower-density combat, including time beyond
window 2. It is not a 30-second sustained-low profile or a cause established
for the predecessor's prolonged slowdown. No quiet-after-death replacement
window was sought. HUD logical configuration was null: the automatic trigger
used presentation cadence; raw counts came from separate owning observations.

Actual Wasm function indices 7026/16554 were mapped using canonical module
`2d63a97a...`, matching compiler facts and pinned runtime source, never the dirty
physical build. Source matching uses authenticated page compilation and the
published Worker module-transfer path, not an independent inspector bytecode
dump. Graphics-copy functions lead observed active self samples; static guest
pair scanning is not a measured top cost. `waitForResponse` includes actual
host RPC below DirectDraw/GDI stacks and is not automatically observer overhead.
Per-target sampled stacks and time deltas are not CPU consumption or fixed-work
performance. Page/render work is unprofiled; shared-host scheduling, CDP and
observer overhead remain unknown. Large idle shares do not prove spare CPU.

## Authored queue defect and corrected-run coverage

The first guest exited normally with code 0 after getters stopped, full memory
and Worker/link retirement, no forced retirement and no pin. I then incorrectly
sent controller `{action:"quit"}` before client `finish`. The controller closed
0 with both EOFs, but the driver correctly rejected premature EOF. First queue
completion is **UNKNOWN**, native/outer exit 1. Its closed endpoints were never
reused. Physical closure passed for 58 PIDs/four groups/four free leases and
owned TMP removal; all unique evidence is retained.

Published fix `f55846636` makes `createQueueClient.send({action:"quit"})` reject
locally with `CONTROL_QUIT_REQUIRES_FINISH`, consuming no ID/request and leaving
the client usable. The new interactive caller journals that local refusal
separately, without a fabricated driver ACK. The focused real maintained-queue
test covers archive off/on, subsequent ping, finish with no success ACK, exactly
one driver Quit, actual report/join, BOTH EOF, whole gzip and fsync. The new
`test-*.js` is discovered in the unit tier. Exact normal physical locked FULL
with NODE_OPTIONS unset passed; foreign WIP remains excluded from gameplay.
The initially authorized reserve supplies one fresh original after publication;
its final outcome is recorded below. No third original is authorized.

## Reserved original: live low bins and successful finish

The fresh process used `f55846636`, actual TTY 57324, and the same authenticated
stock module/media/default configuration. The interactive client actually
rejected one mistaken Quit locally, recorded it in `local-refusals.jsonl`, then
continued through the ordinary route. The 81 completed queue exchanges contain
no manual Quit; the separate finish request has no ACK. Actual joined queue
report proves one normal driver Quit and success. This is same-author affected
original coverage of the published defect, not an unchanged retry.

Six ordinary stock selections were Louis, Henry, Dennis P3, Freeze, Rudolf and
Deep. The first declared window lasted **43.749 s**, with 1307 conditional
advances and 1307 presentations: 29.871 raw advances/s and 29.875 presentations/s.
All 87 passive state observations were ordinary combat (screen/loading/age/
pause/singleStep all zero, frameControl 1). Audio advanced 68.232 to 111.990 s,
nonzero in 81/87 observations. Deaths remained: Freeze and Rudolf already have
empty health bars at the first window's end. Ordinary Enter attacks and movement
had visible combat consequences.

A genuine contributing endpoint 1/slot 0 profile ran **20:25:18.302–20:25:48.384
UTC**, wholly inside that first window: **23,093 samples**, approximately
30.053 s of profile time and 30.082 s between host start/stop receipts. Owning
page `69C06EDDA0514B4A2DBAFB9722E7E2BC` and exact Worker target
`B6BDF2C389CC659979C3182288C5033F` were source/runtime authenticated separately
from original 1. Main-only positive per-instance deltas again identified it;
no guest-thread contributor was observed. About 13.67 s of the complete first
window falls outside this profile; page/unrelated targets remain unprofiled.

This mandatory profile was already running during **14 observed trailing
presentation samples below 29/s**, including separate consecutive-observation episodes
20:25:32.800–20:25:34.805 and 20:25:35.715–20:25:37.224, with an
intervening recovery sample and a minimum **25.618/s**. Recovery and all samples
remain. Thus this is an actual profile during the observed cadence symptom,
not a quiet/recovered replacement or a full-window 27.63 reproduction. It does
not isolate the low seconds from the other profiled seconds or establish the
cause of those lows. Idle was 46.15% of samples. Largest non-idle self costs
were `dx_blt_range_copy` 3210 (25.81% of non-idle), `waitForResponse` 2796
(22.48%), `gdi_raster_bitblt_fast32` 2591 (20.84%), then `uop_fast` 728 (5.85%).
The raw profile, per-bin observations, time deltas and RPC ancestry are retained.
Shared host/instrumentation effects remain confounders; no final CPU performance
or A/B result is claimed.

**Window 2 is not a continuous-combat acceptance window.** The first round
ended between declared windows (age first nonzero 20:26:22.787); at window 2's
start age was already 72. Its queued ordinary Enter attacks crossed Summary
and selection and started another match. All 36.703 s remain, including 37
transition and 36 ordinary-combat passive observations, timer reset 2155 to 0,
and the complete input journal. Its mixed-context raw 15.563 advances/s is
not evidence of combat slowdown. No replacement qualification window was
created, and this natural UI restart was not an additional process original.
The first window independently meets the continuous >=25 s requirement.

The second natural Summary names Deep the winner, five dead, time 01 : 13.
Timer 2182 converts to 73 displayed seconds; the cumulative raw marker is not
reset with the new round's clock. Image 13 is an earlier end-of-round tail;
image 16 is the actual Summary. Enter then returned to selection. Getters
were stopped/drained before Escape. Code 0, released memory, runtime/main-link
retirement, absent endpoints, no pin/forced retirement and released physical
keys were proved **before** sending client `{finish:true}` directly. One pending
post-retirement key-up is reported honestly. Native, outer, client, Chrome,
controller and actual TTY joins passed; both controller pipes whole-decode,
EOF/gzip finish/fsync and Chrome both EOF passed. All 75 recorded PIDs and four
groups were absent, four leases free, owned TMP paths/handles removed by normal
cleanup. No closed endpoint was contacted again.

## Validation and remaining limits

Both originals authenticated 402 served responses/11 bundles, 81 exact completed
request/response exchanges, actual canonical compilation, compiler inputs,
complete media identities and unchanged 16 held-file binary diff. Run-local
CommonJS syntax/freeze checks passed before each launch. Nine equivalent
observer/source controls and the owning-profiler controls were reused; neither
an unchanged observer matrix nor a CDP fixture matrix was rebuilt.

First-run minimum actual disk was 6,019,190,784 B and available RAM
3,155,689,472 B across local/independent guards. Reserved-run minima were
6,218,887,168 B and 3,338,715,136 B. Both retained the exact live 6 GB/2.5 GB
floors and separate actual output/RSS caps. No resource guard fired, no manual
disk recovery, no resource-stop retry and no third original occurred. Existing
ROOT guardian 766284 was left untouched. No box was created: box ID/state/
expiry/stop receipt are all null.

Initial offline analysis failures (wrong system Node before authentication,
callee parser whitespace, CommonJS `module` name collision, and closure-check
missing `.json` suffix) are retained and corrected without runtime retries.
The first premature queue closure remains UNKNOWN despite the successful fix
and reserved scope. The defensible quantity is **conditional match-clock
advances in observed ordinary combat**, with asynchronous per-instance identity
and separately witnessed local call completion. Complete simulation-step,
load-2 exclusion, continuous-six-alive busy and perf-entry gates remain OPEN.
Graphics copying is the largest observed active sampled cost, not a proved
cause or a demonstrated optimization opportunity. No emulator/game-state fix
was made on the strength of these profiles.

`profile-portions.json` separates complete adjacent passive bins inside, outside
and crossing profile boundaries. In reserved window 1, the 59 wholly profiled
bins cover 29.529 page-seconds at 29.700 presentations/s; 26 wholly unprofiled
bins cover 13.012 page-seconds at 30.279/s, with two boundary bins separate.
These bins exclude command endpoints and use asynchronous observations. Their
difference does not measure profiler overhead: gameplay density and shared-host
scheduling are uncontrolled, and no identical-work instrumentation A/B occurred.
