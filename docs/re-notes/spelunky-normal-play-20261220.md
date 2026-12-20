# Spelunky normal-play cadence, 2026-12-20

The target is **30 completed game steps per wall second**. Presents, browser
refreshes and interpreter blocks are different counters. These measurements
are diagnostics on the shared Boat ops box without a hardware GPU; they do
not establish hardware-browser full speed or quiet-machine CPU medians.

Evidence: completed Classic scope in
`scratch/runs/P1-spelunky-normal-play-20261220/spelunky_classic/`; fresh HD
scope and this review in `scratch/runs/P1-spelunky-measure-fresh-20261220/`.
Classic was reviewed without another run. The earlier HD scope was canceled
for the fleet RAM cap and remains closed; none of its endpoints was reused.
The closed CPU7992 CopyRecord/DFOLD attempt was not reopened.

## Source and settings

Both game scopes use published main `a7ea9aaeb640ab8669ca2402eb35ebd4766aa587`
and module SHA-256
`5c0e5f7ab8fe70ac3b38d7701bb02e986394c9ad0f44221c316f8b02711adacf`.
The existing Git source reader serves published runtime/compiler inputs;
the 14 frozen P0 worktree proposals are excluded. The fresh scope reuses
the previously compiled module because its published source commit is
identical. Source manifests, consumed-file hashes, relevant worktree binary
diffs, original command logs and module recovery provenance are retained.

Environment: AMD EPYC, four virtual CPUs, Linux x86-64, headful Chrome
151.0.7922.108 (V8; separate embedded-engine version not captured), 1280×900 browser
viewport, normal Threads/guest Workers, Auto slice selection, default clocks,
normal audio enabled, D3D9 software fallback with one tiled raster helper.
The Classic runner is Game Maker 8 (Delphi); HD is GameMaker:Studio 1.4
(C++/SSE2). They require separate step denominators. Browser startup keeps
the 15-second timeout and omits only `DBUS_SESSION_BUS_ADDRESS` from its
child environment. No graphics, clock, game-speed or interpreter optimization
setting was changed. The HD observation also enables the existing RPC census.

## Classic: completed normal tutorial play

The maintained marker `0x53ea3a` counts the runner's completed step, after
its step/draw call; it does not count interpreter dispatch. Its existing
runtime validation is described in [the game notes](spelunky-classic.md).
Classic normally submits two presents per completed step. This relation
is specific to Classic and is not assumed for HD.

The unprofiled gameplay sample, `14-gameplay-cadence-sample.json`, held
Left/Right, Z (jump) and X (whip) in the tutorial cave. The exact logical
counter window is page `performance.now()` 227530.70999979973 to
252115.67999982834 ms, count 1617 to 1751: **134 steps / 24.58497000003 s =
5.45048458468 steps/s**, 18.17% of the 30-step target. Approximately
one-second bins have p10 3.7763 and median 5.5989 steps/s (21 bins). These
are descriptive cadence bins, not repeated CPU measurements.

The surrounding state window is slightly different: 228064.0349998474 to
252150.70999979973 ms. In that window the render Worker accumulated
21.211 s drain, 9.347 s draw and 1.575 s present; the main guest accumulated
12.483 s graphics-drain wait and 1.214 s synchronous RPC wait. Main
`guestMs` is elapsed slice residency, including waits, **not CPU time**.
The render counter advanced 264 presents; it is not synchronized to the
134-step window. AudioContext was running and advanced from 165.8369 to
189.9276 s; this proves an advancing audio path, not physical speaker quality.
The machine's load average was 11.84–12.06 on four virtual CPUs.

A separate profiled normal-play window retained all six thread profiles.
It counted 76 steps / 20.27495 s = 3.74847 steps/s; profiling overhead and
machine contention make that unsuitable as the primary cadence result.
The main guest profile attributes 47.66% to `waitDrained`, 6.71% to
`waitForResponse`, 14.55% to idle, and 29.55% to Wasm (9.87% to `uop_fast`).
The render Worker attributes 22.15% to `d3d9_stretch_pixels`, 5.38% to
`d3d_software_output`, 5.29% to shader-IR `read`, and 7.03% to tile `flush`;
52.00% is Wasm overall. The tile helper's large JavaScript `run` bucket
contains its `Atomics.wait` loop and must not be called busy CPU. A timer
guest Worker is 99.99% idle. The other active guest Worker includes 13.38%
`waitStepEpoch`, 17.92% Wasm and 63.07% idle.

The strongest supported diagnosis is **software rendering/copies and the
guest waiting for that render drain**. It does not isolate a hardware
presentation-transport defect: drain contains drawing, copies and waits.
Profile residency in waits is not CPU consumption, and these elapsed
counters overlap across threads. They must not be summed. The completed
scope ended with host Stop, supervisor exit 0 and no leaked descendants;
normal in-game Quit was not measured.

## HD denominator and fresh normal play

The original EXE is SHA-256
`7b96f134a88702bb876518190ec7fa512076ac0443043381bcc1ec3677f3752e`;
`data.win` is
`00dc8b67a6654500bdd963706aa3c7181452588a28f5da62207ee9bd349f8773`.
All 83 manifest/media inputs are hashed in the fresh run's `media.json`.

Static runner inspection, solely for emulator performance measurement, finds
`0x4cf3f0` dispatching event type 3 with subtypes 1, 0 and 2 (Begin Step,
Step and End Step). Calls to those phases occur before
`0x4d4127 inc [0xa561e4]`. The marker therefore counts a completed simulation
step, rather than a draw call or one object's event. A room-load path resets
the runner counter, so validation and measurement avoid room transitions.
The prior task's `hd-step-dispatch.txt`, `hd-simulation-events.txt` and
`hd-simulation-functions.txt` retain the disassembly.

