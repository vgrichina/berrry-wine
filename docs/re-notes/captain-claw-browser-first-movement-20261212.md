# Captain Claw: fresh default-browser first movement, 2026-12-12

Run `captain-claw-browser-first-movement-20261212T4548` reached the initial
La Roca platform through the current registered `captain_claw_demo` browser
launch and one trusted **Single Player** click. This demo entered the level
directly; no separate level picker appeared. Two nearby neutral screenshots
show Claw beside the left wall, with **health 100, treasure 0, ammunition 10**.
One trusted Right down/up pair lasted **251.475 ms**. The first released
response and a further 300 ms persistence observation retain that HUD, empty
input queues, no physical keys down and no mouse buttons held. The controller
then stopped the original. No second pulse or other gameplay action occurred.

## Movement versus animation and camera scrolling

The two neutral captures began 201 ms apart. Coins, flames and Claw's idle
pose vary, while the fixed torch arch and left-wall brick boundary remain
stationary. In the response and persistence screenshots both distinctive
architecture patches match at **59 CSS pixels left**. Claw remains near page
x=300. Subtracting that camera translation from the actor's approximately
unchanged screen position establishes roughly **59 CSS pixels right relative
to the wall/platform**, about 63 native pixels at the current 597/640 scale.
This is an image-based estimate with several pixels of pose/resampling
uncertainty, not a guest-coordinate measurement. Repeating floor bricks have
ambiguous matches and are not an independent displacement measurement. There
is no minimap. Idle sprite changes alone are not credited as movement.

Personally inspected evidence:

| File in the run's `original/` directory | Observation |
|---|---|
| `01-menu-inspect.png` | Visible current main menu and Single Player |
| `03-single-player-settled.png` | Initial La Roca platform and 100/0/10 HUD |
| `04-one-short-right-healthy-0.png`, `04-one-short-right-healthy-1.png` | Nearby neutral frames before Right |
| `04-one-short-right.png` | First released response with camera translation |
| `persistent-response.png` | Position persists after release; HUD unchanged |

## Identity, controls and limits

The tested published source is
`ac1942b9d8b9e049f5b0890bee9427cef9fe8f59`; module SHA-256 is
`a5bd78c9d17586b9794242049a58e6e92cf2e3a31b5b1bd9c400741d49174ebb`.
All three installed payload hashes match the maintained gameplay test:
`clawdemo.exe` `16021c5b…a361376`, `clawdemo.rez` `7e9da15b…89af97c`, and
`mss32.dll` `cc7e8d38…c47ab85`. Their full hashes, paths and lengths are in
`fixture-before.json`. No recovery, installer, alternate DLL, terms acceptance,
host extraction or copyback was needed. Guest input/API/render compatibility
inside this local Windows 98 emulator is the entire scope.

Fresh profile, registered startup registry, default Threads, audio, renderer,
service clock, CPU flags, capacity and optimizers were preserved. Current
canvas fit and public mapping were recorded; coordinates came from the live
menu screenshot. No historical module, saved state, replay, guest patch,
recorder or performance capture was used. Browser GPU identification is
**ANGLE/Mesa llvmpipe**, a software implementation. This establishes no physical
GPU, FPS or audio-quality result.

Before the original, the reused execution-path controller passed actual
production-Worker startup stages/ready, import failure, unchanged 20-second
timeout and retirement; visible capture and balanced trusted input; an actual
benign 404 while the adapter remains pending/loading; and actual PE rejection
(`load_pe -1`), Worker exception and page exception terminal controls. Adapter
fixtures also cover cancellation, deadline and closed-endpoint refusal. These
are controller qualification, not Claw acceptance or proof about historical
startup failures. Collector reports retain the deliberate page-close events
added during cleanup; `actual-control-review.json` explains their mutable
report arrays.

Node 24.18.1 locked full build and six focused checks passed, including
`tools/check-load-pe-callers.js`, startup stages, launch progress, letterbox
input, RPC input polling and input clock domains. Original delivery verification
matched 204 static/bundle members across two bundles against 2,186 pinned
source inputs, 158 WAT/WATX inputs and the three original payloads. The authored
preflight separately matched 694 served members. No concurrent source change
was observed. Recovery is published Git plus the retained tested module,
compiler facts and run-local controllers; game files remain at their pinned
installed paths.

The original controller/native supervisor exited 0 with `leaked:false`;
Chrome exited 0 with both output EOFs. Normal stop reports memory released and
no pinned memory. Separate renderer/audio acknowledgement details were not
collected (`retirement` and `voices` are null); no independent audio claim is
made. No incoming cancellation, PE/Worker/page exception or collector error
occurred. Incidental ancestor/watchers did not determine the live lease. No
browser startup, DirectDraw or DirectInput blocker was reproduced, so no
emulator fix, authored defect RED/GREEN claim or second original was warranted.
Publication/CI and final process audits are recorded with the sealed run;
CI remains unverified unless its receipt proves otherwise. No Boat box was
created: box ID/state/expiry/create/delete/stop receipt are all null.
