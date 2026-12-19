# Settlers III installed bitmap, 8712 — 2026-12-19

**UNREADY for performance.** The installed image72 is genuinely absent;
normal FileConverter produces34 other data files and exits0. LoadImageA
lost the actual open error2, exposing stale1814; the game explicitly handles2.
The narrow general propagation repair passes the public baselineFAIL/fixedPASS
pair,16 error/path/load/release controls,12 existing bitmap/lazy controls and
locked full build. The repaired original returns NULL/error2, reaches the main menu and
Tutorial settlement, advances normal instruction pages and visibly pans/
returns the map with keyboard input. Incoming supervisor SIGTERM at00:39:00
(sender UNKNOWN) ends the active run; no guest fatal/resource guard triggers.
No construction order, normalQuit, snapshot/replay or timing is earned.
Native143/noLeaks, ChromeSIGKILL/bothEOF/profileRemoved; all30 recorded
PIDs absent; explicit game/render/audio retirement UNKNOWN. Exactly two
originals; no retry.

See the [investigation](../../../../re-notes/settlers3-installed-bitmap-8712-20261219.md).
Evidence: `scratch/runs/settlers3-installed-bitmap-8712-20261219/`.
Validate the truthful preparation with
`node tools/perf-suite.js validate --suite=scratch/perf-suite/settlers3-installed-bitmap-8712`.
No external benchmark box was created.
