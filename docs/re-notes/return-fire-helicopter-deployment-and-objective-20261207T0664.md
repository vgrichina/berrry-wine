# Return Fire: helicopter deployment and identified flag-building approach

Run: `scratch/runs/return-fire-helicopter-deployment-and-objective-20261207T0664/`.
Windows 98 emulator compatibility engineering through ordinary guest input and
read-only original-game inspection. No emulator defect or source fix.

**New progress:** deployed the helicopter through the bunker controls, flew the
same controlled vehicle to the source-identified enemy flag building, and made
bounded ground-fire attempts. The building remains visible. Damage, destruction,
flag exposure, retrieval and mission completion are **not proved**.

## Deployment and controlled flight

Read RF0648's note, recovery, checkpoints and actual arguments, the original
manual decoded by RF0580, RF0632's movement diagnosis, and the game/input,
snapshot/performance/evidence docs. The starting S721 helicopter INFO state
had no active field vehicle. Ordinary K5 closed information; personally reviewed
image 1 shows the underground chooser with the helicopter selected. H5 and
20 further advances produced the visible deployed helicopter in image 2.
The observer independently reported type 3, generation `0xd402`, object
`0x434124`, altitude 30. The first earned save completed at S762, on the next
quiet advance, and actual execution continued. Deployment then settled at
altitude 50. This is new flight evidence; the inherited tank/chooser/map gets
no new objective credit.

The same object and generation moved under measured WASD inputs. A3/W5 first
moved southeast to approximately `(1695.19,2203.82,50)` at S800, personally
reviewed in image 3. A30 and released settling turned it north. W8 moved it to
`(1771.69,1940.30,50)` at S858; image 4 shows the northern road and target.
A3/W3 reached approximately `(1778.84,1868.93,50)` at S874; image 5 shows the
helicopter directly south of the identified building. These are controlled
vehicle coordinates, not camera movement. Helicopter turning has release
inertia; a long turn changed heading further during its five-batch settle.

H8 then H20 after a short W2 approach produced images 6–7. Ordinary K5 switched
weapons, followed by H20 and ten advances; image 8 still shows the building.
Consumed input words and held/released keys were observed. Neither the images
nor ammunition/control changes establish successful target damage. The final
view has a red dashboard indicator; its meaning is not independently established.
No additional visual choice followed the eight-image cap.

## Objective identity from original data

RF1745's original-data notes identify the loader table and flag callback chain.
This task independently reread the retained original PE/WRL bytes and the
actual S721 saved map. Comparing all 16,384 low-seven-bit terrain entries
against the original loader table gives A1 **1 mismatch**, B1 1,471, B2 6,353,
A2 11,722. This identifies the retained world as A1 without assigning identities
to ambiguous colored map markers.

Original A1 tile `(55,56)` is 220. Its actual four-byte loader entry at
`0x464960 + 220*4` is `[0,22,1,2]`: building record 22, owner 1, flag-registration
callback 2. Record `0x463578 + 22*56 + 4` points to the original string
`BNO_FLAG` at `0x4650f8`. Its world center is `(1776,1808)`, northeast of home
`(1520,2128)`. This source identity plus the measured approach locates the
visible road-end building. It does not prove that a flag has been exposed.
`target-inspection.json` retains the exact fit and original world hashes.

The first offline inspection failed translating the record's leading numeric
ID as a string pointer. Its original script and failure record remain unchanged.
The correction lives in **new `offline-v2/`**, reads the actual pointer at +4,
and passes without opening a runtime or contacting any closed endpoint.

## Earned checkpoints and recovery

| File under `native-v1/` | Batch | Bytes | SHA-256 |
| --- | ---: | ---: | --- |
| `first-objective.wasnap` | 762 | 1635825 | `e6e0255aea0dfa2cb11d9b11f4e4745cb4a2d476f123270e5807046387d3bf8f` |
| `continued.wasnap` | 975 | 1639069 | `0ec270274c43ee1f169bc6ca4102e883d1a020fc23ba4e371042d6eda0762793` |

Both decoded containers have 19 host parts, the same active helicopter and
pause zero. Both saves were refreshed and followed by actual execution.
Prefer S975 for future separately authorized work: helicopter at
`(1767.5055,1871.6125,50)`, heading `1.95346/64` turn, near the flag building.
Review a fresh view and weapon/fuel/status before further ordinary input.
No target destruction or exposed-flag recovery is inherited from this save.
The run continued five more batches and quit normally at S980.

`RECOVERY.txt`, `recover.cjs --check`, `checkpoints.json` and
`native-v1/original-args.json` preserve concrete recovery from Git plus diffs,
the retained immutable runtime closure and a verified owned-new-files patch.
No source-tree/media copy was made. Never reuse this run's closed endpoints.

Exactly one original loaded DIRECT0648 S721, 1618813 bytes, SHA
`a9491e86adf2e6d9173fea98be246cacf66328a2f9b41227661885cfb4c475c1`.
Exact module `4b896e8c74d34a0c29f63b1af32bdf8508caecbcfddcdabe02e48ff1a8ea2d86`;
immutable in-memory Git `ca763b6e73c18972e1b9a260c61f31aa08a3e84f` plus retained
diffs and runtime closure. Absolute Node24 v24.22.1, seed560, batch100000,
640x480, default service clock. Full 512 MiB, one instance, all 4417 globals
and **all 19 saved DIGS values matched before stepping**. Shared Perf0596
`test/run.js`, original media, foreign WIP and frozen LF20320 producers stayed
read-only.

## Qualification and closure

The fresh actual native fixture passed all four serialized queries, independent
world/heading/type/generation/callback and W/S displacement oracles, all 15 key
pairs and coordinate FAMILY at Dequeue/Dispatch, eight CRC-decoded 640x480 PNGs
below 4 MiB, ACK8192, atomic TEMP/fsync/rename/directory-fsync, ignored partial
handoff and consume-final-once, save/continue/later save/normal quit. Actual
native child Buffer bytes were deliberately split seven bytes **before decoder**;
an independent raw-byte parser matched all 157 ACK IDs and values.

A separate fresh native fixture restore qualified the added BEFORESTEP DIGS
comparison on actual memory/globals/host state, then stepped and refreshed all
queries before normal quit. Native qualification and personal fixture review
preceded the sole original. Earlier RF0632 transport limits and all historical
failures remain unchanged.

Three VMs, detached controller and outer supervisor exited zero. Both streams
reached actual EOF, gzip finish and fsync. All 68 recorded runtime lifecycle PIDs
were no longer running, using sampled discovery plus process-group/pdeathsig,
not a kernel fork census. Inputs were up, queue zero. One weighted slot was
released after finite900 admission; minimum observed free home space was
9,499,918,336 bytes. The original used 259 advances, 13 choices, eight reviewed
PNGs. CPU/FPS null; no valid performance measurement. No Boat box: ID, state,
expiry, create/delete times and stop receipt null.

Only this unique note is published. No source fix/build, Wine, Python, workers,
worktrees, guest writes, forced calls, clock override, heavy capture, profiling,
WARP, benchmarks or deployment. Rejected actions **and parts** remain protected.
The unique per-game perf entry is
`scratch/perf-suite/return_fire_demo/helicopter-deployment-and-objective-20261207T0664.json`.
