# Diablo Shareware performance, 2026-12-20

Evidence: `scratch/runs/P1-diablo-performance-fresh-20261220/`. This is
Windows 98 emulator compatibility/performance work; guest input and executable
inspection concern the emulated game only. No optimization or guest patch.
The resource-canceled `P1-diablo-shareware-performance-20261220` scope remains
closed and supplies no accepted measurement or endpoint for this task.

## Native simulation target and denominator

The original public `diablo_s.exe` implements a **50 ms / 20 Hz simulation
target**. This is derived from its executable, not from the prerelease,
rendering frequency, or a Wine reference run. `0x442aaf` advances the deadline
at `0x48f7e0` by `0x32`; the network-turn path also advances it by `0x32`
at `0x442b5d`. `0x442e24` compares time against that deadline. The caller at
`0x40ff37` bounds catch-up work and tests the gate after an update.

The existing logical-frame marker at **0x41002a** counts the common
continuation after town/dungeon simulation, before the final update calls.
The town branch reaches it through `0x4439a6`, `0x41b590`, `0x43db65`;
the dungeon branch joins the same continuation. It counts reached simulation
continuations, not an x86 instruction, requested budget, page rAF, or arbitrary present count.
No `--count` / `?perf-verify` tier-disabling observer is armed for cadence.
`presentCap` remains zero: the host adds no 20 Hz pacing policy.

## First fresh diagnostic

Published source `59cbbde2378942e7bde6288e537f5f21489c63e5`, module
`5c0e5f7ab8fe70ac3b38d7701bb02e986394c9ad0f44221c316f8b02711adacf`,
all 163 compiler inputs checked. The existing Git source reader excludes
foreign WIP. Chrome runs headful on this box's X11 display, normal Worker
backend, Auto slice, original app defaults and browser audio. Only the Chrome
child's `DBUS_SESSION_BUS_ADDRESS` is omitted; startup stays 15,000 ms.

| Scene | Update continuations | Observed seconds | Updates/s | Presentations |
|---|---:|---:|---:|---:|
| Stationary Tristram | 391 | 19.547110 | 20.002957 | 390 |
| Repeated Tristram walking | 403 | 20.136385 | 20.013523 | 403 |

Intervals use the first and last of 20 actual readings, excluding the initial
sampling wait. Moving sample ground clicks alternate (450,230)/(260,240)
every three seconds; reviewed images show warrior/camera displacement toward
the river. One-second moving bins have p10 19.473 and minimum 19.085 updates/s;
polling boundaries and short bins explain values around 20. These are shared
host diagnostics, not quiet CPU medians or physical display FPS. Walking is
the busier measured town scene; it is **not combat or busy-dungeon proof**.

Main guest slice time is 16.673/19.547 s stationary and 17.618/20.136 s moving
(85.3%/87.5%). Moving synchronous RPC wait is 0.287 s and page-to-next-slice
gap 1.704 s. In the moving main guest profile, leading self samples are
`$uop_fast` 13.20%, `$clock_spin_step` 7.42%, `$win32_dispatch_inner` 4.93%,
`$run` 4.19%, `$branch_end_at` 3.70%, and `$handle_PeekMessageA_fetch` 3.15%.
Thus guest execution, including polling/pacing, dominates this capped scene;
the samples do not isolate one expensive game drawing function. Page idle is
75.76%; `putImageData` is 1.47% of page profile residence. Other guest Workers
are mostly idle or waiting (`waitStepEpoch` is waiting, not useful CPU work).
Percentages describe separate sampling profiles, not process CPU accounting.

AudioContext advances; the actual master analyser reports peak 0.096527,
RMS 0.047423 over 256 samples. In-game Quit Diablo produces ExitProcess(0),
then no running app/Worker/window. Native receipt is exit 0/no leaks; Chrome
profile is removed. Optional `build-info.js` is absent from Git and its HTTP
500 remains recorded. No speaker-quality claim.

## Fixed work and release boundary

The separate `diablo_demo` August prerelease recipe must remain distinct.
Shareware uses the maintained `tools/snapshot-corpus.js` `diablo` route and
the existing production capture/DirectDraw observer. Its planned window is
2900..3100 at 50 guest ms/batch, with ordinary ground input at 2950 and a
scheduled CLI stop after the window. A capture plan alone is not a measurement,
verified replay, quiet-box receipt, or CPU median.

No final CPU median, busy combat result, or public deployment is established
by the first diagnostic. The newer-main retest and capture disposition follow.

### Fixed-work capture closed incomplete

The original capture on source `59cbbde23` reached batch 2900 and saved a 10,761,652-byte
start snapshot. A file-only read through the production WASNAP reader and its
GDI 640×480 indexed surface/palette reconstructs genuine Tristram (warrior,
cottage, river, HUD), personally reviewed as `capture-start.png`. Repeated
name-entry title logs did not establish a route failure. No guest execution
or Wine reference was needed to inspect this state.

