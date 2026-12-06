# GTA2 current fresh route interrupted — 2026-12-06

One fresh registered original GTA2 boot reached the road and nearby traffic.
Vehicle entry, driving and steering were **not reached**: the supervisor
received SIGTERM at 02:38:51.278Z, after the parked batch-1683 capture.
The initial sender is UNKNOWN. Neither its deadline nor disk guard triggered.
No emulator defect or maintained fix was established.

This is Windows emulator rendering/input compatibility work. Original guest
DirectInput controls move the player inside the emulated game.
Evidence: `scratch/runs/gta2-current-visible-vehicle-driving-20261206T022836/`.
The earlier successful WELLARD route remains documented in
[the first vehicle interaction](gta2-first-vehicle-interaction-20261203.md).

## Current identity and fixture

Current build provenance verified all 153 compiler inputs and canonical module
SHA-256 `d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
No build was needed. `identity.json`, `compiler-inputs.json`, `source.diff.gz`
and `untracked-source.patch.gz` retain Git and relevant source recovery facts.
The fixture and original used the same 384 final runtime pins; all 136 fixture
and 144 original actual CommonJS loads were covered, including MIDI service
write-set dependencies. Pinned JS/JSON bytes were compiled/read from verified
in-memory buffers. Canonical module and all input hashes matched postflight.

Each emulator child explicitly preflighted Node
`/home/user/.nvm/versions/node/v24.18.1/bin/node`, version 24.18.1,
SHA-256 `f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`,
and a native zstd round trip before loading the runner.
The 99 input pins cover 71 existing registered game files, 27 standard mounted
inputs and the referenced authored fixture. No media or module was copied.
These observations do not establish complete historical 73-file installer
provenance or fresh installer acceptance.

Fixture first: numeric ordinary and DirectInput keys 13, 32, 37, 38 and 39;
balanced left/right mouse down/up; PNG; read-only `action:snapshot`; queued
save completion confirmed before ordinary quit. Ordinary keys and buttons
were consumed and dispatched; DirectInput shapes separately showed the
expected parked async-key states after executed edges. All 140 fixture wire
requests received replies; ordinary exit 0 and both EOFs were observed.

## Personally inspected route

Original args are in `resume-args.json`; actual child argv is in
`ordinary/argv.json`. This was a fresh boot, with no snapshot load:
registered `gta2_demo`, batch size 10000, branch clock, DX slot 7, frozen stdin
control, snapshot control, 3001 hard batch cap and 900-second CLI guard.

- Enter at 300, release at 310; `start-b500.png` shows the FRUITBAT pad.
- The documented ordinary walking/turning approach reaches
  `stairs-b951.png`: the pad has moved to the top edge and the player is
  on the broad stairs. This establishes world-relative on-foot movement.
- `alley-b1200.png` shows the player at the foot of the stairs.
- Forward 220, released one batch; forward 100, released one batch:
  `road-b1522.png` shows the divided road under AVALON.
- Left 20, forward 140, released one batch: `traffic-b1683.png` shows two
  nearby brown traffic vehicles below/left of the player. Money is still $0;
  there is no vehicle-name/entry/driving observation.

All five images were personally inspected before progression. `route-actions.jsonl`
contains the startup stage and four completed gameplay waypoint decisions
(16 movement/turn holds). Each request is immutable and atomic, with at most
five TOTAL advances, including requests containing multiple commands.
There were 1683 total original advances and 762 matching raw wire replies.
All executed DirectInput edges balance. Following-camera centering alone is
not credited as progress.

## Interruption and closure

The original started at 02:36:23.744Z and closed at 02:38:51.354Z, about
148 seconds later, within the 15-minute bound. Its native receipt records
incoming supervisor SIGTERM and subsequent forwarding to its child, whose
exit was 0 with both EOFs. This is **not ordinary quit**. The initial signal
sender is not exposed by Node's signal callback; the audit does not attribute it.
The next entry-attempt route action was rejected locally as `scope closed`
before any command reached the original. No UNKNOWN request was resent,
no stale endpoint was contacted, and no second original was started.

No useful normal original checkpoint was saved. No restore, guest memory
write, binary inspection, forced call, WARP/perf recording, CPU box, broad
media/source census, full dump, LF2 task or worker was used. LF2 recordings
remain untouched. All owned runtime/controller PIDs were absent and the used
weighted slot was available. Minimum sampled /home free space was
3,540,312,064 bytes, above 1.5 GB. Box ID/state/expiry/stop receipt are null.

`verification.json` verifies evidence and cleanup, not vehicle acceptance.
Only this note is committed and published. `result.json` is written last.
