# Return Fire: controlled vehicle and stationary movement, RF0632

Run: `scratch/runs/return-fire-controlled-vehicle-movement-cause-20261207T0632/`.
Windows 98 emulator compatibility engineering using the original manual,
read-only original-game inspection, and ordinary emulated input. No source fix.

**Partial outcome:** the same controlled tank demonstrably travels and remains at
its new world position after release. Two earned travel checkpoints are retained.
No identified enemy, flag, full bunker map or mission objective was reached.
The original scope closed normally at S633, 403 advances, 16 input choices and
8 reviewed PNGs. Do not reopen its endpoints or repeat a blind movement sweep.

## Identity and consumed controls

Read RF0608's published note, result, recovery recipe and actual argument vector,
RF0580's note, and the retained original `RFIRE.HLP` (full decoded manual in
RF0580). Field controls are H ground fire, J air fire, K switch/drop/center,
WASD movement and QE turret/bank. Full map access requires the bunker. Returning
requires driving over its center until the bunker light illuminates, then firing.

Read-only disassembly of the staged original `DEMO.EXE` establishes:

| Guest VA | Meaning and evidence |
| --- | --- |
| `0x45f810` | Active player-0 field object; creation `0x4052f8` stores it and the matching generation at `0x45f800`. |
| `0x434124` | This object's address in all observed states; generation `0x402`, player index 0. |
| object `+0x40/+0x44/+0x48` | World x/y/z. `0x41dc00` adds movement here, checks collisions, and restores the old position on rejection. These are separate from the camera. |
| object `+0x60` | Vehicle parameters, here `0x42f280`; its definition pointer is `0x465618`, type 0 (the visible tank). |
| object `+0x18` | Input consumer, `0x41e2c0` in the inherited and both earned snapshots: vehicle-relative forward/back/turn. The separate screen-direction converter starts at `0x41e3b0`. |
| `0x431590` | Guest's 256-byte `GetKeyboardState` buffer, populated by `0x4268e0`. |
| `0x43406c` | Pointer to the current encoded control word, here `0x434080`; `0x41e880` stores it and increments `0x434070`. |
| params `+8` | Actual consumed vehicle control word, stored after calling the object's input consumer at `0x40570c`. |
| params `+0xc` | Vehicle-specific callback, here `0x406ff0`, a turret-state callback. The observer calls this field `mode`; it is **not** a universal bunker/pause/selection mode. |
| `0x456fc8/0x456fcc` | Camera coordinates; never used as vehicle-travel proof. |

`0x4261a0` maps the keyboard high bits to W=`0x40000000`,
S=`0x80000000`, A=`0x10000000`, D=`0x20000000`. The converter at
`0x41e2c0` produces forward bit 2, reverse bit 4, left bit `0x10`, right bit 8.
Held W actually produced keyboard byte 128, control word `0x4000ff00`, and
consumed word `0xff000002`. S produced `0x8000ff00` and `0xff000004`.
Released samples returned to zero physical keys/control word and consumed word 1.
Pause was zero; the input sample counter and default service clock advanced.
Turning changed the tank's heading. This was field control, not a bunker chooser,
paused scene or merely a camera command.

The exploratory offline dump's `players` field was an early name for render
buffers at `0x446cc0`; those are not player objects and are not evidence of travel.
Likewise its `bunkerEntity` observer label is only player `+0x28`, not a validated
bunker-entry status flag. No conclusions depend on that label.

## What the original established

Initial S230 world position was `(99614720,148543768,0)` in 16.16 units,
about `(1520,2266.598,0)`. Heading was `3571712`, speed zero.

* W60: S290 position stayed exact, consumed forward was present, speed was
  signed **-17203**, and flags gained `0x04000000`. Release at S295 restored
  speed zero and the camera returned; the vehicle remained at its original point.
* A15 changed heading to `622592`. W80 then moved that same generation to
  `(108231865,141471954,0)`, about `(1651.487,2158.691,0)`, and it stayed there
  after release at S400. This is roughly 170 world units of displacement.
* The first useful travel state was requested immediately and saved at S401.
  The run continued from it. H15 then W100 at the obstructed heading produced
  no additional world change; the same signed negative quarter-speed recurred.
* A5/W20 moved the tank again to `(100221313,145753662,0)`. Later short,
  measured turns and forward/reverse inputs approached the visible home bunker.
  W4 showed positive speed 82574 with position changing. Released coordinates
  remained changed. H attempts did not establish bunker entry.
* Last S633 position was `(100428966,139007597,0)`, about
  `(1532.424,2121.088,0)`, heading `3833856`, speed zero, type 0, same generation.
  No further input was admitted after choice 16.

The static collision path explains the observed signature: `0x41dc00` tentatively
moves and restores position if `0x41d3f0` rejects it; `0x4058a8` negates speed
and shifts it right by two, then marks `0x04000000`. The measured -17203 is
exactly `-68812/4`. Travel after turning is strong evidence for an obstruction
response rather than lost key input or a generally broken movement API.

