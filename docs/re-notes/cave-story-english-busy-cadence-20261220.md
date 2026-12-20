# Cave Story English: armed First Cave action at the native 50-step cap

Three fresh, healthy action windows in the lower First Cave sustained the
original 50 completed-steps/s cap while the player moved, jumped and repeatedly
fired the earned Polar Star. This closes the representative action-cadence
measurement for the **specific scene described below**. It does not establish
quiet CPU performance, denser combat, hardware display FPS or full Tier A
release readiness. The English perf-suite entry remains blocked: neither
maintained English recipe/suite directory exists locally, and no accepted
English capture was identified or invented.

Evidence: `scratch/runs/P1-cave-story-busy-cadence-20261220/`.
Ordinary game input and read-only original-game inspection here serve Windows
98 emulator compatibility engineering. No guest state, clock, coordinates,
weapon, executable or progress was patched; no Japanese metric was relabeled.

## Published identity and ordinary route

The strict initial pull selected published main
`7c9cab35d7be2bfc1dfc27597cc6f3dc84948846`. The existing immutable Git source
reader and Git-backed server excluded all 14 foreign P0 WIP files. Canonical
module SHA-256 was
`03de806d6d2bba635143e4743d60dc81d9330968be7d373d261996b55b635f61`;
all 163 compiler inputs match. The actual English executable remained
`fa18379fe942ecb5fd69360ede81675ad6bb8b743bef2120305c4b439c732218`, and all
439 English media files were hashed before and after the run. There was no
fetch or media copy. Final served-file/source/media checks are retained in
`verification.json` and publication receipts.

All three emulator locks were admitted at **17:50:04.565 UTC**, after queuing
behind the existing Claw scope. Runtime deadlines began after admission.
Available memory was 5,177,592 KiB; the 8 GiB disk guard observed a minimum
11,970,650,112 bytes free. The run used fresh headful Chrome on X11, Node
v20.20.2 and the default guest Worker backend. Chrome startup/protocol bounds
remained 15,000 ms; only `DBUS_SESSION_BUS_ADDRESS` was omitted from its child
environment. No other Chrome setting was changed from the existing launcher.

The proved route from [the Polar Star note](cave-story-english-polar-star-route-20261220.md)
worked on the first traversal: both approach spikes, the lower barricade,
then supported ledges **797.398/y576** and **843.301/y576**. Ordinary Down
entered Hermit Gunsmith, stage90. The original chest script awarded weapon2,
level1, and its English dialogue completed normally. The player returned through
the original door, jumped west over the entrance ledge and reached the lower
pool at x617.578/y616.789. Two original bat contacts on the outward route reduced
health3 to1. There was no death, retry or Reset before the measured windows.

The initial route helper incorrectly treated the intro's unset health0 as
death and stopped its caller. The browser stayed healthy; the run-local check
was corrected to apply to gameplay stages. This was not an original-game
death or a runtime failure, and the intro is excluded from all cadence results.

## Exact scene and denominator

The measured scene was **stage12, the lower First Cave pool east of the
barricade**, with Polar Star weapon2/level1 and player health1. In all **260**
retained scene samples across the three windows there were exactly **11 live
type64/65 enemies in the level**, with the same **two live enemy centers inside
the original 320×240 camera rectangle**:

- NPC slot185: type64 critter, HP2, x528, y643..643.125.
- NPC slot198: type65 bat, HP1, x544, oscillating y539.25..612.75.

The bat's visible motion and live firing/jump frames are retained in the named
action screenshots. The center-in-viewport census is a precise spatial count,
not an assertion that both complete sprites are unobscured by terrain on every
frame. In particular, the critter starts low against the pool's western floor.
No larger visible enemy count, crowded encounter, kill or damage during these
three windows is claimed. Full sampled enemy identities, positions, health and
camera coordinates remain in each `browser/sample-action-*.json`.

The read-only camera addresses 0x49e1c8/0x49e1cc were established from the
original draw-loop call to 0x40f020 (`original-camera.txt`, `original-loop.txt`).
Actual completed steps use DWORD **0x49e1ec**, incremented once at
**0x410890..0x410899**, after pacer **0x40b340** returns. That original pacer
uses a **20 ms** deadline, or 50 steps/s. Only **numeric DirectDraw slot1**
publications are counted; the duplicate `directdraw:null` callback is excluded.
Presentations are reported separately from completed steps.

The existing run-local sample observer was extended with the small read-only
enemy/camera census. The existing bounded original-key controller reversed
Left/Right at observed position limits and repeatedly pressed/released Z and X.
Its finite background input loop ran alongside the existing sample command;
the 8.5-second measurement wait occurred outside `evaluate`. Start/resume,
capture preparation, stop/pause, menus, transitions and later death are outside
the measurement boundaries. Each controller stopped and released every key.
There was no new maintained recorder, qualifier or transport.

