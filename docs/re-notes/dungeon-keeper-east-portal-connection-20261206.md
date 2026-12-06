# Dungeon Keeper: eastern Portal approach — 2026-12-06

**Portal progression remains UNKNOWN: an incoming supervisor SIGTERM ended the
single allowed original at batch1164, before any new Portal-wall designation.**
The task successfully restored the six-tile checkpoint and automatically
recovered the predecessor's ordinary four-placement/two-wall-dig route, ending
with ten tiles, gold4500 and the instruction to tunnel east to the Portal.
This is Windows98 emulator rendering/input compatibility work for the original
guest. No guest patch, objective override or emulator fix was made.

Evidence: `scratch/runs/dungeon-keeper-east-portal-connection-20261206T001920/`.
All nine retained PNGs were personally inspected. `ordinary/commands.jsonl`
and compressed transaction records retain every acknowledged ordinary control.

## Restore and recovered room

The sole original restored normal quiet S567 from
`dungeon-keeper-three-by-three-treasure-room-20261206T000108/ordinary/six-room.wasnap`,
SHA256 `dca4f5b4c33e9cee06b20a3a2255915a23c3cfc7f35c131f6034386af37b4d6e`.
It contains six tiles/gold4700, not the predecessor's final room. All23 chunks
verify. The task-local read-only observer checks the full512MiB SHA256 and all
4411 saved mutable globals in each of three instances immediately after wasm
restoration and again after host-part restoration. Both boundaries match;
the appended, unsaved run-depth global is checked separately as zero.
Production schema, module/fingerprint and all host-part digest checks also pass.

`resume-args.json` retains the exact recipe: Node24.18.1, original module
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`,
fixed512MiB, cooperative threads,640×480, batch200000/tick100/repaint1,
frozen stdin. Only the non-execution maximum batch bound is raised to4000.
No second restore or new checkpoint was performed.

Before transport, `recovery-route.json` was prepared from predecessor ACKs.
Starting at567, one ordinary batch reaches568, then the exact route recovers
two wall designations, their200-batch excavation/claim wait and four room
placements. Personally viewed captures show both yellow designated walls,
then excavated/claimed floor, gold4550 with the Portal tutorial at1108,
and the final gold4500 footprint at1129/ordinary hand at1134.
These are recovery of previously proven progress, not new Portal excavation.

## Eastern terrain and first blocker

Ordinary balanced M77 opens the full map at1139. It shows the explored dungeon
and a small gray feature immediately east of it, consistent with the named
Portal; map appearance alone does not establish access or ownership. M closes
it at1144. Two balanced Up38 camera movements, eight held batches apiece,
reach1154 and1164. The retained eastern-wall capture shows solid terrain
between visible floor regions; no new wall was clicked or highlighted.

At `2026-12-06T00:22:53.920Z` the native supervisor received SIGTERM while
parked after the last PNG ACK. Its receipt says `incoming-signal`; Node has
no siginfo, so the initial sender is UNKNOWN. Signal audit records the
supervisor's subsequent forwarding to its owned emulator, not the initial
sender. This happened about100.5s after launch, before the600s native deadline;
the disk guard never triggered (minimum2,242,088,960 bytes).
The child exited0 and both pipes reached EOF, but this was **not ordinary
original quit**. No guest crash or emulator rendering/input defect is proved.

After closure, the planned hover and capture helpers each refused locally
on `scope closed`, before creating requests. No stale endpoint was contacted,
no command resent, and no second original launched. New Portal designations,
new excavation, claimed corridor, Portal access, Portal claim and the next
tutorial transition are all unverified; zero new Portal digs were sent.
The last tutorial remains the instruction to tunnel east. The original
tutorial predicates/thresholds were not changed or newly evaluated.

## Admission and cleanup

All166 installed originals match the original installer; all170 input pins
remain exact, including the module with153 compiler inputs. A fresh226-file
transitive JS/JSON inventory includes MIDI helper, dynamic facts/compiler
roots and the task-local audit, excluding unrelated mutable tests. All135
fixture and139 original actual CommonJS loads match their frozen pins;
postflight source drift is empty.

The fixture proves consumed AND dispatched numeric37/39 and balanced left
and right mouse buttons, with ordinary quit/native0/bothEOF. Immutable nonce
checks and atomic commands enforce five TOTAL steps per command; six is
rejected. All46 fixture and1476 original requests ACK. Admission180s,
native600s/cleanup615s, disk1.515GB guard and weighted global slot2 were active.
All six runtime PIDs and both board watchers are absent; slot holders exited.
The original scope closed UNKNOWN and was not reopened.

No maintained code change/build, WARP, CPU benchmark, box, copied media/module,
worker or external deployment. Box ID/state/expiry/create/delete/stop receipt
are null. Only this note is committed/published; the game-index append
preserves the foreign prefix and stays uncommitted. `final.txt` precedes
`result.json` last, followed by release and stop.
