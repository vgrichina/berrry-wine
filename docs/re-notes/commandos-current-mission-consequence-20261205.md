# Commandos mission continuation: incoming-signal blocker

Evidence: `scratch/runs/commandos-current-mission-consequence-20261205T205659/`.
Task T-5289186/T-797f7d86 exercises original-game input in the Windows 98
emulator for compatibility engineering. No guest code/state patch, cheat,
Wine reference, worker, benchmark box or production change was used.

The concrete blocker is an **incoming SIGTERM at 2026-12-05T21:03:03.250Z**
received by native supervisor PID 1958983. Node provides no sender siginfo;
the sender remains unknown. The scope began at 20:59:41.240Z and closed
at 21:03:03.328Z, well before its 600-second runtime deadline. The disk
guard did not trigger (sampled minimum 2,922,291,200 bytes). The guest
exited zero with both stdout/stderr EOFs; the native receipt reports no
leaked tracked processes. This external interruption is not evidence of
an emulator defect. No speculative production repair was made.

## Finite fixture before the original

An authored finite PE creates a window and pumps PeekMessage/DispatchMessage.
The actual maintained CLI first saves it, then normally restores it for a
bounded input/recording fixture. Persistent nonce checks and matching ACK IDs
pass for all 28 commands. Every request permits at most five total guest
steps; an aggregate six-step request is rejected before transport. Trace
records prove consumption of A down/up and left/right mouse down/up.
The recording reaches END at batch 30; `/proc/<guest>/fd` proves both WARP
and globals writers closed before ordinary Quit at batch 31. Exit zero and
both EOFs are verified. This is a fixture recording, not representative
Commandos gameplay or a claimed V8/SpiderMonkey qualification.

## Original restore and personally inspected action

All four retained inputs and all 33 media/manifest hashes match
`commandos-objective-20261205T003731/input-preflight.json`, both before and
after execution. The retained normal module SHA is
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`,
its snapshot twin is
`bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`,
and `emerged.wasnap` is
`fbd00e37213367204a1dc1545c071221a27e9235529c1820e9206f9f5a38e543`.
The module and current generated mirror both carry layout fingerprint
`fdcc71c454050a29`. No identity gate or snapshot bytes were changed.

One fresh original run used `commandos_demo`, 640×480, 20000 blocks/batch,
16 ms/batch, cooperative `--no-threads`, retained module and retained
`20261204-commandos-mission-interaction-2325/emerged.wasnap`. Exact argv is
`original/command.json`. Normal admission restored S40369, all 19 host
parts and three instances. The frozen initial canvas matches the retained
emerged canvas and was personally viewed.

At S40369/S40389 a held left down/up at (440,340) moves the Green Beret east
across the snow; the inspected S40769 canvas shows his new position and
footprint trail. A different held left down/up at (480,95), S40769/S40789,
orders a road approach. The inspected S41794 canvas shows him beneath the
trees as he follows a route around them. These mouse edges are dispatched
to the guest, rather than merely queued. Ctrl+B is consumed but produces
no objective-notes overlay in the reviewed S42899 view. A held Up arrow
at S42899–43004 scrolls north: the S43009 view reveals a road, truck and
enemy soldiers. These observations establish ordinary movement and camera
response, not radio sabotage, enemy removal or mission completion.

All 1,094 CLI commands have matching successful ACKs; all 531 file-channel
requests have replies. The final acknowledged canvas is S43009. The next
local selection request is rejected by the client's closed-scope guard
before it creates a request file or contacts the guest. No stale endpoint
was contacted and no second original run was launched. Earlier closed
scopes remain closed.

## Limits and recovery

The run used one weighted flock slot for 512 MiB, admission bounded to
180 seconds, runtime 600 and an independent 775-second wall watchdog.
The retired 6 GB storage policy was not used; the native guard required
1,560,000,000 free bytes. No `/dev/shm` scratch was used.

There is **no new quiet checkpoint, original-game WARP, full endpoint/global
V8+SpiderMonkey proof, or isolated canonical recipe validation**. Existing
qualified inputs and recipes were not edited. CPU is null. The viewed
movement is useful route evidence, but the requested mission-objective
consequence and representative qualified capture remain unachieved.

`preflight.json`, preflight/after host hashes, binary runtime patches and
untracked runtime patches retain source observations without copying a
source tree. Historical module compiler recovery remains with the December 4
run. No require-time host loader was installed, so drifting host files have
no asserted actual-loaded SHA; see `source-recovery.json`. All tracked native
PIDs are absent, owned watchers are stopped, and slot FDs close with their
launchers. Box ID/state/expiry/create/stop receipt are all null.
