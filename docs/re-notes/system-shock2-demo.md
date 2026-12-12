# System Shock 2 demo: source and startup baseline

Source: https://archive.org/details/SystemShock2Demo, `SHOCK2.EXE`,
74,776,513 bytes, SHA-1 `efd1e87f5aa0fb9c810893ade9269a8dde9103ba`.
Downloaded and hash-verified on boat bx_9xcsfw7s on 2026-10-11.

`7z x SHOCK2.EXE` extracts a CAB containing the game under `shock/`.
The game `shock/shock2.exe` SHA-256 is
`029d79335d77d5d1e60cee53b27018ad8178a3e8e4de5a3c29d1b29f462b528c`.
Keep the original `CAM.CFG`, `INSTALL.CFG`, CRF resources, OSM and movies.
The included README.WRI is RTF. No redistribution grant was established;
no installer licence prompt was answered and nothing is publicly deployed.

Evidence: `scratch/runs/20261011T1423Z-new-game-refill/SystemShock2Demo/`.
The first probe failed in the harness because `test/binaries/tlbs/stdole2.tlb`
was missing. Copying the existing fixture repaired that prerequisite.
Both the retained IW diagnostic runtime and a fresh full build of main
`3cf8095385f2ecb4ceb7a8043ee0e452bd1eafa4` then reproduced a startup failure:
the game creates its window and two threads, then calls through NULL near
batch 20. Main WASM SHA-256 is
`8bbd5421028fafccf89a3fd29cd02a67d7fe116e11def181ca5f1bcc93736555`.

The logs also warn that native ole32.dll is absent; its causal role is not
established. Do not label this an emulator defect before distinguishing missing
runtime components, extraction layout and actual API behavior. No gameplay,
audio or FPS qualification. The CLI returned exit code 0 despite the failure;
the recorded log outcome takes precedence over the process status.

Reproduction uses `test/run.js --exe=<shock/shock2.exe> --vfs-include='**'
--no-build --quiet-api --batch-size=100000 --max-seconds=60
--max-batches=1000000 --png=<output.png>` on the remote build.
The next step is a bounded startup API/fixture investigation on current main.

## Bounded API/file trace (2026-10-11)

`scratch/runs/20261011T1436Z-new-game-continuation/ss2.log` reproduces the
same NULL call with API/file tracing enabled. DirectDraw creation/interface
queries and mode enumeration occur, then DirectInput and sound initialization;
there is no recorded SetDisplayMode before the stop. GetDeviceCaps(BITSPIXEL)
returns 32. The trace reports missing `D:\shock\snd.crf`, `C:\english`,
`menus.cfg` and optional `user.cfg`, but their causal relationship to the stop
is not established. Do not substitute a missing-file theory for a demonstrated
failure chain. That trace run had no working image renderer, so it is API
evidence only; the earlier NULL result was also reproduced with rendering.

The test box is now bx_drmnxa44, with the same current-main module hash.
No guest modifications, approval responses or emulator patches were made.

## Resource root isolated (2026-10-11 15:13Z)

The NULL call is downstream of resource creation, not yet evidence of a
missing COM DLL: `0x58ca50` calls helper `0x58cc40`, which asks the resource
manager for an image, returns NULL, and the caller invokes vtable slot +12
without checking. The requested strings include `iface\\` and `fontpal`;
the supplied `iface.crf` ZIP does contain `fontpal.pcx`.

