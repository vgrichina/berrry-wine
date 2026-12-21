# Public Elasto Mania Shareware performance, 2026-12-20

Original Shareware 1.11a (`elasto_mania_sw`) measured 53.87 canonical guest
presentations/s accelerating left and 59.74 / 58.52 presentations/s riding
right over Warm Up's hills. The latter two windows show approximately
real-time in-game timer progress. These are short, reviewed headful browser
observations on the shared ops host, not fixed-work CPU or hardware release
measurements. Registered 1.0 `elasto_mania` is a different fixture.
Evidence is retained in
`scratch/runs/P1-elasto-shareware-performance-20261220/`. No optimization,
guest edit, teleport, deployment or benchmark box is part of this task.
Ordinary riding input and read-only observation exercise the emulated
Windows 98 guest API; they do not capture real user input.

## Source, media and presentation policy

The fresh source view is published
`00c68d91b95675ae6cf116b63f6a43c3a10edf22`, through the existing Git source
reader, excluding foreign working-tree proposals. All 163 WAT inputs match
the retained compiled module, SHA-256
`03de806d6d2bba635143e4743d60dc81d9330968be7d373d261996b55b635f61`.
The twelve restored original payload files match their pinned hashes;
`Elma.exe` is `6781a4e1af27760086ae3e5b1e8e689824694483c715b51b3e5335c905d44737`.
No refetch or original-media write was needed.

Both app registrations set the **emulator** `presentCap: 60`. The original
renderer is uncapped and its physics is time based. Sixty is not a native
game cap. The configured pacing policy does not certify physical display FPS
or a strict upper bound on this collector's events.

The browser collector chains the existing `onGuestFrame` callback and retains
raw timestamps and event fields. Count only `directdraw` notifications with
a numeric surface `slot`: `lib/host-imports.js` emits those from
`dx_trace(kind=5)`, the canonical CPU `dx_present` boundary. The additional
`host.js` wrapper notifications for kinds 5 and 6 have no slot and must not
be added to that count. These are guest presentation events, not compositor
refreshes, unique image hashes or physical displayed FPS.

## Actual riding and timer progress

Chrome 151.0.7922.108 ran headful on X11 `:0`, Linux x86-64 AMD EPYC,
four logical CPUs, normal guest Worker backend, 512 MiB, Auto slice,
original 640×480 game surface. Browser viewport was 1280×900; the complete
game surface occupied 901×676 within the debug page. The HUD overlay alone
was hidden with CSS so it did not cover the game timer; instrumentation
remained enabled. No clock, guest budget, physics or guest memory was changed.
Chrome retained its 15000-ms startup bound; its child environment omitted
only `DBUS_SESSION_BUS_ADDRESS`. One-minute load averages at these samples
were 3.12, 3.99 and 3.93. All three emulator locks covered the complete scope;
its native deadline began after acquiring them.

Fresh title → name `box` → Play → Warm Up used ordinary browser keyboard
events. Up throttled, Space changed direction, and brief Left/Right holds
rotated the rider. Held Enter on the actual Play again menu restarted the
level. Enter sent during riding in action 08 did not restart; Right sent on
the failure menu in action 12 is not riding-control evidence. Action 13's
Right hold occurred on the live track. No guest edit or teleport was used.

| Accepted unprofiled window | Canonical presents / wall seconds | Events/s | p50 / p95 interval, ms | Visible timer, seconds | Screenshot wall bracket, seconds |
| --- | --- | --- | --- | --- | --- |
| 04: throttle left, scroll and tumble near start flag | 216 / 4.009910 | 53.86655 | 16.72 / 21.02 | 11.11 → 14.88 (+3.77) | 4.024–4.212 |
| 07: throttle right across hills, ending airborne | 240 / 4.017220 | 59.74281 | 16.89 / 22.49 | 19.35 → 23.51 (+4.16) | 4.033–4.307 |
| 14: restarted rightward riding after brief Right rotation, ending airborne | 235 / 4.016045 | 58.51528 | 17.35 / 25.27 | 2.04 → 6.14 (+4.10) | 4.022–4.271 |

The timer/wall midpoint ratios are approximately 0.915, 0.998 and 0.989.
Using the screenshot-call bounds gives ranges 0.895–0.937, 0.966–1.031 and
0.960–1.019; centisecond rounding and the age of the displayed frame add
uncertainty. Thus the first short window lags wall time, while the two busier
rightward windows are consistent with real-time timer progress. This is
direct visual timer evidence, not timer progress inferred from batches or
host presentation counts. Both endpoints of each accepted window show
actual riding; title, menus, failure and registration are excluded.

