# Diablo S4972 south-door approach: floor hover selects door89

Run `scratch/runs/diablo-grounded-south-door-opening-20261206T024755/`
performed Windows 98 emulator compatibility engineering. Original guest reads
were limited to movement, collision, camera and the selected game objects.
It reused the retained six-step route without repeating the reachability census.
No maintained emulator change was made.

One strict normal restore used the sarcophagus-opening run's
`resume-exact.json` argv unchanged, including all fingerprinted arguments.
Snapshot SHA-256 remained
`cf04f1c2819c72710fdc38a1f279b531271fa8fbf888b09483df67addf46d5a4`.
Immediately after restore, every byte of 512 MiB and all 4,411 saved globals
in each of three instances matched; the loader verified 19 host parts.
The initial live observation confirmed player/camera (71,57), zero scroll,
closed panels, full-size view, door89 type2/anchor(73,62)/state0/selection3,
and already-open sarcophagus107 selection0.

Each destination was freshly projected, hovered and checked for live floor
solidity and occupancy before clicking. First screen (288,192) passed those
guards and reached (71,58). A second click toward (71,59), held five batches
and settled forty, did not move. Both edges were consumed and entered
DispatchMessage; subsequent read-only state showed mode0 and position/future
(71,58). A third helper invocation failed its starting-position assertion
before any further input. These local assertion failures were acknowledged
operations, not UNKNOWN transport outcomes.

A newly grounded decision for the same clear adjacent destination used the
previously established twenty-batch hold and sixty-batch settle. It reached
(71,59). Two further grounded clicks reached (71,60) and (72,60). This
does not establish why the earlier shorter click failed. Five balanced clicks
total were delivered; four distinct route steps were completed.

**Blocker at S5332:** from (72,60), raw floor screen (288,192) intended for
(72,61) instead produces cursor (73,62), selected object89. The personally
inspected final capture highlights the doorway and says **CLOSED DOOR**.
The guard stopped before another mouse-down. The retained original cursor
listing at `0x406dd8..0x406e8f` explains the diagonal selection: occupancy at
(rawX+1,rawY+1) with selection at least2 overrides the floor cursor.
This is the same native selection priority previously found for the
sarcophagus. No collision/pathfinding defect or input fix is established.
The prescribed (72,61) and (73,61) approach was not completed; door89 was
not clicked or opened, and no new corridor, encounter or damage was observed.

One useful **normal S5333 checkpoint** preserves player/camera (72,60),
closed door89 and opened sarcophagus107. It saved one batch after queueing;
status confirmed completion before quit. File `game2/south-door.wasnap`
has 22,459,056 bytes and SHA-256
`553b5a52527557486318a372319100d8e1249e958379db2cfc6846388bd04d05`.
All 23 container chunks/trailer, 19 decoded host parts, three instances and
4,411 globals per instance verified offline. There was no second live restore.
Despite its filename, this checkpoint does **not** contain an opened door.

Recovery: use this run's `resume-exact.json` unchanged, with the explicit
`/home/user/.nvm/versions/node/v24.18.1/bin/node`, referenced module
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`,
original registered media and matching compiler/runtime inputs. It records
the absolute snapshot path, exact argv, execution fingerprint and source
recovery references. Recheck executable SHA/zstd, module facts and pins;
use native supervision, the disk floor and one weighted emulator slot.
Future ordinary approach needs a valid floor hover or an explicitly revised
route; saved passability alone does not establish a clickable destination.

Before original transport, the harmless fixture qualified numeric VK39,
balanced mouse consumption/DispatchMessage entry, eval, PNG, read-only
`action:snapshot`, queued save/status completion, max-five-total advances and
ordinary quit. A local fixture-driver assertion incorrectly expected
`status.saves`; the returned status is an array. Its retained completed ACK
was checked directly before ordinary quit; no failed transport was repeated.
The same final 234 pins covered all actual fixture/original loads (137/141
files), including MIDI; all 153 compiler inputs, four media identities,
Node24 executable SHA and zstd round trip passed. Postflight found no drift.

Original totals: five gameplay clicks, 361 advances, 123 immutable atomic
request/reply jobs, each at most five total advances. Both scopes quit
ordinarily with exit0, both streams at EOF and all six runtime PIDs absent.
The owned board watcher stopped and slot released. Sampled /home free space
stayed above 3,442,524,160 bytes. Historical UNKNOWN223 and all closed
endpoints were untouched. No workers, WARP, benchmarks, boxes, full dumps,
module/media copies, guest patches or forced guest methods were used.
Box ID/state/expiry/stop receipt are null. Evidence and cleanup are retained
in the run, with `result.json` published last.
