# Disciples II: timer starvation fixed, active map measured (2436)

The named `D2-LORD-CONTINUATION-WINDOW-TIMER-STARVED-BY-MILES-SLOT0-2164`
blocker is fixed by `d4ae0e03d`, published through merge
`4057b2a558d5d5af3ebc6e816c3b973833ee9e82`. Ordinary current-module play now
passes Lord selection, reaches Timmoria, moves Huun’reh, and scrolls the map.
This implements Windows 98 USER timer compatibility for the original guest.
There is no guest patch, skipped continuation, forced callback, or clock change.

## Cause and runtime change

The old USER timer scan returned the first due row. The null-HWND Miles timer
in slot 0 (ID4097, period50ms, callback0xc8f4b0) was overdue again whenever the
guest next polled. It indefinitely hid overdue window timers, including the
100ms Lord continuation ID2. The selector now compares unsigned lateness
(elapsed minus period) among due timers owned by the current thread. It selects
the most overdue deadline and retains table order for ties. Selection and
consumption remain under the existing window lock.

Readiness selects without consuming a period or enqueuing a message.
Retrieval/generation advances only the chosen timer through the existing
whole-period coalescing function. MSG construction, thread eligibility, caller
filters, queue generation, registration and cancellation code are unchanged.
There is no new mutable global or snapshot layout.

The production-extracted regression seeds the three actual predecessor timer
rows and advances the host clock by5000ms between64 retrievals. Baseline
returns Miles64times and neither window timer. The fix delivers all three at
least20times for both retrieval and PM_NOREMOVE generation. Repeated readiness
is stable and non-consuming. Assertions also cover other-thread exclusion,
unsigned wrap, equal-deadline order, phase and missed-period coalescing.

## Ordinary guest continuation and movement

A fresh current-module setup reaches Warrior Lord/Average at1021. The ordinary
click at590,570 reaches Please Wait at1111, quest introduction at1411, then the
actual Timmoria map with Day1 modal at1801. Normal prompts finish at2481.
Select leader320,300, plot384,352, and click384,352 again. Movement completes
by2952: Huun’reh changes20/20 to16/20. Right-arrow input shifts the map further.
No deeper achievement is attempted.

A separate restored-Lord trace repeats ordinary acceptance. It records131
Miles/null-HWND WM_TIMER dispatches,130 window-ID1 dispatches, one window-ID2
and one window-ID3 dispatch, with SetTimer → DispatchMessageA → KillTimer for
IDs2 and3. The loading thread receives814 window timer dispatches. See
`lord-timer-dispatch-proof.json` and `lord-trace-stdout.gz` in the run directory.

The new current-module Lord and active-map saves restore normally. The older
2148 snapshot/module identities differ from this build; no remapping is used.
The first transport omitted bundled System.fon and failed before guest boot.
That process closed; a fresh complete run2 performs the legitimate setup.
Two premature PNG file reads also failed before file readiness; later fresh
file-only retrievals succeeded. Neither supplies runtime or timing evidence.

## Active performance

The quiet native window is2953..3553, restored from the released-input map save
after completed movement. Ordinary Right/Down/Left/Up keys are each held for150
batches, with execution acknowledged in5-batch chunks. All six processes execute
the same600-batch window. Five CPU samples exclude full pixel observers; a
sixth, separate observer hashes completed publications.

| Measure | Numerator / denominator | Result |
| --- | --- | --- |
| Presented FPS |331 completed compositor publications /105032.001 guest seconds |0.0031514204894563516 |
| guestFps |247 guest presentation API frame ends /105032.001 guest seconds |0.00235166423231335 |
| Prepared process USER ms/publication |68158.213 USER ms /331 publications |205.91605135951662 |

331 exceeds the100 completed-publication threshold. The observer sees248
distinct full-image hashes; selected start/end PNGs show the adventure map.
The CPU publication sequence is1273→1604. The observer's start PNG adds one
ordinary host publication **before arming**, so its measured sequence is
1274→1605. Every guest boundary probe field matches across all six runs;
this is not a full memory/global equality proof.