Fresh runtime validation brackets each asynchronous existing logical-marker
read with reads of the runner's own shared-memory counter. A single offset
must fit every bracket. Before normal play, 20 readings spanning 86 steps
give exactly `runnerCounter - markerCount = 499`. After the cadence and
profile windows, another 20 readings spanning 68 steps give the same offset.
Both proofs pass. The marker is the existing lightweight logical-frame
counter, without the slower `--count`/verifier instrumentation. The room's
own speed, read from its current runtime object, is 30 before and after the
sample; present cap is 0 and slice selection is Auto at 100,000 blocks.

The fresh route skips the introduction with Enter, presses Enter to descend,
walks left to START, and presses Up into level 1-1. Screenshots show the
entrance, movement, a later airborne jump and the whip. HUD remains at
4 hearts, 4 bombs, 4 ropes and $0. During the unprofiled 24-second sample,
four alternating Left/Right holds overlap Z jumps, followed by X whips.

`08-normal-cadence-sample.json` gives the exact logical counter window:
131703.1549999714 to 156177.8450000286 ms, count 1634 to 1949:
**315 steps / 24.47469000006 s = 12.87043880839 steps/s**, 42.90% of the
30-step target. Approximate one-second bins have p10 11.0940, median
12.7728 and minimum 9.0102 steps/s (23 bins). This demonstrates slow motion
on this software-rendered shared box; it does not measure a hardware-GPU
browser ceiling. Load average rose from 6.12 to 7.43 on four virtual CPUs.

The separately polled state window is 132078.30500006676 to
156569.5299999714 ms. Its runner counter advances 2138→2453 (315 steps),
and the render Worker advances 315 presents. This sample observes roughly
one present per HD step; no Classic 2:1 relation was used to derive steps.
The asynchronous state and HUD readings have different boundaries, so this
is not an assertion that all HD scenes have a fixed 1:1 relation.

In that state window, main guest elapsed slice residency is 20.616 s,
graphics-drain wait 0.247 s, synchronous RPC wait 0.574 s, page round-trip
excess 2.444 s, and inter-slice gap 1.422 s. The leading RPC waits are
`wall_clock` (315 calls, 383 ms), `get_screen_size` (346, 130 ms), and
`check_input` (52, 27 ms). Render drain is 20.175 s, including 1.182 s
reported draw and 8.646 s present; these are overlapping elapsed counters,
not additive CPU accounting.

The separate profiled normal-play window counts 224 completed steps /
20.332295 s = 11.01696 steps/s. All six profiles (page plus five Workers)
are retained. Main guest samples are 79.46% Wasm, with `uop_fast` 40.85%,
`uop_run` 3.56%, `th_uop_enter` 3.42%, and idle 15.56%. The render Worker
is 67.43% Wasm: software shader VM 14.50%, software step 12.24%, output
10.14%, and write-quad 8.07%. The raster helper is 65.66% Wasm in similar
software shader/raster functions; its 34.22% `run` bucket includes its
`Atomics.wait` loop. Page samples are 59.59% idle and 6.63% `postMessage`.

Runtime thread records identify T1 at runner entry `0x6a87b0`, the audio
mixer, and T2 at an emulator timer thunk. The mixer Worker is 55.58%
`waitStepEpoch`, 31.07% idle and only 6.92% Wasm; the timer Worker is
54.93% idle, 44.88% `waitStepEpoch`, and 0.04% Wasm. AudioContext advances
125.5733→150.0693 s during the cadence sample. A live detail read identifies
an active looping AudioWorklet ring at 48 kHz, stereo, 16-bit. Audio is
enabled and progressing; physical output quality is unmeasured.

HD's supported diagnosis is **substantial main guest interpreter work plus
software shader/raster work**, with comparatively small graphics/RPC waits.
Audio is not the largest sampled guest cost in this scene. The evidence
does not identify a sole hardware bottleneck or a justified optimization.

The scope ran 14:38:48–14:43:16 UTC under all three emulator locks in order
1/2/3. Admission had 5.170 GB available RAM; monitored disk stayed above
12.794 GB. Host Stop released guest memory and instance; native target and
launcher both exited 0, supervisor reports no leaks, all 33 tracked PIDs are
absent, and the owned Chrome profile is deleted. All three locks were released.
The outer exec tool separately returned 143; no outer EOF claim is made.
This was host Stop, not an in-game Quit test. The optional `build-info.js`
request returned 500 because it is absent from Git; it did not stop gameplay.
An initial offline denominator checker accidentally selected a checkpoint
object along with its reading array; the corrected filename selection passes
against the same retained observations without repeating the runtime proof.

## Remaining measurements

A current clean hardware-GPU browser run in busy normal play is still needed
for the 30-step/s release claim, with the same exact completed-step counter
window and separate presents. A quiet CPU result requires complete current
fixed-work snapshot/WARP inputs and repeated V8/SpiderMonkey replays on a
quiet benchmark box. The existing Classic perf-suite row is preparation-only;
this task found no complete current Classic/HD replay batch to justify a box.
No CPU medians are reported, and no benchmark box was created (box ID,
state, expiry and stop receipt are all null).

Validation for this notes-only change: the published source-reader regression
passes, the logical-frame counter suite passes all 50 assertions, and offline
checks match all 163 compiled inputs and 124 consumed browser files to the
recorded Git source. Counter arithmetic, both denominator proofs, all twelve
thread profiles and native cleanup receipts were checked. No emulator code
was changed. Neither game has an entry in the candidate-corpus manifest;
this evidence remains attached to these investigation notes by app ID rather
than inventing a dashboard candidate mapping.
