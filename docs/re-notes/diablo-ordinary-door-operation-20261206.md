# Diablo door89: ordinary opening and corridor threshold

Run `scratch/runs/diablo-ordinary-door-operation-20261206T030940/` used
ordinary input for Windows 98 emulator compatibility engineering. Selected
guest reads explained movement, collision and object interaction inside the
emulator. No maintained emulator change was warranted.

The single normal S5333 restore used the previous south-door run's
`resume-exact.json` argv unchanged. Snapshot SHA-256 was
`553b5a52527557486318a372319100d8e1249e958379db2cfc6846388bd04d05`.
Every byte of 512 MiB and all 4,411 saved globals in each of three instances
matched; the loader verified 19 host parts. Live player/camera were (72,60),
door89 type2/anchor(73,62)/state0/selection3, and sarcophagus107 selection0.
The earlier six-step route and native `0x430387`/`0x42f348` operation evidence
were reused; no room census or fresh disassembly was performed.

Fresh hover at screen (288,192) selected door89 at cursor (73,62), with no
monster selection. Local floor (72,61) and (73,61) remained clear. This
intentional object selection is the expected diagonal priority, not a
floor-hover failure. One balanced click, held twenty batches and settled
sixty, approached to (73,61) and opened the door. At S5418 door89 was
state1/selection2; its tile changed from solid piece46 to passable piece395.
The reviewed `game2/choice-1.png` shows the open doorway. Discrete state and
image observations establish opening; they do not characterize every frame
of its animation.

After re-grounding at (73,61), screen (256,208) hovered floor (73,63), with
no selected object or monster. Both that destination and intervening door
tile (73,62) were passable and unoccupied by monsters or players. A second
balanced twenty-batch click with sixty settle batches moved the player
onto the doorway at (73,62), S5503. The corridor beyond became visible,
with creatures approaching the player in the reviewed
`game2/02-corridor-passage.png`. The target (73,63), previously empty, now
had monster occupancy44; (74,63) had occupancy45. Those occupancy values
are not independently resolved monster identities. The door remained
passable piece395/selection2, with state2 while the player occupied it.
This establishes entry into the opened threshold, not safe arrival at
(73,63) or passage beyond the creatures. No attack, damage or victory is
claimed. No further movement or combat input was sent.

Both mouse-down and mouse-up edges for both clicks were consumed and entered
DispatchMessage; exact batches, coordinates and raw MSG values are retained
in `mouse-edges.json` and the immutable command logs. The bounded legacy
action query is retained, but its `mode` label at `0x60b800` is not a
validated player-mode interpretation: it changed from 0 to 89 after the
door operation. It must not be used to diagnose an interpreter or movement
defect. Position/future, live tile occupancy and captures support the
movement conclusions above.

One useful normal checkpoint saved at **S5504**, with DONE confirmed before
ordinary quit: `game2/open-door-corridor.wasnap`, 22,716,093 bytes, SHA-256
`ee0d2910a5944cba94c4234b20487b722c01b7e6bf89b3f2f3e2d1d41f55b80a`.
All 23 container chunks/trailer, 19 host parts, three instances and 4,411
globals per instance verified offline. There was no second live restore.
Recovery uses this run's `resume-exact.json`, explicit
`/home/user/.nvm/versions/node/v24.18.1/bin/node`, referenced module
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`,
original registered media, matching compiler/runtime inputs and one weighted
slot. The checkpoint is at an occupied encounter threshold; subsequent
actions require fresh live grounding.

Before original transport, a harmless fixture qualified every concrete
read-query syntax and binding, numeric VK39, balanced mouse consumption and
dispatch, read-only `action:snapshot`, queued-save DONE, PNG, max-five-total
advance jobs and ordinary quit. Weighted admission and readiness preceded
request timers. The same final 236 pins covered all actual fixture/original
loads (137/141 files), including MIDI; all 153 compiler inputs, module facts,
four media identities, Node SHA and zstd round trip matched. Postflight found
no drift. Evidence contains exact Git identity and relevant binary patches;
module and media remain referenced in place.

Original totals were two choices, 171 advances and 72 matching immutable
atomic request/reply jobs, each advancing at most five total batches. Both
scopes quit ordinarily with exit0, both streams at EOF and all six runtime
PIDs absent. The owned board watcher stopped and slot1 released. Sampled
/home free space stayed above 3,225,989,120 bytes. Historical UNKNOWN223 and
closed endpoints were untouched. No UNKNOWN, resend, second original,
forced guest method, memory patch, worker, WARP, benchmark, box, full dump or
module/media copy occurred. Box ID/state/expiry/stop receipt are null.
`result.json` is written last after cleanup and publication.