The CPU figure is the actual middle of five samples sorted by USER
microseconds, repeat2 (zero-based). The samples in run order are
253.16616918429,240.981332326284,205.91605135951662,197.59170392749243,
and204.8900936555891 USER ms/publication. No speedup claim is made.

CPU is the prepared `process.cpuUsage()` RUSAGE_SELF USER delta for all process
threads. Boot and restore are outside the window. WASM, host JS, compositor,
concurrent compiler tier-up, minimal counting hooks, boundary probes and
acknowledged controls are included. PNG/readback/hash work is separate; its CPU
is unused. The final Up release is queued after its hold without a further guest
batch inside the measured window; each process then closes by ordinary Quit.
Each restored starting state has released input.

Guest time uses the unchanged default service clock:
`(retiredBlocks*1000/5000 + pausedMs) &0x7fffffff`, read at loop boundaries.
It advances105032.001 emulated seconds in this window. These FPS values do not
state host wall-clock or physical monitor rate. Repeated compositor publications
and guest presentation API frame ends are separate counts; neither establishes
logical simulation frames. CPU reciprocal FPS is not used.

## Identity, validation and lifecycle

Measured source is4057b2a55; e045db6f1 at capture time adds Heroes III documentation
only. The final strict publication merged concurrent4d8eac124 into8b348bcaf,
including host/event and D3D9 runtime changes. Those later paths differ from the
measured runtime and are unmeasured; these numbers remain pinned to4057b2a55.
The timer selector and its regression are unchanged by that merge. Canonical module SHA256:
`0e16939c28a2c5e711ce7e17855f714a5f593f5a688ba630793a86236391cad2`.
Maintained snapshot twin SHA256:
`18d6b910e45d18ad6d1a612bfb1d0dccad3bdf1d2d95c7c236a967f5460fa5c3`.
All383 transferred tracked inputs match that Git revision; four unused
untracked transport helpers have no importing references in the pinned active
host/CLI/lib/control source. All542 runtime/support pins pass the final check.

Node24.22.1, V8 13.6.233.17-node.58, Skia canvas3.0.8, AMD EPYC/x86_64/four
logical cores are recorded with executable/module hashes and lscpu evidence.
WARP replay, SpiderMonkey, browser hardware display and release qualification
remain unmeasured caveats. They do not replace the actual native active window.
Normal harness Quit proves process/pipe/custody closure, not guest ExitProcess.

Locked full builds passed before commit, after the measured publication, and
after the final8b348bcaf merge. The advancing-clock starvation regression and
full-module phase check pass again on that merged build. Focused
starvation, full-module WM_TIMER phase, next-timer-due and message-pump tests
passed. Known diagnostic failures are disclosed in `test-summary.json`:
clock-lock11 and a peek-filter fixture missing shared_input_queue_peek were
observed before the fix;19 foreign-thread registration assertions fail in
source-identical registration functions. These failures are not claimed fixed.

Only `bx_b6d9f3rc` was owned by this task, with independent3h TTL expiry
15:28:41.833Z and an earlier160min local watchdog. Native pgid/pdeathsig custody,
emulator lock and disk floor cover the runs. Eight successful guest scopes
closed normally, plus the failed pre-boot scope; four native receipts report
no leaks.145 unique evidence files (28755955bytes), modules and selected saves
were SHA-verified/fsynced before shutdown. Owned runtime/transports were cleaned.
The box archived at12:59:56.119Z; stop `stop_b6acfbe4a964976d` completed normally,
then the watchdog was disarmed. Local free disk remains above13GB.

## Retained entry and reproduction

Entry: `scratch/perf-suite/disciples2_demo/active2436/entry.json`.
Evidence: `scratch/runs/disciples2-timer-starvation-fix-and-active-performance-20261209T2436/`.

`recovery.md`, `ordinary-setup.json`, the exact request/argument logs and
`cohort.cjs` provide numeric reproduction. `verify-and-summarize.cjs` checks
retained hashes, clocks, publication sequences, repeated probes and closures.
Git stores source; the run retains unique module/saves, logs and seven selected
PNGs. Frozen UT060935 input-filter actions, Disciples1380 artifacts/finalization,
shared predecessor media/snapshots and other workers' scopes are untouched.
