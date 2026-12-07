# Commandos: settle the stance transition before a short movement order

Evidence: `scratch/runs/commandos-stance-movement-and-objective-approach-20261207T1036/`.
Original-game inspection and ordinary guest input here are Windows 98 emulator
compatibility engineering. The standing short move succeeds, and the live
stance/action boundary is clearer. A later order makes limited northward
progress but stops short of its requested point. No crossing, attack, mission
objective, path-stop cause or emulator defect is proved. No production source
changes are justified by this run.

The sole original restores the newly earned predecessor S54109, SHA-256
`3eca6024055e9634464da036347deb7c45c7970a74b71e0f65be2c4fdaa94ef3`.
Its legacy filename “snow-crawl” does not mean relocation. The actual restore
matches all512MiB, three banks of4410 globals and all19 saved host digests
before STEP. Normal module
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`,
twin `bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`
and layout `fdcc71c454050a29` are unchanged. Git a31ab1f plus retained patches
recovers177 runtime sources; compiler152/media33 pins pass before and after.
All158 actual original runtime load records match. Absolute Node24.18.1,
batch20000/tick16, no threads, fixed512MiB and640×480 match the inherited route.

## Live posture and movement semantics

The retained manual, pages10–11, documents S to stand, C to lie down,
right-click to recover the movement pointer and left-click for ordinary
movement. It is retained as
`scratch/runs/commandos-current-mission-consequence-20261205T205659/manual.txt`;
this task does not fetch another copy or use Wine as a reference.

Every scene query resolves actor109933c +f80 → container +14 → current action
→ live vtable slots+10/+60/+64 anew. Old actionc2b37c is never substituted for
the current action. The samples distinguish transitions and idle states:

| Batch | Ordinary control/state | Live current action | Unit shape height |
|---|---|---|---|
|54109|restored prone at1231.6257,3518.8501|0|3.625|
|54159|S held20, settled30; sprite looks upright|86d9a4, virtual+10=4e59b0|3.625|
|54279|right-click held20, settled100|0|29|
|54700|later ground movement in progress|fabe94, +10=463650, +60=4eb350|29|
|55250|later movement ended short|0|29|
|55450|C held20, settled180|0|3.625|

Actor+db4 is2 with +dbc/+dc0 both0 at the idle boundaries. At54700 it is4,
with a current record and no pending record. Visual standing alone therefore
does not establish that the posture transition and collision shape are done.

Read-only inspection shows4e59b0 forwards its three arguments to566280,
which forwards to5029a0, then both outer functions return1. The base handler
tests for commands1da..1db;103 takes its ordinary unmatched return. This is a
static explanation for the predecessor's observed103 delivery during that
action, together with its unchanged position. Those inner calls are not newly
observed executing in this original, and no EAX1/0 alone is called acceptance
or refusal. This task does not prove that prone movement is generally blocked;
the manual explicitly supports crawling with the movement pointer. A fresh
crawl order after a fully settled C remains untested.

After the settled S/right-click sequence, the personally reviewed nearby point
`(365,290)` gives103 to actor109933c. Three complete actual nested pairs are
42b370/helper cleanup4,55b5c0/actor cleanup12 and4eb350/waypoint cleanup20.
The current action at actor entry is0; the waypoint routine operates on
fabe94. The payload and actual waypoint argument both contain
1205,3478.598388671875,0. Actor returns1, waypoint0 and helper0; position is
the decisive evidence:

| Batch | Unit x,y | Meaning |
|---|---|---|
|54109|1231.625732421875,3518.85009765625|restored starting point|
|54479|1204.1739501953125,3477.37939453125|49.73349 units moved;1.47252 from request|
|54700|1200.38330078125,3445.729736328125|later approach in progress|
|55250–55451|1191.8160400390625,3443.00537109375|later action ended; position retained|

The first arrival is saved promptly at **S54480**, quiet+1, then query/PNG
refresh and further ordinary play continue:

- `original/first-standing-short-move-toward-road.wasnap`
- 8,974,230 bytes; SHA-256
  `98758e812898bb03506b42e4e0787dfe4b87d9de5accd97150257206e26ebae6`

## Limited northward approach and its boundary

Up held80/settled20 refreshes the camera onto the road, truck and visible
guards. The new image grounds a grass point `(340,365)` south of the road;
no guard click is used. It issues another103 through the same three paired
entries, without pending returns or a record cap. Its raw request is
1180,3257.685791015625,0. At54700 the dynamically current movement action
fabe94 has +28/+48=1 and a live adjusted waypoint at+30/+34 of
1176.6356201171875,3247.4130859375. This is an actual new waypoint and world
delta, not an inference from a cursor or return value.

After another550 advances the action is0. The unit has moved36.52795 units
from the first arrival and85.65766 net from S54109, but remains185.69590 from
the raw request and196.18050 from the sampled adjusted waypoint. No collision,
path-search exit or cancellation cause is sampled. The stopped position and
forest view do not prove a specific obstacle or emulator fault. The requested
useful guard/radio/crossing interaction remains unmet.

The previously observed guard address10a2fbc is927.5993,3001.9844,0 at55250;
the ordinary circle-gap calculation is far above2. This memory address is not
newly matched to a particular visible guard. No fresh close-range target is
established and **no knife order is attempted**. The independent finite
geometry/x87 oracle from0956 is retained unchanged; this task makes no new
x87 contract claim.

C is allowed to settle200 batches before the later checkpoint at **S55451**,
quiet+1, with refreshed query/PNG and normal Quit:

- `original/best-prone-limited-north-approach-with-road-view.wasnap`
- 9,039,654 bytes; SHA-256
  `23d8d5f2696bbea25bd0dbee5fd186ee719289c4cf52fa462a736166c01b81ad`

This recommended state preserves limited northward progress, settled prone
height3.625 and a road view. “Best” means the later retained continuation, not
proved safety, crossing or objective success. Both new containers pass chunk
integrity and independent saved-position reads. They are not restored as a
second original; only inherited S54109 receives this task's full original
restore proof. The sole original totals1342 advances,17 choices and10 decoded,
personally reviewed PNGs.

## Native qualification, closure and recovery

Before the original, the new native fixture proves the dynamic query against
independently read authored PE bytes for two distinct actor/container/action/
vtable/target chains. Actual guest calls exercise both targets. Existing native
checks prove20 nested pairs, cleanup4/12/20, EAX0/1, main/cooperative instances,
argument words and independent counters. A separate numeric session preserves
the16 threshold/second-branch cases without exceeding the16-address cap.
All11 qualified key pairs, four coordinate-family points with left/right
edges, actual dequeue/DispatchMessage, the saved-memory MSG oracle,7-byte
native Buffer splitting before StringDecoder, independent ACK parsing and
atomic review publication pass. Save/refresh/continue/later-save and a fresh
native restore match512MiB, two banks of4410 globals and all19 host digests
before STEP, followed by17 advances and normal Quit. Native success qualifies
the tools; original semantics come from the separate live evidence above.

All four VMs, detached controller and supervisor exit0. Both stdout/stderr EOFs,
gzip finish and fsync precede slot release. Inputs are up, credits0 and the
observable scheduled/pending/cross-thread/renderer queues are empty; button and
guest-post queue counts remain unknown. All100 recorded runtime/controller
PIDs are absent or non-running. Admission takes one weighted slot with a
finite900-second queue; no preemption or bigMemory. Minimum sampled home free
space is8,043,999,232 bytes.

An offline terminal formatter encountered a null target. The first audit also
mistakenly expected the early S collision height to be29; offline-v2 then used
the adjusted-waypoint distance threshold for the distinct raw request. These
failures and scripts remain unchanged. NEW offline-v3 independently separates
the samples and both destinations and passes; no runtime endpoint is retried.

`recovery-command.json` identifies the actual argv, immutable Git/patch/module,
compiler/media recipes and both new snapshot hashes. `owned-inputs.patch.gz`
recovers the task helpers into a NEW fixture directory and rebuilds the authored
PE byte-for-byte using the pinned Git helper. Git stores this note; ignored
logs, media and run inputs stay outside Git. Only this note is committed.
The per-game perf entry is preparation only, CPU/FPS null. No Boat box is
created: ID/state/expiry/create/delete/stop receipt are null. No heavy capture,
WARP, profile, benchmark, Wine, Python, spawn worker, worktree, guest write,
forced call, clock override or public deployment occurs. FrozenLF20320,
protected UT input, foreign WIP and automatic-review rejected actions **and
parts** remain read-only. This task encounters no automatic-review rejection.