The full 512 observer could not complete its original window in this task.
At more than 700 wall seconds it remained within batch 2900; its cost log
attributes 110.141 s to 2048 `fullHex` reads and 59.645 s to 128 `cs_released`
host observations. These nested costs are diagnostic and must not be added
or treated as uninstrumented game CPU. The CLI wall limit is checked between
batches, so it did not interrupt this in-batch observer work.

At 15:07:51 the worker explicitly terminated the pinned native supervisor;
after its five-second grace the child needed SIGKILL. Receipt ends 15:07:56,
no leaks, minimum 12,690,280,448 free disk bytes. This is a failed/incomplete
capture, not normal guest exit or a completed measurement. There is no end
snapshot, independent recording, WARP replay, matching observation, quiet-box
receipt, or CPU median. No old endpoint is resumed.

The maintained `docs/perf/recipes/diablo_shareware/recipe.json` is explicitly
`game-preparation`; suite validation reports 0 measurements, 1 preparation,
`missingApps:["diablo_shareware"]`, target false. The historical
`diablo_demo` entry remains separate. No benchmark box was created:
box ID/state/expiry/stop receipt are all null. The exact remaining release
gap is busy dungeon/combat cadence and an affordable, completed fixed-work
original/record/replay batch followed by quiet-engine CPU medians.

## Newer published runtime: completed update returns

Source `515f7b126dfb74ecf555d15f7c463b5d962556fe` includes the published
`uc_rd8` correctness guard. Exact module
`03de806d6d2bba635143e4743d60dc81d9330968be7d373d261996b55b635f61`
is 2,938,135 bytes; all 163 compiler inputs match published Git, with no foreign
WIP. Subsequent `9e9ea43b0` changes documentation only. This fresh browser uses
the same defaults, environment correction and 15,000 ms startup bound.

The observer moves to **0x40ff5f**, the continuation after the update call
returns. During active Tristram play, 20 bracketed readings over 4.177 s
show 84 returns and 4,200 ms deadline advance. Every reading permits the
same exact offset 64,733 between deadline and 50×counter. This independently
correlates the count with the game's tick schedule; paused/menu early returns
are excluded by scene selection. No performance verifier is enabled.

| Scene | Completed update returns | Seconds | Updates/s | Presentations |
|---|---:|---:|---:|---:|
| Stationary Tristram, unprofiled | 389 | 19.450295 | 19.999697 | 389 |
| Walking Tristram, unprofiled | 402 | 20.110810 | 19.989250 | 402 |
| Walking Tristram, separately profiled | 402 | 20.106115 | 19.993917 | 402 |

The unprofiled moving deadline advance is 20,150 ms; reading order and an
in-flight update allow a 50 ms boundary discrepancy. Moving one-second bins
have p10 19.631 and minimum 19.525 returns/s. Guest slice residence is 16.867 s
stationary and 18.032 s walking (86.7%/89.7% of the respective intervals),
with 0.307 s moving RPC wait and 1.529 s slice gap. These remain diagnostics
on the shared host, not quiet CPU medians.

The separate current moving profile gives main guest self shares:
`$uop_fast` 13.09%, `$clock_spin_step` 6.88%,
`$win32_dispatch_inner` 4.59%, `$run` 4.28%,
`$branch_end_at` 4.03%, `$th_uop_enter` 3.58%,
`$handle_PeekMessageA_fetch` 3.16%. Page idle is 77.72%,
`putImageData` 1.43%; other guest Workers are waiting/idle. All 18,683
function index/name pairs match the exact current compiler facts, checked
against the current `03de806d` module; no shared-build symbol map is assumed.
The top cost is guest execution including polling/pacing, with no optimization
implemented or one game-rendering function isolated.

Ordinary extended town walking did not reach a dungeon or combat; no busy-combat
acceptance is inferred. Current audio analyser peak 0.287292 / RMS 0.135679 is
nonzero and its clock advances. Reviewed Escape → Quit Diablo produces actual
ExitProcess(0) and Ready/no app Worker/windows. Browser native receipt ends
15:14:41 exit 0 / signal null/no leaks; all tracked PIDs are absent and its Chrome
profile is deleted. All 118 served source/module hashes match the pinned Git
and exact module. The absent optional build-info HTTP 500 and late sliceDone
diagnostics remain recorded. Both browser scopes use all three emulator locks;
none of their rates are final quiet-box CPU medians.

Validation: existing scoped-source reader test passes; logical-frame observer
test passes 50/50. Recipe preparation validation is honest about missing measured
Shareware work. Documentation/recipe-only change; no production harness edit,
optimization, guest patch or deployment.