Raw timestamps, full named start/end screenshots, screenshot-call clocks and
manual scene/timer reviews are in `browser/sample-*.json`, `analysis.json`
and `scene-review.json`. Every accepted window has exactly twice as many
slotless wrapper notifications as canonical slot-3 events; adding them would
triple the reported rate. The screenshots also show rider pose, camera and
minimap changes. They do not prove every event changed the entire picture.

## Sampled cost

Separate profile 11 stays in gameplay: timer 1.78 → 4.84 seconds, with a
3.013–3.239-second screenshot-call bracket. The 3.008-second event window
reports 255 canonical events (84.78/s), despite the configured 60 policy.
Keep this instrumented observation separate from the unprofiled cadence;
it is not evidence for a native 60 cap or physical display FPS. The exact
relationship between pacing and this profiled event rate remains unresolved.

The matching compiler function table is pinned to the exact module bytes.
The guest Worker profile spans 3.268 seconds and is 64.36% idle. Its largest
named non-idle entries are `$uop_fast` 6.06%, `waitForResponse` 3.76%,
`$th_alu_r16_m16_ro` 1.90%, `$th_load8_ro` 1.89%, `$th_load32_rop` 1.56%
and `$branch_end_at` 1.35%. The page profile spans 3.299 seconds: 63.94% idle,
13.28% unattributed `(program)`, then `putImageData` 3.87%, `rgbaRect` 2.53%
and `_presentDxSurfaceToMainWindow` 1.95%. Interpreter dispatch/memory work
and page image conversion/copy are the named costs; this sample does not
establish CPU saturation or justify an optimization.

These are sampling residency percentages, including idle, waits and capture
overhead. In the event window the Worker counters advance 1070 ms guest,
1220 ms round trip, 1782 ms page gap and 115 ms RPC wait. These overlapping
elapsed counters and `Atomics.wait` residency are not process CPU time.
Profile 09 crosses from riding into “You Failed to Finish”; its entire
cadence and cost profile are excluded. This normal rider death did not end
the healthy emulator process; the next ordinary Play again starts profile 11.

## Audio and normal Quit

After the final riding window the AudioContext is running; 256 analyser
samples have peak 0.02109 and RMS 0.00870. This proves generated nonzero audio,
not physical speaker quality or synchronization.

Ordinary Escape/menu Quit/Yes reaches the original shareware registration
page. After waiting 12 seconds there, Escape then Enter produces guest exit
0, `running:false`, `stopped:true`, no guest Worker, no visible windows and
`memory:null`. No forced stop substitutes for Quit. Native supervision exits
0 with no signal or leaked processes; all 25 tracked PIDs are absent, the
private Chrome profile is deleted and the server is closed. The detached
launcher is absent; its own exit status was not recorded. All three lock
holders have ended, preserving the queued Caesar/Heroes work.

The minimum sampled free disk was 12,419,440,640 bytes. The optional
`build-info.js` is absent from the pinned Git source and returns 500, as in
the earlier functional report; gameplay and ordinary Quit still complete.

## Public performance-route availability

The published recipe inventory contains **zero** `elasto_mania_sw` entries.
There is no `scratch/perf-suite/elasto_mania_sw/` and no Elasto entry in
`tools/perf-release-workloads.json` at the tested commit. The maintained
ordinary Shareware boot/name/Warm Up/riding route is available in
[the game notes](elasto-mania.md) and
[the public regression report](elasto-public-regression-20261220.md).
That functional route has not become an accepted fixed-work measurement.

The other retained entries cannot fill this gap:

| Fixture | Retained entry | Meaning |
| --- | --- | --- |
| Registered 1.0 `elasto_mania` | `branch-clock-6288` | Historical measurement recipe, different executable/state; no current public Shareware CPU evidence. |
| Registered 1.0 `elasto_mania` | `current-ftol-6384` | Preparation only; corrected gameplay snapshot, incomplete heavy WARP. |
| `elasto_mania_2_sw` | `riding-6572` | A different game. |

`tools/perf-elasto-active-suite.cjs` is an existing registered-fixture adapter,
not proof that Shareware has a route. Its extended full-memory transport
deadline is not used to repeat the known full-512-MiB observer failure here.

## Requirements still open

An accepted public Shareware gameplay snapshot/restore, complete original and
recorded fixed-work window, exact endpoint/output verification, replay and
suite measurement remain required. Quiet CPU measurements need a completed
multi-game fixed-work batch before any benchmark box is created. Shared-host
wall time, headless throughput and menu FPS cannot supply those CPU results.
Consistent busy-scene performance on supported hardware and the public
Shareware perf-suite entry remain release requirements. The existing
functional CLI/browser/audio/ordinary-Quit evidence is separately documented;
registration-page time is excluded from gameplay measurements.
