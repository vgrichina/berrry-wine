# Heroes III default browser: first hero selected, movement interrupted

Run `scratch/runs/heroes3-browser-first-hero-movement-20261212T4504/`
reached the original shipped adventure map and selected owned hero Christian.
**The requested short movement was not achieved.** The actual primary native
supervisor and browser controller received SIGTERM at 22:04:07 UTC, before any
destination input. No startup, rendering or input compatibility fault was
demonstrated, and no production code was changed. There was one original launch
and no retry.

This is local single-player Win98 guest API/render/input compatibility work.
It does not capture host input or target external systems. Earlier audio-ring,
clock-calibration and capture/replay investigations were not repeated.

## Visible route and limits

The registered `heroes3_demo` launched through the ordinary picker and trusted
Launch button. The opening 3DO sequence advanced without guest skip input.
The visible main menu offered New Game, Load Game and Quit. One 103 ms left
click on New Game opened the shipped scenario directly: this demo exposed no
intermediate New Scenario/map picker/Begin control on this route. No map,
difficulty, INI or registry default was changed.

The game displayed the Welcome objective over the adventure map. One 103 ms
click on its check button dismissed it. Two neutral captures, started 258 ms
apart, show fixed castle, terrain and hero position with only idle animation
differences. One 103 ms click selected Christian's owned portrait. The horse
and red flag beside the castle gate were distinguished from camera movement.
The last live sample reports buttons 0, no physical keys down and input queue 0;
the controller withdrew the pointer after every click.

A nearby empty-land point was chosen for the sole intended destination. Before
the command could be written, the run's local closed-scope guard rejected it
with `scope closed`. It made no browser endpoint contact. **No path preview,
confirmation, hero displacement or movement-bar cost was observed.** No second
path, end turn, town, object interaction, combat or deeper route occurred.

Selected evidence is `original/02-opening-progress.png` (menu),
`04-new-game-response.png` (Welcome), `05-welcome-ok.png`, the two
`06-neutral-map-healthy-{0,1}.png` frames and
`07-select-owned-christian.png`. Command receipts, actual input edges, last live
state and the local refusal are retained beside them.

## Identity and controls

The original ran published main
`5935df438afcf1cb2da54b6b4959419d88911bad`, module SHA-256
`1e3bb015f12698d91f5358cff5382498d4833270c41eed26f6241ed871cd11a1`.
The strict SSH remote-head check matched before launch. The 158 compiler inputs,
2,186 pinned source inputs and actual served responses were checked: 349
static/bundle member checks across three bundles, with 29 supplemental Git
members, matched the published source. There were no concurrent successor
source changes at postflight. The unique served module is retained; Git is the
source archive, with exact relevant diffs and recovery instructions in the run.

All 28 existing original payload hashes match the earlier 2976 source identity.
The actual registered manifest has 24 unique original paths, including the EXE,
native DLLs, LOD/SND/VID, shipped map and music. Before/after checks match. No
missing file recovery, alternate DLL/version, retail payload, installation or
new terms were needed. Extraction provenance is not installer acceptance.
Generated guest state stayed in run-only VFS; no fixture writes or size census
included it.

Node 24.18.1 full locked build and five focused checks passed, including
`tools/check-load-pe-callers.js`, Worker startup stages, launch progress and
startup/batch clock tests. The first build itself passed, but its following
compiler identity check rejected a concurrent SystemInfo4500 WAT edit. No game
launched from that mismatch. A settled locked rebuild and identity check passed;
the original waited for that other worker's publication.

Before the original, the reused direct-server controller passed real Worker
readiness, authored import failure, unchanged 20-second timeout, capture and
balanced trusted left/right/key release checks. The authored left pair was
102.67 ms and right pair 64.12 ms. Pending loading and generic 404 controls stayed
nonterminal; actual PE/Worker/page failure controls were terminal. The original
collector observed no page/Worker exception or fatal launch error, and recorded
three 404 responses without treating them as game failure.

Default real guest Workers, 512 MiB capacity, audio, renderer selection, clock,
CPU flags and optimizers stayed unchanged. The page selected WebGL, while the
observed DirectDraw presentation was a Canvas/OffscreenCanvas layer and Chrome
reported ANGLE Mesa llvmpipe with WebGL disabled. This is software presentation,
not a hardware-GPU, FPS, audio-quality or Windows-parity claim.

## Interruption and closure

The native receipt records incoming SIGTERM at 22:04:07.612 UTC; the controller
records its own incoming SIGTERM 24 ms later. The sender is unknown. The native
deadline had not expired and disk pressure did not trigger. An auxiliary board
watcher also received SIGTERM, but its failure did not define the primary lease.
No watchdog or signal policy was changed.

Native exit signal is SIGTERM; wrapper/outer status is 143, with `leaked:false`.
Chrome ended with SIGKILL and both pipe EOFs. Normal stop and observer flush
encountered a detached Frame; memory release acknowledgement, render retirement
and audio retirement are **unknown**, not normal-stop successes. The collector
reported zero collector errors, distinct from that recorded flush failure.
All six native scopes report no tracked leaks; all 144 observed PIDs and owned
temporary browser directories are absent. The failed scope is retired and was
never contacted again. Boat box ID/state/expiry/create/delete/stop receipt are
all null. CI is unverified; no queued CI result is called green.
