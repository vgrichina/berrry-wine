# Heroes III public demo performance, 2026-12-20

This measurement task follows the [original gameplay/audio/Quit repair](heroes3-public-regression-20261220.md). Evidence is in `scratch/runs/P1-heroes3-performance-20261220/`. No optimization or deployment is included.

## Current source identity

The fresh compile reads published Git `515f7b126dfb74ecf555d15f7c463b5d962556fe`, which contains `ec8be151f`, through the maintained `tools/h3-scoped-git-source.cjs`. No source overlay is applied. All 14 foreign P0 WIP files remain excluded. The module is SHA-256 `03de806d6d2bba635143e4743d60dc81d9330968be7d373d261996b55b635f61`, 2,938,135 bytes. An independent facts-enabled compile reproduces the exact bytes; its function indexes identify the browser profile. All 24 original media pins and the maintained scoped-source-reader controls pass. Evidence retains source configs/read journals, the excluded binary diff and recovery instructions, without source-tree or game-media copies.

## Original timing contract

Fresh disassembly of installed `h3demo.exe` (SHA-256 `fd9e66162d6632abdcfa686188bde15a1fd2a0fba8324da92a25be6cbaf754e3`) establishes state-specific timers. This is static original-binary evidence, not a new real-Windows reference run.

| State | Original implementation | Meaning |
|---|---|---|
| Idle adventure map | `0x407aa8`, redraw then deadline update at `0x407b49`, `max(180 ms, lateness)` | Designed idle animation admission about 5.56/s; this is not a 30-fps scene. |
| Hero walking | `0x474805` reads speed-index tables; index 2 has 10 pixels/substep and 50 ms/substep; `0x47484b` starts the deadline before redraw | Up to 20 substeps/s at index 2 if redraw fits. Other speed indexes exist; it is not a universal game cap. |
| Map scrolling | `0x418a99`, 70 ms update | About 14.29 scroll steps/s, not necessarily one present per step. |
| Software cursor | `0x4e38f0`, 33 ms deadline | About 30.30 cursor updates/s; cursor presents are not map-animation frames. |

The walk pixel table is `[2,8,10,16,32]`; delay table is `[100,50,50,50,100]` milliseconds. The setting validation at `0x4e154e` resets an invalid speed index to 2; it does not force every valid setting to 2. The timer thunk `0x4d2280` resolves through IAT `0x5b42c0` to original `WINMM.dll!timeGetTime`. Disassembly, tables and import resolution are retained separately. The historical December 14 cadence numbers are not current measurements.

## Fresh browser cadence and top cost

The fresh isolated Chrome scope uses the ordinary default Worker backend,
100000 blocks/slice, no presentation cap override and `?perf&rpc-census`.
It is headless on the shared Boat host. The performance verifier/count probes
are not enabled. Unprofiled cadence windows precede separate CDP profiles;
no elapsed rate is treated as final CPU or a hardware performance claim.
Runtime speed index is 2. Reviewed original play selects Ingham, moves him
to the chest and takes 1500 gold: 20000→21500.

| Unprofiled scene | Actual presentations / measured interval | Presentations/s | Interpretation |
|---|---|---|---|
| Idle revealed adventure map | 112 / 20.164480 s | 5.55432 | Matches the 180 ms original idle animation timer. |
| Scrolling diagnostic | 531 / 20.177440 s | 26.31652 | Includes map borders and unexplored areas; not a busy-gameplay sample. |
| Alternating edge-scroll diagnostic | 686 / 20.201300 s | 33.95821 | Also reaches borders/unexplored areas; multiple presents are not logical scroll steps or 30-fps release proof. |

Idle canvas uploads also total 112. Its approximately one-second,
nonoverlapping polling bins have a 4.95697 presentations/s p10. This lower
tail includes event quantization and shared-host scheduling; it is not a
logical-frame lower tail. The short chest-approach sample reaches a modal
reward dialog, so its whole-window average is not walking cadence. A
sustained walking or combat/busy-scene denominator is **not established**.
The reviewed scrolling images specifically prevent treating their higher
presentation counts as dense gameplay coverage.

