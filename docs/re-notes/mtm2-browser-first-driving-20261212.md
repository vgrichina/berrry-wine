# MTM2 default browser attempt, 2026-12-12

The single fresh registered browser run reached Farm Road 29 terrain loading,
then received an actual primary SIGTERM before the grid. First driving response
is **unverified**. No accelerator was sent, no emulator defect was demonstrated,
and no runtime change or second original run was made.

Evidence: `scratch/runs/mtm2-browser-first-driving-20261212T4480/`.
This investigates Win98 guest API/input compatibility using ordinary UI and
public host observations only. The original EULA's reverse-engineering
restriction was respected: no game disassembly, private game-memory inspection,
guest patch, replacement DLL, or real-user input capture.

## Original and served identity

All 25 original payloads match MTM23704's recovery hashes, and the original
24-member browser manifest is unchanged. The source authority remains
`MtM2trial.zip`, SHA-1 `d12c783aab1f9b88834c43879560c5d08eee8966`.
No files were recovered, substituted or rewritten. SFX extraction is the recorded
recovery method; native installer acceptance remains unvalidated. No new terms
were accepted. Generated state was confined to the run's browser VFS/temp profile.

The actual served module SHA-256 was
`359fd263893896017ba548b7131bf5e84a970b4f2dd102201668ce6860b36dcd`.
All 158 compiler inputs and 2,186 pinned runtime/source inputs match published
main `6a89ac612ef96be37a5c1af1da4d3e745e828c3b`. The original's response-body
hashes verify 248 static/bundle members across three bundles, with 29 additional
published Git inputs checked by the postflight collector. There were no
concurrent source differences in that comparison.

The registered CPU capacity remains 5,000,000. Clock, threads, audio, software
renderer, optimizer and game settings were unchanged. The browser used the
default checked Threads control and Nearest fit presentation. Chrome reported
ANGLE/Mesa **llvmpipe software GPU**; this is not hardware-GPU, FPS or audio-quality
qualification.

## Visible route

The ordinary 256-colour prompt received one balanced 100-ms Enter pair. The
shell's visible Driver Check-in button was clicked at CSS (535,598), using the
current canvas geometry, not historical CLI positions. After waiting for the
truck preview to paint, `05-driver-painted-check.png` shows DriverX, Rookie,
Firestone Wilderness and the fully painted check-in. Its GO was clicked at
(542,600), then the original Before You Begin dialog's OK at (436,450).
Each mouse pair was 100 ms and used the pretested release path. Some dialog
text/title was blank, as the earlier notes also describe; the visible control
layout and “Click Controls to change” text were retained in the captures.

`09-race-loading.png` shows “Race: Farm Road 29”, “Skill: Rookie” and
“Loading terrain database”. There was no attract Demo Mode acceptance. The
grid, countdown, green start, two neutral race views and the one accelerator
response were not reached. No steering or further game action was attempted.

## Interruption and validation

At `2026-12-12T21:39:54.938Z`, the native supervisor recorded incoming SIGTERM;
the actual primary controller recorded SIGTERM one millisecond later. This
was not an incidental auxiliary-watcher or ancestor-only failure. The last
live sample, approximately 29 ms before that signal, was running, untrapped,
with buttons zero, physical keys all up and input queue zero. The page collector
had no page/Worker exception, crash or production launch failure. The sender
and reason for the incoming signal are unknown; there is no evidence that a
Win32, D3D or input fault caused it.

The native receipt has exit `null`, signal `SIGTERM`, and `leaked:false`;
the supervisor wrapper and enclosing command returned 143. Chrome closed with
SIGKILL and both streams at EOF. Host-stop and observer-flush evaluations failed
on a detached frame. Normal Stop, memory-release acknowledgement, renderer and
audio retirement are therefore **unknown**, not clean-shutdown claims. The
closed-scope command guard rejected a later capture request before endpoint
contact. No endpoint was reused and no related retry was launched.

Node 24 locked full build and six focused checks passed, including the MTM2
paid CPU-capacity regression and `tools/check-load-pe-callers.js`. Authored
browser controls exercised real Worker readiness, import failure and the
unchanged 20-second timeout, capture, balanced mouse release, and an armed
100-ms trusted ArrowUp pair. The reused execution-path adapter passed pending
loading/generic-404 and terminal PE/Worker/page/cancel/deadline cases. An
intermediate authored admission correctly stopped before browser/game launch
when the separately owned GetFileTime source changed; the final authored run
and original used that fix's subsequently published bytes.

Only these notes and the index link are published. No causal emulator repair
or CI success is claimed. No Boat box was created; box ID, state, expiry and
stop receipt are all null. Final process/resource observations and artifact
hashes belong to the run's last-written `result.json`.