**Remaining causal gap:** the observer did not sample the exact collision return
or collider/terrain identity at the rejected move. Thus collision rollback is a
strong, specific inference, not an instruction-level proof of which obstacle was
hit. RF0608's historical S450 stationary episodes had no world-state samples;
their individual cause remains unproved. No emulator defect was established and
no input, timing, rendering or interpreter source was changed.

## Earned checkpoints and recovery

| File | Batch | Bytes | SHA-256 |
| --- | ---: | ---: | --- |
| `first-objective.wasnap` | 401 | 1614327 | `4f5d87d5f3c45ba14d9c8a190d5ed5153784687bc28595275481ac8c739d1aa5` |
| `continued.wasnap` | 628 | 1608548 | `eeb6749506b070c0e18e4342fd55c1c4922a65328b244f5803c34cd1d4b14a0e` |

The first filename denotes the requested checkpoint slot; it proves travel,
**not** an enemy/objective encounter. Both saves completed on the first quiet
advance within the +40 bound, and both were followed by further execution.
The later save is near the visible home bunker. Its next bunker interaction has
not been tested. Do not assume J opens the full map from this state.

Use the run's `RECOVERY.txt`, `recover.cjs --check`, `checkpoints.json` and
`original-args.json`. The recovery command is read-only and opens no emulator.
A future authorized run needs a fresh controller directory, full native
qualification and one weighted slot; resume a retained useful checkpoint rather
than replaying navigation. Never reuse this run's request files or launcher.

Exactly one original restore used RF0580 `continued.wasnap` S230, 1613540 bytes,
SHA `3b9d58be3b4cafaf3f38971b4dbe7fcf2eadbcaba0320521215ca09e9b0e6b4c`.
Before the first request/step: full 512 MiB, one instance, all 4417 globals and
all 19 host parts matched. Exact RF0560 module SHA
`4b896e8c74d34a0c29f63b1af32bdf8508caecbcfddcdabe02e48ff1a8ea2d86`;
immutable in-memory Git `ca763b6e73c18972e1b9a260c61f31aa08a3e84f` plus RF0560
retained diff runtime, 296 prepared records, 136 actual loads checked. Node
`/opt/actions-runner/externals/node24/bin/node` v24.22.1, seed560, batch100000,
640x480, default service clock. All58 staged payload checks passed; registered
partial install and shared Perf0596 `test/run.js` remained untouched.

## Qualification and closure

The new actual native fixture used the **same addresses and serialized observer**,
with independently authored native object coordinates, type and callback values.
W changed its x by 65536 per native oracle count; y and z matched constants,
held keyboard high bit/control word were observed, and release cleared them.
All 15 key pairs and seven samples of the bounded coordinate family had actual
matching Dequeue+Dispatch tuples. Four serialized queries, short/long settles,
8 PNG paths (CRC-decoded 640x480, <4MiB), ACK8192, save/continue/later save and
normal quit passed. Atomic handoff exercised temp write/fsync/rename/directory
fsync, ignored incomplete partial data and one final consume.

**Qualification limitation:** partial stdout assembly was checked with an offline
child replaying the actual native observer ACK in seven-character pieces. Actual
native-child stdout fragmentation was not explicitly forced or recorded. This
falls short of the requested native transport qualification; it must not be
silently promoted to a full native PASS. No retrospective rerun or extra original
was performed. The fixture's mode oracle was a known callback constant, not a
simulated complete Return Fire mode machine.

The detached controller survived foreground returns. Native fixture and original
quit normally; controller and outer supervisor exited zero. Both output streams
reached EOF, gzip finish and fsync. Final inputs were up, queue zero, owned
processes were joined through the supervisors and sampled recorded PIDs were no
longer running; one slot was released. Discovery uses process groups/pdeathsig
and sampled PIDs, not a kernel fork census. Minimum observed free home space was
9839030272 bytes. No Boat box: ID/state/expiry/create/delete/stop receipt null.
CPU/FPS null: no valid performance measurement was taken on this shared box.
No Wine, Python, workers, worktrees, guest state writes, forced game calls,
clock override, heavy capture, profiling, WARP or benchmark. Protected rejected
actions and parts, LF20320 frozen producers, foreign WIP and old failures remain
unchanged. Only this uniquely named note is committed.

Offline evidence packaging initially failed on missing terminal LF reconstruction,
then on a correction-directory relative import. Both failures are retained in
`offline-pack-v1/failure.json` and `offline-pack-v2/failure.json`; the separate
v3 correction also failed because it matched a newline marker inside source text.
The v3 failure is retained separately; v4 uses exact diff-marker lines and checks
reconstruction without opening a runtime or contacting any endpoint.
