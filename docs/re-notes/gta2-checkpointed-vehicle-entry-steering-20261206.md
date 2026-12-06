# GTA2 checkpoint retained; vehicle approach interrupted — 2026-12-06

One fresh registered `gta2_demo` boot saved a normal gameplay checkpoint at
batch 501, then reached road traffic and attempted a visually grounded approach.
Vehicle entry, driving and steering were **not reached**. An incoming supervisor
SIGTERM ended the original at 02:53:04.020Z, after the parked batch-1814 capture.
The initial sender is UNKNOWN; neither the deadline nor disk guard triggered.
No concrete emulator defect or maintained fix was established.

This is Windows 98 emulator rendering/input compatibility work. Guest
DirectInput controls act only inside GTA2. Evidence is in
`scratch/runs/gta2-checkpointed-vehicle-entry-steering-20261206T024922/`.
The prior interrupted scope and its closed endpoints were untouched.

## Checkpoint and recovery

`ordinary/start-b500.png` shows the player on the FRUITBAT pad. Before any
walking, `snapshot-save` queued `ordinary/gameplay.wasnap`; one advance and
`snapshot-status` confirmed **done:true, batch:501, lastRefusal:null**.
The save completed before continuing the route. Its SHA-256 is
`61c0d40ad81cbbc0e5b50e80d46014560a8e4af185546f9232e42c50d8a939b1`.
Offline decoding verified every chunk hash and the container trailer.
A fresh-process restore was not attempted or qualified.

`checkpoint-recovery.json` contains the exact Node path, cwd and complete argv.
Verify `identity.json`, `compiler-inputs.json`, `source-pins.json` and
`input-pins.json` before using it. In `/home/user/wine-assembly`, invoke
`/home/user/.nvm/versions/node/v24.18.1/bin/node` with the recorded `args` array:
the unchanged `resume-args.json` plus
`--wasm=/home/user/wine-assembly/build/wine-assembly.wasm` and
`--snapshot-load=/home/user/wine-assembly/scratch/runs/gta2-checkpointed-vehicle-entry-steering-20261206T024922/ordinary/gameplay.wasnap`.
It is a frozen stdin/snapshot-control session, continuing from batch 501.
All startup Enter edges are already complete; begin the acknowledged walking
route with 19 idle batches to reach 520, rather than replaying startup.
Recovery requires the recorded source/input bytes; no module or media copy
was retained. Git, `source.diff.gz` and `untracked-source.patch.gz` archive
the relevant source view.

## Inspected ordinary route

The walking route through road traffic follows the acknowledged
[current fresh route](gta2-current-visible-vehicle-driving-20261206.md), with
the extra checkpoint advance compensated by 19 rather than 20 idle batches.
`route-actions.jsonl` records actual choices; only acknowledged commands count.

- `stairs-b951.png`: the pad is at the top edge and the player is on the stairs.
- `alley-b1200.png`: player at the staircase foot.
- `road-b1522.png`: divided road under AVALON after forward 220 and 100.
- `traffic-b1683.png`: two brown cars below/left of the player beside the median.
- Right 80, forward 50, release and advance one:
  `north-side-approach-b1814.png` shows the player on the median and the cars
  farther east at the right edge. The scenery has shifted relative to the
  player; the cars have traveled out of immediate reach. Money remains $0.

All six captures were personally inspected before the next choice. This
approach adapted the [successful WELLARD route](gta2-first-vehicle-interaction-20261203.md)
without replaying its failed forward/Enter knockdown. No Enter press occurred
after startup. No vehicle name, entry, driving or heading change was observed.
Following-camera centering alone is not credited as movement.
The next left/forward approach was refused locally as `scope closed`, before
publishing any command to the original. It was not retried.

## Identity, bounds and closure

The canonical module is SHA-256
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`;
all 153 compiler inputs matched its facts. No build was needed. Recorded Git
HEAD at preflight was `293d704c8ce7f3f2683f6ce85ef481b45efcf433`.
Each emulator child explicitly verified Node 24.18.1 at the recovery path,
SHA-256 `f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`,
and a native zstd round trip before loading the runner.

The final fixture and original used the same 384 runtime pins, including
actual MIDI-service write-set dependencies. All 136 fixture and 144 original
actual CommonJS loads were covered; pinned JS/JSON loaded from verified
in-memory buffers. All runtime, input and module hashes matched postflight.
The 99 input pins cover 71 existing registered game inputs, 27 standard mounted
inputs and the fixture. The installed 71-file observations do not prove
historical 73-file installer provenance or new installer acceptance.

The fresh harmless fixture qualified numeric ordinary and DirectInput keys
13, 32, 37, 38 and 39; parked async-key down/up states; balanced left/right
mouse; PNG; read-only `action:snapshot`; queued save DONE before ordinary
quit. Ordinary keys/buttons were consumed and dispatched. All 140 fixture
wire requests received matching replies, with exit 0 and both EOFs.

The original used batch size 10000, branch charging, DX slot 7, frozen stdin
and snapshot control, 3001 hard batch cap and 900-second CLI guard. It made
1814 advances, five completed gameplay waypoint decisions after startup,
and one locally refused next decision. All 832 raw wire requests received
matching replies. Every immutable atomic job had at most five TOTAL advances;
all executed DirectInput edges balance. The run lasted about 176 seconds,
within the task's 15-minute/12-decision/3000-advance limits.

Native receipt and signal audit retain the incoming SIGTERM and its subsequent
forwarding. Node callbacks expose no initial sender identity. Child exit 0
and both EOFs were observed, but this was **not ordinary quit**. UNKNOWN closed
the scope; there was no resend, stale endpoint contact or second original.
All owned runtime/controller PIDs and watcher were absent after cleanup;
weighted slot 2 was released. Minimum sampled /home free space was
3,417,600,000 bytes, above 1.5 GB.

Only this standalone note is committed. No maintained code, worker, guest
memory write, binary inspection, forced call, WARP, benchmark, box, full dump,
module/media copy, broad census or unrelated LF2 work was performed. No mission,
browser, audio or performance acceptance is claimed. Box ID/state/expiry/stop
receipt are null. `verification.json` verifies evidence and cleanup, not vehicle
acceptance. `result.json` is written last.