## Three healthy action windows

| Window | Actual completed counter | Elapsed ms | Steps/s | Numeric slot1 presents | Present p95 / p99 ms | X-down / Z-down in window |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| action1 | 6919 → 7345: **426** | 8506.900 | **50.077** | 427 | 29.780 / 36.250 | 36 / 8 |
| action2 | 7399 → 7824: **425** | 8503.960 | **49.977** | 425 | 28.375 / 35.130 | 35 / 8 |
| action3, profiled | 7898 → 8323: **425** | 8505.210 | **49.969** | 425 | 33.025 / 44.420 | 36 / 9 |

All sampled states stayed stage12/flags3/health1 with monotone counters.
Deadline-minus-20×counter remained within one 20 ms boundary in each window;
there was no pacer deadline-reset drift within them. Player X ranges were
613.031..659.758, 605.635..666.744 and 604.615..660.938 respectively. Y changed
through 590.553..624.711, 590.627..624.078 and 578.344..624.078, demonstrating
actual jumps rather than an idle callback rate. Jumps also replenished air;
reviewed end frames show AIR98/100 and live original firing effects.

The one-present difference in action1 is the sampling boundary between drawing
and the later completed-step increment; it is not another completed game step.
The emulator presentation cap was0, so these results follow the original game's
own 20 ms pacing. `cadence-summary.json` retains the exact boundaries and counts.

A preceding **2,180.065 ms pilot**, 96 steps/44.035 steps/s, is retained and
excluded from the three ≥8-second windows. Fixed-duration physical-key commands
drifted east; viewport-center counts changed from2 to1 and the original pacer
offset shifted280 ms, with a149.55 ms maximum publication interval. Its precise
stall cause was not established. The bounded position-controlled windows above
then sustained the cap; the pilot does not support a production fix or gain.

## Diagnostic cost, audio and retained save failure

The action3 primary Worker profile sampled **55.97% idle**. Its largest named
execution cost was `IDirectDrawSurface_Blt`, **13.37% / 1215.486 ms** sampled
residency; `waitForResponse` was10.09%, `uop_fast`5.17% and
`dx_clipper_contains`2.77%. The page sampled `putImageData`4.11%; the second
Worker was92.99% idle. Function names were matched to the exact canonical
module's retained compiler facts, not the current shared build's indices.
Profiles span approximately9.1 seconds and include capture/control overhead.
These are shared-host sampled residency diagnostics, **not fixed-work CPU time,
quiet medians, optimization evidence or a causal diagnosis of the short pilot**.
No production defect was demonstrated and no optimization was attempted.

The actual master analyser returned256 samples, AudioContext running, peak
**0.5663558841**, RMS **0.2001716131**. This proves nonzero generated audio;
it does not isolate weapon sound from music.

After all three windows, an ordinary westward firing approach toward a save
route reduced the critter from HP2 to1, observed at x543/y611.184. The next
jump approached that enemy at x541.607/y634.219 and player health became0 with
the original knockback state. This **later ordinary contact death** is retained,
not a drowning/spike death, emulator failure or measured action window. The
save attempt failed: **no original save, continuation snapshot, retry or Reset
was earned or claimed**. No state was patched to recover progress.

## Normal Quit, cleanup and publication

The death interval was paused using ordinary Escape, visibly displaying
`ESC:Quit / F1:Resume / F2:Reset`. The second Escape produced **guest exit1,
stopped=true, Worker=false, memory=null**, no windows and no audio context.
This is the original game's expected return1, not forced Stop. The harness
verified that exact state. Native supervision ended **17:59:10.587 UTC** with
**exit0, no signal, no leaks**. All26 tracked PIDs are absent, the fresh profile
is deleted, the launcher is gone and all three locks are released. The endpoint
is permanently retired; host Stop was available only as cleanup.

All **464 evaluate calls were ≤5597 ms**, under the7,500 ms local guard.
The delayed fake guard check and maintained Cave controller/source-reader checks
passed. The optional Git-absent `build-info.js` request error is retained and did
not prevent original gameplay or Quit. All119 served paths, all163 compiler
inputs, all439 media and all14 protected foreign diffs verify unchanged.

Only this note is published. No maintained code changed, so no full build or
new emulator regression pass is claimed. No full512 recorder retry, closed
CopyRecord fold, deployment, worker or benchmark box was used. Box ID/state/
expiry/stop receipt are all null. Evidence includes exact Git/source/media
identities, foreign diffs, the owned new-file patch and recovery instructions;
`result.json` is written last after publication and cleanup. Full release
remains blocked by the accepted English perf-suite requirement and any broader
platform/density acceptance beyond this precisely named scene.
