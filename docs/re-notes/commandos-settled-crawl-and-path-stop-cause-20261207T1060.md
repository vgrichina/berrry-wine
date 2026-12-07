# Commandos: settled crawl arrivals and a bounded early-stop observation

Evidence: `scratch/runs/commandos-settled-crawl-and-path-stop-cause-20261207T1060/`.
Original-game inspection and ordinary guest input are Windows 98 emulator
compatibility engineering. Settled crawling works: two ordinary orders reach
new waypoints with height3.625 and current action0. The later order moves
60.2864 world units north and49.9844 east from a clear-snow arrival. This is
local route clearance, **not** a crossing, radio interaction, matched guard
approach or overall mission progress. The assigned full goal remains unmet.
The earlier stop's exact producer and branch/callback execution remain unproved.
No emulator contract defect or production source fix is established.

## Restore and current-action identity

The sole original restores DIRECT1036 S55451,9,039,654 bytes, SHA-256
`23d8d5f2696bbea25bd0dbee5fd186ee719289c4cf52fa462a736166c01b81ad`.
All512MiB, three banks of4410 globals and all19 saved host digests match before
STEP. The unchanged normal module is
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`,
twin `bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`,
layout `fdcc71c454050a29`. The immutable loader recovers177 runtime files from
Git a31ab1f plus retained patches; compiler152/media33 checks pass before
fixtures and after the original. All158 actual original runtime load records
match that closure. Absolute Node24.18.1, batch20000/tick16, no threads,
fixed512MiB and640×480 match the inherited route.

All28 scene/control queries resolve actor109933c +f80 → container98c9ac +14
→ current action → vtable slots+10/+60/+64 anew. No old constant action is
substituted. The initial state is1191.8160,3443.0054, height3.625, action0.
No stance key is used. Retained manual pages10–11 explicitly allow ordinary
movement-pointer crawling; the1036 transition-time unmatched103 is not a
universal crawl refusal. The0956 numeric predicate/oracle is unchanged; no
knife or new geometry/x87 claim is attempted.

## Actual orders and limits of visual grounding

A fresh right-click `(366,360)`, hold20/settle100, preserves settled action0.
The refreshed road-view image then grounds a click `(383,352)`, hold20/settle200.
Its actual103 and waypoint4eb350 request is1223,3212.5696,0. This is230 world
units north of the unit: the camera framing made the image-based “nearby”
choice wrong. The measured result is only1198.5256,3442.7961, a6.71286-unit
move,231.52379 short of the request. This is a retained grounding failure,
not a successful nearby-step or approach claim.

Bottom-edge right-click `(320,479)`, hold20/settle80, scrolls the camera down.
The next click `(373,345)`, hold20/settle180, requests1213,3582.8318; the camera
also moves between the edge-view and delivery. AtS56091 the unit is still
crawling at1203.9153,3503.6182 with currentfabe94, +10=463650, +60=4eb350,
+28=1, +40=1 and +a4=1. After300 more batches it arrives in visible snow:

| State | Position | Actual request/error | Settled state |
|---|---|---|---|
|S56391|1213.15198,3584.18628|1213,3582.83179;1.36299 error|height3.625, action0|
|S56852|1263.13635,3523.89990|1262,3525.27026;1.78022 error|height3.625, action0|

The first successful crawl moves142.14465 units from the early stop, mainly
southward. This is not northward mission progress. Its quiet+1 save is
**S56392**, followed by refreshed query/PNG and40 continuing batches.
With the unit now actually visible and the camera stable, `(422,300)`,
hold20/settle400, gives the second arrival above. That order moves78.31274
units:49.98438 east and60.28638 north. The quiet+1 later checkpoint is
**S56853**. Net from inherited S55451 is107.84485 units, including80.89453
southward in world y; neither distance nor a “best” filename means objective
success or safety.

Both successful orders have actual nested helper42b370/actor55b5c0/
waypoint4eb350 entries and paired returns. At actor entry the current action
is0, and the newly used movement object isfabe94. The waypoint return's
actual +40 is1 for both arrivals, compared with0 for the early stopped order.
This distinguishes the sampled path modes without calling their EAX values
acceptance or failure. Position and error establish the two arrivals.

## What the early stop actually establishes

The first observer epoch records12 actual block/call tuples, four complete
pairs, zero pending pairs and no record/address cap. At selectedfabe94,
unit+1c=98c68c, actual4eb02a/4eb051 samples show +2c flags0x10 and later0x12,
+40=0, +a4=0, +160=2, +164=0. The unit later has action0. There are no actual
samples at the configured completion-bit0x20 boundaries4eb179/4eb188.
This limited coverage is not absence proof for all unobserved execution.

Read-only PE inspection identifies the bit2 check immediately after4eb051.
It also maps commandF3 to4eaed5, which ORs2 into action+2c when +40=0;
command158 ORs0x10. The live vtable5db630 maps+54 to463780. These are **static
contracts**, not proof that this original executed F3,4eaed5,4eb058,463780
or their stores. Static byte identity is not execution evidence. A subsequent
qualified epoch includes those boundaries, but its two new ordinary paths
arrive. Its32 records form16 complete pairs with zero pending,12 addresses,
no cap, actual base-handler commands103/157/F2/F1 and no sampled F3/bit2
boundary. This does not retroactively complete the early stop's missing trace.

Therefore this run does not label the earlier stop arrival, stance, obstacle,
reachability, cancellation, guest-state error or API failure. Future work
should begin with the visible-unit S56853 and the static F3/bit2 sites already
identified, keeping the camera stable and collecting any new stop's actual
producer arguments and branch/callback/stores. Do not replay a stance loop,
reuse a closed endpoint or change the emulator from game intuition.

## Checkpoints and recovery

- `attempt-v2/original/first-settled-crawl-arrival-in-clear-snow.wasnap`:
  S56392,9,014,406 bytes, SHA-256
  `daac3f4535a1262c3bb606f7c9242917ca6c9b9055cda7eddde68843be85351b`.
- `attempt-v2/original/best-visible-prone-northeast-snow-edge-arrival.wasnap`:
  S56853,9,037,799 bytes, SHA-256
  `10d41f767252898a8784471bae9c0b9c882916a84bbdcf93ea45e6abff1b269b`.

Both containers pass chunk integrity and independent saved-memory position,
height3.625 and dynamically resolved current-action0 checks. They are not
restored as a second original. Only inherited S55451 receives the full actual
original restore proof in this task. `recovery-command.json` retains argv,
module/runtime/compiler/media recipes and snapshot hashes. The owned-input
patch reconstructs task helpers in a NEW directory; both authored PEs rebuild
byte-for-byte with the pinned Git helper. `prepare.cjs` records historical
generation, not an instruction to apply its transformations twice.

## Native qualification, failure and closure

The initial native call-chain/input fixture and completion-boundary fixture
pass. The separate numeric process then exits1 with named-event authority
ETIMEDOUT, explicitly UNKNOWN, before any original. Its process scope closes;
its two gzip streams are completed/fsynced/decoded and its slot is released.
The failure and closed endpoints remain unchanged. No timeout override,
production fix or automatic-review workaround is used.

NEW `attempt-v2/` uses a newly authored fixture and fresh process scopes.
Before the sole original it passes four native sessions: two independent
live actor/container/action/vtable chains;20 nested pairs and independent
main/cooperative guest counters; six actual boundary records with counters2/2
and copied flags1/32/0;16 numeric cases in a separate count session; all11
key pairs, left/right coordinate-family edges and actual MSG dequeue/dispatch;
7-byte Buffer splitting before StringDecoder with independent ACK comparison;
atomic reader ignoring incomplete publications; PNG decode; save/refresh/
continue/later-save; and full512MiB, two banks of4410 globals/all19 host
digests before STEP on a fresh native restore. The exact observer mode is
synchronous native count block-entry sampling; it is not an interior-store
observer. No session exceeds16 address slots.

The sole original uses1402 advances,14 choices and10 decoded, personally
reviewed PNGs, then normal Quit. All seven successful VMs exit0; the one
UNKNOWN numeric VM exits1. Both output EOFs, gzip finish and fsync precede
each slot release. Inputs are up and credits0; scheduled/pending/cross-thread/
renderer counts are0. Button and guest-post queue counts remain unknown.
Both detached controller scopes end; all238 recorded PIDs are absent or
non-running. Each admission is one weighted slot, finite900-second queue,
no preemption; minimum sampled /home free space is7,724,044,288 bytes.

Only this new note is committed. The per-game perf entry is preparation only,
CPU/FPS null. Box ID/state/expiry/create/delete times and stop receipt are null:
no Boat box was created. No heavy capture/profile/WARP/bench, Wine, Python,
worker spawn, worktree, guest write, forced call, public deployment or clock
override occurs. FrozenLF20320/UT input, RF0948 rejected actions **and parts**,
foreign WIP and historical failures remain unchanged. No automatic-review
rejection occurs in this task.
