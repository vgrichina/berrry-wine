# Return Fire: earned bunker return and full map, RF0648

Run: `scratch/runs/return-fire-bunker-entry-and-mission-objective-20261207T0648/`.
Windows 98 emulator compatibility engineering through read-only original-game
inspection and ordinary emulated input. No emulator defect or source fix.

**Goal achieved:** the inherited tank returned through the home bunker, the
underground chooser appeared, and J opened the full map. After reviewing it,
ordinary A selected the helicopter and K opened its information artwork for
later reconnaissance. No identified enemy, flag, combat or flight is claimed.
The original used 98 advances, 10 choices and eight reviewed PNGs, then quit
normally at S726. Inherited travel has no new objective credit.

## Measured approach and actual entry

Read RF0632's note, recovery recipe, checkpoints and actual arguments, RF0580's
decoded original manual, and the game/input/snapshot/performance docs. The
manual requires driving over the home bunker until its light illuminates and
pressing a fire key. H is ground fire, J is the map inside the bunker, and K
opens vehicle information there. Full-map access requires returning inside.

The actual S628 image showed the tank beside the visible hatch. The read-only
observer reported the same type-0 tank `0x434124`, generation `0x402`, at
`(1532.4244,2121.0876,0)` world units, heading 58.5/64 turn, stopped, unpaused,
with keys released. Its turret callback `0x406ff0` is not a universal mode;
player `+0x28` was not used as a bunker-status flag.

Short measured A3 then D1 produced heading 43.5. W1 and release moved the
same tank to `(1496.7027,2140.1811,0)`, visibly left of the hatch. Narrow
read-only static inspection then identified the game's actual entry path:

* `0x405a16` requires no position/heading motion in that update.
* `0x405a20` compares the current tile's low seven bits with player `+0x2c`.
* `0x405a30..0x405a6c` checks the integer low-five-bit x/y offsets from the
  tile center against definition `+0x254`. The saved tank definition has a
  four-unit tolerance. The retained home list locates the center at
  `(1520,2128)` and its tile at `0x44f1dc`, low-seven-bit value `0x5a`.
* `0x405a6e` tests consumed fire bits; the ordinary tank return calls
  `0x40d760`. No game call was forced and no guest state was written.

Grounded S2 at the measured heading stopped at
`(1517.8683,2128.8679,0)`, within that center window. Reviewed image 3 shows
the tank over the hatch. H1 removed the active field vehicle at S656; image 4
at S661 shows the enlarged hatch transition. The first earned save completed
at S662, immediately on the next quiet advance. The run continued: image 5
at S682 shows the underground four-vehicle chooser; J1 opened the full map,
reviewed in image 6 at S688.

The map's small markers did not reliably identify an enemy or flag. J closed
the overlay. An A1 hold had no held-key sample and did not establish selection;
the later A5 was actually sampled. K5 opened the helicopter information screen
with helicopter artwork and weapon rows, reviewed in image 8 at S720. No
movement-mode toggle or launch followed. The later save at S721 retains that
useful bunker state. Fresh queries after saving confirmed released inputs;
the run advanced five more batches and quit normally. Eight PNGs was the cap.

## Earned checkpoints and recovery

| File under `native-v1/` | Batch | Bytes | SHA-256 |
| --- | ---: | ---: | --- |
| `first-objective.wasnap` | 662 | 1584767 | `d3abf6c82f443765d4fb88c64fa4f9550137e0eaf5b147743b61bc76460b636b` |
| `continued.wasnap` | 721 | 1618813 | `a9491e86adf2e6d9173fea98be246cacf66328a2f9b41227661885cfb4c475c1` |

Both containers and their saved memory were decoded without another restore.
Both have 19 host parts, no active field vehicle and pause zero. Both saves
were followed by further execution. Prefer S721 for separately authorized
future work; it is the helicopter information screen inside the bunker. Close
information with ordinary K, review the chooser, then review any deployment
before choosing a measured reconnaissance route. Enemy/flag identity remains
unestablished. Do not reuse this run's closed endpoints or launcher.

`RECOVERY.txt`, `recover.cjs --check`, `checkpoints.json` and
`native-v1/original-args.json` provide concrete recovery. They retain Git and
binary-diff reconstruction, the exact task inputs as a verified new-files
patch, byte-identical fixture rebuilding, and references to existing media.
No source-tree or media archive was made.

Exactly one original restore used RF0632 `continued.wasnap` S628, 1608548 bytes,
SHA `eeb6749506b070c0e18e4342fd55c1c4922a65328b244f5803c34cd1d4b14a0e`.
Before stepping, full 512 MiB memory, one instance, all 4417 globals and all 19
host digests matched, including an independent comparison with saved DIGS.
Exact RF0560 module SHA
`4b896e8c74d34a0c29f63b1af32bdf8508caecbcfddcdabe02e48ff1a8ea2d86`;
immutable in-memory Git `ca763b6e73c18972e1b9a260c61f31aa08a3e84f` plus retained
diffs, 296 runtime records, 136 actual original loads. Node
`/opt/actions-runner/externals/node24/bin/node` v24.22.1, seed560, batch100000,
640x480, default service clock. All58 payload checks were recovered. Shared
Perf0596 `test/run.js`, registered partial media and foreign WIP stayed read-only.

## Native qualification and closure

A fresh actual native fixture used the same serialized queries and addresses,
with independent known world, heading, generation, type and callback values.
Native W/S oracle counts checked displacement; held and released keyboard and
control-word samples matched. All 15 key pairs and the bounded coordinate
family had exact actual Dequeue+Dispatch tuples. Four queries, short/long
settles, eight CRC-decoded 640x480 PNG paths below 4 MiB, ACK8192,
TEMP/fsync/rename/directory-fsync, ignored partial handoff, final consume once,
quiet save/continue/later save and normal quit passed before the sole original.

This task closed RF0632's stated transport gap prospectively: the **actual
fresh native child's Buffer bytes** were deliberately split into seven-byte
pieces before the existing StringDecoder. An independent raw-byte line parser
matched all 157 ACK IDs and values, including normal quit. This was not an
offline replay or a retrospective upgrade of RF0632's evidence. Its historical
qualification limitation and all older failures remain unchanged.

The detached controller survived foreground returns. Both VMs and the outer
supervisor exited zero; stdout and stderr reached actual EOF, gzip finish and
fsync. Forty recorded lifecycle PIDs were no longer running, using sampled
process discovery plus process-group/pdeathsig supervision, not a kernel fork
census. Final inputs were up, queue zero, and the one weighted slot was released
after a finite900 queue. Minimum observed free home space was 9705005056 bytes.
CPU/FPS null: no valid performance measurement. No Boat box: ID, state, expiry,
create/delete times and stop receipt null.

Only this unique note is published. No source fix, Wine, Python, workers,
worktrees, guest writes, forced calls, clock override, heavy capture, profiling,
WARP, benchmark or public deployment. LF20320 frozen producers, rejected
actions **and parts**, foreign WIP and historical failures remain read-only.