The revealed-map profile covers 15 seconds and retains page and all three
guest-Worker profiles with function indexes from the matching compile.
The main guest Worker is 43.21% idle and 47.03% Wasm by sampled residency;
`$uop_fast` is its largest active self sample, 30.79% of total residency,
followed by `waitForResponse` at 4.74% and interpreter dispatch/return work.
The page is 74.78% idle. The active audio Worker is 89.37% idle, with
`$uop_fast` 2.86% and FPU work below 1% each; the other guest Worker is
99.36% idle. These are profiler residency shares, including waits, not
engine CPU totals or a redraw-only attribution. The main interpreter is the
largest active sampled cost in this normal scene. This does not prove a
busy-scene bottleneck or propose an optimization. Raw profiles and scalar
slice/RPC deltas remain in evidence.

The audio graph advances and is nonzero (peak 0.112518, RMS 0.046168 at the
retained tap). Ordinary System Options → Quit to Desktop → Yes → Space on
the promotional page reaches guest/process exit 0, `stopped=true`, no guest
Worker and released memory. Maintained browser cleanup observes natural
retirement without requesting Stop or forcing retirement. Native supervisor
and launcher exit 0 with no leaks; all 30 tracked PIDs are absent, the server
closes and the profile is deleted. Chrome startup remains 15000 ms and only
`DBUS_SESSION_BUS_ADDRESS` is omitted from its child environment. The optional
missing `build-info.js` response remains recorded separately from guest exit.

## Fixed-work refresh boundary

The historical 7200 entry freshly validates as one measurement, zero
preparations, no missing required Heroes III entry, `targetMet=false`.
Its source, module hashes and historical work denominators remain unchanged.
That is entry availability, not current CPU evidence.

The current attempted route uses the maintained `perf-production-runner.cjs`
DirectDraw original/recorded pipeline, branch clock, 200000-block batches,
one thread slice and 100 guest ms/batch. The requested window is 1498..1618,
with an explicit final CLI Stop at 1640. The first scope fails before the
window because this task's input file ends with a newline and therefore
fails the producer's exact final-Stop check. It closes native exit 1 with
no leaks and all five tracked PIDs absent. This is a preparation error,
not an emulator regression or evidence of observer throughput.

A separate fresh capture corrects that input-file preparation and uses new
outputs. It saves the original start snapshot at batch 1498 (18.2 MB); its
retained renderer image was reviewed and shows Tyris on the original map
beside a treasure chest. No snapshot-restore or replay correctness is
inferred from saving that file. The complete-effects observer records only
batches 1498 and 1499 during the bounded scope, not the requested 120-batch
window. The native scope starts at 15:23:04Z; the worker requests supervisor
termination at 15:27:29Z, then the existing five-second grace ends in SIGKILL
at 15:27:34Z. It closes with no leaks and every tracked PID absent. This is
an incomplete capture, not a successful ordinary guest exit.

The retained observer-cost counters give a concrete capture bottleneck:
`reader/fullHex` reaches 1024 calls and 70.142 elapsed seconds;
`reader/coverageScan` reaches 1024 calls and 9.348 seconds. The nested
`host/get_ticks` observation interval reaches 256 calls and 84.351 seconds;
its corresponding host-body cost is tiny. These are incomplete cumulative,
nested diagnostic elapsed intervals on the shared host: they cannot be
summed or presented as game CPU. They show that full-state observation is
already expensive before completing this window. No observer bypass, source
change or replacement proof scheme was attempted.

There is no current END proof, recorded WARP, restored-state verification,
or replay CPU denominator. Consequently the historical maintained entry
remains unchanged; a **current fixed-work entry and quiet-CPU median are
blocked by incomplete capture**. The browser data establishes normal idle
cadence and its largest sampled active cost, while sustained walking,
dense/busy gameplay cadence and busy-scene cost remain open. No historical
metric fills those gaps. No quiet Boat box was created (box ID, state,
expiry and stop receipt are all null); no incomplete work was queued for a
multi-game CPU batch. There are no emulator/capture-harness code changes.