A controlled layout A/B using identical game bytes and the same emulator
module isolates a usable launch configuration. The original drive-root mount
with cwd `C:\` reproduces the NULL stop. Mounting every extracted file under
`C:\shock\` and setting `--cwd=C:\shock` opens the CRF archives and reaches
the main menu. Preserve relative subdirectories, including cutscenes. No CFG
or executable changes, missing-API stubs, or extra DLLs were needed. This
does not establish whether the drive-root failure is a guest limitation or an
emulator path-semantics defect; the supported launch should use a subdirectory.

Evidence is `scratch/runs/20261011T1513Z-ss2-resource/`: `root.json` and
`subdirectory.json` contain complete commands, logs contain the A/B outcomes,
and `subdirectory.png` is a reviewed menu. Ordinary mouse hover/down/up at
`(480,50)` selects New Game; `new-game.png` shows the difficulty/Start Game
screen. These runs use the prior main base plus the Turok native paint fix,
WASM SHA-256 `f7b5a629258a4c7fadc39e1278aa18e95ba69eda4f527631f6782d4079aafac5`.
They are CLI captures, not browser/gameplay qualification. The original
missing `D:\shock\snd.crf` probe alone did not explain the NULL.

The ordinary route continues: Start Game `(375,296)` opens **Welcome to UNN**;
Continue `(490,435)` opens the key reference; Continue at the same position
then loads resources and displays **Your video hardware is not supported by
System Shock 2.** The tested schedules hover/down/up at batches 150/155/160,
250/255/260, and 330/335/340 respectively, after New Game at 100/105/110.
`start-game.png`, `continue.png`, and `continue2.png` are reviewed evidence.
The reference cards contain illustrated gameplay, but these are static game
instructions and must not be classified as a playable scene.

The graphics trace reaches IDirect3DDevice3 creation, render/texture-stage
setup and repeated ValidateDevice calls before releasing the device and
showing the error. The failure is therefore later than initial DD enumeration;
the exact failed condition is not established. Next trace the guest's video
initialization return path rather than guessing new capability flags. The
unfiltered API trace is 255,701,275 bytes and stays on the boat; the local run
retains a graphics-only excerpt, the final 60 KB, the command receipt and the
original trace SHA-256/length. No screenshot of actual gameplay, FPS result,
audio validation, browser validation or release-ready claim yet.

## Video rejection branch isolated (2026-10-11 15:34Z)

Single-address traces preserve the ordinary input route. A comma-separated
`--trace-at` list forces batch size 1 in this harness and invalidates these
input timings; the failed multi-address attempt is not guest evidence.

`outer-return.log` captures `0x5d909d` with EAX=1, confirming the renderer's
initialization helper succeeds. `video-return.log` captures `0x43bb85` returning
1 on the menu transitions and 0 at batch 1073. The decisive capture is
`surface-return.log`: `0x43b2fe` receives EAX=0 from `prev_eip=0x43b551`.
Disassembly shows that exact return follows this rejection in `0x43b470`:
the descriptor at `[ESI+0x20]` has bit 0 clear while the requested flag at
`0x662768` is nonzero. The game releases its renderer via `0x5d74b0`, returns
zero, and ultimately displays the unsupported-video message.

This narrows the failure beyond device creation/ValidateDevice: initialization
`0x5d7440` succeeds, but a requested descriptor feature does not survive it.
The feature's meaning and the code clearing bit 0 are still unproven. Next
trace the descriptor through `0x5d8880` and its renderer setup callees; identify
the actual capability/validation condition before changing emulator behavior.
Do not force the guest bit or treat all capabilities as supported.

All named logs, command receipts and disassembly excerpts are in the existing
1513Z run directory. The `mode-result` trace did not hit its requested address
and establishes no mode-enumeration failure. No new gameplay or FPS evidence.

## Missing Z-buffer surface capability (2026-10-11)

`0x5d8a40` resolves the descriptor feature: after DirectDraw GetCaps it reads
bit 17 of the driver structure at offset 364 (`0x5d8b72`). This is
`DDCAPS_DX6.ddsCaps.dwCaps & DDSCAPS_ZBUFFER`, not a ValidateDevice outcome.
If absent, `0x5d8b9b` disables the depth request and clears descriptor bits
0 and 2. Otherwise the game calls EnumZBufferFormats, selects 16-bit depth
(`0x5d8f90`), creates a Z surface and attaches it (`0x5d8f20`).

The field layout and value are defined in
[Wine's DirectDraw header](https://raw.githubusercontent.com/wine-mirror/wine/master/include/ddraw.h).
Our GetCaps already advertises 16-bit depth in dwZBufferBitDepths, and the
indexed-texture regression exercises real attached depth writes/comparisons,
but both surface-capability fields were zero. The scoped fix reports the
implemented Z-buffer bit at legacy offset 132 and DX6+ offset 364, for driver
and HEL caps, only when each entire field fits the caller's structure.

Fix `d964cd8ba` passes the full remote build, GetCaps size-boundary/complex
surface regression and existing attached reversed-depth rendering test. The
new caps assertions fail against the original implementation. In
`scratch/runs/20261011T1541Z-ss2-zcaps/`, `zcaps-after.png` shows the first-person
training corridor. Numeric VK87 down at batch 2210, up at 2360 visibly walks
from that corridor (`walk-before.png`) to the blue doors (`walk-after.png`).
The repeated `screen` run confirms the final composited canvas at batch 2600.
The first movement attempt incorrectly used string `w` (parsed as NaN); it
is excluded from input evidence. A later `walk-final.png` automatically
selected raw surface slot 36 and is also excluded; use the explicit canvas
capture. Module SHA-256:
`f40d88da669cfe16f66da8d97ef40474388043f53619d4d9a1a470ad8b08bda4`.

This establishes ordinary CLI player movement, not browser/FPS/audio or
release readiness. Registration with the proven subdirectory layout and a
browser check remain. The remote source is the recorded 3cf809538 base plus
the Turok paint fix and this caps fix, not the latest unrelated main changes.

## Registered launch (2026-10-11)

Candidate `system-shock2-demo` uses the pinned CAB installer above, preserving
its `shock/` tree under `installed/shock`. Browser inventory root `installed`
maps the directory into the guest; app `system_shock2_demo` explicitly sets
`exeGuestPath=c:\shock\shock2.exe` and `workingDirectory=c:\shock`.
It is localOnly; registration grants no redistribution or deployment rights.

The fresh fetch attempt stalled and was stopped. The retained original CAB
was re-hashed against the pinned SHA-1, extracted with 7z, then the normal
`fetch-candidate-corpus --prepare` recipe generated the inventory. This
validates extraction/preparation, not a successful fresh network download.
The real emulator handler reports the route available with no missing paths.

Run `scratch/runs/20261011T1554Z-ss2-registration/` records the normal
`--app=system_shock2_demo` route without manual mounts/cwd overrides: it
reaches the corridor and W movement, with the final canvas reviewed.
`browser-menu.png` shows the actual registered emulator-handler route in
Chrome 152 with default Threads and file policy reaching the menu. No browser
gameplay/FPS/audio qualification follows from that menu capture alone.

The subsequent `browser-play.js` run uses the same private emulator handler,
default Threads/lazy policy and normal pointer/keyboard input. Reviewed
`browser-play-before.png` shows the training corridor; holding W for three
seconds yields `browser-play-after.png` near the doors and the Ramsey
Recruitment Center caption. This establishes browser player movement too.
The browser and private server closed after capture. Audio is not qualified
(autoplay warnings occurred before user gestures, and headless Chrome mutes
output); no logical FPS counter was measured. Registration `2b27aa2a8` and
the prerequisite fixes still require main integration, not user approval.

## Fresh current-main first movement (2026-12-11, T3676)

Evidence: `scratch/runs/systemshock2-current-first-movement-runtime-fix-20261211T3676/`.
Freshly compiled main `8b2064c9e1f88132b765fd993e00b2a2e0ee151a`
already completes this bounded route; no emulator repair or RED/GREEN claim
was invented. Module SHA-256 is
`14cb59b661c574a00f87c2fd0ac541ac333412e0a64e3431c2f095430c900346`.
All 157 compiler inputs and the tracked JavaScript actually loaded match that
Git commit. Read-only Git source selection during compilation preserved the
other workers' uncommitted window changes. Runtime provenance is retained.

The 36 registered manifest payload sizes and SHA-256 values match the local
original `shock/` extraction. The executable additionally matches the pinned
`029d79335d77d5d1e60cee53b27018ad8178a3e8e4de5a3c29d1b29f462b528c`.
Manifest, executable and payload hashes were unchanged after the run. The
original outer installer was absent at the documented fixture location;
historical CAB recovery is distinct from native installer acceptance, which
was not tested. No download, duplicate archive or media modification occurred.

The registered app retained cwd `c:\shock`, original settings, enabled audio,
cooperative threads, software rendering, default batch budget and default
service clock at 5000 blocks/s. No clock override, guest patch, imported save,
snapshot or historical module/state continuation was used. Historical notes
supplied route text only. All inspection/input concerns the Win98 guest.

Personally inspected complete canvases show the original menu at batch 11100,
default Normal difficulty at 22300, Welcome to UNN at 32500 and the key card
at 42700. Ordinary hover/down/up selected New Game `(480,50)`, Start Game
`(375,296)` and both Continue buttons `(490,435)`. Transfer/loading samples
were not counted as gameplay. The first earned textured training corridor
was inspected at 132900. Exactly one numeric VK87 press, down at 132900 and
up at 133000, visibly moved forward through the entrance by 134000; the
displacement persisted at 135000 with all physical input up. The later
caption reads “4 Years Earlier — Ramsey Recruitment Ctr.” The doorway frame,
floor threshold and wall scale establish displacement independently of that
caption. No doors, objectives, loot, combat or deeper play followed.

Immediate quit was acknowledged. Game/controller/native supervisor and outer
launcher exited 0, both output streams reached EOF, and the supervisor reported
no tracked leaks. Slot 2 was released. Node 24 locked full build and six focused
clock/input/controller/lifetime controls passed. One initial helper invocation
named a nonexistent controller test; its failure was retained and the actual
`tools/homeworld-controller.test.cjs` passed. Two preflight helper failures
assumed the manifest listed the executable; the corrected verifier hashes it
separately. A nonblocking slot-1 admission refusal launched no process. No
runtime failed scope occurred. Final publication, finite CI observations and
process/media postflight are recorded in the run's `result.json`.

This establishes fresh CLI first movement only. Audible output, browser play,
native installer acceptance and performance remain unqualified. No Boat box
was created; box ID/state/expiry/stop receipt are null.

## Current default browser first movement (2026-12-12, T4312)

Evidence: `scratch/runs/systemshock2-default-browser-first-movement-runtime-fix-20261212T4312/`.
One fresh default browser run passed the bounded route without a runtime
blocker. No production change, new emulator regression, RED/GREEN repair,
post-fix repeat or deeper training was needed. This is current browser
evidence, separate from T3676's CLI result and the October browser captures.

The locked Node 24 build passed. Its 158 compiler inputs match published
`bd12c950e7582ad6bd32266aee8b874fa5cdff2f`; the delivered module was independently
SHA-256 verified in the browser as
`fbed68f165a931053e05d97f5e5b58b4bf0a7edeedb272c7151579ec36f106d7`.
All 622 served source/support/media pins match preflight and postflight.
One served JavaScript file, another worker's `lib/it-voice-state.js`, was WIP
at preflight; its exact patch is retained. All 576 tracked served inputs
subsequently match published `608b45acb6b041a8a8cc67837b1532f25c7a8f16`;
that publication changes no compiler input. This is not a clean initial-HEAD
runtime claim.

The 36 registered companion payloads, executable and manifest retain T3676's
sizes and hashes. The executable retains the pinned `029d7933...462b528c`
SHA-256 above; the available original extraction also matches. No missing
file recovery, replacement DLL/media or candidate write occurred. The outer
installer remains absent. Historical recovered-CAB preparation remains
distinct from native installer acceptance, which was not tested.

Chrome `151.0.7922.108` used a fresh temporary profile, default Threads, Auto
slice, original configuration, enabled audio and unchanged browser clock/CPU
policy. No clock, memory, rendering-quality, optimization, API or guest
override, imported save or snapshot was supplied. The browser's default WebGL
request logged an OffscreenCanvas context failure and fell back to the
software executor; hardware WebGL is not qualified. The page stayed at
937×773, device scale 1, with a 640×480 game fitted into its visible canvas.
All input concerned the emulated Win98 guest, not host input capture.

Ordinary trusted pointer move/down/up selected New Game, the already-selected
Normal Start Game, Welcome to UNN Continue and keycard Continue. Transfer
pictures were classified as loading. `07-loading-progress.png` actually shows
the first earned textured training corridor. Personally reviewed
`08-stationary-one.png` and `09-stationary-two.png` show unchanged entrance,
right wall, floor threshold and ceiling geometry: all four measured regions
are pixel-identical. There are 98 changing pixels in the far-door panels;
they do not establish viewpoint motion. Two initial run-local analysis
assertions incorrectly required the far-door region/crop to be fully static;
both failures are retained and no original was repeated.

Exactly one prearmed 700 ms W press/release produced trusted DOM edges
702.3 ms apart. `10-first-W-response.png` shows the entrance jamb expanding
outward, the lintel rising, the floor threshold passing beneath the viewpoint
and the far blue door growing. `11-all-up-persisted.png` retains that forward
displacement with W up, no physical keys/buttons held and an empty renderer
input queue. The response and later frame differ during settling; no exact
post-release stationarity or direct guest-queue/DirectInput-consumption claim
is made. No turn, door, loot, combat, objective or deeper action followed.

Normal Stop released guest memory; browser, native controller/supervisor and
outer launcher exited 0, with both browser output streams at EOF and no
tracked native leaks. All 36 recorded PIDs are absent. Six page-owned Workers
were terminated/destroyed; the collector flushed 29 records before browser
close and retained 31 final records with zero runtime exceptions. Separate
Worker/nested-helper retirement ACKs remain unknown. The local server,
temporary profile and slot 1 were released. No auxiliary watcher was used.
Authored capture, prearmed release, stale-lease refusal, three exception
collector controls, service-clock regression and LoadPE caller gate passed.
A read-only provenance helper exceeded Node's default output buffer; the
bounded scoped audit completed successfully, with the helper limitation
recorded. Final publication, bounded CI observation and evidence hashes are
in the run record. Audible audio quality, FPS/performance and native installer
acceptance remain unqualified. No Boat box was created; its ID, state, expiry
and stop receipt are null.
